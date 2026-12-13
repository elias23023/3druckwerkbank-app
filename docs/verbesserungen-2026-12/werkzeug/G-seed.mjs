// Seeds the audit database wb_audit_g with a realistic large stock. Reads the connection from the environment (env file of this folder).
// Usage: node seed.mjs   (run from the audit folder; mysql2 and bcryptjs come from tv/node_modules)
import { createRequire } from 'node:module';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
const require = createRequire(new URL('./tv/', import.meta.url));
const mysql = require('mysql2/promise');
const bcrypt = require('bcryptjs');

const e = process.env;
const db = await mysql.createConnection({ host: '127.0.0.1', port: 3306, database: e.DB_NAME, user: e.DB_USER, password: e.DB_PASS, charset: 'utf8mb4', timezone: 'Z', dateStrings: true });
const USERS = 200, SHARED = 100, ITEMS = 200_000, FILES = 5000, MANY = 100_000;
const BIG = USERS + 1;      // shared workshop with 20 000 small entries
const PHOTO = USERS + 2;    // shared workshop with 400 projects, each with an embedded photo of about 200 kB
let seedNo = 1; const rnd = () => { seedNo = (seedNo * 1103515245 + 12345) & 0x7fffffff; return seedNo / 0x7fffffff; }; // repeatable
const pick = (a) => a[Math.floor(rnd() * a.length)];
const hex = (n) => crypto.randomBytes(n).toString('hex');
const bulk = async (sql, rows, size = 1000) => { for (let i = 0; i < rows.length; i += size) await db.query(sql, [rows.slice(i, i + size)]); };
const t0 = Date.now(); const log = (s) => console.log(`${((Date.now() - t0) / 1000).toFixed(1)} s  ${s}`);

// ---- accounts (one password for all, from the environment) ----
const hash = bcrypt.hashSync(e.GPW, 12);
await bulk('INSERT INTO users (id, email, password_hash, name, email_verified, created_at) VALUES ?', Array.from({ length: USERS }, (_, i) => [i + 1, `nutzer${i + 1}@example.com`, hash, `Nutzer ${i + 1}`, 1, '2026-06-01 10:00:00']));
log('users');

// ---- workshops and members ----
const ws = []; const members = [];
for (let u = 1; u <= USERS; u += 1) { ws.push([u, u, 'Meine Werkstatt', 0, 1]); members.push([u, u, 'owner']); }
for (let k = 1; k <= SHARED; k += 1) {
  const id = USERS + k; const owner = id === BIG || id === PHOTO ? 1 : 1 + Math.floor(rnd() * USERS);
  ws.push([id, owner, `Gemeinsame Werkstatt ${k}`, 0, 0]); members.push([id, owner, 'owner']);
  const extra = new Set(); const n = 1 + Math.floor(rnd() * 6); while (extra.size < n) { const x = 1 + Math.floor(rnd() * USERS); if (x !== owner) extra.add(x); }
  for (const x of extra) members.push([id, x, rnd() < 0.7 ? 'editor' : 'reader']);
}
await bulk('INSERT INTO workshops (id, owner_id, name, rev, personal) VALUES ?', ws);
await bulk('INSERT INTO members (workshop_id, user_id, role) VALUES ?', members);
log(`workshops ${ws.length}, members ${members.length}`);

// ---- files: rows for 5000 files; 4000 are shown by a project, 1000 are orphans ----
const fileRows = []; const refsOf = new Map(); // workshop id -> file ids that projects point to
const orphanRows = [];
const fileWs = (i) => (i < 600 ? BIG : i < 900 ? PHOTO : 1 + Math.floor(rnd() * (USERS + SHARED)));
for (let i = 0; i < FILES; i += 1) {
  const id = hex(16); const w = fileWs(i); const orphan = i % 5 === 4; const old = i % 10 === 9; // every tenth: an orphan older than the waiting time, marked long ago
  const created = old ? '2026-09-20 08:00:00' : orphan ? '2026-12-05 08:00:00' : '2026-10-15 08:00:00';
  fileRows.push([id, w, `foto-${i}.jpg`, 'image/jpeg', 150_000 + Math.floor(rnd() * 600_000), 1, created]);
  if (!orphan) { const l = refsOf.get(w) ?? []; l.push(id); refsOf.set(w, l); } else if (old) orphanRows.push([id, '2026-10-25 08:00:00']);
}
await bulk('INSERT INTO files (id, workshop_id, name, mime, size, created_by, created_at) VALUES ?', fileRows);
await bulk('INSERT INTO file_orphans (file_id, since) VALUES ?', orphanRows);
log(`files ${fileRows.length}, marked orphans ${orphanRows.length}`);
// a few real files on disk, so reading works (workshop BIG)
if (e.FILES_DIR) { const d = path.join(e.FILES_DIR, String(BIG)); fs.mkdirSync(d, { recursive: true }); const jpg = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), crypto.randomBytes(200_000)]); for (const r of fileRows.filter((r) => r[1] === BIG).slice(0, 20)) { fs.writeFileSync(path.join(d, r[0]), jpg); await db.query('UPDATE files SET size = ? WHERE id = ?', [jpg.length, r[0]]); } }

