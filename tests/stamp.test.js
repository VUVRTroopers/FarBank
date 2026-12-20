import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT, version, stamped, modules } from '../tools/stamp.mjs';

const html = readFileSync(join(ROOT, 'index.html'), 'utf8');

test('index.html carries the current version stamp (run `npm run stamp` after changing js/ or style.css)', () => {
  assert.equal(html, stamped(html, version()));
});

test('the import map covers every module, and the page loads main.js and style.css through it', () => {
  const v = version();
  const map = JSON.parse(html.match(/<script type="importmap">([\s\S]*?)<\/script>/)[1]).imports;
  assert.deepEqual(Object.keys(map).sort(), modules().map(m => `./js/${m}`).sort());
  for (const [from, to] of Object.entries(map)) assert.equal(to, `${from}?v=${v}`);
  assert.ok(html.includes(`<script type="module" src="js/main.js?v=${v}"></script>`));
  assert.ok(html.includes(`href="style.css?v=${v}"`));
  assert.ok(html.indexOf('type="importmap"') < html.indexOf('type="module"'), 'the import map comes before any module');
});
