# Teaches the judge from games of self-play (selfplay.mjs). Needs Python with numpy and PyTorch:
#   python tools/judge/train.py <out name> <seconds> <games.bin ...> [from=<name>] [channels=32] [blocks=4] [lr=0.004]
# It writes <out name>.net, for build.mjs and selfplay.mjs, and <out name>.pt, to carry on from later.
#
# The network learns two things about each position: where the search spent its attention, and who went on
# to win. js/judge.js describes how it is built; the layers here must stay in step with that file.
import glob, json, math, sys, time
import numpy as np
import torch
import torch.nn as nn
import torch.nn.functional as F

args = [a for a in sys.argv[1:] if '=' not in a]
opt = dict(a.split('=', 1) for a in sys.argv[1:] if '=' in a)
if len(args) < 3: sys.exit('train.py <out name> <seconds> <games.bin ...> [from=<name>] [channels=32] [blocks=4] [lr=0.004]')
OUT, SECONDS, FILES = args[0], float(args[1]), [f for a in args[2:] for f in sorted(glob.glob(a))]
C, BLOCKS, LR = int(opt.get('channels', 32)), int(opt.get('blocks', 4)), float(opt.get('lr', 4e-3))
BATCH = 256
WEIGHT = {13: 1.0, 12: 1.0, 11: 1.0, 10: 1.0, 9: 0.8, 8: 0.7, 7: 0.6}   # how much each size counts
RESULT = 0.7                                                           # the rest is the search's own estimate

NEAR = [(0, 0), (0, 1), (-1, 1), (-1, 0), (0, -1), (1, -1), (1, 0)]
WIDE = [(r, c) for r in range(-2, 3) for c in range(-2, 3) if abs(r + c) <= 2]


class HexConv(nn.Module):
    """Looks at the cells of a hexagon round each cell."""
    def __init__(self, inp, out, cells, radius):
        super().__init__()
        self.radius, self.size = radius, 2 * radius + 1
        self.w = nn.Parameter(torch.randn(len(cells), inp, out) * math.sqrt(2 / (inp * len(cells))))
        self.register_buffer('at', torch.tensor([(r + radius) * self.size + c + radius for r, c in cells]))

    def forward(self, x, pad):
        k = torch.zeros(self.size ** 2, *self.w.shape[1:], dtype=self.w.dtype).index_copy(0, self.at, self.w)
        return F.conv2d(x, k.permute(2, 1, 0).reshape(self.w.shape[2], self.w.shape[1], self.size, self.size), padding=pad)


def pooled(x): return torch.cat([x.mean((2, 3)), x.amax((2, 3))], 1)


class Block(nn.Module):
    def __init__(self):
        super().__init__()
        self.c1, self.n1 = HexConv(C, C, NEAR, 1), nn.BatchNorm2d(C)
        self.c2, self.n2 = HexConv(C, C, NEAR, 1), nn.BatchNorm2d(C)
        self.g = nn.Linear(2 * C, C, bias=False)
        nn.init.zeros_(self.g.weight)
        nn.init.constant_(self.n2.weight, 0.3)

    def forward(self, x):
        h = F.relu(self.n1(self.c1(x, 1)))
        return F.relu(x + self.n2(self.c2(h, 1)) + self.g(pooled(h))[:, :, None, None])


class Judge(nn.Module):
    def __init__(self):
        super().__init__()
        self.stem, self.sn = HexConv(5, C, WIDE, 2), nn.BatchNorm2d(C)
        self.bl = nn.ModuleList(Block() for _ in range(BLOCKS))
        self.p1, self.p2 = nn.Conv2d(C, C, 1), nn.Conv2d(C, 1, 1)
        self.v1, self.v2 = nn.Linear(2 * C, C), nn.Linear(C, 1)

    def forward(self, x):
        x = F.relu(self.sn(self.stem(x, 0)))
        for b in self.bl: x = b(x)
        return self.p2(F.relu(self.p1(x))).flatten(1), self.v2(F.relu(self.v1(pooled(x))))[:, 0]


def planes(view):
    """Boards of 0 empty, 1 mine, 2 theirs, to five planes, with the banks (3 mine, 4 theirs, 5 corners) round them."""
    b, n, _ = view.shape
    g = torch.full((b, n + 4, n + 4), 5)
    g[:, 2:n + 2, :] = 3
    g[:, :, 2:n + 2] = 4
    g[:, 2:n + 2, 2:n + 2] = view.long()
    return F.one_hot(g, 6)[..., 1:].permute(0, 3, 1, 2).float()


