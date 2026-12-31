// Makes Training's positions ahead of time, for js/stock-set.js (js/stock.js says what they are for).
//   node tools/positions/compose.mjs make size grades want seconds out.jsonl     until there are enough, or time is up
//   node tools/positions/compose.mjs ladders size out.jsonl                      the ladders (tools/ladders), looked at ahead
//   node tools/positions/compose.mjs sift in.jsonl out.jsonl [part/parts]        looks at those made once more, and keeps the good
//   node tools/positions/compose.mjs write out1.jsonl out2.jsonl ... faults.txt    writes the set, without those verify found fault with;
//                                                                                the boards not in these files keep what they have
//   node tools/positions/compose.mjs verify [part/parts] [size]                  goes over the whole set once more, or one board's
//
// Several can make at once, for the same file: each goes on with the grade there are fewest of. The game's own
// generator does the making, holding each grade to all that it asks. Then each one is gone over harder than there is
// time for while somebody waits: where one move is to win, no other may, nor look to a long search as if it might;
// and where nothing can be proved, long searches have to agree on which moves are the strongest, by a clear margin.

import { readFileSync, writeFileSync, appendFileSync, existsSync } from 'node:fs';
import { createPuzzler, puzzleKey, GRADES, lineIn, measure } from '../../js/puzzles.js';
import { createReader } from '../../js/ahead.js';
import { createFinisher } from '../../js/finish.js';
import { createSearcher } from '../../js/ai.js';
import { drillsFor, setUp, keeps } from '../../js/drills.js';
import { loadCoachJudge } from '../../js/judge.js';
import { explain } from '../../js/reasons.js';
import { write as text, read } from '../../js/stock.js';
import { WOOD, STONE, EMPTY } from '../../js/hex.js';

const [, , job, ...args] = process.argv;
const lines = f => (existsSync(f) ? readFileSync(f, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l)) : []);
const boardOf = ({ n, moves }) => { const c = new Int8Array(n * n); moves.forEach((x, i) => { c[x] = i % 2 ? STONE : WOOD; }); return c; };
const rightsOf = look => look.moves.filter(m => measure(m.w, look) !== 'weak').map(m => m.move).sort((a, b) => a - b);
const LONG = 6000;             // positions looked at after each move, where the game looks at 800 to 2800
const CLOSE = 0.65;            // how good another move may look after that, where one is to win
const TIMES = 3, MARGIN = 0.08, LEAST = 0.05;   // with nothing to prove: how many such looks, and how far the wrong moves have to fall behind on average
const MOST = 0.45;             // how full the board may be: with more there is too much to take in

const judge = await loadCoachJudge(), makers = new Map();
const makerFor = n => { if (!makers.has(n)) makers.set(n, { P: createPuzzler({ judge }), S: createSearcher(n), R: createReader(n), F: createFinisher(n) }); return makers.get(n); };

// How good `move` is for p after a long look: what the search thinks of the position the other side is left with.
function worth(n, cells, p, move, times = 1) {
  const { S } = makerFor(n), after = Int8Array.from(cells);
  let sum = 0;
  after[move] = p;
  for (let k = 0; k < times; k++) {
    const s = S.start({ judge, cells: after, toMove: 3 - p, level: 'coach', study: true });
    while (!s.done && s.iterations < LONG) s.run(20);
    sum += 1 - (s.done ? s.result : s.stop().result).value;
  }
  return sum / times;
}
function favourite(n, cells, p) {
  const s = makerFor(n).S.start({ judge, cells, toMove: p, level: 'coach', study: true, prove: false });
  while (!s.done && s.iterations < 2 * LONG) s.run(20);
  return (s.done ? s.result : s.stop().result).best;
}

// Played as the game will play it, by someone who finds every move: does each one bring the win closer?
async function through(q) {
  const { n, grade, toMove: p, drill } = q, { P, R } = makerFor(n), cells = boardOf(q);
  let look = q.look, slowest = 0;
  for (let k = 0; k < 12 && !R.home(cells, p); k++) {
    const m = look.moves[0];
    if (m.move !== look.best || measure(m.w, look) !== 'best') return 'the first is not the best';
    cells[m.move] = p;
    if (m.reply < 0 || R.home(cells, p)) break;
    if (cells[m.reply] !== EMPTY) return 'no such answer';
    cells[m.reply] = 3 - p;
    if (R.home(cells, p)) break;
    const began = performance.now(), next = await P.look(n, cells, p, grade, false, drill);
    slowest = Math.max(slowest, performance.now() - began);
    if (!(next.left > 0 && next.left < look.left)) return 'no closer';
    look = next;
  }
  q.slowest = Math.round(slowest);
  return '';
}

