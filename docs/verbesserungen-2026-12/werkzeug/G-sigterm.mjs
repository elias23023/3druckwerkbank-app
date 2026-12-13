// What happens to a write in flight and to open live channels when the own instance gets SIGTERM.
// The write is held in the middle (a row lock of another session on entry number 1500 of 2000), then the server is signalled.
import { createRequire } from 'node:module'; import { execSync } from 'node:child_process'; import http from 'node:http'; import fs from 'node:fs';
const require = createRequire(new URL('./tv/', import.meta.url)); const mysql = require('mysql2/promise'); const e = process.env;
const O = 'http://localhost:3112'; const PID = Number(fs.readFileSync(new URL('./server.pid', import.meta.url), 'utf8').trim());
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const db = await mysql.createConnection({ host: '127.0.0.1', port: 3306, database: e.DB_NAME, user: e.DB_USER, password: e.DB_PASS, charset: 'utf8mb4' });
const r0 = await fetch(O + '/api/auth/login', { method: 'POST', headers: { Origin: O, 'Content-Type': 'application/json' }, body: JSON.stringify({ email: 'nutzer1@example.com', password: e.GPW }) }); const cookie = r0.headers.get('set-cookie').split(';')[0]; await r0.arrayBuffer();
const post = (ops) => fetch(O + '/api/workshops/201/ops', { method: 'POST', headers: { Origin: O, Cookie: cookie, 'Content-Type': 'application/json' }, body: JSON.stringify({ client: 'sig', ops }) });
const op = (i, title) => ({ coll: 'tasks', id: `sig-${i}`, value: { id: `sig-${i}`, title, done: false, kind: 'allgemein', order: i, createdAt: '2026-12-12T21:00:00.000Z' } });
// 1. the entries exist (title ALT)
const first = await post(Array.from({ length: 2000 }, (_, i) => op(i, 'ALT'))); console.log('angelegt:', first.status, JSON.stringify(await first.json()));
const [[w0]] = await db.query('SELECT rev FROM workshops WHERE id = 201');
// 2. a live channel
const sse = { ended: null, got: 0 }; const t0 = performance.now();
const sreq = http.request({ host: '127.0.0.1', port: 3112, path: '/api/workshops/201/events', headers: { Cookie: cookie }, agent: false }, (res) => { res.on('data', () => { sse.got += 1; }); res.on('end', () => { sse.ended = `end nach ${Math.round(performance.now() - t0)} ms`; }); res.on('error', (err) => { sse.ended = `error ${err.code} nach ${Math.round(performance.now() - t0)} ms`; }); res.on('aborted', () => { sse.ended ??= `aborted nach ${Math.round(performance.now() - t0)} ms`; }); });
sreq.on('error', (err) => { sse.ended ??= `error ${err.code}`; }); sreq.end(); await sleep(400);
// 3. another session holds entry 1500
await db.query('START TRANSACTION'); await db.query("SELECT id FROM items WHERE workshop_id = 201 AND coll = 'tasks' AND id = 'sig-1500' FOR UPDATE");
// 4. the write: stops at entry 1500 with 1500 changed rows in its open transaction
const tw = performance.now(); let result = '';
const write = post(Array.from({ length: 2000 }, (_, i) => op(i, 'NEU'))).then(async (r) => { result = `Antwort ${r.status} ${JSON.stringify(await r.json())}`; }).catch((err) => { result = `Fehler beim Aufrufer: ${err.cause?.code ?? err.message} nach ${Math.round(performance.now() - tw)} ms`; });
await sleep(1500);
const trxOut = execSync("mariadb -uroot -N -e \"SELECT COUNT(*), COALESCE(MAX(trx_rows_modified), 0) FROM information_schema.innodb_trx WHERE trx_state = 'LOCK WAIT'\"").toString().trim().split(/\s+/); const trx = { n: trxOut[0], rows_mod: trxOut[1] };
console.log(`vor dem Signal: wartende Transaktionen ${trx.n}, darin geänderte Zeilen ${trx.rows_mod}, Antwort bisher: ${result || '(keine, die Anfrage hängt)'}`);
// 5. SIGTERM
const ts = performance.now(); process.kill(PID, 'SIGTERM'); let gone = -1;
for (let i = 0; i < 100; i += 1) { if (!fs.existsSync(`/proc/${PID}`)) { gone = Math.round(performance.now() - ts); break; } await sleep(20); }
await write; await sleep(300);
console.log(`SIGTERM: Prozess beendet nach ${gone} ms; Schreibanfrage: ${result}; Live-Kanal: ${sse.ended ?? 'noch offen'}`);
await db.query('ROLLBACK'); await sleep(500);
const [[neu]] = await db.query("SELECT COUNT(*) AS n FROM items WHERE workshop_id = 201 AND coll = 'tasks' AND id LIKE 'sig-%' AND json LIKE '%NEU%'");
const [[alt]] = await db.query("SELECT COUNT(*) AS n FROM items WHERE workshop_id = 201 AND coll = 'tasks' AND id LIKE 'sig-%' AND json LIKE '%ALT%'");
const [[w1]] = await db.query('SELECT rev FROM workshops WHERE id = 201');
console.log(`danach in der Datenbank: ${neu.n} Einträge mit NEU, ${alt.n} mit ALT; Revision ${w0.rev} -> ${w1.rev}`);
await db.end(); sreq.destroy(); process.exit(0);
