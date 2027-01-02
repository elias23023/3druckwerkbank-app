// What keeps one account (or one printer) from filling the server: open files, slow live channels, the picture of a printer, names
// that lie. Without a server and a database: the routes are mounted on a small Express app with made-up answers.
//   node scripts/server-schutz-test.mjs
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { spawnSync } from 'node:child_process';
import { pathToFileURL, fileURLToPath } from 'node:url';

const server = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'server');
// (not "skipped": the runner counts exit 0 as passed, and then nothing here would have been checked)
if (!fs.existsSync(path.join(server, 'node_modules', 'express'))) { console.error('server/node_modules fehlt: npm ci in server/'); process.exit(1); }
const need = createRequire(path.join(server, 'index.js')); const express = need('express');
const load = (f) => import(pathToFileURL(path.join(server, f)).href);
const { mountFiles } = await load('files.js'); const { mountWorkshops, checkItem, tooDeep, MAX_DEPTH } = await load('workshops.js'); const { addReport, MAX_PICTURE } = await load('bambu.js'); const { oneLine, fileStar } = await load('text.js');
let bad = 0; const ok = (name, cond, info = '') => { if (!cond) bad += 1; console.log(`${cond ? 'OK  ' : 'FAIL'} ${name}${cond ? '' : ` ${info}`}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res)).catch(next);
const fail = (status, message) => { throw Object.assign(new Error(message), { status }); };

// ---- a download that is broken off closes its file ----
{
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'wb-schutz-')); const id = 'a'.repeat(32); fs.mkdirSync(path.join(dir, '1')); fs.writeFileSync(path.join(dir, '1', id), Buffer.alloc(20 * 1024 * 1024));
  const app = express(); const api = express.Router();
  mountFiles(api, { q: async () => [], one: async () => ({ id, workshop_id: 1, name: 'a.stl', mime: 'application/octet-stream', size: 20 * 1024 * 1024 }), requireUser: async () => ({ id: 1 }), fail, wrap, env: { FILES_DIR: dir }, here: dir, access: async () => ({ u: { id: 1 }, id: 1, role: 'owner' }), writeLimit() {}, oneMoreBody() {} });
  app.use('/api', api); const srv = http.createServer(app); await new Promise((r) => srv.listen(0, '127.0.0.1', r)); const { port } = srv.address();
  for (let i = 0; i < 12; i++) await new Promise((done) => { const rq = http.get({ port, host: '127.0.0.1', path: `/api/files/${id}`, agent: false }, (res) => { res.once('data', () => { rq.destroy(); done(); }); res.on('error', () => {}); }); rq.on('error', () => {}); });
  await wait(300); let open = 0; const fds = '/proc/self/fd';
  if (fs.existsSync(fds)) { for (const f of fs.readdirSync(fds)) { try { if (fs.readlinkSync(`${fds}/${f}`).startsWith(dir)) open += 1; } catch { /* closed meanwhile */ } } ok('12 downloads broken off leave no file open', open === 0, `${open} open`); }
  else console.log('NOTE not checked: 12 downloads broken off leave no file open (no /proc on this system)');
  const whole = await fetch(`http://127.0.0.1:${port}/api/files/${id}`).then((r) => r.arrayBuffer()); ok('a whole download arrives whole', whole.byteLength === 20 * 1024 * 1024);
  srv.closeAllConnections(); srv.close(); fs.rmSync(dir, { recursive: true, force: true });
}

// ---- a disk without room: a plain sentence, and no half file stays ----
{
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'wb-voll-')); const routes = new Map(); const api = { get() {}, post: (p, ...h) => routes.set(p, h.at(-1)) }; let rows = 0;
  mountFiles(api, { q: async (sql) => { if (/^INSERT INTO files/.test(sql)) { rows += 1; if (rows > 1) throw Object.assign(new Error('x'), { code: 'ER_X' }); } return []; }, one: async () => ({ n: 0 }), requireUser: async () => ({ id: 1 }), fail, wrap: (fn) => fn, env: { FILES_DIR: dir }, here: dir, access: async () => ({ id: 1, u: { id: 1 } }), writeLimit() {}, oneMoreBody() {}, logError() {} });
  const send = async () => { let out = null; const e = await routes.get('/workshops/:id/files')({ ws: { u: { id: 1 }, id: 1 }, body: Buffer.alloc(5000, 1), headers: {} }, { json: (x) => { out = x; } }).then(() => null, (x) => x); return { out, e }; };
  const left = () => (fs.existsSync(path.join(dir, '1')) ? fs.readdirSync(path.join(dir, '1')).length : 0); const real = fs.promises.writeFile;
  fs.promises.writeFile = async (p, b, o) => { fs.writeFileSync(p, b.subarray(0, 100), o); throw Object.assign(new Error('voll'), { code: 'ENOSPC' }); };
  const full = await send(); fs.promises.writeFile = real; ok('no room: 507 with a plain sentence, nothing left behind', full.e?.status === 507 && /kein Platz/.test(full.e.message) && left() === 0 && rows === 0, `${full.e?.status} ${left()}`);
  const good = await send(); const lost = await send(); ok('with room it is stored; without its row the file goes again', good.out?.ok === true && lost.e?.code === 'ER_X' && left() === 1, `${JSON.stringify(good.out)} ${left()}`);
  fs.rmSync(dir, { recursive: true, force: true });
}

