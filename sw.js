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
const VERSION = 'c4feb7f8ba';
const FILES = [
  "./",
  "style.css?v=c4feb7f8ba",
  "js/ahead.js?v=c4feb7f8ba",
  "js/ai-worker.js?v=c4feb7f8ba",
  "js/ai.js?v=c4feb7f8ba",
  "js/analysis.js?v=c4feb7f8ba",
  "js/audio.js?v=c4feb7f8ba",
  "js/birds.js?v=c4feb7f8ba",
  "js/board.js?v=c4feb7f8ba",
  "js/bow.js?v=c4feb7f8ba",
  "js/brain.js?v=c4feb7f8ba",
  "js/characters.js?v=c4feb7f8ba",
  "js/coach-weights.js?v=c4feb7f8ba",
  "js/coach-words.js?v=c4feb7f8ba",
  "js/coach.js?v=c4feb7f8ba",
  "js/controls.js?v=c4feb7f8ba",
  "js/cranes.js?v=c4feb7f8ba",
  "js/drills.js?v=c4feb7f8ba",
  "js/fauna.js?v=c4feb7f8ba",
  "js/finish.js?v=c4feb7f8ba",
  "js/firebase-config.js?v=c4feb7f8ba",
  "js/firebase-room.js?v=c4feb7f8ba",
  "js/fx.js?v=c4feb7f8ba",
  "js/geo.js?v=c4feb7f8ba",
  "js/gorge.js?v=c4feb7f8ba",
  "js/growth.js?v=c4feb7f8ba",
  "js/hex.js?v=c4feb7f8ba",
  "js/hurry.js?v=c4feb7f8ba",
  "js/judge-weights.js?v=c4feb7f8ba",
  "js/judge.js?v=c4feb7f8ba",
  "js/keeper.js?v=c4feb7f8ba",
  "js/ladder-set.js?v=c4feb7f8ba",
  "js/ladders.js?v=c4feb7f8ba",
  "js/levels.js?v=c4feb7f8ba",
  "js/main.js?v=c4feb7f8ba",
  "js/marks.js?v=c4feb7f8ba",
  "js/music.js?v=c4feb7f8ba",
  "js/netplay.js?v=c4feb7f8ba",
  "js/online.js?v=c4feb7f8ba",
  "js/orders.js?v=c4feb7f8ba",
  "js/pebble.js?v=c4feb7f8ba",
  "js/pixel.js?v=c4feb7f8ba",
  "js/props.js?v=c4feb7f8ba",
  "js/puzzle-worker.js?v=c4feb7f8ba",
  "js/puzzles.js?v=c4feb7f8ba",
  "js/raise.js?v=c4feb7f8ba",
  "js/reasons.js?v=c4feb7f8ba",
  "js/record.js?v=c4feb7f8ba",
  "js/reedplan.js?v=c4feb7f8ba",
  "js/reeds.js?v=c4feb7f8ba",
  "js/runners.js?v=c4feb7f8ba",
  "js/safely.js?v=c4feb7f8ba",
  "js/score.js?v=c4feb7f8ba",
  "js/setter.js?v=c4feb7f8ba",
  "js/sightings.js?v=c4feb7f8ba",
  "js/solve.js?v=c4feb7f8ba",
  "js/sprites.js?v=c4feb7f8ba",
  "js/stage.js?v=c4feb7f8ba",
  "js/strings.js?v=c4feb7f8ba",
  "js/structures.js?v=c4feb7f8ba",
  "js/taps.js?v=c4feb7f8ba",
  "js/textures.js?v=c4feb7f8ba",
  "js/three.js?v=c4feb7f8ba",
  "js/timber.js?v=c4feb7f8ba",
  "js/trail.js?v=c4feb7f8ba",
  "js/tunes.js?v=c4feb7f8ba",
  "js/wildlife.js?v=c4feb7f8ba",
  "js/world.js?v=c4feb7f8ba",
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