def flat(m):
    """All the weights in the order js/judge.js reads them, with the batch norms folded into the layers before them."""
    w = []
    put = lambda t: w.append(t.detach().numpy().astype(np.float32).ravel())
    def conv(c, n):
        s = n.weight / torch.sqrt(n.running_var + n.eps)
        put(c.w * s); put(n.bias - n.running_mean * s)
    conv(m.stem, m.sn)
    for b in m.bl:
        conv(b.c1, b.n1); conv(b.c2, b.n2); put(b.g.weight.T)
    for one, two, first in ((m.p1, m.p2, m.p1.weight[:, :, 0, 0]), (m.v1, m.v2, m.v1.weight)):
        put(first.T); put(one.bias); put(two.weight); put(two.bias); put(torch.zeros(3))
    return np.concatenate(w)


def read(files):
    by_size = {}
    for f in files:
        a, i, mine = np.fromfile(f, np.uint8), 0, {}
        while i < len(a):
            n = int(a[i]); size = 4 + 2 * n * n
            if i + size > len(a): break
            mine.setdefault(n, []).append(a[i:i + size]); i += size
        for n, rows in mine.items(): by_size.setdefault(n, []).append(np.stack(rows))
    # the end of each file is held back, to check on positions the network never saw
    cut = lambda r: max(1, len(r) // 20)
    learn = {n: torch.from_numpy(np.concatenate([r[:-cut(r)] for r in rows])) for n, rows in by_size.items()}
    check = {n: torch.from_numpy(np.concatenate([r[-cut(r):] for r in rows])) for n, rows in by_size.items()}
    return learn, check


def score(m, r, n):
    S = n * n
    view, care = r[:, 4:4 + S], r[:, 4 + S:].float()
    care = care / care.sum(1, keepdim=True).clamp(min=1)
    won, guess = r[:, 1].float(), r[:, 2].float() / 255
    hunch, value = m(planes(view.reshape(-1, n, n)))
    hunch = hunch.masked_fill(view > 0, -1e9)
    where = -(care * F.log_softmax(hunch, 1).clamp(min=-50)).sum(1).mean()
    who = F.binary_cross_entropy_with_logits(value, RESULT * won + (1 - RESULT) * guess)
    return where, who, (hunch.argmax(1) == care.argmax(1)).float().mean(), ((value > 0) == (won > 0.5)).float().mean()


torch.manual_seed(1); np.random.seed(1)
learn, check = read(FILES)
sizes = sorted(learn)
print({n: len(learn[n]) for n in sizes}, flush=True)
m = Judge()
if 'from' in opt: m.load_state_dict(torch.load(opt['from'] + '.pt'), strict=False)
opti = torch.optim.AdamW([
    {'params': [p for p in m.parameters() if p.ndim > 1], 'weight_decay': 2e-3},
    {'params': [p for p in m.parameters() if p.ndim <= 1], 'weight_decay': 0}], lr=LR)
odds = np.array([len(learn[n]) * WEIGHT.get(n, 1) for n in sizes], float); odds /= odds.sum()

t0, step, avg = time.time(), 0, [0, 0]
while time.time() - t0 < SECONDS:
    rate = LR * min(1, (step + 1) / 60) * (0.5 + 0.5 * math.cos(math.pi * (time.time() - t0) / SECONDS)) + 1e-5
    for g in opti.param_groups: g['lr'] = rate
    n = int(np.random.choice(sizes, p=odds)); S = n * n
    r = learn[n][torch.randint(len(learn[n]), (BATCH,))]
    if np.random.rand() < 0.5: r = torch.cat([r[:, :4], r[:, 4:4 + S].flip(1), r[:, 4 + S:].flip(1)], 1)   # the board turned half round
    m.train()
    where, who, _, _ = score(m, r, n)
    opti.zero_grad(); (where + who).backward()
    nn.utils.clip_grad_norm_(m.parameters(), 2.0)
    opti.step(); step += 1
    avg = [0.98 * a + 0.02 * b.item() for a, b in zip(avg, (where, who))]
    if step % 200 == 0: print(f'{step} steps, {time.time() - t0:.0f}s: where {avg[0]:.3f}, who {avg[1]:.3f}', flush=True)

m.eval()
with torch.no_grad():
    for n in sizes:
        r = check[n][:3000]; where, who, move, winner = score(m, r, n)
        print(f'{n}x{n}, {len(r)} unseen: where {where:.3f}, who {who:.3f}; agrees with the search on the move {100 * move:.0f}%, right about the winner {100 * winner:.0f}%')
w = flat(m)
open(OUT + '.net', 'wb').write((json.dumps({'c': C, 'b': BLOCKS}) + '\n').encode() + w.tobytes())
torch.save(m.state_dict(), OUT + '.pt')
print(f'{step} steps, {len(w)} weights')
