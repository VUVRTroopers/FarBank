// Goes over what compose.mjs made, as the game itself would, and puts the good ones into js/ladder-set.js.
//   node tools/ladders/collect.mjs check in.jsonl out.jsonl [part/parts]     looks them over and mends them (slow)
//   node tools/ladders/collect.mjs write out1.jsonl out2.jsonl ...           picks, and writes the set
//   node tools/ladders/collect.mjs verify [part/parts]                       goes over the whole set once more
//
// To be good, one move wins and no other does, as far as can be read, nor looks to the search as if it might; it
// holds with the sides changed over; and a first look tends to miss it, as often as its stage of the trail asks.

import { readFileSync, writeFileSync, appendFileSync } from 'node:fs';
import { createPuzzler, GRADES } from '../../js/puzzles.js';
import { createReader } from '../../js/ahead.js';
import { setUp, way as wayHome, WAYS } from '../../js/drills.js';
import { LADDERS } from '../../js/ladder-set.js';
import { loadCoachJudge } from '../../js/judge.js';
import { explain } from '../../js/reasons.js';
import { WOOD, STONE, EMPTY } from '../../js/hex.js';

const [, , job, ...args] = process.argv, lines = f => readFileSync(f, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l));
const shuffled = list => list.map(x => [Math.random(), x]).sort((a, b) => a[0] - b[0]).map(x => x[1]);
const MOST = 48;            // of a size and stage: enough not to see one again for a long while

const FAIR = 0.62;           // how good another move may look to the search
const TRIES = 3;

async function check(from, to, part = '1/1') {
  const P = createPuzzler({ judge: await loadCoachJudge() }), [k, of] = part.split('/').map(Number);
  for (const e of lines(from).filter((_, i) => i % of === k - 1)) {
    const { n, x } = e, cells = new Int8Array(n * n), R = createReader(n);
    const open = () => shuffled([...cells.keys()].filter(i => cells[i] === EMPTY && i !== x)), count = v => cells.reduce((sum, c) => sum + (c === v), 0);
    const wins = (c, i, depth = 6, read = 1500) => R.after(c, WOOD, i, depth, read / 3) || R.tied.after(c, WOOD, i, depth, read);
    const still = () => /ladder(Home|Ahead)/.test(explain(cells, n, WOOD, x).name) && wins(cells, x);
    const far = (a, b) => { const r = Math.floor(a / n) - Math.floor(b / n), c = a % n - b % n; return Math.max(Math.abs(r), Math.abs(c), Math.abs(r + c)); };
    const out = why => console.log(`${n} ${e.kind}: ${why}`);
    // whatever else wins, or looks to the search as if it did, is closed off, for as long as this one still wins
    const mend = async () => {
      for (let mends = 0, clear = 0; mends < 14;) {
        const g = await P.gauge(n, cells, WOOD);
        if (!g) return null;
        const rival = g.best !== x ? g.best : g.rights.find(i => i !== x) ?? g.others.find(o => o[1] > FAIR)?.[0] ?? open().find(i => wins(cells, i, g.left + 1));
        if (rival === undefined) { if (++clear === 2) return g; continue; }      // twice, as the search can be lucky
        clear = 0; mends++;
        let ok = false;
        for (const spot of [rival, ...open().filter(i => i !== rival && far(i, rival) <= 2).slice(0, 5)]) {
          cells[spot] = STONE;
          if (still() && (spot === rival || !wins(cells, rival) && (await P.attempt(n, cells, WOOD, rival, { value: 1, line: 0, left: 0 }, 9)).w <= FAIR)) { ok = true; break; }
          cells[spot] = EMPTY;
        }
        if (!ok) return null;
        // and one more of its own, out of the way
        for (const i of open().sort((a, b) => far(b, x) - far(a, x)).slice(0, open().length >> 1).sort(() => Math.random() - 0.5)) if (count(WOOD) < count(STONE)) { cells[i] = WOOD; if (!still()) cells[i] = EMPTY; }
        if (count(WOOD) !== count(STONE)) return null;
      }
      return null;
    };
    let g = null;
    for (let k = 0; k < TRIES && !g; k++) { cells.set(e.cells); g = await mend(); }        // it is different every time
    if (!g || g.left < 3) { out(g ? 'too short' : 'more than one way'); continue; }
    // for when the sides are changed over: one more of the other side's, where it changes nothing
    const texts = [WOOD, STONE].map(v => [...cells.keys()].filter(i => cells[i] === v).map(i => i.toString(36).padStart(2, '0')));
    let last = -1;
    for (const i of open().slice(0, 20)) { cells[i] = STONE; if (last < 0 && still()) last = i; cells[i] = EMPTY; }
    if (last < 0) { out('no room for one more'); continue; }
    const text = texts[0].map((w, j) => w + texts[1][j]).join('') + last.toString(36).padStart(2, '0');
    const over = setUp(n, text, 2), h = await P.gauge(n, over.cells, STONE);
    if (!h || h.rights.length !== 1 || h.left < 3 || h.others.some(o => o[1] > FAIR)) { out('not with the sides changed over'); continue; }
    const f = faults(n, text);
    if (f.length) { out(f.join('; ')); continue; }
    const seen = ((await P.gauge(n, cells, WOOD)).seen + g.seen + h.seen) / 3;
    appendFileSync(to, JSON.stringify({ ...e, cells: cells.join(''), text, left: Math.max(g.left, h.left), seen }) + '\n');
    out(`good, ${g.left} moves, seen ${seen.toFixed(2)}`);
  }
}