// What is wrong with one, or '' if nothing is. The look of one that can't be proved is made truer on the way. `margin`:
// how far the wrong moves have to fall behind there. More is asked of a new one than of one looked at again.
function fault(q, margin = MARGIN) {
  const { n, grade, toMove: p, look } = q, G = GRADES[grade], cells = boardOf(q), { R, F } = makerFor(n), rights = rightsOf(look), empty = [...cells.keys()].filter(i => cells[i] === EMPTY);
  if (q.moves.length > MOST * n * n) return 'crowded';
  if (F.gaps(cells, p) >= 0 && G.deep) return 'won already';
  if (explain(cells, n, p, look.best).kind === 'none') return 'no telling why';
  if (G.to) return '';                                     // played out to the end, link by link: nothing to doubt
  if (G.deep) {
    const [from, to] = G.deep;
    if (!q.drill && (look.left < from || look.left > to)) return `${look.left} deep`;
    const wins = (i, depth) => (q.drill ? keeps(R, cells, p, i, depth) : R.after(cells, p, i, depth, 4000));
    const more = empty.find(i => !rights.includes(i) && wins(i, look.left - 1 + G.near + (G.fits === 1 ? 2 : 0)));
    if (more !== undefined) return 'another wins';
    if (G.fits === 1) for (const m of look.moves) if (!rights.includes(m.move) && worth(n, cells, p, m.move) > CLOSE) return 'another is close';
    if (G.fits === 1 && !rights.includes(favourite(n, cells, p)) && worth(n, cells, p, favourite(n, cells, p)) > CLOSE) return 'another is close';
    return '';
  }
  const also = favourite(n, cells, p);
  if (!look.moves.some(m => m.move === also)) return 'a move not thought of';
  const again = look.moves.map(m => ({ ...m, w: worth(n, cells, p, m.move, TIMES) })).sort((a, b) => b.w - a.w), fits = G.fits + (n >= 11 ? 1 : 0);
  const line = lineIn(again.map(m => m.w), G.near, fits, margin), seen = { value: again[0].w, best: again[0].move, line, moves: again, left: 0 };
  if (!line || again[0].w < 0.42 || again[0].w > 0.97) return 'no clear line';
  if (!rights.includes(seen.best) || rightsOf(seen).some(m => !rights.includes(m))) return 'not so sure';
  q.look = seen;
  return '';
}

async function make(size, grades, want, seconds, file) {
  const n = Number(size), { P } = makerFor(n), end = Date.now() + seconds * 1000, list = grades.split(',').map(Number), why = {};
  while (Date.now() < end) {
    const had = lines(file), count = k => had.filter(e => e.grade === k).length, grade = list.filter(k => count(k) < want).sort((a, b) => count(a) - count(b) || Math.random() - 0.5)[0];
    if (!grade) break;
    const late = setTimeout(() => P.cancel(), Math.min(end - Date.now(), 240e3)), began = Date.now(), q = await P.make({ n, grade, patient: true }), took = Date.now() - began;
    clearTimeout(late);
    if (!q) continue;
    const bad = fault(q) || (q.look.left > 1 && GRADES[grade].deep ? await through(q) : '');
    why[`${grade} ${bad || 'good'}`] = (why[`${grade} ${bad || 'good'}`] || 0) + 1;
    if (bad) continue;
    delete q.tries;
    appendFileSync(file, JSON.stringify({ ...q, secs: Math.round(took / 1000), checked: Math.round((Date.now() - began - took) / 1000) }) + '\n');
  }
  console.log(why);
}

