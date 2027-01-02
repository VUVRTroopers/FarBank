// The old man's notebook, open on his desk. It is picked up off the table in the cabin's window (window-seat.js), laid
// on a table that fills the screen, and its cover opens. Two pages lie side by side where there is room, one
// where there isn't; leaves turn on the spine. What it holds comes from notebook.js, and his words from
// notebook-words.js.
//
// The pages, in order: the photos inside the cover, the title page, the games (oldest first, so a game
// just finished is the last thing written), the crests, the trail of Training's stages, and his sketches of
// what has been seen from the cabin. What has been added since the book was last open is written in as you
// come to it.
//
// Every drawing has the colour of the page painted behind it, so that a browser that darkens pages leaves
// each a drawing on its own piece of paper.

import { WOOD } from './hex.js';
import { markArt, paintArt, icon, mug, mugArt, mark } from './sprites.js';
import { SIZES, rankOf } from './marks.js';
import { levelName } from './levels.js';
import { GRADES } from './puzzles.js';
import { SKETCH, SHEET } from './sketch-set.js';
import { gameOf, PHOTO_IDS } from './notebook.js';
import { PHOTO_W, PHOTO_H } from './album.js';
import { PAGES, PHOTOS, SIGHTS, heading, remark } from './notebook-words.js';

const PAPER = '#f1e3c4', INK = '#4a2e18', SOFT = '#8a6a48', FAINT = '#c9b083';
const RED = '#b04a30', RED_THIN = '#d9a184', BLUE = '#4a6c8c', BLUE_THIN = '#a3b3b8';

// ---- by dark ---------------------------------------------------------------------------------------------
// Some browsers darken every page they show, whether it asks for that or not: the paper, but none of the drawings on
// it, which would then lie there on pale squares. So where one does (it gives itself away by what it calls the
// colour of an empty page), the book is read by lamplight: dark paper, and everything drawn on it in pale ink.

const darkened = () => {
  const e = el('i'); e.style.cssText = 'display:none;color-scheme:light;background-color:canvas'; document.body.append(e);
  const c = getComputedStyle(e).backgroundColor; e.remove();
  return /^rgb/.test(c) && c !== 'rgb(255, 255, 255)';
};

const lin = v => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
const gam = v => { v = Math.min(1, Math.max(0, v)); return Math.round(255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055)); };
// A colour as it is by lamplight: light for dark and dark for light, the hue kept (in Oklab), and whatever is
// strongly coloured, a flag or a gem, left as it is but never dim. Snow stays snow.
function lamplit(r, g, b) {
  const R = lin(r), G = lin(g), B = lin(b), l = Math.cbrt(0.4122 * R + 0.5363 * G + 0.0515 * B), m = Math.cbrt(0.2119 * R + 0.6807 * G + 0.1074 * B), n = Math.cbrt(0.0883 * R + 0.2817 * G + 0.63 * B);
  const L = 0.2105 * l + 0.7936 * m - 0.0041 * n, x = 1.978 * l - 2.4286 * m + 0.4506 * n, y = 0.0259 * l + 0.7828 * m - 0.8087 * n, strong = Math.hypot(x, y) > 0.105;
  if (L > 0.955) return [r, g, b];
  const K = strong ? Math.max(L, 0.6) : 1.19 - 0.98 * L, f = strong ? 1 : K < 0.4 ? 0.7 : 1;
  const p = (K + 0.3963 * x * f + 0.2158 * y * f) ** 3, q = (K - 0.1056 * x * f - 0.0639 * y * f) ** 3, t = (K - 0.0895 * x * f - 1.2915 * y * f) ** 3;
  return [gam(4.0767 * p - 3.3077 * q + 0.231 * t), gam(-1.2684 * p + 2.6098 * q - 0.3413 * t), gam(-0.0042 * p - 0.7034 * q + 1.7076 * t)];
}
const DARK_PAPER = `rgb(${lamplit(...PAPER.match(/\w\w/g).map(x => parseInt(x, 16))).join(',')})`;

function byLamplight(c) {
  const g = c.getContext('2d'), d = g.getImageData(0, 0, c.width, c.height), a = d.data, known = new Map();
  for (let i = 0; i < a.length; i += 4) {
    if (!a[i + 3]) continue;
    const key = a[i] << 16 | a[i + 1] << 8 | a[i + 2];
    let v = known.get(key);
    if (!v) known.set(key, v = lamplit(a[i], a[i + 1], a[i + 2]));
    a[i] = v[0]; a[i + 1] = v[1]; a[i + 2] = v[2];
  }
  g.putImageData(d, 0, 0);
  return c;
}

const TILT = [-2.5, 1.6, 1.8, -1.4, -1, 2];                                  // how straight each photo was put in, in degrees
// A photo as it comes out on paper: a little faded and warm, and bright enough to see by lamplight.
function develop(img) {
  const c = el('canvas'), g = c.getContext('2d');
  c.width = PHOTO_W; c.height = PHOTO_H;
  g.drawImage(img, 0, 0, PHOTO_W, PHOTO_H);
  const d = g.getImageData(0, 0, PHOTO_W, PHOTO_H), a = d.data, lum = (r, g, b) => 0.299 * r + 0.587 * g + 0.114 * b, count = new Uint32Array(256), all = a.length / 4;
  for (let i = 0; i < a.length; i += 4) count[Math.round(lum(a[i], a[i + 1], a[i + 2]))]++;
  const share = q => { let n = 0, v = 0; while (v < 255 && (n += count[v]) < q * all) v++; return v / 255; };
  const mid = Math.max(0.02, share(0.5)), gain = 0.88 / Math.max(0.64, share(0.97)) / 255, gamma = mid < 0.34 ? Math.max(0.66, Math.log(0.34) / Math.log(mid)) : 1;
  for (let i = 0; i < a.length; i += 4) {
    const v = [0, 1, 2].map(k => Math.min(1, a[i + k] * gain) ** gamma), l = lum(...v), old = [1.08 * l + 0.03, 0.93 * l + 0.015, 0.72 * l], dark = [0.1, 0.076, 0.06];
    for (let k = 0; k < 3; k++) a[i + k] = 255 * (dark[k] + 0.89 * (0.64 * (l + (v[k] - l) * 0.69) + 0.36 * Math.min(1, old[k])));
  }
  g.putImageData(d, 0, 0);
  return c;
}

const GEMS = ['#ef9a35', '#12834a', '#6cc4f0', '#a05fdc'];                   // the boards, as on a crest
const CHAPTERS = [['title', 'book', 'The first page'], ['games', 'ledger', PAGES.games], ['crests', 'crest', PAGES.crests], ['trail', 'trail', PAGES.trail], ['sketches', 'paw', PAGES.sketches]];

