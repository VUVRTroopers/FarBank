// FarBank's service worker. It keeps a copy of the game on the device, so the installed app (or a
// bookmarked visit) opens without a connection, and it stays out of the way when there is one.
// It is registered from GitHub Pages and similar hosting only: never inside Claude, and on
// localhost only with ?sw in the address (see registerOffline in js/main.js).
//
// - The page, and files without a version stamp: the network first; the saved copy when offline
//   or when the network is slow.
// - Files carrying the version stamp (?v=…): the saved copy first. A new version is a new address.
// - three.js and the Firebase SDK, from their CDNs: the saved copy first (their addresses carry their
//   versions).
// - Everything else, such as Firebase's live connection for online play: straight to the network.
//
// `npm run stamp` writes the block below: the version, the game's files and the CDN files to save.

// stamp: begin
const VERSION = 'ec98f926ea';
const FILES = [
  "./",
  "style.css?v=ec98f926ea",
  "js/ahead.js?v=ec98f926ea",
  "js/ai-worker.js?v=ec98f926ea",
  "js/ai.js?v=ec98f926ea",
  "js/analysis.js?v=ec98f926ea",
  "js/audio.js?v=ec98f926ea",
  "js/birds.js?v=ec98f926ea",
  "js/board.js?v=ec98f926ea",
  "js/book.js?v=ec98f926ea",
  "js/bow.js?v=ec98f926ea",
  "js/brain.js?v=ec98f926ea",
  "js/builder-face.js?v=ec98f926ea",
  "js/builder-life.js?v=ec98f926ea",
  "js/carry.js?v=ec98f926ea",
  "js/characters.js?v=ec98f926ea",
  "js/coach-face.js?v=ec98f926ea",
  "js/coach-voice.js?v=ec98f926ea",
  "js/coach-weights.js?v=ec98f926ea",
  "js/coach-words.js?v=ec98f926ea",
  "js/coach.js?v=ec98f926ea",
  "js/controls.js?v=ec98f926ea",
  "js/cranes.js?v=ec98f926ea",
  "js/drills.js?v=ec98f926ea",
  "js/fauna.js?v=ec98f926ea",
  "js/finish.js?v=ec98f926ea",
  "js/firebase-config.js?v=ec98f926ea",
  "js/firebase-room.js?v=ec98f926ea",
  "js/fork.js?v=ec98f926ea",
  "js/fx.js?v=ec98f926ea",
  "js/geo.js?v=ec98f926ea",
  "js/gorge.js?v=ec98f926ea",
  "js/growth.js?v=ec98f926ea",
  "js/hex.js?v=ec98f926ea",
  "js/hung.js?v=ec98f926ea",
  "js/hurry.js?v=ec98f926ea",
  "js/invite.js?v=ec98f926ea",
  "js/judge-weights.js?v=ec98f926ea",
  "js/judge.js?v=ec98f926ea",
  "js/keeper.js?v=ec98f926ea",
  "js/ladder-set.js?v=ec98f926ea",
  "js/ladders.js?v=ec98f926ea",
  "js/levels.js?v=ec98f926ea",
  "js/main.js?v=ec98f926ea",
  "js/manners.js?v=ec98f926ea",
  "js/marks.js?v=ec98f926ea",
  "js/music.js?v=ec98f926ea",
  "js/namecard.js?v=ec98f926ea",
  "js/named.js?v=ec98f926ea",
  "js/netplay.js?v=ec98f926ea",
  "js/notebook-words.js?v=ec98f926ea",
  "js/notebook.js?v=ec98f926ea",
  "js/online.js?v=ec98f926ea",
  "js/orders.js?v=ec98f926ea",
  "js/pace.js?v=ec98f926ea",
  "js/paper.js?v=ec98f926ea",
  "js/pebble.js?v=ec98f926ea",
  "js/pixel.js?v=ec98f926ea",
  "js/postcard.js?v=ec98f926ea",
  "js/progress.js?v=ec98f926ea",
  "js/props.js?v=ec98f926ea",
  "js/puzzle-worker.js?v=ec98f926ea",
  "js/puzzles.js?v=ec98f926ea",
  "js/qr.js?v=ec98f926ea",
  "js/raise.js?v=ec98f926ea",
  "js/reasons.js?v=ec98f926ea",
  "js/record.js?v=ec98f926ea",
  "js/reedplan.js?v=ec98f926ea",
  "js/reeds.js?v=ec98f926ea",
  "js/ring.js?v=ec98f926ea",
  "js/runners.js?v=ec98f926ea",
  "js/safely.js?v=ec98f926ea",
  "js/score.js?v=ec98f926ea",
  "js/setter.js?v=ec98f926ea",
  "js/sightings.js?v=ec98f926ea",
  "js/sketch-set.js?v=ec98f926ea",
  "js/solve.js?v=ec98f926ea",
  "js/spot.js?v=ec98f926ea",
  "js/sprites.js?v=ec98f926ea",
  "js/stage.js?v=ec98f926ea",
  "js/stock-set.js?v=ec98f926ea",
  "js/stock.js?v=ec98f926ea",
  "js/strings.js?v=ec98f926ea",
  "js/structures.js?v=ec98f926ea",
  "js/taps.js?v=ec98f926ea",
  "js/telling.js?v=ec98f926ea",
  "js/textures.js?v=ec98f926ea",
  "js/three.js?v=ec98f926ea",
  "js/timber.js?v=ec98f926ea",
  "js/tour.js?v=ec98f926ea",
  "js/trail.js?v=ec98f926ea",
  "js/tunes.js?v=ec98f926ea",
  "js/wildlife.js?v=ec98f926ea",
  "js/window-seat.js?v=ec98f926ea",
  "js/world.js?v=ec98f926ea",
  "js/ahead.js",
  "js/ai.js",
  "js/coach-words.js",
  "js/drills.js",
  "js/finish.js",
  "js/hex.js",
  "js/ladder-set.js",
  "js/ladders.js",
  "js/reasons.js",
  "fonts/pixelify-sans-cyrillic.woff2",
  "fonts/pixelify-sans-latin-ext.woff2",
  "fonts/pixelify-sans-latin.woff2",
  "manifest.webmanifest",
  "brand/apple-touch-icon.png",
  "brand/favicon-16.png",
  "brand/favicon-32.png",
  "brand/icon-192.png",
  "brand/icon-512.png",
  "brand/icon-maskable-512.png",
];
const LIBRARIES = [
  "https://cdn.jsdelivr.net/npm/three@0.180.0/build/three.module.min.js",
];
// stamp: end

