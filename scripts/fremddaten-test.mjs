#!/usr/bin/env node
// Foreign data (an import, a shared workshop, an old browser) of any shape: normalizeState gives something every page can draw.
// A wrong type in one entry took down the print page of every member (review of 30 Dec, W7).  node scripts/fremddaten-test.mjs
import assert from 'node:assert/strict'; import { createServer } from 'vite'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const vite = await createServer({ root: path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), server: { middlewareMode: true, hmr: false, watch: null }, appType: 'custom', logLevel: 'error', optimizeDeps: { noDiscovery: true } });
let n = 0; const ok = (was) => { n++; console.log('OK  ' + was); };
try {
  const { normalizeState } = await vite.ssrLoadModule('/src/store.ts'); const at = '2026-12-30T10:00:00.000Z'; const GIFT = [{ a: 1 }, [1], 7, true, null, () => 1];
  const text = (v) => v === undefined || typeof v === 'string';
  for (const g of GIFT) {
    const s = normalizeState({ devices: [{ id: 'd', name: g, model: g, kind: g, status: g, nozzle: g, notes: g, parentId: g, bambuId: g, location: g, maintenance: g }], appointments: [{ id: 'a', at, title: g, kind: g }], spools: [{ id: 's', label: g, material: g, brand: g, colorHex: g, location: g }], prints: [{ id: 'p', name: g, result: g, material: g }], tasks: [{ id: 't', title: g, spoolId: g }], projects: [{ id: 'x', name: g, notes: g, description: g, stage: g }], shopping: [{ id: 'h', title: g, qty: g, url: g }] });
    const d = s.devices[0]; assert.ok([d.name, d.model, d.status, d.kind, d.location, d.nozzle, d.notes, d.parentId, d.bambuId].every(text), JSON.stringify(d)); assert.ok(['bereit', 'verfügbar'].includes(d.status));
    assert.equal(s.appointments[0].title, 'Termin'); assert.equal(s.appointments[0].kind, 'termin');
    assert.ok([s.spools[0].label, s.spools[0].material, s.spools[0].colorHex, s.prints[0].name, s.prints[0].material, s.tasks[0].title, s.tasks[0].spoolId, s.projects[0].name, s.projects[0].notes, s.projects[0].stage, s.shopping[0].title, s.shopping[0].url].every(text));
  }
  ok('names, states and texts of the wrong type become the plain default');
  // the parts inside an entry: an object as the title of a history step stopped the page of the project in every member's browser
  for (const g of GIFT) {
    const s = normalizeState({ projects: [{ id: 'x', name: 'n', milestones: [{ id: 'm', title: g, foo: g }], versions: [{ id: 'v', label: g, notes: g, dims: g, material: g, settings: g, status: g, changes: [g, 'gut'] }], files: [{ id: 'f', name: g, kind: g, createdAt: g }], history: [{ id: 'h', at: g, type: g, title: g, detail: g }], requiredSpools: [{ spoolId: g, grams: 5 }] }], reports: [{ id: 'r', projectId: 'x', result: g, completedAt: g, lessons: [g, 'gut'], versionsUsed: [g] }] });
    const p = s.projects[0]; const flach = (o, texte) => texte.every((k) => text(o[k])) && Object.entries(o).every(([k, v]) => ['changes', 'lessons', 'versionsUsed'].includes(k) || v === null || typeof v !== 'object');
    assert.ok(flach(p.milestones[0], ['title']) && flach(p.versions[0], ['label', 'notes', 'dims', 'material', 'settings', 'status']) && flach(p.files[0], ['name', 'kind']) && flach(p.history[0], ['title', 'detail', 'at', 'type']) && flach(p.requiredSpools[0], ['spoolId']) && flach(s.reports[0], ['result', 'completedAt']), JSON.stringify(s));
    assert.deepEqual(p.versions[0].changes, ['gut']); assert.deepEqual(s.reports[0].lessons, ['gut']); assert.deepEqual(s.reports[0].versionsUsed, []);
  }
  { const h = { id: 'h', at, type: 'notiz', title: 't', detail: 'd' }, v = { id: 'v', label: 'v1', status: 'aktuell', createdAt: at, changes: ['a'], notes: 'n' }; const p = normalizeState({ projects: [{ id: 'x', name: 'n', history: [h], versions: [v] }] }).projects[0]; assert.deepEqual(p.history[0], h); assert.deepEqual(p.versions[0], v); }
  ok('the parts of a project and a report too, and good ones keep what they say');
  const gut = { id: 'd', name: 'X1C', model: 'M', kind: 'drucker', status: 'im Einsatz', nozzle: '0,4 mm', notes: 'n', parentId: 'p', bambuId: 'b', location: 'l', hoursTotal: 3, maintenance: [] }; const e = normalizeState({ devices: [gut] }).devices[0];
  for (const k of ['name', 'status', 'nozzle', 'notes', 'parentId', 'bambuId']) assert.equal(e[k], gut[k]); ok('a good device keeps what it says');
  assert.equal(normalizeState({ appointments: [{ id: 'a', at, title: 'Kurs', kind: 'erinnerung' }] }).appointments[0].kind, 'erinnerung'); ok('a good appointment too');
  for (const g of GIFT) assert.doesNotThrow(() => normalizeState(Object.fromEntries(['devices', 'appointments', 'spools', 'prints', 'tasks', 'projects', 'shopping', 'reports', 'energy', 'settings'].map((k) => [k, g])))); assert.doesNotThrow(() => normalizeState(null)); ok('whole lists of the wrong type do not throw');
  const p = normalizeState(JSON.parse('{"projects":[{"id":"x","__proto__":{"boese":1},"constructor":{"prototype":{"boese":1}}}]}')); assert.equal({}.boese, undefined); assert.equal(p.projects.length, 1); ok('no entry reaches the prototype of everything');
  for (const g of ['x', { a: 1 }, 7]) { const e = normalizeState({ settings: { season: g, theme: g, motion: g } }).settings; assert.deepEqual([e.season, e.theme, e.motion], ['auto', 'auto', 'auto']); } assert.equal(normalizeState({ settings: { season: 'winter', theme: 'dunkel', motion: 'reduziert' } }).settings.season, 'winter'); ok('an unknown season, tone or motion becomes automatic (one bad word made every page crash)');
  // the crash page: the record of the sync goes before the workshop, or the next start deletes the workshop in the account
  const { recordsOf } = await vite.ssrLoadModule('/src/ui/ErrorBoundary.tsx'); const { readFileSync } = await import('node:fs'); const eb = readFileSync(new URL('../src/ui/ErrorBoundary.tsx', import.meta.url), 'utf8');
  assert.ok(recordsOf('3druckwerkbank:echt:v1').includes('3druckwerkbank:live')); assert.deepEqual(recordsOf('3druckwerkbank:v1'), []); assert.ok(eb.indexOf('for (const k of recordsOf(storageName)) localStorage.removeItem(k)') > 0 && eb.indexOf('for (const k of recordsOf(storageName)) localStorage.removeItem(k)') < eb.indexOf('localStorage.removeItem(storageName)') && eb.includes('Storage.prototype.setItem = ')); ok('„Bereich zurücksetzen“ takes the record of the sync away first');
  const { sicherungText } = await vite.ssrLoadModule('/src/lib/sicherung.ts'); const { deflateRawSync, crc32 } = await import('node:zlib');
  const zip = (roh) => { const d = deflateRawSync(roh), nm = Buffer.from('werkstatt.json'), l = Buffer.alloc(30), z = Buffer.alloc(46), e = Buffer.alloc(22); l.writeUInt32LE(0x04034b50, 0); l.writeUInt16LE(8, 8); l.writeUInt32LE(d.length, 18); l.writeUInt16LE(nm.length, 26); z.writeUInt32LE(0x02014b50, 0); z.writeUInt32LE(crc32(roh), 16); z.writeUInt16LE(8, 10); z.writeUInt32LE(d.length, 20); z.writeUInt16LE(nm.length, 28); const vor = 30 + nm.length + d.length; e.writeUInt32LE(0x06054b50, 0); e.writeUInt16LE(1, 8); e.writeUInt16LE(1, 10); e.writeUInt32LE(46 + nm.length, 12); e.writeUInt32LE(vor, 16); return new Uint8Array(Buffer.concat([l, nm, d, z, nm, e])); };
  const gut2 = JSON.stringify({ projects: [], note: 'ä€'.repeat(70000) }); assert.equal(await sicherungText(zip(gut2)), gut2); await assert.rejects(() => sicherungText(zip(Buffer.alloc(70 * 1024 * 1024))), /zu groß/); ok('a backup unpacks as before, a small file that unpacks to more than 64 MB is refused');
  console.log(`${n} OK`);
} finally { await vite.close(); }
