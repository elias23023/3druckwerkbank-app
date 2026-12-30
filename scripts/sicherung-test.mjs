// node scripts/sicherung-test.mjs   what a backup file holds before it replaces the workshop (src/lib/sicherung.ts): the name of
// an export, the counts, the warning, and reading werkstatt.json out of the ZIP the app itself writes (src/lib/werkstattpaket.ts).
import { deflateRawSync } from 'node:zlib';
process.env.TZ = 'Europe/Vienna';
const { sicherungName, inhalt, inhaltSatz, warnung, sicherungFehler, sicherungText } = await import('../src/lib/sicherung.ts');
let bad = 0; const ok = (name, good, info = '') => { if (!good) bad += 1; console.log(`${good ? 'OK  ' : 'FAIL'} ${name} ${good ? '' : info}`); };
const J = (x) => JSON.stringify(x);
const tag = (iso) => new Date(iso).toLocaleDateString('de-AT', { day: '2-digit', month: '2-digit' });

ok('the name says which workshop', sicherungName('demo', new Date(2026, 11, 28, 23, 30)) === '3druckwerkbank-beispiel-2026-12-28.json' && sicherungName('echt', new Date(2026, 11, 28, 0, 10)) === '3druckwerkbank-meine-werkstatt-2026-12-28.json' && sicherungName('echt', new Date(2026, 0, 5), 'zip') === '3druckwerkbank-meine-werkstatt-2026-01-05.zip');

const datei = { version: 1, bereich: 'beispiel', projects: [{ id: 'a', updatedAt: '2026-12-20T10:00:00Z' }, { id: 'b', updatedAt: '2026-12-28T09:00:00Z' }, { id: 'c', deletedAt: '2026-12-29T00:00:00Z', updatedAt: '2026-12-29T00:00:00Z' }, null], spools: [{}, {}, {}], prints: [{}], devices: [{}, {}], tasks: [{}] };
let i = inhalt(datei);
ok('counts: projects in the bin and broken entries are left out, the latest change is the date', J(i) === J({ projects: 2, spools: 3, prints: 1, devices: 2, tasks: 1, stand: '2026-12-28T09:00:00Z', bereich: 'demo' }), J(i));
ok('the line', inhaltSatz(i, tag) === '2 Projekte, 3 Rollen, 1 Druck, 2 Geräte, Stand 28.12.', inhaltSatz(i, tag));
ok('an empty workshop: "nichts"', inhaltSatz(inhalt({ version: 1, projects: [] }), tag) === 'nichts' && inhaltSatz(inhalt(null), tag) === 'nichts');
ok('one of each', inhaltSatz(inhalt({ projects: [{}], spools: [{}], prints: [], devices: [{}] }), tag) === '1 Projekt, 1 Rolle, 1 Gerät');
ok('an older file names no workshop', inhalt({ projects: [] }).bereich === undefined && inhalt({ bereich: 'meine-werkstatt' }).bereich === 'echt' && inhalt({ bereich: 'x' }).bereich === undefined);
ok('the example into the own workshop: a warning', /Beispiel-Werkstatt/.test(warnung('demo', 'echt') ?? '') && /ersetzen/.test(warnung('demo', 'echt') ?? ''));
ok('the own workshop into the example: a warning that names the way', /Bereich/.test(warnung('echt', 'demo') ?? ''));
ok('the same workshop or an unnamed file: no warning', warnung('echt', 'echt') === undefined && warnung('demo', 'demo') === undefined && warnung(undefined, 'echt') === undefined);
ok('what is no backup', sicherungFehler('{') === 'Die Datei ist kein gültiges JSON.' && sicherungFehler('{"version":2,"projects":[]}') === 'Das ist keine Sicherung der 3Druckwerkbank.' && sicherungFehler('null') === 'Das ist keine Sicherung der 3Druckwerkbank.' && sicherungFehler(J(datei)) === '');