const CACHE = `farbank-${VERSION}`;            // the game's own files, one cache per version
const LIBS = 'farbank-libs';                   // CDN files, kept across versions
const LIB_HOSTS = ['cdn.jsdelivr.net', 'unpkg.com', 'www.gstatic.com'];
const SCOPE = new URL('./', self.location).pathname;
const SLOW = 4000;                             // ms to wait for the network before using the saved copy

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await cache.addAll(FILES.map(f => new Request(f, { cache: 'reload' })));
    const libs = await caches.open(LIBS);
    await Promise.all(LIBRARIES.map(url => saveLibrary(libs, url).catch(() => {})));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) if (key.startsWith('farbank-') && key !== CACHE && key !== LIBS) await caches.delete(key);
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin === self.location.origin) {
    if (!url.pathname.startsWith(SCOPE)) return;
    if (req.mode === 'navigate') {
      const path = url.pathname.slice(SCOPE.length);
      if (path === '' || path === 'index.html') event.respondWith(page(req, event));
    } else if (url.searchParams.has('v')) event.respondWith(stamped(req));
    else event.respondWith(fresh(req, event));
  } else if (LIB_HOSTS.includes(url.hostname) && (url.hostname !== 'www.gstatic.com' || url.pathname.startsWith('/firebasejs/'))) {
    event.respondWith(library(req));
  }
});

// Whichever comes first: the network's answer, or after SLOW ms the saved copy (if there is one).
// Offline, the saved copy straight away.
async function networkFirst(net, saved) {
  let timer;
  const late = new Promise(resolve => { timer = setTimeout(resolve, SLOW); });
  try {
    const first = await Promise.race([net, late.then(() => saved)]);
    if (first) return first;
    return await net;                            // slow, and nothing saved: keep waiting
  } catch {
    const copy = await saved;
    if (copy) return copy;
    throw new Error('offline, and no saved copy');
  } finally { clearTimeout(timer); }
}

async function page(req, event) {
  const cache = await caches.open(CACHE);
  const net = fetch(req).then(res => {
    if (res.ok && !res.redirected) event.waitUntil(cache.put('./', res.clone()));
    return res;
  });
  event.waitUntil(net.catch(() => {}));
  return networkFirst(net, cache.match('./'));
}

async function fresh(req, event) {
  const cache = await caches.open(CACHE);
  const net = fetch(req).then(res => {
    if (res.ok) event.waitUntil(cache.put(req, res.clone()));
    return res;
  });
  event.waitUntil(net.catch(() => {}));
  return networkFirst(net, cache.match(req).then(hit => hit || caches.match(req)));
}

async function stamped(req) {
  const cache = await caches.open(CACHE);
  const hit = await cache.match(req) || await caches.match(req);
  if (hit) return hit;
  const res = await fetch(req);
  if (res.ok) await cache.put(req, res.clone());
  return res;
}

async function library(req) {
  const libs = await caches.open(LIBS);
  const hit = await libs.match(req.url);
  if (hit) return hit;
  const res = await fetch(req);
  if (res.ok) await libs.put(req.url, res.clone());
  return res;
}

// Save a CDN file (with CORS, so it can answer the page's own requests), and a script's relative
// imports (three.js loads its core from a second file).
async function saveLibrary(libs, url) {
  const hit = await libs.match(url);
  if (hit) return hit;
  const res = await fetch(url, { mode: 'cors', credentials: 'omit' });
  if (!res.ok) return null;
  await libs.put(url, res.clone());
  const type = res.headers.get('content-type') || '';
  if (/javascript/.test(type) || url.endsWith('.js')) {
    const more = [...(await res.clone().text()).matchAll(/(?:\bfrom|\bimport)\s*["'](\.{1,2}\/[^"']+)["']/g)].map(m => new URL(m[1], url).href);
    await Promise.all(more.map(f => saveLibrary(libs, f).catch(() => {})));
  }
  return res;
}
