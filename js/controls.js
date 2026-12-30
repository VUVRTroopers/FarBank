// The menu's controls. Underneath they are plain radio buttons, so the arrow keys, screen readers and
// the form itself treat them as such; here they get their looks and their feel:
//  - rails: a row of pegs to slide along (or tap), beside a picture that changes with them. Skill, a
//    climb of ten, shows the crest there is to win, Board a small board that grows, Clock a dial that
//    fills, Trail (how hard to train, ten as well) the way up the gorge, with a flag as far as it goes.
//  - seats: the two players' cards, to sit down at one, with a die between them for either.
// The card for playing on from a move (main.js) has some of the same ones, so each form keeps its own.

import { icon, markArt, pegArt, studArt, climbArt, numeralPeg, paintArt } from './sprites.js';
import { GRADES } from './puzzles.js';
import { Face } from './builder-life.js';
import { levelName } from './levels.js';

const SIZES = [7, 9, 11, 13];
const forms = new Map();                  // form → { rails, faces, sat: who sat down last, size: a place in SIZES }
let calm = () => false, tick = () => {};

const tight = () => innerWidth <= 760 || innerHeight <= 520;        // little room between ten pegs
const clamp01 = v => Math.min(1, Math.max(0, v));

// Run `draw` with a number going from where it last stood to `to`; at once if motion is reduced.
function glide(rail, to, draw) {
  cancelAnimationFrame(rail.frame);
  const from = rail.at ?? to, t0 = performance.now(), ms = 260;
  const step = now => {
    const k = clamp01((now - t0) / ms), e = 1 - (1 - k) ** 3;
    rail.at = k < 1 ? from + (to - from) * e : to;
    draw(rail.at);
    if (k < 1) rail.frame = requestAnimationFrame(step);
  };
  if (calm() || from === to) { rail.at = to; draw(to); } else step(t0);
}

// ---- the pictures ----------------------------------------------------------------------------

const crisp = (canvas, w, h) => {          // a canvas w×h css pixels, drawn in whole device pixels
  const k = Math.max(1, Math.round(window.devicePixelRatio || 1));
  canvas.width = w * k; canvas.height = h * k;
  canvas.style.width = `${w}px`; canvas.style.height = `${h}px`;
  const g = canvas.getContext('2d');
  g.scale(k, k);
  return g;
};

// A board of n cells a side, its banks in the players' colours. Between two sizes, the new rows and
// columns come in one after another from the old edge.
const CW = 4, CH = 3, LEAN = 2, BW = 13 * CW + 12 * LEAN + 6, BH = 13 * CH + 6;
const TILES = ['#c9bb9b', '#bfae8b', '#d3c6a8', '#b9a985'];
function drawBoard(canvas, n) {
  const g = crisp(canvas, BW, BH), whole = Math.ceil(n - 1e-6), part = n - (whole - 1);
  const w = n * CW + (n - 1) * LEAN, h = n * CH, x0 = Math.round((BW - w) / 2), y0 = Math.round((BH - h) / 2);
  const rect = (c, x, y, a, b) => { g.fillStyle = c; g.fillRect(x, y, a, b); };
  const rows = Math.round(n);
  for (let r = -1; r <= rows; r++) {       // the bed, the Mason's banks above and below, the Woodsman's either side
    const x = x0 + r * LEAN, y = y0 + r * CH, end = r < 0 || r === rows;
    if (end) { rect('#1f467d', x, y, rows * CW, CH); rect('#5b8fd6', x + 1, r < 0 ? y : y + 1, rows * CW - 2, CH - 1); } else {
      rect('#4a3a28', x - 1, y, rows * CW + 1, CH);
      rect('#8f2219', x - 4, y, 3, CH); rect('#d9503a', x - 4, y, 2, CH - 1);
      rect('#8f2219', x + rows * CW, y, 3, CH); rect('#d9503a', x + rows * CW, y, 2, CH - 1);
    }
  }
  for (let r = 0; r < rows; r++) for (let c = 0; c < rows; c++) {
    if (Math.max(r, c) >= whole - 1 && (Math.min(r, c) + 0.5) / whole > part) continue;
    rect(TILES[(r * 7 + c * 5 + (r * c) % 3) % 4], x0 + r * LEAN + c * CW, y0 + r * CH, CW - 1, CH - 1);
  }
}

