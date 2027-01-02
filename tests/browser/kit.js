// What the browser checks share. Each check opens FarBank from this project's own files in a real browser
// and plays it as a person would, with clicks and taps.
//
//   check('two players build until one is across', async ({ page }) => { … });
//
// A check also fails if the page reports an error, or asks for anything from the outside: three.js comes
// from node_modules, and the online service is a stand-in (room.js). When one fails, a picture of each page
// is left in tests/browser/pictures.

import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { Room } from './room.js';

const HERE = path.dirname(fileURLToPath(import.meta.url)), ROOT = path.resolve(HERE, '../..');
const THREE = path.join(HERE, 'node_modules/three');
const PICTURES = path.join(HERE, 'pictures');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.json': 'application/json', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json' };

let browser, server, home;

before(async () => {
  // the checks draw with the very version the page asks for
  const asked = /VERSION = '([\d.]+)'/.exec(fs.readFileSync(path.join(ROOT, 'js/three.js'), 'utf8'))[1];
  assert.equal(JSON.parse(fs.readFileSync(path.join(THREE, 'package.json'), 'utf8')).version, asked, 'tests/browser/package.json has another version of three.js than js/three.js');
  server = http.createServer((req, res) => {
    let file = path.join(ROOT, path.normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)));
    if (fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, 'index.html');
    if (!file.startsWith(ROOT) || !fs.existsSync(file)) { res.writeHead(404).end(); return; }
    res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream', 'cache-control': 'no-store' });
    fs.createReadStream(file).pipe(res);
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  home = `http://localhost:${server.address().port}/`;
  browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
});
after(async () => { await browser?.close(); server?.closeAllConnections(); server?.close(); });

// check(name, options, run) — options are those of `open` below, for the page it starts with.
export function check(name, options, run) {
  if (!run) [options, run] = [{}, options];
  test(name, { timeout: options.timeout || 180000 }, async () => {
    const pages = [], room = new Room();
    const open = async (by, o = {}) => { const p = await openPage(room, by, o); pages.push(p); return p; };
    try {
      await run({ page: await open('alice', { name: 'Alice', ...options }), open, room, home });
      assert.deepEqual(pages.flatMap(p => p.errors), [], 'the page reported errors');
    } catch (err) {
      fs.mkdirSync(PICTURES, { recursive: true });
      for (const [i, p] of pages.entries()) {
        await draw(p).catch(() => {});
        await p.waitForTimeout(400).catch(() => {});
        await p.screenshot({ path: path.join(PICTURES, `${name.replace(/[^a-z0-9]+/gi, '-').slice(0, 60)}-${i + 1}.png`), timeout: 20000 }).catch(() => {});
      }
      const said = pages.flatMap(p => p.errors);
      if (said.length && err.message !== 'the page reported errors') err.message += `\n\nThe page also reported:\n${said.join('\n')}`;
      throw err;
    } finally { for (const p of pages) await p.context().close(); }
  });
}

// Opens FarBank for player `by`:
//   size [w, h], touch, reduced (motion), name (online), store ({ key: text } in the browser's storage),
//   first (someone who has never been here), offline (the online service can't be reached),
//   agent (what the browser says it is), at (what follows the address, or a whole address), draw (really draw the picture: slow without a graphics card)
async function openPage(room, by, o) {
  const [width, height] = o.size || [1200, 800];
  const context = await browser.newContext({ viewport: { width, height }, hasTouch: !!o.touch, isMobile: !!o.touch, ...(o.agent ? { userAgent: o.agent } : {}), reducedMotion: o.reduced ? 'reduce' : 'no-preference', permissions: ['clipboard-read', 'clipboard-write'], acceptDownloads: true });
  const page = await context.newPage();
  page.errors = []; page.touch = !!o.touch;
  page.on('pageerror', e => page.errors.push(`${by}: ${e.message}${(e.stack || '').split('\n').slice(1, 3).join('')}`));
  page.on('console', m => { if (m.type() === 'error' && !(o.offline && /online|ERR_/i.test(m.text()))) page.errors.push(`${by}: ${m.text()}`); });
  await context.route('**/*', (route, req) => {
    const url = req.url();
    if (url.startsWith(home) || /^(blob|data):/.test(url)) return route.continue();
    const lib = /cdn\.jsdelivr\.net\/npm\/three@[^/]+\/build\/([\w.]+)$/.exec(url);
    if (lib) return route.fulfill({ path: path.join(THREE, 'build', lib[1]), contentType: 'text/javascript' });
    if (!o.offline) page.errors.push(`${by}: asked the outside for ${url}`);
    return route.abort();
  });
  if (!o.offline) await room.attach(page, by);
  const store = { ...(o.first ? {} : { 'farbank.v1': '{"v":1}', 'farbank-zoom-told': '1' }), ...(o.name ? { 'farbank.online.name': JSON.stringify(o.name) } : {}), ...o.store };
  await page.addInitScript(store => { for (const [k, v] of Object.entries(store)) if (localStorage.getItem(k) === null) localStorage.setItem(k, v); }, store);
  await page.goto(/^http/.test(o.at || '') ? o.at : home + (o.at || ''), { waitUntil: 'load' });
  await ready(page, o.offline);
  if (!o.draw) await dontDraw(page);
  return page;
}

