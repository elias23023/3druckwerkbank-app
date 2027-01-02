// node scripts/sicherung-test.mjs   what a backup file holds before it replaces the workshop (src/lib/sicherung.ts): the name of
// an export, the counts, the warning, and reading a ZIP back. The archive is made by the server's own writer
// (server/zip.js, server/sicherung.js), so both sides of "Alles herunterladen" are held together here, without a server.
import { deflateRawSync, crc32 as zlibCrc } from 'node:zlib';
process.env.TZ = 'Europe/Vienna';
const { sicherungName, inhalt, inhaltSatz, warnung, sicherungFehler, zuTief, TIEFE, sicherungText, oeffneSicherung, sicherungStand, genannteDateien, mitNeuenAdressen, gebrauchteDateien, davonHier, flicken, leer, crc32 } = await import('../src/lib/sicherung.ts');
let bad = 0; const ok = (name, good, info = '') => { if (!good) bad += 1; console.log(`${good ? 'OK  ' : 'FAIL'} ${name} ${good ? '' : info}`); };
const J = (x) => JSON.stringify(x);
const tag = (iso) => new Date(iso).toLocaleDateString('de-AT', { day: '2-digit', month: '2-digit' });

ok('the name says which workshop', sicherungName('demo', new Date(2026, 11, 28, 23, 30)) === '3druckwerkbank-beispiel-2026-12-28.json' && sicherungName('echt', new Date(2026, 11, 28, 0, 10)) === '3druckwerkbank-meine-werkstatt-2026-12-28.json' && sicherungName('echt', new Date(2026, 0, 5), 'zip') === '3druckwerkbank-meine-werkstatt-2026-01-05.zip');

