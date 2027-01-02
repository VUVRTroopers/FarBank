// FarBank: the game controller. It owns the rules (HexGame), whose turn it is, the computer opponent,
// clocks, the HUD and saving; the Stage draws what it is told.

import { Stage, PIXEL_TARGETS } from './stage.js';
import { Sound } from './audio.js';
import { Brain } from './brain.js';
import { HexGame, WOOD, STONE, EMPTY, cellName, neighbours, other } from './hex.js';
import { drawEmblem, icon, mark, mug, markArt, paintArt, climbArt, pipArt } from './sprites.js';
import { gameAt, wayBack, computerIn, computerName, packFork, unpackFork } from './fork.js';
import { initControls, showControls } from './controls.js';
import { TOP, levelName, readLevel } from './levels.js';
import { award, markFor, standing, tierOf, describe, rankLine, loadMark, saveMark, readMark, SIZES } from './marks.js';
import { timeAt, KERB } from './world.js';
import { analyse, progressOf, LAMPS } from './analysis.js';
import { STAND } from './board.js';
import { HEX_R, clamp } from './geo.js';
import { Online } from './online.js';
import { encodeMoves, cleanName } from './netplay.js';
import { readInvite } from './invite.js';
import { Postcard } from './postcard.js';
import { toSgf, toLink, fromLink, readRecord, fileName } from './record.js';
import { Coach } from './coach.js';
import { faceArt } from './coach-face.js';
import { Teller } from './telling.js';
import { Face } from './builder-life.js';
import { explain, critique, fill, aboutThem, TIPS } from './reasons.js';
import { SAY } from './coach-words.js';
import { sightings } from './sightings.js';
import { Notebook, toFile, fromFile, worthKeeping } from './notebook.js';
import { Album } from './album.js';
import { fromProgress, joined } from './carry.js';
import { Progress } from './progress.js';
import { NameCard } from './namecard.js';
import { Pace } from './pace.js';
import { Hung } from './hung.js';
import { Book } from './book.js';
import { safely, stumbled, stumbles } from './safely.js';
import { Hurry, urgency } from './hurry.js';
import { GRADES } from './puzzles.js';
import { Setter } from './setter.js';
import { Solve } from './solve.js';
import { spotFor } from './spot.js';
import { cellsNamed, Plates } from './named.js';
import { Tour, SIZE as TOUR_SIZE, position as tourPosition } from './tour.js';

const $ = id => document.getElementById(id);
const STORE_KEY = 'farbank.v1';
const NAME = { [WOOD]: 'Woodsman', [STONE]: 'Mason' };
const KIND = { [WOOD]: 'wood', [STONE]: 'stone' };
const GOAL = { [WOOD]: 'Bridge from bank to bank', [STONE]: 'Wall from falls to falls' };
const MIN_THINK = 750;     // ms: even a quick reply waits this long, so moves don't snap back instantly
const BRISK_THINK = 250;   // the same with reduced motion, where play is to be brisk
// Watching two computers: the least time from one move to the next at each pace (a long search takes longer).
const PACE = { slow: { ms: 2600, label: 'Slow' }, normal: { ms: 1200, label: 'Normal' }, fast: { ms: 350, label: 'Fast' } };
const PACES = ['slow', 'normal', 'fast'];
const DEFAULT_SETTINGS = { sound: true, music: true, ambience: true, volume: 0.8, light: 'passing', pixel: 'medium', confirm: 'touch', motion: 'system', coords: false, pace: 'normal' };
// level: the computer's skill against you, or the Mason's when two computers play; levelw: the Woodsman's then.
const DEFAULT_SETUP = { mode: 'cpu', side: 'wood', level: 4, levelw: TOP, n: 11, clock: 0, swap: true, coach: false, grade: 3 };
// A position to show behind the title menu before the first game.
const SAMPLE = 'f6 e7 g5 f7 h4 c8 g4 d7 e5 d6 c5 c6 i3 g8';

const sound = new Sound();
const notebook = new Notebook();       // the old man's: finished games, crests, stages cleared, what has been seen
sightings.heard = id => { if (notebook.saw(id) && stage) stage.jotted(); };
sound.music.mood = gameHeat;
const brain = new Brain();
const online = new Online();
const coach = new Coach();
const setter = new Setter();
let stage = null;
let myMark = loadMark();   // this player's crests, by board (see marks.js)

const app = {
  faces: {},             // the builders' portraits on their cards, by player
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
  aided: new Set(),      // help asked for against the computer this game ('hint', 'undo'): no crest then
  newMark: null,         // a crest just earned (award()'s answer), to sparkle onto your card
  watchPaused: false,     // two computers playing: held between moves by the viewer
  skipCelebration: null,  // while the win plays out: jump to its end, or (new game) drop it
  cancelCelebration: null,
  saved: null,           // a game in progress found at start-up
  swapNudged: false,
  tapTold: false,
  signBottom: 0,         // where the turn sign rested when the board was last framed
  instantEnd: false,
  starting: false,       // a new game is being set up on the board
  startTok: 0,     // a finished game picked up after a reload: no second celebration
  puzzle: null,          // the puzzle being solved (see solve.js)
  fork: null,            // playing on from a move of a finished game: where from, and that game (see fork.js)
  net: { clockAt: 0, clockSaved: 0, awaySince: 0, claimTold: false, asked: null },
  // the coach (games against the computer with the Coach on): the study of the position in front of the
  // player, the judging of their last move, what it made of each of their moves (by ply), the note on
  // screen, whether the hot spots are showing, and a look back over a finished game
  coach: { ponder: null, judging: null, gen: 0, log: [], note: null, heat: false, turns: null },
};

// ---- small helpers ---------------------------------------------------------------------------

