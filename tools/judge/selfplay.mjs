// Games the computer plays against itself, for the judge to learn from:
//   node tools/judge/selfplay.mjs <seconds> <out.bin> [network file]
// Without a network file it plays with the judge the game has now. Run a few at once to use every core,
// then train.py on their files. Each round of play and training starts from a stronger judge.
//
// A record per position: the board's size, whether the side to move went on to win, the search's own
// estimate, and moves left; then the board as that side sees it (always joining left to right) and how
// much of the search's attention each cell got.
import { openSync, writeSync, readFileSync } from 'node:fs';
import { createSearcher, LEVELS } from '../../js/ai.js';
import { loadJudge, plainJudge, quickJudge } from '../../js/judge.js';
import { core } from '../../js/judge-weights.js';
import { WOOD, EMPTY } from '../../js/hex.js';

const [,, seconds, out, network] = process.argv;
if (!out) { console.error('node tools/judge/selfplay.mjs <seconds> <out.bin> [network file]'); process.exit(1); }

async function judgeFrom(file) {
  const raw = readFileSync(file), nl = raw.indexOf(10), { c, b } = JSON.parse(raw.subarray(0, nl));
  const w = new Float32Array(raw.buffer.slice(raw.byteOffset + nl + 1, raw.byteOffset + raw.length));
  try { return await quickJudge(w, core, b); } catch { return plainJudge(w, c, b); }
}
const strict = network ? await judgeFrom(network) : await loadJudge();

// Some of the first look is random, so the games wander beyond the judge's favourite moves.
const spare = () => { const e = -Math.log(1 - Math.random()); return e ** 3; };
let loose = 0;
const judge = {
  slow: strict.slow,
  run(n, view, hunches) {
    const v = strict.run(n, view, hunches), S = n * n;
    if (!loose) return v;
    const part = loose; loose = 0;          // the search asks about the position itself first
    let top = -Infinity, sum = 0, stray = 0;
    const open = [...Array(S).keys()].filter(i => view[i] === EMPTY), x = open.map(spare);
    for (const i of open) top = Math.max(top, hunches[i]);
    for (const i of open) sum += Math.exp(hunches[i] - top);
    for (const a of x) stray += a;
    open.forEach((i, k) => { hunches[i] = Math.log((1 - part) * Math.exp(hunches[i] - top) / sum + part * x[k] / stray + 1e-9); });
    return v;
  },
};

LEVELS.selfplay = { iterations: 0, ms: 0, temp: 0, judge: { from: 0, ms: Infinity } };
const SHARE = { 13: 0.45, 11: 0.29, 9: 0.13, 12: 0.03, 10: 0.03, 8: 0.02, 7: 0.05 };      // of the time
const LOOKS = { 13: 800, 12: 760, 11: 700, 10: 620, 9: 550, 8: 480, 7: 420 };             // per move
const searchers = {}, spent = {}, file = openSync(out, 'w'), end = Date.now() + seconds * 1000;
const any = n => (Math.random() * n) | 0;
let games = 0, positions = 0;

while (Date.now() < end) {
  const total = Object.values(spent).reduce((a, b) => a + b, 1);
  const n = Object.keys(SHARE).map(Number).sort((a, b) => SHARE[b] - (spent[b] || 0) / total - SHARE[a] + (spent[a] || 0) / total)[0];
  const S = n * n, s = (searchers[n] ||= createSearcher(n)), t0 = Date.now();
  const cells = new Int8Array(S), seen = [], hopeless = [0, 0, 0];
  let p = WOOD, ply = 0, winner = 0;
  // begin from up to three odd stones, the first usually near the rim, as the swap rule makes it
  for (let k = Math.random() < 0.35 ? 0 : 1 + any(3); k > 0; k--) {
    let i;
    do {
      const x = any(3), t = any(n), side = any(4);
      i = ply || Math.random() < 0.3 ? any(S) : [x * n + t, (n - 1 - x) * n + t, t * n + x, t * n + n - 1 - x][side];
    } while (cells[i]);
    cells[i] = p; p = 3 - p; ply++;
  }
  while (!winner) {
    if (s.winningCells(cells, p).length) { winner = p; break; }
    const threats = s.winningCells(cells, 3 - p);
    let move = threats[0];
    if (!threats.length) {
      loose = ply < n * 1.5 ? 0.25 : 0.1;
      const job = s.start({ cells, toMove: p, level: 'selfplay', study: true, judge }), looks = LOOKS[n] * (0.7 + 0.6 * Math.random());
      while (!job.done && job.iterations < looks) job.run(0);
      const { value, moves } = job.summary();
      const turn = i => (p === WOOD ? i : (i % n) * n + ((i / n) | 0));
      const view = new Uint8Array(S), care = new Float32Array(S), all = moves.reduce((a, m) => a + m.n, 0);
      for (let i = 0; i < S; i++) view[turn(i)] = cells[i] === EMPTY || p === WOOD ? cells[i] : 3 - cells[i];
      for (const m of moves) care[turn(m.move)] = m.n / all;
      seen.push({ p, value, view, care, ply });
      hopeless[p] = value < 0.04 ? hopeless[p] + 1 : 0;
      if (hopeless[p] >= 2) { winner = 3 - p; break; }
      // early on any good move will do, for variety; later only the best
      move = moves[0].move;
      const heat = ply < n * 0.8 ? 1 : ply < n * 2 ? 0.4 : 0;
      if (heat) {
        const w = moves.map(m => (m.n >= moves[0].n * 0.02 ? m.n ** (1 / heat) : 0));
        let x = Math.random() * w.reduce((a, b) => a + b, 0);
        move = moves[Math.max(0, w.findIndex(v => (x -= v) <= 0))].move;
      }
    }
    cells[move] = p; ply++; p = 3 - p;
  }
  for (const r of seen) {
    writeSync(file, Buffer.concat([
      Buffer.from([n, r.p === winner ? 1 : 0, Math.round(255 * r.value), Math.min(255, ply - r.ply)]),
      r.view, Buffer.from(r.care.map(x => Math.round(255 * x))),
    ]));
  }
  games++; positions += seen.length; spent[n] = (spent[n] || 0) + Date.now() - t0;
}
console.log(`${games} games, ${positions} positions`);
