// node scripts/herkunft-test.mjs [--server <folder>]
//   The real server (server/index.js) without a database: the protective headers on every kind of answer, and who may call the
//   interface (the origin check in front of /api). Nothing is configured, so a call that passes the check ends at 503
//   "not_configured" and one that does not at 403: no account, no table and no mail is needed to tell them apart.
//   The requests are written by hand (node:http): fetch adds headers of its own, and here every header counts.
//   At the end: the probe of the check after an upload (scripts/baustelle-pruefen.mjs) reads these answers the right way.
//   --server: another copy of the server (to see this test fail on an older one).
import fs from 'node:fs'; import http from 'node:http'; import net from 'node:net'; import os from 'node:os'; import path from 'node:path';
import { spawn } from 'node:child_process'; import { fileURLToPath } from 'node:url';

const at = process.argv.indexOf('--server');
const SERVER = at > 0 ? path.resolve(process.argv[at + 1]) : path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'server');
// (not "skipped": the runner counts exit 0 as passed, and then nothing here would have been checked)
if (!fs.existsSync(path.join(SERVER, 'node_modules', 'express'))) { console.error('server/node_modules fehlt: npm ci in server/'); process.exit(1); }
let bad = 0; const ok = (name, good, info = '') => { if (!good) bad += 1; console.log(`${good ? 'OK  ' : 'FAIL'} ${name}${good ? '' : `   ${info}`}`); };
const wait = (ms) => new Promise((r) => { setTimeout(r, ms); });

// ---- the server: no database, no private list, nothing of this machine's own configuration ----
const T = fs.mkdtempSync(path.join(os.tmpdir(), 'wb-herkunft-')); fs.writeFileSync(path.join(T, 'leer.php'), '<?php return [];\n');
const freePort = () => new Promise((r) => { const s = net.createServer(); s.listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => r(port)); }); });
let log = ''; let PORT = 0; let kid = null;
const start = async () => {
  kid?.kill(); PORT = await freePort(); log = '';
  kid = spawn(process.execPath, ['index.js'], { cwd: SERVER, env: { PATH: process.env.PATH, HOME: T, PORT: String(PORT), FILES_DIR: path.join(T, 'files'), WERKBANK_CONFIG: path.join(T, 'leer.php') }, stdio: ['ignore', 'pipe', 'pipe'] });
  for (const s of [kid.stdout, kid.stderr]) s.on('data', (d) => { log += d; });
};
const ende = (code) => { kid?.kill(); fs.rmSync(T, { recursive: true, force: true }); process.exit(code); };
process.on('uncaughtException', (e) => { console.error(e); ende(1); });

/** One request with exactly these headers. `host`: the name in the Host header (the connection always goes to this machine). */
const ask = (method, url, { head = {}, body, host = `localhost:${PORT}` } = {}) => new Promise((resolve, reject) => {
  const rq = http.request({ host: '127.0.0.1', port: PORT, method, path: url, agent: false, headers: { Host: host, ...(body === undefined ? {} : { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(body) }), ...head } }, (res) => {
    let t = ''; res.setEncoding('utf8'); res.on('data', (d) => { t += d; }); res.on('end', () => { let j = {}; try { j = JSON.parse(t); } catch { /* no JSON */ } resolve({ s: res.statusCode, h: res.headers, t, j }); });
  });
  rq.on('error', reject); rq.end(body);
});
// The port was free when it was asked for and is only taken when the server listens: in between, a test running beside this one may
// get it. Then this server ends ("address in use") and whoever answers there is not ours. So the server counts as started when it
// says so itself, and it gets two more tries on another port.
let up = null;
for (let go = 0; go < 3 && !up; go += 1) {
  await start(); const mine = kid;
  for (let i = 0; i < 120 && mine.exitCode === null && !log.includes(` server on ${PORT},`); i += 1) await wait(250);
  if (mine.exitCode === null && log.includes(` server on ${PORT},`)) up = await ask('GET', '/api/health').catch(() => null);
}
if (!up) { console.error(`the server did not start:\n${log.slice(-1500)}`); ende(1); }
ok('the server runs without a database and says so', up.s === 503 && up.j.kind === 'not_configured', `${up.s} ${up.t.slice(0, 200)}`);

