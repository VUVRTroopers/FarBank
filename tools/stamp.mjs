// Stamps index.html with a version code taken from the game's files, so that after an update a
// browser asks for the new files instead of reusing cached old ones (GitHub Pages lets browsers keep
// each file for ten minutes, and a reload refreshes the page itself but not always the scripts it
// loads: a new page running old scripts is what that mix looks like).
//
//   npm run stamp      after any change under js/ or to style.css
//
// The code is a hash of every script and the stylesheet. It goes on style.css and js/main.js, and on
// every module through the page's import map. Workers have no import map, so the AI worker carries the
// code itself and passes it on to the search it loads; only that search's own import of the rules
// (js/hex.js) goes unstamped inside the worker.
// `npm test` checks that the stamp is current.

import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const BEGIN = '<!-- stamp: begin -->', END = '<!-- stamp: end -->';

export function modules(root = ROOT) {
  return readdirSync(join(root, 'js')).filter(f => f.endsWith('.js')).sort();
}

export function version(root = ROOT) {
  const h = createHash('sha256');
  for (const f of [...modules(root).map(m => `js/${m}`), 'style.css']) {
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

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const file = join(ROOT, 'index.html'), v = version();
  const before = readFileSync(file, 'utf8'), after = stamped(before, v);
  if (after !== before) writeFileSync(file, after);
  console.log(after !== before ? `index.html stamped ${v}` : `index.html already stamped ${v}`);
}
