// FarBank's service worker. It keeps a copy of the game on the device, so the installed app (or a
// bookmarked visit) opens without a connection, and it stays out of the way when there is one.
// It is registered from GitHub Pages and similar hosting only: never inside Claude, and on
// localhost only with ?sw in the address (see registerOffline in js/main.js).
//
// - The page, and files without a version stamp: the network first; the saved copy when offline
//   or when the network is slow.
// - Files carrying the version stamp (?v=…): the saved copy first. A new version is a new address.
// - three.js, the font and the Firebase SDK, from their CDNs: the saved copy first (their addresses
//   carry their versions); the font's style sheet is refreshed behind the scenes.
// - Everything else, such as Firebase's live connection for online play: straight to the network.
//
// `npm run stamp` writes the block below: the version, the game's files and the CDN files to save.

// stamp: begin
const VERSION = 'c577dba4a9';
const FILES = [
  "./",
  "style.css?v=c577dba4a9",
  "js/ai-worker.js?v=c577dba4a9",
  "js/ai.js?v=c577dba4a9",
  "js/analysis.js?v=c577dba4a9",
  "js/audio.js?v=c577dba4a9",
  "js/board.js?v=c577dba4a9",
  "js/brain.js?v=c577dba4a9",
  "js/characters.js?v=c577dba4a9",
  "js/coach.js?v=c577dba4a9",
  "js/cranes.js?v=c577dba4a9",
  "js/firebase-config.js?v=c577dba4a9",
  "js/firebase-room.js?v=c577dba4a9",
  "js/fx.js?v=c577dba4a9",
  "js/geo.js?v=c577dba4a9",
  "js/hex.js?v=c577dba4a9",
  "js/main.js?v=c577dba4a9",
  "js/netplay.js?v=c577dba4a9",
  "js/online.js?v=c577dba4a9",
  "js/pixel.js?v=c577dba4a9",
  "js/props.js?v=c577dba4a9",
  "js/reasons.js?v=c577dba4a9",
  "js/sprites.js?v=c577dba4a9",
  "js/stage.js?v=c577dba4a9",
  "js/structures.js?v=c577dba4a9",
  "js/textures.js?v=c577dba4a9",
  "js/three.js?v=c577dba4a9",
  "js/timber.js?v=c577dba4a9",
  "js/wildlife.js?v=c577dba4a9",
  "js/world.js?v=c577dba4a9",
  "js/hex.js",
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
  "https://fonts.googleapis.com/css2?family=Pixelify+Sans:wght@400;500;600;700&display=swap",
];
// stamp: end

const CACHE = `farbank-${VERSION}`;            // the game's own files, one cache per version
const LIBS = 'farbank-libs';                   // CDN files, kept across versions
const LIB_HOSTS = ['cdn.jsdelivr.net', 'unpkg.com', 'fonts.googleapis.com', 'fonts.gstatic.com', 'www.gstatic.com'];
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
    event.respondWith(library(req, url, event));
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

async function library(req, url, event) {
  const libs = await caches.open(LIBS);
  const hit = await libs.match(req.url);
  if (url.hostname === 'fonts.googleapis.com') {
    // the style sheet names the font files, and those names can change: answer from the copy, refresh it
    const net = saveLibrary(libs, req.url, { again: true });
    if (hit) { event.waitUntil(net.catch(() => {})); return hit; }
    return net.then(res => res || fetch(req));
  }
  if (hit) return hit;
  const res = await fetch(req);
  if (res.ok) await libs.put(req.url, res.clone());
  return res;
}

// Save a CDN file (with CORS, so it can answer the page's own requests), and what it brings in:
// a script's relative imports (three.js loads its core from a second file), a font style sheet's fonts.
async function saveLibrary(libs, url, { again = false } = {}) {
  if (!again) { const hit = await libs.match(url); if (hit) return hit; }
  const res = await fetch(url, { mode: 'cors', credentials: 'omit' });
  if (!res.ok) return null;
  await libs.put(url, res.clone());
  const type = res.headers.get('content-type') || '', text = () => res.clone().text();
  let more = [];
  if (new URL(url).hostname === 'fonts.googleapis.com') {
    more = [...(await text()).matchAll(/url\((https:\/\/fonts\.gstatic\.com\/[^)'"]+)\)/g)].map(m => m[1]);
  } else if (/javascript/.test(type) || url.endsWith('.js')) {
    more = [...(await text()).matchAll(/(?:\bfrom|\bimport)\s*["'](\.{1,2}\/[^"']+)["']/g)].map(m => new URL(m[1], url).href);
  }
  await Promise.all(more.map(f => saveLibrary(libs, f).catch(() => {})));
  return res;
}