// ---- a live channel nobody reads is cut, the others go on ----
{
  const routes = new Map(); const api = { get: (p, ...h) => routes.set(p, h.at(-1)), post() {} };
  const ws = mountWorkshops(api, { q: async () => [], one: async (sql) => (/FROM members/.test(sql) ? { role: 'reader' } : { rev: 1 }), requireUser: async (req) => req.u, fail, wrap: (fn) => fn, sha256: (s) => s, cookieOf: () => 'c', bigBody() {}, oneMoreBody() {} });
  const channel = async (user, wid, slow) => { const got = []; const res = { writableLength: 0, writableEnded: false, destroyed: false, set() {}, flushHeaders() {}, write(t) { got.push(t); if (slow) this.writableLength += t.length; }, end() { this.writableEnded = true; }, destroy() { this.destroyed = true; } }; await routes.get('/workshops/:id/events')({ params: { id: String(wid) }, u: { id: user }, on() {} }, res); return { res, got }; };
  const slow = await channel(1, 7, true), fast = await channel(2, 7, false);
  for (let i = 0; i < 5000; i++) ws.tell(7, { rev: i, by: 1, client: 'x' });
  ok('a channel that is not read is cut at 64 kB', slow.res.destroyed && slow.res.writableLength < 66_000, `${slow.res.writableLength}`);
  ok('the others hear everything', !fast.res.destroyed && fast.got.length === 5001, `${fast.got.length}`);
  const many = []; for (let i = 0; i < 100; i++) many.push(await channel(3, 100 + i, false));
  ok('one account holds at most 80 channels, the oldest give way', many.filter((x) => !x.res.writableEnded).length === 80 && many[0].res.writableEnded && !many[99].res.writableEnded, `${many.filter((x) => !x.res.writableEnded).length}`);
  ws.closeAll();
}

// ---- a member removed while the own live channel opens hears nothing afterwards ----
{
  const routes = new Map(); const api = { get: (p, ...h) => routes.set(`GET ${p}`, h.at(-1)), post: (p, ...h) => routes.set(`POST ${p}`, h.at(-1)) };
  const members = new Map([[1, 'owner'], [2, 'reader']]); let hold = null;
  const one = async (sql, params) => {
    if (/^SELECT role FROM members/.test(sql)) { const role = members.get(params[1]); if (params[1] === 2 && hold) { const h = hold; hold = null; await h; } return role ? { role } : null; } // (the answer for member 2 is on its way while the owner removes them)
    return /JOIN members m ON m\.workshop_id = w\.id AND m\.user_id = \?/.test(sql) && !members.has(params[1]) ? null : { rev: 1 }; // the second look of the channel
  };
  const ws = mountWorkshops(api, { q: async (sql, params) => { if (/^DELETE FROM members/.test(sql)) members.delete(params[1]); return { affectedRows: 1 }; }, one, requireUser: async (req) => req.u, fail, wrap: (fn) => fn, sha256: (s) => s, cookieOf: () => 'c', bigBody() {}, oneMoreBody() {} });
  const open = (user) => { const got = []; const res = { writableLength: 0, writableEnded: false, destroyed: false, set() {}, flushHeaders() {}, write(t) { got.push(t); }, end() { this.writableEnded = true; }, destroy() { this.destroyed = true; } }; return { res, got, done: routes.get('GET /workshops/:id/events')({ params: { id: '7' }, u: { id: user }, on() {} }, res) }; };
  let go; hold = new Promise((r) => { go = r; }); const gone = open(2);
  await routes.get('POST /workshops/:id/members/:uid/remove')({ params: { id: '7', uid: '2' }, u: { id: 1 }, body: {} }, { json() {} });
  go(); await gone.done; const owner = open(1); await owner.done; ws.tell(7, { rev: 5, by: 1, client: 'x' });
  ok('removed while the channel opens: it is ended and told nothing', !members.has(2) && gone.res.writableEnded && gone.got.length === 0, `${gone.res.writableEnded} ${gone.got.join(' | ')}`);
  ok('a member who stays hears the hello and every change', !owner.res.writableEnded && owner.got.length === 2 && /"hello":true/.test(owner.got[0]) && /"rev":5/.test(owner.got[1]), owner.got.join(' | '));
  ws.closeAll();
}

