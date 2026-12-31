// Service worker of 3Druckwerkbank (hand-written, no Workbox). See docs/PWA.md.
// The three placeholders are filled in by the build (pwaBuild in vite.config.ts); the file in public/ is only the template.
const BUILD = '__WB_BUILD__';        // id of this build: part of the cache name, so every build has its own shell
const IMG_VERSION = '__WB_IMG__';    // ASSET_VERSION from src/scene/Island.tsx: a new version empties the image cache
const PRECACHE = ['__WB_FILES__'];   // '/', script, stylesheet, fonts (woff2), manifest
const SHELL = `wb-shell-${BUILD}`;
const IMAGES = `wb-img-${IMG_VERSION}`;
const IMAGES_MAX = 120;              // images are cached as they are used, never all in advance (public/img has about 30 MB)
const NAV_TIMEOUT = 3500;            // ms to wait for the network before an installed app starts from the cache
// Private pictures of the signed-in account (/api/files/<id>). The name carries no build: the store stays when a new build takes over.
// The page makes and deletes it (src/lib/pwa.ts): once the server has named the signed-in account, the page notes it in the entry
// FILES_OWNER, and it deletes the whole store whenever the account leaves. The worker only fills a store that carries this entry.
const FILES = 'wb-files-1';          // a new format gets a new number
const FILES_OWNER = '/wb-files-owner';
const FILES_MAX = 120;               // entries; the ones used least recently leave first
const FILES_MAX_BYTES = 4 * 1024 * 1024; // one picture (photos are stored with at most 2000 px, far below this)
const FILE_PATH = /^\/api\/files\/[a-f0-9]{32}$/;
const FILE_TYPE = /^image\/(jpeg|png|gif|webp|avif)\s*(;|$)/i;
const shellPaths = new Set(PRECACHE);

/**
 * Loads the files of this build into its cache, and checks every answer first: the server answers a missing file with the
 * page (200, text/html), and while a deploy is half done, or an old sw.js comes from an intermediate cache, the page may
 * belong to another build. One wrong answer and nothing is stored: the install fails, the old worker stays, the browser
 * tries again at a later check.
 */
async function precache() {
  const answers = await Promise.all(PRECACHE.map(async (path) => {
    // hashed files may come from the browser's HTTP cache (one year, immutable); the page and the manifest from the server
    const res = await fetch(path, { cache: path.startsWith('/assets/') ? 'default' : 'reload' });
    const html = (res.headers.get('content-type') ?? '').startsWith('text/html');
    if (!res.ok || res.redirected || res.type !== 'basic' || html !== (path === '/')) throw new Error(`${path}: ${res.status} ${res.headers.get('content-type')}`);
    if (path === '/') {
      const refs = [...(await res.clone().text()).matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g)].map((m) => m[1]);
      if (!refs.length || !refs.every((f) => shellPaths.has(f))) throw new Error(`/ belongs to another build`);
    }
    return [path, res];
  }));
  const cache = await caches.open(SHELL);
  await Promise.all(answers.map(([path, res]) => cache.put(path, res)));
}

self.addEventListener('install', (event) => {
  event.waitUntil(precache());
  // no skipWaiting here: a running app keeps its build until the page asks for the change (src/lib/pwa.ts)
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) if (key.startsWith('wb-') && key !== SHELL && key !== IMAGES && key !== FILES) await caches.delete(key);
    await self.clients.claim();
  })());
});

self.addEventListener('message', (event) => {
  if (event.data === 'wb-skip-waiting') void self.skipWaiting();
  if (event.data === 'wb-info') event.ports[0]?.postMessage({ build: BUILD, files: PRECACHE });
  // the page has deleted the store of private pictures (the account left): an answer still on its way is not stored any more
  if (event.data === 'wb-files-clear') { filesGen += 1; touchedFiles.clear(); }
});

const fromShell = async (path) => (await caches.open(SHELL)).match(path);

/** The page itself: network first, so a new build arrives at the next start; the cached shell only without network, when the server fails (5xx) or has no page (404, only while index.html is missing). */
async function navigate(request) {
  const ctrl = new AbortController(); const timer = setTimeout(() => ctrl.abort(), NAV_TIMEOUT);
  try {
    const res = await fetch(request, { signal: ctrl.signal });
    if (res.status < 500 && res.status !== 404) return res;
  } catch { /* offline or too slow */ } finally { clearTimeout(timer); }
  return (await fromShell('/')) ?? fetch(request);
}

