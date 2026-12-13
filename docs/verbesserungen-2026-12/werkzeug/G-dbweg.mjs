// The database goes away for a moment (the account of the own instance is locked and its connections are cut), then comes back.
// Reports what the server answers meanwhile and whether it recovers by itself. Usage: node dbweg.mjs
import { execSync } from 'node:child_process'; import fs from 'node:fs'; import http from 'node:http';
const O = 'http://localhost:3112'; const e = process.env; const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const root = (sql) => execSync(`mariadb -uroot -N -e "${sql}"`).toString().trim();
const lock = (on) => { root(`ALTER USER 'wb_audit_g'@'127.0.0.1' ACCOUNT ${on ? 'LOCK' : 'UNLOCK'}; ALTER USER 'wb_audit_g'@'localhost' ACCOUNT ${on ? 'LOCK' : 'UNLOCK'};`); };
const cut = () => { const ids = root("SELECT id FROM information_schema.processlist WHERE user = 'wb_audit_g'").split('\n').filter(Boolean); for (const id of ids) { try { root(`KILL ${Number(id)}`); } catch { /* gone */ } } return ids.length; };
const r0 = await fetch(O + '/api/auth/login', { method: 'POST', headers: { Origin: O, 'Content-Type': 'application/json' }, body: JSON.stringify({ email: 'nutzer1@example.com', password: e.GPW }) }); const cookie = r0.headers.get('set-cookie').split(';')[0]; await r0.arrayBuffer();
async function ask(label, path, withCookie = true, init = {}) {
  const t = performance.now();
  try { const r = await fetch(O + path, { ...init, headers: { Origin: O, ...(withCookie ? { Cookie: cookie } : {}), ...(init.headers ?? {}) }, signal: AbortSignal.timeout(20_000) }); const b = (await r.text()).replace(/\s+/g, ' '); const sc = r.headers.get('set-cookie'); console.log(`  ${String(r.status).padEnd(4)} ${label.padEnd(44)} ${String(Math.round(performance.now() - t)).padStart(5)} ms  ${b.slice(0, 150)}${sc ? '  [Set-Cookie: ' + sc.split(';')[0].slice(0, 16) + '…]' : ''}`); return r.status; }
  catch (err) { console.log(`  ERR  ${label.padEnd(44)} ${String(Math.round(performance.now() - t)).padStart(5)} ms  ${err.name} ${err.cause?.code ?? ''}`); return 0; }
}
const round = async (title) => {
  console.log(title);
  await ask('GET /api/health ohne Cookie', '/api/health', false);
  await ask('GET /api/health mit Sitzung', '/api/health');
  await ask('GET /api/auth/me mit Sitzung', '/api/auth/me');
  await ask('GET /api/workshops', '/api/workshops');
  await ask('GET /api/workshops/201/items?since=7839', '/api/workshops/201/items?since=7839');
  await ask('POST /api/workshops/201/ops', '/api/workshops/201/ops', true, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ client: 'dbweg', ops: [{ coll: 'tasks', id: 'dbweg', value: { id: 'dbweg', title: 'x', done: false, kind: 'allgemein', order: 1, createdAt: '2026-12-12T21:00:00.000Z' } }] }) });
  await ask('POST /api/auth/login (richtiges Passwort)', '/api/auth/login', false, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: 'nutzer2@example.com', password: e.GPW }) });
  await ask('GET / (Seite)', '/', false);
};
// a live channel that is open before the outage
const sse = { got: [], ended: null }; const sreq = http.request({ host: '127.0.0.1', port: 3112, path: '/api/workshops/201/events', headers: { Cookie: cookie }, agent: false }, (res) => { res.setEncoding('utf8'); res.on('data', (d) => sse.got.push(d.trim().slice(0, 40))); res.on('end', () => { sse.ended = 'end'; }); res.on('error', (err) => { sse.ended = err.code; }); }); sreq.on('error', (err) => { sse.ended = err.code; }); sreq.end();
await round('--- vorher (Datenbank da)');
lock(true); const n = cut(); await sleep(300);
console.log(`\n>>> Konto der Datenbank gesperrt, ${n} Verbindungen getrennt`);
await round('--- Datenbank weg');
await sleep(500); await round('--- Datenbank weg, zweite Runde');
console.log(`  Live-Kanal von vorher: ${sse.ended ? 'beendet (' + sse.ended + ')' : 'noch offen'}, Meldungen ${JSON.stringify(sse.got)}`);
lock(false); console.log('\n>>> Konto wieder frei'); const t = performance.now();
let ok = 0; for (let i = 0; i < 60; i += 1) { const r = await fetch(O + '/api/workshops', { headers: { Cookie: cookie } }).catch(() => null); if (r) await r.arrayBuffer(); if (r?.status === 200) { ok = Math.round(performance.now() - t); break; } await sleep(250); }
console.log(`  erste gute Antwort von /api/workshops nach ${ok} ms (0 = nie innerhalb von 15 s)`);
await round('--- danach');
console.log(`  Live-Kanal von vorher: ${sse.ended ? 'beendet (' + sse.ended + ')' : 'noch offen'}`);
sreq.destroy(); process.exit(0);