// The ladders, with the look they take already taken: as they are, and with the sides changed over.
async function ladders(size, file) {
  const n = Number(size), { P } = makerFor(n), had = lines(file).map(q => q.key);
  for (const grade of GRADES.keys()) for (const t of grade ? drillsFor(n, grade) : []) for (const way of [0, 2]) {
    const set = setUp(n, t, way);
    if (had.includes(puzzleKey(n, set.cells))) continue;
    const q = await P.drilled(n, grade, set), bad = q ? fault(q) || await through(q) : 'does not do';
    console.log(grade, way, bad || 'good');
    if (!bad) appendFileSync(file, JSON.stringify(q) + '\n');
  }
}

async function sift(from, to, part = '1/1') {
  const [k, of] = part.split('/').map(Number), why = {};
  for (const q of lines(from).filter((_, i) => i % of === k - 1)) {
    const bad = fault(q) || (q.look.left > 1 && GRADES[q.grade].deep ? await through(q) : '');
    why[`${q.grade} ${bad || 'good'}`] = (why[`${q.grade} ${bad || 'good'}`] || 0) + 1;
    if (!bad) appendFileSync(to, JSON.stringify(q) + '\n');
  }
  console.log(why);
}

async function write(files) {
  const { STOCK } = await import('../../js/stock-set.js'), set = {}, alike = (a, b) => { const x = boardOf(a), y = boardOf(b), off = z => x.reduce((sum, v, i) => sum + (v !== z[i]), 0); return Math.min(off(y), off([...y].reverse())) < 7; };
  const faulty = new Set(files.filter(f => f.endsWith('.txt')).flatMap(f => readFileSync(f, 'utf8').split(/\s+/)));
  for (const q of files.filter(f => !f.endsWith('.txt')).flatMap(lines)) {
    if (faulty.has(text(q))) continue;
    const list = ((set[q.n] ||= {})[q.grade] ||= [[], []])[q.drill ? 1 : 0];
    if (!q.drill && list.some(o => alike(o, q))) continue;
    list.push(q);
  }
  const texts = { ...STOCK, ...Object.fromEntries(Object.entries(set).map(([n, by]) => [n, Object.fromEntries(Object.entries(by).map(([k, kinds]) => [k, kinds.map(list => list.map(text).join(' '))]))])) };
  const body = Object.entries(texts).map(([n, by]) => `  ${n}: {\n${Object.entries(by).map(([k, kinds]) => `    ${k}: [\n${kinds.map(t => `      '${t}',\n`).join('')}    ],\n`).join('')}  },\n`).join('');
  writeFileSync(new URL('../../js/stock-set.js', import.meta.url), `// Positions for Training made ahead of time, by size of board and grade: first those with a move to find, then those\n// about a ladder. Made by tools/positions; how they are written, and what for, is in stock.js.\nexport const STOCK = {\n${body}};\n`);
  for (const [n, by] of Object.entries(set)) for (const [k, [a, b]] of Object.entries(by)) console.log(`${n}x${n} ${GRADES[k].name}: ${a.length} and ${b.length} ladders; ${[...a, ...b].filter(q => q.toMove === WOOD).length} for the Woodsman; ${Math.round(a.reduce((s, q) => s + q.moves.length, 0) / (a.length || 1))} pieces`);
}

// Every one in the set, both ways round: it reads back whole, and there is nothing wrong with it.
async function verify(part = '1/1', size = '') {
  const { STOCK } = await import('../../js/stock-set.js'), [k, of] = part.split('/').map(Number);
  let at = 0, count = 0, bad = 0;
  for (const [n, by] of Object.entries(STOCK)) for (const [grade, kinds] of size && size !== n ? [] : Object.entries(by)) for (const [drill, texts] of kinds.entries()) for (const t of texts.split(' ').filter(Boolean)) {
    if (at++ % of !== k - 1) continue;
    const q = read(Number(n), Number(grade), t, { turned: at % 2 === 0, drill: !!drill }), f = fault(q, LEAST) || (q.look.left > 1 && GRADES[grade].deep ? await through(q) : '');
    count++;
    if (f) { bad++; console.log(n, grade, drill ? 'ladder' : '', f, t); }
  }
  console.log(`${count} looked over, ${bad} with faults`);
}

if (job === 'make') await make(...args); else if (job === 'ladders') await ladders(...args); else if (job === 'sift') await sift(...args); else if (job === 'write') await write(args); else if (job === 'verify') await verify(...args); else console.log('make, ladders, sift, write or verify?');
process.exit(0);
