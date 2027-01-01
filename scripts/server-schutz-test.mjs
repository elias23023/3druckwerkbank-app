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
const { mountFiles } = await load('files.js'); const { mountWorkshops } = await load('workshops.js'); const { addReport, MAX_PICTURE } = await load('bambu.js'); const { oneLine } = await load('text.js');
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
