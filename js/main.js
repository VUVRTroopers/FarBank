// FarBank: the game controller. It owns the rules (HexGame), whose turn it is, the computer opponent,
// clocks, the HUD and saving; the Stage draws what it is told.

import { Stage, PIXEL_TARGETS } from './stage.js';
import { Sound } from './audio.js';
import { Brain } from './brain.js';
import { HexGame, WOOD, STONE, EMPTY, cellName, other } from './hex.js';
import { drawPortrait, drawEmblem, icon, mark } from './sprites.js';
import { timeAt } from './world.js';
import { analyse, progressOf, LAMPS } from './analysis.js';
import { STAND } from './board.js';
import { HEX_R, clamp } from './geo.js';

const $ = id => document.getElementById(id);
const STORE_KEY = 'farbank.v1';
const NAME = { [WOOD]: 'Woodsman', [STONE]: 'Mason' };
const KIND = { [WOOD]: 'wood', [STONE]: 'stone' };
const GOAL = { [WOOD]: 'Bridge from bank to bank', [STONE]: 'Wall from falls to falls' };
const LEVEL_NAME = { apprentice: 'Apprentice', journeyman: 'Journeyman', master: 'Master' };
const MIN_THINK = 750;     // ms: even a quick reply waits this long, so moves don't snap back instantly
// Watching two computers: the least time from one move to the next at each pace (a long search takes longer).
const PACE = { slow: { ms: 2600, label: 'Slow' }, normal: { ms: 1200, label: 'Normal' }, fast: { ms: 350, label: 'Fast' } };
const PACES = ['slow', 'normal', 'fast'];
const DEFAULT_SETTINGS = { sound: true, ambience: true, volume: 0.8, light: 'passing', pixel: 'medium', confirm: 'touch', motion: 'system', coords: false, pace: 'normal' };
// level: the computer's skill against you, or the Mason's when two computers play; levelw: the Woodsman's then.
const DEFAULT_SETUP = { mode: 'cpu', side: 'wood', level: 'journeyman', levelw: 'master', n: 11, clock: 0, swap: true };
// A position to show behind the title menu before the first game.
const SAMPLE = 'f6 e7 g5 f7 h4 c8 g4 d7 e5 d6 c5 c6 i3 g8';

const sound = new Sound();
const brain = new Brain();
let stage = null;

const app = {
  settings: { ...DEFAULT_SETTINGS },
  setup: { ...DEFAULT_SETUP },
  used: null,            // the setup of the game being played (side resolved)
  game: null,
  seats: { [WOOD]: 'human', [STONE]: 'cpu' },
  phase: 'idle',         // idle | play | over
  clock: null,           // { 1: ms left, 2: ms left }
  review: -1,            // ply shown while reviewing, or -1
  pending: -1,           // previewed cell awaiting a second tap
  cursor: -1,            // keyboard cursor
  thinking: false,
  hinting: false,
  token: 0,              // bumps whenever pending CPU work should be ignored
  started: 0,            // when the game began (ms), and when it ended
  ended: 0,
  celebrating: false,
  watchPaused: false,     // two computers playing: held between moves by the viewer
  skipCelebration: null,  // while the win plays out: jump to its end, or (new game) drop it
  cancelCelebration: null,
  saved: null,           // a game in progress found at start-up
  fade: null,
  swapNudged: false,
  tapTold: false,
  signBottom: 0,         // where the turn sign rested when the board was last framed
};

// ---- small helpers ---------------------------------------------------------------------------