// A clock face with the time each side gets marked off in red; without a clock, a face at rest.
const DIAL = 17;
function drawDial(canvas, min) {
  canvas.width = canvas.height = DIAL;
  canvas.style.width = canvas.style.height = `${DIAL * 2.4 | 0}px`;
  const g = canvas.getContext('2d'), mid = (DIAL - 1) / 2, on = min > 0.5;
  for (let y = 0; y < DIAL; y++) for (let x = 0; x < DIAL; x++) {
    const dx = x - mid, dy = y - mid, d = Math.hypot(dx, dy);
    if (d > mid + 0.35) continue;
    const turn = ((Math.atan2(dx, -dy) / (2 * Math.PI)) + 1) % 1;
    g.fillStyle = d > mid - 0.7 ? '#24150c' : d > mid - 1.8 ? (dx + dy < 0 ? '#b07a48' : '#7a4f2c')
      : on && turn < min / 60 && d > 0.4 ? (d > 4.6 ? '#a8301f' : '#d9503a') : on ? '#fbf1d8' : '#d8c49a';
    g.fillRect(x, y, 1, 1);
  }
  const dot = (c, x, y, w = 1, h = 1) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
  for (const [x, y] of [[mid, 2], [mid, DIAL - 3], [2, mid], [DIAL - 3, mid]]) dot(on ? '#6a4a2c' : '#a88c5e', x, y);
  if (on) { dot('#24150c', mid, 3, 1, 6); const a = min / 60 * 2 * Math.PI; for (let k = 1; k <= 4; k++) dot('#24150c', Math.round(mid + Math.sin(a) * k), Math.round(mid - Math.cos(a) * k)); }
  else dot('#8a6b42', mid - 2, mid, 5, 1);
}

// ---- rails -----------------------------------------------------------------------------------

const KINDS = {
  skill: {
    value: v => levelName(Number(v)),
    pic: (rail, v) => paintArt(rail.pic, markArt({ level: Number(v), size: rail.own.size }), 2),
    peg: (canvas, v, on, rail) => paintArt(canvas, on ? markArt({ level: Number(v), size: rail.own.size }, true) : studArt(Number(v)), on ? 2.5 : 1.5),
  },
  grade: {
    value: v => GRADES[v].name,
    pic: (rail, v) => paintArt(rail.pic, climbArt(Number(v)), 2),
    peg: (canvas, v, on) => paintArt(canvas, numeralPeg(on, Number(v)), !on ? 1.5 : tight() ? 2 : 2.5),
  },
  size: {
    value: v => `${v}×${v}`,
    pic: (rail, v) => glide(rail, Number(v), n => drawBoard(rail.pic, n)),
    peg: (canvas, v, on) => paintArt(canvas, pegArt(on, v), on ? 3 : 2),
  },
  clock: {
    value: v => (v === '0' ? 'No clock' : `${v} min`),
    pic: (rail, v) => glide(rail, Number(v), m => drawDial(rail.pic, m)),
    peg: (canvas, v, on) => paintArt(canvas, pegArt(on, v), on ? 3 : 2),
  },
};