// ---- an entry nested too deep is refused by name, never an "Interner Fehler" ----
{
  const nest = (n) => { let v = 1; for (let i = 0; i < n; i++) v = [v]; return v; }; const entry = (n) => ({ id: 't', title: 'tief', x: nest(n - 1) }); // an entry of n levels
  const check = (coll, id, value) => { try { checkItem(coll, id, value, fail); return 'ok'; } catch (e) { return `${e.status ?? e.name} ${e.message}`; } };
  // the deepest the app writes (4 levels: a project, its versions, one of them, its changes) and eight times that
  const real = { id: 'p', name: 'P', island: { kind: 'bibliothek', libraryId: 'werkstatt', frame: { ratio: 'quer', zoom: 1 } }, versions: [{ id: 'v', label: 'v1', changes: ['a', 'b'] }], files: [{ id: 'f', name: 'x.stl' }], history: [{ id: 'h', title: 'x' }] };
  ok('what the app writes passes, and so does an entry of 32 levels', MAX_DEPTH === 32 && !tooDeep(real, 4) && tooDeep(real, 3) && check('projects', 'p', real) === 'ok' && check('tasks', 't', entry(32)) === 'ok' && !tooDeep(null) && !tooDeep('x') && !tooDeep({}, 1) && tooDeep({ a: {} }, 1), `${check('projects', 'p', real)} ${check('tasks', 't', entry(32))}`);
  ok('33 levels: 400, and it says why', check('tasks', 't', entry(33)) === '400 Ungültiger Eintrag (zu tief verschachtelt).' && check('settings', 'u1', { theme: 'auto', x: nest(32) }).startsWith('400 '), check('tasks', 't', entry(33)));
  const deep = JSON.parse(`{"id":"t","x":${'['.repeat(200_000)}${']'.repeat(200_000)}}`); const wide = { id: 't', x: Array.from({ length: 300_000 }, (_, i) => [i]) }; const t0 = Date.now(); const far = check('tasks', 't', deep), flat = check('tasks', 't', wide);
  ok('200 000 levels are refused in no time, 300 000 small lists beside each other pass', far.startsWith('400 ') && flat === 'ok' && Date.now() - t0 < 1000, `${far} ${flat} ${Date.now() - t0} ms`);
  // the route: the answer names the entry (it was a RangeError out of JSON.stringify: 500, and a line in the log for every try)
  const routes = new Map(); const api = { get() {}, post: (p, ...h) => routes.set(p, h.at(-1)) };
  mountWorkshops(api, { q: async () => [], one: async () => null, requireUser: async (req) => req.u, fail, wrap: (fn) => fn, sha256: (s) => s, cookieOf: () => 'c', bigBody() {}, oneMoreBody() {} });
  const sent = await routes.get('/workshops/:id/ops')({ ws: { u: { id: 2 }, id: 7, role: 'reader' }, body: { ops: [{ coll: 'settings', id: 'u2', value: JSON.parse(`{"theme":"auto","x":${'['.repeat(6000)}${']'.repeat(6000)}}`) }] } }, { json() {} }).then(() => null, (e) => e);
  ok('a reader who sends settings of 6000 levels gets 400 with the entry named', sent?.status === 400 && sent.entry?.coll === 'settings' && sent.entry.id === 'u2', `${sent?.status ?? sent?.name} ${JSON.stringify(sent?.entry)}`);
}