/** After a page load: if the shell cache was emptied while this worker stayed (DevTools, a cleaning tool), fill it again. */
const refill = async () => { if (!(await fromShell('/'))) await precache().catch(() => {}); };

// When offline, use only cached public images of this scene and version. Keep lighting before size.
// Never cache a substitute under the requested name. The next online load must get the original.
const MAIN_ISLAND = /^\/img\/insel-(heute|projekte|druck|material|wetter|archiv)(-nacht)?-(256|420|640|840|1254|2048)\.webp$/;   // the widths of src/lib/inselbild.ts (BREITEN_HAUPT)
const PHONE_SCENE = /^\/img\/seite-(start|heute|projekte|innen|druck|material|wetter|archiv)(-nacht)?-(540|830|1290)\.webp$/;
const SKY = /^\/img\/landschaft-wolken-(fruehling|sommer|herbst|winter)-(daemmerung|morgen|mittag|abend|blau|nacht|regen)-(1280|1672|2560|3840)\.(avif|webp)$/;
async function cachedScene(cache, url) {
  if (url.search !== '?v=' + IMG_VERSION) return;
  const sky = SKY.exec(url.pathname);
  if (sky) {
    // Keep season and decoder format. Among equal phases, prefer the nearest available size.
    const [, season, phase, width, format] = sky;
    const candidates = [];
    for (const key of await cache.keys()) {
      const file = new URL(key.url);
      if (file.origin !== url.origin || file.search !== url.search) continue;
      const entry = SKY.exec(file.pathname);
      if (entry && entry[1] === season && entry[4] === format) {
        const score = (entry[2] === phase ? 0 : 4096) + Math.abs(entry[3] - width);
        candidates.push({ key, score });
      }
    }
    const best = candidates.sort((a, b) => a.score - b.score)[0];
    return best && cache.match(best.key);
  }
  const phone = PHONE_SCENE.exec(url.pathname);
  const parts = phone || MAIN_ISLAND.exec(url.pathname);
  if (!parts) return;
  const [, world, night = '', width] = parts;
  const prefix = phone ? 'seite' : 'insel';
  const sizes = (phone ? [540, 830, 1290] : [256, 420, 640, 840, 1254, 2048]).sort((a, b) => Math.abs(a - width) - Math.abs(b - width));
  for (const light of [night, night ? '' : '-nacht']) {
    for (const size of sizes) {
      if (light === night && size === Number(width)) continue;
      const hit = await cache.match(`/img/${prefix}-${world}${light}-${size}.webp${url.search}`);
      if (hit) return hit;
    }
  }
}

/** Pictures: cache first (the address carries the version), stored on first use; a hit moves to the end once per worker run, so the entries used least recently leave first. */
const touched = new Set();
async function image(request, url) {
  const cache = await caches.open(IMAGES);
  const hit = await cache.match(request);
  if (hit) {
    if (!touched.has(request.url)) { touched.add(request.url); void cache.put(request, hit.clone()).catch(() => {}); }
    return hit;
  }
  let res;
  try { res = await fetch(request); }
  catch (error) {
    const spare = await cachedScene(cache, url);
    if (spare) return spare;
    throw error;
  }
  const type = res.headers.get('content-type') ?? '';
  // .avif: older servers send application/octet-stream for it
  // A picture of another version than this build's is shown and not kept: the names stay when the pictures change, so right after a
  // deploy a window still open asks with its old version and gets the new picture. The server says 'no-store' in that case.
  const mine = (url.searchParams.get('v') ?? IMG_VERSION) === IMG_VERSION && !/no-store/i.test(res.headers.get('cache-control') ?? '');
  if (mine && res.ok && res.type === 'basic' && !res.redirected && (type.startsWith('image/') || (type === 'application/octet-stream' && url.pathname.endsWith('.avif')))) {
    touched.add(request.url);
    void cache.put(request, res.clone()).then(async () => { const keys = await cache.keys(); for (const k of keys.slice(0, Math.max(0, keys.length - IMAGES_MAX))) await cache.delete(k); }).catch(() => {});
  }
  return res;
}