function makeRail(field, own) {
  const kind = KINDS[field.dataset.rail], opts = field.querySelector('.opts'), inputs = [...field.querySelectorAll('input')];
  const rail = { own, field, kind, inputs, opts, pic: field.querySelector('.rail-pic'), value: field.querySelector('.rail-value'), key: '' };
  opts.style.setProperty('--n', inputs.length);
  for (const el of inputs) el.nextElementSibling.innerHTML = '<canvas></canvas>';
  // Slide along it. A press alone is left to the radio button under it, and a drag up or down to the
  // page, so scrolling past on a phone changes nothing.
  let from = null, sliding = false;
  const pick = x => {
    const r = opts.getBoundingClientRect(), k = Math.min(inputs.length - 1, Math.max(0, Math.floor((x - r.left) / r.width * inputs.length)));
    if (inputs[k].checked) return;
    inputs[k].checked = true;
    inputs[k].dispatchEvent(new Event('change', { bubbles: true }));
  };
  opts.addEventListener('pointerdown', e => { if (!field.disabled && e.isPrimary && !e.button) { from = e.clientX; sliding = false; } });
  opts.addEventListener('pointermove', e => {
    if (from === null || !e.isPrimary) return;
    if (!sliding && Math.abs(e.clientX - from) > 6) { sliding = true; opts.setPointerCapture(e.pointerId); field.classList.add('sliding'); }
    if (sliding) pick(e.clientX);
  });
  const done = () => { from = null; sliding = false; field.classList.remove('sliding'); };
  for (const type of ['pointerup', 'pointercancel']) addEventListener(type, done);
  opts.addEventListener('lostpointercapture', e => { if (e.target === opts) done(); });   // not a finger's own, handed over by the button it landed on
  opts.addEventListener('dragstart', e => e.preventDefault());
  field.addEventListener('change', () => tick(inputs.findIndex(i => i.checked)));
  return rail;
}

function showRail(rail) {
  const at = rail.inputs.findIndex(i => i.checked), v = rail.inputs[at].value;
  const key = `${v}|${rail.kind === KINDS.skill ? rail.own.size : ''}|${window.devicePixelRatio || 1}|${tight()}`;
  if (key === rail.key) return;
  const moved = rail.key && rail.key.split('|')[0] !== v;
  rail.key = key;
  rail.value.textContent = rail.kind.value(v);
  rail.opts.style.setProperty('--at', at);
  rail.kind.pic(rail, v);
  rail.inputs.forEach((el, k) => rail.kind.peg(el.nextElementSibling.firstChild, el.value, k === at, rail));
  if (moved && !calm()) {
    rail.pic.classList.remove('nudge');
    void rail.pic.offsetWidth;
    rail.pic.classList.add('nudge');
  }
}

// ---- all of them -----------------------------------------------------------------------------

// `reduced` says whether motion is reduced; `sound` is called with the peg's place as one is chosen.
export function initControls(form, { reduced, sound }) {
  calm = reduced; tick = sound;
  const own = { rails: [], faces: {}, sat: null, size: 2 };
  forms.set(form, own);
  form.querySelectorAll('.seat .portrait').forEach(c => { own.faces[c.dataset.who] = new Face(c, c.dataset.who, { still: reduced, mood: 'menu' }); });
  form.querySelectorAll('[data-pic]').forEach(el => { el.innerHTML = icon(el.dataset.pic); });
  form.querySelectorAll('.rail').forEach(field => own.rails.push(makeRail(field, own)));
  addEventListener('resize', () => own.rails.forEach(showRail));       // a new pixel ratio, or more room, redraws
}

// Bring the looks up to date with what is chosen. `seats` says who sits at each side, { wood, stone }; `n` is
// the board's size where the form doesn't ask for it (the nearest one that has crests).
export function showControls(form, { seats, yours, n }) {
  const own = forms.get(form), size = n || Number(form.querySelector('input[name=n]:checked').value);
  own.size = Math.max(0, SIZES.filter(s => s <= size).length - 1);
  own.rails.forEach(showRail);
  for (const who of ['wood', 'stone']) {
    const seat = form.querySelector(`.seat.${who}`);
    seat.querySelector('i').textContent = seats[who];
    seat.classList.toggle('yours', yours === who || yours === 'both');
    seat.classList.toggle('maybe', yours === 'either');
  }
  if (own.sat !== null && own.sat !== yours && own.faces[yours]) own.faces[yours].does('picked');      // the one just asked to play is glad of it
  own.sat = yours;
}
