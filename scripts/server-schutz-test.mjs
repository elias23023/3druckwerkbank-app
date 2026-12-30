// What keeps one account (or one printer) from filling the server: open files, slow live channels, the picture of a printer, names
// that lie. Without a server and a database: the routes are mounted on a small Express app with made-up answers.
//   node scripts/server-schutz-test.mjs
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { pathToFileURL, fileURLToPath } from 'node:url';

const server = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'server');
if (!fs.existsSync(path.join(server, 'node_modules', 'express'))) { console.log('übersprungen: server/node_modules fehlt (npm ci in server/)'); process.exit(0); }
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
  await wait(300); let open = 0;
  if (fs.existsSync('/proc/self/fd')) for (const f of fs.readdirSync('/proc/self/fd')) { try { if (fs.readlinkSync(`/proc/self/fd/${f}`).startsWith(dir)) open += 1; } catch { /* closed meanwhile */ } }
  ok('12 downloads broken off leave no file open', open === 0, `${open} open`);
  const whole = await fetch(`http://127.0.0.1:${port}/api/files/${id}`).then((r) => r.arrayBuffer()); ok('a whole download arrives whole', whole.byteLength === 20 * 1024 * 1024);
  srv.closeAllConnections(); srv.close(); fs.rmSync(dir, { recursive: true, force: true });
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
console.log(bad ? `${bad} FAIL` : 'alles bestanden'); process.exit(bad ? 1 : 0);