const datei = { version: 1, bereich: 'beispiel', projects: [{ id: 'a', updatedAt: '2026-12-20T10:00:00Z' }, { id: 'b', updatedAt: '2026-12-28T09:00:00Z' }, { id: 'c', deletedAt: '2026-12-29T00:00:00Z', updatedAt: '2026-12-29T00:00:00Z' }, null], spools: [{}, {}, {}], prints: [{}], devices: [{}, {}], tasks: [{}] };
let i = inhalt(datei);
ok('counts: projects in the bin and broken entries are left out, the latest change is the date', J(i) === J({ projects: 2, spools: 3, prints: 1, devices: 2, tasks: 1, appointments: 0, shopping: 0, reports: 0, energy: 0, papierkorb: 1, stand: '2026-12-28T09:00:00Z', bereich: 'demo' }), J(i));
ok('the line', inhaltSatz(i, tag) === '2 Projekte, 3 Rollen, 1 Druck, 2 Geräte, 1 Aufgabe, 1 Projekt im Papierkorb, Stand 28.12.', inhaltSatz(i, tag));
ok('an empty workshop: "nichts"', inhaltSatz(inhalt({ version: 1, projects: [] }), tag) === 'nichts' && inhaltSatz(inhalt(null), tag) === 'nichts');
ok('a workshop with nothing but an appointment and a shopping entry is not empty, and both are named', inhaltSatz(inhalt({ projects: [], appointments: [{}], shopping: [{}, {}] }), tag) === '1 Termin, 2 Einkäufe' && !leer(inhalt({ projects: [], appointments: [{}] })));
ok('nothing is lost only in a workshop without anything', ['spools', 'prints', 'devices', 'tasks', 'appointments', 'shopping', 'reports', 'energy'].every((k) => !leer(inhalt({ [k]: [{}] }))) && !leer(inhalt({ projects: [{ deletedAt: '2026-12-29T00:00:00Z' }] })) && leer(inhalt({ projects: [], energy: undefined })));
ok('one of each', inhaltSatz(inhalt({ projects: [{}], spools: [{}], prints: [], devices: [{}] }), tag) === '1 Projekt, 1 Rolle, 1 Gerät');
ok('an older file names no workshop', inhalt({ projects: [] }).bereich === undefined && inhalt({ bereich: 'meine-werkstatt' }).bereich === 'echt' && inhalt({ bereich: 'x' }).bereich === undefined);
ok('the example into the own workshop: a warning', /Beispiel-Werkstatt/.test(warnung('demo', 'echt') ?? '') && /ersetzen/.test(warnung('demo', 'echt') ?? ''));
ok('the own workshop into the example: a warning that names the way', /Wechsle zuerst die Werkstatt/.test(warnung('echt', 'demo') ?? ''));
ok('the same workshop or an unnamed file: no warning', warnung('echt', 'echt') === undefined && warnung('demo', 'demo') === undefined && warnung(undefined, 'echt') === undefined);
ok('what is no backup', sicherungFehler('{') === 'Die Datei lässt sich nicht lesen. Ist es eine Sicherung der 3Druckwerkbank?' && sicherungFehler('{"version":2,"projects":[]}') === 'Das ist keine Sicherung der 3Druckwerkbank.' && sicherungFehler('null') === 'Das ist keine Sicherung der 3Druckwerkbank.' && sicherungFehler(J(datei)) === '');
// an entry nested deeper than the server stores: the file is refused before anything of it is in the workshop (JSON.stringify gives up on
// such an entry, and with it saving, sending and exporting). Both sides count the same way and stop at the same level.
{ const nest = (n) => { let v = 1; for (let i = 0; i < n; i++) v = [v]; return v; }, mit = (teil) => J({ version: 1, projects: [], ...teil }), UNLESBAR = 'Die Datei lässt sich nicht lesen. Ist es eine Sicherung der 3Druckwerkbank?';
  const { tooDeep, MAX_DEPTH } = await import('../server/workshops.js'); const werte = [null, 'x', {}, [], { a: [{ b: [] }] }, nest(31), nest(32), nest(33), { id: 't', x: nest(31) }, { id: 't', x: nest(32) }];
  ok('the browser and the server count the levels alike', TIEFE === 32 && MAX_DEPTH === TIEFE && werte.every((w) => zuTief(w) === tooDeep(w) && zuTief(w, 2) === tooDeep(w, 2)) && !zuTief(nest(32)) && zuTief(nest(33)) && !zuTief({ a: [{ b: [] }] }, 4) && zuTief({ a: [{ b: [] }] }, 3));
  ok('a backup with an entry of 32 levels is one, with 33 it cannot be read', sicherungFehler(mit({ tasks: [{ id: 't', x: nest(31) }], settings: { theme: 'hell', x: nest(31) } })) === '' && sicherungFehler(mit({ tasks: [{ id: 't', x: nest(32) }] })) === UNLESBAR && sicherungFehler(mit({ settings: { theme: 'hell', x: nest(32) } })) === UNLESBAR);
  const t0 = Date.now(), tief = `{"version":1,"projects":[{"id":"p","x":${'['.repeat(200_000)}${']'.repeat(200_000)}}]}`; ok('200 000 levels: the same plain sentence, at once', sicherungFehler(tief) === UNLESBAR && Date.now() - t0 < 2000, `${sicherungFehler(tief)} ${Date.now() - t0} ms`); }