// ---- old data with an entry nested too deep: it is left out, the rest moves, and the account gets its workshop ----
{
  const routes = new Map(); const api = { get: (p, ...h) => routes.set(p, h.at(-1)), post() {} }; const stored = [];
  const old = `{"tasks":[{"id":"gut","title":"bleibt"},{"id":"tief","x":${'['.repeat(6000)}${']'.repeat(6000)}}],"settings":{"theme":"hell","x":${'['.repeat(6000)}${']'.repeat(6000)}}}`;
  const run = async (sql, params) => (/^INSERT INTO workshops/.test(sql) ? [{ insertId: 5 }] : /FROM werkstatt/.test(sql) ? [[{ state: old }]] : /LAST_INSERT_ID\(\) AS rev/.test(sql) ? [[{ rev: 1 }]] : /^INSERT INTO items/.test(sql) ? (stored.push(`${params[1]}/${params[2]}`), [{}]) : [[]]);
  const conn = { execute: run, query: run, beginTransaction: async () => {}, commit: async () => {}, rollback: async () => {}, release() {} };
  mountWorkshops(api, { q: async () => [], one: async () => null, pool: { getConnection: async () => conn }, requireUser: async (req) => req.u, fail, wrap: (fn) => fn, sha256: (s) => s, cookieOf: () => 'c', bigBody() {}, oneMoreBody() {} });
  const real = console.error; const notes = []; console.error = (...x) => notes.push(x.join(' ')); let out = null;
  const e = await routes.get('/workshops')({ u: { id: 3 } }, { json: (x) => { out = x; } }).then(() => null, (x) => x); console.error = real;
  ok('the good entry moves, the two too deep are counted and left out', e === null && out?.ok === true && stored.join() === 'tasks/gut' && notes.some((n) => /personal-workshop 2 entries left out/.test(n)), `${e?.name ?? ''} ${stored.join()} ${notes.join(' | ')}`);
}