const ready = async (page, offline = false) => {
  await until(page, offline => window.__farbank?.stage && document.getElementById('loading').hidden && (offline || window.__farbank.online.status === 'ready'), offline, 90000, 'FarBank to open');
};

// Everything runs as it does for a player, except the drawing itself, which takes long without a graphics card.
export const dontDraw = page => page.evaluate(() => { const pr = window.__farbank.stage.pr; pr.__draw = pr.render; pr.render = (scene, camera) => { scene.updateMatrixWorld(); camera.updateMatrixWorld(); }; });
export const draw = page => page.evaluate(() => { const pr = window.__farbank.stage.pr; if (pr.__draw) { pr.render = pr.__draw; pr.__draw = null; } });

// ---- looking ------------------------------------------------------------------------------------------

export async function until(page, fn, arg, ms = 20000, what = '') {
  try { await page.waitForFunction(fn, arg, { timeout: ms, polling: 60 }); } catch (err) {
    throw new Error(`waited ${ms / 1000} s for ${what || fn}: ${err.message.split('\n')[0]}`);
  }
}
// ask(page, ({ app, online, stage }, arg) => …) reads the game's own state
export const ask = (page, fn, arg = null) => page.evaluate(`(${fn})(window.__farbank, ${JSON.stringify(arg)})`);
export const shown = (page, id) => until(page, id => { const e = document.getElementById(id); return e.tagName === 'DIALOG' ? e.open && !e.classList.contains('arriving') : !e.hidden && e.getClientRects().length > 0; }, id, 30000, `#${id} to show`);      // and a sheet on ropes to have come down
export const gone = (page, id) => until(page, id => { const e = document.getElementById(id); return e.tagName === 'DIALOG' ? !e.open : e.hidden || !e.getClientRects().length; }, id, 30000, `#${id} to go`);
export const textOf = (page, id) => page.evaluate(id => document.getElementById(id).textContent.replace(/\s+/g, ' ').trim(), id);
export const moves = page => ask(page, ({ app }) => app.game.moves.map(m => (m.kind === 'swap' ? 'swap' : m.cell)));
export const playing = page => until(page, () => { const { app, stage } = window.__farbank || {}; return app?.phase === 'play' && !app.starting && !stage.raising.busy; }, null, 60000, 'a game to begin');
export const myTurn = page => until(page, () => { const { app } = window.__farbank || {}; return app?.phase === 'over' || (app?.phase === 'play' && !app.thinking && !app.starting && app.seats[app.game.toMove] === 'human'); }, null, 60000, 'my turn');

// ---- doing --------------------------------------------------------------------------------------------

export const press = (page, what) => (page.touch ? page.tap(what) : page.click(what));

// Sets the menu: pick(page, { mode: 'cpu', size: 7, level: 1, side: 'wood', clock: 0, grade: 3, swap: false })
export const pick = (page, choices) => page.evaluate(choices => {
  for (const [k, v] of Object.entries(choices)) {
    if (k === 'swap' || k === 'coach') { const box = document.getElementById(`opt-${k}`); if (box.checked !== v) box.click(); continue; }
    const e = document.querySelector(`#f-${k} input[value="${v}"]`);
    if (!e) throw new Error(`the menu has no ${k} ${v}`);
    e.click();
  }
}, choices);
export async function start(page, choices) {
  await pick(page, choices);
  await page.evaluate(() => { window.__was = window.__farbank.app.game; });
  await press(page, '#menu-start');
  const begun = () => window.__farbank.app.game && window.__farbank.app.game !== window.__was;
  await until(page, `(${begun})() || document.getElementById('confirm').open`, null, 60000, 'a new game');
  if (await page.evaluate(() => document.getElementById('confirm').open)) await press(page, '#confirm-ok');       // leaving the one under way
  await until(page, begun, null, 60000, 'a new game');
  await playing(page);
}

// Builds on a cell: a click with a mouse; on a touch screen, a tap to aim and a second to build.
export async function build(page, cell) {
  const n = (await moves(page)).length;
  const at = await ask(page, ({ stage }, c) => { const p = stage.toScreen(...stage.board.cellPos(c)); return [p.x, p.y]; }, cell);
  if (page.touch) { await page.touchscreen.tap(...at); await page.waitForTimeout(160); await page.touchscreen.tap(...at); } else await page.mouse.click(...at);
  await until(page, n => window.__farbank.app.game.moves.length > n, n, 15000, `a piece to be built on cell ${cell}`);
}
// Lets time go by in the world, faster than it does: the moss grows, the animals come and go.
export const timePasses = (page, seconds) => ask(page, ({ stage }, s) => { for (let t = 0; t < s; t += 0.05) stage.frame(0.05, performance.now() / 1000); }, seconds);
// A good move for whoever is to play, thought up beside the game.
export const think = (page, level = 7) => page.evaluate(async level => {
  const { app: { game: g }, brain } = window.__farbank;
  const r = await brain.think({ n: g.n, cells: g.cells, toMove: g.toMove, level, swapAllowed: false, swapRule: false });
  return r.move ?? r.cell ?? r;
}, level);

// Two people at one match, and a move of one come over to the other.
export const together = async (...pages) => { for (const p of pages) { await until(p, () => window.__farbank?.online?.phase === 'playing', null, 30000, 'the match to begin'); await playing(p); } };
export const hasMoves = (page, n) => until(page, n => window.__farbank?.app.game?.moves.length === n, n, 20000, `move ${n} to come over`);