// ---- entries ----
const iso = (d) => new Date(Date.UTC(2026, 5, 1) + d * 86400_000).toISOString();
const words = 'Halterung Gehäuse Deckel Winkel Adapter Klemme Schublade Organizer Lampe Griff Rahmen Sockel Blende Kabelführung Ständer'.split(' ');
const text = (n) => Array.from({ length: n }, () => pick(words)).join(' ');
const make = {
  projects: (id, files) => ({ id, title: `${pick(words)} ${id}`, stage: pick(['Idee', 'Konstruktion', 'Druck', 'Nacharbeit', 'Abgeschlossen']), createdAt: iso(rnd() * 180), updatedAt: iso(180), goal: text(12), notes: text(40), tags: [pick(words), pick(words)], island: { kind: 'bibliothek', libraryId: 'werkstatt' },
    milestones: Array.from({ length: 5 }, (_, i) => ({ id: `m${i}`, title: text(3), done: rnd() < 0.5, order: i })), versions: Array.from({ length: 3 }, (_, i) => ({ id: `v${i}`, label: `V${i + 1}`, status: 'aktuell', createdAt: iso(rnd() * 180), changes: [text(6), text(5)], notes: text(15) })),
    history: Array.from({ length: 12 }, (_, i) => ({ id: `h${i}`, at: iso(rnd() * 180), type: 'notiz', title: text(4), detail: text(14) })), requiredSpools: [{ spoolId: 's-1', grams: 120 }],
    files: files.map((f, i) => ({ id: `f${i}`, name: `foto-${i}.jpg`, kind: 'foto', createdAt: iso(rnd() * 180), dataUrl: f })) }),
  devices: (id) => ({ id, name: `Drucker ${id}`, kind: 'drucker', model: 'P1S', status: 'bereit', notes: text(10), maintenance: Array.from({ length: 6 }, (_, i) => ({ id: `w${i}`, title: text(3), everyDays: 30, due: iso(200), note: text(4) })) }),
  spools: (id) => ({ id, name: `PLA ${pick(words)}`, material: 'PLA', color: '#3a7bd5', vendor: 'Bambu', initial: 1000, rest: Math.floor(rnd() * 1000), reserved: 0, used: 0, location: text(2), price: 24.9, opened: iso(rnd() * 180) }),
  tasks: (id) => ({ id, title: text(5), done: rnd() < 0.6, kind: 'allgemein', order: Math.floor(rnd() * 100), createdAt: iso(rnd() * 180), projectId: `p-${Math.floor(rnd() * 50)}` }),
  prints: (id) => ({ id, projectId: `p-${Math.floor(rnd() * 50)}`, title: text(4), status: pick(['fertig', 'geplant', 'fehlgeschlagen']), deviceId: 'd-1', spoolId: 's-1', grams: Math.floor(rnd() * 300), minutes: Math.floor(rnd() * 600), startedAt: iso(rnd() * 180), booked: true, notes: text(12), settings: text(8) }),
  reports: (id) => ({ id, projectId: `p-${Math.floor(rnd() * 50)}`, title: text(4), summary: text(60), learned: [text(10), text(9), text(11)], createdAt: iso(rnd() * 180) }),
  appointments: (id) => ({ id, title: text(3), at: iso(rnd() * 220), kind: 'termin' }),
  shopping: (id) => ({ id, title: text(3), qty: '1', price: 9.9, url: 'https://example.com/artikel', done: rnd() < 0.5 }),
  energy: (id) => ({ id, at: iso(rnd() * 180), wh: Math.floor(rnd() * 900), pricePerKwh: 0.28, source: 'messung', note: text(3) }),
};
const mix = [['tasks', 30], ['prints', 25], ['energy', 15], ['spools', 8], ['projects', 6], ['shopping', 6], ['appointments', 5], ['reports', 3], ['devices', 2]];
const collOf = () => { let x = rnd() * 100; for (const [c, w] of mix) { x -= w; if (x < 0) return c; } return 'tasks'; };
const photo = `data:image/jpeg;base64,${crypto.randomBytes(150_000).toString('base64')}`; // about 200 kB of text