// ---- the ZIP ----
const enc = new TextEncoder();
ok('a JSON file is read as it is', await sicherungText(enc.encode(J(datei))) === J(datei));
// the archive the app itself writes (no network: the workshop has no server files)
const { werkstattpaket } = await import('../src/lib/werkstattpaket.ts');
const json = JSON.stringify({ ...datei, projects: [{ id: 'a', name: 'Größe „ä“', files: [] }] }, null, 2);
const paket = await werkstattpaket(json, new AbortController().signal, () => true, () => {});
const bytes = new Uint8Array(await paket.blob.arrayBuffer());
ok('the ZIP of the app: werkstatt.json comes back byte for byte', await sicherungText(bytes) === json);
// a hand-made archive, entry deflated (packed again by another tool)
function zip(entries, method) {
  const parts = [], central = []; let off = 0;
  for (const [name, text] of entries) {
    const n = enc.encode(name), raw = enc.encode(text), data = method === 8 ? new Uint8Array(deflateRawSync(raw)) : raw;
    const lh = new DataView(new ArrayBuffer(30)); lh.setUint32(0, 0x04034b50, true); lh.setUint16(8, method, true); lh.setUint32(18, data.length, true); lh.setUint32(22, raw.length, true); lh.setUint16(26, n.length, true);
    parts.push(new Uint8Array(lh.buffer), n, data);
    const ch = new DataView(new ArrayBuffer(46)); ch.setUint32(0, 0x02014b50, true); ch.setUint16(10, method, true); ch.setUint32(20, data.length, true); ch.setUint32(24, raw.length, true); ch.setUint16(28, n.length, true); ch.setUint32(42, off, true);
    central.push(new Uint8Array(ch.buffer), n); off += 30 + n.length + data.length;
  }
  const clen = central.reduce((a, x) => a + x.length, 0);
  const end = new DataView(new ArrayBuffer(22)); end.setUint32(0, 0x06054b50, true); end.setUint16(8, entries.length, true); end.setUint16(10, entries.length, true); end.setUint32(12, clen, true); end.setUint32(16, off, true);
  const all = [...parts, ...central, new Uint8Array(end.buffer)]; const out = new Uint8Array(all.reduce((a, x) => a + x.length, 0)); let p = 0; for (const x of all) { out.set(x, p); p += x.length; } return out;
}
ok('a stored archive with other files first', await sicherungText(zip([['zuordnung.json', '{}'], ['werkstatt.json', json]], 0)) === json);
ok('a deflated archive is read as well', await sicherungText(zip([['werkstatt.json', json]], 8)) === json);
const wirft = async (b) => { try { await sicherungText(b); return ''; } catch (e) { return e.message; } };
ok('a ZIP without werkstatt.json says so', await wirft(zip([['anderes.txt', 'x']], 0)) === 'In diesem ZIP liegt keine werkstatt.json.');
ok('a cut-off ZIP says so', (await wirft(zip([['werkstatt.json', json]], 0).subarray(0, 60))) === 'Das ZIP ist unvollständig.');

// (review of round 3, buchung-5) every export of the app is named by sicherungName: no place writes a name of its own
{
  const { readFileSync } = await import('node:fs');
  const lies = (f) => readFileSync(new URL('../src/ui/' + f, import.meta.url), 'utf8');
  const stellen = ['About.tsx', 'Konto.tsx', 'Dateipaket.tsx'].map((f) => ({ f, t: lies(f) }));
  ok('settings, account sheet and file package name their download with sicherungName', stellen.every(({ t }) => /\.download = sicherungName\(isDemo \? 'demo' : 'echt', new Date\(\)/.test(t)), stellen.filter(({ t }) => !/\.download = sicherungName\(/.test(t)).map((x) => x.f).join(', '));
  ok('no export is still called "3druckwerkbank-export-…"', stellen.every(({ t }) => !t.includes('3druckwerkbank-export')), stellen.filter(({ t }) => t.includes('3druckwerkbank-export')).map((x) => x.f).join(', '));
}

console.log(bad ? `\n${bad} failed` : '\nall good');
process.exit(bad ? 1 : 0);