// ---- the protective headers, on every kind of answer ----
const HERE = `http://localhost:${PORT}`;
const parts = (csp) => Object.fromEntries(String(csp ?? '').split(';').map((x) => x.trim()).filter(Boolean).map((x) => { const [name, ...rest] = x.split(/\s+/); return [name, rest.join(' ')]; }));
for (const [what, method, url, status] of [['the page', 'GET', '/', [200, 404]], ['the interface', 'GET', '/api/health', [503]], ['a refused call', 'POST', '/api/auth/login', [403]], ['a missing script', 'GET', '/assets/fehlt.js', [404]], ['an address that cannot be read', 'GET', '/%ff', [400]]]) {
  const r = await ask(method, url); const h = r.h; const c = parts(h['content-security-policy']); const wrong = [];
  if (!status.includes(r.s)) wrong.push(`status ${r.s}`);
  if (h['x-content-type-options'] !== 'nosniff') wrong.push('nosniff');
  if (h['x-frame-options'] !== 'DENY') wrong.push('X-Frame-Options');
  if (!(Number(/^max-age=(\d+)/.exec(h['strict-transport-security'] ?? '')?.[1]) >= 15552000)) wrong.push('HSTS');
  if (!['strict-origin-when-cross-origin', 'same-origin', 'no-referrer'].includes(h['referrer-policy'])) wrong.push('Referrer-Policy');
  if (!/camera=\(\)/.test(h['permissions-policy'] ?? '') || !/microphone=\(\)/.test(h['permissions-policy'] ?? '') || !/payment=\(\)/.test(h['permissions-policy'] ?? '')) wrong.push('Permissions-Policy');
  if (!/^same-origin/.test(h['cross-origin-opener-policy'] ?? '')) wrong.push('Cross-Origin-Opener-Policy');
  if (h['cross-origin-resource-policy'] !== 'same-origin') wrong.push('Cross-Origin-Resource-Policy');
  if ('x-powered-by' in h) wrong.push('X-Powered-By is there');
  // without Google sign-in: scripts and style rules only from our own files, nothing may frame the page, post a form elsewhere or move the base
  if (c['default-src'] !== "'self'" || c['script-src'] !== "'self'" || c['style-src'] !== "'self'" || c['frame-ancestors'] !== "'none'" || c['base-uri'] !== "'self'" || c['form-action'] !== "'self'" || c['object-src'] !== "'none'" || c['frame-src'] !== "'none'" || /unsafe-eval|\*(?!\.)/.test(h['content-security-policy'] ?? '')) wrong.push(`CSP: ${h['content-security-policy']}`);
  ok(`protective headers on ${what} (${url})`, !wrong.length, wrong.join(', '));
}
{ const r = await ask('GET', '/api/health'); ok('an answer of the interface is never kept', r.h['cache-control'] === 'no-store' && r.h['referrer-policy'] === 'same-origin', `${r.h['cache-control']} ${r.h['referrer-policy']}`); }

// ---- who may call the interface ----
// through: the check let the call pass (it ends at "not configured"); no: 403 from the check itself
const post = (head, host) => ask('POST', '/api/auth/login', { head, body: '{}', host });
const through = (r) => r.s === 503 && r.j.kind === 'not_configured'; const no = (r) => r.s === 403 && r.j.error === 'Falsche Herkunft.' && r.j.ok === false;
const say = (r) => `${r.s} ${r.t.slice(0, 120)}`;
let r = await post({ Origin: HERE }); ok('a call from our own page passes', through(r), say(r));
r = await post({ 'Sec-Fetch-Site': 'same-origin' }); ok('... also when the browser names only Sec-Fetch-Site', through(r), say(r));
r = await post({}); ok('a writing call that names neither Origin nor Sec-Fetch-Site is refused', no(r), say(r));
r = await post({ Origin: 'https://boese.example' }); ok('a call from another site is refused', no(r), say(r));
r = await post({ Origin: 'null' }); ok('... and one from a page without an origin (a sandboxed frame)', no(r), say(r));
for (const site of ['cross-site', 'same-site']) { r = await post({ Origin: HERE, 'Sec-Fetch-Site': site }); ok(`Sec-Fetch-Site: ${site} is refused, whatever Origin says`, no(r), say(r)); }
r = await ask('GET', '/api/health', { head: { Origin: 'https://boese.example' } }); ok('reading with the origin of another site is refused as well', no(r), say(r));
r = await ask('GET', '/api/health', { head: { Origin: HERE } }); ok('... and with our own it is not', r.s === 503 && r.j.kind === 'not_configured', say(r));
// local development: the page comes from a second port (or the other local name is typed), every scheme and port of a local name stays good
r = await post({ Origin: 'http://localhost:5173' }); ok('local: a page on another port of localhost passes, as it always did', through(r), say(r));
r = await post({ Origin: `http://127.0.0.1:${PORT}` }, `127.0.0.1:${PORT}`); ok('local: 127.0.0.1 passes', through(r), say(r));
r = await post({ Origin: `http://127.0.0.1:${PORT}` }); ok('local: but the two local names are not each other', no(r), say(r));
// a real site: the name comes from the proxy in front (X-Forwarded-Host, one trusted hop). Only https on the standard port is our own page.
const SITE = 'werkbank.example'; const real = (origin, host = SITE) => post({ Origin: origin, 'X-Forwarded-Host': host });
r = await real(`https://${SITE}`); ok('a real site: its own https page passes', through(r), say(r));
r = await real(`https://${SITE}:443`); ok('... also when the standard port is written out', through(r), say(r));
r = await real(`https://${SITE.toUpperCase()}`); ok('... and whatever the capitals', through(r), say(r));
r = await real(`http://${SITE}`); ok('a real site: the same name over http is a stranger', no(r), say(r));
r = await real(`http://${SITE}:80`); ok('... with its port written out too', no(r), say(r));
r = await real(`https://${SITE}:8443`); ok('a real site: another service on another port of the same name is a stranger', no(r), say(r));
r = await real(`https://${SITE}.boese.example`); ok('a real site: a name that only begins like ours is a stranger', no(r), say(r));
r = await real(HERE); ok('a real site: a local page is a stranger', no(r), say(r));
r = await real(`http://${SITE}`, 'localhost'); ok('a made-up local name does not let the http page of another name in', no(r), say(r));

