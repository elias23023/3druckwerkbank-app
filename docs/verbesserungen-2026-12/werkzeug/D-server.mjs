// Small static server of auditor D. Serves a BUILT copy of the app (read-only) on a port of its own.
//   node server.mjs --root <dir> --port 4401 [--mode prod|preview] [--enc br|gzip|none] [--log <file.jsonl>]
// mode prod     headers as server/index.js sends them (express.static + setHeaders, line 467-474):
//               .js .css .avif .webp .woff .woff2 (not sw.js) -> public, max-age=31536000, immutable; everything else -> no-cache;
//               a missing file below /assets /img /icons -> 404 text/plain; any other path -> index.html (no-cache)
// mode preview  as "vite preview" (sirv dev): every file Cache-Control: no-cache + ETag, any unknown path -> index.html
// enc           what the wire carries for text files: br (what a CDN sends), gzip (what vite preview sends), none (what Express alone sends)
// Control (only for the tests):  GET /__d/root?dir=<abs>   switch the folder     GET /__d/log[?clear=1]   the request log
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import zlib from 'node:zlib';
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
let root = path.resolve(arg('root', '.'));
const port = +arg('port', 4401), mode = arg('mode', 'prod'), enc = arg('enc', 'br'), logFile = arg('log', '');
// --inject <file.js>: the script is put inline at the top of <head> of the page (the app's clock and a made-up weather answer for tools that cannot set them, e.g. Lighthouse)
const inject = arg('inject', '') ? fs.readFileSync(arg('inject'), 'utf8') : '';
const MIME = { html: 'text/html; charset=UTF-8', js: 'application/javascript', mjs: 'application/javascript', css: 'text/css; charset=UTF-8', json: 'application/json', webmanifest: 'application/manifest+json', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', avif: 'image/avif', svg: 'image/svg+xml', woff: 'font/woff', woff2: 'font/woff2', mp4: 'video/mp4', ico: 'image/x-icon', txt: 'text/plain; charset=UTF-8', map: 'application/json', php: 'application/x-httpd-php' };
const TEXT = /\.(html|js|mjs|css|json|webmanifest|svg|txt|map)$/;
const LONG = 'public, max-age=31536000, immutable', SHORT = 'no-cache';
const packed = new Map();   // file|mtime|enc -> Buffer
const pack = (file, st, how) => { const k = `${file}|${st.mtimeMs}|${how}`; let b = packed.get(k); if (!b) { const raw = fs.readFileSync(file); b = how === 'br' ? zlib.brotliCompressSync(raw, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 5, [zlib.constants.BROTLI_PARAM_SIZE_HINT]: raw.length } }) : zlib.gzipSync(raw, { level: 6 }); packed.set(k, b); } return b; };
const log = []; let delay = 0;   // GET /__d/delay?ms=5000: the page itself (index.html) is answered that much later
const note = (e) => { log.push(e); if (logFile) fs.appendFileSync(logFile, JSON.stringify(e) + '\n'); };