let total = 0; const revOf = new Map();
async function fill(w, n, opts = {}) {
  const rows = []; let rev = 0; let left = 0; const refs = [...(refsOf.get(w) ?? [])];
  for (let i = 0; i < n; i += 1) {
    if (left === 0) { rev += 1; left = opts.perRev ?? (1 + Math.floor(rnd() * 4)); } left -= 1; // a few entries share one revision (one request)
    const coll = opts.coll ?? collOf(); const id = `${coll[0]}-${i}`;
    const dead = !opts.coll && rnd() < 0.1; // a tenth are deleted entries that stay as marks
    let value = null;
    if (!dead) { const f = coll === 'projects' ? (opts.photo ? [photo] : refs.splice(0, opts.filesPer ?? 3).map((x) => `/api/files/${x}`)) : []; value = make[coll](id, f); }
    rows.push([w, coll, id, value === null ? null : JSON.stringify(value), rev, dead ? 1 : 0, 1, '2026-11-20 12:00:00']);
  }
  // files nobody placed yet: one more project that shows them all
  if (refs.length) { rev += 1; rows.push([w, 'projects', 'p-rest', JSON.stringify(make.projects('p-rest', refs.map((x) => `/api/files/${x}`))), rev, 0, 1, '2026-11-20 12:00:00']); }
  rows.push([w, 'settings', 'u1', JSON.stringify({ theme: 'dunkel', location: { name: 'Ort', lat: 48.2, lon: 16.4 }, pricePerKwh: 0.28 }), rev, 0, 1, '2026-11-20 12:00:00']);
  await bulk('INSERT INTO items (workshop_id, coll, id, json, rev, deleted, updated_by, updated_at) VALUES ?', rows, opts.photo ? 20 : 1000);
  revOf.set(w, rev); total += rows.length;
}
await fill(BIG, 20_000, { filesPer: 1 }); log('big workshop (20 000 entries)');
await fill(PHOTO, 400, { coll: 'projects', photo: true, perRev: 1 }); log('photo workshop (400 projects with a picture of 200 kB)');
const rest = ITEMS - total; const others = ws.map((r) => r[0]).filter((id) => id !== BIG && id !== PHOTO); const each = Math.floor(rest / others.length);
for (const w of others) await fill(w, each);
for (const [w, rev] of revOf) await db.query('UPDATE workshops SET rev = ? WHERE id = ?', [rev, w]);
log(`entries ${total}`);

// ---- sessions, attempts, invites: 100 000 rows each ----
const dt = (ms) => new Date(ms).toISOString().slice(0, 19).replace('T', ' ');
const now = Date.now();
await bulk('INSERT INTO sessions (token_hash, user_id, created_at, expires_at) VALUES ?', Array.from({ length: MANY }, (_, i) => [hex(32), 1 + (i % USERS), dt(now - 40 * 86400_000), dt(now + (i % 10 < 7 ? 1 : -1) * (1 + (i % 29)) * 86400_000)]), 5000);
log('sessions');
const keys = Array.from({ length: 4000 }, (_, i) => `${pick(['login', 'reg', 'loginfail', 'mail', 'resetreq', 'bambucover', 'invite'])}:${hex(19)}`.slice(0, 45));
await bulk('INSERT INTO attempts (ip, at) VALUES ?', Array.from({ length: MANY }, (_, i) => [keys[i % keys.length], dt(now - Math.floor(rnd() * 3 * 86400_000))]), 5000);
log('attempts');
await bulk('INSERT INTO invites (token_hash, workshop_id, email, role, invited_by, expires_at) VALUES ?', Array.from({ length: MANY }, (_, i) => [hex(32), 1 + (i % (USERS + SHARED)), `gast${i}@example.com`, 'editor', 1, dt(now + (i % 20 === 0 ? 3 : -30) * 86400_000)]), 5000);
log('invites');
await db.query('ANALYZE TABLE users, workshops, members, items, files, file_orphans, sessions, attempts, invites');
await db.end(); log('done');