// The stage of the trail one belongs to, or 0. The ones to be run count by their length: they are easily thought
// of, but to know that they get home they have to be read out.
const SLACK = 0.1;
const stage = e => (e.kind === 'home' ? (e.left <= 4 ? 5 : e.left === 5 ? 6 : 8) : [8, 7, 6, 5].find(k => { const { deep: [from, to], hidden } = GRADES[k]; return e.left >= from && e.left <= to && e.seen <= hidden + SLACK; })) || 0;

// Does the game's own reading find its move, and the coach the ladder, whichever way it comes up?
function plain({ n, text, x }) {
  const R = createReader(n), S = n * n;
  return Array.from({ length: WAYS }, (_, way) => way).every(way => {
    const { cells, toMove: p } = setUp(n, text, way), t = way % 2 ? S - 1 - x : x, i = way >= 2 ? (t % n) * n + Math.floor(t / n) : t;
    const w = wayHome(R, cells, p);
    return w && w.move === i && explain(cells, n, p, i).kind === 'ladder';
  });
}

function write(files) {
  const set = {}, tally = {};
  for (const e of files.flatMap(lines).sort((a, b) => b.steps - a.steps || a.seen - b.seen)) {
    const k = stage(e), { n } = e;
    if (!k) continue;
    const by = set[n] ||= {}, list = by[k] || [];
    const same = o => [e.cells, [...e.cells].reverse().join('')].some(c => [...c].filter((v, i) => v !== o.cells[i]).length < 7);
    // not too many of a kind: with the same move to find, or that just have to be run
    const often = list.filter(o => o.x === e.x && o.kind === e.kind).length, runs = list.filter(o => o.kind === 'home').length;
    if (list.length >= MOST || often >= 4 || (e.kind === 'home' && runs >= 8) || Object.values(set[n]).flat().some(same) || !plain(e)) continue;
    list.push(e); by[k] = list;
    tally[`${n}x${n} ${GRADES[k].name}`] = list.length;
  }
  const body = Object.entries(set).map(([n, by]) => `  ${n}: {\n${Object.entries(by).map(([k, list]) => `    ${k}: '${list.map(e => e.text).join(' ')}',\n`).join('')}  },\n`).join('');
  writeFileSync(new URL('../../js/ladder-set.js', import.meta.url), `// Ladder puzzles, by size of board and stage of the trail. Composed by tools/ladders; how they are written, and\n// how they come up in the game, is in drills.js.\nexport const LADDERS = {\n${body}};\n`);
  console.log(tally);
}

// Every one in the set, all four ways: just one move wins, the coach calls it a ladder, and it is always the same one.
export function faults(n, text) {
  const R = createReader(n), S = n * n, moves = new Set(), found = [];
  let last = -1;
  for (let way = 0; way < WAYS; way++) {
    const { cells, toMove: p } = setUp(n, text, way), wins = i => R.after(cells, p, i, 6, 500) || R.tied.after(cells, p, i, 6, 3000);
    // turned about it is the same board: there it is enough to look at the move itself
    const right = way % 2 ? [S - 1 - last] : [...cells.keys()].filter(i => cells[i] === EMPTY && wins(i));
    if (right.length !== 1 || !wins(right[0])) { found.push(`way ${way}: ${right.length} moves win`); if (way % 2 === 0) way++; continue; }
    last = right[0];
    const why = explain(cells, n, p, right[0]);
    if (why.kind !== 'ladder') found.push(`way ${way}: ${why.name}`);
    const t = way >= 2 ? (right[0] % n) * n + Math.floor(right[0] / n) : right[0];
    moves.add(way % 2 ? S - 1 - t : t);
  }
  if (moves.size > 1) found.push('not the same move each way');
  return found;
}
function verify(part = '1/1') {
  const [k, of] = part.split('/').map(Number), all = Object.entries(LADDERS).flatMap(([n, by]) => Object.values(by).flatMap(list => list.split(' ').map(text => [Number(n), text])));
  let bad = 0, count = 0;
  all.forEach(([n, text], i) => { if (i % of !== k - 1) return; count++; const f = faults(n, text); if (f.length) { bad++; console.log(n, text, f.join('; ')); } });
  console.log(`${count} looked over, ${bad} with faults`);
}

if (job === 'check') await check(...args); else if (job === 'write') write(args); else if (job === 'verify') verify(...args); else console.log('check, write or verify?');
