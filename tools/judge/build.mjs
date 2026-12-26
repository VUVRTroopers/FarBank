// Builds a judge from a trained network (made by train.py): the computer's (js/judge-weights.js), or with
// a second word the coach's (js/coach-weights.js):
//   node tools/judge/build.mjs <network file> [coach]
// and, if clang can build WebAssembly here, the arithmetic in judge.c too. Run `npm run stamp` after.
//
// Weights are kept to a byte each, with a scale for every column, which changes the network's answers
// too little to matter; the few that aren't in a table are kept whole.
import { readFileSync, writeFileSync, mkdtempSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tables } from '../../js/judge.js';

const HERE = dirname(fileURLToPath(import.meta.url)), coach = process.argv[3] === 'coach', OUT = join(HERE, `../../js/${coach ? 'coach' : 'judge'}-weights.js`);
const raw = readFileSync(process.argv[2]), nl = raw.indexOf(10), { c, b } = JSON.parse(raw.subarray(0, nl));
const w = new Float32Array(raw.buffer.slice(raw.byteOffset + nl + 1, raw.byteOffset + raw.length));

const parts = [];
let at = 0;
for (const [rows, cols] of tables(c, b)) {
  const t = w.subarray(at, at + rows * cols); at += rows * cols;
  if (rows === 1) { parts.push(Buffer.from(new Float32Array(t).buffer)); continue; }
  const scale = new Float32Array(cols), bytes = new Int8Array(rows * cols);
  for (let k = 0; k < cols; k++) { let m = 1e-9; for (let r = 0; r < rows; r++) m = Math.max(m, Math.abs(t[r * cols + k])); scale[k] = m / 127; }
  for (let i = 0; i < bytes.length; i++) bytes[i] = Math.round(t[i] / scale[i % cols]);
  parts.push(Buffer.from(scale.buffer), Buffer.from(bytes.buffer));
}
if (at !== w.length) throw new Error(`expected ${at} weights, found ${w.length}`);

const wasm = join(mkdtempSync(join(tmpdir(), 'judge-')), 'judge.wasm');
execFileSync('clang', ['--target=wasm32', '-msimd128', '-O3', '-ffast-math', '-nostdlib', `-DC=${c}`, '-Wl,--no-entry', '-Wl,--strip-all', '-Wl,-z,stack-size=16384', '-Wl,--initial-memory=2097152', '-o', wasm, join(HERE, 'judge.c')], { stdio: 'inherit' });
if (!existsSync(wasm)) throw new Error('no module built');

writeFileSync(OUT, `// The ${coach ? "training of the coach's judge" : "judge's training"}, made by tools/judge/build.mjs: what it learned from games it played against
// itself (weights), and its arithmetic built from tools/judge/judge.c (core). See judge.js.
export const channels = ${c}, blocks = ${b};
export const weights = '${Buffer.concat(parts).toString('base64')}';
export const core = '${readFileSync(wasm).toString('base64')}';
`);
console.log(`${w.length} weights, ${(readFileSync(OUT).length / 1024).toFixed(0)} KB`);