const sleep = ms => new Promise(r => setTimeout(r, ms));
const isTouchType = t => t === 'touch' || t === 'pen';
const fmtClock = ms => { const s = Math.max(0, Math.ceil(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
const fmtDuration = ms => { const s = Math.round(ms / 1000); return s < 60 ? `${s}s` : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
const reducedMotion = () => app.settings.motion === 'reduced' || (app.settings.motion === 'system' && matchMedia('(prefers-reduced-motion: reduce)').matches);
const vsCpu = () => app.used ? app.used.mode === 'cpu' : app.setup.mode === 'cpu';
const watching = () => (app.used ? app.used.mode : app.setup.mode) === 'watch';
const levelOf = p => { const u = app.used || app.setup; const l = watching() && p === WOOD ? u.levelw : u.level; return LEVEL_NAME[l] ? l : 'journeyman'; };
const humanSide = () => (app.seats[WOOD] === 'human' && app.seats[STONE] !== 'human' ? WOOD : app.seats[STONE] === 'human' && app.seats[WOOD] !== 'human' ? STONE : 0);
const anyDialogOpen = () => !!document.querySelector('dialog[open]');
const paused = () => anyDialogOpen() || document.hidden;

function announce(msg) { const el = $('sr'); el.textContent = ''; requestAnimationFrame(() => { el.textContent = msg; }); }

let toastTimer = 0;
function toast(msg, ms = 2800) {
  const t = $('toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), ms);
}

function loadLocal() {
  try { const raw = localStorage.getItem(STORE_KEY); return raw ? JSON.parse(raw) : null; } catch { return null; }
}

function snapshot() {
  const g = app.game;
  return {
    v: 1,
    settings: { ...app.settings },
    setup: { ...app.setup },
    current: g && app.phase === 'play' && app.used ? { game: g.toJSON(), seats: { ...app.seats }, used: { ...app.used }, clock: app.clock ? { ...app.clock } : null, elapsed: Date.now() - app.started } : null,
  };
}
function save() { try { localStorage.setItem(STORE_KEY, JSON.stringify(snapshot())); } catch { /* private mode or full: play on */ } }

// ---- settings --------------------------------------------------------------------------------

function applySettings() {
  const s = app.settings;
  sound.setEnabled(s.sound);
  sound.setAmbience(s.ambience);
  sound.setVolume(s.volume);
  const root = document.documentElement;
  root.classList.toggle('reduced', reducedMotion());
  root.classList.toggle('full-motion', s.motion === 'full');
  if (stage) {
    stage.reduced = reducedMotion();
    stage.pxTarget = PIXEL_TARGETS[s.pixel] || PIXEL_TARGETS.medium;
    stage.showLabels(s.coords);
    stage.layout();
  }
  $('act-coords').setAttribute('aria-pressed', String(s.coords));
  updateLight();
}

// The game's state as the light reads it, for the position after k moves: how far the day has come
// (never running backwards, so the largest value along the way), and each side's reach and threat.
// Positions already read are kept, keyed by the moves that led to them.
const dayCache = { game: null, keys: [], raw: [], sides: [] };
function dayInfo(g, k) {
  const c = dayCache;
  if (c.game !== g) { c.game = g; c.keys = []; c.raw = []; c.sides = []; }
  const key = m => (m.kind === 'place' ? `${m.player}:${m.cell}` : `s:${m.from}`);
  let same = 0;
  while (same < c.keys.length && same < g.moves.length && c.keys[same] === key(g.moves[same])) same++;
  c.keys.length = same;
  c.raw.length = c.sides.length = Math.min(c.raw.length, same + 1);
  for (let j = c.raw.length; j <= k; j++) {
    const an = analyse(g.cellsAt(j), g.n);
    c.raw[j] = progressOf(an, j);
    c.sides[j] = { [WOOD]: { reach: Math.max(0, an.sides[WOOD].reach), level: an.sides[WOOD].level }, [STONE]: { reach: Math.max(0, an.sides[STONE].reach), level: an.sides[STONE].level } };
    if (j > 0) c.keys[j - 1] = key(g.moves[j - 1]);
  }
  let progress = 0;
  for (let j = 0; j <= k; j++) progress = Math.max(progress, c.raw[j]);
  return { progress, sides: c.sides[k] };
}

function updateLight(instant = false) {
  if (!stage) return;
  const g = app.game;
  const k = g ? (app.review >= 0 ? app.review : g.moves.length) : 0;
  const info = g ? dayInfo(g, k) : null;
  if (app.settings.light === 'passing') stage.world.setTimePreset(timeAt(info ? info.progress : 0), instant);
  else stage.world.setTime(app.settings.light, instant);
  // Each side's fire burns small and steady at first, and builds as its chain reaches across.
  const fire = s => (s ? 0.8 + 0.55 * s.reach + (s.level >= LAMPS.THREAT ? 0.2 : 0) : 0.8);
  stage.world.setFireBoost(stage.world.campfire, fire(info && info.sides[WOOD]), instant);
  stage.world.setFireBoost(stage.world.brazier, fire(info && info.sides[STONE]), instant);
}

function syncSettingsForm() {
  const s = app.settings;
  $('set-sound').checked = s.sound;
  $('set-ambience').checked = s.ambience;
  $('set-volume').value = String(s.volume);
  $('set-coords').checked = s.coords;
  for (const name of ['light', 'pixel', 'confirm', 'motion']) {
    const el = document.querySelector(`#settings input[name=${name}][value="${s[name]}"]`);
    if (el) el.checked = true;
  }
}

function bindSettings() {
  const s = app.settings;
  const set = (key, value) => { s[key] = value; applySettings(); save(); };
  $('set-sound').addEventListener('change', e => { set('sound', e.target.checked); if (e.target.checked) sound.play('click'); });
  $('set-ambience').addEventListener('change', e => set('ambience', e.target.checked));
  $('set-volume').addEventListener('input', e => set('volume', Number(e.target.value)));
  $('set-coords').addEventListener('change', e => set('coords', e.target.checked));
  for (const name of ['light', 'pixel', 'confirm', 'motion']) {
    for (const el of document.querySelectorAll(`#settings input[name=${name}]`)) el.addEventListener('change', () => { if (el.checked) set(name, el.value); });
  }
}

// ---- the menu --------------------------------------------------------------------------------

function syncSetupForm() {
  const s = app.setup, f = $('setup-form');
  for (const [name, value] of Object.entries({ mode: s.mode, side: s.side, level: s.level, levelw: s.levelw, n: String(s.n), clock: String(s.clock) })) {
    const el = f.querySelector(`input[name=${name}][value="${value}"]`);
    if (el) el.checked = true;
  }
  $('opt-swap').checked = s.swap;
  setupFormState();
}

function readSetupForm() {
  const f = $('setup-form');
  const val = name => f.querySelector(`input[name=${name}]:checked`)?.value;
  return {
    mode: ['local', 'watch'].includes(val('mode')) ? val('mode') : 'cpu',
    side: ['wood', 'stone', 'random'].includes(val('side')) ? val('side') : 'wood',
    level: LEVEL_NAME[val('level')] ? val('level') : 'journeyman',
    levelw: LEVEL_NAME[val('levelw')] ? val('levelw') : 'master',
    n: [7, 9, 11, 13].includes(Number(val('n'))) ? Number(val('n')) : 11,
    clock: [0, 5, 10, 20].includes(Number(val('clock'))) ? Number(val('clock')) : 0,
    swap: $('opt-swap').checked,
  };
}

// Two computers: the side picker gives way to the Woodsman's skill, the computer's skill becomes the
// Mason's, and the clock rests (each computer keeps to its own thinking time).
function setupFormState() {
  const mode = readSetupForm().mode, local = mode === 'local', watch = mode === 'watch';
  $('f-side').hidden = watch;
  $('f-level-wood').hidden = !watch;
  $('f-side').disabled = local;
  $('f-level').disabled = local;
  $('f-level-legend').textContent = watch ? 'Mason' : 'Computer\'s skill';
  $('f-clock').disabled = watch;
  $('menu-start').textContent = watch ? 'Start watching' : 'New game';
}

function openMenu() {
  if (!stage) return;
  syncSetupForm();
  const inGame = app.phase === 'play' && app.game;
  const cont = $('menu-continue');
  cont.hidden = !(inGame || app.saved || app.phase === 'over');
  cont.textContent = inGame || app.phase === 'over' ? 'Back to the game' : 'Continue game';
  clearPending();
  if (!$('menu').open) $('menu').showModal();
}

function bindMenu() {
  const menu = $('menu');
  $('setup-form').addEventListener('change', () => { setupFormState(); app.setup = readSetupForm(); save(); });
  $('setup-form').addEventListener('submit', e => {
    e.preventDefault();
    sound.unlock();
    app.setup = readSetupForm();
    const start = () => { menu.close(); newGame(app.setup); };
    if (app.phase === 'play' && app.game && app.game.moves.length > 0 && !watching()) {   // a watched game is no one's to lose
      ask({ title: 'Start a new game?', text: 'The game in progress will be abandoned.', ok: 'New game', danger: false }, start);
    } else start();
  });
  $('menu-continue').addEventListener('click', () => {
    sound.unlock();
    menu.close();
    if (app.phase === 'play' || app.phase === 'over') return;
    if (app.saved && resume(app.saved)) return;
    openMenu();
  });
  menu.addEventListener('cancel', e => { if (!(app.phase === 'play' || app.phase === 'over')) e.preventDefault(); });
  menu.addEventListener('close', () => { refreshHover(); updateTools(); });
  $('menu-rules').addEventListener('click', () => $('rules').showModal());
  $('menu-settings').addEventListener('click', () => { syncSettingsForm(); $('settings').showModal(); });
  $('btn-menu').addEventListener('click', () => { sound.play('click'); openMenu(); });
  $('btn-settings').addEventListener('click', () => { sound.play('click'); syncSettingsForm(); $('settings').showModal(); });
}

// A yes/no question in a built-in dialog (the page cannot use confirm()).
function ask({ title, text, ok, danger = true }, onOk) {
  const d = $('confirm');
  $('confirm-title').textContent = title;
  $('confirm-text').textContent = text;
  const btn = $('confirm-ok');
  btn.textContent = ok;
  btn.className = 'wbtn ' + (danger ? 'danger' : 'primary');
  d.returnValue = '';
  const done = () => { d.removeEventListener('close', done); if (d.returnValue === 'ok') onOk(); };
  d.addEventListener('close', done);
  d.showModal();
}

// ---- starting and resuming -------------------------------------------------------------------

function seatsFor(setup) {
  if (setup.mode === 'local') return { side: 0, seats: { [WOOD]: 'human', [STONE]: 'human' } };
  if (setup.mode === 'watch') return { side: 0, seats: { [WOOD]: 'cpu', [STONE]: 'cpu' } };
  const side = setup.side === 'random' ? (Math.random() < 0.5 ? WOOD : STONE) : setup.side === 'stone' ? STONE : WOOD;
  return { side, seats: { [side]: 'human', [other(side)]: 'cpu' } };
}

async function fadeRebuild(n) {
  if (stage.n === n) return;
  await fadeTo(1, 0.22);
  stage.build(n);
  measureAndLayout();
  await fadeTo(0, 0.45);
}

function fadeTo(v, dur) {
  return new Promise(resolve => {
    if (reducedMotion()) { stage.pr.post.uniforms.fade.value = v; resolve(); return; }
    app.fade = { from: stage.pr.post.uniforms.fade.value, to: v, t: 0, dur, resolve };
  });
}

async function newGame(setup) {
  app.token++;
  brain.cancel();
  if (app.cancelCelebration) app.cancelCelebration();
  app.thinking = false; app.hinting = false; app.celebrating = false; app.skipCelebration = null;
  stage.resetZoom();                               // every game opens on the whole board
  app.watchPaused = false;
  app.phase = 'idle';
  clearPending();
  exitReview(false);
  hideResult();
  if (!$('ledger').hidden) toggleLedger(false);
  const { side, seats } = seatsFor(setup);
  app.seats = seats;
  app.used = { ...setup, human: side };
  app.saved = null;
  const old = app.game;
  showHud();
  await fadeRebuild(setup.n);
  const g = app.game = new HexGame({ n: setup.n, swap: setup.swap });
  const board = stage.board;
  board.clearVictory();
  // clear the old pieces off the board with a quick flourish
  if (old && old.n === g.n) {
    let k = 0;
    for (let i = 0; i < old.cells.length; i++) if (board.cells[i] !== EMPTY) { const cell = i; setTimeout(() => board.cells[cell] !== EMPTY && app.game === g && board.remove(cell, { fast: true, silent: true }), k++ * 14); }
    if (k) sound.play('swap');
    await sleep(Math.min(500, k * 14) + 300);
    if (app.game !== g) return;
  }
  board.sync(g.cells);
  board.setLastMove(-1); board.setHint(-1);
  stage.cast.wood.goHome(); stage.cast.stone.goHome();
  app.clock = setup.clock > 0 && setup.mode !== 'watch' ? { [WOOD]: setup.clock * 60000, [STONE]: setup.clock * 60000 } : null;
  app.phase = 'play';
  app.started = Date.now();
  app.swapNudged = false;
  app.cursor = -1;
  updateLight();
  updateCards(); updateLedger(); renderClocks(true);
  sound.play('start');
  const you = vsCpu() ? ` You are the ${NAME[side]}.` : watching() ? ` The ${LEVEL_NAME[levelOf(WOOD)]} Woodsman plays the ${LEVEL_NAME[levelOf(STONE)]} Mason.` : '';
  announce(`New game on ${g.n} by ${g.n}.${you}`);
  save();
  nextTurn();
}

function resume(saved) {
  const g = saved && HexGame.fromJSON(saved.game);
  if (!g || g.over) return false;
  app.token++;
  brain.cancel();
  app.seats = { [WOOD]: saved.seats?.[WOOD] === 'cpu' ? 'cpu' : 'human', [STONE]: saved.seats?.[STONE] === 'cpu' ? 'cpu' : 'human' };
  app.used = { ...DEFAULT_SETUP, ...saved.used };
  app.saved = null;
  app.watchPaused = false;
  if (stage.n !== g.n) stage.build(g.n);
  stage.resetZoom({ smooth: false });
  showHud();
  app.game = g;
  stage.board.clearVictory();
  stage.board.sync(g.cells);
  stage.board.setLastMove(g.lastCell);
  stage.cast.wood.goHome(); stage.cast.stone.goHome();
  const c = saved.clock;
  app.clock = c && Number.isFinite(c[WOOD]) && Number.isFinite(c[STONE]) ? { [WOOD]: c[WOOD], [STONE]: c[STONE] } : null;
  app.phase = 'play';
  app.started = Date.now() - (Number(saved.elapsed) || 0);
  updateLight(true);
  updateCards(); updateLedger(); renderClocks(true);
  announce('Game resumed.');
  nextTurn();
  return true;
}

// ---- turns -----------------------------------------------------------------------------------

function humanCanAct() {
  const g = app.game;
  return !!g && app.phase === 'play' && !g.over && app.review < 0 && app.seats[g.toMove] === 'human' && !app.thinking && !anyDialogOpen();
}

function turnSign() {
  const g = app.game;
  if (!g || app.phase !== 'play') return;
  const p = g.toMove;
  if (watching() && app.watchPaused) setSign('Paused', null, { swing: false });
  else if (app.seats[p] === 'cpu') setSign(`${NAME[p]} is thinking…`, KIND[p]);
  else if (vsCpu()) setSign(g.canSwap() ? 'Your turn: build or swap' : 'Your turn', KIND[p]);
  else setSign(`${NAME[p]} to build`, KIND[p]);
}

function nextTurn() {
  const g = app.game;
  clearPending();
  if (g.over) { endGame(); return; }
  const p = g.toMove;
  turnSign();
  updateCards(); updateTools();
  castWatch();
  if (app.seats[p] === 'cpu') { think(); return; }
  if (vsCpu() && g.moves.length) sound.play('turn', { delay: 0.35 });
  if (g.canSwap() && !app.swapNudged) {
    app.swapNudged = true;
    const btn = $('act-swap');
    btn.classList.remove('pulse'); void btn.offsetWidth; btn.classList.add('pulse');
    toast(vsCpu() ? 'You may claim the Woodsman\'s opening with Swap, or build anywhere.' : 'Mason: build, or claim the opening with Swap.', 4200);
  }
  if (app.cursor >= 0 && document.activeElement === $('view')) showCursor();
  else refreshHover();
}

async function think() {
  const g = app.game, token = ++app.token, p = g.toMove, ply = g.moves.length;
  app.thinking = true;
  updateCards(); updateTools();
  const t0 = performance.now();
  let res = null;
  try {
    res = await brain.think({ n: g.n, cells: g.cells, toMove: p, level: levelOf(p), swapAllowed: g.canSwap(), swapRule: g.swapRule });
  } catch (err) {
    if (err && err.cancelled) return;
    res = null;
  }
  if (token !== app.token || app.game !== g || g.moves.length !== ply) return;
  const least = watching() ? (PACE[app.settings.pace] || PACE.normal).ms : MIN_THINK;
  while (performance.now() - t0 < least && token === app.token) await sleep(Math.min(120, least - (performance.now() - t0)));
  // two computers: hold the move while the viewer has paused, is studying earlier moves, has the menu open
  // or has looked away; then let the last piece settle
  while (token === app.token && (watchHeld() || stage.board.tweens.busy)) await sleep(watchHeld() ? 120 : 60);
  if (token !== app.token || app.game !== g || g.moves.length !== ply || app.phase !== 'play') return;
  app.thinking = false;
  if (res && res.move === 'swap' && g.canSwap()) { doSwap(); return; }
  let cell = res && Number.isInteger(res.move) ? res.move : -1;
  if (!g.isLegal(cell)) {
    // Should never happen; play something sensible rather than stall.
    const empty = [];
    for (let i = 0; i < g.size; i++) if (g.cells[i] === EMPTY) empty.push(i);
    cell = empty[Math.floor(Math.random() * empty.length)];
  }
  playMove(cell);
}

function playMove(cell) {
  const g = app.game, p = g.toMove;
  const m = g.play(cell);
  if (!m) return false;
  clearPending();
  const board = stage.board;
  board.setHint(-1);
  board.place(cell, p, { fast: reducedMotion() });
  board.setLastMove(cell);
  if (app.cursor === cell) board.setHover(-1, p, false);
  if (app.seats[p] === 'cpu') stage.ensureVisible(...board.cellPos(cell), 70);   // zoomed in elsewhere: look over
  maybeTellZoom();
  announce(`${NAME[p]} builds on ${cellName(g.n, cell)}.`);
  afterMove();
  return true;
}

function doSwap() {
  const g = app.game;
  const m = g.swap();
  if (!m) return;
  clearPending();
  stage.board.setHint(-1);
  stage.board.swap(m.from, m.to);
  stage.board.setLastMove(m.to);
  const msg = `The Mason claims the opening: the deck on ${cellName(g.n, m.from)} becomes a tower on ${cellName(g.n, m.to)}.`;
  toast(watching() ? 'The Mason claims the opening.' : app.seats[STONE] === 'cpu' ? 'The Mason claims your opening! Build again.' : 'You claim the opening.', 3400);
  announce(msg);
  afterMove();
}

function afterMove() {
  updateLight();
  updateLedger();
  updateTools();
  save();
  if (app.game.over) {
    app.phase = 'over';
    updateCards(); updateTools();
    setTimeout(() => endGame(), reducedMotion() ? 200 : 750);
  } else nextTurn();
}

function castWatch() {
  const g = app.game;
  if (!g || app.phase !== 'play') return;
  const mover = stage.cast.get(KIND[g.toMove]), waiter = stage.cast.get(KIND[other(g.toMove)]);
  mover.watch({ x: 0, z: 0 });
  waiter.watch(null);
}

// ---- human input -----------------------------------------------------------------------------

function needsConfirm(type) {
  const c = app.settings.confirm;
  return c === 'always' || (c === 'touch' && isTouchType(type));
}

function tryBuild(cell, type = 'mouse') {
  if (!humanCanAct()) return;
  const g = app.game;
  if (cell < 0) { clearPending(); return; }
  if (!g.isLegal(cell)) { sound.play('deny'); clearPending(); return; }
  if (needsConfirm(type) && app.pending !== cell) { setPending(cell); return; }
  playMove(cell);
}

function setPending(cell) {
  app.pending = cell;
  stage.board.setHover(cell, app.game.toMove);
  $('act-build').hidden = false;
  sound.play('hover');
  if (!app.tapTold) { app.tapTold = true; toast('Tap again to build here.'); }
  updateTools();
}

function clearPending() {
  if (app.pending < 0) return;
  app.pending = -1;
  $('act-build').hidden = true;
  if (stage) stage.board.setHover(-1, WOOD, false);
}

let lastPointer = { x: -1, y: -1, type: 'mouse' };
function hoverAt(x, y) {
  lastPointer = { x, y, type: 'mouse' };
  refreshHover();
}

function refreshHover() {
  if (!stage || !app.game) return;
  if (app.pending >= 0) { stage.board.setHover(app.pending, app.game.toMove); return; }
  const canvas = $('view');
  if (!humanCanAct() || lastPointer.type !== 'mouse' || lastPointer.x < 0) {
    if (app.cursor < 0 || document.activeElement !== canvas) stage.board.setHover(-1, WOOD, false);
    canvas.classList.remove('can-build');
    return;
  }
  const cell = stage.cellAt(lastPointer.x, lastPointer.y);
  const ok = cell >= 0 && app.game.isLegal(cell);
  stage.board.setHover(ok ? cell : -1, app.game.toMove, ok);
  canvas.classList.toggle('can-build', ok);
}

function showCursor() {
  const g = app.game;
  if (!g) return;
  if (app.cursor < 0) app.cursor = g.lastCell >= 0 ? g.lastCell : Math.floor(g.size / 2);
  stage.board.setHover(app.cursor, g.toMove, humanCanAct(), { ring: humanCanAct() });
  stage.ensureVisible(...stage.board.cellPos(app.cursor));
}

// ---- zoom --------------------------------------------------------------------------------------

const ZOOM_STEP = 1.45;
const ZOOM_TOLD_KEY = 'farbank-zoom-told';
function zoomUsed() { try { localStorage.setItem(ZOOM_TOLD_KEY, '1'); } catch { /* fine */ } }
// Zoom by a step about the keyboard cursor, if it's showing, or the middle of the free area.
function zoomStep(factor) {
  if (!stage || !stage.base || !app.game) return;
  let px = stage.base.scx, py = stage.base.scy;
  if (app.cursor >= 0 && document.activeElement === $('view')) { const [x, y, z] = stage.board.cellPos(app.cursor); ({ x: px, y: py } = stage.toScreen(x, y, z)); }
  stage.zoomAt(factor, px, py);
  zoomUsed();
}
function updateZoomTools(zoomed = stage && stage.zoomed) {
  $('zoom').classList.toggle('zoomed', !!zoomed);
  if (!stage || !stage.base) return;
  const z = stage.zoomGoal ? stage.zoomGoal.z : stage.zoom.z;
  $('zoom-in').disabled = z >= stage.maxZoom() - 0.01;
  $('zoom-out').disabled = z <= 1.01;
}
// Once, a few moves into the first game: say how to zoom (unless they already found it).
function maybeTellZoom() {
  let told = true;
  try { told = !!localStorage.getItem(ZOOM_TOLD_KEY); } catch { /* fine */ }
  if (told || !app.game || app.game.moves.length !== 3) return;
  zoomUsed();
  toast(matchMedia('(pointer: coarse)').matches ? 'Pinch the board to zoom in for a closer look.' : 'Scroll over the board to zoom in for a closer look.', 3600);
}
function bindZoomTools() {
  $('zoom-in').addEventListener('click', () => zoomStep(ZOOM_STEP));
  $('zoom-out').addEventListener('click', () => zoomStep(1 / ZOOM_STEP));
  $('zoom-fit').addEventListener('click', () => stage.resetZoom());
}

function bindBoardInput() {
  const canvas = $('view');
  const pts = new Map();      // pointers down on the board: id → { x, y }
  let down = null;            // the pointer that may yet be a tap
  let pinch = null;           // two fingers: their spread and midpoint last time
  let drag = null;            // one pointer sliding the zoomed-in view: where it was last time
  const PAN_FROM = { mouse: 5, pen: 9, touch: 9 };   // px of travel before a press becomes a drag
  const spread = () => {
    const [a, b] = [...pts.values()];
    return { d: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  };
  const endDrag = () => { drag = null; canvas.classList.remove('panning'); };
  let pressedAt = -Infinity;
  canvas.addEventListener('pointerdown', e => {
    sound.unlock();
    pressedAt = performance.now();            // a press focuses the board: that is no call for the keyboard cursor
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    try { canvas.setPointerCapture(e.pointerId); } catch { /* fine */ }
    if (pts.size >= 2) {                      // a second finger: pinch, and nothing gets built
      down = null; endDrag();
      if (pts.size === 2) pinch = spread();
      return;
    }
    down = { x: e.clientX, y: e.clientY, id: e.pointerId, type: e.pointerType, button: e.button };
    if (e.pointerType === 'mouse') canvas.focus({ preventScroll: true });
  });
  canvas.addEventListener('pointermove', e => {
    const p = pts.get(e.pointerId);
    if (p) { p.x = e.clientX; p.y = e.clientY; }
    if (pinch && pts.size === 2) {
      const now = spread();
      stage.zoomAt(now.d / pinch.d, pinch.x, pinch.y, { smooth: false });
      stage.panBy(now.x - pinch.x, now.y - pinch.y);
      pinch = now;
      zoomUsed();
      return;
    }
    if (down && down.id === e.pointerId) {
      if (!drag && stage.zoomed && Math.hypot(e.clientX - down.x, e.clientY - down.y) > PAN_FROM[down.type || 'mouse']) {
        drag = { x: e.clientX, y: e.clientY };
        canvas.classList.add('panning');
        if (e.pointerType === 'mouse') stage.board.setHover(-1, WOOD, false);
      }
      if (drag) { stage.panBy(e.clientX - drag.x, e.clientY - drag.y); drag.x = e.clientX; drag.y = e.clientY; return; }
    }
    if (e.pointerType === 'mouse' && !drag && pts.size <= 1) { app.cursor = -1; hoverAt(e.clientX, e.clientY); }
  });
  // a tap focuses the board from the mouse event that follows it, a moment later
  canvas.addEventListener('mousedown', () => { pressedAt = performance.now(); });
  canvas.addEventListener('pointerleave', e => {
    if (e.pointerType === 'mouse' && !pts.size) { lastPointer.x = -1; refreshHover(); }
  });
  // A finger lifted mid-pinch leaves the other one sliding the view, never building.
  const lift = e => {
    pts.delete(e.pointerId);
    if (pinch && pts.size < 2) {
      pinch = null;
      const rest = [...pts.entries()][0];
      if (rest) { down = { id: rest[0], x: rest[1].x, y: rest[1].y, type: 'touch', noTap: true }; drag = { x: rest[1].x, y: rest[1].y }; }
      return null;
    }
    if (!down || down.id !== e.pointerId) return null;
    const d = down, dragged = !!drag;
    down = null; endDrag();
    return dragged || d.noTap ? null : d;
  };
  canvas.addEventListener('pointercancel', e => { lift(e); down = null; });
  canvas.addEventListener('contextmenu', e => e.preventDefault());   // the right button drags the view
  canvas.addEventListener('pointerup', e => {
    const d = lift(e);
    if (!d) return;
    if (d.type === 'mouse' && d.button !== 0) return;
    if (Math.hypot(e.clientX - d.x, e.clientY - d.y) > 14) return;
    if (app.celebrating) { if (app.skipCelebration) app.skipCelebration(); return; }
    const cell = stage.cellAt(e.clientX, e.clientY);
    if (!humanCanAct()) {
      if (app.game && app.phase === 'play' && app.thinking && cell >= 0) toast(`The ${NAME[app.game.toMove]} is thinking…`, 1600);
      return;
    }
    if (e.pointerType === 'mouse') app.cursor = -1;
    tryBuild(cell, e.pointerType);
  });
  canvas.addEventListener('keydown', e => {
    const g = app.game;
    if (!g || app.phase !== 'play') return;
    if (watching()) {   // nothing to build: Space pauses and resumes
      if (e.key === ' ') { e.preventDefault(); setWatchPaused(!app.watchPaused); }
      return;
    }
    const n = g.n;
    const moves = { ArrowLeft: [0, -1], ArrowRight: [0, 1], ArrowUp: [-1, 0], ArrowDown: [1, 0] };
    if (moves[e.key]) {
      e.preventDefault();
      if (app.cursor < 0) { showCursor(); return; }
      const r = Math.floor(app.cursor / n) + moves[e.key][0], c = (app.cursor % n) + moves[e.key][1];
      if (r < 0 || c < 0 || r >= n || c >= n) { sound.play('deny'); return; }
      app.cursor = r * n + c;
      clearPending();
      showCursor();
      sound.play('hover');
      announce(`${cellName(n, app.cursor)}, ${g.cells[app.cursor] === WOOD ? 'Woodsman deck' : g.cells[app.cursor] === STONE ? 'Mason tower' : 'open'}.`);
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      if (app.cursor < 0) { showCursor(); return; }
      if (humanCanAct()) tryBuild(app.cursor, 'keyboard');
    }
  });
  canvas.addEventListener('focus', () => {
    if (performance.now() - pressedAt < 500 || (lastPointer.type === 'mouse' && lastPointer.x >= 0)) return;
    if (app.game && app.phase === 'play' && !watching()) { showCursor(); toast('Arrow keys move, Enter builds.', 2200); }
  });
  canvas.addEventListener('blur', () => { if (app.cursor >= 0) { stage.board.setHover(-1, WOOD, false); } });
  // The wheel zooms about the pointer. A trackpad pinch comes as a wheel with Ctrl held, in small steps.
  canvas.addEventListener('wheel', e => {
    e.preventDefault();
    if (!app.game || !stage.base) return;
    const dy = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 100 : 1);
    stage.zoomAt(Math.exp(-dy * (e.ctrlKey ? 0.01 : 0.0018)), e.clientX, e.clientY, { smooth: !e.ctrlKey });
    zoomUsed();
  }, { passive: false });
  // Safari's trackpad pinch (when no fingers are being followed as pointers)
  let gesture = 1;
  canvas.addEventListener('gesturestart', e => { e.preventDefault(); gesture = 1; });
  canvas.addEventListener('gesturechange', e => {
    e.preventDefault();
    if (pts.size >= 2 || !app.game || !stage.base) return;
    stage.zoomAt(e.scale / gesture, e.clientX, e.clientY, { smooth: false });
    gesture = e.scale;
    zoomUsed();
  });
}

function bindKeys() {
  addEventListener('keydown', e => {
    sound.unlock();
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (anyDialogOpen()) return;
    const t = e.target;
    if (t && (t.tagName === 'INPUT' || t.tagName === 'SELECT' || t.tagName === 'TEXTAREA')) return;
    const k = e.key.toLowerCase();
    if (app.celebrating && app.skipCelebration && (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); app.skipCelebration(); return; }
    if (e.key === 'Escape') {
      if (!$('ledger').hidden) { toggleLedger(false); return; }
      if (app.pending >= 0) { clearPending(); return; }
      openMenu();
    } else if (k === 'p' && watching()) setWatchPaused(!app.watchPaused);
    else if (k === 'f' && watching()) cyclePace();
    else if (k === 'u') undo();
    else if (k === 'h') hint();
    else if (k === 's') { if (humanCanAct() && app.game.canSwap()) doSwap(); }
    else if (k === 'm') toggleLedger();
    else if (k === 'c') toggleCoords();
    else if (k === '+' || k === '=') zoomStep(ZOOM_STEP);
    else if (k === '-' || k === '_') zoomStep(1 / ZOOM_STEP);
    else if (k === '0' && stage) stage.resetZoom();
    else if (k === '?') $('rules').showModal();
  });
  addEventListener('pointerdown', () => sound.unlock(), { capture: true });
}

// ---- tools -----------------------------------------------------------------------------------

function canUndo() {
  const g = app.game;
  if (!g || !g.moves.length || app.review >= 0 || app.celebrating || watching()) return false;
  if (app.phase !== 'play' && app.phase !== 'over') return false;
  if (!vsCpu()) return true;
  return g.moves.some(m => app.seats[m.player] === 'human');
}

function undo() {
  if (!canUndo()) return;
  const g = app.game;
  const before = Int8Array.from(g.cells);
  const wasOver = app.phase === 'over';
  app.token++;
  brain.cancel();
  app.thinking = false;
  clearPending();
  if (!vsCpu()) g.undo();
  else {
    let tookHuman = false;
    while (g.moves.length) {
      const m = g.undo();
      if (app.seats[m.player] === 'human') tookHuman = true;
      if (tookHuman && app.seats[g.toMove] === 'human') break;
    }
  }
  const board = stage.board;
  if (wasOver) {
    hideResult();
    board.clearVictory();
    stage.cast.wood.goHome(); stage.cast.stone.goHome();
    app.phase = 'play';
    app.celebrating = false;
  }
  for (let i = 0; i < g.size; i++) {
    if (before[i] === g.cells[i]) continue;
    if (before[i] !== EMPTY) board.remove(i, { fast: true });
    if (g.cells[i] !== EMPTY) board.place(i, g.cells[i], { fast: true });
  }
  board.setLastMove(g.lastCell);
  board.setHint(-1);
  announce('Move taken back.');
  updateLight();
  updateLedger();
  save();
  nextTurn();
}

async function hint() {
  if (!humanCanAct() || app.hinting) return;
  const g = app.game, ply = g.moves.length;
  app.hinting = true;
  updateTools();
  setSign('Looking for a good spot…', KIND[g.toMove], { swing: false });
  try {
    const res = await brain.think({ n: g.n, cells: g.cells, toMove: g.toMove, level: 'hint', swapAllowed: g.canSwap(), swapRule: g.swapRule });
    if (app.game !== g || g.moves.length !== ply || app.phase !== 'play') return;
    if (res.move === 'swap') {
      const btn = $('act-swap');
      btn.classList.remove('pulse'); void btn.offsetWidth; btn.classList.add('pulse');
      toast('Hint: claim the opening with Swap.');
      announce('Hint: swap.');
    } else if (Number.isInteger(res.move) && res.move >= 0) {
      stage.board.setHint(res.move);
      const where = cellName(g.n, res.move);
      toast(`Hint: try ${where}.`);
      announce(`Hint: ${where}.`);
    }
    sound.play('hint');
  } catch (err) {
    if (!(err && err.cancelled)) toast('No hint this time.');
  } finally {
    app.hinting = false;
    if (app.game === g && app.phase === 'play') turnSign();
    updateTools();
  }
}

function askResign() {
  const g = app.game;
  if (!g || app.phase !== 'play' || app.celebrating) return;
  const loser = vsCpu() ? humanSide() : g.toMove;
  if (!loser) return;
  const winner = other(loser);
  ask({ title: 'Resign?', text: vsCpu() ? `The ${NAME[winner]} will be declared the winner.` : `The ${NAME[loser]} resigns, and the ${NAME[winner]} wins.`, ok: 'Resign' }, () => {
    if (app.game !== g || app.phase !== 'play') return;
    app.token++; brain.cancel(); app.thinking = false;
    g.resign(loser);
    app.phase = 'over';
    endGame();
  });
}

function toggleCoords() {
  app.settings.coords = !app.settings.coords;
  applySettings();
  save();
  sound.play('click');
}

function updateTools() {
  const g = app.game, play = app.phase === 'play';
  const human = humanCanAct();
  $('act-swap').disabled = !(human && g.canSwap());
  $('act-undo').disabled = !canUndo();
  $('act-hint').disabled = !human || app.hinting;
  $('act-resign').disabled = !play || app.celebrating || watching() || (vsCpu() ? !humanSide() : false);
  $('act-moves').disabled = !g;
  $('act-build').hidden = app.pending < 0;
  // two computers: Pause and Pace stand in for the player's own tools
  const watch = watching();
  for (const id of ['act-swap', 'act-undo', 'act-hint', 'act-resign']) $(id).hidden = watch;
  $('act-pause').hidden = $('act-speed').hidden = !watch;
  $('act-pause').disabled = !play || app.celebrating;
  updateWatchTools();
}

function updateWatchTools() {
  const btn = $('act-pause'), on = app.watchPaused;
  if (btn.dataset.state !== String(on)) {
    btn.dataset.state = String(on);
    btn.querySelector('.px-icon')?.remove();
    btn.insertAdjacentHTML('afterbegin', icon(on ? 'play' : 'pause'));
    btn.querySelector('span').textContent = on ? 'Resume' : 'Pause';
    btn.title = on ? 'Resume (P)' : 'Pause (P)';
  }
  btn.setAttribute('aria-pressed', String(on));
  btn.classList.toggle('primary', on);
  const sp = $('act-speed'), pace = PACE[app.settings.pace] ? app.settings.pace : 'normal';
  if (sp.dataset.pace !== pace) {
    sp.dataset.pace = pace;
    sp.querySelector('.px-icon')?.remove();
    sp.insertAdjacentHTML('afterbegin', icon('pace-' + pace));
  }
  sp.querySelector('span').textContent = PACE[pace].label;
  sp.title = `Pace between moves: ${PACE[pace].label.toLowerCase()} (F)`;
}

// Watching: hold the next move (the computer may go on thinking) while paused, studying or away.
const watchHeld = () => watching() && (app.watchPaused || app.review >= 0 || paused());
const canStudy = () => !!app.game && ((app.phase === 'over' && !app.celebrating) || (app.phase === 'play' && watching() && app.watchPaused));

function setWatchPaused(on) {
  if (!watching() || app.phase !== 'play' || app.celebrating) on = false;
  if (on === app.watchPaused) return;
  app.watchPaused = on;
  if (!on && app.review >= 0) exitReview(true);
  updateTools(); updateCards(); updateLedger();
  turnSign();
  announce(on ? 'Paused. Open Moves to step back through the game.' : 'Play goes on.');
  if (on && !app.pauseTold) { app.pauseTold = true; toast('Paused. Open Moves to step back through the game.', 3600); }
}

function cyclePace() {
  if (!watching()) return;
  const k = PACES.indexOf(app.settings.pace);
  app.settings.pace = PACES[(k + 1) % PACES.length];
  save();
  updateWatchTools();
  toast(`Pace: ${PACE[app.settings.pace].label.toLowerCase()}`, 1400);
}

function bindTools() {
  const click = (id, fn) => $(id).addEventListener('click', () => { sound.unlock(); fn(); });
  click('act-swap', () => { if (humanCanAct() && app.game.canSwap()) doSwap(); });
  click('act-undo', () => undo());
  click('act-hint', () => hint());
  click('act-build', () => { if (app.pending >= 0) { const c = app.pending; app.pending = -1; $('act-build').hidden = true; playMove(c); } });
  click('act-resign', () => askResign());
  click('act-pause', () => setWatchPaused(!app.watchPaused));
  click('act-speed', () => cyclePace());
  click('act-moves', () => toggleLedger());
  click('act-coords', () => toggleCoords());
  click('ledger-close', () => toggleLedger(false));
  click('res-again', () => { sound.play('click'); newGame(app.used || app.setup); });
  click('res-switch', () => {
    const u = app.used || app.setup;
    if (u.mode === 'watch') {   // the two computers trade skills
      const next = { ...u, level: u.levelw, levelw: u.level };
      app.setup = { ...app.setup, level: next.level, levelw: next.levelw };
      newGame(next);
      return;
    }
    const side = u.human === STONE ? 'wood' : 'stone';
    app.setup = { ...app.setup, side };
    newGame({ ...u, side });
  });
  click('res-review', () => toggleLedger(true));
  click('rv-first', () => showPly(0));
  click('rv-prev', () => showPly((app.review < 0 ? app.game.moves.length : app.review) - 1));
  click('rv-next', () => showPly((app.review < 0 ? app.game.moves.length : app.review) + 1));
  click('rv-last', () => showPly(app.game.moves.length));
  $('ledger-list').addEventListener('click', e => {
    const b = e.target.closest('button[data-ply]');
    if (!b) return;
    if (canStudy()) showPly(Number(b.dataset.ply));
  });
}

// ---- the ledger and review -------------------------------------------------------------------

function toggleLedger(force) {
  const el = $('ledger');
  const open = force ?? el.hidden;
  el.hidden = !open;
  $('act-moves').setAttribute('aria-expanded', String(open));
  if (!open) {
    exitReview(true);
    if (app.phase === 'over' && !app.celebrating && app.game && app.game.over) showResult();
  } else if (app.phase === 'over') hideResult();
  updateLedger();
  measureAndLayout(true);
  if (open) { const cur = el.querySelector('.current') || el.querySelector('li:last-child'); cur && cur.scrollIntoView({ block: 'nearest' }); }
}

function updateLedger() {
  const g = app.game, list = $('ledger-list');
  if (!g || !g.moves.length) { list.innerHTML = '<li class="ledger-empty">No moves yet.</li>'; }
  else {
    const rows = [];
    const cur = app.review >= 0 ? app.review : -1;
    for (let k = 0; k < g.moves.length; k += 2) {
      const cell = j => {
        const m = g.moves[j];
        if (!m) return '<span></span>';
        const label = m.kind === 'swap' ? 'swap' : cellName(g.n, m.cell);
        return `<button type="button" data-ply="${j + 1}" class="${cur === j + 1 ? 'current' : ''}" aria-label="Move ${j + 1}, ${NAME[m.player]}, ${label}">${mark(KIND[m.player])}${label}</button>`;
      };
      rows.push(`<li><span class="num">${k / 2 + 1}.</span>${cell(k)}${cell(k + 1)}</li>`);
    }
    list.innerHTML = rows.join('');
  }
  const study = canStudy();
  $('review-bar').hidden = !study;
  if (study) {
    const k = app.review >= 0 ? app.review : g.moves.length;
    $('rv-pos').textContent = `${k} / ${g.moves.length}`;
    $('rv-first').disabled = $('rv-prev').disabled = k <= 0;
    $('rv-next').disabled = $('rv-last').disabled = k >= g.moves.length;
  }
  // follow the game as it is played
  if (!$('ledger').hidden && app.review < 0 && g && g.moves.length) list.lastElementChild?.scrollIntoView({ block: 'nearest' });
}

function showPly(k) {
  const g = app.game;
  if (!canStudy()) return;
  k = clamp(k, 0, g.moves.length);
  if (k === g.moves.length) { exitReview(true); return; }
  const board = stage.board;
  if (app.review < 0) {   // entering review: put the celebration away
    board.clearVictory();
    stage.cast.wood.goHome(); stage.cast.stone.goHome();
  }
  app.review = k;
  board.sync(g.cellsAt(k));
  const m = g.moves[k - 1];
  board.setLastMove(!m ? -1 : m.kind === 'swap' ? m.to : m.cell);
  hideResult();
  setSign(k ? `Move ${k} of ${g.moves.length}` : 'Before the first move', m ? KIND[m.player] : null, { swing: false });
  updateLight();
  updateLedger();
  const cur = $('ledger-list').querySelector('.current');
  cur && cur.scrollIntoView({ block: 'nearest' });
}

// Back to the final position of a finished game (or nothing to do).
function exitReview(restore) {
  if (app.review < 0) return;
  app.review = -1;
  const g = app.game;
  if (!restore || !g) return;
  const board = stage.board;
  board.sync(g.cells);
  board.setLastMove(g.lastCell);
  if (g.over) {
    if (g.path) {
      const cells = heroRoute(g.path, g.winner).path;
      board.victoryBegin(g.winner, cells);
      for (const c of cells) board.waveCell(c, { instant: true });
    } else board.victoryBegin(g.winner);
    setSign(headline(g), KIND[g.winner], { swing: false, win: true });
    stage.cast.get(KIND[g.winner]).cheer();
    stage.cast.get(KIND[other(g.winner)]).sulk();
  } else turnSign();
  updateLight();
  updateLedger();
}

// ---- the end of a game -----------------------------------------------------------------------

function headline(g) {
  const w = g.winner, l = other(w);
  if (g.reason === 'resign') return `The ${NAME[l]} resigns`;
  if (g.reason === 'time') return `The ${NAME[l]}'s time is up`;
  return w === WOOD ? 'The bridge is built!' : 'The wall stands!';
}

async function endGame() {
  const g = app.game;
  if (!g || !g.over || app.celebrating) return;
  if (app.phase === 'over' && $('result').hidden === false) return;
  app.phase = 'over';
  app.ended = Date.now();
  const token = ++app.token;
  brain.cancel();
  app.thinking = false;
  app.celebrating = true;
  clearPending();
  stage.board.setHover(-1, WOOD, false);
  stage.board.setHint(-1);
  updateCards(); updateTools();
  save();
  const w = g.winner;
  setSign(headline(g), KIND[w], { win: true });
  const youLost = vsCpu() && app.seats[w] !== 'human';
  announce(`${headline(g)} The ${NAME[w]} wins${g.reason === 'connect' ? ` in ${countMoves(g.moves.length)}` : ''}.`);
  await celebrate(w, g.reason === 'connect' ? g.path : null, youLost);
  if (app.game !== g || app.token !== token) return;   // a new game began meanwhile
  app.celebrating = false;
  updateTools();
  showResult();
}

// The win: a wave of light races along the winning chain from the winner's home bank to the far one,
// each piece dropping into place and locking in with its lantern ablaze; then the winner sets out
// from home and walks (the Mason marches, hopping tower to tower) across the finished span while
// the falls throw up their spray. A click or a key skips to the end.
function celebrate(w, path, youLost) {
  return new Promise(resolve => {
    const board = stage.board, cast = stage.cast, g = app.game;
    const hero = cast.get(KIND[w]), loser = cast.get(KIND[other(w)]);
    loser.goHome(); loser.sulk();
    const finale = () => sound.play(youLost ? 'lose' : 'fanfare', { winner: w });
    if (!path) { board.victoryBegin(w); hero.goHome(); hero.cheer(); finale(); setTimeout(resolve, 1200); return; }
    const route = heroRoute(path, w), cells = route.path, len = cells.length;
    stage.resetZoom();                    // the whole run, bank to bank, in view
    board.victoryBegin(w, cells);
    if (reducedMotion()) {
      cells.forEach(c => board.waveCell(c, { instant: true }));
      hero.goHome(); hero.cheer(); finale();
      setTimeout(resolve, 500);
      return;
    }
    let over = false;
    const waved = new Set();
    const live = () => !over && app.game === g;
    const end = () => {
      if (over) return;
      over = true;
      app.skipCelebration = app.cancelCelebration = null;
      resolve();
    };
    // a new game started mid-way: drop everything and send the winner home
    app.cancelCelebration = () => { if (!over) { hero.goHome(); end(); } };
    // the wave
    const wave = k => {
      if (waved.has(k) || !live()) return;
      waved.add(k);
      const cell = cells[k];
      board.waveCell(cell);
      const sx = stage.toScreen(...board.cellPos(cell)).x / stage.cssW;
      sound.play('chime', { step: Math.round((k * 13) / Math.max(1, len - 1)), pan: sx * 2 - 1, force: true });
    };
    const per = 0.065, t0 = 0.15;
    board.tweens.add(t0, 0, () => { if (live()) { board.edgeGlow(route.sides[0], w); sound.play('stone-heavy', { force: true }); } });
    cells.forEach((c, k) => board.tweens.add(t0 + 0.05 + k * per, 0, () => wave(k)));
    const arrive = () => {
      if (!live()) return;
      board.edgeGlow(route.sides[1], w);
      board.shake = Math.max(board.shake || 0, 0.12);
      stage.world.mistBurst();
      finale();
    };
    board.tweens.add(t0 + 0.1 + len * per, 0, arrive);
    // the walk: from home to the bridgehead, then across
    const step = clamp(2.4 / len, 0.13, 0.22);
    const across = () => hero.walkPath(route.span, {
      per: step, hop: w === STONE,
      onStep: k => { if (k >= 1 && k <= len) { const [x, , z] = board.cellPos(cells[k - 1]); board.dust(x, z, 3, w === WOOD ? 0x9a7a5a : 0x9a958c); } },
      onDone: () => { if (!live()) return; board.edgeGlow(route.sides[1], w); poof(route.span[route.span.length - 1], w); setTimeout(end, 750); },
    });
    const A = route.approach;
    const strideT = clamp(Math.min(1.7, A.dist / 3.8) / Math.max(1, A.points.length - 1), 0.1, 0.22);
    hero.walkPath(A.points, { per: strideT, onDone: () => { if (live()) across(); } });
    // skipping: finish the wave at once and put the winner on the far bank, cheering
    app.skipCelebration = () => {
      if (!live()) return;
      cells.forEach((c, k) => { if (!waved.has(k)) { waved.add(k); board.waveCell(c, { instant: true }); } });
      board.edgeGlow(route.sides[1], w);
      stage.world.mistBurst();
      finale();
      hero.walkPath([route.span[route.span.length - 1]], { per: 0.01 });
      end();
    };
  });
}

// The winning chain in the order the winner walks it (from home: the Woodsman's camp on the near
// bank, the Mason's quarry by the lower falls), the walk across it from edge to edge, and the way
// there from home: along the near bank behind the logs, or over the far bank and along the top of
// the lower parapet.
function heroRoute(path, w) {
  const b = stage.board, L = b.layout, n = b.n, out = b.outward, world = stage.world;
  const axis = c => (w === WOOD ? c % n : Math.floor(c / n));
  const home = w === WOOD ? 0 : n - 1;
  const cells = axis(path[0]) === home ? path.slice() : path.slice().reverse();
  const [s0, s1] = w === WOOD ? ['near', 'far'] : ['down', 'up'];
  const edgeY = w === WOOD ? 0.26 : 0.43, standY = w === WOOD ? STAND.wood : STAND.stone;
  const off = HEX_R + (w === WOOD ? 0.17 : 0.1);
  const edgeAt = (cell, side) => { const p = L.posOf(cell); const [ox, oz] = out[side]; return [p.x + ox * off, edgeY, p.z + oz * off]; };
  const span = [edgeAt(cells[0], s0), ...cells.map(c => { const p = L.posOf(c); return [p.x, standY, p.z]; }), edgeAt(cells[cells.length - 1], s1)];
  // the approach, as waypoints; `ground` ones follow the lie of the land between them
  const h = stage.cast.get(KIND[w]).home;
  const ground = (x, z) => ({ p: [x, world.heightAt(x, z), z], ground: true });
  const way = [{ p: [h.x, h.y, h.z], ground: true }];
  if (w === WOOD) {
    const lane = r => { const q = L.pos(r, 0), [ox, oz] = out.near; return ground(q.x + ox * (HEX_R + 1.1), q.z + oz * (HEX_R + 1.1)); };
    way.push(lane(clamp(L.lattice(h.x, h.z).r, -0.3, n - 0.7)), lane(Math.floor(cells[0] / n)));
  } else {
    const c = L.pos(n - 1, n - 1), [fx, fz] = out.far, [dx, dz] = out.down;
    way.push(ground(c.x + fx * (HEX_R + 0.7), c.z + fz * (HEX_R + 0.7)));
    const e = L.pos(n - 1, n - 0.4);
    way.push({ p: [e.x + dx * off, edgeY, e.z + dz * off] });
  }
  way.push({ p: span[0] });
  // strides of about 0.65
  const points = [way[0].p];
  let dist = 0;
  for (let i = 1; i < way.length; i++) {
    const a = way[i - 1], q = way[i];
    const d = Math.hypot(q.p[0] - a.p[0], q.p[2] - a.p[2]);
    if (d < 0.05) continue;
    dist += d;
    const steps = Math.max(1, Math.round(d / 0.65));
    for (let k = 1; k <= steps; k++) {
      const t = k / steps, x = a.p[0] + (q.p[0] - a.p[0]) * t, z = a.p[2] + (q.p[2] - a.p[2]) * t;
      const y = k === steps ? q.p[1] : a.ground && q.ground ? world.heightAt(x, z) : a.p[1] + (q.p[1] - a.p[1]) * t;
      points.push([x, y, z]);
    }
  }
  return { path: cells, sides: [s0, s1], span, approach: { points, dist } };
}

function poof([x, y, z], w) {
  const cols = w === WOOD ? [0xe8d0b0, 0xc8a880, 0xffffff] : [0xd8dde4, 0xaab4c0, 0xffffff];
  for (let k = 0; k < 16; k++) {
    const a = (k / 16) * Math.PI * 2;
    stage.fx.emit(x + Math.cos(a) * 0.12, y + 0.1, z + Math.sin(a) * 0.12, { vx: Math.cos(a) * 1.1, vy: 0.4 + Math.random() * 0.5, vz: Math.sin(a) * 1.1, color: cols[k % 3], size: 2, life: 0.55, drag: 3, gravity: 0.4, shrink: 1 });
  }
}

function showResult() {
  const g = app.game, w = g.winner, l = other(w);
  if (!g || !g.over) return;
  drawPortrait($('result-portrait'), KIND[w], { flush: true });
  const you = vsCpu() ? app.seats[w] === 'human' : null;
  const title = $('result-title');
  title.className = 'result-title ' + KIND[w];
  title.textContent = you === true ? 'You win!' : `The ${NAME[w]} wins`;
  const moves = countMoves(g.moves.length), time = fmtDuration((app.ended || Date.now()) - app.started);
  let sub;
  if (g.reason === 'connect') sub = w === WOOD ? `The bridge reaches the far bank after ${moves} (${time}).` : `The wall runs from falls to falls after ${moves} (${time}).`;
  else if (g.reason === 'resign') sub = `The ${NAME[l]} resigned after ${moves}.`;
  else sub = `The ${NAME[l]}'s clock ran out after ${moves}.`;
  if (you === false) sub += ' Try again?';
  if (watching()) sub = `${LEVEL_NAME[levelOf(w)]} over ${LEVEL_NAME[levelOf(l)].toLowerCase()}. ${sub}`;
  $('result-sub').textContent = sub;
  const sw = $('res-switch'), u = app.used || app.setup;
  sw.hidden = !(vsCpu() || (watching() && u.level !== u.levelw));
  sw.textContent = watching() ? 'Swap skills' : 'Switch sides';
  $('res-again').textContent = watching() ? 'Watch again' : 'Play again';
  $('result').hidden = false;
  $('hud').classList.add('ended');
  measureAndLayout(true);
  if (!anyDialogOpen()) $('res-again').focus({ preventScroll: true });
  stage.cast.get(KIND[w]).cheer();
}

const countMoves = k => `${k} ${k === 1 ? 'move' : 'moves'}`;

function hideResult() {
  if ($('result').hidden) return;
  $('result').hidden = true;
  $('hud').classList.remove('ended');
  measureAndLayout(true);
}

// ---- HUD -------------------------------------------------------------------------------------

let signState = '';
function setSign(text, kind, { swing = true, win = false } = {}) {
  const key = `${text}|${kind}|${win}`;
  if (key === signState) return;
  signState = key;
  $('sign-text').textContent = text;
  const sign = $('sign');
  sign.className = 'sign' + (kind ? ' ' + kind : '') + (win ? ' win' : '');
  $('sign-mark').innerHTML = kind ? mark(kind) : '';
  if (swing && !reducedMotion()) { sign.classList.remove('swing'); void sign.offsetWidth; sign.classList.add('swing'); }
}

function updateCards() {
  const g = app.game;
  for (const p of [WOOD, STONE]) {
    const card = $('card-' + p);
    const seat = app.seats[p];
    const cpuSeat = (vsCpu() || watching()) && seat === 'cpu';
    card.querySelector('.name').textContent = vsCpu() && seat === 'human' ? 'You' : NAME[p];
    card.querySelector('.role').textContent = cpuSeat ? `Computer · ${LEVEL_NAME[levelOf(p)]}` : vsCpu() ? `${NAME[p]} · ${GOAL[p].toLowerCase()}` : GOAL[p];
    card.setAttribute('aria-label', `${NAME[p]}${cpuSeat ? `, computer, ${LEVEL_NAME[levelOf(p)]}` : vsCpu() ? ', you' : ''}`);
    const toMove = !!g && app.phase === 'play' && g.toMove === p;
    card.classList.toggle('active', toMove);
    card.classList.toggle('idle', !!g && app.phase === 'play' && !toMove);
    card.classList.toggle('thinking', toMove && app.thinking && !app.watchPaused);
  }
}

let shownClock = '';
function renderClocks(force = false) {
  const c = app.clock;
  for (const p of [WOOD, STONE]) {
    const el = $('card-' + p).querySelector('.clock');
    el.hidden = !c;
  }
  if (!c) return;
  const text = fmtClock(c[WOOD]) + '|' + fmtClock(c[STONE]);
  if (text === shownClock && !force) return;
  shownClock = text;
  for (const p of [WOOD, STONE]) {
    const el = $('card-' + p).querySelector('.clock');
    el.textContent = fmtClock(c[p]);
    el.classList.toggle('low', c[p] < 30000);
  }
}

let lastTickSecond = -1;
function tickClock(dt) {
  const c = app.clock, g = app.game;
  if (!c || !g || app.phase !== 'play' || app.review >= 0 || paused()) return;
  const p = g.toMove;
  c[p] -= dt * 1000;
  if (c[p] <= 0) {
    c[p] = 0;
    renderClocks(true);
    app.token++; brain.cancel(); app.thinking = false;
    g.timeout(p);
    app.phase = 'over';
    endGame();
    return;
  }
  const sec = Math.ceil(c[p] / 1000);
  if (sec <= 10 && sec !== lastTickSecond && app.seats[p] === 'human') { lastTickSecond = sec; sound.play('tick'); }
  renderClocks();
}

function showHud() {
  const hud = $('hud');
  if (hud.hidden) { hud.hidden = false; measureAndLayout(); }
}

// Where an element rests when nothing is moving it: its layout box, ignoring transforms. The sign and the
// toolbar slide away when a game ends and slide back when the next begins; measured mid-slide, the board
// would be framed into space the sign is about to take back.
function restingBox(el) {
  let top = 0, left = 0;
  for (let e = el; e; e = e.offsetParent) { top += e.offsetTop; left += e.offsetLeft; }
  return { top, left, bottom: top + el.offsetHeight, right: left + el.offsetWidth, width: el.offsetWidth, height: el.offsetHeight };
}

// Fit the board in the space between the HUD's panels.
// With `smooth`, the camera eases to the new framing (a panel opened or closed).
function measureAndLayout(smooth = false) {
  if (!stage) return;
  const W = innerWidth, H = innerHeight;
  const hud = $('hud');
  let ins = { top: 24, bottom: 24, left: 12, right: 12 };
  if (!hud.hidden) {
    const r = el => el.getBoundingClientRect();
    const sign = restingBox($('sign')), tools = restingBox(hud.querySelector('.tools'));
    app.signBottom = sign.bottom;
    ins.top = sign.bottom + 10;
    ins.bottom = H - tools.top + 10;
    const ledger = $('ledger');
    if (!ledger.hidden) {
      const lr = r(ledger);
      if (lr.width < W * 0.5) ins.right = W - lr.left + 12;
      else ins.bottom = Math.max(ins.bottom, H - lr.top + 10);
    }
    // The result card replaces the toolbar and the sign is hauled away, so the board can use the
    // space up to the bar (or the player cards, where they sit above the board's middle). The card
    // is measured at its resting place, ignoring its rise-in animation.
    const result = $('result');
    if (!result.hidden) {
      let top = r(hud.querySelector('.bar')).bottom;
      for (const c of [$('card-1'), $('card-2')]) {
        const cr = r(c);
        if (cr.left < W * 0.62 && cr.right > W * 0.38) top = Math.max(top, cr.bottom);
      }
      ins.top = top + 10;
      ins.bottom = H - result.offsetTop + 10;
    }
  }
  stage.fit(W, H, Math.min(devicePixelRatio || 1, 3), ins, smooth);
}

// ---- start-up --------------------------------------------------------------------------------

function decorate() {
  for (const el of document.querySelectorAll('[data-icon]')) el.insertAdjacentHTML('afterbegin', icon(el.dataset.icon));
  for (const el of document.querySelectorAll('[data-mark]')) el.innerHTML = mark(el.dataset.mark);
  drawEmblem($('emblem'));
  drawEmblem($('menu-emblem'));
  drawPortrait($('card-1').querySelector('.portrait'), 'wood');
  drawPortrait($('card-2').querySelector('.portrait'), 'stone');
}

async function fontsReady() {
  if (!document.fonts || !document.fonts.load) return;
  try { await Promise.race([document.fonts.load('11px "Pixelify Sans"'), sleep(1500)]); } catch { /* fall back to the system font */ }
}

function showSample(n) {
  if (n !== 11) return;
  const g = new HexGame({ n, swap: false });
  for (const t of SAMPLE.split(' ')) {
    const m = /^([a-z])(\d+)$/.exec(t);
    if (m) g.play((Number(m[2]) - 1) * n + (m[1].charCodeAt(0) - 97));
  }
  stage.board.sync(g.cells);
  stage.board.setLastMove(g.lastCell);
}

async function boot(data) {
  const stored = data && data.v === 1 ? data : loadLocal();
  if (stored && stored.settings) app.settings = { ...DEFAULT_SETTINGS, ...stored.settings };
  if (stored && stored.setup) app.setup = { ...DEFAULT_SETUP, ...stored.setup };
  if (!LEVEL_NAME[app.setup.level]) app.setup.level = 'journeyman';
  if (!LEVEL_NAME[app.setup.levelw]) app.setup.levelw = 'master';
  if (!PACE[app.settings.pace]) app.settings.pace = 'normal';
  if (![7, 9, 11, 13].includes(app.setup.n)) app.setup.n = 11;
  const current = stored && stored.current && HexGame.fromJSON(stored.current.game);
  const fromHot = !!(data && data.v === 1 && current && !current.over);

  try {
    stage = new Stage($('view'), sound);
  } catch (err) {
    window.__farbankFail && window.__farbankFail('FarBank needs WebGL, which this browser or device has turned off.', true);
    return;
  }
  window.__farbankStarted = true;
  decorate();
  bindSettings(); bindMenu(); bindTools(); bindBoardInput(); bindKeys(); bindZoomTools();
  stage.onZoom = zoomed => updateZoomTools(zoomed);
  await fontsReady();
  const n = current && !current.over ? current.n : app.setup.n;
  stage.build(n);
  applySettings();
  measureAndLayout();
  if (current && !current.over) { stage.board.sync(current.cells); stage.board.setLastMove(current.lastCell); }
  else showSample(n);
  updateLight(true);

  addEventListener('resize', () => measureAndLayout());
  new ResizeObserver(() => measureAndLayout()).observe(document.body);
  // a longer message can wrap the sign onto a second line: make room for it
  new ResizeObserver(() => { if (!$('hud').hidden && restingBox($('sign')).bottom !== app.signBottom) measureAndLayout(true); }).observe($('sign'));
  document.addEventListener('visibilitychange', () => { if (!document.hidden) last = performance.now(); });
  matchMedia('(prefers-reduced-motion: reduce)').addEventListener?.('change', applySettings);
  window.claude?.hot?.snapshot?.(() => snapshot());
  window.__farbank = { app, stage, sound, brain };   // a handle for debugging from the console

  // first frame, then lift the curtain
  requestAnimationFrame(frame);
  await sleep(60);
  const loading = $('loading');
  loading.style.transition = 'opacity 0.5s';
  loading.style.opacity = '0';
  setTimeout(() => { loading.hidden = true; }, 520);

  if (current && !current.over) {
    app.saved = stored.current;
    if (fromHot && resume(stored.current)) return;
  }
  openMenu();
}

let last = performance.now();
function frame(now) {
  // Animation steps are capped so a stall never makes things jump, but the clocks run on real time.
  const real = Math.max(0, (now - last) / 1000), dt = Math.min(0.05, real);
  last = now;
  if (app.fade) {
    const f = app.fade;
    f.t += dt;
    const k = clamp(f.t / f.dur, 0, 1);
    stage.pr.post.uniforms.fade.value = f.from + (f.to - f.from) * k;
    if (k >= 1) { app.fade = null; f.resolve(); }
  }
  tickClock(Math.min(1, real));
  updateAges();
  stage.frame(dt, now / 1000);
  // the view moved under a still mouse (zooming, sliding): the cell beneath it has changed
  const v = stage.view;
  if (v && (v.x !== lastView.x || v.y !== lastView.y || v.s !== lastView.s)) {
    lastView = { x: v.x, y: v.y, s: v.s };
    if (lastPointer.type === 'mouse' && lastPointer.x >= 0 && !$('view').classList.contains('panning')) refreshHover();
    updateZoomTools();
  }
  nightTimer -= dt;
  if (nightTimer <= 0) { nightTimer = 2; sound.setNight(stage.world.nightness); }
  requestAnimationFrame(frame);
}
let nightTimer = 0;
let lastView = { x: 0, y: 0, s: 0 };

// How long each piece on the board has stood (the move that placed it, by cell), for the moss, ferns
// and nests that gather on old pieces. Worked out again only when the position shown changes.
const ages = { game: null, k: -1, n: 0 };
function updateAges() {
  const g = app.game, wild = stage.board.wild;
  if (!g || stage.board.n !== g.n) {
    if (ages.game) { ages.game = null; ages.k = -1; wild.setAges(null, -1); }
    return;
  }
  const k = app.review >= 0 ? app.review : g.moves.length;
  if (ages.game === g && ages.k === k && ages.len === g.moves.length) return;
  ages.game = g; ages.k = k; ages.len = g.moves.length;
  const born = new Int32Array(g.n * g.n).fill(-1);
  g.moves.slice(0, k).forEach((m, j) => {
    if (m.kind === 'swap') { born[m.from] = -1; born[m.to] = j; } else born[m.cell] = j;
  });
  wild.setAges(born, k);
}

const start = data => { boot(data || {}).catch(err => { console.error(err); window.__farbankFail && window.__farbankFail('Something went wrong while starting FarBank. Reload the page to try again.', true); }); };
window.claude?.hot?.ready ? window.claude.hot.ready(start) : start(window.claude?.hot?.data ?? {});
