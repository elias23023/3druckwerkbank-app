// A small server for the other browsers (scripts/webkit): it hands out a finished build and puts one script in front of the
// app, because WebKit and Firefox cannot be told to stand the clock still or to answer the weather for us.
//   const s = await serveBuild('<folder of the build>'); s.set({ zeit: 'tag', ton: 'hell' }); … s.base … s.close()
// The script it puts in front: a clock that stands still, the made-up weather of scripts/wasser/lib.mjs, the notes in
// localStorage, and window.__fehler, which collects what goes wrong from the first line on.
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
import { wetterJson, zeitOf } from '../wasser/lib.mjs';

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webp': 'image/webp', '.avif': 'image/avif', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.woff2': 'font/woff2', '.mp4': 'video/mp4', '.webmanifest': 'application/manifest+json' };
const START = { zeit: 'tag', wetter: 'klar', ton: '', leer: false, sw: false, erst: false };

/** What runs before the app does. Everything it needs comes as text: this function travels into the page. */
function before({ t0, weather, ton, leer, sw, erst }) {
  const w = window; const log = w.__fehler = [];
  const note = (kind, x) => { const text = kind + ': ' + (x && x.stack ? x.message + ' | ' + String(x.stack).split('\n')[0] : String(x)); if (log.length < 40) log.push(text.slice(0, 400)); };
  w.addEventListener('error', (e) => { if (e.target && e.target !== w) note('laden', (e.target.currentSrc || e.target.src || e.target.href || e.target.tagName)); else note('fehler', e.error || e.message); }, true);
  w.addEventListener('unhandledrejection', (e) => note('promise', e.reason));
  for (const k of ['error', 'warn']) { const old = console[k]; console[k] = (...a) => { note(k, a.map((x) => (x && x.message) || x).join(' ')); old.apply(console, a); }; }
  if (t0) {
    const Real = Date; class Still extends Real { constructor(...a) { if (a.length) super(...a); else super(t0); } static now() { return t0; } }
    w.Date = Still;
  }
  const real = w.fetch.bind(w);
  w.fetch = (u, o) => { const a = String((u && u.url) || u); if (!/open-meteo\.com/.test(a)) return real(u, o); if (/geocoding/.test(a) || !weather) return Promise.reject(new TypeError('Load failed')); return Promise.resolve(new Response(weather, { headers: { 'content-type': 'application/json' } })); };
  try {
    if (!erst) localStorage.setItem('3druckwerkbank:willkommen', '1');
    if (leer) localStorage.setItem('3druckwerkbank:bereich', 'echt');
    if (ton) { const k = leer ? '3druckwerkbank:echt:v1' : '3druckwerkbank:v1', j = JSON.parse(localStorage.getItem(k) || 'null'); if (j && j.state && j.state.settings) { j.state.settings.theme = ton; localStorage.setItem(k, JSON.stringify(j)); } }
  } catch (e) { note('speicher', e); }
  if (!sw && 'serviceWorker' in navigator) navigator.serviceWorker.register = () => Promise.reject(new Error('off in this check'));
}

export async function serveBuild(folder, port = 0) {
  const root = path.resolve(folder); if (!fs.existsSync(path.join(root, 'index.html'))) throw new Error(`no build in ${root} (npx vite build --outDir <folder>)`);
  let now = { ...START }; const asked = [];
  const page = () => {
    const t0 = now.zeit ? zeitOf(now.zeit) : 0;
    const conf = { ...now, t0, weather: now.wetter === 'aus' ? '' : JSON.stringify(wetterJson(new Date(t0 || Date.now()), now.wetter)) };
    return fs.readFileSync(path.join(root, 'index.html'), 'utf8').replace('<head>', () => `<head><script>(${before})(${JSON.stringify(conf).replaceAll('<', '\\u003c')})</script>`);
  };
  const server = http.createServer((q, r) => {
    const url = decodeURIComponent(q.url.split('?')[0]); asked.push(url);
    if (url.startsWith('/api/')) { r.writeHead(404, { 'Content-Type': 'application/json' }); r.end('{}'); return; }
    if (url === '/rahmen.html') { r.writeHead(200, { 'Content-Type': TYPES['.html'] }); r.end('<!doctype html><title>Rahmen</title><style>body{margin:0;background:#fff;overflow:hidden}iframe{border:0;display:block}</style><iframe></iframe>'); return; }   // a phone inside a desktop window (treiber.mjs)
    const f = path.join(root, path.normalize(url)); const known = f.startsWith(root + path.sep) && fs.existsSync(f) && !fs.statSync(f).isDirectory();
    if (!known && /\.\w{2,5}$/.test(url)) { r.writeHead(404); r.end(); return; }   // as the real server does: never the start page for a missing file
    if (!known || url === '/index.html') { r.writeHead(200, { 'Content-Type': TYPES['.html'], 'Cache-Control': 'no-store' }); r.end(page()); return; }
    const n = fs.statSync(f).size, h = { 'Content-Type': TYPES[path.extname(f)] ?? 'application/octet-stream', 'Accept-Ranges': 'bytes' };
    const m = /bytes=(\d+)-(\d*)/.exec(q.headers.range ?? '');   // Safari plays a film only from a server that answers ranges
    if (m) { const a = +m[1], e = Math.min(m[2] ? +m[2] : n - 1, n - 1); r.writeHead(206, { ...h, 'Content-Range': `bytes ${a}-${e}/${n}`, 'Content-Length': e - a + 1 }); fs.createReadStream(f, { start: a, end: e }).pipe(r); }
    else { r.writeHead(200, { ...h, 'Content-Length': n }); fs.createReadStream(f).pipe(r); }
  });
  await new Promise((ok, no) => { server.once('error', no); server.listen(port, '127.0.0.1', ok); });
  return { base: `http://127.0.0.1:${server.address().port}`, asked, set: (x) => { now = { ...START, ...x }; }, close: () => new Promise((ok) => { server.closeAllConnections(); server.close(ok); }) };
}