const el = (tag, cls = '', html = '') => { const e = document.createElement(tag); if (cls) e.className = cls; if (html) e.innerHTML = html; return e; };
const text = (tag, cls, words) => { const e = el(tag, cls); e.textContent = words; return e; };
const fullDay = t => new Date(t).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
const day = t => new Date(t).toLocaleDateString(undefined, { day: 'numeric', month: 'short', ...(Date.now() - t > 3e10 && { year: 'numeric' }) });
const span = ms => { const s = Math.round(ms / 1000); return s < 3600 ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` : `${Math.floor(s / 3600)} h ${Math.round((s % 3600) / 60)} min`; };
const board = n => `${n} × ${n}`;

let sheet = null;                       // the sketches, once they have loaded
function sketches() {
  if (!sheet) sheet = new Promise(done => { const i = new Image(); i.onload = () => done(i); i.onerror = () => done(null); i.src = SHEET; });
  return sheet;
}

export class Book {
  // `mark` gives the player's crests; `play(record)` opens a game; `keep(button)` saves a copy, `bring()` opens one.
  constructor({ dialog, notebook, sightings, sound, still, mark: marks, play, keep, bring, from, opening, covers, closed }) {
    Object.assign(this, { dialog, notebook, sightings, sound, still, marks, play, keep, bring, from, opening, covers, closed });
    this.at = 0;                        // the page on the right, or the only one
    this.busy = null; this.moving = new Set(); this.written = new Set();
    this.photos = new Map(); this.held = null;
    this.up = false;
    dialog.addEventListener('cancel', e => { e.preventDefault(); if (this.held) this.putBack(); else this.shut(); });
    dialog.addEventListener('close', () => this.away());
    dialog.addEventListener('keydown', e => this.key(e));
    addEventListener('resize', () => { if (this.up) { clearTimeout(this.resizing); this.resizing = setTimeout(() => this.relay(), 120); } });
  }

  // ---- the table it lies on --------------------------------------------------------------------------

  build() {
    const d = this.dialog;
    d.innerHTML = `
      <div class="nb-desk" aria-hidden="true"><canvas class="nb-planks"></canvas><i class="nb-lamp"></i>
        <div class="nb-thing nb-mug">${mug({ cup: false })}<canvas></canvas></div><canvas class="nb-thing nb-pot"></canvas><canvas class="nb-thing nb-specs"></canvas><canvas class="nb-thing nb-pipe"></canvas><canvas class="nb-thing nb-tile-w"></canvas><canvas class="nb-thing nb-tile-s"></canvas></div>
      <div class="nb-table"><div class="nb-book" tabindex="-1">
        <nav class="nb-tabs">${CHAPTERS.map(([id, ic, name]) => `<button type="button" class="nb-tab" data-ch="${id}" aria-label="${name}" title="${name}">${icon(ic)}</button>`).join('')}</nav>
        <i class="nb-board left"></i><i class="nb-board right"></i><i class="nb-edge left"></i><i class="nb-edge right"></i>
        <div class="nb-slot left"></div><div class="nb-slot right"></div>
        <button type="button" class="nb-corner back" aria-label="Page back"></button><button type="button" class="nb-corner on" aria-label="Next page"></button>
      </div></div>
      <button type="button" class="wbtn sq nb-close" aria-label="Close the notebook">${icon('close')}</button>`;
    const q = s => d.querySelector(s);
    this.book = q('.nb-book'); this.left = q('.nb-slot.left'); this.right = q('.nb-slot.right'); this.table = q('.nb-table');
    this.back = q('.nb-corner.back'); this.on = q('.nb-corner.on');
    paintArt(q('.nb-mug canvas'), mugArt(), 3);
    for (const [name, art, u] of [['pot', POT, 3], ['specs', SPECS, 3], ['pipe', PIPE, 3], ['tile-w', TILE_W, 3], ['tile-s', TILE_S, 3]]) paintArt(q(`.nb-${name}`), pixels(art), u);
    q('.nb-close').addEventListener('click', () => this.shut());
    this.back.addEventListener('click', () => this.turn(-1));
    this.on.addEventListener('click', () => this.turn(1));
    for (const b of d.querySelectorAll('.nb-tab')) b.addEventListener('click', () => this.go(b.dataset.ch));
    d.addEventListener('click', e => { if (this.up && !e.target.closest('.nb-book, .nb-close, .nb-held')) this.shut(); });
    // a finger drawn across turns the page
    let down = null;
    this.table.addEventListener('pointerdown', e => { down = e.isPrimary && e.button === 0 ? { x: e.clientX, y: e.clientY, t: performance.now() } : null; });
    this.table.addEventListener('pointerup', e => {
      if (!down) return;
      const dx = e.clientX - down.x, dy = e.clientY - down.y;
      if (Math.abs(dx) > 36 && Math.abs(dx) > 1.6 * Math.abs(dy) && performance.now() - down.t < 900) { this.swiped = performance.now(); this.turn(dx < 0 ? 1 : -1); }
      down = null;
    });
    this.table.addEventListener('click', e => { if (performance.now() - (this.swiped || -1e4) < 350) { e.stopPropagation(); e.preventDefault(); } }, true);
  }

  // How big a page can be, and whether two lie side by side.
  measure() {
    this.dim = darkened();
    this.dialog.classList.toggle('dim', this.dim); this.dialog.style.setProperty('--parch', this.dim ? DARK_PAPER : '');
    const W = innerWidth, H = innerHeight, d = this.dialog.style;
    const wide = W >= 640 && W > H * 1.12, low = H < 480;
    let pw, ph;
    if (wide) { ph = Math.min(780, H - (low ? 34 : 84)); pw = Math.min(560, (W - (low ? 148 : W >= 1160 ? 340 : 190)) / 2, ph * (low ? 1.2 : 0.74)); }
    else { pw = Math.min(520, W - 38); ph = Math.min(pw * 1.78, H - 138); }
    pw = Math.floor(pw / 2) * 2; ph = Math.floor(ph / 2) * 2;
    const slim = !wide && pw < 336, snug = wide && !low && pw < 470;
    Object.assign(this, { wide, low, slim, snug, pw, ph });
    d.setProperty('--pw', `${pw}px`); d.setProperty('--ph', `${ph}px`);
    this.dialog.classList.toggle('wide', wide); this.dialog.classList.toggle('low', low); this.dialog.classList.toggle('slim', slim); this.dialog.classList.toggle('snug', snug);
    const c = this.dialog.querySelector('.nb-planks'), u = 4;
    if (c.width !== Math.ceil(W / u) || c.height !== Math.ceil(H / u)) planks(c, Math.ceil(W / u), Math.ceil(H / u));
  }

  // ---- what is in it -------------------------------------------------------------------------------------

  // Read the notebook again and lay out its pages.
  load() {
    const b = this.data = this.notebook.read(), mk = this.marks();
    if (this.readAt === undefined) this.readAt = b.read;
    const seen = this.sightings.all, count = ids => ids.reduce((n, id) => n + (seen[id] || 0), 0);
    this.sights = SIGHTS.map(s => { const t = Math.min(...s.ids.map(id => b.seen[id] || Infinity)); return { ...s, count: count(s.ids) + count(s.more || []), t: t < Infinity ? t : 0 }; });
    this.crests = SIZES.map((n, size) => { const rank = rankOf(mk, n), e = b.best[n]; return { n, size, rank, t: e && e.rank === rank ? e.t : 0 }; });
    const pages = [], add = (ch, make) => pages.push({ ch, make });
    const fits = Math.max(2, Math.floor((this.ph - (this.low ? 44 : 82)) / (this.low ? 92 : this.wide ? 104 : this.slim ? 124 : 116))), draws = this.low ? 4 : 6;
    add('cover', () => this.photosPage());
    add('title', () => this.title());
    // the newest games fill the last pages, so what is short is the beginning
    const open = this.wide ? 2 * fits : fits, N = b.games.length;
    for (let end = N - Math.floor(Math.max(0, N - 1) / open) * open; end <= N; end += open) {
      const list = b.games.slice(Math.max(0, end - open), end);
      add('games', () => this.gamesPage(list.slice(0, fits), true));
      if (this.wide) add('games', () => (list.length > fits ? this.gamesPage(list.slice(fits), false) : this.ruled()));
    }
    add('crests', () => this.crestsPage());
    add('trail', () => this.trailPage());
    for (let i = 0; i < SIGHTS.length; i += draws) { const list = this.sights.slice(i, i + draws); add('sketches', () => this.sketchPage(list, !this.wide || (i / draws) % 2 === 0, draws)); }
    if (this.wide && pages.length % 2) add('sketches', () => this.empty(PAGES.more));
    this.pages = pages;
  }

  // The first page of a chapter; the games open at the last thing written.
  placeOf(ch) {
    const i = ch === 'games' ? this.pages.findLastIndex(p => p.ch === ch) : this.pages.findIndex(p => p.ch === ch);
    return this.wide ? i - (i % 2) : i;
  }

  // Where to open it: at whatever is new, a photo before anything, then the last game written; else at the beginning,
  // which is the title: on a tall screen the inside of the cover is a page back from it.
  placeToOpen() {
    const b = this.data, after = t => t > this.readAt, title = this.placeOf('title');
    if (Object.values(b.photos).some(t => t > (this.readAt || 0))) return 0;
    if (!this.readAt) return title;
    if (b.games.some(e => after(e.t))) return this.placeOf('games');
    if (this.crests.some(c => after(c.t))) return this.placeOf('crests');
    if (Object.values(b.stages).some(e => after(e.t))) return this.placeOf('trail');
    const k = this.sights.findIndex(s => after(s.t));
    if (k >= 0) { const i = this.pages.findIndex(p => p.ch === 'sketches') + Math.floor(k / (this.low ? 4 : 6)); return this.wide ? i - (i % 2) : i; }
    return title;
  }

  page(i) {
    const p = this.pages[i];
    if (!p) return el('div', 'nb-page none');
    const e = p.make(), side = this.wide ? (i % 2 ? 'right' : 'left') : 'right';
    e.classList.add('nb-page', side, `of-${p.ch}`);
    if (p.ch !== 'cover' && p.ch !== 'title') e.append(text('span', 'nb-no', String(i)));
    return e;
  }

  // Something not seen before in this book: it is written in when its page is first open.
  fresh(e, id, t, since = this.readAt) { if (t > since && !this.written.has(id) && !this.still()) { e.classList.add('wet'); e.dataset.ink = id; } return e; }

  ruled() { return el('section', 'ruled'); }
  empty(words = '') { const p = el('section'); if (words) p.append(text('p', 'nb-more', words)); return p; }

  // The inside of the cover: the board's own pattern.
  lining() { const p = el('section'), c = endpaper(this.pw, this.ph); p.append(this.dim ? byLamplight(c) : c); return p; }

  // And six places on it for photos (album.js). One that isn't there yet says nothing of what it may be.
  photosPage() {
    const p = this.lining(), b = this.data, words = this.low ? 30 : 56;
    const size = across => { const W = this.pw / across, H = (this.ph - 14) * across / PHOTO_IDS.length; return { across, W, H, w: Math.round(Math.min(W * 0.82, (H - words) * PHOTO_W / PHOTO_H)) }; };
    const { across, W, H, w } = [size(2), size(3)].sort((x, y) => y.w - x.w)[0], h = Math.round(w * PHOTO_H / PHOTO_W);
    p.setAttribute('aria-label', 'Photos');
    PHOTO_IDS.forEach((id, i) => {
      const spot = el('div', 'nb-spot', '<i class="nb-mount"></i>'), t = b.photos[id];
      spot.style.left = `${W * (i % across + 0.5)}px`; spot.style.top = `${7 + H * (Math.floor(i / across) + 0.5)}px`;
      spot.firstChild.style.width = `${w}px`; spot.firstChild.style.height = `${h}px`;
      if (t) {
        const card = el('button', 'nb-print'), c = el('canvas');
        card.type = 'button'; card.style.transform = `rotate(${TILT[i]}deg)`; card.setAttribute('aria-label', `${PHOTOS[id]}, ${fullDay(t)}. Look closer.`);
        this.print(c, id, w);
        card.append(c, text('b', '', PHOTOS[id]));
        if (!this.low) card.append(text('small', '', fullDay(t)));
        card.addEventListener('click', () => this.lift(card, id, t));
        this.fresh(card, `p-${id}`, t, this.readAt || 0);
        spot.append(card);
      }
      p.append(spot);
    });
    return p;
  }

  // Photo `id`, `w` css pixels wide. One whose picture isn't here (it was brought by a link, which has no room for
  // pictures, or the browser had none) shows another of the same scene.
  print(c, id, w) {
    const k = Math.max(1, Math.ceil(w * (devicePixelRatio || 1) / PHOTO_W - 0.01));
    c.width = PHOTO_W * k; c.height = PHOTO_H * k; c.style.width = `${w}px`; c.style.height = `${w * PHOTO_H / PHOTO_W}px`;
    this.photo(id).then(pic => { if (!pic) return; const g = c.getContext('2d'); g.imageSmoothingEnabled = false; g.drawImage(pic, 0, 0, c.width, c.height); });
  }
  photo(id) {
    const url = this.notebook.picture(id), was = this.photos.get(id);
    if (was && was.url === url) return was.pic;
    const load = src => new Promise(done => { const i = new Image(); i.onload = () => done(develop(i)); i.onerror = () => done(null); i.src = src; });
    const pic = (url ? load(url) : import('./photo-set.js').then(m => load(m.STOCK[id]))).catch(() => null);
    this.photos.set(id, { url, pic });
    return pic;
  }

  // Taken off the page and held up to look at, until the next tap or key.
  async lift(card, id, t) {
    if (this.held || !this.up || this.busy) return;
    const dpr = devicePixelRatio || 1, room = Math.min(innerWidth * 0.9 - 26, (innerHeight * 0.9 - 84) * PHOTO_W / PHOTO_H, 900), k = Math.max(1, Math.floor(room * dpr / PHOTO_W));
    const box = el('div', 'nb-held'), big = el('div', 'nb-print'), c = el('canvas'), tilt = card.style.transform, a = card.getBoundingClientRect();
    const exact = PHOTO_W * k / dpr > room * 0.78;              // whole pixels, unless that leaves it small
    c.style.imageRendering = exact ? 'pixelated' : 'auto';
    this.print(c, id, exact ? PHOTO_W * k / dpr : Math.floor(room));
    big.append(c, text('b', '', PHOTOS[id]), text('small', '', fullDay(t)));
    box.append(el('i'), big); box.tabIndex = -1; box.setAttribute('role', 'img'); box.setAttribute('aria-label', `${PHOTOS[id]}, ${fullDay(t)}`);
    box.addEventListener('click', () => this.putBack());
    this.dialog.append(box);
    const from = `translate(${a.left + a.width / 2 - innerWidth / 2}px, ${a.top + a.height / 2 - innerHeight / 2}px) ${tilt} scale(${(card.offsetWidth / big.offsetWidth).toFixed(4)})`;
    this.held = { box, big, card, from };
    card.style.visibility = 'hidden';
    box.focus({ preventScroll: true });
    this.sound.play('page', { quick: true });
    this.run(box.firstChild, [{ opacity: 0 }, { opacity: 1 }], { duration: 260 });
    await this.run(big, [{ transform: from }, { transform: 'translate(0px, 0px) rotate(0deg) scale(1)' }], { duration: 320, easing: 'cubic-bezier(.3,.8,.3,1)' });
  }
  async putBack() {
    const h = this.held;
    if (!h || h.going) return;
    h.going = true;
    this.run(h.box.firstChild, [{ opacity: 1 }, { opacity: 0 }], { duration: 240 });
    await this.run(h.big, [{ transform: 'translate(0px, 0px) rotate(0deg) scale(1)' }, { transform: h.from }], { duration: 260, easing: 'cubic-bezier(.5,0,.5,1)' });
    if (this.held !== h) return;
    this.sound.play('page', { quick: true });
    this.letGo();
    if (this.up && h.card.isConnected) h.card.focus({ preventScroll: true });
  }
  letGo() { if (!this.held) return; this.held.box.remove(); this.held.card.style.visibility = ''; this.held = null; }

  title() {
    const b = this.data, p = el('section'), S = b.sum, saw = this.sights.filter(s => s.count).length;
    const pic = el('canvas', 'nb-frontis');
    this.paper(pic, SKETCH.w, SKETCH.h, this.low ? 2 : 3, 'rainbow');
    p.append(text('p', 'nb-place', PAGES.place), pic, text('h2', 'nb-title', PAGES.title));
    if (b.since) p.append(text('p', 'nb-since', PAGES.since.replace('{date}', new Date(b.since).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' }))));
    const list = el('ul', 'nb-sums');
    const add = (ic, n, words) => { const li = el('li', '', icon(ic)); li.append(text('b', '', n), text('span', '', words)); list.append(li); };
    add('ledger', S.games.toLocaleString(), S.games === 1 ? 'game' : 'games');
    add('crown', S.won.toLocaleString(), 'won');
    add('glass', S.ms >= 60000 ? span(S.ms) : '0:00', 'at the board');
    add('puzzle', S.solved.toLocaleString(), 'solved');
    add('paw', `${saw} of ${SIGHTS.length}`, 'seen');
    p.append(list);
    const row = el('div', 'nb-copy');
    for (const [act, ic, label] of [['keep', 'save', 'Save a copy of the notebook'], ['bring', 'open', 'Open a copy of the notebook']]) {
      const x = el('button', 'nb-glyph', icon(ic)); x.type = 'button'; x.title = label; x.setAttribute('aria-label', label); x.dataset.icon = ic;
      x.addEventListener('click', () => { this.sound.play('click'); this[act](x); });
      row.append(x);
    }
    p.append(row);
    return p;
  }

  gamesPage(list, first) {
    const p = el('section');
    p.append(text('h2', 'nb-h', first ? PAGES.games : ''));
    if (!list.length) { p.classList.add('ruled'); for (const w of PAGES.noGames) p.append(text('p', 'nb-none', w)); return p; }
    const ol = el('ol', 'nb-games');
    for (const e of list) {
      const li = el('li'), b = el('button', 'nb-game'); b.type = 'button';
      const c = el('canvas'), rec = gameOf(e, null), side = e.how === 'two' ? e.w : e.me;
      if (rec) tinyBoard(c, rec.game, this.slim ? 1 : this.low || this.snug || !this.wide ? 1.34 : 1.6);
      if (rec && this.dim) byLamplight(c);
      const head = text('b', 'nb-head', heading(e, levelName));
      if (e.how !== 'two' || e.w) head.insertAdjacentHTML('afterbegin', mark(side === WOOD ? 'wood' : 'stone'));
      const pic = el('span', 'nb-pic'), words = el('span', 'nb-words');
      pic.append(c);
      if (e.how === 'cpu' && e.up) { const m = el('canvas', 'nb-mini'); paintArt(m, markArt({ level: e.lv, size: SIZES.indexOf(e.n) }), 1); pic.append(m); }     // the game that won a crest
      words.append(head, text('span', 'nb-says', remark(e, levelName, new Date(e.t).getHours())), text('small', '', `${day(e.t)} · ${board(e.n)} · ${e.k} moves${e.ms && !this.slim ? ` · ${span(e.ms)}` : ''}`));
      b.append(pic, words);
      b.setAttribute('aria-label', `${heading(e, levelName)}, ${day(e.t)}, ${board(e.n)}, ${e.k} moves. Look back over it.`);
      b.addEventListener('click', () => this.open(e));
      this.fresh(b, `g${e.t}`, e.t);
      li.append(b); ol.append(li);
    }
    p.append(ol);
    return p;
  }

  crestsPage() {
    const p = el('section'), ul = el('ul', 'nb-crests');
    p.append(text('h2', 'nb-h', PAGES.crests));
    for (const { n, size, rank, t } of this.crests) {
      const li = el('li', rank ? '' : 'none'), c = el('canvas'), u = this.low ? 3 : 4;
      const art = markArt({ level: rank || 1, size });
      paintArt(c, rank ? art : pencilled(art), u);
      li.append(c, text('b', '', rank ? levelName(rank) : board(n)), text('small', '', rank ? `${board(n)}${t ? ` · ${day(t)}` : ''}` : ''));
      if (!rank) li.setAttribute('aria-label', `${board(n)}: none yet`);
      this.fresh(li, `c${n}.${rank}`, t).classList.toggle('seal', !!li.dataset.ink);
      ul.append(li);
    }
    p.append(ul);
    return p;
  }

  trailPage() {
    const p = el('section'), c = el('canvas', 'nb-map'), b = this.data;
    p.append(text('h2', 'nb-h', PAGES.trail), c);
    const w = this.pw - (this.low ? 36 : 52), h = this.ph - (this.low ? 52 : 92), done = GRADES.map((g, s) => (s && b.stages[s]) || null);
    const isNew = s => done[s] && done[s].t > this.readAt && !this.written.has(`s${s}`) && !this.still();
    const stops = trailMap(c, w, h, done, { hide: isNew });
    if (this.dim) byLamplight(c);
    p.append(text('p', 'sr-only', GRADES.slice(1).map((g, i) => { const e = done[i + 1]; return `${g.name}: ${e ? `cleared on ${Object.keys(e.by).map(n => board(n)).join(', ')}` : 'not yet'}`; }).join('. ')));
    stops.forEach((at, i) => {
      const s = i + 1;
      if (!isNew(s)) return;
      const f = el('canvas', 'nb-flag wet'); paintArt(f, pixels(FLAG), at.u); f.dataset.ink = `s${s}`;
      f.style.left = `${c.offsetLeft + at.x}px`; f.style.top = `${at.y}px`; f.dataset.x = at.x; f.dataset.y = at.y;
      p.append(f);
    });
    return p;
  }

  sketchPage(list, first, room) {
    const p = el('section'), ul = el('ul', `nb-sketches of${room}`);
    p.append(text('h2', 'nb-h', first ? PAGES.sketches : ''));
    const unit = this.low ? 1.25 : Math.min(2.4, Math.max(1.5, (this.pw - 70) / 2 / SKETCH.w));
    for (const s of list) {
      const li = el('li', s.count ? '' : 'none');
      if (s.count) {
        const c = el('canvas'); this.paper(c, SKETCH.w, SKETCH.h, unit, s.pic);
        const cap = text('b', '', s.name);
        if (s.count > 1) cap.append(text('small', '', ` ×${s.count}`));
        li.append(c, cap);
        this.fresh(li, `v${s.pic}`, s.t);
      } else { const gap = el('div', 'nb-gap'); gap.style.height = `${SKETCH.h * unit}px`; gap.append(text('p', '', s.not)); li.append(gap); }
      ul.append(li);
    }
    p.append(ul);
    return p;
  }

  // A sketch on a bit of the page's own paper.
  paper(c, w, h, u, name) {
    const dpr = devicePixelRatio || 1, k = Math.max(1, Math.round(u * dpr)), i = SKETCH.names.indexOf(name);
    c.width = w * k; c.height = h * k; c.style.width = `${w * k / dpr}px`; c.style.height = `${h * k / dpr}px`;
    const g = c.getContext('2d'); g.fillStyle = this.dim ? DARK_PAPER : PAPER; g.fillRect(0, 0, c.width, c.height);
    sketches().then(img => { if (!img) return; g.imageSmoothingEnabled = false; g.drawImage(img, (i % SKETCH.cols) * w, Math.floor(i / SKETCH.cols) * h, w, h, 0, 0, c.width, c.height); });
  }

  // ---- moving things -------------------------------------------------------------------------------------

  // Animate, then leave it as it ended. With Reduced motion it is simply there.
  async run(e, frames, o) {
    const last = frames[frames.length - 1], settle = () => { for (const [k, v] of Object.entries(last)) if (k !== 'offset' && k !== 'easing') e.style[k] = v; };
    if (this.still() || !e.animate) { settle(); return; }
    const a = e.animate(frames, { fill: 'both', easing: 'ease-in-out', ...o });
    this.moving.add(a);
    try { await a.finished; } catch { /* cut short */ }
    this.moving.delete(a);
    settle(); a.cancel();
  }
  hurry() { for (const a of [...this.moving]) a.finish(); }
  wait(ms) { return this.still() ? Promise.resolve() : new Promise(r => setTimeout(r, ms)); }

  async show() {
    if (this.up) return;
    if (!this.book) this.build();
    this.up = true;
    this.written.clear(); this.readAt = undefined;
    this.measure(); this.load();
    const start = this.placeToOpen();
    const first = this.placeOf('title');
    this.dialog.classList.add('closed'); this.dialog.classList.remove('leaving');
    this.lay(first);
    this.dialog.showModal();
    this.book.focus({ preventScroll: true });
    this.opening();
    const turnOn = async () => {
      const desk = this.dialog.querySelector('.nb-desk'), p = this.from(), W = innerWidth, H = innerHeight, dx = p ? p.x - W / 2 : 0, dy = p ? p.y - H / 2 : 0;
      const cover = this.cover(), mid = this.wide ? -this.pw / 2 : 0;
      this.run(desk, [{ opacity: 0 }, { opacity: 1 }], { duration: 420, easing: 'ease-out' }).then(() => { if (this.up) this.covers(true); });
      this.run(this.dialog.querySelector('.nb-close'), [{ opacity: 0 }, { opacity: 0, offset: 0.6 }, { opacity: 1 }], { duration: 1100 });
      // off his desk and down onto this one
      await this.run(this.book, [
        { transform: `translate(${dx + mid * 0.06}px, ${dy}px) rotate(-14deg) scale(0.06)`, opacity: 0, easing: 'cubic-bezier(.2,.7,.3,1)' },
        { opacity: 1, offset: 0.12 },
        { transform: `translate(${mid}px, -10px) rotate(1.5deg) scale(1.03)`, opacity: 1, offset: 0.82, easing: 'ease-in' },
        { transform: `translate(${mid}px, 0) rotate(0deg) scale(1)`, opacity: 1 }], { duration: 560 });
      if (!this.up) return;
      this.sound.play('book-down');
      await this.wait(110);
      if (!this.up) return;
      this.sound.play('book-open');
      this.run(this.book, [{ transform: `translate(${mid}px, 0)` }, { transform: 'translate(0, 0)' }], { duration: 640, easing: 'cubic-bezier(.4,.1,.3,1)' });
      await this.run(cover, [{ transform: 'rotateY(0deg)' }, { transform: 'rotateY(-180deg)' }], { duration: 640, easing: 'cubic-bezier(.45,.05,.35,1)' });
      cover.remove();
      this.dialog.classList.remove('closed');
      if (!this.up) return;
      if (start !== first) await this.flip(start);
      this.inkIn();
    };
    await (this.busy = turnOn());
    this.busy = null;
    this.notebook.opened();
  }

  async shut(then = null) {
    if (!this.up) { if (then) then(); return; }
    this.up = false;
    this.then = then;
    this.letGo();
    this.hurry();
    if (this.busy) { try { await this.busy; } catch { /* it was on its way open */ } }
    this.dialog.classList.add('leaving');
    this.covers(false);
    this.closed(!!then);
    if (!this.still()) {
      const p = this.from(), W = innerWidth, H = innerHeight, mid = this.wide ? -this.pw / 2 : 0, cover = this.cover(true);
      this.dialog.classList.add('closed');
      this.sound.play('book-shut');
      this.run(this.book, [{ transform: 'translate(0, 0)' }, { transform: `translate(${mid}px, 0)` }], { duration: 430 });
      await this.run(cover, [{ transform: 'rotateY(-180deg)' }, { transform: 'rotateY(0deg)' }], { duration: 430, easing: 'cubic-bezier(.5,0,.6,1)' });
      this.run(this.dialog.querySelector('.nb-desk'), [{ opacity: 1 }, { opacity: 0 }], { duration: 380 });
      this.run(this.dialog.querySelector('.nb-close'), [{ opacity: 1 }, { opacity: 0 }], { duration: 160 });
      await this.run(this.book, [
        { transform: `translate(${mid}px, 0) scale(1)`, opacity: 1 },
        { opacity: 1, offset: 0.86 },
        { transform: `translate(${(p ? p.x - W / 2 : 0) + mid * 0.06}px, ${p ? p.y - H / 2 : 0}px) rotate(-14deg) scale(0.06)`, opacity: 0 }], { duration: 400, easing: 'cubic-bezier(.5,0,.8,.5)' });
      cover.remove();
    }
    if (this.dialog.open) this.dialog.close();
  }

  // Closed, however it came about (another dialog's doing, or its own).
  away() {
    if (this.up) { this.up = false; this.hurry(); this.covers(false); this.closed(false); }
    this.letGo();
    this.dialog.classList.remove('leaving', 'closed');
    for (const c of this.dialog.querySelectorAll('.nb-cover, .nb-leaf')) c.remove();
    for (const s of [this.left, this.right]) if (s) s.replaceChildren();
    const then = this.then; this.then = null;
    if (then) then();
  }

  // The front cover, hung on the spine: leather outside, and inside it whatever lies on the left.
  cover(open = false) {
    const c = el('div', 'nb-cover', '<div class="nb-face out"><canvas></canvas></div><div class="nb-face in"></div>');
    leather(c.querySelector('canvas'), this.pw + 16, this.ph + 16);
    const inside = c.querySelector('.in'), lies = this.wide ? (open && this.left.firstChild) || this.page(0) : this.lining();
    lies.classList.add('nb-page', 'left', 'of-cover');
    inside.append(lies);
    if (open) c.style.transform = 'rotateY(-180deg)';
    this.book.append(c);
    return c;
  }

  // Put the open pages down as they are, with nothing moving.
  lay(i) {
    this.at = i;
    if (this.wide) { this.left.replaceChildren(this.page(i)); this.right.replaceChildren(this.page(i + 1)); } else this.right.replaceChildren(this.page(i));
    this.told();
  }

  // The ribbons, corners and thickness of paper on each side, for the pages open now.
  told() {
    const i = this.at, step = this.wide ? 2 : 1, n = this.pages.length, here = new Set([this.pages[i]?.ch, this.wide && this.pages[i + 1]?.ch]);
    if (here.has('cover')) here.add('title');
    for (const b of this.dialog.querySelectorAll('.nb-tab')) { const is = here.has(b.dataset.ch); b.classList.toggle('here', is); if (is) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current'); }
    this.back.hidden = i - step < 0; this.on.hidden = i + step >= n;
    this.dialog.style.setProperty('--done', (n > step ? i / (n - step) : 0).toFixed(3));
  }

  turn(way) {
    const step = this.wide ? 2 : 1, to = this.at + way * step;
    if (!this.up || to < 0 || to >= this.pages.length) return;
    this.go(to);
  }

  // To a page, or a chapter by name.
  async go(to) {
    if (!this.up) return;
    if (typeof to === 'string') to = this.placeOf(to);
    if (this.busy) { this.hurry(); try { await this.busy; } catch { /* over */ } if (!this.up) return; }
    if (to === this.at) return;
    this.busy = this.flip(to);
    await this.busy;
    this.busy = null;
    this.inkIn();
  }

  // Leaves over, from the pages open now to page `to`: one for a neighbour, up to three for further off.
  async flip(to) {
    this.dry();
    if (this.still()) { this.lay(to); this.sound.play('page'); return; }
    const step = this.wide ? 2 : 1, on = to > this.at, k = Math.min(3, Math.abs(to - this.at) / step), leaves = [];
    const pages = this.wide ? [this.page(to), this.page(to + 1)] : [null, this.page(to)];
    const blank = side => { const b = el('section', `nb-page ${side}`); return b; };
    for (let j = 0; j < k; j++) {
      const L = el('div', 'nb-leaf', '<div class="nb-face front"></div><div class="nb-face back"></div><i></i>'), [front, back] = L.children;
      L.style.zIndex = on ? 20 - j : 20 + j;
      if (on) { front.append(j === 0 ? this.right.firstChild : blank('right')); back.append(this.wide && j === k - 1 ? pages[0] : blank('left')); }
      else { front.append(j === k - 1 ? pages[1] : blank('right')); back.append(this.wide && j === 0 ? this.left.firstChild : blank('left')); }
      L.style.transform = on ? 'rotateY(0deg)' : `rotateY(${this.wide ? -180 : -100}deg)`;
      leaves.push(L); this.book.append(L);
    }
    // what lies under the first leaf to lift
    if (on) this.right.replaceChildren(pages[1]); else if (this.wide) this.left.replaceChildren(pages[0]);
    this.at = to; this.told();
    const ms = k > 1 ? 360 : 520;
    await Promise.all(leaves.map(async (L, j) => {
      const late = j * 95;
      setTimeout(() => { if (this.up) this.sound.play('page', { quick: j < k - 1 }); }, late);
      const away = this.wide ? 'rotateY(-180deg)' : 'rotateY(-100deg)', home = 'rotateY(0deg)';
      const mid = this.wide ? 'rotateY(-88deg) skewY(-3deg)' : 'rotateY(-46deg) skewY(-3deg)';
      this.run(L.lastElementChild, [{ opacity: 0 }, { opacity: 0.32, offset: 0.5 }, { opacity: 0 }], { duration: ms, delay: late });
      await this.run(L, on ? [{ transform: home }, { transform: mid, offset: 0.5 }, { transform: away }] : [{ transform: away }, { transform: mid, offset: 0.5 }, { transform: home }], { duration: ms, delay: late, easing: 'cubic-bezier(.4,.1,.4,1)' });
    }));
    if (this.wide) this.left.replaceChildren(pages[0]);
    this.right.replaceChildren(pages[1]);
    for (const L of leaves) L.remove();
  }

  // ---- the ink ----------------------------------------------------------------------------------------------

  // Whatever is new on the open pages is written in, one thing after another.
  async inkIn() {
    const all = [...this.book.querySelectorAll('.nb-slot .wet')], wet = all.slice(-6), turn = this.inking = Symbol('ink');
    for (const w of all.slice(0, -6)) { this.written.add(w.dataset.ink); w.classList.remove('wet'); }        // a lot at once: the last few will do
    for (const w of wet) {
      if (!this.up || this.inking !== turn || !w.isConnected) return;
      this.written.add(w.dataset.ink);
      if (w.classList.contains('nb-flag')) {
        w.style.left = `${w.parentElement.querySelector('.nb-map').offsetLeft + Number(w.dataset.x)}px`; w.style.top = `${w.parentElement.querySelector('.nb-map').offsetTop + Number(w.dataset.y)}px`;
        w.classList.remove('wet'); this.sound.play('peg', { k: 4 });
        await this.run(w, [{ transform: 'translate(-1px, -26px)', opacity: 0 }, { transform: 'translate(0, 0)', opacity: 1, offset: 0.6 }, { transform: 'translate(0, -4px)', offset: 0.8 }, { transform: 'translate(0, 0)', opacity: 1 }], { duration: 420, easing: 'ease-in' });
      } else if (w.classList.contains('seal')) {
        w.classList.remove('wet'); setTimeout(() => { if (this.up) this.sound.play('seal'); }, 170);
        await this.run(w, [{ transform: 'scale(1.7)', opacity: 0 }, { transform: 'scale(0.96)', opacity: 1, offset: 0.55 }, { transform: 'scale(1)', opacity: 1 }], { duration: 380, easing: 'ease-in' });
      } else if (w.classList.contains('nb-print')) {                    // a photo, dropped into its place
        const tilt = w.style.transform;
        w.classList.remove('wet'); setTimeout(() => { if (this.up) this.sound.play('page', { quick: true }); }, 190);
        await this.run(w, [{ transform: `translate(6px, -40px) rotate(7deg) scale(1.16)`, opacity: 0 }, { opacity: 1, offset: 0.4 }, { transform: `translate(0px, 0px) ${tilt} scale(1)`, opacity: 1 }], { duration: 460, easing: 'cubic-bezier(.4,0,.5,1)' });
        w.style.transform = tilt;
      } else {
        this.sound.play('quill', { n: 7 });
        const quill = this.quill(w);
        w.classList.remove('wet');
        await this.run(w, [{ clipPath: 'inset(0 100% 0 0)' }, { clipPath: 'inset(0 0% 0 0)' }], { duration: 680, easing: 'linear' });
        w.style.clipPath = ''; quill.remove();
      }
      await this.wait(90);
    }
  }
  // Left before the ink was dry: it is all there when you come back.
  dry() {
    this.inking = null;
    for (const w of this.book.querySelectorAll('.nb-slot .wet')) { this.written.add(w.dataset.ink); w.classList.remove('wet'); }
  }

  // The quill, going across as it writes `w`.
  quill(w) {
    const q = el('canvas', 'nb-quill'), a = w.getBoundingClientRect(), b = this.book.getBoundingClientRect(), x = a.left - b.left, y = a.top - b.top;
    paintArt(q, pixels(QUILL), 2);
    this.book.append(q);
    const N = 14, frames = Array.from({ length: N + 1 }, (_, i) => ({ transform: `translate(${x + (a.width * i) / N}px, ${y + a.height * (0.45 + 0.28 * (i % 2 ? 1 : -1) * (0.5 + 0.5 * Math.sin(i * 2.1)))}px)` }));
    this.run(q, frames, { duration: 680, easing: 'linear' });
    return q;
  }

  // ---- doing things with it -----------------------------------------------------------------------------------

  open(e) {
    const rec = gameOf(e, names(e));
    if (!rec) { this.sound.play('deny'); return; }
    this.sound.play('click');
    this.shut(() => this.play(rec));
  }

  // The window changed shape, or something was added: the same chapter, laid out afresh.
  relay() {
    if (!this.up || this.busy) return;
    this.letGo();
    const was = this.wide;
    let ch = this.pages[this.at]?.ch; const k = this.at - this.pages.findIndex(p => p.ch === ch);
    this.dry(); this.measure(); this.load();
    if (was && !this.wide && ch === 'cover') ch = 'title';                // of the two that were open
    let i = Math.max(0, this.pages.findIndex(p => p.ch === ch));
    if (ch === 'games') i = this.placeOf('games'); else i = Math.min(this.pages.length - 1, i + k);
    this.lay(this.wide ? i - (i % 2) : i);
  }

  key(e) {
    const k = e.key;
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (this.held) { if (k === 'Enter' || k === ' ') this.putBack(); if (k !== 'Escape' && k !== 'Tab') e.preventDefault(); return; }
    if (k === 'ArrowRight' || k === 'PageDown') this.turn(1);
    else if (k === 'ArrowLeft' || k === 'PageUp') this.turn(-1);
    else if (k === 'Home') this.go('title');
    else if (k === 'End') this.go(this.wide ? this.pages.length - 2 : this.pages.length - 1);
    else return;
    e.preventDefault();
  }
}

// The names an old game is opened under.
function names(e) {
  const out = { 1: '', 2: '' };
  if (e.how === 'cpu') out[3 - e.me] = `Computer, ${levelName(e.lv)}`; else if (e.how === 'net' && e.foe) out[3 - e.me] = e.foe;
  return out;
}

// ---- small drawings ------------------------------------------------------------------------------------------

const PAL = { k: '#24150c', w: '#f4ecd8', W: '#d8c9a8', q: '#b9a888', b: '#5a3820', B: '#3b2415', g: '#8fa3ad', G: '#c9d6da', o: '#7a4f2c', O: '#9a6a3e', r: '#c8432b', R: '#8f2219', L: '#ef7a52', i: '#2b2f3a', I: '#4a5262', s: '#aab4ba', S: '#7c878e', D: '#565f66', p: PAPER, n: INK };
const pixels = rows => ({ w: rows[0].length, h: rows.length, px: rows.flatMap(r => [...r].map(ch => PAL[ch] || null)) });

const POT = [
  '..............kk....',
  '............kkwwk...',
  '...........kwwwWk...',
  '..........kwwwWqk...',
  '.........kwwwWqk....',
  '........kwwwWqk.....',
  '........kwwWWqk.....',
  '.......kwwWWqk......',
  '.......kwWWqk.......',
  '......kwWWqk........',
  '......kwWqk.........',
  '.....kwWqk..........',
  '.....kwqk...........',
  '....kwkk............',
  '...kkwkkkk..........',
  '..kGGkggGGk.........',
  '..kkkkkkkkk.........',
  '...kIiiiIk..........',
  '..kIIiiiiIk.........',
  '.kIGIiiiiiIk........',
  '.kIGIiiiiiIk........',
  '.kIIiiiiiiIk........',
  '.kIiiiiiiiIk........',
  '..kkkkkkkkk.........'];
const QUILL = [
  '........kk',
  '......kkwk',
  '.....kwwWk',
  '....kwwWk.',
  '....kwWqk.',
  '...kwWqk..',
  '...kwqk...',
  '..kwqk....',
  '..kkk.....',
  '.kk.......',
  'k.........'];
const SPECS = [
  '.kkkk....kkkk.',
  'k....k..k....k',
  'k.G..kkkk.G..k',
  'kG...k..kG...k',
  'k....k..k....k',
  '.kkkk....kkkk.',
  'k............k',
  '.kk........kk.'];
const PIPE = [
  '..............kkkkkk',
  '.kkkkk......kkooooOk',
  'kbooOObk..kkoooOOkk.',
  'kbBBBBbkkkoooOOkk...',
  'kbooooobbooOOkk.....',
  'kbooooooooOkk.......',
  '.kbooooookk.........',
  '..kkkkkkk...........'];
const TILE_W = [
  '...kkkkkk...',
  '..kLrrrrLk..',
  '.kLrrRrrrLk.',
  'kLrrrRrrrrLk',
  'kRRRRRRRRRRk',
  'kLrrrrrRrrLk',
  'kobrrrrRrbok',
  'kObbbbbbbbOk',
  '.kOobbbboOk.',
  '..kkkkkkkk..'];
const TILE_S = [
  '...kkkkkk...',
  '..kGssssGk..',
  '.kGsssSssGk.',
  'kGssSsssssGk',
  'kSSSSSSSSSSk',
  'kssDsssDsssk',
  'kSSSSSSSSSSk',
  'ksssDsssDssk',
  '.kSSSSSSSSk.',
  '..kkkkkkkk..'];
const FLAG = [
  'kkkkkk..',
  'kLLrrrk.',
  'krrrrRRk',
  'krrRRRk.',
  'kkkkkk..',
  'k.......',
  'k.......',
  'k.......',
  'k.......'];

const hash = (x, y, s = 0) => { const v = Math.sin(x * 127.1 + y * 311.7 + s * 74.7) * 43758.5453; return v - Math.floor(v); };

// His desk: broad old boards.
function planks(c, W, H) {
  c.width = W; c.height = H; c.style.width = `${W * 4}px`; c.style.height = `${H * 4}px`;
  const g = c.getContext('2d'), wood = [['#5a3a22', '#634127', '#4f321d', '#3a2414'], ['#553620', '#5f3d25', '#4a2f1b', '#372213'], ['#5e3d25', '#67452b', '#533521', '#3d2616']], T = 27;
  for (let y0 = -6, p = 0; y0 < H; y0 += T, p++) {
    const [base, hi, lo, gap] = wood[p % 3];
    g.fillStyle = base; g.fillRect(0, y0, W, T);
    g.fillStyle = hi; g.fillRect(0, y0, W, 1);
    g.fillStyle = gap; g.fillRect(0, y0 + T - 1, W, 1);
    for (let k = 0; k < Math.ceil(W / 9); k++) {              // the grain
      const x = Math.floor(hash(k, p) * W), y = y0 + 3 + Math.floor(hash(k, p, 1) * (T - 6)), len = 8 + Math.floor(hash(k, p, 2) * 34);
      g.fillStyle = hash(k, p, 3) > 0.62 ? hi : lo; g.fillRect(x, y, len, 1);
      if (hash(k, p, 4) > 0.7) g.fillRect(x + len, y + 1, Math.floor(len / 2), 1);
    }
    for (let k = 0; k < Math.ceil(W / 150); k++) {            // a knot here and there
      const x = Math.floor(hash(k, p, 7) * W), y = y0 + 8 + Math.floor(hash(k, p, 8) * (T - 16));
      g.fillStyle = lo; g.fillRect(x - 3, y - 1, 7, 3); g.fillRect(x - 2, y - 2, 5, 5); g.fillStyle = gap; g.fillRect(x - 1, y - 1, 3, 3);
    }
    const seam = Math.floor(hash(p, 3, 9) * W);
    g.fillStyle = gap; g.fillRect(seam, y0, 1, T); for (const s of [-4, 4]) for (const y of [5, T - 7]) g.fillRect(seam + s, y0 + y, 2, 2);
  }
}

// The cover: worn leather with a stitched edge, brass corners, and a hexagon of the gorge stamped in gold.
function leather(c, w, h) {
  const u = 3, W = Math.round(w / u), H = Math.round(h / u);
  c.width = W; c.height = H;
  const g = c.getContext('2d'), put = (x, y, col, a = 1, b = 1) => { g.fillStyle = col; g.fillRect(x, y, a, b); };
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const e = Math.min(x, y, W - 1 - x, H - 1 - y), v = hash(Math.floor(x / 2), Math.floor(y / 2)); put(x, y, e === 0 ? '#24140a' : e < 3 ? '#5b2f1a' : v > 0.93 ? '#7d4526' : v < 0.06 ? '#643520' : '#703c21'); }
  put(6, 1, '#4a2614', 1, H - 2); put(7, 1, '#8a5030', 1, H - 2);                                      // the hinge
  for (let x = 12; x < W - 6; x += 4) { put(x, 5, '#c99c62', 2); put(x, H - 6, '#c99c62', 2); }
  for (let y = 7; y < H - 7; y += 4) put(W - 6, y, '#c99c62', 1, 2);
  for (const [cx, sy] of [[W - 1, 0], [W - 1, H - 1]]) for (let j = 0; j < 12; j++) for (let i = 0; i < 12 - j; i++) { const X = cx - i, Y = sy ? sy - j : j; put(X, Y, i === 0 || j === 0 || i + j === 11 ? '#6d4a16' : i + j > 8 ? '#a87c2e' : (i === 4 && j === 4) ? '#6d4a16' : '#d9ac4c'); }
  // the stamp
  const gold = '#e2b95a', dim = '#a8792f', X0 = Math.round(W / 2) + 2, Y0 = Math.round(H * 0.42), R = Math.min(22, Math.floor(W * 0.24));
  const inHex = (x, y, r) => { const ax = Math.abs(x), ay = Math.abs(y); return ax <= r * 0.866 && ay <= r - ax * 0.577; };
  for (let y = -R; y <= R; y++) for (let x = -R; x <= R; x++) {
    if (!inHex(x, y, R)) continue;
    if (!inHex(x, y, R - 1.6)) { put(X0 + x, Y0 + y, y < 0 ? gold : dim); continue; }
    if (!inHex(x, y, R - 3.4)) continue;
    // two banks, the falls between them, and a pine on each
    const L = -R * 0.26 + Math.sin(y * 0.7), M = R * 0.26 + Math.sin(y * 0.6 + 2), top = -R * 0.05;
    if (y > top && x > L && x < M) { if ((x * 3 + Math.floor(y / 3) * 2) % 5 === 0) put(X0 + x, Y0 + y, gold); }
    else if (y > top && (x < L - 1 || x > M + 1)) { if ((x + y * 2) % 3) put(X0 + x, Y0 + y, dim); }
    else if (Math.abs(y - top) < 1 && (x < L || x > M)) put(X0 + x, Y0 + y, gold);
  }
  for (const s of [-1, 1]) { const x = X0 + Math.round(s * R * 0.52), y = Y0 - Math.round(R * 0.05); for (let j = 0; j < 9; j++) { const half = j % 3 + Math.floor(j / 3); put(x - half, y - 10 + j, gold, half * 2 + 1); } put(x, y - 1, gold, 1, 2); }
  g.fillStyle = gold; for (let x = -R; x <= R; x += 1) if (x % 2 === 0) g.fillRect(X0 + x, Y0 + R + 8, 1, 1);
}

// The paper pasted inside the cover: the board's own pattern, small.
function endpaper(w, h) {
  const c = el('canvas', 'nb-endpaper'), u = 3, W = Math.ceil(w / u), H = Math.ceil(h / u), g = c.getContext('2d');
  c.width = W; c.height = H;
  const put = (x, y, col) => { g.fillStyle = col; g.fillRect(x, y, 1, 1); };
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) put(x, y, '#c7a877');
  const PW = 14, PH = 12;
  for (let r = -1; r * PH < H + PH; r++) for (let q = -1; q * PW < W + PW; q++) {
    const X = q * PW + (r & 1 ? PW / 2 : 0), Y = r * PH, v = hash(q, r, 5), col = v < 0.13 ? '#b8694c' : v < 0.26 ? '#7f97a6' : null;
    for (let y = 0; y < 16; y++) for (let x = 0; x < 14; x++) {
      const ax = Math.abs(x - 6.5), ay = Math.abs(y - 7.5), d = ay + ax * 0.58;
      if (ax > 7 || d > 8.1) continue;
      if (d > 7 || ax > 6) put(X + x, Y + y, '#a88654'); else if (col && d < 4.6 && ax < 4.6) put(X + x, Y + y, col);
    }
  }
  return c;
}

// The board as he would jot it down: the winner's way across in full ink, the rest thinned.
function tinyBoard(c, game, u) {
  const { n, cells } = game, P = { 7: 6, 9: 5, 11: 4, 13: 3 }[n] || 4, Q = { 7: 5, 9: 4, 11: 3, 13: 3 }[n] || 3, W = 70, H = 43;
  const w = Math.round((n + (n - 1) / 2) * P), x0 = Math.floor((W - w) / 2) + 1, y0 = Math.floor((H - n * Q) / 2) + 1, way = new Set(game.path || []), px = new Array(W * H).fill(PAPER);
  const put = (x, y, col) => { if (x >= 0 && y >= 0 && x < W && y < H) px[y * W + x] = col; };
  for (let r = 0; r < n; r++) for (let q = 0; q < n; q++) {
    const i = r * n + q, X = x0 + q * P + Math.floor((r * P) / 2), Y = y0 + r * Q, a = P - 1, b = Math.max(2, Q - 1), v = cells[i];
    if (!v) { put(X + (a >> 1), Y + (b >> 1), FAINT); continue; }
    const col = way.size && !way.has(i) ? (v === WOOD ? RED_THIN : BLUE_THIN) : v === WOOD ? RED : BLUE;
    for (let y = 0; y < b; y++) for (let x = 0; x < a; x++) if (a < 4 || !((x === 0 || x === a - 1) && (y === 0 || y === b - 1))) put(X + x, Y + y, col);
  }
  for (let r = 0; r < n; r++) for (let y = 0; y < Q; y++) { const s = Math.floor((r * P) / 2); put(x0 + s - 2, y0 + r * Q + y - 1, RED); put(x0 + s + n * P, y0 + r * Q + y, RED); }
  for (let x = 0; x < n * P - 1; x++) { put(x0 + x, y0 - 2, BLUE); put(x0 + x + Math.floor(((n - 1) * P) / 2), y0 + n * Q, BLUE); }
  paintArt(c, { w: W, h: H, px }, u);
}

// A crest not won yet: only its outline, in pencil.
function pencilled(art) {
  const at = (x, y) => x >= 0 && y >= 0 && x < art.w && y < art.h && art.px[y * art.w + x];
  return { ...art, px: art.px.map((c, i) => { const x = i % art.w, y = (i - x) / art.w; return c && (!at(x - 1, y) || !at(x + 1, y) || !at(x, y - 1) || !at(x, y + 1)) && (x + y) % 3 ? '#b59a6c' : null; }) };
}

// ---- the trail ---------------------------------------------------------------------------------------------

// Where each stage stands on the map, from the river to the summit, and on which side its name goes.
const STOPS = [[0.13, 0.94, 1], [0.5, 0.875, 1], [0.86, 0.79, -1], [0.47, 0.71, 1], [0.12, 0.62, 1], [0.5, 0.535, 1], [0.87, 0.44, -1], [0.47, 0.355, 1], [0.15, 0.255, 1], [0.55, 0.1, 1]];

// The way up, drawn by hand: walked as far as it has been cleared, a flag at each stage done, and beside its
// name a stone in the colour of every board it was cleared on. Returns where the flags stand, in css pixels.
function trailMap(c, w, h, done, { hide }) {
  const dpr = devicePixelRatio || 1, k = Math.max(1, Math.round(2 * dpr)), u = k / dpr, W = Math.floor(w / u), H = Math.floor(h / u), g = c.getContext('2d');
  c.width = W * k; c.height = H * k; c.style.width = `${W * u}px`; c.style.height = `${H * u}px`;
  const put = (x, y, col, a = 1, b = 1) => { g.fillStyle = col; g.fillRect(Math.round(x) * k, Math.round(y) * k, a * k, b * k); };
  put(0, 0, PAPER, W, H);
  const at = STOPS.map(([x, y], i) => [Math.round(x * W), Math.round((h < 340 ? 0.95 - i * 0.097 : y) * (H - 14) + 9)]);       // on a short page, evenly apart
  // washes of colour, each with the uneven edge a brush leaves
  const tint = (hex, a) => { const f = i => Math.round(parseInt(hex.slice(i, i + 2), 16) * a + parseInt(PAPER.slice(i, i + 2), 16) * (1 - a)); return `rgb(${f(1)},${f(3)},${f(5)})`; };
  const rim = (y, seed) => Math.round(2 + 1.6 * Math.sin(y * 0.19 + seed) + 1.4 * Math.sin(y * 0.47 + seed * 3));
  // the mountain, ridge behind ridge, each with its shaded side hatched and its foot in mist
  const ridge = (peak, base, lean, seed, wash, ink) => {
    const line = x => Math.round((peak[1] + Math.abs(x / W - peak[0]) * lean + 0.035 * Math.sin(x * 0.11 + seed) + 0.02 * Math.sin(x * 0.31 + seed * 2)) * H), foot = Math.round(base * H), mist = Math.round(H * 0.075);
    for (let j = 0; j < foot; j++) {
      const from = rim(j, seed), to = W - rim(j, seed + 2), a = Math.min(1, Math.ceil(((foot - j) / mist) * 8) / 8);
      g.fillStyle = tint(wash, a);
      for (let x = from; x < to; x++) if (j >= line(x)) g.fillRect(x * k, j * k, k, k);
    }
    for (let x = 3; x < W - 3; x++) {
      const y = line(x);
      if (y >= foot - mist * 0.6) continue;
      put(x, y, ink); if (x / W > peak[0] && (x + Math.floor(seed)) % 4 === 0) for (let j = 2; j < 5 + hash(x, seed) * 9; j++) put(x - Math.floor(j / 2), y + j, ink);
    }
  };
  ridge([0.55, 0.045], 0.36, 0.42, 1, '#eadab6', '#a88a5c');
  ridge([0.16, 0.24], 0.52, 0.5, 4, '#e6d4ab', '#a08050');
  ridge([0.85, 0.42], 0.68, 0.46, 7, '#e2d0a2', '#9a7a4a');
  ridge([0.12, 0.6], 0.84, 0.36, 9, '#dccb98', '#8f7444');
  // snow on the top, the river at the foot
  for (let x = Math.round(W * 0.5); x < W * 0.62; x++) for (let j = 0; j < 5; j++) if (hash(x, j) > j * 0.2) put(x, Math.round(0.055 * H) + j + Math.abs(Math.round((x - W * 0.55) * 0.3)), '#fbf6e8');
  const river = x => Math.round(H * 0.905 + 4 * Math.sin(x * 0.05 + 1)), low = x => H - 1 - Math.round(1.5 + 1.5 * Math.sin(x * 0.13));
  for (let y = 0; y < H; y++) for (let x = rim(y, 5); x < W - rim(y, 8); x++) if (y >= river(x) && y <= low(x)) put(x, y, y === river(x) ? '#6d8f98' : (x * 2 + y * 7) % 23 < 5 && y % 3 === 0 ? '#e4eadc' : '#b9cfca');
  // trees, thicker low down, kept off the path and the names
  const nameW = s => GRADES[s + 1].name.length * 6 * (14 / 14) + 46;
  const clear = (x, y) => at.every(([X, Y], s) => Math.hypot(x - X, (y - Y) * 1.2) > 9 && !(y > Y - 7 && y < Y + 11 && (STOPS[s][2] > 0 ? x > X - 4 && x < X + nameW(s) / u * 0.62 + 12 : x < X + 6 && x > X - nameW(s) / u * 0.62 - 12)))
    && at.every(([X, Y], s) => { if (!s) return true; const [a, b] = at[s - 1], L = (X - a) ** 2 + (Y - b) ** 2, t = Math.max(0, Math.min(1, ((x - a) * (X - a) + (y - b) * (Y - b)) / L)); return Math.hypot(x - a - (X - a) * t, y - b - (Y - b) * t) > 6; });
  const trees = [];
  for (let i = 0; i < 150; i++) { const x = 5 + hash(i, 1) * (W - 10), y = H * (0.3 + 0.62 * Math.sqrt(hash(i, 2))); if (y < river(x) - 2 && clear(x, y - 3) && trees.every(t => Math.hypot(t[0] - x, (t[1] - y) * 1.6) > 6)) trees.push([Math.round(x), Math.round(y)]); }
  for (const [x, y] of trees.sort((a, b) => a[1] - b[1])) { put(x, y - 8, '#5b6b38'); put(x - 1, y - 7, '#7d8f4e', 2); put(x + 1, y - 7, '#5b6b38'); put(x - 1, y - 6, '#7d8f4e', 2); put(x + 1, y - 6, '#5b6b38'); put(x - 2, y - 5, '#7d8f4e', 3); put(x + 1, y - 5, '#5b6b38', 2); put(x - 2, y - 4, '#7d8f4e', 3); put(x + 1, y - 4, '#5b6b38', 2); put(x - 3, y - 3, '#5b6b38', 7); put(x, y - 2, '#6b4a2a', 1, 2); }
  // the path: trodden where it has been walked, pencilled where it hasn't
  let top = 0; done.forEach((e, s) => { if (e) top = s; });
  for (let s = 1; s < at.length; s++) {
    const [a, b] = at[s - 1], [x, y] = at[s], n = Math.ceil(Math.hypot(x - a, y - b)), walked = s < top;
    for (let i = 0; i <= n; i++) { const t = i / n, bow = -5 * Math.sin(t * Math.PI); if (walked ? i % 5 < 4 : i % 6 < 2) put(a + (x - a) * t, b + (y - b) * t + bow, walked ? '#8f3b22' : '#a78c5e', 1, walked ? 2 : 1); }
  }
  // each stage: a flag or a peg, its name, and the stones
  const px = Math.max(13, Math.min(16, W * u / 24)), f = n => Math.round(n * dpr);
  g.textBaseline = 'middle'; g.font = `500 ${f(px)}px 'Pixelify Sans', sans-serif`;
  return at.map(([x, y], i) => {
    const s = i + 1, e = done[s], side = STOPS[i][2], gems = e ? SIZES.map((n, z) => (e.by[n] ? GEMS[z] : null)).filter(Boolean) : [], wide = g.measureText(GRADES[s].name).width;
    put(x - 1, y, INK, 3); put(x, y - 1, INK, 1, 3);
    if (e && !hide(s)) FLAG.forEach((row, j) => [...row].forEach((ch, m) => { if (PAL[ch]) put(x + m, y - 8 + j, PAL[ch]); }));
    const tx = side > 0 ? (x + (e ? 10 : 5)) * k : (x - 5) * k - wide, ty = (y - (e ? 2 : 0)) * k;
    g.lineWidth = f(4); g.strokeStyle = PAPER; g.lineJoin = 'round'; g.strokeText(GRADES[s].name, tx, ty); g.fillStyle = e ? INK : '#8f744a'; g.fillText(GRADES[s].name, tx, ty);
    const gx = Math.round((side > 0 ? tx : tx) / k), gy = y + Math.round(px / u / 2) + 1;
    gems.forEach((col, j) => { const X = gx + j * 7; put(X + 1, gy, INK, 4); put(X, gy + 1, INK, 6, 4); put(X + 1, gy + 5, INK, 4); put(X + 1, gy + 1, col, 4, 4); put(X + 1, gy + 1, '#fff4d8', 1, 1); });
    return { x: x * u, y: (y - 8) * u, u };
  });
}