const server = http.createServer((req, res) => { const p0 = new URL(req.url, 'http://x').pathname; if (delay && (p0 === '/' || p0 === '/index.html')) setTimeout(() => handle(req, res), delay); else handle(req, res); });
function handle(req, res) {
  const u = new URL(req.url, 'http://x'); let name; try { name = decodeURIComponent(u.pathname); } catch { res.writeHead(400); res.end('bad'); return; }
  if (name === '/__d/root') { const d = path.resolve(u.searchParams.get('dir') || ''); if (!fs.existsSync(path.join(d, 'index.html'))) { res.writeHead(400); res.end('no index.html there'); return; } root = d; res.writeHead(200, { 'content-type': 'text/plain', 'cache-control': 'no-store' }); res.end(root); return; }
  if (name === '/__d/delay') { delay = +(u.searchParams.get('ms') || 0); res.writeHead(200, { 'content-type': 'text/plain', 'cache-control': 'no-store' }); res.end(String(delay)); return; }
  if (name === '/__d/log') { const out = JSON.stringify(log); if (u.searchParams.get('clear')) log.length = 0; res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' }); res.end(out); return; }
  const t = Date.now();
  const done = (status, bytes, extra = {}) => note({ t, m: req.method, url: req.url, status, bytes, dest: req.headers['sec-fetch-dest'] || '', ref: (req.headers.referer || '').replace(/^https?:\/\/[^/]+/, ''), range: req.headers.range || '', sw: req.headers['service-worker'] || '', inm: req.headers['if-none-match'] ? 1 : 0, ...extra });
  if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405, { 'cache-control': 'no-store' }); res.end('no'); done(405, 0); return; }
  let file = path.join(root, path.normalize(name)); let fallback = false;
  if (!file.startsWith(root) || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
    if (mode === 'prod' && /^\/(assets|img|icons)\//.test(name)) { res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' }); res.end('Nicht gefunden'); done(404, 14); return; }
    file = path.join(root, 'index.html'); fallback = true;
    if (!fs.existsSync(file)) { res.writeHead(404, { 'content-type': 'text/plain' }); res.end('no index.html'); done(404, 0); return; }
  }
  const st = fs.statSync(file); const ext = path.extname(file).slice(1).toLowerCase();
  const etag = `W/"${st.size.toString(16)}-${Math.floor(st.mtimeMs).toString(16)}"`;
  const cc = mode === 'preview' ? 'no-cache' : fallback || path.basename(file) === 'index.html' ? 'no-cache' : (/\.(js|css|avif|webp|woff2?)$/.test(file) && path.basename(file) !== 'sw.js' ? LONG : SHORT);
  const head = { 'content-type': MIME[ext] || 'application/octet-stream', 'cache-control': cc, etag, 'last-modified': new Date(st.mtimeMs).toUTCString(), 'accept-ranges': 'bytes' };
  if (req.headers['if-none-match'] === etag) { res.writeHead(304, head); res.end(); done(304, 0); return; }
  const ae = String(req.headers['accept-encoding'] || '');
  if (inject && path.basename(file) === 'index.html') { const html = Buffer.from(fs.readFileSync(file, 'utf8').replace('<head>', '<head>\n    <script>' + inject + '</script>')); const body = /\bbr\b/.test(ae) && enc === 'br' ? zlib.brotliCompressSync(html, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 5 } }) : /\bgzip\b/.test(ae) && enc !== 'none' ? zlib.gzipSync(html) : html; const how2 = body === html ? '' : (/\bbr\b/.test(ae) && enc === 'br' ? 'br' : 'gzip'); res.writeHead(200, { 'content-type': MIME.html, 'cache-control': 'no-cache', ...(how2 ? { 'content-encoding': how2, vary: 'Accept-Encoding' } : {}), 'content-length': body.length }); res.end(req.method === 'HEAD' ? undefined : body); done(200, body.length, { enc: how2, raw: html.length, injected: 1 }); return; }
  const how = TEXT.test(file) && st.size >= 1024 && enc !== 'none' ? (enc === 'br' && /\bbr\b/.test(ae) ? 'br' : /\bgzip\b/.test(ae) ? 'gzip' : '') : '';
  if (how) { const body = pack(file, st, how); res.writeHead(200, { ...head, 'content-encoding': how, vary: 'Accept-Encoding', 'content-length': body.length }); res.end(req.method === 'HEAD' ? undefined : body); done(200, body.length, { enc: how, raw: st.size }); return; }
  const range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '');
  if (range && (range[1] || range[2])) {
    let a = range[1] ? +range[1] : st.size - +range[2], b = range[1] && range[2] ? +range[2] : st.size - 1; if (a < 0) a = 0; if (b >= st.size) b = st.size - 1;
    if (a > b) { res.writeHead(416, { 'content-range': `bytes */${st.size}` }); res.end(); done(416, 0); return; }
    res.writeHead(206, { ...head, 'content-range': `bytes ${a}-${b}/${st.size}`, 'content-length': b - a + 1 });
    if (req.method === 'HEAD') { res.end(); done(206, 0); return; }
    let sent = 0; const s = fs.createReadStream(file, { start: a, end: b }); s.on('data', (c) => { sent += c.length; }); res.on('close', () => done(206, sent, { raw: st.size })); s.pipe(res); return;
  }
  res.writeHead(200, { ...head, 'content-length': st.size });
  if (req.method === 'HEAD') { res.end(); done(200, 0); return; }
  let sent = 0; const s = fs.createReadStream(file); s.on('data', (c) => { sent += c.length; }); res.on('close', () => done(200, sent, { raw: st.size })); s.pipe(res);
}
server.listen(port, '127.0.0.1', () => console.log(`D: ${root} on http://127.0.0.1:${port} (${mode}, ${enc})`));