/**
 * Private pictures (/api/files/<32 hex>, asked for by an <img>): cache first, stored on first use, so a photo that was seen once
 * also shows without a connection. Stored is only a complete answer of our own server with a picture type, at most FILES_MAX_BYTES,
 * and only into a store in which the page has noted the account (FILES_OWNER).
 * The store is keyed by the address alone and the worker knows no account; the page deletes the store whenever the account leaves.
 * Everything below works on the one handle opened at the start: if the page deletes the store meanwhile, the handle still points
 * to the deleted store, and whatever is written through it is gone with it. `filesGen` is a second guard for the same case.
 * `keep` holds the worker alive until the picture is written.
 * The network is asked past the browser's HTTP cache ('no-store'): the server lets browsers keep these answers for a year, and a
 * copy from there would come back after a sign-out, look like a fresh answer and be stored again.
 */
let filesGen = 0;                    // rises when the page says it has deleted the store
const touchedFiles = new Set();
async function file(request, path, keep) {
  const network = () => fetch(request, { cache: 'no-store' });
  if (!(await caches.has(FILES))) return network(); // nobody signed in, or the page has not checked the account yet
  const gen = filesGen;
  const cache = await caches.open(FILES);
  const hit = await cache.match(path);
  if (hit) {
    // a hit moves to the end once per worker run, as in image()
    if (!touchedFiles.has(path)) { touchedFiles.add(path); keep(cache.put(path, hit.clone()).then(() => (gen === filesGen ? undefined : cache.delete(path))).catch(() => {})); }
    return hit;
  }
  const noted = !!(await cache.match(FILES_OWNER));
  const res = await network();
  const length = res.headers.get('content-length');
  if (!noted || gen !== filesGen || res.status !== 200 || res.type !== 'basic' || res.redirected || !FILE_TYPE.test(res.headers.get('content-type') ?? '')) return res;
  if (length !== null && !(Number(length) > 0 && Number(length) <= FILES_MAX_BYTES)) return res; // too large: not read a second time
  const copy = res.clone();
  keep((async () => {
    const body = await copy.blob(); // measured, in case the length is missing on the way (a proxy may drop it)
    if (body.size < 1 || body.size > FILES_MAX_BYTES || gen !== filesGen) return;
    const headers = { 'Content-Length': String(body.size) };
    for (const h of ['content-type', 'content-disposition', 'content-security-policy', 'x-content-type-options']) { const v = res.headers.get(h); if (v) headers[h] = v; }
    touchedFiles.add(path);
    await cache.put(path, new Response(body, { status: 200, headers }));
    if (gen !== filesGen) { await cache.delete(path); return; }
    const keys = (await cache.keys()).filter((k) => FILE_PATH.test(new URL(k.url).pathname)); // not the note of the account
    for (const k of keys.slice(0, Math.max(0, keys.length - FILES_MAX))) await cache.delete(k);
  })().catch(() => {}));
  return res;
}
const forget = async (path) => { touchedFiles.delete(path); if (await caches.has(FILES)) await (await caches.open(FILES)).delete(path); };

self.addEventListener('fetch', (event) => {
  const req = event.request;
  const url = new URL(req.url);
  if (req.method !== 'GET') {
    // a file that is deleted on the server also leaves the store of private pictures; the request itself goes on untouched
    const gone = req.method === 'POST' && url.origin === self.location.origin ? /^(\/api\/files\/[a-f0-9]{32})\/delete$/.exec(url.pathname) : null;
    if (gone) event.waitUntil(forget(gone[1]).catch(() => {}));
    return;
  }
  // Never touched (no respondWith, the browser handles them as if there were no service worker):
  // other origins (Open-Meteo, Google sign-in) and everything below /api/ (account, sync, live channel, downloads),
  // with one exception: a private picture asked for by an <img> (see file()).
  if (url.origin !== self.location.origin) return;
  if (url.pathname === '/api' || url.pathname.startsWith('/api/')) {
    if (req.destination === 'image' && url.search === '' && !req.headers.has('range') && FILE_PATH.test(url.pathname)) event.respondWith(file(req, url.pathname, (work) => { try { event.waitUntil(work); } catch { /* the work goes on without it */ } })); // the worker stays until the picture is stored
    return;
  }
  if (req.mode === 'navigate') { const res = navigate(req); event.respondWith(res); event.waitUntil(res.then(refill, () => {})); return; }
  if (url.pathname.startsWith('/img/')) { event.respondWith(image(req, url)); return; }
  // files of this build (hash in the name) and the other shell files: cache first
  if (shellPaths.has(url.pathname)) event.respondWith(fromShell(url.pathname).then((hit) => hit ?? fetch(req)));
  // anything else (older hashed files, icons, screenshots, …) goes to the network untouched
});