// ---- the ZIP ----
const enc = new TextEncoder();
ok('a JSON file is read as it is', await sicherungText(enc.encode(J(datei))) === J(datei));
// the archive the server writes
const { zipWriter, packer } = await import('../server/zip.js'); const { dayOf, safeName, pathMaker } = await import('../server/sicherung.js'); const { overviewPage } = await import('../server/sicherungsseite.js');
const { Writable } = await import('node:stream'); const { writeFileSync, mkdtempSync, rmSync } = await import('node:fs'); const { tmpdir } = await import('node:os'); const { join } = await import('node:path');
const id1 = 'a'.repeat(32), id2 = 'b'.repeat(32), id3 = 'c'.repeat(32), dir = mkdtempSync(join(tmpdir(), 'wb-zip-'));
const json = JSON.stringify({ ...datei, projects: [{ id: 'a', name: 'Größe „ä“', notes: 'x'.repeat(300_000), files: [{ dataUrl: `/api/files/${id1}` }, { url: `/api/files/${id2}` }, { url: `/api/files/${id1}` }, { url: `/api/files/${id3}` }] }] });
const got = []; const slow = new Writable({ highWaterMark: 1000, write: (c, _e, done) => { got.push(Buffer.from(c)); setImmediate(done); } });
const w = zipWriter(slow, new Date(2026, 11, 30, 12, 0)); const p1 = packer(); for (let k = 0; k < json.length; k += 9999) await p1.add(json.slice(k, k + 9999));
writeFileSync(join(dir, 'x'), Buffer.alloc(200_001, 7)); await w.packed('werkstatt.json', await p1.done()); await w.file('Bilder und Dateien/Größe/Foto.jpg', join(dir, 'x')); await w.buffer('Bilder und Dateien/Größe/Teil.stl', Buffer.from('solid'));
await w.buffer('zuordnung.json', Buffer.from(J({ zuordnung: [{ id: id1, file: 'Bilder und Dateien/Größe/Foto.jpg', name: 'Foto.jpg' }, { id: id2, file: 'Bilder und Dateien/Größe/Teil.stl', name: 'Teil.stl' }, { id: id3, file: 'fehlt.stl' }, { id: '../x', file: 'werkstatt.json' }, null] })));
const total = await w.end(); await new Promise((r) => { slow.end(r); }); const bytes = new Uint8Array(Buffer.concat(got)); writeFileSync(join(dir, 'z.zip'), bytes);
const d = await oeffneSicherung(new Blob([bytes])); const foto = await d.dateien.get(id1)?.lies();
ok('the ZIP of the server: the entries come back byte for byte', d.text === json && total === bytes.length);
ok('its files are found by their number, a broken row of the list is left out', d.dateien.size === 2 && foto?.size === 200_001 && await (await d.dateien.get(id2).lies()).text() === 'solid' && d.dateien.get(id2).name === 'Teil.stl');
{ // another program has to be able to open it: python's checks every checksum
  const { spawnSync } = await import('node:child_process'); const r = spawnSync('python3', ['-I', '-c', 'import sys,zipfile;z=zipfile.ZipFile(sys.argv[1]);print(z.testzip(),len(z.namelist()))', join(dir, 'z.zip')], { encoding: 'utf8' });
  if (r.error) console.log('NOTE no python3 here: the archive was not opened by another program'); else ok('another program opens it and every checksum is right', r.stdout.trim() === 'None 4', r.stdout + r.stderr);
}
rmSync(dir, { recursive: true });
ok('files a backup names, each once; new addresses go in everywhere', J(genannteDateien(json)) === J([id1, id2, id3]) && mitNeuenAdressen(json, new Map([[id1, '/api/files/neu']])).split('/api/files/neu"').length === 3 && mitNeuenAdressen(json, new Map([[id1, '/api/files/neu']])).includes(id2));
ok('an archive of before 12/2026 (files named by their number) gives its files as well', (await oeffneSicherung(new Blob([zip([['werkstatt.json', json], [`Dateien/${id1}.jpg`, 'bild'], ['zuordnung.json', J({ zuordnung: [{ file: `Dateien/${id1}.jpg`, project: 'x', name: 'alt.jpg' }] })]], 0)]))).dateien.get(id1)?.name === 'alt.jpg');
ok('the archive carries the day of the workshop, not of UTC', dayOf(new Date('2026-12-31T23:30:00Z')) === '2027-01-01' && dayOf(new Date('2027-06-30T22:10:00Z')) === '2027-07-01' && dayOf(new Date('2026-12-31T22:30:00Z')) === '2026-12-31', dayOf(new Date('2026-12-31T23:30:00Z')));
ok('names every system takes', safeName('../../etc/passwd') === '_.._etc_passwd' && safeName('con') === '_con' && safeName('CON.txt') === '_CON.txt' && safeName('a. . ') === 'a' && safeName('') === 'Datei' && safeName('x'.repeat(300)).length === 80 && safeName('a\u202egpj.exe') === 'agpj.exe' && !/[\\/:*?"<>|]/.test(safeName('a\\b/c:d*e?f"g<h>i|j')), safeName('../../etc/passwd'));
{ const m = pathMaker(); const a = [m('P', 'Foto.jpg', 'image/jpeg'), m('P', 'foto.JPG', 'image/jpeg'), m('P', 'Foto.png', 'image/jpeg'), m('P', 'seite.html', 'text/html'), m('P', 'lauf.exe', 'application/octet-stream'), m('P', 'Teil.STL', 'application/octet-stream'), m('P', 'ohne', 'image/webp')];
  ok('every path once, pictures by their content, nothing a double click runs', J(a) === J(['P/Foto.jpg', 'P/foto (2).JPG', 'P/Foto (3).jpg', 'P/seite.html.bin', 'P/lauf.exe.bin', 'P/Teil.STL', 'P/ohne.webp']), J(a)); }
{ const x = '<img src=x onerror=alert(1)>"\''; const page = overviewPage({ name: x, at: new Date(), missing: 0, spools: [{ label: x, colorHex: 'red;}', material: x, remainingGrams: 5 }], projects: [{ name: x, description: x, notes: x, stage: x, type: x, milestones: [{ title: x }, null], experiences: [x, 3], cover: 'Bilder und Dateien/a"b/#?.jpg', pictures: [{ name: x, file: 'a.jpg' }], attached: [{ name: x, file: null }] }, { name: 5, pictures: [], attached: [] }] });
  ok('the page in the archive carries no markup of anybody', !page.includes('<img src=x') && !/<script/i.test(page) && page.includes('a%22b/%23%3F.jpg') && page.includes("default-src 'none'") && !page.includes('red;}')); }
{ const { overviewParts } = await import('../server/sicherungsseite.js'); const lang = `${'ä<b>'.repeat(20_000)}ENDE`; const p = (i) => ({ name: `P${i}`, notes: lang, description: 'kurz', pictures: [], attached: [] });
  const teile = [...overviewParts({ name: 'W', at: new Date(), missing: 0, spools: [], projects: [p(1), p(2), p(3)] })]; const seite = teile.join('');
  ok('a very long note is cut, the page says where the rest stands', !seite.includes('ENDE') && (seite.match(/der ganze Text steht in werkstatt\.json/g) ?? []).length === 3 && seite.length < 250_000 && seite.includes('<p>kurz</p>'), String(seite.length));
  ok('and the page comes in pieces, one project each', teile.length === 5 && teile[1].includes('<h2>P1</h2>') && !teile[1].includes('P2') && seite.endsWith('</main></body></html>')); }
{ const now = Date.parse('2026-12-30T12:00:00Z'); const f = (at, leer = false) => sicherungStand(at, leer, now, tag);
  ok('when everything was last saved', J(f(null)) === J({ satz: 'Noch keine vollständige Sicherung', faellig: true }) && !f(null, true).faellig && f('2026-12-30T08:00:00Z').satz.endsWith('heute') && f('2026-12-29T08:00:00Z').satz.endsWith('gestern') && !f('2026-11-30T12:00:00Z').faellig && f('2026-11-29T11:00:00Z').faellig && f('2026-11-29T11:00:00Z').satz.endsWith('vor 31 Tagen') && f('2026-01-05T11:00:00Z').satz.endsWith('am 05.01.') && !f('2026-11-01T11:00:00Z', true).faellig); }
// "heute" and "gestern" are days of the calendar where the user is, not blocks of 24 hours and not days of world time
{ const g = (at, now) => sicherungStand(new Date(at).toISOString(), false, Date.parse(now), tag), endet = (at, now, wort) => g(at, now).satz === `Zuletzt alles gesichert ${wort}`;
  ok('saved last evening, read this morning: gestern (over the turn of the year)', endet('2026-12-31T18:00:00+01:00', '2027-01-01T09:00:00+01:00', 'gestern'), g('2026-12-31T18:00:00+01:00', '2027-01-01T09:00:00+01:00').satz);
  ok('the evening before yesterday, 47 hours ago: vor 2 Tagen', endet('2026-12-30T20:00:00+01:00', '2027-01-01T19:00:00+01:00', 'vor 2 Tagen'));
  ok('half an hour after midnight is today, though world time still has the old year', endet('2027-01-01T00:30:00+01:00', '2027-01-01T12:00:00+01:00', 'heute') && endet('2026-12-31T23:30:00+01:00', '2027-01-01T00:30:00+01:00', 'gestern'));
  ok('the day the clocks go forward has 23 hours: the same time the day before is gestern', endet('2027-03-27T23:30:00+01:00', '2027-03-28T23:30:00+02:00', 'gestern'));
  ok('the day the clocks go back has 25: its first and its last half hour are one day', endet('2027-10-31T00:30:00+02:00', '2027-10-31T23:30:00+01:00', 'heute'));
  ok('29 February is a day of its own', endet('2028-02-28T12:00:00+01:00', '2028-03-01T12:00:00+01:00', 'vor 2 Tagen') && endet('2028-02-29T23:00:00+01:00', '2028-03-01T01:00:00+01:00', 'gestern'));
  ok('a new backup is due after 30 days of the calendar', !g('2026-12-01T23:00:00+01:00', '2026-12-31T01:00:00+01:00').faellig && g('2026-11-30T23:00:00+01:00', '2026-12-31T01:00:00+01:00').faellig && g('2026-11-30T23:00:00+01:00', '2026-12-31T01:00:00+01:00').satz.endsWith('vor 31 Tagen'));
  ok('a stamp from a clock that runs ahead is today, never a negative day', endet('2027-01-03T12:00:00+01:00', '2027-01-01T12:00:00+01:00', 'heute')); }
// a hand-made archive, entry deflated (packed again by another tool)
function zip(entries, method) {
  const parts = [], central = []; let off = 0;
  for (const [name, text] of entries) {   // (a name as bytes: written by a program that does not say in which code page)
    const n = typeof name === 'string' ? enc.encode(name) : name, raw = enc.encode(text), crc = zlibCrc(raw), data = method === 8 ? new Uint8Array(deflateRawSync(raw)) : raw;
    const lh = new DataView(new ArrayBuffer(30)); lh.setUint32(0, 0x04034b50, true); lh.setUint16(8, method, true); lh.setUint32(18, data.length, true); lh.setUint32(22, raw.length, true); lh.setUint16(26, n.length, true);
    parts.push(new Uint8Array(lh.buffer), n, data);
    const ch = new DataView(new ArrayBuffer(46)); ch.setUint32(0, 0x02014b50, true); ch.setUint16(10, method, true); ch.setUint32(16, crc, true); ch.setUint32(20, data.length, true); ch.setUint32(24, raw.length, true); ch.setUint16(28, n.length, true); ch.setUint32(42, off, true);
    central.push(new Uint8Array(ch.buffer), n); off += 30 + n.length + data.length;
  }
  const clen = central.reduce((a, x) => a + x.length, 0);
  const end = new DataView(new ArrayBuffer(22)); end.setUint32(0, 0x06054b50, true); end.setUint16(8, entries.length, true); end.setUint16(10, entries.length, true); end.setUint32(12, clen, true); end.setUint32(16, off, true);
  const all = [...parts, ...central, new Uint8Array(end.buffer)]; const out = new Uint8Array(all.reduce((a, x) => a + x.length, 0)); let p = 0; for (const x of all) { out.set(x, p); p += x.length; } return out;
}
ok('a stored archive with other files first', await sicherungText(zip([['zuordnung.json', '{}'], ['werkstatt.json', json]], 0)) === json);
ok('a deflated archive is read as well', await sicherungText(zip([['werkstatt.json', json]], 8)) === json);
const wirft = async (b) => { try { await sicherungText(b); return ''; } catch (e) { return e.message; } };
// (review of 30 Dec, S3/S4/S8) the archive went through another program, or a part of it is damaged
{
  const f1 = 'Bilder und Dateien/Größe/Tür grün.jpg', liste = J({ zuordnung: [{ id: id1, file: f1, name: 'Tür grün.jpg' }, { id: id2, file: 'Bilder und Dateien/weg.stl', name: 'weg.stl' }] });
  const pack = (name, vor = '') => zip([[`${vor}werkstatt.json`, json], [name, 'bild'], [`${vor}zuordnung.json`, liste]], 0);
  const gibt = async (b) => { const x = await oeffneSicherung(new Blob([b])); const f = x.dateien.get(id1); return x.text === json && f?.name === 'Tür grün.jpg' && await (await f.lies()).text() === 'bild' && J(x.fehlt) === J([id2]); };
  ok('unpacked and packed again as a folder', await gibt(pack(`Meine Werkstatt 2026-12-30/${f1}`, 'Meine Werkstatt 2026-12-30/')) && await gibt(pack(`a/b/${f1}`, 'a/b/')));
  ok('the shadow files of a Mac are no backup', await wirft(zip([['__MACOSX/x/werkstatt.json', 'x']], 0)) === 'In diesem ZIP liegt keine werkstatt.json.' && await sicherungText(zip([['x/werkstatt.json', json], ['__MACOSX/x/werkstatt.json', 'x']], 0)) === json);
  ok('two backups in one archive: the app does not pick one', /mehrere Sicherungen/.test(await wirft(zip([['a/werkstatt.json', json], ['b/werkstatt.json', json]], 0))));
  ok('umlauts as a Mac writes them (letter and dots)', await gibt(pack(f1.normalize('NFD'))));
  ok('umlauts in the DOS code page of Windows, and "\\" between the folders', await gibt(pack(Uint8Array.from([...f1.replaceAll('/', '\\')].map((c) => ({ ö: 0x94, ß: 0xe1, ü: 0x81 })[c] ?? c.charCodeAt(0))))));
  ok('the checksum is the one every program writes', crc32(enc.encode('123456789')) === 0xcbf43926 && crc32(new Uint8Array()) === 0);
  for (const m of [0, 8]) {
    const z = zip([['werkstatt.json', json], [f1, 'x'.repeat(20) + 'bild'], ['zuordnung.json', liste]], m); const at = Buffer.from(z).indexOf(enc.encode(f1)) + enc.encode(f1).length; z[at + (m ? 1 : 5)] ^= 1; const x = await oeffneSicherung(new Blob([z]));
    ok(`a damaged picture is refused when it is read, the rest is not (${m ? 'deflated' : 'stored'})`, x.text === json && await x.dateien.get(id1).lies().then(() => false, (e) => e.name === 'Error'));
  }
  const z = zip([['werkstatt.json', json]], 0); z[60] ^= 1; ok('damaged entries are refused', await wirft(z) === 'Das ZIP ist beschädigt.');
}
ok('a ZIP without werkstatt.json says so', await wirft(zip([['anderes.txt', 'x']], 0)) === 'In diesem ZIP liegt keine werkstatt.json.');
ok('a cut-off ZIP says so', (await wirft(zip([['werkstatt.json', json]], 0).subarray(0, 60))) === 'Das ZIP ist unvollständig.');

ok('a list that points outside of the file says so', await wirft((() => { const z = zip([['werkstatt.json', json]], 0); new DataView(z.buffer).setUint32(z.length - 6, 0xfffffff0, true); return z; })()) === 'Das ZIP ist unvollständig.');
ok('a small archive that unpacks to more than 64 MB is refused', await wirft(zip([['werkstatt.json', ' '.repeat(65 * 1024 * 1024)]], 8)) === 'Diese Sicherung ist zu groß.');
ok('a file of 100 MB that is no backup is refused before it is read', await (async () => { let gelesen = 0; const gross = { size: 100 * 1024 * 1024, slice: () => new Blob(['{"ve']), text: () => { gelesen += 1; return ''; } }; try { await oeffneSicherung(gross); return false; } catch (e) { return e.message === 'Diese Sicherung ist zu groß.' && gelesen === 0; } })());

// ---- which files an import needs, and putting back what is missing (review of 30 Dec, S2/S6) ----
{
  const u = (x) => `/api/files/${x}`; const hier = { projects: [{ id: 'a', files: [{ url: u(id1) }] }, { id: 'z', name: 'eigenes' }], tasks: [], energy: undefined };
  const text = J({ version: 1, projects: [{ id: 'a', files: [{ url: u(id1) }, { url: u(id2) }] }, { id: 'n', files: [{ dataUrl: u(id3) }] }] });
  ok('replacing needs every file, adding only those of new entries and those the entries here name', J(gebrauchteDateien(text)) === J([id1, id2, id3]) && J(gebrauchteDateien(text, hier)) === J([id3, id1]));
  const neu = new Map([[id1, u('d'.repeat(32))]]); const l = flicken(hier.projects, neu);
  ok('a missing file gets its new address in the entry here, other entries stay the same object', davonHier(hier, neu) === 1 && l[0].files[0].url === u('d'.repeat(32)) && l[1] === hier.projects[1] && flicken(hier.projects, new Map()) === hier.projects);

  const speicher = new Map(); globalThis.localStorage = { getItem: (k) => speicher.get(k) ?? null, setItem: (k, v) => { speicher.set(k, v); } };
  const { bringeDateien, merk, verwendet, raeumeAuf } = await import('../src/lib/dateienZurueck.ts');
  const da = new Set(); let n = 0, gewartet = []; const nr = () => (++n).toString(16).padStart(32, '0'); const ctrl = new AbortController(); let stoer = () => null;
  const w = { ort: '1/2', da, signal: ctrl.signal, gleich: () => {}, sagt: () => {}, warte: async (ms) => { gewartet.push(ms); }, lege: async (b, name) => { const s = stoer(name); if (s === 'warte') return null; if (s) throw s; const x = nr(); da.add(x); return u(x); } };
  const d = new Map([[id1, 'eins'], [id2, 'zwei'], [id3, 'drei']].map(([id, name]) => [id, { name, lies: async () => { if (name === 'drei' && stoer === kaputt) throw new Error('Das ZIP ist beschädigt.'); return new Blob([name]); } }])); const kaputt = () => null; const alle = [id1, id2, id3];
  const fehler = (status) => Object.assign(new Error('nein'), status ? { status } : {});
  stoer = (name) => (name === 'drei' ? fehler(413) : null);
  const erst = await bringeDateien(alle, d, w).then(() => '', (e) => e.message);
  ok('an attempt that ends keeps in mind what it stored', erst === 'nein' && da.size === 2 && merk('1/2').offen.length === 2 && !gewartet.length && merk('1/3').offen.length === 0);
  stoer = () => null; const zwei = await bringeDateien(alle, d, w);
  ok('the next one stores only the rest', da.size === 3 && zwei.neu.size === 3); verwendet('1/2', zwei.neu);
  const drei = await bringeDateien(alle, d, w); ok('the same backup once more stores nothing, and nothing counts as left over', da.size === 3 && J([...drei.neu]) === J([...zwei.neu]) && !merk('1/2').offen.length);
  da.delete(zwei.neu.get(id2).slice(11)); await bringeDateien(alle, d, w); ok('what the server has cleaned up is stored again', da.size === 3);
  da.clear(); speicher.clear(); let mal = 0; stoer = () => (++mal === 1 ? fehler() : mal === 2 ? fehler(503) : mal === 3 ? 'warte' : null); gewartet = [];
  ok('a dropped connection, a server that is away and "too many" are waited out', (await bringeDateien(alle, d, w)).neu.size === 3 && J(gewartet) === J([2000, 5000, 10000]), J(gewartet));
  da.clear(); speicher.clear(); stoer = () => fehler(); gewartet = []; ok('a connection that stays away ends it after three more tries', await bringeDateien(alle, d, w).then(() => false, () => gewartet.length === 3));
  stoer = kaputt; const k = await bringeDateien(alle, d, w); ok('a damaged file is named and left out, the others are stored', J(k.kaputt) === J(['drei']) && k.neu.size === 2 && !k.neu.has(id3));
  let weg = 0; gewartet = []; await raeumeAuf('1/2', async () => ++weg !== 2, w); ok('left-over files are removed one by one, with the pauses the server asks for', weg === 3 && gewartet.length === 1 && !merk('1/2').offen.length);
  speicher.set('3druckwerkbank:einlesen', '{"ort":"1/2","neu":{"../x":"y"},"offen":["../../x",5]}'); ok('a spoiled memory is no memory', J(merk('1/2')) === J({ ort: '1/2', neu: {}, offen: [] }));
}

// (review of round 3, buchung-5) every export of the app is named by sicherungName: no place writes a name of its own
{
  const { readFileSync } = await import('node:fs');
  const lies = (f) => readFileSync(new URL('../src/ui/' + f, import.meta.url), 'utf8');
  const stellen = ['About.tsx', 'Konto.tsx'].map((f) => ({ f, t: lies(f) }));
  ok('settings and account sheet name their download with sicherungName', stellen.every(({ t }) => /\.download = sicherungName\(isDemo \? 'demo' : 'echt', new Date\(\)/.test(t)), stellen.filter(({ t }) => !/\.download = sicherungName\(/.test(t)).map((x) => x.f).join(', '));
  ok('no export is still called "3druckwerkbank-export-…"', stellen.every(({ t }) => !t.includes('3druckwerkbank-export')), stellen.filter(({ t }) => t.includes('3druckwerkbank-export')).map((x) => x.f).join(', '));
}

console.log(bad ? `\n${bad} failed` : '\nall good');
process.exit(bad ? 1 : 0);
