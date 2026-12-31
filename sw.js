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
const VERSION = '5cea366fab';
const FILES = [
  "./",
  "style.css?v=5cea366fab",
  "js/ahead.js?v=5cea366fab",
  "js/ai-worker.js?v=5cea366fab",
  "js/ai.js?v=5cea366fab",
  "js/analysis.js?v=5cea366fab",
  "js/audio.js?v=5cea366fab",
  "js/birds.js?v=5cea366fab",
  "js/board.js?v=5cea366fab",
  "js/book.js?v=5cea366fab",
  "js/bow.js?v=5cea366fab",
  "js/brain.js?v=5cea366fab",
  "js/builder-face.js?v=5cea366fab",
  "js/builder-life.js?v=5cea366fab",
  "js/characters.js?v=5cea366fab",
  "js/coach-face.js?v=5cea366fab",
  "js/coach-voice.js?v=5cea366fab",
  "js/coach-weights.js?v=5cea366fab",
  "js/coach-words.js?v=5cea366fab",
  "js/coach.js?v=5cea366fab",
  "js/controls.js?v=5cea366fab",
  "js/cranes.js?v=5cea366fab",
  "js/drills.js?v=5cea366fab",
  "js/fauna.js?v=5cea366fab",
  "js/finish.js?v=5cea366fab",
  "js/firebase-config.js?v=5cea366fab",
  "js/firebase-room.js?v=5cea366fab",
  "js/fork.js?v=5cea366fab",
  "js/fx.js?v=5cea366fab",
  "js/geo.js?v=5cea366fab",
  "js/gorge.js?v=5cea366fab",
  "js/growth.js?v=5cea366fab",
  "js/hex.js?v=5cea366fab",
  "js/hurry.js?v=5cea366fab",
  "js/invite.js?v=5cea366fab",
  "js/judge-weights.js?v=5cea366fab",
  "js/judge.js?v=5cea366fab",
  "js/keeper.js?v=5cea366fab",
  "js/ladder-set.js?v=5cea366fab",
  "js/ladders.js?v=5cea366fab",
  "js/levels.js?v=5cea366fab",
  "js/main.js?v=5cea366fab",
  "js/marks.js?v=5cea366fab",
  "js/music.js?v=5cea366fab",
  "js/named.js?v=5cea366fab",
  "js/netplay.js?v=5cea366fab",
  "js/notebook-words.js?v=5cea366fab",
  "js/notebook.js?v=5cea366fab",
  "js/online.js?v=5cea366fab",
  "js/orders.js?v=5cea366fab",
  "js/paper.js?v=5cea366fab",
  "js/pebble.js?v=5cea366fab",
  "js/pixel.js?v=5cea366fab",
  "js/postcard.js?v=5cea366fab",
  "js/props.js?v=5cea366fab",
  "js/puzzle-worker.js?v=5cea366fab",
  "js/puzzles.js?v=5cea366fab",
  "js/raise.js?v=5cea366fab",
  "js/reasons.js?v=5cea366fab",
  "js/record.js?v=5cea366fab",
  "js/reedplan.js?v=5cea366fab",
  "js/reeds.js?v=5cea366fab",
  "js/ring.js?v=5cea366fab",
  "js/runners.js?v=5cea366fab",
  "js/safely.js?v=5cea366fab",
  "js/score.js?v=5cea366fab",
  "js/setter.js?v=5cea366fab",
  "js/sightings.js?v=5cea366fab",
  "js/sketch-set.js?v=5cea366fab",
  "js/solve.js?v=5cea366fab",
  "js/spot.js?v=5cea366fab",
  "js/sprites.js?v=5cea366fab",
  "js/stage.js?v=5cea366fab",
  "js/stock-set.js?v=5cea366fab",
  "js/stock.js?v=5cea366fab",
  "js/strings.js?v=5cea366fab",
  "js/structures.js?v=5cea366fab",
  "js/taps.js?v=5cea366fab",
  "js/telling.js?v=5cea366fab",
  "js/textures.js?v=5cea366fab",
  "js/three.js?v=5cea366fab",
  "js/timber.js?v=5cea366fab",
  "js/tour.js?v=5cea366fab",
  "js/trail.js?v=5cea366fab",
  "js/tunes.js?v=5cea366fab",
  "js/wildlife.js?v=5cea366fab",
  "js/window-seat.js?v=5cea366fab",
  "js/world.js?v=5cea366fab",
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
