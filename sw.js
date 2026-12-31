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
const VERSION = '34e7a1d1e7';
const FILES = [
  "./",
  "style.css?v=34e7a1d1e7",
  "js/ahead.js?v=34e7a1d1e7",
  "js/ai-worker.js?v=34e7a1d1e7",
  "js/ai.js?v=34e7a1d1e7",
  "js/analysis.js?v=34e7a1d1e7",
  "js/audio.js?v=34e7a1d1e7",
  "js/birds.js?v=34e7a1d1e7",
  "js/board.js?v=34e7a1d1e7",
  "js/book.js?v=34e7a1d1e7",
  "js/bow.js?v=34e7a1d1e7",
  "js/brain.js?v=34e7a1d1e7",
  "js/builder-face.js?v=34e7a1d1e7",
  "js/builder-life.js?v=34e7a1d1e7",
  "js/characters.js?v=34e7a1d1e7",
  "js/coach-face.js?v=34e7a1d1e7",
  "js/coach-voice.js?v=34e7a1d1e7",
  "js/coach-weights.js?v=34e7a1d1e7",
  "js/coach-words.js?v=34e7a1d1e7",
  "js/coach.js?v=34e7a1d1e7",
  "js/controls.js?v=34e7a1d1e7",
  "js/cranes.js?v=34e7a1d1e7",
  "js/drills.js?v=34e7a1d1e7",
  "js/fauna.js?v=34e7a1d1e7",
  "js/finish.js?v=34e7a1d1e7",
  "js/firebase-config.js?v=34e7a1d1e7",
  "js/firebase-room.js?v=34e7a1d1e7",
  "js/fork.js?v=34e7a1d1e7",
  "js/fx.js?v=34e7a1d1e7",
  "js/geo.js?v=34e7a1d1e7",
  "js/gorge.js?v=34e7a1d1e7",
  "js/growth.js?v=34e7a1d1e7",
  "js/hex.js?v=34e7a1d1e7",
  "js/hurry.js?v=34e7a1d1e7",
  "js/invite.js?v=34e7a1d1e7",
  "js/judge-weights.js?v=34e7a1d1e7",
  "js/judge.js?v=34e7a1d1e7",
  "js/keeper.js?v=34e7a1d1e7",
  "js/ladder-set.js?v=34e7a1d1e7",
  "js/ladders.js?v=34e7a1d1e7",
  "js/levels.js?v=34e7a1d1e7",
  "js/main.js?v=34e7a1d1e7",
  "js/marks.js?v=34e7a1d1e7",
  "js/music.js?v=34e7a1d1e7",
  "js/named.js?v=34e7a1d1e7",
  "js/netplay.js?v=34e7a1d1e7",
  "js/notebook-words.js?v=34e7a1d1e7",
  "js/notebook.js?v=34e7a1d1e7",
  "js/online.js?v=34e7a1d1e7",
  "js/orders.js?v=34e7a1d1e7",
  "js/paper.js?v=34e7a1d1e7",
  "js/pebble.js?v=34e7a1d1e7",
  "js/pixel.js?v=34e7a1d1e7",
  "js/postcard.js?v=34e7a1d1e7",
  "js/props.js?v=34e7a1d1e7",
  "js/puzzle-worker.js?v=34e7a1d1e7",
  "js/puzzles.js?v=34e7a1d1e7",
  "js/raise.js?v=34e7a1d1e7",
  "js/reasons.js?v=34e7a1d1e7",
  "js/record.js?v=34e7a1d1e7",
  "js/reedplan.js?v=34e7a1d1e7",
  "js/reeds.js?v=34e7a1d1e7",
  "js/ring.js?v=34e7a1d1e7",
  "js/runners.js?v=34e7a1d1e7",
  "js/safely.js?v=34e7a1d1e7",
  "js/score.js?v=34e7a1d1e7",
  "js/setter.js?v=34e7a1d1e7",
  "js/sightings.js?v=34e7a1d1e7",
  "js/sketch-set.js?v=34e7a1d1e7",
  "js/solve.js?v=34e7a1d1e7",
  "js/spot.js?v=34e7a1d1e7",
  "js/sprites.js?v=34e7a1d1e7",
  "js/stage.js?v=34e7a1d1e7",
  "js/stock-set.js?v=34e7a1d1e7",
  "js/stock.js?v=34e7a1d1e7",
  "js/strings.js?v=34e7a1d1e7",
  "js/structures.js?v=34e7a1d1e7",
  "js/taps.js?v=34e7a1d1e7",
  "js/telling.js?v=34e7a1d1e7",
  "js/textures.js?v=34e7a1d1e7",
  "js/three.js?v=34e7a1d1e7",
  "js/timber.js?v=34e7a1d1e7",
  "js/tour.js?v=34e7a1d1e7",
  "js/trail.js?v=34e7a1d1e7",
  "js/tunes.js?v=34e7a1d1e7",
  "js/wildlife.js?v=34e7a1d1e7",
  "js/window-seat.js?v=34e7a1d1e7",
  "js/world.js?v=34e7a1d1e7",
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
