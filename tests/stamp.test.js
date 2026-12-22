import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT, version, stamped, modules, swStamped, offlineFiles, unstamped } from '../tools/stamp.mjs';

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

test('sw.js carries the current version and file list (run `npm run stamp`)', () => {
  const sw = readFileSync(join(ROOT, 'sw.js'), 'utf8');
  assert.equal(sw, swStamped(sw, version()));
});

test('the service worker saves files that exist, including the ones the AI worker loads unstamped', () => {
  const files = offlineFiles(version());
  for (const f of files) if (f !== './') assert.ok(existsSync(join(ROOT, f.split('?')[0])), `${f} is missing`);
  assert.ok(unstamped().includes('hex.js'));
  for (const m of unstamped()) assert.ok(files.includes(`js/${m}`));
});

test('the manifest is linked from the page and names icons that exist', () => {
  assert.ok(html.includes('<link rel="manifest" href="manifest.webmanifest">'));
  const man = JSON.parse(readFileSync(join(ROOT, 'manifest.webmanifest'), 'utf8'));
  assert.equal(man.start_url, './');
  // The id must be the app's own folder. A relative id such as './' resolves against the site's root, so
  // every app on vuvrtroopers.github.io using one would share a single identity: the browser takes them
  // for one app, and FarBank's icon opens whichever was installed first.
  assert.equal(man.id, '/FarBank/');
  assert.ok(man.icons.some(i => i.sizes === '512x512' && i.purpose === 'maskable'));
  assert.ok(man.icons.some(i => i.sizes === '192x192'));
  for (const i of [...man.icons, ...(man.screenshots || [])]) assert.ok(existsSync(join(ROOT, i.src)), `${i.src} is missing`);
});
