// Measures the slow paths of the own instance (port 3112) at the seeded size. Usage: node messen.mjs [teil …]
//   teile: lesen ops gross foto  (default: lesen ops)
import fs from 'node:fs';
const H = process.env.GHOST ?? 'http://localhost:3112'; const PID = fs.readFileSync(new URL('./server.pid', import.meta.url), 'utf8').trim();
const parts = process.argv.slice(2).length ? process.argv.slice(2) : ['lesen', 'ops'];
const rss = () => { const s = fs.readFileSync(`/proc/${PID}/status`, 'utf8'); const g = (k) => Math.round(Number(new RegExp(`${k}:\\s+(\\d+)`).exec(s)?.[1] ?? 0) / 1024); return { rss: g('VmRSS'), peak: g('VmHWM') }; };
const med = (a) => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)];
let cookie = '';
async function call(path, { json, method } = {}) {
  const t = performance.now();
  const r = await fetch(H + '/api' + path, { method: method ?? (json ? 'POST' : 'GET'), headers: { Origin: H, ...(cookie ? { Cookie: cookie } : {}), ...(json ? { 'Content-Type': 'application/json' } : {}) }, body: json ? JSON.stringify(json) : undefined });
  const set = r.headers.get('set-cookie'); if (set) cookie = set.split(';')[0];
  const buf = Buffer.from(await r.arrayBuffer()); const ms = performance.now() - t;
  return { status: r.status, ms, bytes: buf.length, text: () => buf.toString('utf8'), json: () => JSON.parse(buf.toString('utf8')) };
}
async function login(email) { const r = await call('/auth/login', { json: { email, password: process.env.GPW } }); if (r.status !== 200) throw new Error(`login ${r.status} ${r.text().slice(0, 100)}`); }
async function three(label, fn) { const ms = [], extra = []; for (let i = 0; i < 3; i += 1) { const r = await fn(i); ms.push(r.ms); extra.push(r); } const r = extra[0]; const m = rss(); console.log(`${label.padEnd(46)} ${r.status}  ${String(Math.round(med(ms))).padStart(6)} ms (alle: ${ms.map((x) => Math.round(x)).join(', ')})  ${(r.bytes / 1048576).toFixed(2)} MB  RSS ${m.rss} MB, Spitze ${m.peak} MB`); return extra; }

console.log(`Last: ${fs.readFileSync('/proc/loadavg', 'utf8').trim()}  RSS am Anfang ${rss().rss} MB`);
await login('nutzer1@example.com');
if (parts.includes('lesen')) {
  await three('GET /workshops', () => call('/workshops'));
  await three('GET /health', () => call('/health'));
  await three('GET 201/items?since=7800 (38 Zeilen)', () => call('/workshops/201/items?since=7800'));
  await three('GET 201/items?since=3900 (halb)', () => call('/workshops/201/items?since=3900'));
  await three('GET 201/items?since=0 (20 000 Einträge)', () => call('/workshops/201/items?since=0'));
  await three('GET 201/files/usage (600 Dateien)', () => call('/workshops/201/files/usage'));
  await three('GET 201/members', () => call('/workshops/201/members'));
}
if (parts.includes('foto')) {
  await three('GET 202/items?since=0 (400 Fotos, 78 MB)', () => call('/workshops/202/items?since=0'));
}
if (parts.includes('ops')) {
  const task = (i, n) => ({ coll: 'tasks', id: `neu-${n}-${i}`, value: { id: `neu-${n}-${i}`, title: `Aufgabe ${i} Lauf ${n}`, done: false, kind: 'allgemein', order: i, createdAt: '2026-12-12T20:00:00.000Z' } });
  for (const n of [1, 30, 300, 2000]) await three(`POST 201/ops mit ${n} neuen Einträgen`, (k) => call('/workshops/201/ops', { json: { client: 'messung', ops: Array.from({ length: n }, (_, i) => task(i, `${n}-${k}`)) } }));
  await three('POST 201/ops mit 300 geänderten Einträgen', (k) => call('/workshops/201/ops', { json: { client: 'messung', ops: Array.from({ length: 300 }, (_, i) => ({ ...task(i, '300-0'), value: { ...task(i, '300-0').value, done: k % 2 === 0 } })) } }));
  const print = (i) => ({ coll: 'prints', id: `p-${i}`, value: { id: `p-${i}`, title: 'Druck', status: 'läuft', booked: false } });
  await three('POST 201/ops mit 300 Drucken (Schutz gebuchter)', () => call('/workshops/201/ops', { json: { client: 'messung', ops: Array.from({ length: 300 }, (_, i) => print(i * 7)) } }));
}
console.log(`Last: ${fs.readFileSync('/proc/loadavg', 'utf8').trim()}  RSS am Ende ${rss().rss} MB, Spitze ${rss().peak} MB`);
