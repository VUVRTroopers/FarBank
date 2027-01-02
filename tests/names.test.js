// Every name a file uses must be declared in it, imported, or part of the browser. Nothing else catches a
// forgotten import in a part that seldom runs (a dandelion blown away once in a dozen games): the page
// loads and plays, until that part's turn comes.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT } from '../tools/stamp.mjs';

// The code alone: comments, strings and regular expressions blanked, the code inside `${…}` kept.
function code(src) {
  let out = '', i = 0;
  const nest = [];                                    // open braces of `${` we are inside
  const quote = q => { i++; while (i < src.length && src[i] !== q) { if (src[i] === '\\') i++; i++; } i++; out += '""'; };
  const template = () => {
    while (i < src.length) {
      if (src[i] === '\\') { i += 2; continue; }
      if (src[i] === '`') { i++; out += '""'; return; }
      if (src[i] === '$' && src[i + 1] === '{') { i += 2; out += '""+('; nest.push(0); return; }
      i++;
    }
  };
  while (i < src.length) {
    const c = src[i], d = src[i + 1];
    if (c === '/' && d === '/') { while (i < src.length && src[i] !== '\n') i++; continue; }
    if (c === '/' && d === '*') { i = src.indexOf('*/', i) + 2; continue; }
    if (c === '"' || c === "'") { quote(c); continue; }
    if (c === '`') { i++; template(); continue; }
    if (c === '/' && /(^|[=(,:;!&|?{}[]|return|=>)\s*$/.test(out.slice(-12))) {
      let set = false; i++;
      while (src[i] !== '/' || set) { if (src[i] === '\\') i++; else if (src[i] === '[') set = true; else if (src[i] === ']') set = false; i++; }
      i++; while (/[a-z]/.test(src[i])) i++;
      out += '0'; continue;
    }
    if (nest.length && c === '{') nest[nest.length - 1]++;
    if (nest.length && c === '}' && nest[nest.length - 1]-- === 0) { nest.pop(); out += ')'; i++; template(); continue; }
    out += c; i++;
  }
  return out;
}

const WORDS = new Set(`await async break case catch class const continue debugger default delete do else export extends false finally for
  from function get if import in instanceof let new null of return set static super switch this throw true try typeof undefined var void
  while yield as arguments`.split(/\s+/));
const BROWSER = new Set(`window document navigator location history screen localStorage sessionStorage self caches addEventListener
  removeEventListener matchMedia requestAnimationFrame cancelAnimationFrame getComputedStyle devicePixelRatio innerWidth innerHeight
  isSecureContext Image ImageData Worker Element HTMLElement ResizeObserver MutationObserver IntersectionObserver AudioContext OfflineAudioContext
  FileReader File Blob URL postMessage onmessage importScripts CSS PointerEvent KeyboardEvent CustomEvent DOMParser Path2D OffscreenCanvas
  open close confirm scrollX scrollY scrollTo`.split(/\s+/));
const ID = /[A-Za-z_$][\w$]*/y;
const idAt = (s, i) => { ID.lastIndex = i; const m = ID.exec(s); return m ? m[0] : ''; };
const shut = { '(': ')', '[': ']', '{': '}' };

// Where the bracket opened at i closes.
function closing(s, i) {
  let depth = 0;
  for (let k = i; k < s.length; k++) {
    if ('([{'.includes(s[k])) depth++;
    else if (')]}'.includes(s[k]) && --depth === 0) return k;
  }
  return s.length;
}
const wordsOf = s => [...s.matchAll(/(?<![\w$]|(?<!\.\.)\.)[A-Za-z_$][\w$]*/g)].map(m => m[0]);

// Every name the code declares anywhere: variables, functions, classes, parameters, imports.
function declared(s) {
  const names = new Set();
  const add = list => { for (const w of list) if (!WORDS.has(w)) names.add(w); };
  for (const m of s.matchAll(/(?<![.\w$])import\b([^;(]*?)\bfrom\s*""/g)) add(wordsOf(m[1]));
  for (const m of s.matchAll(/(?<![.\w$])(?:function\*?|class)\s+([A-Za-z_$][\w$]*)/g)) add([m[1]]);
  for (const m of s.matchAll(/(?<![.\w$])([A-Za-z_$][\w$]*)\s*=>/g)) add([m[1]]);
  for (const m of s.matchAll(/(?<![.\w$])catch\s*\(([^)]*)\)/g)) add(wordsOf(m[1]));
  // parameter lists: `(…) =>` and `(…) {` after a function's or a method's name
  for (let i = s.indexOf('('); i >= 0; i = s.indexOf('(', i + 1)) {
    const e = closing(s, i), after = s.slice(e + 1, e + 8).trimStart();
    const before = /([A-Za-z_$][\w$]*)?\s*$/.exec(s.slice(Math.max(0, i - 60), i))[1];
    if (after.startsWith('=>') || (after.startsWith('{') && !/^(if|for|while|switch|catch|with)$/.test(before || ''))) add(wordsOf(s.slice(i + 1, e)));
  }
  // const, let and var: each name or pattern up to its `=`, then on past the value to the next one
  for (const m of s.matchAll(/(?<![.\w$])(?:const|let|var)\s+/g)) {
    let i = m.index + m[0].length;
    for (;;) {
      if (shut[s[i]]) { const e = closing(s, i); add(wordsOf(s.slice(i, e))); i = e + 1; } else { const w = idAt(s, i); if (!w) break; add([w]); i += w.length; }
      while (/\s/.test(s[i])) i++;
      if (s[i] === '=') for (; i < s.length && s[i] !== ',' && s[i] !== ';' && !')]}'.includes(s[i]); i++) if (shut[s[i]]) i = closing(s, i);
      if (s[i] !== ',') break;
      i++; while (/\s/.test(s[i])) i++;
    }
  }
  return names;
}

export function unknown(src) {
  const s = code(src).replace(/(?<=\bexport\s*\{[^}]*)\bas\s+[\w$]+/g, ''), known = declared(s), out = new Set();
  for (const m of s.matchAll(/(?<![\w$]|(?<!\.\.)\.)[A-Za-z_$][\w$]*/g)) {
    const w = m[0], end = m.index + w.length;
    if (WORDS.has(w) || known.has(w) || BROWSER.has(w) || w in globalThis) continue;
    const before = s.slice(Math.max(0, m.index - 200), m.index), after = s.slice(end, end + 40);
    if (/^\s*:(?!:)/.test(after) && /[{,]\s*$/.test(before)) continue;                             // a key of an object
    const open = /^\s*\(/.exec(after);
    if (open) { const e = closing(s, end + open[0].length - 1); if (/^\s*\{/.test(s.slice(e + 1, e + 6))) continue; }   // a method being made
    if (/^\s*(=(?!=)|;)/.test(after) && /(^|[;{}])\s*(static\s+)?$/.test(before)) continue;            // a field of a class
    out.add(w);
  }
  return [...out];
}

test('every name a file uses is declared, imported or built in', () => {
  for (const f of readdirSync(join(ROOT, 'js')).filter(f => f.endsWith('.js'))) {
    assert.deepEqual(unknown(readFileSync(join(ROOT, 'js', f), 'utf8')), [], `js/${f} uses names it never declared or imported`);
  }
});

test('the check notices a forgotten import', () => {
  assert.deepEqual(unknown("import { plan } from './growth.js';\nconst c = FLOWER.seed; plan(c);"), ['FLOWER']);
  assert.deepEqual(unknown('const p = plan(1), b = `${new Birds(p)} FLOWER`; // FLOWER\n/* Runners */ b.moss();'), ['plan', 'Birds']);
  assert.deepEqual(unknown(`const o = {\n  a: 1,${' '.repeat(60)}// lined up\n  b: 2,\n};\no.a = FLOWER;`), ['FLOWER']);
  assert.deepEqual(unknown("import * as T from './t.js';\nclass A { x = 1; go({ a, b = 2 }, ...rest) { for (const [k, v] of rest) T.f({ FLOWER: a + b, v }, k => k / 2); } }\nnew A();"), []);
});
