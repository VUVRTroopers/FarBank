// Stamps index.html with a version code taken from the game's files, so that after an update a
// browser asks for the new files instead of reusing cached old ones (GitHub Pages lets browsers keep
// each file for ten minutes, and a reload refreshes the page itself but not always the scripts it
// loads: a new page running old scripts is what that mix looks like).
//
//   npm run stamp      after any change under js/ or fonts/, or to style.css
//
// The code is a hash of every script, the stylesheet and the font files. It goes on style.css and js/main.js, and on
// every module through the page's import map. Workers have no import map, so the AI worker carries the
// code itself and passes it on to the search it loads; only that search's own import of the rules
// (js/hex.js) goes unstamped inside the worker.
//
// The service worker (sw.js) gets the same code, and the list of files it saves for offline play:
// the page, every stamped script and the stylesheet, the scripts the worker loads unstamped, the
// font files, the manifest and the icons, plus three.js from its CDN.
// `npm test` checks that both stamps are current.

import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const BEGIN = '<!-- stamp: begin -->', END = '<!-- stamp: end -->';

export function modules(root = ROOT) {
  return readdirSync(join(root, 'js')).filter(f => f.endsWith('.js')).sort();
}

export function fonts(root = ROOT) {
  return readdirSync(join(root, 'fonts')).filter(f => f.endsWith('.woff2')).sort().map(f => `fonts/${f}`);
}

export function version(root = ROOT) {
  const h = createHash('sha256');
  for (const f of [...modules(root).map(m => `js/${m}`), 'style.css', ...fonts(root)]) {
    h.update(f + '\0');
    h.update(readFileSync(join(root, f)));
    h.update('\0');
  }
  return h.digest('hex').slice(0, 10);
}

export function block(v, root = ROOT) {
  const map = Object.fromEntries(modules(root).map(m => [`./js/${m}`, `./js/${m}?v=${v}`]));
  return [
    BEGIN,
    '<script type="importmap">',
    JSON.stringify({ imports: map }, null, 2),
    '</script>',
    `<script type="module" src="js/main.js?v=${v}"></script>`,
    END,
  ].join('\n');
}

// The page as it should be: the block between the markers and the stylesheet link carry the current code.
export function stamped(html, v, root = ROOT) {
  const a = html.indexOf(BEGIN), b = html.indexOf(END);
  if (a < 0 || b < a) throw new Error('index.html has no stamp markers');
  const out = html.slice(0, a) + block(v, root) + html.slice(b + END.length);
  return out.replace(/href="style\.css(\?v=[0-9a-f]*)?"/, `href="style.css?v=${v}"`);
}

// The modules the workers reach through relative imports from ai.js and puzzles.js: those load without the stamp.
export function unstamped(root = ROOT) {
  const seen = new Set(), todo = ['ai.js', 'puzzles.js'];
  while (todo.length) {
    const src = readFileSync(join(root, 'js', todo.pop()), 'utf8');
    for (const m of src.matchAll(/^\s*(?:import|export)\b[^'"]*?from\s*['"]\.\/([\w-]+\.js)['"]/gm)) {
      if (!seen.has(m[1])) { seen.add(m[1]); todo.push(m[1]); }
    }
  }
  return [...seen].sort();
}

// What the service worker saves at install.
export function offlineFiles(v, root = ROOT) {
  const brand = readdirSync(join(root, 'brand')).filter(f => f.endsWith('.png') && f !== 'preview.png').sort();
  return [
    './',
    `style.css?v=${v}`,
    ...modules(root).map(m => `js/${m}?v=${v}`),
    ...unstamped(root).map(m => `js/${m}`),
    ...fonts(root),
    'manifest.webmanifest',
    ...brand.map(f => `brand/${f}`),
  ];
}

// The CDN file the game can't start without: three.js (the first source js/three.js tries).
export function libraries(root = ROOT) {
  const three = readFileSync(join(root, 'js', 'three.js'), 'utf8');
  const ver = three.match(/const VERSION = '([^']+)'/)[1];
  const first = three.match(/`(https:[^`]+)`/)[1].replace('${VERSION}', ver);
  return [first];
}

const SW_BEGIN = '// stamp: begin', SW_END = '// stamp: end';
export function swStamped(src, v, root = ROOT) {
  const a = src.indexOf(SW_BEGIN), b = src.indexOf(SW_END);
  if (a < 0 || b < a) throw new Error('sw.js has no stamp markers');
  const list = xs => '[\n' + xs.map(x => `  ${JSON.stringify(x)},\n`).join('') + ']';
  const block = [
    SW_BEGIN,
    `const VERSION = '${v}';`,
    `const FILES = ${list(offlineFiles(v, root))};`,
    `const LIBRARIES = ${list(libraries(root))};`,
    SW_END,
  ].join('\n');
  return src.slice(0, a) + block + src.slice(b + SW_END.length);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const v = version();
  const file = join(ROOT, 'index.html');
  const before = readFileSync(file, 'utf8'), after = stamped(before, v);
  if (after !== before) writeFileSync(file, after);
  console.log(after !== before ? `index.html stamped ${v}` : `index.html already stamped ${v}`);
  const sw = join(ROOT, 'sw.js');
  if (existsSync(sw)) {
    const b = readFileSync(sw, 'utf8'), a = swStamped(b, v);
    if (a !== b) writeFileSync(sw, a);
    console.log(a !== b ? `sw.js stamped ${v}` : `sw.js already stamped ${v}`);
  }
}