// ---- how stored files are served: nothing a browser runs, and no name reaches a header ----
{
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'wb-dateien-')); const rows = new Map(); const asked = [];
  const q = async (sql, p) => { if (/^INSERT INTO files/.test(sql)) rows.set(p[0], { id: p[0], workshop_id: p[1], name: p[2], mime: p[3], size: p[4] }); return []; };
  const one = async (sql, p) => { asked.push([sql, p]); return /SUM\(size\)/.test(sql) ? { n: 0, files: 0 } : /FROM files f JOIN members/.test(sql) ? rows.get(p[1]) ?? null : null; };
  const app = express(); const api = express.Router(); app.use((_q, res, next) => { res.set('Content-Security-Policy', "default-src 'self'"); next(); }); // (as index.js: the page's own policy on every answer)
  mountFiles(api, { q, one, requireUser: async () => ({ id: 1 }), fail, wrap, env: { FILES_DIR: dir }, here: dir, access: async () => ({ u: { id: 1 }, id: 1, role: 'owner' }), writeLimit() {}, oneMoreBody() {} });
  app.use('/api', api); app.use((e, _q, res, _n) => { res.status(e.status ?? 500).json({ error: e.message }); });
  const srv = http.createServer(app); await new Promise((r) => srv.listen(0, '127.0.0.1', r)); const H = `http://127.0.0.1:${srv.address().port}`;
  const up = (body, name, raw = false) => fetch(`${H}/api/workshops/1/files`, { method: 'POST', headers: { 'Content-Type': 'application/octet-stream', 'X-File-Name': raw ? name : encodeURIComponent(name) }, body }).then((r) => r.json());
  const read = async (body, name, headers = {}, raw = false) => { const j = await up(body, name, raw); const r = await fetch(H + j.url, { headers }); await r.arrayBuffer(); return { s: r.status, type: r.headers.get('content-type'), disp: r.headers.get('content-disposition') ?? '', sniff: r.headers.get('x-content-type-options'), csp: r.headers.get('content-security-policy'), cache: r.headers.get('cache-control'), cookie: r.headers.get('set-cookie'), image: j.image }; };
  const closed = (x) => x.s === 200 && x.sniff === 'nosniff' && x.csp === "default-src 'none'; sandbox" && x.cache === 'private, no-store' && x.cookie === null;
  const STAR = /^(inline|attachment); filename\*=UTF-8''((?:[A-Za-z0-9!#$&+.^_`|~-]|%[0-9A-F]{2})+)$/; const nameOf = (x) => { const m = STAR.exec(x.disp); return m ? decodeURIComponent(m[2]) : null; }; // RFC 5987: nothing else may stand there
  const page = await read(Buffer.from('<!doctype html><script>alert(1)</script>'), 'seite.html'), svg = await read(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"/>'), 'bild.svg');
  ok('a page and an SVG are only a download, as plain bytes', [page, svg].every((x) => closed(x) && x.type === 'application/octet-stream' && x.disp.startsWith('attachment;') && x.image === false) && nameOf(page) === 'seite.html' && nameOf(svg) === 'bild.svg', JSON.stringify([page, svg]));
  const gif = await read(Buffer.concat([Buffer.from('GIF89a'), Buffer.from([1, 0, 1, 0, 0, 0, 0]), Buffer.from('<script>alert(1)</script>')]), 'halb.gif');
  ok('a picture with a script behind it is shown as a picture and nothing else: no guessing, no scripts, not kept', closed(gif) && gif.type === 'image/gif' && gif.disp.startsWith('inline;'), JSON.stringify(gif));
  const names = [['a"; filename="b.html', 'a_; filename=_b.html'], ['zeile\r\nSet-Cookie: x=1.txt', 'zeile Set-Cookie_ x=1.txt'], ["Hans' (Kopie)*.stl", "Hans' (Kopie)_.stl"], ['Rechnung\u202Efdp.exe', 'Rechnungfdp.exe'], [`${'ä'.repeat(300)}.png`, 'ä'.repeat(190)]];
  const got = []; for (const [name] of names) got.push(await read(Buffer.from('x'), name));
  ok('quotes, line breaks, turned directions and 300 umlauts in a name: only encoded, in the one place for it', got.every((x, i) => closed(x) && x.type === 'application/octet-stream' && nameOf(x) === names[i][1]), JSON.stringify(got.map((x) => [x.s, x.disp.slice(0, 80), x.cookie])));
  const odd = await read(Buffer.from('x'), '%E0%A4%A', {}, true); ok('a name that cannot be decoded becomes „Datei“', closed(odd) && nameOf(odd) === 'Datei', odd.disp);
  ok('the name for the header keeps to the letters the rule allows', fileStar("Hans' (Kopie)*.stl") === 'Hans%27%20%28Kopie%29%2A.stl' && fileStar('Größe „ä“ 2027-01-02.zip') === encodeURIComponent('Größe „ä“ 2027-01-02.zip'), fileStar("Hans' (Kopie)*.stl"));
  const asPicture = [await read(Buffer.from('<html>'), 'x.html', { 'Sec-Fetch-Dest': 'image' }), await read(Buffer.from('<html>'), 'x.html', { Accept: 'image/avif,image/webp,*/*' })];
  ok('what is no picture is not handed to one', asPicture.every((x) => x.s === 415), asPicture.map((x) => x.s).join());
  // deleting at once: only what this account stored itself within the last day (with a database: scripts/ws-api.mjs)
  asked.length = 0; const id = [...rows.keys()][0]; const del = await fetch(`${H}/api/files/${id}/delete`, { method: 'POST' }); const [sql, params] = asked.find(([x]) => /FROM files f JOIN members/.test(x)) ?? ['', []];
  ok('the question before a file is deleted asks who stored it and when', del.status === 200 && /f\.created_by = \? AND f\.created_at > NOW\(\) - INTERVAL 1 DAY$/.test(sql) && /m\.role IN \('owner', 'editor'\)/.test(sql) && JSON.stringify(params) === JSON.stringify([1, id, 1]), `${del.status} ${sql} ${JSON.stringify(params)}`);
  srv.closeAllConnections(); srv.close(); fs.rmSync(dir, { recursive: true, force: true });
}

// ---- the picture of a printer has an end ----
{
  let pic; let most = 0; const names = (n, tag) => Object.fromEntries(Array.from({ length: n }, (_, i) => [`${tag}_${i}`, 'x'.repeat(40)]));
  for (let i = 0; i < 300; i++) { pic = addReport(pic, { gcode_state: 'RUNNING', [`o${i % 390}`]: names(390, `n${i}`) }); most = Math.max(most, JSON.stringify(pic.raw).length); }
  ok('reports with ever new names do not pile up', most < 2.2 * MAX_PICTURE, `${Math.round(most / 1024)} kB`); ok('the newest report still counts', pic.raw.gcode_state === 'RUNNING');
  let real; for (let i = 0; i < 4000; i++) real = addReport(real, { mc_percent: i % 100, ams: { ams: [{ id: '0', tray: [{ id: String(i % 4), tray_type: 'PLA' }] }] }, extra: 'y'.repeat(300) });
  ok('an ordinary printer keeps its picture over thousands of reports', real.raw.ams.ams[0].tray.length === 4, JSON.stringify(real.raw).slice(0, 200));
}

// ---- names are one plain line ----
ok('the reading direction cannot be turned in a name', oneLine('Rechnung\u202Efdp.exe') === 'Rechnungfdp.exe' && oneLine('a\u2066b\u200bc\u00add') === 'abcd'); ok('line breaks become spaces, emoji stay whole', oneLine(' A\n\tB\u0085C ') === 'A B C' && oneLine('👩‍🔧 Werkstatt') === '👩‍🔧 Werkstatt');

// ---- a full backup does not hold one of the two places for ever, and ends with the session ----
{
  const { mountBackup } = await load('sicherung.js'); const { Writable } = await import('node:stream'); const { mock } = await import('node:test');
  const run = async (perSecond, signedOut = false) => { // a reader who takes `perSecond`; how the download stands after 80 s
    const routes = new Map(); let member = true; const api = { get: (p, h) => routes.set(p, h), post: (p, h) => routes.set(p, h) };
    const conn = { query: async () => [[]], execute: async () => [[]], beginTransaction: async () => {}, commit: async () => {}, rollback: async () => {}, release() {} };   // (the entries are read in a transaction: server/tx.js)
    mountBackup(api, { q: async () => [], one: async (sql) => (/COUNT/.test(sql) ? { n: 0, bytes: 0 } : { name: 'W' }), pool: { getConnection: async () => conn }, fail, wrap: (fn) => fn, access: async () => { if (!member) fail(401, 'weg'); return { u: { id: 1 }, id: 1 }; }, count: async () => 0, keyOf: () => 'k', tooMany: fail, freeIn: async () => 1, writeLimit() {}, files: { pathOf: () => null }, sha256: (s) => s, cookieOf: () => 'c', logError() {} });
    mock.timers.enable({ apis: ['setInterval', 'Date'], now: 1_800_000_000_000 });
    try {
      const req = { params: { id: '1' }, socket: { bytesWritten: 500, writableLength: 0 } }; let url; await routes.get('/workshops/:id/backup')(req, { json: (x) => { url = x.url; } });
      let begun; const first = new Promise((r) => { begun = r; }); const res = new Writable({ highWaterMark: 1, write() { begun(); /* and never taken: the archive waits */ } }); res.set = () => {}; res.setTimeout = () => {}; res.headersSent = true; res.on('error', () => {});
      const end = routes.get('/workshops/:id/backup/:ticket')({ ...req, params: { id: '1', ticket: url.split('/').pop() } }, res); await first;
      for (let s = 0; s < 8 && !res.destroyed; s++) { if (signedOut && s === 1) member = false; req.socket.bytesWritten += perSecond * 10; mock.timers.tick(10_000); await wait(2); }
      const cut = res.destroyed; res.destroy(); await end; member = true; let free; await routes.get('/workshops/:id/backup')(req, { json: (x) => { free = !!x.url; } }).catch(() => { free = false; }); return { cut, free };
    } finally { mock.timers.reset(); }
  };
  const slow = await run(5_000), fair = await run(80_000), out = await run(80_000, true);
  ok('a reader at 5 kB/s loses the place after a minute, one at 80 kB/s keeps it, one signed out loses it at once', slow.cut && slow.free && !fair.cut && fair.free && out.cut && out.free, JSON.stringify([slow, fair, out]));
}

// ---- a full backup: nothing a member writes stops the archive or the server ----
{
  const { pathMaker, onceOnly, safeName } = await load('sicherung.js'); const { zipWriter } = await load('zip.js'); const { overviewPage } = await load('sicherungsseite.js'); const { Writable } = await import('node:stream');
  const t = Date.now(); const path = pathMaker(), folder = onceOnly(); const all = new Set(); for (let i = 0; i < 30_000; i++) { all.add(path('P', 'a', 'image/png')); folder('a'); }
  ok('30 000 pictures and folders of one name: all different, in no time', all.size === 30_000 && all.has('P/a (30000).png') && folder('A') === 'A (30001)' && Date.now() - t < 2000, `${Date.now() - t} ms`);
  { const p = pathMaker(); const got = [p('P', 'a (2).png', 'image/png'), p('P', 'a.png', 'image/png'), p('P', 'A.png', 'image/png'), p('P', 'a.png', 'image/png')]; ok('a name somebody numbered by hand is not given out twice', got.join() === 'P/a (2).png,P/a.png,P/A (3).png,P/a (4).png', got.join()); }
  const long = 'Gridfinity Werkzeugkasten fuer Schraubendreher und Bits mit Deckel und Magneten Version 2 final'; const p3 = pathMaker()('x', `${long}.3mf`, 'application/octet-stream');
  ok('a long name keeps its ending', p3 === `x/${long.slice(0, 80).trim()}.3mf`, p3); { const t1 = Date.now(); const p = pathMaker()('x', `a${'.'.repeat(1_000_000)}x.stl`, 'application/octet-stream'); ok('a name of a million dots costs nothing', p.endsWith('.stl') && Date.now() - t1 < 500, `${Date.now() - t1} ms`); }
  ok('an SVG opened by itself runs its scripts: put away like a page', pathMaker()('x', 'bild.svg', 'application/octet-stream') === 'x/bild.svg.bin');
  const odd = { toString: 1, valueOf: 1 }; ok('a name that is no text', oneLine(odd) === '' && oneLine(undefined) === '' && safeName(odd, 'Projekt') === 'Projekt' && safeName(undefined, 'Projekt') === 'Projekt');
  let page = ''; try { page = overviewPage({ name: 'W', at: new Date(), missing: 0, spools: [{ label: odd, material: odd, brand: odd, colorHex: odd, remainingGrams: odd }], projects: [{ name: odd, description: odd, notes: odd, stage: odd, type: odd, progress: odd, archivedAt: odd, milestones: [{ title: odd }], experiences: [odd], pictures: [], attached: [{ name: 'x', file: null, inJson: true }] }, { createdAt: odd, pictures: [], attached: [] }] }); } catch (e) { page = String(e); }
  ok('the page shows entries whose fields are no text', page.includes('Ohne Namen') && page.includes('das Bild steht in werkstatt.json'), page.slice(0, 100));
  let turns = 0; const beat = setInterval(() => { turns += 1; }, 5); const zip = zipWriter(new Writable({ highWaterMark: 1e9, write: (_c, _e, done) => done() })); const t0 = Date.now(); while (Date.now() - t0 < 300) await zip.buffer('a.png', Buffer.alloc(70)); clearInterval(beat);
  ok('thousands of small entries let other requests in between', turns >= 5, `${turns} turns in 300 ms`);
}

// ---- this file never passes without having checked: next to a server folder without packages it fails and says what to do ----
{
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'wb-ohne-')); fs.mkdirSync(path.join(dir, 'scripts')); fs.mkdirSync(path.join(dir, 'server'));
  const copy = path.join(dir, 'scripts', 'server-schutz-test.mjs'); fs.copyFileSync(fileURLToPath(import.meta.url), copy);
  const r = spawnSync(process.execPath, [copy], { encoding: 'utf8' }); fs.rmSync(dir, { recursive: true, force: true });
  ok('without the packages of the server this test fails instead of passing unchecked', r.status === 1 && /npm ci in server\//.test(r.stderr) && !/^\s*OK\b/mi.test(r.stdout), `${r.status} ${r.stdout}${r.stderr}`);
}
console.log(bad ? `${bad} FAIL` : 'alles bestanden'); process.exit(bad ? 1 : 0);