const sleep = ms => new Promise(r => setTimeout(r, ms));
const isTouchType = t => t === 'touch' || t === 'pen';
const fmtClock = ms => { const s = Math.max(0, Math.ceil(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
const fmtDuration = ms => { const s = Math.round(ms / 1000); return s < 60 ? `${s}s` : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
const reducedMotion = () => app.settings.motion === 'reduced' || (app.settings.motion === 'system' && matchMedia('(prefers-reduced-motion: reduce)').matches);
const vsCpu = () => app.used ? app.used.mode === 'cpu' : app.setup.mode === 'cpu';
const onlineGame = () => !!app.used && app.used.mode === 'online';
// The other player online: their name as the platform gives it, or else their side.
const oppName = () => online.oppName || NAME[online.oppSeat];
const esc = t => String(t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const watching = () => (app.used ? app.used.mode : app.setup.mode) === 'watch';
// Someone else's game: a saved one opened to go back over ('record'), or one being played online that
// this page is looking on at ('spectate'). Nothing on the board is this player's to do.
const recorded = () => !!app.used && app.used.mode === 'record';
const spectating = () => !!app.used && app.used.mode === 'spectate';
const lookingOn = () => recorded() || spectating();
const puzzling = () => !!app.used && app.used.mode === 'puzzle';
// The old man's tour (tour.js), on its own little board.
const touring = () => !!app.used && app.used.mode === 'tour';
// Who sits on side p there: the name the record or the platform gives them, or ''.
const nameThere = p => (recorded() ? (app.used.shown || app.used.names)[p] : spectating() && online.look && online.look.now ? online.nameOf(online.look.now.by[p]) : '');
const sideName = p => nameThere(p) || NAME[p];
const levelOf = p => { const u = app.used || app.setup; const l = watching() && p === WOOD ? u.levelw : u.level; return readLevel(l); };
const humanSide = () => (app.seats[WOOD] === 'human' && app.seats[STONE] !== 'human' ? WOOD : app.seats[STONE] === 'human' && app.seats[WOOD] !== 'human' ? STONE : 0);
const anyDialogOpen = () => !!document.querySelector('dialog[open]');
const paused = () => anyDialogOpen() || document.hidden;

function announce(msg) { const el = $('sr'); el.textContent = ''; requestAnimationFrame(() => { el.textContent = msg; }); }

const teller = new Teller({ still: () => reducedMotion(), speak: (syllables, mood, after) => sound.speak(syllables, mood, after) });
let toastTimer = 0;
function toast(msg, ms = 2800) {
  const t = $('toast');
  teller.hush(t);
  t.classList.remove('spoken');
  unname();
  t.textContent = msg;
  t.classList.add('show');
  placeToast();
  clearTimeout(toastTimer);
  toastTimer = setTimeout(hideToast, ms);
}
function hideToast() {
  const t = $('toast');
  teller.hush(t); t.classList.remove('show');
  if (app.naming === t) unname();
}

// A message goes where there is room for it beside the board, near the sign (spot.js).
function placeToast() {
  const t = $('toast'), board = stage && !$('hud').hidden && stage.boardShape();
  if (!t.classList.contains('show')) return;                 // on its way out: it goes from where it stood
  t.removeAttribute('style');
  if (!board) return;
  const bar = restingBox($('hud').querySelector('.bar')).bottom, sign = restingBox($('sign')), under = signBox();
  const seen = el => !el.hidden && el.offsetWidth > 0;
  const boxes = [sign, under, ...[$('card-1'), $('card-2'), $('ledger'), $('coach-note'), $('result'), $('solved'), $('hud').querySelector('.tools')].filter(seen).map(restingBox)];
  const widths = [0, 340, 290, 240];
  const sizes = widths.map(w => () => { t.style.maxWidth = w ? `${w}px` : ''; return { w: Math.ceil(t.getBoundingClientRect().width), h: t.offsetHeight }; });
  const at = spotFor(sizes, { W: innerWidth, H: innerHeight, top: under.bottom + 9, bar, boxes, board });
  const hud = $('hud').getBoundingClientRect();
  t.classList.toggle('over', at.over);
  Object.assign(t.style, { maxWidth: widths[at.size] ? `${widths[at.size]}px` : '', left: `${at.x - hud.left}px`, top: `${at.y - hud.top}px`, transform: 'none' });
}

function loadLocal() {
  try { const raw = localStorage.getItem(STORE_KEY); return raw ? JSON.parse(raw) : null; } catch { return null; }
}

function snapshot() {
  return {
    v: 1,
    settings: { ...app.settings },
    setup: { ...app.setup },
    // the game in progress, or one put aside: found at start-up, or left to look at someone else's
    current: myGame() || app.saved,
  };
}
// This player's own unfinished game, as it is kept; null if there is none on the board.
function myGame() {
  const g = app.game;
  if (!g || app.phase !== 'play' || !app.used || onlineGame() || lookingOn() || puzzling() || touring()) return null;
  if (app.fork && app.saved) return null;          // a try never takes the place of a game put aside
  return { game: g.toJSON(), fork: packFork(app.fork), seats: { ...app.seats }, used: { ...app.used }, clock: app.clock ? { ...app.clock } : null, elapsed: Date.now() - app.started, aided: [...app.aided] };
}
function save() { try { localStorage.setItem(STORE_KEY, JSON.stringify(snapshot())); } catch { /* private mode or full: play on */ } }

// ---- settings --------------------------------------------------------------------------------

function applySettings() {
  const s = app.settings;
  sound.setEnabled(s.sound);
  sound.setMusic(s.music);
  sound.setAmbience(s.ambience);
  sound.setVolume(s.volume);
  const root = document.documentElement;
  root.classList.toggle('reduced', reducedMotion());
  root.classList.toggle('full-motion', s.motion === 'full');
  if (stage) {
    stage.reduced = reducedMotion();
    stage.pxTarget = Object.hasOwn(PIXEL_TARGETS, s.pixel) ? PIXEL_TARGETS[s.pixel] : PIXEL_TARGETS.medium;   // Sharp is 0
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

// How near its end the game is, 0 to 1, for the music under it (music.js asks before every bar): quiet with no
// game on or the menu down, then with the day. It settles a little when nobody has built for a while, and a
// clock about to run out warms it.
const paced = { game: null, k: -1, at: 0 };
function gameHeat() {
  const g = app.game;
  if (!g || app.phase !== 'play' || app.starting || $('menu').open) return 0;
  if (app.puzzle) return 0.1 + 0.4 * app.puzzle.marks.length / Math.max(1, app.puzzle.q.find);
  const k = g.moves.length, now = performance.now();
  if (paced.game !== g || paced.k !== k) { paced.game = g; paced.k = k; paced.at = now; }
  const idle = clamp((now - paced.at - 45000) / 90000, 0, 1), left = app.clock ? app.clock[g.toMove] / 60000 : 1;
  return Math.max(dayInfo(g, k).progress * (1 - 0.35 * idle), left < 1 ? 0.6 + 0.35 * (1 - left) : 0);
}

function updateLight(instant = false, g = app.game) {
  if (!stage) return;
  const k = g ? (app.review >= 0 ? app.review : g.moves.length) : 0;
  const info = g ? dayInfo(g, k) : null;
  if (app.settings.light === 'passing') stage.world.setTimePreset(timeAt(info ? info.progress : 0), instant);
  else stage.world.setTime(app.settings.light, instant);
  // Each side's fire burns small and steady at first, and builds as its chain reaches across.
  const fire = s => (s ? 0.8 + 0.55 * s.reach + (s.level >= LAMPS.THREAT ? 0.2 : 0) : 0.8);
  stage.world.setFireBoost(stage.world.campfire, fire(info && info.sides[WOOD]), instant);
  stage.world.setFireBoost(stage.world.brazier, fire(info && info.sides[STONE]), instant);
  // and the keeper may come out to watch when a side is one move from crossing
  if (g && app.review < 0 && app.phase === 'play' && !instant) stage.tension(!!info && (info.sides[WOOD].level >= LAMPS.THREAT || info.sides[STONE].level >= LAMPS.THREAT));
}

function syncSettingsForm() {
  const s = app.settings;
  $('set-sound').checked = s.sound;
  $('set-music').checked = s.music;
  $('set-ambience').checked = s.ambience;
  $('set-volume').value = String(s.volume);
  $('set-coords').checked = s.coords;
  showWayIn();
  for (const name of ['light', 'pixel', 'confirm', 'motion']) {
    const el = document.querySelector(`#settings input[name=${name}][value="${s[name]}"]`);
    if (el) el.checked = true;
  }
}

function bindSettings() {
  const s = app.settings;
  const set = (key, value) => { s[key] = value; applySettings(); save(); };
  $('set-sound').addEventListener('change', e => { set('sound', e.target.checked); if (e.target.checked) sound.play('click'); });
  $('set-music').addEventListener('change', e => set('music', e.target.checked));
  $('set-ambience').addEventListener('change', e => set('ambience', e.target.checked));
  $('set-volume').addEventListener('input', e => set('volume', Number(e.target.value)));
  $('set-coords').addEventListener('change', e => set('coords', e.target.checked));
  $('set-progress').addEventListener('click', () => { sound.unlock(); sound.play('click'); progress.show(); });
  for (const name of ['light', 'pixel', 'confirm', 'motion']) {
    for (const el of document.querySelectorAll(`#settings input[name=${name}]`)) el.addEventListener('change', () => { if (el.checked) set(name, el.value); });
  }
}

// ---- the menu --------------------------------------------------------------------------------

const readGrade = v => (GRADES[Number(v)] ? Number(v) : DEFAULT_SETUP.grade);

function syncSetupForm() {
  const s = app.setup, f = $('setup-form');
  for (const [name, value] of Object.entries({ mode: s.mode, side: s.side, level: s.level, levelw: s.levelw, grade: s.grade, n: String(s.n), clock: String(s.clock) })) {
    const el = f.querySelector(`input[name=${name}][value="${value}"]`);
    if (el) el.checked = true;
  }
  $('opt-swap').checked = s.swap;
  $('opt-coach').checked = !!s.coach;
  setupFormState();
}

function readSetupForm() {
  const f = $('setup-form');
  const val = name => f.querySelector(`input[name=${name}]:checked`)?.value;
  return {
    mode: ['local', 'watch', 'online', 'puzzle'].includes(val('mode')) ? val('mode') : 'cpu',
    side: ['wood', 'stone', 'random'].includes(val('side')) ? val('side') : 'wood',
    level: readLevel(val('level')),
    levelw: readLevel(val('levelw'), TOP),
    grade: readGrade(val('grade')),
    n: [7, 9, 11, 13].includes(Number(val('n'))) ? Number(val('n')) : 11,
    clock: [0, 5, 10, 20].includes(Number(val('clock'))) ? Number(val('clock')) : 0,
    swap: $('opt-swap').checked,
    coach: $('opt-coach').checked,
  };
}

// Two players: both seats are taken, and no computer's skill to set.
// Two computers: the seats give way to the Woodsman's skill, the computer's skill becomes the Mason's,
// and there is no clock (each computer keeps to its own thinking time).
// Online: the open games appear above the settings, which become the ones to host with.
// Puzzles: only a board and how hard. One is made ready while the menu is still open.
function setupFormState() {
  const { mode, side } = readSetupForm(), local = mode === 'local', watch = mode === 'watch', net = mode === 'online', puzzle = mode === 'puzzle';
  $('f-side').hidden = watch || puzzle;
  $('f-level-wood').hidden = !watch;
  $('f-side').disabled = local;
  $('f-level').disabled = $('f-level').hidden = net || local || puzzle;
  $('f-level-legend').textContent = $('f-level-name').textContent = watch ? 'Mason' : 'Computer';
  $('f-level-name').dataset.who = watch ? 'stone' : '';
  $('f-clock').disabled = $('f-clock').hidden = watch || puzzle;
  $('f-grade').hidden = !puzzle;
  $('f-extras').hidden = puzzle;
  $('f-coach').hidden = mode !== 'cpu';
  $('f-online').hidden = $('host-head').hidden = !net;
  const them = net ? 'Anyone' : 'Computer';
  showControls($('setup-form'), local ? { seats: { wood: 'Player 1', stone: 'Player 2' }, yours: 'both' }
    : side === 'random' ? { seats: { wood: 'You?', stone: 'You?' }, yours: 'either' }
    : { seats: { wood: side === 'wood' ? 'You' : them, stone: side === 'stone' ? 'You' : them }, yours: side });
  $('menu-start').textContent = watch ? 'Start watching' : net ? 'Host a game' : puzzle ? 'Start training' : 'New game';
  $('menu-start').disabled = net && !online.usable;
  showInvite(net);
  if (net) { online.connect(); renderLobby(); }
  clearTimeout(readyTimer);
  if (puzzle) readyTimer = setTimeout(() => { const s = readSetupForm(); if (s.mode === 'puzzle') setter.prepare(s.n, s.grade).catch(() => {}); }, 500);
}
let readyTimer = 0;      // waits for the choice of puzzle to settle

// The open games, as rows to join. Rebuilt only when what it shows changes, so a click is never lost
// to a redraw.
let lobbyShown = [], tablesShown = [], lobbyHtml = '';
function renderLobby() {
  if ($('f-online').hidden) return;
  const st = online.status;
  $('lobby-here').textContent = st === 'ready' && online.here ? `${online.here} ${online.here === 1 ? 'other' : 'others'} here now` : '';
  $('menu-start').disabled = !online.usable;
  showInvite(true);
  let html;
  if (st !== 'ready') {
    lobbyShown = []; tablesShown = [];
    html = `<li class="lobby-empty">${st !== 'unavailable' ? 'Connecting…' : unavailableText()}</li>`;
  } else {
    lobbyShown = online.lobby;
    tablesShown = online.tables;
    html = !lobbyShown.length && !tablesShown.length
      ? '<li class="lobby-empty">No open games right now. Host one, and anyone who opens FarBank will see it here.</li>'
      : lobbyShown.map((e, k) => {
        const s = e.settings, yours = other(s.hs), name = online.nameOf(e.by) || (online.hides(e.by) ? NAME[s.hs] : '');
        const title = e.mine ? 'Your game, in another tab' : name ? `${name}'s game` : `Game ${e.code}`;
        const meta = `${s.n}×${s.n} · ${s.clock ? `${s.clock} min` : 'no clock'} · ${s.swap ? 'swap rule' : 'no swap'} · you play the ${NAME[yours]}`;
        return `<li><span class="lobby-mark" aria-hidden="true">${mark(KIND[yours])}</span><div class="lobby-game"><b>${e.mine ? `<em>${esc(title)}</em>` : nameTag(e.by, s.hs, title)}${crestTag(e.mark)}</b><span>${esc(meta)}</span></div>` +
          `<button type="button" class="wbtn primary" data-join="${k}" aria-label="Join ${esc(title)}">Join</button></li>`;
      }).join('');
    // the games already being played, to look on at; how far they have got is filled in below, so a move
    // never redraws a row that is about to be tapped
    html += tablesShown.map(t => {
      const who = [WOOD, STONE].map(p => `${nameTag(t.by[p], p, online.nameOf(t.by[p]) || NAME[p])}${crestTag(t.marks[p])}`);
      const plain = [WOOD, STONE].map(p => online.nameOf(t.by[p]) || `the ${NAME[p]}`);
      return `<li class="table"><span class="lobby-mark pair" aria-hidden="true">${mark('wood')}${mark('stone')}</span><div class="lobby-game"><b>${who.join(' <i>·</i> ')}</b><span>${t.settings.n}×${t.settings.n} · <span data-ply></span></span></div>` +
        `<button type="button" class="wbtn sq" data-watch="${esc(t.code)}" title="Watch" aria-label="Watch ${esc(plain[0])} play ${esc(plain[1])}">${icon('eye')}</button></li>`;
    }).join('');
  }
  if (html !== lobbyHtml) { lobbyHtml = html; $('lobby-list').innerHTML = html; paintCrests($('lobby-list')); }
  $('lobby-list').querySelectorAll('[data-ply]').forEach((el, k) => {
    const text = `move ${tablesShown[k].moves + 1}`;
    if (el.textContent !== text) el.textContent = text;
  });
  $('lobby-note').textContent = st !== 'ready' || online.canInvite ? ''
    : 'To invite someone new, share this page with them from the Share button at the top. They need to be signed in to Claude.';
  const nameRow = $('lobby-name-row');
  nameRow.hidden = !(st === 'ready' && online.choosesNames);
  if (!nameRow.hidden && document.activeElement !== $('lobby-name')) $('lobby-name').value = online.myName;
  $('lobby-name-says').hidden = nameRow.hidden || !online.nameIsHidden;
}

// A name in the lobby, to tap for that player's card; one who gave none is only text.
const nameTag = (by, p, words) => (online.goesBy(by) && online.canHide(by) ? `<button type="button" class="named${brief(words)}" data-by="${esc(by)}" data-p="${p}">${esc(words)}</button>` : `<em class="${brief(words)}">${esc(words)}</em>`);
const brief = words => (words.length < 10 ? ' brief' : '');          // where two don't fit, the long one gives way
const nameCard = new NameCard({ online, stands: p => NAME[p], click: () => sound.play('click') });
function showNameCard(by, p) { sound.unlock(); sound.play('click'); nameCard.show(by, p, online.markBy(by)); }

// The menu's envelope: ask a friend, or the postcard again while one is out, or on to the friend who has come.
function showInvite(net) {
  const b = $('menu-invite');
  b.hidden = !net || !online.canInvite;
  if (b.hidden) { $('menu-start').classList.add('primary'); return; }
  b.disabled = !online.usable;
  b.classList.toggle('primary', !!online.caller);
  $('menu-start').classList.toggle('primary', !online.caller);
  const says = online.caller ? `${friendsName()} is here` : online.outstanding ? 'Postcard' : 'Invite a friend', text = b.lastElementChild;
  if (text.textContent !== says) text.textContent = says;
}

// Why online play is off here, and what to do about it.
function unavailableText() {
  if (online.why === 'unreachable') return 'Can\'t reach the online game right now. Check your connection, then <button type="button" class="linkish" data-retry>try again</button>.';
  if (online.service === 'claude') return 'Online play works when FarBank is opened on Claude while you are signed in.';
  return 'Online play isn\'t set up on this copy of FarBank. It works when FarBank is opened on Claude, or here once a Firebase project is added (see the README).';
}

function openMenu() {
  if (!stage) return;
  tour.leave('nowhere');
  syncSetupForm();
  if (postcard.due) { postcard.answer(); return; }         // someone is waiting for an answer to that first
  const inGame = (app.phase === 'play' && app.game) || app.phase === 'over' || onlineGame();
  const cont = $('menu-continue');
  cont.hidden = !(inGame || app.saved || online.offered);
  cont.textContent = inGame ? (puzzling() ? 'Back to training' : 'Back to the game') : app.saved ? 'Continue game' : 'Continue online game';
  $('menu-saved').hidden = !(inGame && (lookingOn() || puzzling() || onlineGame() || app.fork) && app.saved);      // a game of their own, put aside for this one
  clearPending();
  if (!$('menu').open) letMenuDown();
  warnOnce();
}

// The menu comes down on ropes and is hauled up again, and the sign and toolbar make way for it. It is
// closed from the moment it starts to leave, so the game never waits for it: the rest is only for show.
let menuGone = 0, menuCame = 0;
const HAUL = 420;                                       // ms, as in the style sheet's haul-up
const menuLeaving = () => $('menu').classList.contains('leaving');
function setHaul() {                                    // how far up it must go to be out of sight
  const menu = $('menu');
  for (const el of [menu, $('menu-hang')]) el.style.setProperty('--haul', `${menu.offsetTop + menu.offsetHeight + 16}px`);
}
function menuLeft() {
  clearTimeout(menuGone);
  $('menu').classList.remove('leaving');
  $('menu').inert = false;
  $('menu-hang').classList.remove('up');
}
function letMenuDown(shown = false) {              // `shown`: only to be looked at, for the tour
  const menu = $('menu'), hang = $('menu-hang');
  const first = !app.menuSeen;
  app.menuSeen = true;
  menuLeft();
  for (const el of [menu, hang]) el.classList.remove('still');
  clearTimeout(menuCame);                             // once down it is still: turning the motion up in Settings must not let it down again
  menuCame = setTimeout(() => { for (const el of [menu, hang]) el.classList.add('still'); }, 1000);
  menu.inert = shown;
  if (shown) menu.show(); else menu.showModal();
  menu.scrollTop = 0;
  setHaul();
  for (const el of [menu, hang]) el.classList.toggle('first', first);
  hang.classList.add('down');
  $('hud').classList.add('aside');
  if (!reducedMotion()) sound.play('let-down');
}
function closeMenu() {
  const menu = $('menu'), hang = $('menu-hang');
  if (!menu.open) return;
  const show = !reducedMotion();
  if (show) {
    setHaul();
    menu.inert = true;
    menu.classList.add('leaving');
    hang.classList.add('up');
    menuGone = setTimeout(menuLeft, HAUL);
    sound.play('haul-up');
  } else menu.inert = false;
  menu.close();
  hang.classList.remove('down');
  setTimeout(() => { if (!app.starting) hudBack(); }, show ? 160 : 0);   // a new game brings them back itself, once it is ready
}
// Settings, the rules and a player's progress hang on ropes of their own, in front of the menu or of the board.
const hung = Object.fromEntries(['settings', 'rules', 'progress'].map(id => [id, new Hung($(id), { calm: reducedMotion, play: name => sound.play(name) })]));
function openSettings(how) { syncSettingsForm(); hung.settings.down(how); }
function hudBack() { if (!$('menu').open) $('hud').classList.remove('aside'); }

// Anything that takes this player away from an online game they are playing asks first: it costs the game.
const inOnlineGame = () => onlineGame() && app.phase === 'play' && online.phase === 'playing' && !!app.game && !app.game.over;
function leaveFirst(go) {
  if (!inOnlineGame()) { go(); return; }
  ask({ title: 'Leave the online game?', text: `Leaving counts as resigning: ${oppName()} wins.`, ok: 'Leave' }, go);
}

function bindMenu() {
  const menu = $('menu'), behindMenu = () => app.phase === 'play' || app.phase === 'over' || onlineGame();   // is there a game to go back to?
  initControls($('setup-form'), { reduced: reducedMotion, sound: k => sound.play('peg', { k }) });
  $('setup-form').addEventListener('change', () => { setupFormState(); app.setup = readSetupForm(); save(); });
  $('setup-form').addEventListener('submit', e => {
    e.preventDefault();
    sound.unlock();
    app.setup = readSetupForm();
    const net = app.setup.mode === 'online';
    if (net && !online.usable) return;
    const start = () => { closeMenu(); if (net) hostOnline(app.setup); else if (app.setup.mode === 'puzzle') newPuzzle(app.setup.n, app.setup.grade); else newGame(app.setup); };
    if (inOnlineGame()) leaveFirst(() => { leaveOnline(true); start(); });
    else if (net) onlyMatch(() => { leaveOnline(false); start(); });          // one's own game is put aside, not lost
    else if (app.phase === 'play' && app.game && app.game.moves.length > 0 && app.setup.mode !== 'puzzle' && !watching() && !onlineGame() && !lookingOn() && !puzzling()) {   // a watched game is no one's to lose, and one's own is kept through a puzzle
      ask({ title: 'Start a new game?', text: 'The game in progress will be abandoned.', ok: 'New game', danger: false }, start);
    } else { leaveOnline(false); start(); }
  });
  $('lobby-list').addEventListener('click', e => {
    if (e.target.closest('button[data-retry]')) { online.retry(); renderLobby(); return; }
    const there = e.target.closest('.lobby-game'), names = there ? there.querySelectorAll('.named') : [];
    const named = e.target.closest('.named') || (names.length === 1 && names[0]);      // anywhere on the words, where there is only one player
    if (named) { showNameCard(named.dataset.by, Number(named.dataset.p)); return; }
    const b = e.target.closest('button[data-join], button[data-watch]');
    if (!b || !online.usable) return;
    const table = b.dataset.watch !== undefined && tablesShown.find(t => t.code === b.dataset.watch);
    const entry = !table && lobbyShown[Number(b.dataset.join)];
    if (!table && !entry) return;       // over, or taken, in the moment before the tap
    sound.unlock(); sound.play('click');
    const go = () => {
      leaveOnline(true);
      closeMenu();
      if (table) watchTable(table);
      else { online.join(entry); showWaiting(); }
    };
    leaveFirst(table ? go : () => onlyMatch(go));
  });
  // where players choose their own names (Firebase): kept as typed, sent once typing pauses
  let nameTimer = 0;
  const sendName = () => { clearTimeout(nameTimer); online.setMyName(cleanName($('lobby-name').value)); renderLobby(); };
  $('lobby-name').addEventListener('input', () => { clearTimeout(nameTimer); nameTimer = setTimeout(sendName, 600); });
  $('lobby-name').addEventListener('change', sendName);
  $('lobby-name').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); sendName(); $('lobby-name').blur(); } });
  // On a phone the keyboard rises over the bottom of the screen. Once it is up, bring the name row
  // into the part of the menu that can still be seen, if it isn't there already. When it goes down,
  // put back any scroll the browser gave the page itself to show the box: the page never scrolls.
  const nameBox = $('lobby-name');
  const showNameRow = () => {
    if (document.activeElement !== nameBox) return;
    const menu = $('menu'), vv = window.visualViewport;
    const m = menu.getBoundingClientRect(), row = $('lobby-name-row').getBoundingClientRect();
    const top = Math.max(m.top, vv ? vv.offsetTop : 0) + 12;
    const bottom = Math.min(m.bottom, vv ? vv.offsetTop + vv.height : innerHeight) - 12;
    if (row.top < top || row.bottom > bottom) menu.scrollTop += row.top - top;
  };
  nameBox.addEventListener('focus', () => { for (const ms of [60, 400, 800]) setTimeout(showNameRow, ms); });
  window.visualViewport?.addEventListener('resize', showNameRow);
  nameBox.addEventListener('blur', () => setTimeout(() => { if (scrollX || scrollY) scrollTo(0, 0); }, 120));
  $('menu-continue').addEventListener('click', () => {
    sound.unlock();
    closeMenu();
    if (behindMenu()) return;
    if (app.saved && resume(app.saved)) return;
    if (online.offered && online.adopt(online.offered)) { online.offered = null; resumeOnline(); return; }
    openMenu();
  });
  $('menu-saved').addEventListener('click', () => { sound.unlock(); leaveFirst(() => { const mine = app.saved; leaveOnline(true); closeMenu(); if (!resume(mine)) openMenu(); }); });
  $('menu-invite').addEventListener('click', inviteFriend);
  menu.addEventListener('cancel', e => {
    if (e.target !== menu) return;
    e.preventDefault();
    if (behindMenu()) closeMenu();
  });
  menu.addEventListener('close', () => {
    if (!menu.open && $('menu-hang').classList.contains('down')) {   // closed by the browser itself, as Chrome does when Escape is pressed twice
      if (!behindMenu()) { openMenu(); return; }
      $('menu-hang').classList.remove('down');
      hudBack();
    }
    refreshHover(); updateTools();
  });
  $('menu-tour').addEventListener('click', () => { sound.unlock(); leaveFirst(() => { leaveOnline(true); closeMenu(); tour.start(); }); });
  $('menu-rules').addEventListener('click', () => { sound.play('click'); hung.rules.down(); });
  $('menu-settings').addEventListener('click', () => { sound.play('click'); openSettings(); });
  $('menu-tip').addEventListener('click', () => sound.play('click'));   // a plain link: the browser opens it outside the game
  $('btn-menu').addEventListener('click', () => { sound.play('click'); openMenu(); });
  $('btn-settings').addEventListener('click', () => { sound.play('click'); openSettings(); });
}

// ---- the installed app -------------------------------------------------------------------------

// Running as an installed app, or inside Claude (a sandboxed frame, where installing has no place)?
const installedApp = () => ['fullscreen', 'standalone', 'minimal-ui'].some(m => matchMedia(`(display-mode: ${m})`).matches) || navigator.standalone === true;
const framed = () => !!window.claude || window.top !== window;
const BROWSER = (() => {
  const ua = navigator.userAgent, ios = /iPad|iPhone|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  return { ios, macSafari: !ios && /Macintosh/.test(ua) && /Safari\//.test(ua) && !/Chrome|Chromium|Edg\/|Firefox|OPR\//.test(ua), firefox: /Firefox\//.test(ua), firefoxAndroid: /Android/.test(ua) && /Firefox\//.test(ua),
    name: ios && /CriOS|FxiOS|EdgiOS|OPT\//.test(ua) ? 'This browser' : 'Safari' };
})();

// The menu's "Install app": the browser's own install prompt where it offers one (Chrome, Edge,
// Samsung Internet), else the steps for browsers that install from their own menus (Safari, Firefox
// on Android). Hidden in the installed app, inside Claude, and where neither applies.
function bindInstall() {
  const btn = $('menu-install');
  if (installedApp() || framed() || !isSecureContext) return;
  const { ios, macSafari, firefoxAndroid } = BROWSER;
  const steps = ios ? ['Tap the <b>Share</b> button (a square with an arrow), in the toolbar or under its <b>•••</b> button.', 'Choose <b>Add to Home Screen</b>. Scroll down the list if you don\'t see it.', 'Tap <b>Add</b>.']
    : macSafari ? ['In the menu bar, choose <b>File</b>, then <b>Add to Dock</b>.', 'Click <b>Add</b>.']
    : firefoxAndroid ? ['Open the browser menu (<b>⋮</b>).', 'Choose <b>Install</b> (or <b>Add to Home screen</b>).']
    : null;
  let prompt = null;
  addEventListener('beforeinstallprompt', e => { e.preventDefault(); prompt = e; btn.hidden = false; });
  addEventListener('appinstalled', () => { prompt = null; btn.hidden = true; toast('FarBank is installed. Open it from your home screen or app list.', 4200); });
  if (steps) {
    $('install-steps').innerHTML = steps.map(t => `<li>${t}</li>`).join('');
    btn.hidden = false;
  }
  btn.addEventListener('click', async () => {
    sound.play('click');
    if (prompt) {
      const p = prompt;
      prompt = null;
      p.prompt();
      const { outcome } = await p.userChoice.catch(() => ({ outcome: 'dismissed' }));
      if (outcome === 'accepted' || !steps) btn.hidden = true;   // the browser offers its prompt again later if it was dismissed
    } else if (steps) $('install').showModal();
  });
}

// Keep a copy of the game for offline play (sw.js). Not inside Claude, and not while developing on
// localhost unless asked for with ?sw (a saved copy would hide the changes being made).
function registerOffline() {
  if (!('serviceWorker' in navigator) || !isSecureContext || framed()) return;
  const local = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);
  if (local && !new URLSearchParams(location.search).has('sw')) return;
  const go = () => navigator.serviceWorker.register('sw.js').catch(err => console.warn('FarBank: offline copy unavailable', err));
  // after the game has loaded, so saving the copy doesn't compete with starting up
  setTimeout(go, 2500);
}

// A yes/no question in a built-in dialog (the page cannot use confirm()).
function ask({ title, text, ok, no = 'Keep playing', danger = true }, onOk, onNo) {
  const d = $('confirm');
  $('confirm-title').textContent = title;
  $('confirm-text').textContent = text;
  const btn = $('confirm-ok');
  btn.textContent = ok;
  btn.className = 'wbtn ' + (danger ? 'danger' : 'primary');
  $('confirm-no').textContent = no;
  d.returnValue = '';
  const done = () => { d.removeEventListener('close', done); if (d.returnValue === 'ok') onOk(); else if (onNo) onNo(); };
  d.addEventListener('close', done);
  d.showModal();
}

// ---- starting and resuming -------------------------------------------------------------------

function seatsFor(setup) {
  if (setup.mode === 'local') return { side: 0, seats: { [WOOD]: 'human', [STONE]: 'human' } };
  if (setup.mode === 'watch') return { side: 0, seats: { [WOOD]: 'cpu', [STONE]: 'cpu' } };
  if (setup.mode === 'record' || setup.mode === 'spectate' || setup.mode === 'tour') return { side: 0, seats: { [WOOD]: 'remote', [STONE]: 'remote' } };
  if (setup.mode === 'puzzle') return { side: 0, seats: { [WOOD]: 'human', [STONE]: 'human' } };      // seated once the puzzle is there
  const side = setup.side === 'random' ? (Math.random() < 0.5 ? WOOD : STONE) : setup.side === 'stone' ? STONE : WOOD;
  return { side, seats: { [side]: 'human', [other(side)]: 'cpu' } };
}

// Put up the board for a game of size n, if it isn't the one that stands: the old one drops away and the
// new one falls into place (raise.js), under the light of the game to come (`g`; none for a new one).
async function putUpBoard(n, g = null) {
  if (stage.n === n && !stage.raising.busy) return;
  const laid = () => updateLight(false, g);
  if (reducedMotion() || document.hidden) { stage.raising.finish(); if (stage.n !== n) stage.build(n); measureAndLayout(); laid(); return; }
  await stage.raising.to(n, { measure: () => measureAndLayout(), laid });
}

// A game's pieces go up at speed, in the order they were played, with the day passing over them. `on` says
// whether it is still wanted. Resolves to false if it stopped being so on the way.
async function putUpPieces(g, pieces, on) {
  const board = stage.board;
  board.sync(new Int8Array(g.size));
  board.setLastMove(-1);
  updateLight();
  const span = clamp(pieces.length * 0.05, 0.4, 1.8);
  setSign('', null, { swing: false });
  hudBack();
  sound.play('assemble', { pieces, span });
  board.assemble(pieces, span);
  while (on() && board.tweens.busy) {
    setSign(countMoves(board.cells.reduce((k, c) => k + (c !== EMPTY), g.moves.length - pieces.length)), null, { swing: false });
    await sleep(40);
  }
  return on();
}

async function newGame(setup, opts = {}) {
  const startTok = ++app.startTok;
  app.starting = true;
  try { await setUpGame(setup, opts); } finally { if (app.startTok === startTok) { app.starting = false; hudBack(); } }
  if (setup.mode === 'online' && app.startTok === startTok && onlineGame()) {
    syncFromOnline();
    if (online.opp && online.opp.m) takeClock(online.opp.m.tm);
  }
  if (setup.mode === 'spectate' && app.startTok === startTok) syncLook();
}

async function setUpGame(setup, opts) {
  const startTok = app.startTok, shown = setup.mode === 'tour', keep = shown || setup.mode === 'record' || setup.mode === 'spectate' || setup.mode === 'puzzle';
  const saved = keep || setup.mode === 'online' ? myGame() || app.saved : null;   // someone else's game, one online, a puzzle or the tour leaves this player's own to come back to
  if (!shown) tour.leave('nowhere');
  app.token++;
  if (!opts.resumed && !opts.assemble && setup.mode !== 'record' && !shown) sound.music.ready();   // the music moves into the new game's key, and waits for its opening tune
  brain.cancel();
  resetCoach();
  if (app.cancelCelebration) app.cancelCelebration();
  app.thinking = false; app.hinting = false; app.celebrating = false; app.skipCelebration = null;
  stage.resetZoom();                               // every game opens on the whole board
  app.watchPaused = false;
  app.phase = 'idle';
  clearPending();
  exitReview(false);
  hideResult();
  if (!$('ledger').hidden) toggleLedger(false);
  const net = setup.mode === 'online';
  if (!net) leaveOnline(true);   // any other kind of game ends an online match
  if (setup.mode !== 'spectate') online.unwatch();
  const { side, seats } = net ? { side: online.seat, seats: { [online.seat]: 'human', [other(online.seat)]: 'remote' } } : seatsFor(setup);
  app.seats = seats;
  app.used = { ...setup, human: side };
  app.fork = null;
  app.aided = new Set(); app.newMark = null;
  dropPuzzle();
  app.saved = saved;
  $('hud').classList.add('aside');                 // the sign and toolbar stay away until there is a turn to show
  showHud();
  await putUpBoard(setup.n, opts.game);
  if (menuLeaving()) await sleep(240);             // let the menu clear the board before anything happens on it
  if (app.startTok !== startTok) return;
  let g = app.game = opts.game || new HexGame({ n: setup.n, swap: setup.swap });
  const board = stage.board;
  board.clearVictory();
  // Clear the old pieces off the board with a quick flourish, timed on the board's own clock and spread
  // over half a second at most, so it has finished by the reset below. The reset stops anything of it
  // still to come, so no removal meant for the old game can land on a piece of the new one. With reduced
  // motion the reset is all there is: the old game is gone, and nobody waits.
  if (board.cells.some(c => c !== EMPTY) && !opts.resumed) {
    await sweep(board);
    if (app.game !== g || app.startTok !== startTok) return;
  }
  stage.cast.wood.goHome(); stage.cast.stone.goHome();
  dim(board);
  updateCards();
  if (opts.puzzle) {
    g = await layPuzzle(opts.puzzle, () => app.startTok === startTok);
    if (!g) return;
  }
  // Someone else's game goes up at speed, in the order it was played, with the day passing over it.
  const pieces = opts.assemble && !reducedMotion() ? piecesOf(g) : [];
  if (pieces.length) {
    if (!await putUpPieces(g, pieces, () => app.game === g && app.startTok === startTok)) return;
  } else board.sync(g.cells);
  board.setLastMove(g.lastCell);
  app.clock = opts.clock !== undefined ? opts.clock : setup.clock > 0 && setup.mode !== 'watch' ? { [WOOD]: setup.clock * 60000, [STONE]: setup.clock * 60000 } : null;
  app.net.clockAt = Date.now(); app.net.clockSaved = 0; app.net.claimTold = false;   // the mover reports its clock at once
  calmClocks();
  hudBack();
  if (setup.mode === 'record') { showRecord(g); return; }
  if (shown) return;                               // the rest is up to the tour
  app.phase = 'play';
  app.started = Date.now();
  app.swapNudged = false;
  app.cursor = -1;
  updateLight();
  updateCards(); updateLedger(); renderClocks(true);
  faceIt(WOOD, 'hello', 'hello');
  if (opts.puzzle) { announce(puzzleWords()); showGoal(); }
  if (!opts.resumed && !pieces.length) sound.play('start');
  const you = vsCpu() || net ? ` You are the ${NAME[side]}.` : watching() ? ` The ${levelName(levelOf(WOOD))} Woodsman plays the ${levelName(levelOf(STONE))} Mason.` : '';
  if (!opts.puzzle) announce(`${opts.resumed ? 'Game resumed' : net ? 'New game online' : spectating() ? `Watching ${sideName(WOOD)} play ${sideName(STONE)}` : 'New game'} on ${g.n} by ${g.n}.${you}`);
  if (net && g.over) app.instantEnd = true;
  save();
  app.starting = false;
  nextTurn();
}

async function sweep(board) {
  const left = [];
  for (let i = 0; i < board.cells.length; i++) if (board.cells[i] !== EMPTY) left.push(i);
  if (left.length && reducedMotion()) sound.play('clear', { count: Math.min(3, left.length), span: 0.1 });
  else if (left.length) {
    const step = Math.min(0.014, 0.5 / left.length);
    sound.play('clear', { count: left.length, span: left.length * step + 0.15 });
    left.forEach((cell, k) => board.tweens.add(k * step, 0, () => { if (board.cells[cell] !== EMPTY) board.remove(cell, { fast: true, silent: true }); }));
    await sleep(((left.length - 1) * step + 0.32) * 1000 + 40);
  }
}

// A position's pieces, [cell, player], in the order they were played.
function piecesOf(g) {
  return g.moves.filter(m => m.kind === 'place' ? g.cells[m.cell] === m.player : true).map(m => (m.kind === 'place' ? [m.cell, m.player] : [m.to, STONE]));
}

function resume(saved) {
  const g = saved && HexGame.fromJSON(saved.game);
  if (!g || g.over) return false;
  tour.leave('nowhere');
  app.token++;
  if (app.cancelCelebration) app.cancelCelebration();
  app.celebrating = false; app.skipCelebration = null; app.thinking = false; app.hinting = false;
  online.unwatch();
  exitReview(false);
  hideResult();
  app.phase = 'idle';
  if (!$('ledger').hidden) toggleLedger(false);
  brain.cancel();
  resetCoach();
  dropPuzzle();
  app.seats = { [WOOD]: saved.seats?.[WOOD] === 'cpu' ? 'cpu' : 'human', [STONE]: saved.seats?.[STONE] === 'cpu' ? 'cpu' : 'human' };
  app.used = { ...DEFAULT_SETUP, ...saved.used };
  app.fork = unpackFork(saved.fork, g);
  // help already used in this game still counts; a game saved before crests existed may have had some
  app.aided = new Set(Array.isArray(saved.aided) ? saved.aided.filter(x => x === 'hint' || x === 'undo' || x === 'fork') : ['earlier']);
  app.newMark = null;
  app.watchPaused = false;
  const startTok = ++app.startTok;
  if (stage.n === g.n && !stage.raising.busy) { app.starting = false; stage.resetZoom({ smooth: false }); pickUp(g, saved); return true; }
  // on another size of board: that goes up first, then the pieces, as they were played
  app.saved = saved;                               // still there to come back to, if this is cut short
  app.starting = true;
  const on = () => app.startTok === startTok;
  stage.resetZoom();
  $('hud').classList.add('aside');
  showHud();
  (async () => {
    await putUpBoard(g.n, g);
    if (!on()) return;
    app.game = g;
    updateCards();
    const pieces = reducedMotion() ? [] : piecesOf(g);
    if (pieces.length && !await putUpPieces(g, pieces, on)) return;
    app.starting = false;
    hudBack();
    pickUp(g, saved, pieces.length > 0);
  })();
  return true;
}

// A saved game goes on, on its own board: its clocks, its light and whoever's turn it was.
function pickUp(g, saved, standing = false) {
  app.saved = null;
  showHud();
  app.game = g;
  if (!standing) { stage.board.clearVictory(); stage.board.sync(g.cells); }
  stage.board.setLastMove(g.lastCell);
  stage.cast.wood.goHome(); stage.cast.stone.goHome();
  const c = saved.clock;
  calmClocks();
  app.clock = c && Number.isFinite(c[WOOD]) && Number.isFinite(c[STONE]) ? { [WOOD]: c[WOOD], [STONE]: c[STONE] } : null;
  app.phase = 'play';
  app.started = Date.now() - (Number(saved.elapsed) || 0);
  updateLight(!standing);
  updateCards(); updateLedger(); renderClocks(true);
  faceIt(WOOD, 'hello', 'hello');
  announce('Game resumed.');
  nextTurn();
}

// ---- turns -----------------------------------------------------------------------------------

function humanCanAct() {
  const g = app.game;
  if (onlineGame() && (online.phase !== 'playing' || online.asking)) return false;
  if (app.puzzle && app.puzzle.busy) return false;
  return !!g && app.phase === 'play' && !g.over && app.review < 0 && app.seats[g.toMove] === 'human' && !app.thinking && !anyDialogOpen();
}

function turnSign() {
  const g = app.game;
  if (!g || app.phase !== 'play') return;
  const p = g.toMove;
  if (watching() && app.watchPaused) setSign('Paused', null, { swing: false });
  else if (puzzling()) setSign(!app.puzzle ? '' : app.puzzle.q.toEnd ? 'Find the way across' : 'Find the strongest move', KIND[p], { swing: false });
  else if (onlineGame()) {
    if (online.status !== 'ready') setSign(online.status === 'unavailable' ? 'Can\'t reach the online game' : 'Connecting…', null, { swing: false });
    else if (!online.connected) setSign(online.wasConnected ? 'Reconnecting…' : 'Connecting…', null, { swing: false });
    else if (online.asking) setSign(`Asking ${oppName()} to take back…`, KIND[online.seat], { swing: false });
    else if (app.seats[p] === 'remote') setSign(online.away ? `Waiting for ${oppName()} to come back…` : `${oppName()}'s turn`, KIND[p]);
    else setSign(g.canSwap() ? 'Your turn: build or swap' : 'Your turn', KIND[p]);
  }
  else if (spectating()) {
    const s = online.look && online.look.now;
    if (!online.connected) setSign(online.status === 'unavailable' ? 'Can\'t reach the online game' : 'Reconnecting…', null, { swing: false });
    else if (s && s.away[p]) setSign(`Waiting for ${sideName(p)} to come back…`, KIND[p], { swing: false });
    else setSign(nameThere(p) ? `${nameThere(p)}'s turn` : `${NAME[p]} to build`, KIND[p]);
  }
  else if (touring()) setSign(app.seats[p] === 'human' ? 'Your turn' : 'The Mason\'s turn', KIND[p]);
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
  safely('The builders', castWatch);
  safely('The coach', coachTurn);
  if (app.seats[p] === 'cpu') { think(); return; }
  if (app.seats[p] === 'remote') { refreshHover(); return; }
  if ((vsCpu() || onlineGame()) && g.moves.length) sound.play('turn', { delay: 0.35 });
  if (g.canSwap() && !app.swapNudged) {
    app.swapNudged = true;
    nudge($('act-swap'));
    toast(vsCpu() || onlineGame() ? 'You may claim the Woodsman\'s opening with Swap, or build anywhere.' : 'Mason: build, or claim the opening with Swap.', 4200);
  }
  if (app.puzzle) app.puzzle.ponder(g.cells).then(() => { if (app.game === g) showGoal(); }, () => {});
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
  const least = watching() ? (PACE[app.settings.pace] || PACE.normal).ms : reducedMotion() ? BRISK_THINK : MIN_THINK;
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

// Show a move. The game itself has already moved on, so if the drawing trips, the board is set out afresh
// from the position and play goes on: a slip in the picture must never leave a player waiting.
function drawMove(fn) {
  try { fn(stage.board); } catch (err) {
    stumbled('Showing a move', err);
    safely('Setting out the board', () => { stage.board.sync(app.game.cells); stage.board.setLastMove(app.game.lastCell); });
  }
}

function playMove(cell) {
  if (puzzling()) { solveMove(cell).catch(trippedUp); return true; }
  const g = app.game, p = g.toMove, ply = g.moves.length, lastQ = g.lastCell;
  // the coach judges the player's builds (not an opening made under the swap rule)
  const before = coachOn() && app.seats[p] === 'human' && !(ply === 0 && g.swapRule) ? posOf(g) : null;
  const m = g.play(cell);
  if (!m) return false;
  clearPending();
  if (app.seats[p] === 'human') { hideNote(); setHeat(false); }
  if (before) safely('The coach', () => judgeMove(g, before, cell, ply, lastQ));
  drawMove(board => {
    dim(board);
    board.place(cell, p);
    board.setLastMove(cell);
    if (app.cursor === cell) board.setHover(-1, p, false);
    if (app.seats[p] !== 'human') stage.ensureVisible(...board.cellPos(cell), 70);   // zoomed in elsewhere: look over
  });
  if (onlineGame() && app.seats[p] === 'human') online.moved(g, app.clock);
  maybeTellZoom();
  announce(`${NAME[p]} builds on ${cellName(g.n, cell)}.`);
  faceIt(p, 'built', 'seen');
  stage.noticed();
  afterMove();
  if (touring() && app.seats[p] === 'human') tour.built(cell);
  return true;
}

function doSwap() {
  const g = app.game;
  const m = g.swap();
  if (!m) return;
  clearPending();
  hideNote();
  setHeat(false);
  drawMove(board => {
    dim(board);
    board.swap(m.from, m.to);
    board.setLastMove(m.to);
  });
  const msg = `The Mason claims the opening: the deck on ${cellName(g.n, m.from)} becomes a tower on ${cellName(g.n, m.to)}.`;
  if (onlineGame() && app.seats[STONE] === 'human') online.moved(g, app.clock);
  toast(watching() || spectating() ? `${nameThere(STONE) || 'The Mason'} claims the opening.` : app.seats[STONE] === 'cpu' ? 'The Mason claims your opening! Build again.' : app.seats[STONE] === 'remote' ? `${oppName()} claims your opening! Build again.` : 'You claim the opening.', 3400);
  announce(msg);
  faceIt(STONE, 'claimed', 'robbed');
  afterMove();
}

function afterMove() {
  save();
  safely('The passing day', updateLight);
  updateLedger();
  updateTools();
  if (app.game.over) {
    app.phase = 'over';
    updateCards(); updateTools();
    // the music turns for home, in time for the closing tune at the end of the run up the chain (see celebrate)
    if (app.game.path && !reducedMotion()) sound.music.lead(0.75 + 0.25 + 0.065 * app.game.path.length + 0.09);
    setTimeout(() => endGame(), reducedMotion() ? 120 : 750);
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
  if (!g.isLegal(cell) || (touring() && !tour.allows(cell))) { sound.play('deny'); clearPending(); if (touring()) tour.notThere(); return; }
  if (needsConfirm(type) && app.pending !== cell) { setPending(cell); return; }
  playMove(cell);
}

function setPending(cell) {
  app.pending = cell;
  stage.board.setHover(cell, app.game.toMove);
  $('act-build').hidden = false;
  sound.play('hover');
  if (!app.tapTold) { app.tapTold = true; if (!touring()) toast('Tap again to build here.'); }
  updateTools();
}

function clearPending() {
  if (app.pending < 0) return;
  app.pending = -1;
  $('act-build').hidden = true;
  if (stage) stage.board.setHover(-1, WOOD, false);
}

let lastPointer = { x: -1, y: -1, type: 'mouse' }, hoverAgain = 0;
function hoverAt(x, y) {
  lastPointer = { x, y, type: 'mouse' };
  refreshHover();
}

function refreshHover() {
  if (!stage || !app.game) return;
  if (app.pending >= 0) { stage.board.setHover(app.pending, app.game.toMove); return; }
  const canvas = $('view');
  const book = lastPointer.type === 'mouse' && lastPointer.x >= 0 && !!stage.n && stage.cellAt(lastPointer.x, lastPointer.y) < 0 && stage.keeper.onWindow(lastPointer.x, lastPointer.y);
  if (!humanCanAct() || lastPointer.type !== 'mouse' || lastPointer.x < 0) {
    if (app.cursor < 0 || document.activeElement !== canvas) stage.board.setHover(-1, WOOD, false);
    canvas.classList.toggle('can-build', book);
    return;
  }
  const cell = stage.cellAt(lastPointer.x, lastPointer.y);
  let ok = cell >= 0 && app.game.isLegal(cell);
  // the hand is on a bird, not on the cell behind it: nothing to build until one of them moves
  const bird = ok && stage.critterAt(lastPointer.x, lastPointer.y, true);
  if (bird) { ok = false; clearTimeout(hoverAgain); hoverAgain = setTimeout(refreshHover, 250); }
  stage.board.setHover(ok ? cell : -1, app.game.toMove, ok);
  canvas.classList.toggle('can-build', ok || bird || book);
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
  if (told || touring() || !app.game || app.game.moves.length !== 3) return;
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
    stage.raising.hurry();                    // a board on its way up comes down quicker for being tapped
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
    // a creature on the board, unless a move is meant: where one could be built, only a tap right on top of it
    const canBuild = cell >= 0 && humanCanAct() && app.game.isLegal(cell);
    if (!(canBuild && app.pending === cell) && stage.pokeCritter(e.clientX, e.clientY, canBuild)) { clearPending(); return; }
    if (cell < 0 && stage.poke(e.clientX, e.clientY)) { clearPending(); return; }   // the scenery answered
    if (!humanCanAct()) {
      if (cell >= 0 && canPlayOn() && app.game.cellsAt(plyShown())[cell] === EMPTY) nudge($('act-fork'));    // not while looking back: but there is a way
      else if (app.game && app.phase === 'play' && app.thinking && cell >= 0) toast(`The ${NAME[app.game.toMove]} is thinking…`, 1600);
      else if (onlineGame() && app.game && app.phase === 'play' && app.seats[app.game.toMove] === 'remote' && cell >= 0) toast(`${oppName()}'s turn.`, 1600);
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
    if (lookingOn()) return;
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
    if ($('notebook').classList.contains('leaving')) { if (app.cursor >= 0) showCursor(); return; }          // back from the notebook: they know the keys, or weren't using them
    if (app.game && app.phase === 'play' && !watching() && !lookingOn()) { showCursor(); toast('Arrow keys move, Enter builds.', 2200); }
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
    // with the moves open, the arrows walk through them
    const walk = !$('ledger').hidden && canStudy() ? { ArrowLeft: -1, ArrowRight: 1, Home: -Infinity, End: Infinity }[e.key] : 0;
    if (walk) { e.preventDefault(); showPly((app.review < 0 ? app.game.moves.length : app.review) + walk); return; }
    if (e.key === 'Escape') {
      if (!$('ledger').hidden) { toggleLedger(false); return; }
      if (app.pending >= 0) { clearPending(); return; }
      openMenu();
    } else if (touring() && !/^[-+=_0]$/.test(k)) return;                 // no tools yet
    else if (k === 'p' && canPlayOn()) openFork();
    else if (k === 'b' && app.fork) askBack();
    else if (k === 'p' && watching()) setWatchPaused(!app.watchPaused);
    else if (k === 'f' && watching()) cyclePace();
    else if (k === 'u') undo();
    else if (k === 'h') hint();
    else if (k === 'g') toggleHeat();
    else if (k === 's') { if (humanCanAct() && app.game.canSwap()) doSwap(); }
    else if (k === 'n' && puzzling() && app.phase === 'play') skipPuzzle();
    else if (k === 'm') { if (!puzzling()) toggleLedger(); }
    else if (k === 'c') toggleCoords();
    else if (k === '+' || k === '=') zoomStep(ZOOM_STEP);
    else if (k === '-' || k === '_') zoomStep(1 / ZOOM_STEP);
    else if (k === '0' && stage) stage.resetZoom();
    else if (k === '?') hung.rules.down();
    else if (k === 'n') openBook();
  });
  addEventListener('pointerdown', () => sound.unlock(), { capture: true });
}

// ---- tools -----------------------------------------------------------------------------------

function canUndo() {
  const g = app.game;
  if (!g || !g.moves.length || app.review >= 0 || app.celebrating || watching() || lookingOn() || puzzling() || touring()) return false;
  if (onlineGame()) return app.phase === 'play' && !g.over && online.phase === 'playing' && g.moves.some(m => m.player === online.seat);
  if (app.phase !== 'play' && app.phase !== 'over') return false;
  if (!vsCpu()) return true;
  return g.moves.slice(firstOwn()).some(m => app.seats[m.player] === 'human');
}
// The first move that belongs to the game being played: a try starts with moves of the real one.
const firstOwn = () => (app.fork ? app.fork.from : 0);

function undo() {
  if (!canUndo()) return;
  if (onlineGame()) { askTakeback(); return; }
  const g = app.game;
  const before = Int8Array.from(g.cells);
  const wasOver = app.phase === 'over';
  app.token++;
  brain.cancel();
  app.thinking = false;
  clearPending();
  // the coach's verdicts on moves now taken back no longer count
  if (vsCpu()) app.aided.add('undo');
  const c = app.coach;
  c.gen++; c.judging = null; c.ponder = null; c.turns = null;
  turnsButtonIdle();
  hideNote();
  setHeat(false);
  $('turns').hidden = true;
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
  dim(board);
  c.log.length = Math.min(c.log.length, g.moves.length);
  announce('Move taken back.');
  updateLight();
  updateLedger();
  save();
  nextTurn();
}

// ---- the coach -------------------------------------------------------------------------------
// With the Coach on, a second search (coach.js, in a worker of its own) studies the player's position
// while they think. The bar under the sign shows each side's chances; when a move throws the player's
// away, a note says why and offers to take it back; Spots shows where the strong moves are. Hints use
// the same search, Coach or not.

const coachOn = () => !!app.used && app.used.mode === 'cpu' && !!app.used.coach && !!humanSide();
const posOf = g => ({ n: g.n, cells: Int8Array.from(g.cells), toMove: g.toMove });
const pct = v => `${Math.round(clamp(v, 0, 1) * 100)}%`;
const SLIP = 0.1;            // a move that costs this much of the player's chance gets a note…
const SLIP_FROM = 0.12;      // …unless the game was already this far gone,
const STILL_WINNING = 0.75;  // or it still leaves them this well placed

// A study that has looked far enough for a hint: `iterations` deep, or `ms` gone and a fair look taken.
function studied(s, iterations, ms) {
  return new Promise(resolve => {
    const t0 = performance.now();
    let finished = false, off = null, timer = 0;
    const done = () => { if (finished) return; finished = true; clearInterval(timer); off && off(); resolve(s.latest); };
    const check = sum => { if (s.done || sum.iterations >= iterations || (performance.now() - t0 >= ms && sum.iterations >= 24000)) done(); };
    off = s.onProgress(check);
    if (finished) { off(); return; }
    timer = setInterval(() => s.latest && check(s.latest), 200);
    s.promise.then(done, done);
  });
}

// Forget everything the coach knew of the game: a new game, a resumed one, a different kind of game.
function resetCoach() {
  coach.cancel();
  const c = app.coach;
  c.gen++; c.ponder = null; c.judging = null; c.log = []; c.turns = null;
  turnsButtonIdle();                    // it may still have been going over the last game
  hideNote(false);
  setHeat(false);
  showOdds(false);
  setOdds(0.5, true);
}

function setOdds(wood, unsure = false) {
  const w = Math.round(clamp(wood, 0, 1) * 100);
  // nothing is certain until it is: 1% to 99% until the search sees a forced win
  const shown = unsure ? w : clamp(w, wood >= 1 ? 100 : 1, wood <= 0 ? 0 : 99);
  $('odds-fill').style.width = `${shown}%`;
  $('odds-wood').textContent = `${shown}%`;
  $('odds-stone').textContent = `${100 - shown}%`;
  $('odds').classList.toggle('unsure', unsure);
}
// The player's chance, as the side `p` it belongs to.
const setOddsFor = (p, v, unsure = false) => setOdds(p === WOOD ? v : 1 - v, unsure);

function showOdds(on) {
  const el = $('odds');
  if (el.hidden === !on) return;
  el.hidden = !on;
  $('hud').classList.toggle('coached', on);
  const you = humanSide();
  $('odds-wood').classList.toggle('you', you === WOOD);
  $('odds-stone').classList.toggle('you', you === STONE);
  measureAndLayout(true);
}

// Each turn: the bar while a coached game is on, and a study of the position whenever it's the player's.
function coachTurn() {
  const g = app.game;
  const on = coachOn() && app.phase === 'play' && !g.over;
  showOdds(on);
  if (on && app.seats[g.toMove] === 'human') ponder();
}

// The study of the position in front of the player: the bar and the hot spots follow it as it deepens.
async function ponder() {
  const g = app.game, ply = g.moves.length, gen = app.coach.gen;
  const live = () => app.game === g && g.moves.length === ply && app.coach.gen === gen && app.phase === 'play' && !g.over;
  if (app.coach.judging) { await app.coach.judging; if (!live()) return null; }
  const cur = app.coach.ponder;
  if (cur && cur.ply === ply && cur.gen === gen && cur.game === g) return cur.study;
  const pos = posOf(g), known = coach.known(pos);
  if (known && ply) setOddsFor(g.toMove, known.value);   // seen before (a take-back): the bar is right at once
  const s = coach.study(pos, 'coach');
  app.coach.ponder = { study: s, ply, gen, game: g };
  if (!ply) { setOdds(0.5, true); return s; }    // the opening: the swap rule makes it a matter of taste
  s.onProgress(sum => {
    if (!live() || !app.coach.ponder || app.coach.ponder.study !== s) return;
    if (sum.iterations >= 3000 || s.done) setOddsFor(g.toMove, sum.value, sum.iterations < 12000 && !s.done);
    if (app.coach.heat) drawHeat(sum);
  });
  return s;
}

// The player has built: how did it change their chances? Runs alongside the computer's reply.
function judgeMove(g, before, cell, ply, lastQ) {
  const gen = app.coach.gen, p = before.toMove;
  app.coach.ponder = null;
  const job = coach.judge(before, cell, posOf(g)).then(v => {
    if (app.coach.judging === job) app.coach.judging = null;
    const m = g.moves[ply];
    if (app.game !== g || app.coach.gen !== gen || !m || m.kind !== 'place' || m.cell !== cell) return;
    const e = app.coach.log[ply] = { ply, p, move: cell, before: v.before, after: v.after, best: v.best, cells: before.cells, lastQ };
    if (g.moves.length === ply + 1 && !g.over) setOddsFor(p, v.after);
    if (g.over || app.phase !== 'play' || app.review >= 0) return;
    if (e.move !== e.best && e.best >= 0 && e.before - e.after >= SLIP && e.before >= SLIP_FROM && e.after < STILL_WINNING) showNote(g, e);
    else praise(g, e, v.study);
  }, () => { if (app.coach.judging === job) app.coach.judging = null; });
  app.coach.judging = job;
}

// The coach speaks: his face beside his words, which write themselves out as he says them, and stay up for as
// long as they take to read. `mood` is one of the faces in coach-face.js.
const bubble = document.createRange().createContextualFragment('<span class="coach-face"><canvas></canvas></span><span class="bubble"></span>');
const [bubbleFace, bubbleWords] = bubble.children;
bubbleFace.ariaHidden = bubbleWords.ariaHidden = 'true';                 // read out by announce() instead, once and whole
function coachSays(text, mood = 'plain') {
  const t = $('toast');
  clearTimeout(toastTimer);
  t.classList.add('spoken', 'show');
  t.replaceChildren(bubbleFace, bubbleWords);
  const takes = tells(text, mood, bubbleWords, bubbleFace.firstChild);
  placeToast();
  const looks = 500 * bubbleWords.querySelectorAll('.key').length;        // to the board and back
  toastTimer = setTimeout(hideToast, Math.min(9000, Math.max(3600, 1800 + 55 * text.length)) + looks + takes * 0.6);
  announce(text);
}

// He says it in `words`, with his face on the canvas `face`; and by the cabin, the man himself may be out to say it.
const smallScreen = matchMedia('(max-width: 760px), (max-height: 520px)');
const faceUnit = (big = false) => () => (smallScreen.matches ? 1.7 : big ? 2.4 : 2);
function tells(text, mood, words, face, { big = false, wait, told, marks, reach } = {}) {
  if (stage) stage.speaks(mood);
  unname();
  if (!marks && stage && app.game) {                    // the cells he names light up as he says them
    marks = cellsNamed(app.game.n, text);
    const card = app.naming = words.closest('.toast, .coach-note, .result');
    reach = ({ cell, name }, el) => {
      el.classList.add('cell', 'lit', nameCell(cell, name));
      el.addEventListener('click', () => { if (app.naming === card) nameCell(cell, name); });
    };
  }
  return teller.tell({ text, mood, words, face, unit: faceUnit(big), wait, told, marks, reach });
}

// Light up a cell with its name on it, in its owner's colour: hands back which that is.
function nameCell(cell, name) {
  const board = stage.board, look = KIND[board.cells[cell]] || 'gold';
  board.nameCell(cell);
  app.plates ||= new Plates($('plates'), c => stage.cellOnScreen(c), c => neighbours(stage.board.n, c).filter(b => stage.board.cells[b]));
  app.plates.add(cell, name, look);
  return look;
}
// The coach's marks off the board, bar the cells of a note that is still to be answered.
function dim(board) {
  board.setHint(-1);
  if (app.naming !== $('coach-note')) unname();
}
function unname() {
  app.naming = null;
  if (stage && stage.board) stage.board.nameCell(null);
  if (app.plates) app.plates.clear();
}

// The move the coach would make, marked on the board, and the ladder it is about if it is one.
function pointOut(cell, run = null) {
  const beats = stage.board.setHint(cell, run);
  stage.ensureVisible(...stage.board.cellPos(cell), 70);
  if (beats.length && !reducedMotion()) sound.play('ladder', { beats });
}

// A hard move found: say so, now and then. Only when every other move was clearly worse.
function praise(g, e, study) {
  if (e.move !== e.best || e.before < 0.25 || e.before > 0.92 || g.moves.length !== e.ply + 1) return;
  const floor = Math.max(300, 0.01 * (study.visits || 0));
  let alt = 0;
  for (const m of study.moves) if (m.move !== e.move && m.n >= floor) alt = Math.max(alt, m.w);
  if (e.before - alt < 0.15) return;
  const why = explain(e.cells, g.n, e.p, e.move);
  if (why.kind === 'none') return;
  coachSays(fill(SAY.praise, { here: cellName(g.n, e.move), why: why.text }, e.ply >> 1), 'glad');
}

// Tips explain the shapes behind a note, the first two times each comes up.
const TIPS_KEY = 'farbank-tips';
function tipFor(name) {
  if (!name || !TIPS[name]) return '';
  let seen = {};
  try { seen = JSON.parse(localStorage.getItem(TIPS_KEY) || '{}') || {}; } catch { seen = {}; }
  if ((seen[name] || 0) >= 2) return '';
  seen[name] = (seen[name] || 0) + 1;
  try { localStorage.setItem(TIPS_KEY, JSON.stringify(seen)); } catch { /* fine */ }
  return TIPS[name];
}

// What a slip missed, in words: the common mistake it was (if it was one) and the better move.
function slipWords(n, e) {
  const why = explain(e.cells, n, e.p, e.best);
  const slip = critique(e.cells, n, e.p, e.move, e.best, e.lastQ);
  const say = text => (e.p === humanSide() ? text : aboutThem(text, e.p));
  if (slip && slip.kind === 'cut' && slip.cell === e.best) return { text: say(slip.text), why, slip, tip: slip.tip };
  const text = `${slip ? slip.text + ' ' : ''}${fill(SAY.better, { here: cellName(n, e.best), why: why.text })}`;
  return { text: say(text), why, slip, tip: (slip && slip.tip) || why.tip };
}

function showNote(g, e) {
  const words = slipWords(g.n, e);
  app.coach.note = e;
  const badly = e.before - e.after >= 0.3;
  $('cn-title').textContent = fill(badly ? SAY.slippedBadly : SAY.slipped, { here: cellName(g.n, e.move) });
  $('cn-odds').textContent = `${pct(e.before)} → ${pct(e.after)}`;
  const tip = tipFor(words.tip);
  $('cn-tip').textContent = tip;
  $('cn-tip').hidden = !tip;
  hideToast();
  $('coach-note').hidden = false;
  $('coach-note').classList.add('telling');            // the lesson under it comes once he has said the rest
  $('hud').classList.add('noting');
  sound.play('hint');
  tells(words.text, badly ? 'wince' : 'oops', $('cn-text'), $('cn-face'), { wait: 380, told: () => $('coach-note').classList.remove('telling') });
  announce([$('cn-title').textContent + '.', words.text, tip].join(' ').trim());
  measureAndLayout(true);
}

function hideNote(layout = true) {
  app.coach.note = null;
  if ($('coach-note').hidden) return;
  teller.hush($('coach-note'));
  if (app.naming === $('coach-note')) unname();
  $('coach-note').hidden = true;
  $('hud').classList.remove('noting');
  if (layout) measureAndLayout(true);
}

// Take the slip back: to try again, or to see the better move marked.
function noteBack(show) {
  const e = app.coach.note, g = app.game;
  hideNote();
  if (!e || !canUndo()) return;
  undo();
  if (app.game !== g || g.moves.length !== e.ply) return;
  if (show && g.cells[e.best] === EMPTY) {
    const why = explain(e.cells, g.n, e.p, e.best);
    pointOut(e.best, why.run);
    coachSays(fill(SAY.takenBack, { here: cellName(g.n, e.best), why: why.text }));
  } else toast('Taken back. Find a better build.', 2600);
}

// Hot spots: the moves the coach likes, glowing warmer the more it likes them. For the position in front
// of the player only; they go out when the player builds.
function setHeat(on) {
  app.coach.heat = on;
  $('act-heat').setAttribute('aria-pressed', String(on));
  $('act-heat').classList.toggle('primary', on);
  if (!on && stage) stage.board.setHeat(null);
}

async function toggleHeat() {
  if (app.coach.heat) { setHeat(false); sound.play('click'); return; }
  if (!coachOn() || !humanCanAct() || !app.game.moves.length) return;
  setHeat(true);
  sound.play('hint');
  const s = await ponder();
  if (s && s.latest && app.coach.heat) drawHeat(s.latest);
  if (!s || !app.coach.heat) return;
  const g = app.game, ply = g.moves.length;
  const sum = await studied(s, 12000, 1500);
  if (!app.coach.heat || app.game !== g || g.moves.length !== ply || !sum) return;
  const names = sum.moves.slice(0, 3).map(m => cellName(g.n, m.move));
  if (names.length) announce(`Strong spots: ${names.join(', ')}.`);
}

// Brightness blends how much attention the search gave a move with how well it scored: the search
// pours nearly all its attention into its favourite, so attention alone would light one column. Moves
// that score well below the favourite stay dark, and at most eight light up.
function drawHeat(sum) {
  if (!stage || sum.iterations < 6000 || !sum.moves.length) return;
  const lead = sum.moves[0], top = lead.n, floor = Math.max(40, 0.0005 * (sum.visits || sum.iterations));
  const spots = [];
  for (const m of sum.moves) {
    const gap = lead.w - m.w;
    if (m !== lead && (m.n < floor || gap > 0.15)) continue;
    const t = m === lead ? 1 : 0.5 * Math.sqrt(m.n / top) + 0.5 * (1 - Math.max(0, gap) / 0.15) ** 2;
    if (t >= 0.12) spots.push({ cell: m.move, t: Math.min(t, 0.92) });
  }
  spots.sort((a, b) => b.t - a.t);
  if (spots.length) spots[0].t = 1;
  stage.board.setHeat(spots.slice(0, 8));
}

async function hint() {
  if (puzzling()) { puzzleHint(); return; }
  if (!humanCanAct() || app.hinting || onlineGame()) return;
  const g = app.game, ply = g.moves.length, p = g.toMove;
  const live = () => app.game === g && g.moves.length === ply && app.phase === 'play';
  if (vsCpu() && !app.aided.has('hint')) { app.aided.add('hint'); save(); }   // kept across a reload
  app.hinting = true;
  updateTools();
  setSign('Looking for a good spot…', KIND[p], { swing: false });
  try {
    // the opening and the swap belong to the computer player's own judgement, which knows the swap rule
    if (!ply || g.canSwap()) {
      const res = await brain.think({ n: g.n, cells: g.cells, toMove: p, level: TOP, swapAllowed: g.canSwap(), swapRule: g.swapRule });
      if (!live()) return;
      if (res.move === 'swap') {
        const btn = $('act-swap');
        btn.classList.remove('pulse'); void btn.offsetWidth; btn.classList.add('pulse');
        coachSays(fill(SAY.hintSwap, {}), 'nod');
      } else if (Number.isInteger(res.move) && res.move >= 0) {
        stage.board.setHint(res.move);
        coachSays(fill(!g.swapRule ? SAY.hintOpening : ply ? SAY.hintLeave : SAY.hintOpeningSwap, { here: cellName(g.n, res.move) }));
      }
      sound.play('hint');
      return;
    }
    const s = coachOn() ? await ponder() : coach.study(posOf(g), 'coach');
    if (!s || !live()) return;
    const sum = await studied(s, 100000, 2600);
    if (!coachOn()) coach.stop(s);
    if (!live()) return;
    if (!sum || sum.best < 0) throw new Error('no move');
    const why = explain(g.cells, g.n, p, sum.best);
    pointOut(sum.best, why.run);
    coachSays(fill(SAY.hint, { here: cellName(g.n, sum.best), why: why.text }));
    sound.play('hint');
  } catch (err) {
    if (!(err && err.cancelled)) toast('No hint this time.');
  } finally {
    app.hinting = false;
    if (app.game === g && app.phase === 'play') turnSign();
    updateTools();
  }
}

// ---- where it turned: the biggest swings in a finished game -------------------------------------

// Whose swings to look for: the player's own against the computer, and in any other game both sides'.
const TWO_SIDED = ['local', 'online', 'watch', 'record', 'spectate'];
const bothTurn = () => !!app.used && TWO_SIDED.includes(app.used.mode);
const turnsSides = () => (vsCpu() ? [humanSide()] : bothTurn() && app.game && app.game.n <= 13 ? [WOOD, STONE] : []);

// Their moves the coach can judge: every build, bar an opening made under the swap rule.
function judgedPlies(g, sides) {
  const out = [];
  for (let k = firstOwn(); k < g.moves.length; k++) {
    const m = g.moves[k];
    if (sides.includes(m.player) && m.kind === 'place' && !(k === 0 && g.swapRule)) out.push(k);
  }
  return out;
}

function turnsButtonIdle() { const b = $('res-turns'); b.disabled = false; b.textContent = 'Where it turned'; }

// Fill in what the coach didn't see during play, then show the three biggest swings on the result card.
async function whereItTurned() {
  const g = app.game;
  if (!g || !g.over || app.coach.turns) return;
  const gen = app.coach.gen;
  const plies = judgedPlies(g, turnsSides());
  const missing = plies.filter(k => !app.coach.log[k]);
  const btn = $('res-turns');
  if (missing.length) {
    btn.disabled = true;
    app.coach.turns = 'working';
    // the chance of the side to move before each move it lacks, and after it (the reply's position). A
    // finished crossing is certain; after a last move that ended nothing, the board still has to be read
    const end = g.moves.length, won = g.reason === 'connect';
    const need = new Set();
    for (const k of missing) { need.add(k); if (k + 1 < end || !won) need.add(k + 1); }
    const order = [...need].sort((a, b) => a - b);
    const posAt = k => ({ n: g.n, cells: g.cellsAt(k), toMove: k < end ? g.moves[k].player : other(g.moves[end - 1].player) });
    const values = new Map();
    let res;
    try {
      res = await coach.goOver(order.map(posAt), (i, r) => {
        values.set(order[i], r);
        if (app.game !== g || app.coach.gen !== gen) return;        // undone, or a new game, while he was at it
        btn.textContent = `Going over it… ${Math.round(((i + 1) / order.length) * 100)}%`;
      }, () => app.game !== g || app.coach.gen !== gen);
    } catch { res = null; }
    if (app.game !== g || app.coach.gen !== gen) return;
    if (!res) { app.coach.turns = null; turnsButtonIdle(); toast('Couldn\'t go over the game this time.'); return; }
    for (const k of missing) {
      const r0 = values.get(k), r1 = values.get(k + 1), m = g.moves[k], p = m.player;
      if (!r0) continue;
      const after = k + 1 >= end && won ? 1 : r1 ? 1 - r1.value : r0.value;
      app.coach.log[k] = { ply: k, p, move: m.cell, before: r0.value, after, best: r0.best, cells: g.cellsAt(k), lastQ: k > 0 && g.moves[k - 1].kind === 'place' ? g.moves[k - 1].cell : -1 };
    }
  }
  app.coach.turns = plies.map(k => app.coach.log[k]).filter(Boolean);
  btn.hidden = true; turnsButtonIdle();
  renderTurns(true);
}

// `fresh` when they have just been found, to bring them into view.
function renderTurns(fresh = false) {
  const g = app.game, list = app.coach.turns;
  if (!g || !Array.isArray(list)) { $('turns').hidden = true; return; }
  const swings = list.filter(e => e.best >= 0 && e.best !== e.move && e.before - e.after >= 0.08)
    .sort((a, b) => (b.before - b.after) - (a.before - a.after)).slice(0, 3).sort((a, b) => a.ply - b.ply);
  const both = bothTurn(), you = humanSide(), won = g.winner === you, lost = !!app.fork && list.length && list[0].before < 0.2;      // a try can start in deep water
  const none = won && !both ? 'No big swings: every move held up. Well played!'
    : lost ? 'No slips from you: it was nearly lost when you took over.'
      : `No single big slip: ${won ? 'you' : both ? `the ${NAME[g.winner]}` : 'the computer'} pulled ahead a little at a time.`;
  $('turns-note').textContent = swings.length ? 'Tap one to see it' : '';
  paintArt($('turns-face'), faceArt(swings.length ? 'plain' : won ? 'glad' : 'nod'), faceUnit()());
  const html = !swings.length ? `<li class="tn-empty">${none}</li>`
    : swings.map(e => {
      const words = slipWords(g.n, e), who = both ? `${mark(KIND[e.p])}<span class="sr-only">${NAME[e.p]}, </span>` : '';
      return `<li><button type="button" class="${both ? KIND[e.p] : ''}" data-turn="${e.ply}"><span class="tn-move">${who}Move ${e.ply + 1} · ${esc(cellName(g.n, e.move))}</span>` +
        `<span class="tn-why">${esc(words.text)}</span><span class="tn-odds">${pct(e.before)} → ${pct(e.after)}</span></button></li>`;
    }).join('');
  // an online game's card is brought up to date with every word from the other player: leave a list that is
  // already right alone, under a finger or not
  const ul = $('turns-list');
  if (ul.said !== html) { ul.said = html; ul.innerHTML = html; }
  $('turns').hidden = false;
  if (!fresh) return;
  measureAndLayout(true);
  $('turns').scrollIntoView({ block: 'nearest' });       // the card itself scrolls on a short screen
}

// Step back to the position before a swing, with the better move marked.
function showTurn(ply) {
  const g = app.game, e = app.coach.log[ply];
  if (!g || !e || !canStudy()) return;
  if ($('ledger').hidden) toggleLedger(true);
  showPly(ply);
  const { text, why, slip } = slipWords(g.n, e);
  pointOut(e.best, why.run || (slip && slip.run));
  for (const c of [e.move, e.best]) nameCell(c, cellName(g.n, c));
  setSign(`Move ${ply + 1}: ${cellName(g.n, e.best)} was better than ${cellName(g.n, e.move)}`, KIND[e.p], { swing: false });
  announce(`Move ${ply + 1}. ${text}`);
}

function askResign() {
  const g = app.game;
  if (!g || app.phase !== 'play' || app.celebrating) return;
  const net = onlineGame();
  const loser = vsCpu() || net ? humanSide() : g.toMove;
  if (!loser) return;
  const winner = other(loser);
  ask({ title: 'Resign?', text: net ? `${oppName()} will be declared the winner.` : vsCpu() ? `The ${NAME[winner]} will be declared the winner.` : `The ${NAME[loser]} resigns, and the ${NAME[winner]} wins.`, ok: 'Resign' }, () => {
    if (app.game !== g || app.phase !== 'play') return;
    app.token++; brain.cancel(); app.thinking = false;
    if (net) online.resign();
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
  $('act-heat').hidden = !coachOn() || watching();
  $('act-heat').disabled = !(human && g.moves.length) && !app.coach.heat;
  $('act-resign').disabled = !play || app.celebrating || watching() || lookingOn() || (vsCpu() || onlineGame() ? !humanSide() : false) || (onlineGame() && online.phase !== 'playing');
  $('act-moves').disabled = !g;
  $('act-build').hidden = app.pending < 0;
  $('act-moves').hidden = puzzling();
  $('act-skip').hidden = !puzzling();
  $('act-skip').disabled = !play;
  // two computers: Pause and Pace stand in for the player's own tools
  const watch = watching() || lookingOn();
  for (const id of ['act-swap', 'act-undo', 'act-hint', 'act-resign']) $(id).hidden = watch || puzzling();
  // a finished game being looked back over: playing on from here takes the place of the tools for playing it
  const back = lookingBack();
  $('act-fork').hidden = !back;
  $('act-fork').disabled = !canPlayOn();
  $('act-back').hidden = !app.fork;
  if (back) for (const id of ['act-swap', 'act-heat', 'act-resign']) $(id).hidden = true;
  if (app.fork) { $('act-resign').hidden = true; if (g && g.moves.length > 1) $('act-swap').hidden = true; }     // a try is simply left
  $('act-pause').hidden = $('act-speed').hidden = !watching() || back;
  // online: no hints, Undo asks the other player, and a game they walked away from can be claimed
  const net = onlineGame();
  $('act-hint').hidden = watch || net || back;
  const undoBtn = $('act-undo'), asking = net && online.asking;
  undoBtn.querySelector('span').textContent = asking ? 'Asking' : 'Undo';
  undoBtn.title = net ? (asking ? 'Stop asking to take back' : 'Ask to take back your move (U)') : 'Take back (U)';
  undoBtn.classList.toggle('primary', asking);
  undoBtn.setAttribute('aria-pressed', String(asking));
  if (asking) undoBtn.disabled = false;
  $('act-claim').hidden = !canClaim();
  $('act-pause').disabled = !play || app.celebrating;
  updateWatchTools();
  for (const b of document.querySelectorAll('[data-rec]')) b.hidden = !canKeep();
  if (touring()) for (const id of ['act-swap', 'act-undo', 'act-hint', 'act-resign', 'act-moves']) $(id).disabled = false;     // on show, as they look in a game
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
const canStudy = () => !!app.game && ((app.phase === 'over' && !app.celebrating) || (app.phase === 'play' && ((watching() && app.watchPaused) || spectating())));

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
  click('act-heat', () => toggleHeat());
  click('act-skip', () => { sound.play('click'); skipPuzzle(); });
  click('pz-next', () => { sound.play('click'); newPuzzle(app.used.n, app.used.grade); });
  click('pz-again', () => { sound.play('click'); newPuzzle(app.used.n, app.used.grade, app.puzzle.q); });
  click('pz-harder', () => { sound.play('click'); const grade = app.used.grade + 1; app.setup = { ...app.setup, grade }; newPuzzle(app.used.n, grade); });
  click('cn-again', () => { sound.play('click'); noteBack(false); });
  click('cn-show', () => { sound.play('click'); noteBack(true); });
  click('cn-keep', () => { sound.play('click'); hideNote(); });
  click('res-turns', () => { sound.play('click'); whereItTurned(); });
  $('turns-list').addEventListener('click', e => {
    const b = e.target.closest('button[data-turn]');
    if (b) { sound.play('click'); showTurn(Number(b.dataset.turn)); }
  });
  click('act-build', () => { if (app.pending >= 0) { const c = app.pending; app.pending = -1; $('act-build').hidden = true; playMove(c); } });
  click('act-resign', () => askResign());
  click('act-claim', () => askClaim());
  click('res-leave', () => { sound.play('click'); leaveOnline(false); online.unwatch(); hideResult(); openMenu(); });
  click('wait-cancel', () => { sound.play('click'); if (online.outstanding) { postcard.host.withdraw(); return; } leaveOnline(false); hideWait(); app.used = null; openMenu(); });
  click('wait-card', () => { sound.play('click'); postcard.send(); });
  click('wait-menu', () => { sound.play('click'); openMenu(); });
  click('act-pause', () => setWatchPaused(!app.watchPaused));
  click('act-speed', () => cyclePace());
  click('act-moves', () => toggleLedger());
  click('act-coords', () => toggleCoords());
  click('ledger-close', () => toggleLedger(false));
  click('act-fork', () => openFork());
  click('act-back', () => askBack());
  click('res-back', () => { sound.play('click'); goBack(); });
  click('res-again', () => { sound.play('click'); if (onlineGame()) askRematch(); else if (app.fork) tryAgain(); else if (lookingOn()) openMenu(); else newGame(app.used || app.setup); });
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

// ---- online ----------------------------------------------------------------------------------
// The match itself lives in online.js; here it meets the board, the HUD and the player.

const CLAIM_AFTER = 60000;    // ms the other player must be gone before their game can be claimed

// Leave the online match, resigning a game still being played. The other player sees this page's
// match vanish.
function leaveOnline(resign) {
  if (online.outstanding) hideWait();              // an invitation stands, whatever else is played meanwhile
  if (!online.m || online.outstanding) return;
  const g = app.game;
  if (resign && onlineGame() && g && app.phase === 'play' && !g.over && online.phase === 'playing') online.resign();
  online.leave();
  closeNetAsk();
  hideWait();
}

// There is one online match at a time, and an invitation still out counts as one.
function onlyMatch(go) {
  if (!online.outstanding) { go(); return; }
  ask({ title: 'Withdraw your invitation?', text: 'You can only have one online game at a time. The link you sent will stop working.', ok: 'Withdraw', no: 'Keep it' }, () => { withdraw(); go(); });
}
function withdraw() {
  if (online.outstanding) online.leave();
  if (onlineGame() && !app.game) app.used = null;
  hideWait();
}

function hostOnline(setup) {
  online.host({ n: setup.n, swap: setup.swap, clock: setup.clock, side: setup.side });
  announce('Your game is open. Waiting for an opponent.');
  return showWaiting();
}

// ---- playing a friend ----
// An invitation goes out as a link (invite.js), on a postcard (postcard.js). It stands until it is taken up or
// withdrawn, so its sender can play something else meanwhile. A friend who comes then is announced, and waits.

const postcard = new Postcard({
  online, mark, icon,
  click: () => sound.play('click'),
  lands: () => sound.play('card'),
  home: homePage,
  canShare: () => !!navigator.share && !framed() && matchMedia('(pointer: coarse)').matches,
  share: async (url, text) => { sound.play('click'); try { await navigator.share({ title: 'FarBank', text, url }); } catch { /* thought better of it */ } },
  copy: url => { sound.play('click'); return copyText(url); },
  rules: () => { sound.play('click'); hung.rules.down(); },
  withdraw: () => ask({ title: 'Withdraw your invitation?', text: 'The link you sent will stop working.', ok: 'Withdraw', no: 'Keep it' }, () => {
    if (!online.outstanding) return;               // they came while you were wondering
    withdraw();
    postcard.close();
    if (nothingUp()) openMenu(); else renderLobby();
  }),
  sit: inv => leaveFirst(() => {
    const go = () => { leaveOnline(true); closeMenu(); app.net.inv = inv; online.accept(inv); if (online.m) showWaiting(); };
    if (!online.outstanding) go();
    else ask({ title: 'Withdraw your own invitation?', text: 'You can only have one online game at a time. The link you sent will stop working.', ok: 'Withdraw', no: 'Keep it' }, () => { withdraw(); go(); }, () => { postcard.bring(inv); postcard.answer(); });
  }),
  watch: table => leaveFirst(() => { leaveOnline(true); closeMenu(); watchTable(table); }),
  back: rec => { if (rec) returnTo(rec); else if (nothingUp()) openMenu(); },
  resume: rec => { postcard.close(); returnTo(rec); },
  // the link has done its work: a reload is for coming back to the game
  answered: () => { if (location.hash.startsWith('#join=')) try { history.replaceState(null, '', location.pathname + location.search); } catch { /* a sandboxed page: leave it */ } },
  put: () => { if (nothingUp()) openMenu(); },
});
// Is there nothing on the screen but the gorge?
const nothingUp = () => !$('menu').open && app.phase === 'idle' && !onlineGame();
function returnTo(rec) {
  leaveFirst(() => { leaveOnline(true); closeMenu(); if (online.adopt(rec)) resumeOnline(); else openMenu(); });
}

function inviteFriend() {
  sound.unlock(); sound.play('click');
  if (online.caller) { goToFriend(); return; }
  if (online.outstanding) { postcard.send(); return; }
  if (!online.usable) return;
  leaveFirst(() => {
    app.setup = readSetupForm();
    leaveOnline(true);
    closeMenu();
    online.invite(app.setup);
    showWaiting();
    postcard.send();
  });
}

// Is this player somewhere else than at the board they invited a friend to?
online.busy = () => document.hidden || !onlineGame() || !!app.game;
const friendsName = () => (online.caller && online.nameOf(online.caller.by)) || 'Your friend';
let callAgain = 0;
function callerCame() {
  flagTitle(`${friendsName()} is here`);
  sound.play('caller');
  announce(`${friendsName()} is here to play.`);
  renderLobby();
  askCaller();
}
function callerGone() {
  document.title = 'FarBank';
  clearTimeout(callAgain);
  renderLobby();
  if (app.net.calling) { app.net.calling = false; $('confirm').close(); }
}
function askCaller() {
  clearTimeout(callAgain);
  if (!online.caller || document.hidden || !online.busy()) return;       // a page out of sight is told when it is seen again
  if ($('confirm').open || app.starting || app.celebrating) { callAgain = setTimeout(askCaller, 900); return; }
  app.net.calling = true;
  ask({ title: `${friendsName()} is here`, text: `They've come for the game you invited them to.${myGame() ? ' Your game here will keep.' : ''}`, ok: 'Sit down', no: 'In a moment', danger: false }, () => {
    app.net.calling = false;
    goToFriend();
  }, () => {
    if (!app.net.calling) return;
    app.net.calling = false;
    toast('They\'ll wait. Go to them from Online in the menu.', 3400);
    callAgain = setTimeout(askCaller, 120000);
  });
}
function goToFriend() {
  if (!online.outstanding) return;
  tour.leave('nowhere');
  for (const d of document.querySelectorAll('dialog[open]')) if (d !== $('menu')) d.close();
  closeMenu();
  showWaiting();
  online.evaluate();
}

// Something to see here, on the browser's tab, while another one is in front.
function flagTitle(text) { if (document.hidden) document.title = `${text} · FarBank`; }

// Something told once, the first time it comes up on this device.
function onceTold(what) {
  const key = `farbank.told.${what}`;
  try { if (localStorage.getItem(key)) return true; localStorage.setItem(key, '1'); } catch { /* private mode: told again */ }
  return false;
}

// Hello across the gorge: a tap on your own portrait, and the other player sees it wave.
function waveBack(p) {
  const now = Date.now();
  if (!onlineGame() || !app.game || app.seats[p] !== 'human' || now - (app.net.waved || 0) < 2400 || !online.wave()) return false;
  app.net.waved = now;
  onceTold('waved');
  waves(p);
  return true;
}
function waves(p) {
  faceIt(p, 'wave');
  sound.play('wave', { wood: p === WOOD });
  const frame = $('card-' + p).querySelector('.portrait-frame');
  frame.classList.remove('waves'); void frame.offsetWidth; frame.classList.add('waves');
  announce(app.seats[p] === 'human' ? 'You wave.' : `${onlineGame() ? oppName() : sideName(p)} waves.`);
  if (app.hellos?.g !== app.game) app.hellos = { g: app.game };
  app.hellos[p] = true;
  if (app.hellos[WOOD] && app.hellos[STONE] && onlineGame() && !lookingOn()) stage.moment('two');       // hello, and hello back
}

// Hosting or joining: the board for the match's size, empty, with a card saying what we wait for.
async function showWaiting() {
  const s = online.settings;
  if (!s) return;
  const mine = myGame() || app.saved;
  app.token++; app.startTok++; app.starting = false;
  online.unwatch();
  brain.cancel();
  if (app.cancelCelebration) app.cancelCelebration();
  app.thinking = false; app.hinting = false; app.celebrating = false; app.skipCelebration = null;
  app.watchPaused = false;
  clearPending();
  exitReview(false);
  hideResult();
  if (!$('ledger').hidden) toggleLedger(false);
  dropPuzzle();
  const seat = online.seat;
  app.seats = { [seat]: 'human', [other(seat)]: 'remote' };
  app.used = { ...DEFAULT_SETUP, mode: 'online', n: s.n, swap: s.swap, clock: s.clock, side: KIND[seat], human: seat };
  app.saved = mine;
  app.game = null;
  app.phase = 'idle';
  app.clock = null;
  renderClocks(true);
  stage.resetZoom();
  showHud(); hudBack();
  updateWait();
  updateCards(); updateTools(); updateLedger();
  await putUpBoard(s.n);
  if (!onlineGame() || online.phase === 'playing' || !online.m || app.game) return;   // they joined while the board was built
  const board = stage.board;
  board.clearVictory();
  board.sync(new Int8Array(s.n * s.n));
  board.setLastMove(-1); dim(board);
  stage.cast.wood.goHome(); stage.cast.stone.goHome();
  updateLight();
  updateWait();
}

function updateWait() {
  const ph = online.phase, show = onlineGame() && !app.game && ['waiting', 'joining', 'calling'].includes(ph);
  const was = !$('wait').hidden;
  $('wait').hidden = !show;
  $('hud').classList.toggle('waiting', show);
  if (show) {
    const s = online.settings, seat = online.seat;
    sits('wait-portrait', KIND[seat], 'menu');
    const rules = `${s.n}×${s.n}${s.clock ? `, ${s.clock} minutes each` : ''}${s.swap ? ', swap rule on' : ''}`, own = online.outstanding;
    $('wait-card').hidden = $('wait-menu').hidden = !own;
    $('wait-cancel').textContent = own ? 'Withdraw' : online.invited ? 'Leave' : 'Cancel';
    if (own) {
      $('wait-title').textContent = 'Waiting for your friend';
      $('wait-sub').textContent = `You play the ${NAME[seat]} on ${rules}. They can sit down whenever they like. Play something else meanwhile, or close FarBank and come back.`;
    } else if (online.invited) {
      const { host, lots } = online.local, name = online.oppName;
      $('wait-title').textContent = `Waiting for ${name || 'your friend'}`;
      $('wait-sub').textContent = `${lots ? 'You draw for sides' : `You play the ${NAME[seat]}`} on ${rules}. ${online.hostBusy ? `${host || 'Your friend'} knows you're here.` : 'It begins as soon as they\'re back. Keep FarBank open.'}`;
    } else if (ph === 'waiting') {
      $('wait-title').textContent = 'Waiting for an opponent';
      $('wait-sub').textContent = `Game ${online.m.c}: you play the ${NAME[seat]} on ${rules}. Anyone who opens FarBank sees your game under Online.${online.canInvite ? '' : ' To invite someone new, share this page with them.'}`;
    } else {
      $('wait-title').textContent = 'Joining…';
      $('wait-sub').textContent = `You play the ${NAME[seat]} on ${rules}.`;
    }
  }
  if (show) measureAndLayout(show === was);   // its height can change with its text
  else if (was) measureAndLayout(true);
}

function hideWait() {
  if ($('wait').hidden && !$('hud').classList.contains('waiting')) return;
  $('wait').hidden = true;
  $('hud').classList.remove('waiting');
  measureAndLayout(true);
}

// The match's current game on the board: when the other player joins, when a rematch starts, and when
// the page comes back after a reload.
function startOnline(resumed = false) {
  const s = online.settings, game = online.game;
  if (!s || !game) return;
  hideWait();
  closeNetAsk();
  postcard.close();
  app.net.oppLeft = false;
  app.net.awaySince = online.away ? Date.now() : 0;
  const plies = game.moves.length, tm = online.m.tm;
  let clock = null;
  if (s.clock > 0) {
    clock = { [WOOD]: s.clock * 60000, [STONE]: s.clock * 60000 };
    if (tm && tm[2] === plies) { clock[WOOD] = tm[0]; clock[STONE] = tm[1]; }
  }
  if (!resumed) closeMenu();
  return newGame({ ...DEFAULT_SETUP, mode: 'online', n: s.n, swap: s.swap, clock: s.clock, side: KIND[online.seat] }, { game, clock, resumed });
}

function resumeOnline() {
  const ph = online.phase;
  if (ph === 'waiting' || ph === 'joining' || ph === 'calling') return showWaiting();
  if (ph === 'playing') return startOnline(true);
}

// Bring the board in line with the match as the online copy has it: the other player's new moves are
// played out one by one; anything else (a takeback) is set straight at once.
function syncFromOnline() {
  if (!onlineGame() || app.starting || online.phase !== 'playing') return;
  const g = app.game, truth = online.game;
  if (!g || !truth || truth.n !== g.n || g.over) return;
  const mine = encodeMoves(g.moves), theirs = encodeMoves(truth.moves);
  if (mine === theirs) return;
  if (theirs.startsWith(mine)) {
    for (const t of truth.moves.slice(g.moves.length)) {
      if (app.game !== g || g.over) break;
      if (t.kind === 'swap') { if (!g.canSwap()) break; doSwap(); }
      else if (!playMove(t.cell)) break;
    }
    if (app.game === g && encodeMoves(g.moves) === theirs) return;
  }
  replaceGame(truth);
}

// Put a different position on the board (a takeback the other player allowed, or our copy corrected).
function replaceGame(truth) {
  const g = app.game, board = stage.board;
  if (!g) return;
  const before = Int8Array.from(g.cells);
  app.token++;
  clearPending();
  app.game = truth;
  for (let i = 0; i < truth.size; i++) {
    if (before[i] === truth.cells[i]) continue;
    if (before[i] !== EMPTY) board.remove(i, { fast: true });
    if (truth.cells[i] !== EMPTY) board.place(i, truth.cells[i], { fast: true });
  }
  board.setLastMove(truth.lastCell);
  dim(board);
  updateLight();
  updateLedger();
  if (truth.over) { app.phase = 'over'; updateCards(); updateTools(); endGame(); } else nextTurn();
}

// The other player's clock as they last reported it (theirs to keep; ours is ours).
function takeClock(tm) {
  const c = app.clock, g = app.game;
  if (!c || !tm || !g || app.phase !== 'play' || tm[2] !== g.moves.length) return;
  const p = online.oppSeat;
  c[p] = p === WOOD ? tm[0] : tm[1];
  renderClocks(true);
}

// Online clocks run on the wall clock (a hidden tab still spends its own time), never pause for a
// dialog, and stand still while either player is away. Each side calls its own time; if the other
// side's runs out and nothing comes for a few seconds more, this side calls it.
function tickNetClock() {
  const c = app.clock, g = app.game, now = Date.now();
  const dt = Math.max(0, now - (app.net.clockAt || now));
  app.net.clockAt = now;
  if (!c || !g || app.phase !== 'play' || g.over || app.starting || app.celebrating || !online.live) return;
  const p = g.toMove, mine = app.seats[p] === 'human';
  c[p] -= mine ? dt : Math.min(dt, 1000);
  if (c[p] <= (mine ? 0 : -3000)) {
    c[p] = 0;
    online.flag(p);
    timeUp(p);
    return;
  }
  if (mine && now - app.net.clockSaved > 5000) { app.net.clockSaved = now; online.clocks(c, g.moves.length); }
  if (mine) warnClock(p);
  renderClocks();
}

function timeUp(p) {
  const g = app.game;
  renderClocks(true);
  if (!g || g.over || app.phase !== 'play') return;
  clockOut(p);
  app.token++;
  g.timeout(p);
  app.phase = 'over';
  endGame();
}

// A game ended by a resignation, a player leaving, or a claim.
function finishOnline(loser, reason) {
  const g = app.game;
  if (!onlineGame() || !g || g.over || app.phase !== 'play') return false;
  app.token++;
  clearPending();
  closeNetAsk();
  g.resign(loser);
  if (reason === 'left') g.reason = 'left';
  app.phase = 'over';
  endGame();
  return true;
}

function askTakeback() {
  if (online.asking) {
    online.cancelTakeback();
    toast('You stopped asking.', 1600);
  } else {
    if (!online.askTakeback()) return;
    clearPending();
    toast(`Asked ${oppName()} to take back your last move.`, 2600);
  }
  turnSign(); updateTools();
}

// The other player asks to take back their move: allow or decline, in a dialog that closes by itself
// if the request goes away first.
function onTakebackRequest() {
  const g = app.game, rq = online.request;
  if (!onlineGame() || !g || app.phase !== 'play' || g.over || !rq) return;
  if ($('confirm').open) { setTimeout(onTakebackRequest, 800); return; }
  const key = rq.join();
  app.net.asked = key;
  const last = g.moves[g.moves.length - 1];
  const answer = yes => {
    if (app.net.asked !== key) return;
    app.net.asked = null;
    const now = online.request;
    if (!now || now.join() !== key || app.game !== g) return;
    online.answerTakeback(yes);
    if (yes) { syncFromOnline(); toast('Move taken back.', 2000); }
  };
  sound.play('turn');
  ask({ title: 'Take back?', text: `${oppName()} asks to take back their last move${last && last.player === online.seat ? ' (and your reply with it)' : ''}.`, ok: 'Allow', no: 'Decline', danger: false }, () => answer(true), () => answer(false));
}

function closeNetAsk() {
  if (!app.net.asked) return;
  app.net.asked = null;
  if ($('confirm').open) $('confirm').close();
}

function canClaim() {
  const g = app.game;
  return onlineGame() && !!g && app.phase === 'play' && !g.over && online.phase === 'playing' && online.away && online.connected &&
    app.net.awaySince > 0 && Date.now() - app.net.awaySince >= CLAIM_AFTER;
}

function askClaim() {
  if (!canClaim()) return;
  const g = app.game;
  ask({ title: 'Claim the win?', text: `${oppName()} has been away for over a minute. Claiming ends the game now, and you win.`, ok: 'Claim the win', no: 'Keep waiting', danger: false }, () => {
    if (!canClaim() || app.game !== g) return;
    online.claim();
    finishOnline(online.oppSeat, 'left');
  });
}

function askRematch() {
  if (!onlineGame() || online.phase !== 'playing' || !app.game || !app.game.over || online.wantsRematch) return;
  online.rematch();          // starts the next game at once if they asked first
  if (online.wantsRematch) toast(`Asked ${oppName()} for a rematch.`, 2400);
  updateRematch();
}

function updateRematch() {
  if (!onlineGame()) return;
  const b = $('res-again');
  if (online.wantsRematch) { b.textContent = `Waiting for ${oppName()}…`; b.disabled = true; }
  else if (online.oppWantsRematch) { b.textContent = 'Accept rematch'; b.disabled = false; }
  else { b.textContent = 'Rematch'; b.disabled = app.net.oppLeft; }
}

// Once a frame in an online game: offer the claim when the other player has been gone long enough.
function netFrame() {
  const can = canClaim();
  if (can === $('act-claim').hidden) {
    updateTools();
    if (can && !app.net.claimTold) { app.net.claimTold = true; toast(`${oppName()} has been away for a minute. You can claim the win, or keep waiting.`, 5000); }
  }
}

// What the online match tells the page.
function onNet(type, d) {
  const inGame = onlineGame() && !!app.game;
  switch (type) {
    case 'status':
    case 'lobby':
    case 'names':
      renderLobby();
      if (nameCard.open) nameCard.lay();
      if (postcard.open) postcard.refresh();
      if (type !== 'lobby' && spectating()) { updateCards(); if (app.phase === 'play' && app.review < 0) turnSign(); }
      if (type !== 'lobby' && onlineGame()) { updateCards(); if (app.phase === 'play') turnSign(); if (app.phase === 'over' && !$('result').hidden && !app.celebrating) showResult(); }
      break;
    case 'joined': {
      if (online.invited) flagTitle(`${oppName()} is here`);
      startOnline();
      const told = `${oppName()} joined. You are the ${NAME[d.seat]}${d.seat === WOOD ? ', and you build first' : ''}.`, wave = onceTold('waved') ? '' : ' Tap your portrait to wave.';
      setTimeout(() => toast(told + wave, wave ? 5200 : 3600), 400);
      break;
    }
    case 'calling':
      updateWait();
      break;
    case 'caller':
      if (d.here) callerCame(); else callerGone();
      break;
    case 'wave':
      if (app.game && (onlineGame() || spectating())) waves(d.p);
      break;
    case 'next':
      startOnline();
      setTimeout(() => toast(`Game ${d.g + 1}: you are the ${NAME[d.seat]} this time.`, 3200), 400);
      break;
    case 'failed':
      hideWait();
      app.used = null; app.game = null; app.phase = 'idle';
      if (d.reason === 'seat-taken' && app.net.inv) { postcard.bring(app.net.inv); openMenu(); break; }      // the card again, which says so
      toast(d.reason === 'gone' ? 'That game is no longer open.' : 'Someone else joined that game first.', 3200);
      openMenu();
      break;
    case 'elsewhere':
      if (!onlineGame()) { postcard.close(); renderLobby(); break; }      // only an invitation, and this tab busy with something else
      hideWait(); hideResult();
      app.used = null; app.game = null; app.phase = 'idle';
      toast('Your online game carries on in your other tab.', 3600);
      openMenu();
      break;
    case 'sync':
      if (!inGame) break;
      syncFromOnline();
      takeClock(d.tm);
      if (d.tookBack && app.phase === 'play') toast('Move taken back.', 2000);
      turnSign(); updateTools();
      break;
    case 'clock':
      if (inGame) takeClock(d.tm);
      break;
    case 'declined':
      if (inGame) { toast(`${oppName()} would rather play on.`, 2600); turnSign(); updateTools(); }
      break;
    case 'rematch':
      if (inGame && app.game.over) { updateRematch(); toast(`${oppName()} would like a rematch.`, 3000); }
      break;
    case 'request':
      onTakebackRequest();
      break;
    case 'request-gone':
      closeNetAsk();
      break;
    case 'resigned':
      finishOnline(online.oppSeat, 'resign');
      break;
    case 'flag':
      if (inGame) timeUp(d.seat);
      break;
    case 'claimed':
      if (finishOnline(online.seat, 'left')) toast(`${oppName()} claimed the game while you were away.`, 4000);
      break;
    case 'left':
      app.net.oppLeft = true;
      if (!finishOnline(online.oppSeat, 'left')) { if (inGame) toast(`${oppName()} has left.`, 3000); }
      updateRematch();
      break;
    case 'away':
      app.net.awaySince = Date.now(); app.net.claimTold = false;
      if (inGame && app.phase === 'play') toast(`${oppName()} lost connection.${app.clock ? ' The clocks are paused.' : ''} Waiting for them to come back…`, 3600);
      if (onlineGame()) { updateCards(); updateTools(); if (app.phase === 'play') turnSign(); }
      break;
    case 'back':
      app.net.awaySince = 0; app.net.clockSaved = 0;   // the mover reports its clock again at once
      if (inGame && !d.quiet) toast(`${oppName()} is back.`, 2200);
      if (onlineGame()) { updateCards(); updateTools(); if (app.phase === 'play') turnSign(); }
      break;
    case 'look':
      syncLook();
      break;
    case 'connection':
      if (spectating() && app.phase === 'play' && app.review < 0) turnSign();
      if (onlineGame()) { if (app.phase === 'play') turnSign(); updateTools(); }
      if (!online.connected && inGame && app.phase === 'play') toast('Connection lost. Reconnecting…', 2600);
      break;
  }
}

// ---- looking on ------------------------------------------------------------------------------
// A game two other people are playing: online.js follows it (online.look), and here it goes on the
// board. It goes up at speed as far as it has got, then each move is built as it is played.

function watchTable(entry) {
  if (!online.watch(entry)) { online.unwatch(); openMenu(); return; }
  startLook();
}

function startLook() {
  const s = online.look && online.look.now;
  if (!s) return;
  const clock = s.settings.clock ? { [WOOD]: s.clocks[WOOD] ?? s.settings.clock * 60000, [STONE]: s.clocks[STONE] ?? s.settings.clock * 60000 } : null;
  app.net.lookAt = Date.now();
  app.net.told1 = s.clocks[WOOD]; app.net.told2 = s.clocks[STONE];
  return newGame({ ...DEFAULT_SETUP, mode: 'spectate', n: s.settings.n, swap: s.settings.swap, clock: s.settings.clock, round: `${online.look.code}.${s.g}` }, { game: s.game, clock, assemble: s.game.moves.length > 0 });
}

// Bring the board in line with the match being followed: new moves one by one, a takeback at once, an
// ending, the next game of the match. While the viewer is looking back over earlier moves it all waits.
function syncLook() {
  const s = online.look && online.look.now, g = app.game;
  if (!s || !spectating() || app.starting || !g) return;
  if (app.used.round !== `${online.look.code}.${s.g}`) { startLook(); return; }
  if (app.clock) for (const p of [WOOD, STONE]) if (s.clocks[p] !== null && s.clocks[p] !== app.net[`told${p}`]) { app.net[`told${p}`] = s.clocks[p]; app.clock[p] = s.clocks[p]; }
  renderClocks(true);
  if (!g.over && app.review < 0) {
    const mine = encodeMoves(g.moves), theirs = encodeMoves(s.game.moves);
    if (mine !== theirs) {
      if (theirs.startsWith(mine)) {
        for (const t of s.game.moves.slice(g.moves.length)) {
          if (t.kind === 'swap') { if (!g.canSwap()) break; doSwap(); }
          else if (!playMove(t.cell)) break;
        }
      }
      if (encodeMoves(g.moves) !== theirs) { replaceGame(s.game); return; }
    }
    if (s.game.over && !g.over) {                       // resigned, out of time or left: the board can't tell
      app.token++;
      g.winner = s.game.winner; g.reason = s.game.reason; g.path = null;
      app.phase = 'over';
      endGame();
      return;
    }
  }
  updateCards();
  if (app.phase === 'play' && app.review < 0) turnSign();
}

// Their clocks as last heard, running on here in between while both are at the board.
function tickLookClock() {
  const c = app.clock, g = app.game, now = Date.now();
  const dt = Math.min(1000, Math.max(0, now - (app.net.lookAt || now)));
  app.net.lookAt = now;
  if (!c || !g || app.phase !== 'play' || g.over || !online.lookLive) return;
  c[g.toMove] = Math.max(0, c[g.toMove] - dt);
  renderClocks();
}

// ---- saved games -----------------------------------------------------------------------------
// A finished game can be kept as a file, or sent as a link that opens it (record.js). Opened again, by
// the link, by the menu's folder, by dropping the file on the page or by pasting either, it goes up on
// the board and can be stepped through as if it had just been played.

const canKeep = () => app.phase === 'over' && !puzzling() && !touring() && !app.celebrating && !!app.game && app.game.moves.length > 0;

// Names go along only where players choose the ones they go by (Firebase); a computer goes by its skill.
function recordNames() {
  if (recorded()) return app.used.names;
  const names = { [WOOD]: '', [STONE]: '' };
  for (const p of [WOOD, STONE]) {
    if (app.seats[p] === 'cpu') names[p] = computerName(levelOf(p));
    else if (!online.choosesNames) continue;
    else if (spectating()) names[p] = nameThere(p);
    else if (onlineGame()) names[p] = app.seats[p] === 'remote' ? online.oppName : online.myName;
  }
  return names;
}

// Where a shared game opens: this page, or FarBank's own address when it runs inside another one.
function homePage() {
  if (!framed() && /^https?:$/.test(location.protocol)) return location.origin + location.pathname;
  return document.querySelector('meta[property="og:url"]')?.content || location.href;
}

async function copyText(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch { /* refused, or too old a browser */ }
  const box = document.createElement('textarea');
  box.value = text; box.setAttribute('readonly', ''); box.style.cssText = 'position:fixed;top:0;opacity:0';
  document.body.appendChild(box);
  box.select();
  let ok = false;
  try { ok = document.execCommand('copy'); } catch { ok = false; }
  box.remove();
  return ok;
}

// The button turns into a tick for a moment.
function ticked(b) {
  const svg = b.querySelector('.px-icon');
  if (!svg || b.dataset.ticked) return;
  b.dataset.ticked = '1';
  svg.outerHTML = icon('check');
  setTimeout(() => { delete b.dataset.ticked; const now = b.querySelector('.px-icon'); if (now) now.outerHTML = icon(b.dataset.icon); }, 1500);
}

let claudeSaves = null;    // inside Claude, pages save files through it; null where they can't
async function saveRecord(b) {
  if (!canKeep()) return;
  const g = app.game, name = fileName(g);
  saveFile(b, { name, text: toSgf(g, { names: recordNames() }), type: 'application/x-go-sgf', plain: name.concat('.txt'), copied: 'Game copied', saved: 'Game saved.' });
}

// A file to keep. Inside Claude it goes out under a type Claude knows (`plain`), or else onto the clipboard.
async function saveFile(b, { name, text, type, plain, copied, saved }) {
  if (window.claude) {
    if (claudeSaves) {      // it takes only file types it knows, and SGF isn't one: the same words, as text
      try { await claudeSaves.save({ filename: plain, data: text }); ticked(b); return true; }
      catch (err) { if (err && (err.code === 'declined' || err.code === 'rate_limited')) return false; }
    }
    const ok = await copyText(text);
    if (ok) { ticked(b); toast(copied, 1600); } else toast('Can\'t save files here.', 2200);
    return ok;
  }
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement('a');
  a.href = url; a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
  ticked(b);
  announce(saved);
  return true;
}

async function shareRecord(b) {
  if (!canKeep()) return;
  const url = toLink(homePage(), app.game, { names: recordNames() });
  if (navigator.share && !framed() && matchMedia('(pointer: coarse)').matches) {
    try { await navigator.share({ title: 'FarBank', url }); ticked(b); return; }
    catch (err) { if (err && err.name === 'AbortError') return; }
  }
  if (await copyText(url)) { ticked(b); toast('Link copied', 1600); } else toast('Couldn\'t copy the link.', 2200);
}

function openRecord(rec) {
  leaveFirst(() => {
    leaveOnline(true);
    for (const d of document.querySelectorAll('dialog[open]')) if (d !== $('menu')) d.close();
    closeMenu();
    newGame({ ...DEFAULT_SETUP, mode: 'record', n: rec.game.n, swap: rec.game.swapRule, clock: 0, names: rec.names }, { game: rec.game, clock: null, assemble: true });
  });
}

function openText(text) {
  const p = fromProgress(text) || (progress.open && fromFile(text));
  if (p) { progress.bring(p); progress.answer(); return; }
  if (takeNotebook(text)) return;
  const rec = readRecord(text);
  if (rec && !book.up) openRecord(rec);
  else if (rec) book.shut(() => openRecord(rec));
  else { sound.play('deny'); toast('That isn\'t a game of Hex.', 2400); }
}

// The game is up: light the winner's way across, and set out the moves.
function showRecord(g) {
  app.phase = 'over';
  app.started = app.ended = Date.now();
  app.cursor = -1;
  updateLight(); renderClocks(true); updateCards(); updateTools();
  save();
  announce(`${sideName(WOOD)} against ${sideName(STONE)}, ${countMoves(g.moves.length)} on ${g.n} by ${g.n}.${g.over ? ` ${headline(g)}` : ''}`);
  if (g.over) lightWin(g, !reducedMotion());
  else setSign(countMoves(g.moves.length), null, { swing: false });
  toggleLedger(true);
}

function bindRecords() {
  $('btn-notebook').addEventListener('click', openBook);
  Promise.resolve().then(() => window.claude?.use?.('downloads')).then(d => { claudeSaves = d || null; }, () => {});
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-rec]');
    if (!b) return;
    sound.unlock(); sound.play('click');
    if (b.dataset.rec === 'save') saveRecord(b); else shareRecord(b);
  });
  const file = $('open-file');
  const read = f => { if (f) f.slice(0, 600000).text().then(openText, () => toast('Couldn\'t read that file.', 2200)); };
  $('menu-open').addEventListener('click', () => { sound.unlock(); sound.play('click'); file.click(); });
  file.addEventListener('change', () => { read(file.files[0]); file.value = ''; });
  const over = on => document.body.classList.toggle('dropping', on);
  addEventListener('dragover', e => { if ([...(e.dataTransfer?.types || [])].some(t => t === 'Files' || t === 'text/plain')) { e.preventDefault(); over(true); } });
  addEventListener('dragleave', e => { if (!e.relatedTarget) over(false); });
  addEventListener('drop', e => {
    over(false);
    if (e.target.closest?.('input')) return;
    e.preventDefault();
    sound.unlock();
    const f = e.dataTransfer.files[0];
    if (f) read(f); else openText(e.dataTransfer.getData('text/plain'));
  });
  addEventListener('paste', e => {
    if (e.target.closest?.('input, textarea')) return;
    const f = e.clipboardData?.files[0], text = e.clipboardData?.getData('text/plain') || '';
    if (f) read(f);
    else if (readRecord(text) || fromFile(text) || fromProgress(text)) openText(text);        // anything else pasted here was meant for somewhere else
  });
  addEventListener('hashchange', () => {
    const rec = linkedRecord(), inv = readInvite(location.hash);
    if (rec) openRecord(rec);
    if (inv) { postcard.bring(inv); postcard.answer(); }
    if (linkedProgress()) showLinked();
  });
}

// The game in the page's address, if a shared link opened it. It is taken out of the address: a reload
// is for coming back to a game of one's own.
function linkedRecord() {
  if (!location.hash.startsWith('#game=')) return null;
  const rec = fromLink(location.href);
  try { history.replaceState(null, '', location.pathname + location.search); } catch { /* a sandboxed page: leave it */ }
  return rec;
}

// ---- a player's progress -------------------------------------------------------------------------
// The crests, the stages cleared, the games and the sights are kept in this browser alone. The card in Settings
// (progress.js) takes them elsewhere and back.

function myProgress() {
  let book = notebook.read();
  if (!book.id && worthKeeping(book)) { notebook.write(() => true); book = notebook.read(); }      // from before notebooks had ids: a copy needs one
  return { book, mark: loadMark() || myMark, sights: sightings.all };
}
const progressFile = () => { const p = myProgress(); return toFile(p.book, { ...p, pics: notebook.pictures }); };

// Someone's progress, added to what is here.
function takeIn(got) {
  const had = { ...notebook.read().photos };
  let all;
  notebook.write(b => { all = joined({ book: b, mark: loadMark() || myMark, sights: sightings.all }, got); Object.assign(b, all.book); });      // a book being written in has its id, so whose count is whose stays clear
  notebook.pasteAll(got.pics, got.book.photos, had);
  sightings.merge(all.sights);
  if (all.mark !== myMark) { myMark = all.mark; saveMark(myMark); online.setMark(myMark); updateCards(); }
  sound.play('quill', { n: 9 });
}

const progress = new Progress({
  sheet: hung.progress,
  mine: myProgress, take: takeIn, home: homePage, ticked, still: reducedMotion,
  copy: copyText,
  canShare: () => !!navigator.share && !framed() && matchMedia('(pointer: coarse)').matches,
  share: async url => {
    try { await navigator.share({ title: 'My FarBank progress', url }); return 'sent'; }
    catch (err) { return err && err.name === 'AbortError' ? 'no' : await copyText(url) ? 'copied' : 'failed'; }
  },
  save: b => saveFile(b, { name: 'FarBank-progress.json', text: progressFile(), type: 'application/json', plain: 'FarBank-progress.txt', copied: 'Progress copied', saved: 'Progress saved.' }),
  open: () => $('open-file').click(),
  read: text => { if (!readRecord(text)) return false; openText(text); return true; },        // a game, pasted there: that can be opened too
  kept: () => { notebook.copied(); askToKeep(true); },
  note: keptWords,
  click: () => sound.play('click'),
  sounds: name => sound.play(name),
  away: showWayIn,
});

const lastCopy = () => { const t = notebook.read().kept; return t ? `Last copy: ${new Date(t).toLocaleDateString(undefined, { day: 'numeric', month: 'long' })}.` : ''; };
// Safari clears what a site has kept once it has been left alone for some days of browsing. An installed app is let be.
const mayBeCleared = () => (BROWSER.ios || BROWSER.macSafari) && !installedApp() && !framed();
function keptWords() {
  const risk = `${BROWSER.name} can clear this after about a week away. ${BROWSER.ios ? 'On your Home Screen' : 'In your Dock'} FarBank is safer: add it, then paste your link in there.`;
  return [lastCopy(), mayBeCleared() ? risk : ''].filter(Boolean).join(' ');
}

// The way in to it from Settings: the crest, and when a copy was last made.
function showWayIn() {
  const b = $('set-progress'), t = tierOf(loadMark() || myMark), c = b.querySelector('canvas');
  paintArt(c, markArt(t || { level: 1, size: 0 }), 2);
  c.classList.toggle('none', !t);
  $('set-progress-says').textContent = lastCopy() || 'Keep a copy, or take it to another device.';
}

// Ask the browser not to clear it when short of room. Most decide by themselves, by how much a site is used,
// so it is asked again on another visit; Firefox asks the player, so there it waits until they are seeing to
// their progress themselves.
let askedToKeep = false;
async function askToKeep(pressed = false) {
  if (askedToKeep || !navigator.storage?.persist || framed() || (BROWSER.firefox && !pressed) || !worthKeeping(notebook.read())) return;
  askedToKeep = true;
  try { if (!await navigator.storage.persisted()) await navigator.storage.persist(); } catch { /* not to be had */ }
}

// Where it may be cleared, a player with something to lose is told so: once, on the menu.
function warnOnce() {
  if (!mayBeCleared()) return;
  setTimeout(() => {
    const b = notebook.read(), menuOnly = $('menu').open && document.querySelectorAll('dialog[open]').length === 1;
    if (!menuOnly || b.kept || !(myMark || Object.keys(b.stages).length || b.sum.games > 4) || onceTold('may-be-cleared')) return;
    ask({ title: 'Keep your progress safe?', text: `${BROWSER.name} can clear a site after about a week away. A copy brings your crests and stages back.`, ok: 'Keep a copy', no: 'Not now', danger: false }, () => progress.show());
  }, reducedMotion() ? 100 : 900);
}

// Progress in the page's address, if such a link opened it: 'whole', 'broken' or ''. It is taken out of the
// address, and waits until it can be shown.
function linkedProgress() {
  if (!location.hash.startsWith('#progress=')) return '';
  const got = fromProgress(location.hash);
  try { history.replaceState(null, '', location.pathname + location.search); } catch { /* a sandboxed page: leave it */ }
  if (got) progress.bring(got);
  return got ? 'whole' : 'broken';
}
function showLinked() { if (!progress.answer()) progress.show({ wrong: true }); }

// ---- the old man's notebook ----------------------------------------------------------------------
// It lies on his table, in the cabin's window: a tap there picks it up (book.js). The view leans in to
// the window as it comes, and goes back to where it was when it is put down.

const book = new Book({
  dialog: $('notebook'), notebook, sightings, sound, still: reducedMotion,
  mark: () => loadMark() || myMark,
  play: rec => openRecord(rec),
  keep: async b => { if (await saveFile(b, { name: 'FarBank-notebook.json', text: progressFile(), type: 'application/json', plain: 'FarBank-notebook.txt', copied: 'Notebook copied', saved: 'Notebook saved.' })) notebook.copied(); },
  bring: () => $('open-file').click(),
  from: () => stage && stage.keeper.windowAt(),
  opening: () => leanIn(true),
  covers: on => { stage.unseen = on; },            // nobody sees the gorge under the desk: leave it undrawn, and the pages turn the smoother
  closed: away => leanIn(false, away),
});

const canOpenBook = () => !!stage && !!stage.n && !app.starting && !app.celebrating && !touring();
function openBook() { if (canOpenBook() && !anyDialogOpen()) showBook(); }
function showBook() {
  sound.unlock();
  hideToast();
  book.show().catch(err => stumbled('The notebook', err));
}

let leaning = null;                    // the view as it was
function leanIn(on, away = false) {
  const at = on && stage.keeper.windowAt();
  if (on) {
    leaning = { z: stage.zoom.z, ox: stage.zoom.ox, oy: stage.zoom.oy };
    if (at && !reducedMotion()) stage.zoomAt(1.7, at.x, at.y);
    stage.keeper.lent = true;
    return;
  }
  setTimeout(() => { stage.keeper.lent = book.up; }, reducedMotion() ? 0 : 760);
  if (leaning && !away && !reducedMotion()) stage.zoomGoal = leaning;
  leaning = null;
}

// A copy of a notebook, opened: what is in it is added to this one, and nothing here is lost.
function takeNotebook(text) {
  const got = fromFile(text);
  if (!got) return false;
  takeIn(got);
  if (book.up) book.relay(); else if (canOpenBook()) showBook(); else toast('Notebook opened.', 2200);      // over the menu too: its folder is where most will open one
  return true;
}

// Something in it that hasn't been read: he leaves it lying open there.
function markUnread() { if (stage) stage.keeper.unread = notebook.fresh; }
notebook.heard = () => { markUnread(); askToKeep(); };

// ---- playing on from a move --------------------------------------------------------------------
// A finished game being looked back over can be played on, from any of its positions, against the
// computer: a try (fork.js). The board stands there already, so play just goes on. The real game waits as
// it was, to be gone back to at any time. A try has no clock, earns no crest and can't be taken back past
// where it began.

const lookingBack = () => app.phase === 'over' && canStudy() && !puzzling() && !touring();
const plyShown = () => (app.review >= 0 ? app.review : app.game.moves.length);
const canPlayOn = () => lookingBack() && (app.review >= 0 || app.game.reason !== 'connect');

function nudge(b) { b.classList.remove('pulse'); void b.offsetWidth; b.classList.add('pulse'); }

function bindFork() {
  const form = $('fork-form'), d = $('fork');
  // the same rail as in the menu, but for the names its parts go by there
  const rail = $('f-level').cloneNode(true);
  for (const el of [rail, ...rail.querySelectorAll('[id]')]) el.removeAttribute('id');
  $('fork-level').replaceWith(rail);
  initControls(form, { reduced: reducedMotion, sound: k => sound.play('peg', { k }) });
  form.addEventListener('change', showForkForm);
  $('fork-close').addEventListener('click', () => d.close());
  d.addEventListener('click', e => { if (e.target === d) d.close(); });          // beside the card: changed their mind
  form.addEventListener('submit', e => {
    e.preventDefault();
    sound.unlock();
    d.close();
    const val = name => form.querySelector(`input[name=${name}]:checked`)?.value;
    playOn({ side: val('side') === 'stone' ? 'stone' : 'wood', level: readLevel(val('level')), coach: $('fork-coach').checked });
  });
}
function showForkForm() {
  const side = $('fork-form').querySelector('input[name=side]:checked').value;
  showControls($('fork-form'), { seats: { wood: side === 'wood' ? 'You' : 'Computer', stone: side === 'stone' ? 'You' : 'Computer' }, yours: side, n: app.game.n });
}

// Who plays whom, to begin with: as in the game itself if it was against the computer (or its record says
// so), or else you take the side that builds next, against the computer you last chose.
function openFork() {
  if (!canPlayOn()) return;
  const k = plyShown(), next = k % 2 ? STONE : WOOD, f = $('fork-form');
  const them = recorded() ? computerIn(app.used.names) : null;
  const me = them ? other(them.side) : humanSide() || next;
  const level = them ? them.level : vsCpu() || watching() ? levelOf(other(me)) : app.setup.level;
  f.querySelector(`input[name=side][value=${KIND[me]}]`).checked = true;
  f.querySelector(`input[name=level][value="${level}"]`).checked = true;
  $('fork-coach').checked = !!(vsCpu() ? app.used.coach : app.setup.coach);
  $('fork-at').innerHTML = `${mark(KIND[next])}Move ${k + 1}: the ${NAME[next]} builds`;
  sound.play('click');
  $('fork').showModal();
  showForkForm();
}

function playOn({ side, level, coach: coached }) {
  const g = canPlayOn() ? gameAt(app.game, plyShown()) : null;
  if (!g) return;
  const real = app.fork ? app.fork.real : realGame();
  leaveOnline(false);
  online.unwatch();
  const ended = app.review < 0;
  halt();
  if (ended) { stage.board.clearVictory(); stage.cast.wood.goHome(); stage.cast.stone.goHome(); }
  app.review = -1;
  app.fork = { from: g.moves.length, real };
  const setup = { ...DEFAULT_SETUP, mode: 'cpu', n: g.n, swap: g.swapRule, clock: 0, side, level, coach: coached }, sat = seatsFor(setup);
  app.used = { ...setup, human: sat.side };
  app.seats = sat.seats;
  beginTry(g);
}

const nameHere = p => (spectating() ? nameThere(p) : app.seats[p] === 'remote' ? online.oppName : online.myName) || '';
// The game on the board, as it is to be found again. An online match is over once it is left, and is
// looked back over like any other game of someone's.
function realGame() {
  const away = onlineGame() || spectating();
  const used = away ? { ...DEFAULT_SETUP, mode: 'record', n: app.game.n, swap: app.game.swapRule, clock: 0, names: recordNames() } : app.used;
  if (away) used.shown = { [WOOD]: nameHere(WOOD), [STONE]: nameHere(STONE) };          // on the cards, though a saved game may leave them out
  const { log, turns } = app.coach;
  return { game: app.game, used, seats: away ? seatsFor(used).seats : app.seats, started: app.started, ended: app.ended, aided: app.aided, clock: away ? null : app.clock, log, turns: Array.isArray(turns) ? turns : null };
}

// Stop whatever the game on the board was about.
function halt() {
  app.startTok++; app.token++;
  brain.cancel();
  resetCoach();
  if (app.cancelCelebration) app.cancelCelebration();
  app.celebrating = false; app.skipCelebration = null;
  app.thinking = false; app.hinting = false;
  clearPending();
}

function beginTry(g) {
  app.phase = 'idle';
  app.game = g;
  hideResult();
  if (!$('ledger').hidden) toggleLedger(false);
  app.aided = new Set(['fork']); app.newMark = null;
  app.watchPaused = false;
  app.swapNudged = false;
  app.cursor = -1;
  app.clock = null;
  calmClocks();
  sound.music.ready();
  app.phase = 'play';
  app.started = Date.now();
  stage.board.setLastMove(g.lastCell);
  updateLight(); updateCards(); updateLedger(); renderClocks(true);
  faceIt(WOOD, 'hello', 'hello');
  sound.play('start');
  announce(`Playing on from ${g.moves.length ? `move ${g.moves.length}` : 'the start'}. You are the ${NAME[humanSide()]}.`);
  save();
  nextTurn();
}

// The same try once more, from where it began.
async function tryAgain() {
  const f = app.fork, g = f && gameAt(app.game, f.from);
  if (g && await windBack(g)) beginTry(g);
}

function askBack() {
  if (!app.fork) return;
  const built = app.game.moves.slice(app.fork.from).filter(m => app.seats[m.player] === 'human').length;
  if (app.phase !== 'play' || built < 4) { sound.play('click'); goBack(); return; }
  ask({ title: 'Back to the game?', text: 'You won\'t be able to come back to this try.', ok: 'Go back', danger: false }, goBack);
}

// Back to the real game, at the move it was left from.
async function goBack() {
  const f = app.fork;
  if (!f) return;
  const { real } = f, g = real.game, k = wayBack(f, app.game), at = gameAt(g, k);
  if (!at || !await windBack(at)) return;
  app.fork = null;
  app.game = g;
  app.used = real.used; app.seats = real.seats;
  app.started = real.started; app.ended = real.ended;
  app.aided = real.aided; app.newMark = null;
  app.coach.log = real.log; app.coach.turns = real.turns;
  app.clock = real.clock || null;
  app.cursor = -1;
  app.phase = 'over';
  updateCards(); renderClocks(true);
  if (k < g.moves.length) atPly(k);
  else { stage.board.setLastMove(g.lastCell); updateLight(); if (g.over) lightWin(g, false); else setSign(countMoves(k), null, { swing: false }); }
  updateTools();
  toggleLedger(true);
  save();
  announce(`Back in the game, at move ${k}.`);
}

// Take the board back to an earlier position of the game: what has been built since comes off again, the
// newest first. False if something else began meanwhile.
async function windBack(g) {
  const board = stage.board, since = app.game.moves.slice(g.moves.length).reverse().map(m => (m.kind === 'swap' ? m.to : m.cell));
  halt();
  const startTok = app.startTok;
  hideResult();
  app.review = -1;
  app.phase = 'idle';
  board.clearVictory();
  board.setLastMove(-1);
  stage.cast.wood.goHome(); stage.cast.stone.goHome();
  dim(board);
  setSign(countMoves(g.moves.length), null, { swing: false });
  updateTools();
  const off = since.filter(c => board.cells[c] !== EMPTY && board.cells[c] !== g.cells[c]);
  if (off.length) {
    const calm = reducedMotion(), step = Math.min(0.045, 0.6 / off.length);
    sound.play('clear', { count: calm ? Math.min(3, off.length) : off.length, span: calm ? 0.1 : off.length * step + 0.15 });
    if (!calm) {
      off.forEach((cell, k) => board.tweens.add(k * step, 0, () => { if (board.cells[cell] !== EMPTY) board.remove(cell, { fast: true, silent: true }); }));
      await sleep(((off.length - 1) * step + 0.32) * 1000 + 40);
      if (app.startTok !== startTok) return false;
    }
  }
  board.sync(g.cells);
  return true;
}

// ---- puzzles ---------------------------------------------------------------------------------
// A position with a strongest move to find (puzzles.js makes them, setter.js keeps the next one ready and
// solve.js judges what is tried). It goes up like a saved game. The player builds; if that is one of the
// strongest moves a hollow on the goal under the sign fills, and the other side answers. If it isn't, the
// other side shows why not, and both pieces come off again.

function newPuzzle(n, grade, again = null) {
  const setup = { ...DEFAULT_SETUP, mode: 'puzzle', n, grade, swap: false, clock: 0 };
  return newGame(setup, { puzzle: again ? Promise.resolve(again) : setter.take(n, grade), assemble: true });
}

function skipPuzzle() { if (puzzling()) newPuzzle(app.used.n, app.used.grade); }

// The puzzle's position as a game in progress, once there is one (`on`: still wanted?).
async function layPuzzle(coming, on) {
  let q = null;
  const slow = setTimeout(() => { if (on()) { setSign('Setting up…', null, { swing: false }); hudBack(); } }, 250);
  try { q = await coming; } catch (err) { console.warn('FarBank: no puzzle', err); }
  clearTimeout(slow);
  if (!on()) return null;
  const S = q && new Solve(q, setter), g = q && new HexGame({ n: q.n, swap: false });
  if (!q || !q.moves.every(c => g.play(c))) {
    app.used = null; app.game = null; app.phase = 'idle';
    toast('Nothing came up this time. Try again?');
    openMenu();
    return null;
  }
  setter.prepare(q.n, q.grade).catch(() => {});        // the one after this
  app.puzzle = S;
  app.seats = { [q.toMove]: 'human', [other(q.toMove)]: 'remote' };
  app.used.human = q.toMove;
  app.game = g;
  updateCards();
  return g;
}

const puzzleWords = () => {
  const { q } = app.puzzle;
  return `Training, ${GRADES[q.grade].name}, ${q.grade} of 10, on ${q.n} by ${q.n}. You are the ${NAME[q.toMove]}. ${q.toEnd ? `Find the way across: ${countMoves(q.find)} at best.` : `Find the strongest move, ${countMoves(q.find)} in a row.`}`;
};

// The goal, on its plank under the sign: how far up the trail it is, a hollow for each move to find, and a flag
// where it is played out to the win.
function paintGoal(box, { u = 2, live = true } = {}) {
  const S = app.puzzle, open = live ? Math.max(S.left, S.q.toEnd ? 0 : S.q.find - S.marks.length) : 0;
  const states = [...S.marks, ...new Array(Math.max(0, open)).fill('open')];
  const small = states.length > 7 ? u * 0.75 : u, had = Number(box.dataset.marks) || 0;
  box.textContent = '';
  const add = (art, unit, cls) => { const c = document.createElement('canvas'); c.className = cls; paintArt(c, art, unit); box.appendChild(c); };
  add(climbArt(S.q.grade), u / 2, 'climb');
  states.forEach((st, k) => add(pipArt(st), small, `pip${live && k === S.marks.length ? ' now' : ''}${live && k < S.marks.length && k >= had ? ' fresh' : ''}`));
  if (S.q.toEnd) box.insertAdjacentHTML('beforeend', icon('flag'));
  box.dataset.marks = S.marks.length;
  const count = m => S.marks.filter(x => x === m).length;
  box.setAttribute('aria-label', `${GRADES[S.q.grade].name}, ${S.q.grade} of 10: ${S.marks.length} found, ${open} to go${count('strong') ? `, ${count('strong')} strong rather than strongest` : ''}.`);
}
function showGoal() {
  const el = $('goal'), on = !!app.puzzle && app.phase !== 'over';
  if (on) paintGoal(el, { u: innerWidth <= 760 ? 1.75 : 2 }); else el.dataset.marks = 0;
  if (el.hidden !== on) return;
  el.hidden = !on;
  $('hud').classList.toggle('solving', on);
  measureAndLayout(true);
}

// Whatever comes after a puzzle, nothing of it stays: not its goal, its hints or its last words, nor its hold
// on the board while a move is being judged.
function dropPuzzle() {
  if (app.puzzle) { dim(stage.board); hideToast(); }
  app.puzzle = null;
  showGoal();
}

// The player builds in a puzzle.
async function solveMove(cell) {
  const g = app.game, S = app.puzzle, p = g.toMove, cells = Int8Array.from(g.cells), lastQ = g.lastCell;
  if (!S || S.busy || !g.play(cell)) return;
  const live = () => app.game === g && app.puzzle === S;
  const beat = ms => sleep(reducedMotion() ? ms * 0.4 : ms), look = ms => sleep(reducedMotion() ? ms * 0.7 : ms);   // a pause for effect, and time to see something
  S.busy = true;
  clearPending(); setHeat(false);
  hideToast();
  drawMove(board => {
    dim(board);
    board.place(cell, p);
    board.setLastMove(cell);
    if (app.cursor === cell) board.setHover(-1, p, false);
  });
  updateTools(); updateLight();
  let v = null;
  const slow = setTimeout(() => { if (live()) setSign('Let\'s see…', KIND[p], { swing: false }); }, 700);
  try { [v] = await Promise.all([S.judge(cells, cell), beat(420)]); }
  catch (err) { stumbled('Judging a move', err); }
  clearTimeout(slow);
  if (!live()) return;
  const n = g.n;
  if (!v) { takeOff(1); toast('Couldn\'t judge that one. Try again.'); return; }

  if (v.verdict === 'weak') {
    S.missed();
    sound.play('missed', { on: KIND[p] });
    faceIt(p, 'oops');
    const slip = critique(cells, n, p, cell, v.best, lastQ), telling = slip && slip.kind !== 'cut' ? slip.text : '';
    const names = { them: `the ${NAME[other(p)]}`, reply: v.reply >= 0 ? cellName(n, v.reply) : '' };
    const shows = v.reply >= 0 && !v.tells && !v.still && !g.over;
    coachSays(telling || (v.still ? fill(SAY.longer, {}, cell) : shows ? fill(SAY.notThat, names, cell) : fill(SAY.notYet, {}, cell)), v.still && !telling ? 'nod' : 'oops');
    await beat(500);
    if (!live()) return;
    const answered = shows && answerMove(v.reply);
    await look(answered ? 1300 : 700);
    if (live()) takeOff(answered ? 2 : 1);
    return;
  }

  const mark = S.found(v.verdict), k = S.marks.length - 1;
  sound.play('found', { k, mark });
  faceIt(p, 'found');
  if (!reducedMotion()) glitter(cell, mark);
  const rest = S.home(g.cells);
  showGoal();
  // say why, unless it only had to be filled in
  const best = explain(cells, n, p, v.best), plain = ['save', 'join', 'win'].includes(explain(cells, n, p, cell).kind) && S.q.toEnd && k > 0;
  if (k === 0) S.key = { here: cellName(n, v.best), why: best.text };
  if (g.over || S.done) return solved(g);
  if (rest) {
    coachSays(fill(SAY.home, { why: explain(cells, n, p, cell).text }, cell + k), 'proud');
    await beat(900);
    if (live() && await buildHome(g, rest, live)) return solved(g);
    return;
  }
  if (v.verdict === 'best' ? !plain : true) {
    coachSays(v.verdict === 'best' ? fill(SAY.found, { why: explain(cells, n, p, cell).text }, cell + k) : fill(SAY.foundStrong, { here: cellName(n, v.best), why: best.text }, cell + k), v.verdict === 'best' ? 'glad' : 'nod');
  }
  await beat(750);
  if (!live()) return;
  answerMove(v.reply);
  await beat(260);
  if (!live()) return;
  S.busy = false;
  sound.play('turn');
  nextTurn();
}

// Nothing can stop the chain any more: what is left of it goes up at speed, both sides' pieces in turn.
async function buildHome(g, cells, live) {
  const { board } = stage, pieces = cells.map(cell => [cell, g.toMove, g.play(cell)]).filter(([, , ok]) => ok), span = clamp(pieces.length * 0.11, 0.3, 1.5);
  stage.resetZoom();
  if (reducedMotion()) board.sync(g.cells);
  else { sound.play('assemble', { pieces, span }); await sleep(1000 * board.assemble(pieces, span)); }
  if (!live()) return false;
  board.setLastMove(g.lastCell);
  updateCards(); updateLight();
  return true;
}

// The other side's answer goes on the board.
function answerMove(cell) {
  const g = app.game, q = g.toMove;
  if (!g.play(cell)) return false;
  drawMove(board => {
    board.place(cell, q);
    board.setLastMove(cell);
    stage.ensureVisible(...board.cellPos(cell), 70);
  });
  announce(`${NAME[q]} builds on ${cellName(g.n, cell)}.`);
  faceIt(q, 'built', 'seen');
  updateCards(); updateLight();
  return true;
}

// The last k pieces come off again, and it is the player's turn as before.
function takeOff(k) {
  const g = app.game;
  for (; k > 0; k--) { const m = g.undo(); if (m) stage.board.remove(m.cell, { fast: true }); }
  stage.board.setLastMove(g.lastCell);
  app.puzzle.busy = false;
  updateLight();
  nextTurn();
}

// A ring of small sparks round a piece: gold for the strongest move, silver for a strong one.
function glitter(cell, mark) {
  const [x, y, z] = stage.board.cellPos(cell), cols = mark === 'best' ? [0xffe9a0, 0xffc94a, 0xfff6dc] : mark === 'strong' ? [0xffffff, 0xc9d3da, 0xe6edf2] : [0xe0b080, 0xb07a48, 0xe8d0b0];
  for (let k = 0; k < 14; k++) {
    const a = (k / 14) * Math.PI * 2;
    stage.fx.emit(x + Math.cos(a) * 0.4, y + 0.35, z + Math.sin(a) * 0.4, { vx: Math.cos(a) * 0.7, vy: 1.1 + Math.random() * 0.5, vz: Math.sin(a) * 0.7, color: cols[k % 3], size: 2, life: 0.7, drag: 2, gravity: 2.2, shrink: 1 });
  }
}

// First a few places to look, one of them the answer; asked again, the answer itself.
async function puzzleHint() {
  const g = app.game, S = app.puzzle;
  if (!S || !humanCanAct() || app.hinting) return;
  const cells = Int8Array.from(g.cells), live = () => app.game === g && app.puzzle === S && !S.busy && g.cells.every((c, i) => c === cells[i]);
  app.hinting = true;
  updateTools();
  try {
    if (S.trouble !== 'nudged' || !stage.board.heatSpots) {
      const picks = await S.nudge(cells);
      if (!live()) return;
      if (picks.length > 1 && S.trouble !== 'shown') {
        S.trouble = 'nudged';
        stage.board.setHeat(picks.map(cell => ({ cell, t: 0.7 })));
        coachSays(fill(SAY.oneOfThese, {}), 'think');
        announce(`One of these: ${picks.map(c => cellName(g.n, c)).join(', ')}.`);
        sound.play('hint');
        return;
      }
    }
    const { best } = await S.at(cells);
    if (!live()) return;
    S.trouble = 'shown';
    setHeat(false);
    const why = explain(cells, g.n, g.toMove, best);
    pointOut(best, why.run);
    coachSays(fill(SAY.hint, { here: cellName(g.n, best), why: why.text }));
    sound.play('hint');
  } catch { if (app.puzzle === S) toast('No hint this time.'); }
  finally { if (app.puzzle === S) { app.hinting = false; updateTools(); } }
}

// Something went wrong on the way through one. It must never leave the player waiting: they get another.
function trippedUp(err) {
  stumbled('Training', err);
  if (!puzzling()) return;
  toast('That one tripped up. Here\'s another.');
  skipPuzzle();
}

// Every move found. Where that wins the game the way across lights up from bank to bank.
async function solved(g) {
  const S = app.puzzle, { q } = S, live = () => app.game === g && app.puzzle === S;
  app.phase = 'over';
  app.ended = Date.now();
  clearPending();
  stage.board.setHover(-1, WOOD, false);
  updateCards(); updateTools();
  safely('The notebook', () => { if (notebook.solved(q.n, q.grade)) stage.jotted(); });      // the first time, he writes it down
  if (S.harder) setter.prepare(q.n, q.grade).then(() => { if (live()) setter.prepare(q.n, q.grade + 1).catch(() => {}); }, () => {});
  if (g.over && !reducedMotion()) sound.music.lead(0.53);
  await sleep(reducedMotion() ? 150 : 450);
  if (!live()) return;
  if (g.over) { stage.resetZoom(); lightWin(g, !reducedMotion()); }
  else stage.cast.get(KIND[q.toMove]).cheer();
  sound.play('solved');
  await sleep(reducedMotion() ? 200 : g.over ? 1100 : 700);
  if (!live()) return;
  showGoal();
  safely('What the end card says', () => {
    const { harder } = S;
    $('pz-harder').hidden = !harder;
    if (harder) $('pz-harder').textContent = `Try ${harder.name}`;
    $('solved-title').textContent = S.clean ? 'Solved!' : 'Solved';
    $('solved-title').className = `result-title ${KIND[q.toMove]}`;
    paintGoal($('solved-goal'), { live: false });
    hideToast();
    $('solved-sub').textContent = fill(SAY.key, S.key);
  });
  $('solved').hidden = false;                            // and it comes whatever happens: it is the way on
  const says = $('solved-sub').textContent;
  safely('The coach, at the end', () => tells(says, S.clean ? 'proud' : 'nod', $('solved-sub'), $('solved-face'), { big: true, wait: 450 }));
  $('hud').classList.add('ended');
  measureAndLayout(true);
  announce(`Solved. ${says}`);
  if (!anyDialogOpen()) $('pz-next').focus({ preventScroll: true });
}

// ---- the tour --------------------------------------------------------------------------------
// What the old man needs of the game as he shows someone round (tour.js has the way he goes about it).

const GESTURE = { click: 'wheel', tap: 'pinch' };
const tour = new Tour({
  reduced: reducedMotion,
  click: () => { sound.unlock(); sound.play('click'); },
  begun: touring,
  begin: async () => {
    await newGame({ ...DEFAULT_SETUP, mode: 'tour', n: TOUR_SIZE, swap: false, clock: 0 });
    if (touring()) setSign('Welcome to FarBank', null, { swing: false });
    return touring();
  },
  layout: () => measureAndLayout(true),
  focus: where => {
    if (where === 'card') { const b = [$('tour-go'), $('tour-game')].find(x => !x.hidden); b.focus({ preventScroll: true }); }
    else if ($('tour').contains(document.activeElement) && document.activeElement.matches(':focus-visible')) { lastPointer.x = -1; $('view').focus({ preventScroll: true }); }
  },
  twice: touch => needsConfirm(touch ? 'touch' : 'mouse'),

  // ---- what he says ----
  say: ({ text, mood, words, face, marks, reach }) => { tells(text, mood, words, face, { big: true, marks, reach }); announce(text); },
  hush: () => teller.hush($('tour')),
  hurried: () => { const was = teller.talking; if (was) teller.finish(); return was; },
  sign: (text, p) => setSign(text, p ? KIND[p] : null, { swing: false }),

  // ---- the board ----
  // The game stands at these moves: what is missing goes up, or it is cleared and all of it does.
  stand: async (moves, live) => {
    const board = stage.board, g = tourPosition(moves);
    clearPending();
    if (app.cancelCelebration) app.cancelCelebration();
    app.phase = 'idle'; app.token++; app.celebrating = false; app.skipCelebration = null;
    app.seats = { [WOOD]: 'remote', [STONE]: 'remote' };
    app.game = g;
    if (stage.zoomed) stage.resetZoom();
    if (!g.over && board.winner) { board.clearVictory(); stage.cast.wood.goHome(); stage.cast.stone.goHome(); }
    if (board.cells.some((c, i) => c !== EMPTY && c !== g.cells[i])) {
      board.setLastMove(-1);
      await sweep(board);
      if (!live()) return;
      board.sync(new Int8Array(g.size));
    }
    updateLight(); updateCards(); updateTools();
    const pieces = piecesOf(g).filter(([cell]) => board.cells[cell] === EMPTY);
    if (pieces.length && reducedMotion()) board.sync(g.cells);
    else if (pieces.length) {
      const span = clamp(pieces.length * 0.07, 0.2, 1);
      sound.play('assemble', { pieces, span });
      board.assemble(pieces, span);
      await sleep(span * 1000 + 350);
      if (!live()) return;
    }
    board.setLastMove(g.lastCell);
  },
  // A whole chain of one builder's, to show what they are after: no part of any game. Done once it stands.
  putUp: async pieces => {
    const board = stage.board, side = pieces[0][1];
    if (reducedMotion()) { const cells = new Int8Array(board.cells.length); for (const [c, p] of pieces) cells[c] = p; board.sync(cells); return; }
    sound.play('assemble', { pieces, span: 0.8 });
    board.assemble(pieces, 0.8);
    faceIt(side, 'built', 'seen');
    await sleep(1250);
  },
  chain: pieces => stage.board.lightChain(pieces && pieces.map(([cell]) => cell)),
  offer: cells => {
    const board = stage.board;
    board.setHeat(cells.length > 1 ? cells.map(cell => ({ cell, t: 0.8 })) : null);
    board.setHint(cells.length === 1 ? cells[0] : -1);
    if (!cells.length) return;
    app.seats = { [WOOD]: 'human', [STONE]: 'remote' };
    app.phase = 'play';
    turnSign(); updateCards(); updateTools(); refreshHover();
  },
  sparkle: cells => { stage.board.flareMarks(); for (const c of cells) { const [x, , z] = stage.board.cellPos(c); stage.board.sparkle(x, z, WOOD, 0); } },
  borders: (p, side, flare) => stage.board.lightBorders(p, side, flare),
  play: cell => { if (touring() && app.game.isLegal(cell)) playMove(cell); },
  greet: () => stage.greets(),
  // where something in the scenery is on the screen, as much of it as clears his card and the bar
  placeOf: what => stage.placeOf(stage.world[what], { top: $('hud').hidden ? 0 : document.querySelector('.bar').offsetHeight, bottom: $('tour').offsetTop }),
  leanIn: cells => {
    const at = cells.map(c => stage.toScreen(...stage.board.cellPos(c)));
    stage.zoomAt(2.1, (at[0].x + at[1].x) / 2, (at[0].y + at[1].y) / 2, { smooth: !reducedMotion() });
  },
  leanOut: () => stage.resetZoom({ smooth: !reducedMotion() }),
  gesture: on => {
    const el = $('tour-gesture');
    el.hidden = true; void el.offsetWidth;                          // from its beginning, if it is asked for again
    if (on && stage.base) {
      el.innerHTML = icon(GESTURE[tour.touch ? 'tap' : 'click']);
      el.style.left = `${stage.base.scx}px`; el.style.top = `${stage.base.scy + stage.base.ah * 0.19}px`;       // clear of the decks in the middle
      zoomUsed();
    }
    el.hidden = !on;
  },

  // ---- the menu and the settings, to be looked at ----
  scene: (where, s) => {
    const menu = $('menu'), sheet = $('settings'), indoors = where === 'menu' || where === 'settings';
    if (where !== 'settings' && sheet.inert) hung.settings.up();
    if (indoors) { if (!menu.open) letMenuDown(true); showMode(s.mode || app.setup.mode, s.mode ? {} : null); }
    else if (menu.open) closeMenu();
    if (where === 'settings' && !sheet.open) openSettings({ shown: true });
    menu.classList.toggle('behind', where === 'settings');
    $('hud').classList.toggle('tools-out', where === 'tools');
    $('hud').inert = $('view').inert = indoors;
  },
  showMode: (mode, more) => showMode(mode, more || {}),
  // what he is talking about, scrolled into the part of the sheet that can be seen
  intoView: el => {
    const sheet = el.closest('dialog');
    if (!sheet) return;
    const box = sheet.getBoundingClientRect(), r = el.getBoundingClientRect(), foot = sheet.querySelector('.menu-actions');
    const low = box.bottom - 16 - (foot && getComputedStyle(foot).position === 'sticky' && !foot.contains(el) ? foot.offsetHeight : 0), high = box.top + 16;
    const by = r.top < high ? r.top - high : r.bottom > low ? Math.min(r.bottom - low, r.top - high) : 0;
    if (by) (sheet.classList.contains('hung') ? sheet.querySelector('form') : sheet).scrollBy({ top: by, behavior: reducedMotion() ? 'auto' : 'smooth' });
  },

  // It is over. The menu, if he has got as far as that, is handed to the player as it hangs.
  done: to => {
    const menu = $('menu'), sheet = $('settings');
    if (sheet.inert) hung.settings.up();
    $('hud').inert = $('view').inert = false;
    $('hud').classList.remove('tools-out');
    menu.classList.remove('behind');
    clearPending();
    if (touring()) {
      if (app.cancelCelebration) app.cancelCelebration();
      app.token++; app.celebrating = false; app.skipCelebration = null;
      stage.resetZoom();
      app.game = null; app.used = null; app.phase = 'idle';
      app.seats = { [WOOD]: 'human', [STONE]: 'cpu' };
      hideToast();
      $('hud').hidden = true;                      // until there is a game again
      save();
    }
    if (menu.open && menu.inert) {
      syncSetupForm();
      if (to === 'menu') { menu.close(); menu.classList.add('still'); menu.inert = false; menu.showModal(); }
      else if (to === 'nowhere') closeMenu();
    }
    measureAndLayout(true);
    if (to === 'menu') openMenu();
    else if (to !== 'nowhere') {
      app.setup = { ...app.setup, n: TOUR_SIZE, ...(to === 'training' ? { mode: 'puzzle', grade: 1 } : { mode: 'cpu', side: 'wood', level: 1, coach: true, clock: 0 }) };
      save();
      closeMenu();
      if (to === 'training') newPuzzle(TOUR_SIZE, 1); else newGame(app.setup);
    }
  },
});

// The menu with this kind of game chosen, only for show: the player's own choices stay as they are.
function showMode(mode, more) {
  const own = app.setup;
  if (more) app.setup = { ...own, coach: false, ...(mode === 'puzzle' ? { n: TOUR_SIZE, grade: 1 } : {}), ...more, mode };
  syncSetupForm();
  app.setup = own;
}

// ---- the ledger and review -------------------------------------------------------------------

function toggleLedger(force) {
  const el = $('ledger');
  const open = force ?? el.hidden;
  el.hidden = !open;
  $('act-moves').setAttribute('aria-expanded', String(open));
  if (!open) {
    exitReview(true);
    if (spectating()) syncLook();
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
        return `<button type="button" data-ply="${j + 1}" class="${cur === j + 1 ? 'current' : ''}${j < firstOwn() ? ' real' : ''}" aria-label="Move ${j + 1}, ${NAME[m.player]}, ${label}">${mark(KIND[m.player])}${label}</button>`;
      };
      rows.push(`<li><span class="num">${k / 2 + 1}.</span>${cell(k)}${cell(k + 1)}</li>`);
    }
    list.innerHTML = rows.join('');
  }
  const study = canStudy();
  $('review-bar').hidden = !study;
  if (study) {
    const k = app.review >= 0 ? app.review : g.moves.length;
    $('rv-pos').textContent = `${k}/${g.moves.length}`;
    $('rv-first').disabled = $('rv-prev').disabled = k <= 0;
    $('rv-next').disabled = $('rv-last').disabled = k >= g.moves.length;
  }
  // follow the game as it is played
  if (!$('ledger').hidden && app.review < 0 && g && g.moves.length) list.lastElementChild?.scrollIntoView({ block: 'nearest' });
}

// The move between plies a and b (one apart), if stepping over it can be shown as a build or a removal
// rather than the board just being set: not while something is still moving (someone clicking through
// quickly), nor for a swap.
function stepMove(a, b) {
  const g = app.game, m = Math.abs(a - b) === 1 ? g.moves[Math.min(a, b)] : null;
  return m && m.kind === 'place' && !reducedMotion() && !stage.board.tweens.busy ? m : null;
}

function showPly(k) {
  const g = app.game;
  if (!canStudy()) return;
  k = clamp(k, 0, g.moves.length);
  const board = stage.board, from = app.review < 0 ? g.moves.length : app.review;
  if (k === g.moves.length) { exitReview(true); return; }
  const step = stepMove(from, k);
  if (app.review < 0) {   // entering review: put the celebration away
    board.clearVictory();
    stage.cast.wood.goHome(); stage.cast.stone.goHome();
  }
  dim(board);
  if (!step) board.sync(g.cellsAt(k));
  else if (k > from) board.place(step.cell, step.player, { fast: true });
  else board.remove(step.cell, { fast: true });
  hideResult();
  atPly(k);
}

// The board stands as it was after k moves: the sign, the light and the list say so.
function atPly(k) {
  const g = app.game, board = stage.board, m = g.moves[k - 1];
  app.review = k;
  board.setLastMove(!m ? -1 : m.kind === 'swap' ? m.to : m.cell);
  setSign(k ? `Move ${k} of ${g.moves.length}` : 'Before the first move', m ? KIND[m.player] : null, { swing: false });
  updateLight();
  updateLedger();
  updateTools();                         // nothing to take back while looking over the moves
  const cur = $('ledger-list').querySelector('.current');
  cur && cur.scrollIntoView({ block: 'nearest' });
}

// Back to the final position of a finished game (or nothing to do).
function exitReview(restore) {
  if (app.review < 0) return;
  const g = app.game, board = stage && stage.board;
  const step = restore && g ? stepMove(app.review, g.moves.length) : null;
  app.review = -1;
  if (board) dim(board);
  updateTools();
  if (!restore || !g) return;
  if (step) board.place(step.cell, step.player, { fast: true });
  else board.sync(g.cells);
  board.setLastMove(g.lastCell);
  if (g.over) {
    if (step) board.tweens.add(0.5, 0, () => { if (app.game === g && app.review < 0 && !app.celebrating) lightWin(g, false); });
    else lightWin(g, false);
  } else if (app.phase === 'play') { turnSign(); syncLook(); } else setSign(countMoves(g.moves.length), null, { swing: false });
  updateLight();
  updateLedger();
}

// A finished game as it stands: the winning chain lit from end to end (`run`: the light running along
// it from the winner's home bank), the headline up and the builders in their moods.
function lightWin(g, run) {
  const board = stage.board, w = g.winner;
  if (g.path) {
    const cells = heroRoute(g.path, w).path;
    board.victoryBegin(w, cells);
    cells.forEach((c, k) => { if (run) board.tweens.add(k * 0.055, 0, () => board.waveCell(c)); else board.waveCell(c, { instant: true }); });
  } else board.victoryBegin(w);
  setSign(headline(g), KIND[w], { swing: false, win: true });
  stage.cast.get(KIND[w]).cheer();
  stage.cast.get(KIND[other(w)]).sulk();
}

// ---- the end of a game -----------------------------------------------------------------------

function headline(g) {
  const w = g.winner, l = other(w);
  if (g.reason === 'resign') return `The ${NAME[l]} resigns`;
  if (g.reason === 'time') return `The ${NAME[l]}'s time is up`;
  if (g.reason === 'left') return `The ${NAME[l]} left the game`;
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
  hideNote(false);
  setHeat(false);
  showOdds(false);
  stage.board.setHover(-1, WOOD, false);
  dim(stage.board);
  const w = g.winner;
  earnMark(g, w);
  safely('The notebook', () => noteGame(g));
  updateCards(); updateTools();
  save();
  setSign(headline(g), KIND[w], { win: true });
  const youLost = (vsCpu() || onlineGame()) && app.seats[w] !== 'human';
  announce(`${headline(g)} The ${NAME[w]} wins${g.reason === 'connect' ? ` in ${countMoves(g.moves.length)}` : ''}.`);
  const shown = celebrate(w, g.reason === 'connect' ? g.path : null, youLost);
  if (app.instantEnd && app.skipCelebration) app.skipCelebration();   // picked up after a reload: it was seen already
  app.instantEnd = false;
  await shown;
  if (app.game !== g || app.token !== token) return;   // a new game began meanwhile
  app.celebrating = false;
  updateTools();
  if (touring()) { tour.won(); return; }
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
    stage.applaud();                      // the keeper comes out onto the step to clap
    let rung = false;                     // one closing tune a game, even if the walk is skipped once it has begun
    const finale = () => { if (!rung) sound.play(youLost ? 'lose' : 'fanfare', { winner: w, delay: g.reason === 'time' && app.seats[other(w)] === 'human' ? 0.55 : 0 }); rung = true; };
    if (!path) { board.victoryBegin(w); hero.goHome(); hero.cheer(); finale(); setTimeout(resolve, reducedMotion() ? 400 : 1200); return; }
    const route = heroRoute(path, w), cells = route.path, len = cells.length;
    stage.resetZoom();                    // the whole run, bank to bank, in view
    board.victoryBegin(w, cells);
    // a win of one's own is worth a photo: the winner half way home
    const own = app.seats[w] === 'human' && !puzzling() && !touring() && !app.fork && !lookingOn(), half = Math.ceil(len / 2);
    if (reducedMotion()) {
      cells.forEach(c => board.waveCell(c, { instant: true }));
      hero.goHome(); hero.cheer(); finale();
      if (own) { const a = route.span[half], b = route.span[half + 1]; stage.moment('home', { hero, still: { at: [(a[0] + b[0]) / 2, a[1] + (w === STONE ? 0.28 : 0), (a[2] + b[2]) / 2], yaw: Math.atan2(b[0] - a[0], b[2] - a[2]) } }); }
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
      sound.play('chime', { k, len, low: youLost, pan: sx * 2 - 1, force: true });
    };
    const per = 0.065, t0 = 0.15;
    board.tweens.add(t0, 0, () => { if (live()) { board.edgeGlow(route.sides[0], w); sound.play('stone-heavy', { force: true }); } });
    cells.forEach((c, k) => board.tweens.add(t0 + 0.05 + k * per, 0, () => wave(k)));
    const arrive = () => {
      if (!live()) return;
      board.edgeGlow(route.sides[1], w);
      board.shake = Math.max(board.shake || 0, 0.12);
      stage.world.mistBurst();
      sound.surge();
      finale();
    };
    board.tweens.add(t0 + 0.1 + len * per, 0, arrive);
    // the walk: from home to the bridgehead, then across
    const step = clamp(2.4 / len, 0.13, 0.22);
    const across = () => hero.walkPath(route.span, {
      per: step, hop: w === STONE,
      onStep: k => { if (own && k === half) stage.moment('home', { hero }); if (k >= 1 && k <= len) { const [x, , z] = board.cellPos(cells[k - 1]); board.dust(x, z, 3, w === WOOD ? 0x9a7a5a : 0x9a958c); } },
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
      sound.surge();
      finale();
      hero.walkPath([route.span[route.span.length - 1]], { per: 0.01 });
      end();
    };
  });
}

// The winning chain in the order the winner walks it (from home: the Woodsman's camp on the near
// bank, the Mason's quarry by the lower falls), the walk across it from edge to edge, and the way
// there from home: along the near bank behind the kerb, or over the far bank and along the top of
// the lower parapet.
function heroRoute(path, w) {
  const b = stage.board, L = b.layout, n = b.n, out = b.outward, world = stage.world;
  const axis = c => (w === WOOD ? c % n : Math.floor(c / n));
  const home = w === WOOD ? 0 : n - 1;
  const cells = axis(path[0]) === home ? path.slice() : path.slice().reverse();
  const [s0, s1] = w === WOOD ? ['near', 'far'] : ['down', 'up'];
  // the Woodsman steps onto the middle of the kerb's capping, the Mason onto the parapet
  const edgeY = w === WOOD ? KERB.top + KERB.capH : 0.43, standY = w === WOOD ? STAND.wood : STAND.stone;
  const off = w === WOOD ? (KERB.kerbIn + KERB.out) / 2 : HEX_R + 0.1;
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
    const e = L.pos(n - 1, n - 0.75);              // past the corner pier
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
  if (!$('ledger').hidden) {                    // the list of moves and this card take turns
    if (app.review >= 0) return;                // looking back already: the card comes when the list is put away
    $('ledger').hidden = true;
    $('act-moves').setAttribute('aria-expanded', 'false');
  }
  const net = onlineGame();
  const you = vsCpu() || net ? app.seats[w] === 'human' : null;
  const title = $('result-title');
  title.className = 'result-title ' + KIND[w];
  title.textContent = you === true ? 'You win!' : net ? `${oppName()} wins` : nameThere(w) ? `${nameThere(w)} wins` : `The ${NAME[w]} wins`;
  const moves = countMoves(g.moves.length), time = lookingOn() || app.fork ? '' : ` (${fmtDuration((app.ended || Date.now()) - app.started)})`;
  let sub;
  if (g.reason === 'connect') sub = w === WOOD ? `The bridge reaches the far bank after ${moves}${time}.` : `The wall runs from falls to falls after ${moves}${time}.`;
  else if (g.reason === 'resign') sub = `The ${NAME[l]} resigned after ${moves}.`;
  else if (g.reason === 'left') sub = net && you ? `${oppName()} left the game after ${moves}.` : `The ${NAME[l]} left the game after ${moves}.`;
  else sub = `The ${NAME[l]}'s clock ran out after ${moves}.`;
  if (you === false && !net && !app.fork) sub += ' Try again?';
  if (watching()) sub = `${levelName(levelOf(w))} over ${levelName(levelOf(l))}. ${sub}`;
  $('result-sub').textContent = sub;
  const sw = $('res-switch'), u = app.used || app.setup;
  sw.hidden = !!app.fork || !(vsCpu() || (watching() && levelOf(WOOD) !== levelOf(STONE)));
  sw.textContent = watching() ? 'Swap skills' : 'Switch sides';
  // an online match may have left it waiting on a rematch, or off because the other player had gone
  const again = $('res-again');
  again.textContent = app.fork ? 'Try again' : watching() ? 'Watch again' : recorded() ? 'New game' : 'Play again';
  $('res-back').hidden = !app.fork;
  $('res-back').parentElement.classList.toggle('pairs', !!app.fork);
  again.disabled = false;
  again.hidden = spectating();         // the next game of their match, if they play one, comes by itself
  $('res-leave').hidden = !net && !spectating();
  if (net) updateRematch();
  // where the game turned: at once if the coach saw every move, else on request
  const judged = judgedPlies(g, turnsSides());
  $('res-turns').hidden = !judged.length || Array.isArray(app.coach.turns);       // while he goes over it, it says how far he is
  if (Array.isArray(app.coach.turns)) renderTurns();
  else $('turns').hidden = true;
  if (judged.length && !app.coach.turns && judged.every(k => app.coach.log[k])) whereItTurned();
  // a crest just earned sparkles onto your card once the result is up
  const nm = app.newMark;
  if (nm && !nm.queued) { nm.queued = true; setTimeout(() => revealCrest(nm), reducedMotion() ? 0 : 600); }
  const fresh = $('result').hidden;
  $('result').hidden = false;
  sits('result-portrait', KIND[w], 'win', fresh);
  $('hud').classList.add('ended');
  measureAndLayout(true);
  if (!anyDialogOpen()) $('res-again').focus({ preventScroll: true });
  stage.cast.get(KIND[w]).cheer();
}

const countMoves = k => `${k} ${k === 1 ? 'move' : 'moves'}`;

// ---- crests ------------------------------------------------------------------------------------
// Beat the computer with no help (no coach, no hint, no take-back) and the board's size and the
// computer's skill go on your crest: the best rank on each board, shown on your card against the
// computer and online, where your opponent sees it too. Purely for show: it changes nothing in play.

// A win: a crest, if it was won without help and beats what you have. It is saved at once; your card
// keeps the old one until the win has played out, then the new one sparkles in (revealCrest).
function earnMark(g, w) {
  app.newMark = null;
  const me = humanSide();
  if (!vsCpu() || !me || w !== me || app.used.coach || app.aided.size) return;
  const have = loadMark() || myMark;               // another tab may have earned one meanwhile
  const res = award(have, g.n, levelOf(other(me)));
  if (!res.up) return;
  myMark = res.mark;
  saveMark(myMark);
  online.setMark(myMark);
  app.newMark = { ...res, prev: have, shown: false };
}

// A game of this player's own, finished: the old man writes it down (notebook.js). Not a try, nor someone
// else's game, nor the tour.
function noteGame(g) {
  const u = app.used, how = vsCpu() ? 'cpu' : onlineGame() ? 'net' : u && u.mode === 'local' ? 'two' : null;
  if (!how || app.fork || lookingOn() || puzzling() || touring()) return;
  const me = how === 'two' ? 0 : humanSide() || online.seat || 0, up = !!app.newMark;
  const kept = notebook.game(g, {
    how, me, up, level: how === 'cpu' ? levelOf(other(me)) : 0, foe: how === 'net' && online.choosesNames ? online.oppName : '',
    ms: app.ended - app.started, aid: how === 'cpu' && (app.used.coach || app.aided.size > 0), again: app.instantEnd,
  });
  if (up) notebook.crest(g.n, app.newMark.rank ?? levelOf(other(me)));
  if (kept) stage.jotted();
}

// Css pixels for each pixel of the art. On a card a full crest is a little over half the portrait.
// It may stick out of the card's side by a little less than the cards' own margin.
const CREST_OUT = () => $('card-1').offsetLeft - 3;
const cardUnit = frame => frame.offsetWidth * 0.55 / 20, LOBBY_UNIT = 1, TIP_UNIT = 1;

const crestWords = mk => describe(mk).map(rankLine).join(', ');

// The crest pinned to the lower right corner of a card, or none. `foe` is set for a computer's: its level
// and the board, and what its tooltip says below them.
function setCrest(card, mk, whose, foe = null) {
  let b = card.querySelector('.crest');
  mk = readMark(mk);
  card.classList.toggle('crested', !!mk);
  if (!mk) { if (b) { b.hidden = true; if (tipOwner === b) hideCrestTip(); } return; }
  if (!b) {
    b = document.createElement('button');
    b.type = 'button'; b.className = 'crest';
    b.appendChild(document.createElement('canvas'));
    card.appendChild(b);
    wireCrestTip(b);
  }
  b.hidden = false;
  const t = tierOf(mk), u = cardUnit(card.querySelector('.portrait-frame')), key = `${t.level}|${t.size}|${u}|${window.devicePixelRatio || 1}`;
  if (b.dataset.key !== key) {
    b.dataset.key = key;
    const a = b.art = paintArt(b.firstChild, markArt(t), u);
    // hung off the corner, but never off the screen or onto the other card; the card's words and
    // clock keep clear of the part that lies on it (--crest-in, see style.css)
    const w = a.w * a.css, out = Math.round(Math.min(w * 0.25, CREST_OUT()));
    b.style.right = `${-out}px`;
    b.style.bottom = `${-Math.round(a.h * a.css * 0.25)}px`;
    card.style.setProperty('--crest-in', `${Math.round(w - out)}px`);
  }
  b.dataset.mark = mk; b.dataset.whose = whose; b.foe = foe;
  b.setAttribute('aria-label', foe ? `Crest: ${foe.title}. ${foe.note}`.trim() : `${whose} crest: ${crestWords(mk)}`);
  if (tipOwner === b) showCrestTip(b);
}

// A computer wears the crest that beating it on this board would earn, so its strength shows at a glance
// and you can see what you are playing for.
const FOE_NOTE = {
  '': 'Win with no coach, hints or take-backs to earn this crest.',
  beaten: 'You have earned this one.',
  past: 'You have beaten a tougher one on this board.',
};
const foeOf = (p, n, mine) => ({ title: `${levelName(levelOf(p))} on ${n}×${n}`, note: vsCpu() && !app.fork ? FOE_NOTE[standing(mine, n, levelOf(p))] : '' });

// Hover, focus or tap a crest for what it stands for.
let tipOwner = null, tipTimer = 0;
function showCrestTip(b, linger = false) {
  const tip = $('crest-tip'), mk = b.dataset.mark;
  const wins = describe(mk), { foe } = b;
  tip.innerHTML = foe ? `<b>${esc(foe.title)}</b>${foe.note ? `<small>${esc(foe.note)}</small>` : ''}` : `<b>${esc(b.dataset.whose)} crest</b><ul>${wins.map(d => `<li><i><canvas aria-hidden="true"></canvas></i>${esc(rankLine(d))}</li>`).join('')}</ul>` +
    '<small>Won against the computer with no coach, hints or take-backs.</small>';
  tip.querySelectorAll('canvas').forEach((c, i) => paintArt(c, markArt({ level: wins[i].rank, size: SIZES.indexOf(wins[i].n) }, true), TIP_UNIT));
  tip.hidden = false;
  tipOwner = b;
  const r = b.getBoundingClientRect(), w = tip.offsetWidth, h = tip.offsetHeight;
  const x = clamp(r.left + r.width / 2 - w / 2, 8, window.innerWidth - w - 8);
  const below = r.bottom + 8 + h < window.innerHeight - 8;
  tip.style.left = `${x}px`;
  tip.style.top = `${below ? r.bottom + 8 : r.top - h - 8}px`;
  clearTimeout(tipTimer);
  if (linger) tipTimer = setTimeout(hideCrestTip, 5000);
}
function hideCrestTip() { clearTimeout(tipTimer); $('crest-tip').hidden = true; tipOwner = null; }
function wireCrestTip(b) {
  b.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') showCrestTip(b); });
  b.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse' && document.activeElement !== b) hideCrestTip(); });
  b.addEventListener('focus', () => showCrestTip(b));
  b.addEventListener('blur', () => { if (tipOwner === b) hideCrestTip(); });
  b.addEventListener('click', e => { e.stopPropagation(); showCrestTip(b, e.pointerType !== 'mouse'); });
  b.addEventListener('keydown', e => { if (e.key === 'Escape' && tipOwner === b) { e.stopPropagation(); hideCrestTip(); } });
}
document.addEventListener('pointerdown', e => { if (tipOwner && !tipOwner.contains(e.target)) hideCrestTip(); }, true);
addEventListener('resize', () => { if (tipOwner) hideCrestTip(); if (app.game) updateCards(); });   // a new pixel ratio redraws

// A small crest beside a name in the list of open games.
const crestTag = v => { const mk = readMark(v); return mk ? `<canvas class="crest-mini" data-mark="${mk}" role="img" aria-label="Crest: ${esc(crestWords(mk))}" title="${esc(crestWords(mk))}"></canvas>` : ''; };
function paintCrests(root) {
  root.querySelectorAll('canvas[data-mark]').forEach(c => { const t = tierOf(c.dataset.mark); if (t) paintArt(c, markArt(t), LOBBY_UNIT); });
}

// A win that counts, once it has played out. If it changes the crest, the old one (if any) flares and
// gives way, and the new one pops onto your card in a burst of pixel stars, its gem glinting, with a
// soft twinkle. A win the crest doesn't show (a gentler computer than its own, or a smaller board)
// still goes on the list behind it, so its gem just glints. No words: hover or tap it to read it.
function revealCrest(nm) {
  if (app.newMark !== nm || nm.shown) return;
  const me = humanSide(), card = me && $('card-' + me);
  const old = card && card.querySelector('.crest:not([hidden])');
  const was = tierOf(nm.prev), now = tierOf(nm.mark), same = !!was && was.level === now.level && was.size === now.size;
  const show = () => {
    if (app.newMark !== nm) return;                 // a new game began meanwhile
    nm.shown = true;
    updateCards();
    const b = card && card.querySelector('.crest');
    if (b && !b.hidden && !reducedMotion()) sparkle(b, same);
  };
  announce(`${same ? 'Added to your crest' : 'New crest'}: ${rankLine(nm)}.`);
  sound.play('crest', { pan: me === WOOD ? -0.5 : 0.5, soft: same });
  if (old && !same && !reducedMotion()) {
    old.classList.remove('crest-in'); void old.offsetWidth; old.classList.add('crest-out');
    setTimeout(() => { old.classList.remove('crest-out'); show(); }, 280);
  } else show();
}

function sparkle(b, glintOnly) {
  b.querySelector('.crest-sparks')?.remove();
  const box = document.createElement('span');
  box.className = 'crest-sparks'; box.setAttribute('aria-hidden', 'true');
  if (!glintOnly) {
    b.classList.remove('crest-in'); void b.offsetWidth; b.classList.add('crest-in');
    setTimeout(() => b.classList.remove('crest-in'), 700);
    const r = Math.max(b.offsetWidth, b.offsetHeight) / 2 + 9, at = b.getBoundingClientRect();
    const room = window.innerWidth - (at.left + at.right) / 2 - 4;       // none flies off the screen's edge
    for (let k = 0; k < 8; k++) {                   // stars bursting out all round
      const a = k / 8 * Math.PI * 2 + 0.3, i = document.createElement('i');
      i.style.setProperty('--dx', `${Math.round(Math.min(room, Math.cos(a) * r))}px`);
      i.style.setProperty('--dy', `${Math.round(Math.sin(a) * r * 0.85)}px`);
      i.style.animationDelay = `${(k % 3) * 60}ms`;
      if (k % 2) i.className = 'gold';
      box.appendChild(i);
    }
  }
  const g = document.createElement('i'), { gem, css } = b.art;      // and a glint on the gem
  g.className = 'glint';
  g.style.left = `${gem[0] * css}px`; g.style.top = `${gem[1] * css}px`;
  box.appendChild(g);
  b.appendChild(box);
  setTimeout(() => box.remove(), 1800);
}

function hideResult() {
  const card = [$('result'), $('solved')].find(el => !el.hidden);
  if (!card) return;
  card.hidden = true;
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

// How each builder feels, on their card (builder-life.js): by whose turn it is, who is a move from home, whose
// clock is short, and who won. In Training a threat is left for the player to find.
function moodOf(p) {
  const g = app.game, q = other(p);
  if (!g) return 'wait';
  if (app.phase === 'over') {
    const w = g.over ? g.winner : app.puzzle ? app.puzzle.q.toMove : EMPTY;
    return w === p ? 'win' : w === q && g.over ? 'lose' : 'wait';
  }
  if (app.phase !== 'play') return 'wait';
  if (gone(p)) return 'doze';
  const mine = g.toMove === p;
  if (!app.puzzle && !app.starting) {
    const { sides } = dayInfo(g, g.moves.length), near = s => sides[s].level >= LAMPS.THREAT;
    if (near(p) && (mine || !near(q))) return 'keen';
    if (near(q) || (mine && app.clock && urgency(app.clock[p]) >= 2)) return 'fret';
  }
  return !mine ? 'wait' : app.thinking && !app.watchPaused ? 'think' : 'turn';
}
const feelings = () => safely('The builders\' faces', () => { for (const p of [WOOD, STONE]) app.faces[p].feel(moodOf(p)); });
// Something one of them does because of what has just happened, and what the other makes of it, if anything.
const faceIt = (p, does, others) => safely('The builders\' faces', () => { app.faces[p].does(does); if (others) app.faces[other(p)].does(others); });

// A portrait outside the cards: who sits there, and in what mood. `fresh` has them come to it anew.
const sitters = {};
function sits(id, who, mood, fresh = false) {
  safely('The builders\' faces', () => {
    if (!sitters[id]) sitters[id] = new Face($(id), who, { still: reducedMotion, mood: 'wait' });
    sitters[id].be(who, mood, fresh);
  });
}

// Whether the one playing p has left the page: an opponent online, or a player being watched.
const gone = p => (onlineGame() && app.seats[p] === 'remote' && online.phase === 'playing' && online.away)
  || (spectating() && !!online.look && !!online.look.now && online.look.now.away[p] && app.phase === 'play');

function updateCards() {
  const g = app.game;
  for (const p of [WOOD, STONE]) {
    const card = $('card-' + p);
    const seat = app.seats[p];
    const cpuSeat = (vsCpu() || watching()) && seat === 'cpu';
    const net = onlineGame() && !(online.phase === 'calling' && online.local.lots), remote = net && seat === 'remote', away = gone(p);      // sides not drawn yet: nobody's
    const there = lookingOn() ? nameThere(p) : '';
    card.querySelector('.name').textContent = ((vsCpu() || net || app.puzzle) && seat === 'human') || (touring() && tour.builder && p === WOOD) ? 'You' : remote ? oppName() : there || NAME[p];
    const tag = card.querySelector('.name'), by = remote ? online.local.oppBy : spectating() && online.look && online.look.now ? online.look.now.by[p] : '';
    const named = !!by && online.canHide(by) && !!online.goesBy(by);          // to tap for that player's card
    tag.classList.toggle('named', named); tag.dataset.by = named ? by : '';
    if (named) { tag.setAttribute('role', 'button'); tag.tabIndex = 0; } else { tag.removeAttribute('role'); tag.removeAttribute('tabindex'); }
    card.querySelector('.role').textContent = spectating() ? `${NAME[p]}${away ? ' · away' : ''}` : there ? `${NAME[p]} · ${p === WOOD ? 'bank to bank' : 'falls to falls'}` : cpuSeat ? `Computer · ${levelName(levelOf(p)).replace(' ', '\u00a0')}` : remote ? (online.phase !== 'playing' ? `${NAME[p]} · waiting for a player` : away ? `${NAME[p]} · away` : `${NAME[p]} · online`) : vsCpu() || net ? `${NAME[p]} · ${GOAL[p].toLowerCase()}` : GOAL[p];
    card.setAttribute('aria-label', `${NAME[p]}${there ? `, ${there}${away ? ', away' : ''}` : cpuSeat ? `, computer, ${levelName(levelOf(p))}` : remote ? `, ${oppName()}, online${away ? ', away' : ''}` : vsCpu() || net ? ', you' : ''}`);
    card.classList.toggle('away', away);
    const toMove = !!g && app.phase === 'play' && g.toMove === p;
    card.classList.toggle('active', toMove);
    card.classList.toggle('idle', !!g && app.phase === 'play' && !toMove);
    card.classList.toggle('thinking', toMove && app.thinking && !app.watchPaused);
    // a crest: yours against the computer or online, your opponent's online, and any computer's own
    const mine = app.newMark && !app.newMark.shown ? app.newMark.prev : myMark;   // the old one until the reveal
    const mk = seat === 'human' && (vsCpu() || net) ? mine : remote ? online.oppMark : spectating() && online.look && online.look.now ? online.look.now.marks[p] : '';
    if (cpuSeat && g) setCrest(card, markFor(g.n, levelOf(p)), '', foeOf(p, g.n, mine));
    else setCrest(card, mk, seat === 'human' ? 'Your' : `${remote ? oppName() : sideName(p)}'s`);
  }
  feelings();
}

let shownClock = '';
function renderClocks(force = false) {
  const c = app.clock;
  for (const p of [WOOD, STONE]) {
    const el = $('card-' + p).querySelector('.clock');
    el.hidden = !c;
  }
  if (!c) { calmClocks(); return; }
  const text = fmtClock(c[WOOD]) + '|' + fmtClock(c[STONE]);
  if (text === shownClock && !force) return;
  shownClock = text;
  for (const p of [WOOD, STONE]) {
    const el = $('card-' + p).querySelector('.clock');
    el.textContent = fmtClock(c[p]);
    const u = String(urgency(c[p]));
    if (el.dataset.hurry !== u) { el.dataset.hurry = u; feelings(); }
  }
}

const hurry = new Hurry(), STIRS = ['minute', 'half', 'second', 'out'];

// A little movement on a player's clock: 'minute', 'half', 'second' or 'out'.
function stirClock(p, how) {
  const el = $('card-' + p).querySelector('.clock');
  el.classList.remove(...STIRS); void el.offsetWidth; el.classList.add(how);
}

// Another game: nothing told yet, and no old shake left on a clock to play again when it next appears.
function calmClocks() {
  hurry.reset();
  for (const p of [WOOD, STONE]) $('card-' + p).querySelector('.clock').classList.remove(...STIRS);
}

// The clock of someone playing here is running: tell them as it runs low. Only theirs moves or sounds, so a
// sound always means your own time; the other clock just changes colour.
function warnClock(p) {
  const w = hurry.tell(p, app.clock[p]);
  if (!w) return;
  stirClock(p, w.kind);
  sound.play('time', { kind: w.kind, s: w.s, on: KIND[p], force: true });
  if (w.kind !== 'second' || w.s === 10) announce(w.kind === 'minute' ? 'One minute left.' : `${w.s} seconds left.`);
}

// Someone here has run out of time.
function clockOut(p) {
  if (app.seats[p] !== 'human') return;
  stirClock(p, 'out');
  sound.play('time', { kind: 'out', on: KIND[p], force: true });
}

function tickClock(dt) {
  if (onlineGame()) { tickNetClock(); return; }
  if (spectating()) { tickLookClock(); return; }
  const c = app.clock, g = app.game;
  if (!c || !g || app.phase !== 'play' || app.review >= 0 || paused()) return;
  const p = g.toMove;
  c[p] -= dt * 1000;
  if (c[p] <= 0) {
    c[p] = 0;
    renderClocks(true);
    clockOut(p);
    app.token++; brain.cancel(); app.thinking = false;
    g.timeout(p);
    app.phase = 'over';
    endGame();
    return;
  }
  if (app.seats[p] === 'human') warnClock(p);
  renderClocks();
}

function showHud() {
  const hud = $('hud');
  if (hud.hidden) { hud.hidden = false; measureAndLayout(); }
}

// Where an element rests when nothing is moving it: its layout box, ignoring transforms. The sign and the
// toolbar slide away when a game ends and slide back when the next begins; measured mid-slide, the board
// would be framed into space the sign is about to take back.
// The turn sign, with the coach's bar or a puzzle's goal hung under it when that is showing.
const signBox = () => restingBox([$('odds'), $('goal')].find(el => !el.hidden) || $('sign'));

function restingBox(el) {
  let top = 0, left = 0;
  for (let e = el; e; e = e.offsetParent) { top += e.offsetTop; left += e.offsetLeft; }
  return { top, left, bottom: top + el.offsetHeight, right: left + el.offsetWidth, width: el.offsetWidth, height: el.offsetHeight };
}

// The screen's safe area (a notch, rounded corners, the home bar), in CSS px. The HUD keeps inside it
// by itself (see .hud in the style sheet); the board's framing reads it here.
function safeInsets() {
  const cs = getComputedStyle($('safe-probe'));
  const px = v => parseFloat(v) || 0;
  return { top: px(cs.paddingTop), right: px(cs.paddingRight), bottom: px(cs.paddingBottom), left: px(cs.paddingLeft) };
}

// Fit the board in the space between the HUD's panels.
// With `smooth`, the camera eases to the new framing (a panel opened or closed).
// With `ifChanged`, nothing happens unless the screen or the panels changed since the last fit.
function measureAndLayout(smooth = false, ifChanged = false) {
  if (!stage) return;
  const W = innerWidth, H = innerHeight;
  const hud = $('hud'), safe = safeInsets();
  let ended = false;
  let ins = { top: 24 + safe.top, bottom: 24 + safe.bottom, left: 12 + safe.left, right: 12 + safe.right };
  if (!hud.hidden) {
    const r = el => el.getBoundingClientRect();
    const sign = signBox(), note = $('coach-note');
    const tools = restingBox(note.hidden ? hud.querySelector('.tools') : note);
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
    // The waiting card stands in the same place, with the sign and toolbar put away.
    const result = [$('result'), $('solved'), $('wait')].find(el => !el.hidden);
    if (result) {
      let top = r(hud.querySelector('.bar')).bottom;
      for (const c of [$('card-1'), $('card-2')]) {
        const cr = restingBox(c);
        if (cr.left < W * 0.62 && cr.right > W * 0.38) top = Math.max(top, cr.bottom);
      }
      ins.top = top + 10;
      ended = true;
      const at = restingBox(result);
      // At the side, on a phone on its side: the style sheet says so. (Where the card is measured to be can't:
      // one in the middle has its left edge at 50%, less half its width, and 50% of an odd width is rounded up.)
      if (getComputedStyle(result).getPropertyValue('--at-side').trim()) {
        ins.right = W - at.left + 16;
        ins.bottom = 14 + safe.bottom;
      } else ins.bottom = H - at.top + 10;
    }
  }
  if (!$('tour').hidden) ins.bottom = H - $('tour').offsetTop + 12;     // the old man's card, wherever else things are
  // Where the player cards are (or will be, once the menu is gone): no reeds grow behind them.
  const away = hud.hidden;
  if (away) hud.hidden = false;
  stage.cards = [$('card-1'), $('card-2')].map(c => { const b = restingBox(c); return { left: b.left, top: b.top, right: b.right, bottom: b.bottom }; });
  if (away) hud.hidden = true;
  const dpr = Math.min(devicePixelRatio || 1, 3);
  // where the old man has a lot to say, room for it above the board if there is any
  const headroom = !hud.hidden && !ended && $('coach-note').hidden && hud.matches('.coached, .solving') ? 76 : 0;
  const key = [W, H, dpr, ins.top, ins.bottom, ins.left, ins.right, headroom].map(v => Math.round(v * 4)).join();
  if (ifChanged && key === app.layoutKey) return;
  app.layoutKey = key;
  stage.headroom = headroom;
  stage.fit(W, H, dpr, ins, smooth);
  placeToast();
}

// ---- start-up --------------------------------------------------------------------------------

function decorate() {
  for (const el of document.querySelectorAll('[data-icon]')) el.insertAdjacentHTML('afterbegin', icon(el.dataset.icon));
  for (const el of document.querySelectorAll('[data-mark]')) el.innerHTML = mark(el.dataset.mark);
  drawEmblem($('emblem'));
  drawEmblem($('menu-emblem'));
  $('menu-tip').innerHTML = mug();
  for (const p of [WOOD, STONE]) {
    const frame = $('card-' + p).querySelector('.portrait-frame');
    app.faces[p] = new Face(frame.firstElementChild, KIND[p], { still: reducedMotion });
    frame.addEventListener('click', () => { stage.taps.catch(stage.cast.get(KIND[p])); if (!waveBack(p)) app.faces[p].tapped(); });
  }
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
  if (stored && stored.settings) {
    app.settings = { ...DEFAULT_SETTINGS, ...stored.settings };
    // from before there was music, when 'Sound effects' off silenced everything: it stays silent
    if (stored.settings.music === undefined && !app.settings.sound) app.settings.music = app.settings.ambience = false;
  }
  if (stored && stored.setup) app.setup = { ...DEFAULT_SETUP, ...stored.setup };
  app.setup.level = readLevel(app.setup.level);
  app.setup.levelw = readLevel(app.setup.levelw, TOP);
  app.setup.grade = readGrade(app.setup.grade);
  if (!PACE[app.settings.pace]) app.settings.pace = 'normal';
  if (![7, 9, 11, 13].includes(app.setup.n)) app.setup.n = 11;
  const current = stored && stored.current && HexGame.fromJSON(stored.current.game);
  const fromHot = !!(data && data.v === 1 && current && !current.over);
  // an online match this tab was in before a reload: straight back to it
  const netResume = online.restore();
  online.on(onNet);
  online.setMark(myMark);
  online.connect();

  try {
    stage = new Stage($('view'), sound);
  } catch (err) {
    window.__farbankFail && window.__farbankFail('FarBank needs WebGL, which this browser or device has turned off.', true);
    return;
  }
  window.__farbankStarted = true;
  stage.album = new Album({
    stage, has: id => !!notebook.read().photos[id],
    keep: (id, url) => { if (notebook.photo(id, url)) { sound.play('shutter'); stage.jotted(); } },
  });
  decorate();
  bindSettings(); bindMenu(); bindTools(); bindBoardInput(); bindKeys(); bindZoomTools(); bindInstall(); bindRecords(); bindFork(); postcard.bind(); progress.bind(); nameCard.bind();
  for (const p of [WOOD, STONE]) {
    const tag = $('card-' + p).querySelector('.name'), go = () => { if (tag.dataset.by) showNameCard(tag.dataset.by, p); };
    tag.parentNode.addEventListener('click', go);          // the words and the space around them
    tag.addEventListener('keydown', e => { if (tag.dataset.by && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); e.stopPropagation(); go(); } });
  }
  tour.bind();
  stage.onZoom = zoomed => updateZoomTools(zoomed);
  stage.onWindow = openBook;
  stage.onLaugh = kind => faceIt(kind === 'wood' ? WOOD : STONE, 'laugh');
  markUnread();
  await fontsReady();
  const linked = netResume === 'resume' ? null : linkedRecord();
  const invited = readInvite(location.hash);          // a friend's link
  const carried = linkedProgress();                   // or the player's own progress, from another device
  const n = netResume === 'resume' ? online.settings.n : invited ? invited.n : linked ? linked.game.n : current && !current.over ? current.n : app.setup.n;
  stage.build(n);
  applySettings();
  measureAndLayout();
  if (netResume === 'resume' || linked) { /* the match, or the game in the link, goes up by itself */ }
  else if (current && !current.over && current.n === n) { stage.board.sync(current.cells); stage.board.setLastMove(current.lastCell); }
  else showSample(n);
  updateLight(true);

  // Turning a phone: browsers report the new size at different moments (some a beat after the
  // event), so look again as it settles. A look that finds nothing changed leaves the view alone,
  // so a panel's easing isn't cut short.
  let settling = [];
  const settle = () => {
    if (tour.on) tour.measure();
    measureAndLayout(false, true);
    for (const t of settling) clearTimeout(t);
    settling = [120, 350, 800].map(ms => setTimeout(() => measureAndLayout(false, true), ms));
  };
  addEventListener('resize', settle);
  addEventListener('orientationchange', settle);
  screen.orientation?.addEventListener?.('change', settle);
  window.visualViewport?.addEventListener('resize', settle);
  new ResizeObserver(() => measureAndLayout(false, true)).observe(document.body);
  // a longer message can wrap the sign onto a second line: make room for it
  new ResizeObserver(() => { if (!$('hud').hidden && signBox().bottom !== app.signBottom) measureAndLayout(true); }).observe($('sign'));
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) return;
    last = performance.now();
    document.title = 'FarBank';
    online.wake();
    if (online.caller) askCaller();
  });
  matchMedia('(prefers-reduced-motion: reduce)').addEventListener?.('change', applySettings);
  window.claude?.hot?.snapshot?.(() => snapshot());
  registerOffline();
  setTimeout(askToKeep, 4000);
  window.__farbank = { app, stage, sound, brain, online, coach, setter, teller, tour, stumbles, notebook, book, progress, pace };   // a handle for debugging from the console

  // first frame, then lift the curtain
  requestAnimationFrame(frame);
  await sleep(60);
  const loading = $('loading');
  loading.style.transition = 'opacity 0.5s';
  loading.style.opacity = '0';
  setTimeout(() => { loading.hidden = true; }, 520);

  if (current && !current.over) app.saved = stored.current;
  if (invited) postcard.bring(invited);
  // back to the match, unless all there is to it is an invitation, and there is something else to do
  if (netResume === 'resume' && !(online.outstanding && (app.saved || invited))) { resumeOnline(); postcard.answer(); if (carried) showLinked(); return; }
  if (invited) { save(); openMenu(); return; }        // the card comes first, whoever it finds
  if (current && !current.over) {
    if (fromHot && !linked && resume(stored.current)) return;
  }
  if (linked) { openRecord(linked); return; }
  if (carried) { save(); openMenu(); setTimeout(showLinked, reducedMotion() ? 0 : 1000); return; }        // once the menu is down
  if (!stored && !current) {                      // never been here before: the old man says hello, once
    save();
    if (loadLocal()) { tour.start({ greeting: true }); return; }
  }
  openMenu();
}

let last = performance.now();
// How often to draw (pace.js). Anything the player does, and anything that happens on the board, has it lively again.
const pace = new Pace(last);
for (const what of ['pointerdown', 'pointermove', 'pointerup', 'wheel', 'keydown', 'focus']) addEventListener(what, () => pace.stir(performance.now()), { capture: true, passive: true });
const astir = () => app.celebrating || app.starting || stage.raising.busy || stage.turn || stage.baseTween || stage.board.tweens.busy;
const viewMoved = (v = stage.view) => !!v && (v.x !== lastView.x || v.y !== lastView.y || v.s !== lastView.s);
function frame(now) {
  requestAnimationFrame(frame);        // asked for first, so that nothing below can stop the picture for good
  if (astir()) pace.stir(now);
  if (!pace.due(now, !!stage.zoomGoal || viewMoved())) return;
  // Animation steps are capped so a stall never makes things jump, but the clocks run on real time.
  const real = Math.max(0, (now - last) / 1000), dt = Math.min(0.05, real);
  last = now;
  tickClock(Math.min(1, real));
  if (onlineGame()) netFrame();
  safely('The growth on the pieces', updateAges);
  stage.frame(dt, now / 1000, real);
  // the view moved under a still mouse (zooming, sliding): the cell beneath it has changed
  const v = stage.view;
  if (viewMoved(v)) {
    lastView = { x: v.x, y: v.y, s: v.s };
    if (tour.on) tour.zoomed((stage.zoomGoal || stage.zoom).z);
    if (lastPointer.type === 'mouse' && lastPointer.x >= 0 && !$('view').classList.contains('panning')) refreshHover();
    updateZoomTools();
  }
  nightTimer -= dt;
  if (nightTimer <= 0) { nightTimer = 2; sound.setNight(stage.world.nightness); }
}
let nightTimer = 0;
let lastView = { x: 0, y: 0, s: 0 };

// How long each piece on the board has stood (the move that placed it, by cell), for the moss, ferns
// and nests that gather on old pieces. Worked out again only when the position shown changes.
const ages = { game: null, k: -1, n: 0 };
function updateAges() {
  const g = app.game, wild = stage.board.wild;
  if (!g || stage.board.n !== g.n) {
    if (ages.game) { ages.game = null; ages.k = -1; wild.setAges(null, -1); wild.setSeed(null); }
    return;
  }
  const k = app.review >= 0 ? app.review : g.moves.length;
  if (ages.game === g && ages.k === k && ages.len === g.moves.length) return;
  if (ages.game !== g) sightings.newGame();          // what turned up last game may turn up again
  ages.game = g; ages.k = k; ages.len = g.moves.length;
  // the game's seed comes from its first six moves: the same growth for both players online, and after a
  // reload; and a game counts towards the rare sights once it has run to ten moves
  const seed = gameSeed(g);
  wild.setSeed(seed);
  if (seed != null && g.moves.length >= 10 && !app.fork && !recorded() && !puzzling() && !touring()) sightings.countGame(seed);
  const born = new Int32Array(g.n * g.n).fill(-1);
  g.moves.slice(0, k).forEach((m, j) => {
    if (m.kind === 'swap') { born[m.from] = -1; born[m.to] = j; } else born[m.cell] = j;
  });
  wild.setAges(born, k);
}

function gameSeed(g) {
  if (g.moves.length < 6) return null;
  let h = Math.imul(g.n + 1, 2654435761) >>> 0;
  for (const m of g.moves.slice(0, 6)) h = Math.imul(h ^ (m.kind === 'swap' ? 1000 + m.to : m.cell + 1), 2246822519) >>> 0;
  return (h % 1000003) + 1;
}

const start = data => { boot(data || {}).catch(err => { console.error(err); window.__farbankFail && window.__farbankFail('Something went wrong while starting FarBank. Reload the page to try again.', true); }); };
window.claude?.hot?.ready ? window.claude.hot.ready(start) : start(window.claude?.hot?.data ?? {});