// ---- the size and shape of what is sent (behind the check, in front of everything else) ----
r = await ask('POST', '/api/auth/login', { head: { Origin: HERE }, body: JSON.stringify({ email: 'x'.repeat(11_000) }) }); ok('a body over 10 kB is refused (413)', r.s === 413 && r.j.ok === false, say(r));
r = await ask('POST', '/api/auth/login', { head: { Origin: HERE }, body: '{"email":' }); ok('a body that is no JSON is refused (400), without a trace of the server', r.s === 400 && r.j.error === 'Ungültige Anfrage.' && !/at |node_modules|\.js/.test(r.t), say(r));
r = await ask('POST', '/api/auth/login', { head: { Origin: 'https://boese.example' }, body: JSON.stringify({ email: 'x'.repeat(11_000) }) }); ok('a stranger is turned away before the body is looked at', no(r), say(r));
ok('the log names no fault', !/ error /.test(log), log.slice(-600));

// ---- the check after an upload asks the same question of a deployed site (scripts/baustelle-pruefen.mjs --ohne-konto) ----
// A stand-in for the site: its page and its health answer are made up, the probe is answered as `probe` says. "real": handed on to the
// server above, as the proxy of a host does it (the name of the stand-in goes along, so the server sees a page of its own name).
{
  const PAGE = { 'Content-Type': 'text/html', 'Content-Security-Policy': "default-src 'self'", 'X-Content-Type-Options': 'nosniff', 'Strict-Transport-Security': 'max-age=15552000' };
  const json = (res, status, o) => res.writeHead(status, { 'Content-Type': 'application/json' }).end(JSON.stringify(o));
  const site = async (probe) => { const srv = http.createServer(async (req, res) => {
    if (req.url === '/') return res.writeHead(200, PAGE).end('<!doctype html><meta name="wb-stand" content="probe">');
    if (req.url === '/api/health') return json(res, 200, { ok: true, db: true, bereit: true, stand: 'probe', private: false });
    if (probe !== 'real') return probe(req, res);
    const r = await ask(req.method, req.url, { head: { Origin: req.headers.origin }, body: '{}', host: req.headers.host }); res.writeHead(r.s, { 'Content-Type': 'application/json' }).end(r.t);
  }); await new Promise((go) => { srv.listen(0, '127.0.0.1', go); }); return srv; };
  const check = async (probe) => { const srv = await site(probe); const env = { ...process.env, PLAYWRIGHT: '/nirgends/playwright.js', NO_PROXY: '127.0.0.1' }; delete env.NODE_USE_ENV_PROXY; // no browser is there, and none may be needed
    const p = spawn(process.execPath, [path.join(path.dirname(fileURLToPath(import.meta.url)), 'baustelle-pruefen.mjs'), `http://127.0.0.1:${srv.address().port}`, '--ohne-konto', '--stand', 'probe'], { env, stdio: ['ignore', 'pipe', 'pipe'] });
    let out = ''; for (const x of [p.stdout, p.stderr]) x.on('data', (d) => { out += d; }); const code = await new Promise((done) => { p.on('close', done); }); srv.close();
    return { code, out, line: /^(ok {2}|FAIL) Schnittstelle: eine fremde Herkunft wird abgelehnt \(403\), die eigene Seite nicht(.*)$/m.exec(out) }; };
  let c = await check('real'); ok('the check after an upload: the server as it is passes', c.code === 0 && c.line?.[1] === 'ok  ', c.out);
  c = await check((_req, res) => json(res, 404, { ok: false, error: 'Unbekannte Aktion.', kind: 'error' })); ok('... a site that lets a foreign page through fails', c.code === 1 && c.line?.[1] === 'FAIL' && /fremd 404/.test(c.line[2]), c.out);
  c = await check((_req, res) => json(res, 403, { ok: false, error: 'Falsche Herkunft.', kind: 'error' })); ok('... a site that turns its own page away fails, and the line says what that means', c.code === 1 && c.line?.[1] === 'FAIL' && /eigene 403: Die eigene Seite wird abgelehnt/.test(c.line[2]), c.out);
  c = await check((_req, res) => res.writeHead(502, { 'Content-Type': 'text/html' }).end('<h1>Bad Gateway</h1>')); ok('... the page of a proxy in between is named and not counted', c.code === 0 && !c.line && /Herkunftsprüfung nicht gewertet[^\n]*fremd 502, eigene 502/.test(c.out), c.out);
}
console.log(bad ? `\n${bad} FAILED` : '\nall passed'); ende(bad ? 1 : 0);
