// node scripts/druckdatei-test.mjs   reading a sliced file (src/lib/druckdatei.ts): .gcode.3mf, a project that is not sliced, plain
// G-code of four slicers, everything odd a foreign file can hold, the spools proposed for its parts and the values of the form.
// The files are made here (their shape is the one the slicers' own code writes, see the head of the library). No browser, no store.
import zlib from 'node:zlib';
import { druckerFuer, druckwerte, farbabstand, liesDruckdatei, nameAusDatei, plattenName, rollenVorschlag } from '../src/lib/druckdatei.ts';
import { mitTeilen } from '../src/lib/druckteile.ts';
import { crc32 } from '../src/lib/sicherung.ts';
let bad = 0; const J = (x) => JSON.stringify(x);
const ok = (name, good, info = '') => { if (!good) bad += 1; console.log(`${good ? 'OK  ' : 'FAIL'} ${name} ${good ? '' : info}`); };
const gleich = (name, a, b) => ok(name, J(a) === J(b), `${J(a)} instead of ${J(b)}`);

// ---- making files ----
const B = (x) => (typeof x === 'string' ? Buffer.from(x) : Buffer.from(x));
/** entries: [name, content, { stored, crc, flag, method, raw, zip64 }] */
function zip(entries, { comment = '', zip64 = false, count } = {}) {
  const parts = [], dir = []; let at = 0;
  for (const [name, content, o = {}] of entries) {
    const n = B(name), c = B(content), data = o.raw ?? (o.stored ? c : zlib.deflateRawSync(c)), crc = o.crc ?? crc32(c), method = o.method ?? (o.stored ? 0 : 8);
    const h = Buffer.alloc(30); h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(20, 4); h.writeUInt16LE(o.flag ?? 0, 6); h.writeUInt16LE(method, 8); h.writeUInt32LE(crc, 14); h.writeUInt32LE(data.length, 18); h.writeUInt32LE(c.length, 22); h.writeUInt16LE(n.length, 26); h.writeUInt16LE(3, 28);
    const extra = zip64 ? Buffer.alloc(28) : Buffer.alloc(0); if (zip64) { extra.writeUInt16LE(1, 0); extra.writeUInt16LE(24, 2); extra.writeBigUInt64LE(BigInt(c.length), 4); extra.writeBigUInt64LE(BigInt(data.length), 12); extra.writeBigUInt64LE(BigInt(at), 20); }
    const d = Buffer.alloc(46); d.writeUInt32LE(0x02014b50, 0); d.writeUInt16LE(o.flag ?? 0, 8); d.writeUInt16LE(method, 10); d.writeUInt32LE(crc, 16); d.writeUInt32LE(zip64 ? 0xffffffff : data.length, 20); d.writeUInt32LE(zip64 ? 0xffffffff : c.length, 24); d.writeUInt16LE(n.length, 28); d.writeUInt16LE(extra.length, 30); d.writeUInt32LE(zip64 ? 0xffffffff : at, 42);
    dir.push(d, n, extra); parts.push(h, n, Buffer.from([1, 2, 3]), data); at += 30 + n.length + 3 + data.length;
  }
  const dl = Buffer.concat(dir), e = Buffer.alloc(22), zusatz = [];
  if (zip64) { const r = Buffer.alloc(56); r.writeUInt32LE(0x06064b50, 0); r.writeBigUInt64LE(44n, 4); r.writeBigUInt64LE(BigInt(entries.length), 24); r.writeBigUInt64LE(BigInt(entries.length), 32); r.writeBigUInt64LE(BigInt(dl.length), 40); r.writeBigUInt64LE(BigInt(at), 48); const l = Buffer.alloc(20); l.writeUInt32LE(0x07064b50, 0); l.writeBigUInt64LE(BigInt(at + dl.length), 8); l.writeUInt32LE(1, 16); zusatz.push(r, l); }
  e.writeUInt32LE(0x06054b50, 0); e.writeUInt16LE(count ?? entries.length, 8); e.writeUInt16LE(count ?? entries.length, 10); e.writeUInt32LE(zip64 ? 0xffffffff : dl.length, 12); e.writeUInt32LE(zip64 ? 0xffffffff : at, 16); e.writeUInt16LE(comment.length, 20);
  return new Blob([Buffer.concat([...parts, dl, ...zusatz, e, B(comment)])]);
}
const png = (w = 8, h = 8, rest = 40) => { const b = Buffer.alloc(33 + rest); b.writeUInt32BE(0x89504e47, 0); b.writeUInt32BE(0x0d0a1a0a, 4); b.writeUInt32BE(13, 8); b.writeUInt32BE(0x49484452, 12); b.writeUInt32BE(w, 16); b.writeUInt32BE(h, 20); return b; };
const jpg = () => Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 4, 0, 0, 0xff, 0xc0, 0, 11, 8, 0, 20, 0, 30, 1, 1, 0x11, 0]), Buffer.alloc(20)]);
const meta = (o) => Object.entries(o).map(([k, v]) => `    <metadata key="${k}" value="${v}"/>\n`).join('');
const fil = (o) => `    <filament ${Object.entries(o).map(([k, v]) => `${k}="${v}"`).join(' ')}/>\n`;
const info = (plates, header = '<header_item key="X-BBL-Client-Type" value="slicer"/><header_item key="X-BBL-Client-Version" value="02.04.00.70"/>') => `<?xml version="1.0" encoding="UTF-8"?>\n<config>\n  <header>\n    ${header}\n  </header>\n${plates.map((p) => `  <plate>\n${p}  </plate>\n`).join('')}</config>\n`;
const modell = (titel, mehr = '') => `<?xml version="1.0" encoding="UTF-8"?>\n<model unit="millimeter">\n <metadata name="Application">BambuStudio-02.04.00.70</metadata>\n${mehr} <metadata name="Title">${titel}</metadata>\n <resources><object id="1"/></resources>\n</model>`;
const P1 = meta({ index: 1, extruder_type: 0, printer_model_id: 'C12', nozzle_diameters: '0.4', prediction: 12240, weight: '84.20', outside: 'false', support_used: 'true' }) + '    <object identify_id="7" name="Deckel.stl" skipped="false" />\n'
  + fil({ id: 1, tray_info_idx: 'GFA00', type: 'PLA', color: '#FFFFFF', used_m: '20.00', used_g: '60.10', used_for_object: 'true', used_for_support: 'false' }) + fil({ id: 3, tray_info_idx: 'GFG99', type: 'PETG', color: '#0A2989FF', used_m: '8.05', used_g: '24.10' });
const INFO = 'Metadata/slice_info.config', MODELL = '3D/3dmodel.model';
const lies = (entries, name = 'Haken.gcode.3mf', o) => liesDruckdatei(zip(entries, o), name);

// ---- a sliced 3MF ----
{
  const d = await lies([[INFO, info([P1])], [MODELL, modell('Haken &amp; Deckel')], ['Metadata/plate_1.png', png(), { stored: true }], ['Metadata/plate_1.gcode', 'G1 X1\n']]);
  ok('a sliced file is one', d.kind === 'geschnitten' && d.plates.length === 1, J(d));
  gleich('name, printer, nozzle, slicer', [d.name, d.printerModel, d.nozzle, d.slicer], ['Haken & Deckel', 'Bambu Lab P1S', 0.4, 'Bambu Studio 02.04.00.70']);
  const [p] = d.plates; gleich('time in minutes, weight, supports', [p.index, p.minutes, p.grams, p.support], [1, 204, 84.2, true]);
  gleich('the filaments', p.parts, [{ filament: 1, material: 'PLA', color: '#ffffff', grams: 60.1, meters: 20, bambuId: 'GFA00' }, { filament: 3, material: 'PETG', color: '#0a2989', grams: 24.1, meters: 8.05, bambuId: 'GFG99' }]);
  ok('the picture, with the type its bytes say', p.picture instanceof Blob && p.picture.type === 'image/png' && p.picture.size === png().length);
  const z = await lies([[INFO, info([P1])], [MODELL, modell('')]], 'Wandhaken_PLA_3h24m.gcode.3mf', { zip64: true, comment: 'hallo' });
  gleich('ZIP64 with a comment; without a title the name of the file', [z.kind, z.name, z.plates?.[0].minutes], ['geschnitten', 'Wandhaken', 204]);
  const g = await lies([[INFO, info([P1])]].concat([['Metadata/plate_1.png', jpg()]]).map(([n, c]) => [`Mein Ordner/${n}`, c]));
  ok('packed again inside a folder, a JPEG under a PNG name', g.kind === 'geschnitten' && g.plates[0].picture?.type === 'image/jpeg', J(g));
  const w = await lies([[INFO.replace('/', '\\'), info([P1])]]); ok('a name with a backslash', w.kind === 'geschnitten', J(w));
  const o = await lies([[INFO, info([P1.replace('C12', '')], '<header_item key="X-BBL-Client-Version" value="01.10.01.50"/><header_item key="OrcaSlicer-Version" value="2.3.1"/>')], ['Metadata/project_settings.config', J({ printer_model: 'Creality K1' })]]);
  gleich('OrcaSlicer for another printer: its name from the settings', [o.slicer, o.printerModel], ['OrcaSlicer 2.3.1', 'Creality K1']);
}
// ---- several plates ----
const P2 = meta({ index: 2, prediction: 600, weight: '5.00', support_used: 'false' }) + fil({ id: 1, type: 'PLA', color: '#FFFFFF', used_m: '1.6', used_g: '5.00' });
{
  const settings = `<config><object id="1"><metadata key="name" value="x"/></object><plate><metadata key="plater_id" value="1"/><metadata key="plater_name" value="Deckel &lt;gro&#223;&gt;"/><model_instance><metadata key="object_id" value="2"/></model_instance></plate><plate><metadata key="plater_id" value="2"/><metadata key="plater_name" value=""/></plate></config>`;
  const d = await lies([[INFO, info([P2, P1])], ['Metadata/model_settings.config', settings], ['Metadata/plate_2.png', png()], ['Metadata/plate_1.png', 'not a picture']]);
  gleich('two plates in their order, with the names a person gave', d.plates.map((p) => [p.index, plattenName(p), p.minutes]), [[1, 'Deckel <groß>', 204], [2, 'Platte 2', 10]]);
  ok('a broken picture is no picture, the other one stays', !d.plates[0].picture && !!d.plates[1].picture && d.plates[1].support === false);
  const t = await lies([[INFO, info([P1, P1, P1.replace('value="1"', 'value="-3"')])]]); gleich('the same number twice, and an impossible one: every plate stays', t.plates.map((p) => p.index), [1, 2, 3]);
  const v = await lies([[INFO, info(Array.from({ length: 300 }, (_, i) => meta({ index: i + 1, prediction: 60 })))]]); ok('300 plates: a limit', v.plates.length === 64, v.plates.length);
}
// ---- odd and hostile XML ----
{
  const odd = meta({ index: 1, prediction: 'nan', weight: '-5', support_used: 'vielleicht', nozzle_diameters: '0.4,0.6', printer_model_id: 'constructor' })
    + fil({ id: 'x', type: '  PLA\u202e&#10;Sil&#x6b;&#0;  ', color: 'url(javascript:1)', used_g: '1e9', used_m: '3,5', tray_info_idx: '"><script>'.replace(/["<>]/g, '&lt;') }) + fil({ id: 2, type: 'PLA', used_g: '0.00', used_m: '0.00' }) + fil({ id: 3, type: 'ABS', color: '#00000000', used_g: '12,5' });
  const d = await lies([[INFO, info([odd])]]); const [p] = d.plates;
  gleich('odd numbers are missing, not wrong', [p.minutes, p.grams, p.support, d.nozzle, d.printerModel], [undefined, undefined, undefined, undefined, undefined]);
  gleich('text stays text, a colour is a colour or none, an unused filament is left out', p.parts, [{ material: 'PLA Silk&#0;', meters: 3.5 }, { filament: 3, material: 'ABS', grams: 12.5 }]);
  const bombe = '<!DOCTYPE c [<!ENTITY a "aaaaaaaaaa"><!ENTITY b "&a;&a;&a;&a;&a;&a;">]>' + info([meta({ index: 1, prediction: 60 }) + fil({ id: 1, type: '&b;&b;', used_g: 1 })]);
  const e = await lies([[INFO, bombe]]); gleich('an entity of the file is never expanded', e.plates[0].parts[0].material, '&b;&b;');
  const c = await lies([[INFO, info([`<!-- ${P2} --><![CDATA[${P2}]]>` + P1])]]); ok('comments and CDATA are passed over', c.plates.length === 1 && c.plates[0].parts.length === 2 && c.plates[0].minutes === 204, J(c));
  const off = await lies([[INFO, info([P1]).slice(0, -260)]]); ok('a list that ends in the middle keeps what it said', off.kind === 'geschnitten' && off.plates[0].minutes === 204, J(off));
  const viele = await lies([[INFO, info([meta({ index: 1, prediction: 60 }) + fil({ id: 1, type: 'PLA', used_g: 1 }).repeat(5000)])]]); ok('5000 filaments: a limit', viele.plates[0].parts.length === 64);
  const t0 = Date.now(); for (const x of ['<'.repeat(2e6), '<a "'.repeat(5e5), `<a${' b'.repeat(1e6)}>`, `<a ${' '.repeat(2e6)}>`, '&'.repeat(2e6)]) await lies([[INFO, x], [MODELL, x]]);
  ok('tags made to be slow are not', Date.now() - t0 < 4000, `${Date.now() - t0} ms`);
}
// ---- a broken or hostile archive ----
{
  const satz = async (name, e, re, o, datei) => { const d = await lies(e, datei, o); ok(name, typeof d === 'string' && re.test(d), J(d)); };
  await satz('unpacks to far more than it should', [[INFO, Buffer.alloc(40 * 1024 * 1024, 32)]], /lässt sich nicht lesen/);
  await satz('a wrong checksum', [[INFO, info([P1]), { crc: 1 }]], /beschädigt/);
  await satz('broken data', [[INFO, info([P1]), { raw: Buffer.from('nonsense, not deflated') }]], /beschädigt/);
  await satz('with a password', [[INFO, info([P1]), { flag: 1 }]], /Passwort/);
  await satz('packed another way', [[INFO, info([P1]), { method: 93 }]], /lässt sich nicht lesen/);
  await satz('a ZIP that is no print', [['brief.txt', 'hallo']], /kein Druck/);
  await satz('an empty ZIP', [], /kein Druck/, undefined, 'x.zip');
  const ganz = Buffer.from(await zip([[INFO, info([P1])]]).arrayBuffer());
  ok('a download that broke off', /beschädigt/.test(await liesDruckdatei(new Blob([ganz.subarray(0, 300)]), 'x.3mf')));
  const falsch = Buffer.from(ganz); falsch.writeUInt32LE(0xfffffff0, falsch.length - 6); ok('a list that points outside', /beschädigt/.test(await liesDruckdatei(new Blob([falsch]), 'x.3mf')));
  const zuviel = await liesDruckdatei(zip([[INFO, info([P1])]], { count: 60000 }), 'x.3mf'); ok('claims 60000 entries', typeof zuviel === 'string', J(zuviel));
  let krach = 0; for (let i = 0; i < 400; i++) { const x = Buffer.from(ganz); for (let k = 0; k < 6; k++) x[(i * 7919 + k * 104729) % x.length] = (i * 31 + k * 17) & 255; try { const d = await liesDruckdatei(new Blob([x]), 'x.3mf'); if (typeof d !== 'string' && !d.plates.length) krach++; } catch { krach++; } } ok('400 damaged copies: always an answer, never an error', krach === 0, krach);
  gleich('a picture of 60000 pixels a side is left out', (await lies([[INFO, info([P1])], ['Metadata/plate_1.png', png(60000, 60000)]])).plates[0].picture, undefined);
  ok('no file at all', /leer/.test(await liesDruckdatei(new Blob([]), 'x.3mf')) && /beschädigt/.test(await liesDruckdatei(new Blob(['hallo']), 'x.3mf')) && /nicht aus einem Slicer/.test(await liesDruckdatei(new Blob(['hallo, das ist ein Brief']), 'x.gcode')) && /nicht aus einem Slicer/.test(await liesDruckdatei(new Blob([Buffer.alloc(500)]), 'x.stl')) && /bgcode/.test(await liesDruckdatei(new Blob(['GCDE\u0001']), 'x.bgcode')));
  ok('a file that cannot be read any more', /lässt sich nicht lesen/.test(await liesDruckdatei({ size: 9, slice: () => ({ arrayBuffer: () => Promise.reject(new Error('gone')) }) }, 'x.3mf')));
}
// ---- not sliced ----
{
  const d = await lies([[INFO, info([])], [MODELL, modell('Vase', ` <metadata name="Description">${'lang '.repeat(3000)}</metadata>\n`)], ['Metadata/plate_1.png', png()]], 'Vase.3mf');
  ok('a project: name, picture and a kind word', d.kind === 'projekt' && d.name === 'Vase' && !!d.plates[0].picture && !d.plates[0].parts.length && /noch nicht geschnitten/.test(d.hinweis), J(d));
  const gross = await lies([[MODELL, modell('Turm') + ' '.repeat(30 * 1024 * 1024)]], 'x.3mf'); gleich('a huge model: only its head is unpacked', [gross.kind, gross.name], ['projekt', 'Turm']);
  gleich('no title: the name of the file, without folder', (await lies([[MODELL, modell('')]], 'C:\\Users\\ich\\Meine_Vase (2).3mf')).name, 'Meine Vase');
}

// ---- G-code ----
const gc = (t, name = 'Teil.gcode') => liesDruckdatei(new Blob([t]), name);
const koerper = 'G1 X1.0 Y2.0 E0.1\n'.repeat(120_000);
const BBL = `; HEADER_BLOCK_START\n; BambuStudio 02.04.00.70\n; model printing time: 3h 18m 2s; total estimated time: 3h 24m 12s\n; total layer number: 120\n; total filament length [mm] : 20000.00,8050.00\n; total filament volume [cm^3] : 48105.00,19000.00\n; total filament weight [g] : 60.10,24.10\n; filament_density: 1.26,1.24,1.27\n; filament: 1,3\n; HEADER_BLOCK_END\n\n; CONFIG_BLOCK_START\n; enable_support = 1\n; filament_colour = #FFFFFF;#FF0000;#0A2989\n; filament_ids = GFA00;GFA01;GFG99\n; filament_type = PLA;PLA;PETG\n; nozzle_diameter = 0.4\n; printer_model = Bambu Lab P1S\n; CONFIG_BLOCK_END\n`;
{
  const d = await gc(BBL + koerper, 'Haken_PLA_3h24m.gcode'); const [p] = d.plates;
  gleich('Bambu Studio: time, model, slicer, name', [d.kind, d.name, p.minutes, d.printerModel, d.nozzle, d.slicer, p.support], ['gcode', 'Haken', 204, 'Bambu Lab P1S', 0.4, 'Bambu Studio 02.04.00.70', true]);
  gleich('only the used filaments, each with its own colour', p.parts, [{ filament: 1, material: 'PLA', color: '#ffffff', grams: 60.1, meters: 20, bambuId: 'GFA00' }, { filament: 3, material: 'PETG', color: '#0a2989', grams: 24.1, meters: 8.05, bambuId: 'GFG99' }]);
  const o = await gc(BBL.replace('; filament: 1,3\n', '')); gleich('which filament it was is not said: not guessed', o.plates[0].parts.map((x) => [x.filament, x.material, x.color, x.grams]), [[undefined, undefined, undefined, 60.1], [undefined, undefined, undefined, 24.1]]);
  const m = await lies([['Metadata/plate_2.gcode', BBL + koerper], ['Metadata/plate_1.gcode', BBL]]); gleich('a 3MF without its list: from the G-code inside', [m.kind, m.plates.map((x) => [x.index, x.minutes, x.parts.length])], ['geschnitten', [[1, 204, 2], [2, 204, 2]]]);
}
{
  const bildtext = png(300, 300).toString('base64').replace(/(.{78})/g, '$1\n; '), klein = png(32, 32).toString('base64');
  const kopf = `; generated by OrcaSlicer 2.3.1 on 2026-12-31 at 10:00:00 UTC\n; thumbnail begin 32x32 ${klein.length}\n; ${klein}\n; thumbnail end\n; thumbnail begin 300x300 100\n; ${bildtext}\n; thumbnail end\n`;
  const fuss = '; CONFIG_BLOCK_START\n; filament_colour = #FFFFFF;#FF0000;#112233;#00FF00\n; filament_type = PLA;PLA;ABS;PLA\n; printer_model = Creality K1\n; nozzle_diameter = 0.6\n; CONFIG_BLOCK_END\n\n; filament used [mm] = 1000.00, 0, 500.00\n; filament used [cm3] = 2.40, 0, 1.20\n; filament used [g] = 3.00, 0, 1.30\n; filament cost = 0.10, 0, 0.1\n; total filament used [g] = 4.30\n; estimated printing time (normal mode) = 1d 2h 3m 4s\n; estimated printing time (silent mode) = 2d 2h 3m 4s\n; estimated first layer printing time (normal mode) = 1m 4s\n';
  const d = await gc(kopf + koerper + fuss); const [p] = d.plates;
  gleich('OrcaSlicer: numbers from the end of a large file', [d.slicer, d.printerModel, d.nozzle, p.minutes, p.grams], ['OrcaSlicer 2.3.1', 'Creality K1', 0.6, 1563, 4.3]);
  gleich('the unused one in between is left out, the places stay', p.parts.map((x) => [x.filament, x.material, x.color, x.grams, x.meters]), [[1, 'PLA', '#ffffff', 3, 1], [3, 'ABS', '#112233', 1.3, 0.5]]);
  ok('the largest of the pictures in the comments', p.picture?.type === 'image/png' && new DataView(await p.picture.arrayBuffer()).getUint32(16) === 300);
  const pr = await gc(`; generated by PrusaSlicer 2.9.3 on 2026-01-01\n${koerper}; filament used [mm] = 1000.00\n; filament used [cm3] = 2.41\n; estimated printing time (normal mode) = 45m 10s\n; prusaslicer_config = begin\n; extruder_colour = #FF8000\n; filament_colour = ""\n; filament_density = 1.24\n; filament_type = PETG\n; support_material = 0\n; printer_model = MK4\n`, 'Clip_0.4n_0.2mm_PETG_MK4_45m.gcode');
  gleich('PrusaSlicer without a weight: from its own volume and density', [pr.name, pr.slicer, pr.plates[0].minutes, pr.plates[0].support, pr.plates[0].parts], ['Clip', 'PrusaSlicer 2.9.3', 45, false, [{ filament: 1, material: 'PETG', color: '#ff8000', grams: 2.99, meters: 1 }]]);
}
{
  const c = await gc(`;FLAVOR:Marlin\r\n;TIME:5400\r\n;Filament used: 4.52342m, 0m\r\n;Layer height: 0.2\r\n;Generated with Cura_SteamEngine 5.9.0\r\n${koerper}`, 'CE3_Fuss.gcode');
  gleich('Cura: time and length, nothing it does not know', [c.slicer, c.name, c.plates[0].minutes, c.plates[0].grams, c.plates[0].parts], ['Cura 5.9.0', 'CE3 Fuss', 90, undefined, [{ filament: 1, meters: 4.52 }]]);
  ok('6666 is no time', /weder Dauer noch Filament/.test(await gc(';FLAVOR:Marlin\n;TIME:6666\n;Filament used: 0m\n;Generated with Cura_SteamEngine 5.9.0\nG28\n')));
  ok('G-code by hand', /weder Dauer noch Filament/.test(await gc('G28\nG1 X10\n')));
  let gelesen = 0; const gross = { size: 3e9, slice: (a, b = 3e9) => { gelesen += b - a; return new Blob([a === 0 ? BBL.padEnd(b - a, '\n').slice(0, b - a) : Buffer.alloc(b - a, 10)]); } }; const d = await liesDruckdatei(gross, 'riesig.gcode'); ok('of 3 GB only the ends are read', d.plates?.[0].minutes === 204 && gelesen < 2e6, `${gelesen} ${J(d).slice(0, 200)}`);
  const t0 = Date.now(); await gc(`;${'a '.repeat(500_000)}\n${';TIME'.repeat(100_000)}\n${'; thumbnail begin 9x9 9\n'.repeat(20_000)}`); ok('comments made to be slow are not', Date.now() - t0 < 3000, `${Date.now() - t0} ms`);
}
gleich('names of files', ['a/b/Halter_V2_12m.gcode', 'Box_plate_3.gcode.3mf', 'würfel.stl.gcode', 'x_PLA-CF_1d2h3m.gcode.3mf', '../../etc/passwd', '\u202egnp.3mf', '', '.gcode'].map(nameAusDatei), ['Halter V2 12m', 'Box', 'würfel', 'x', 'passwd', 'gnp', '', '']);
ok('a very long name is short', nameAusDatei(`${'ä'.repeat(500)}.gcode`).length === 80);

// ---- spools ----
const sp = (id, material, colorHex, frei = 1000, o = {}) => ({ id, label: `${material} ${id}`, material, brand: '', colorName: '', colorHex, initialGrams: 1000, remainingGrams: frei, reservedGrams: 0, location: '', ...o });
const dev = [{ id: 'p', name: 'P1S', model: 'Bambu Lab P1S', kind: 'drucker', status: 'bereit', location: '', hoursTotal: 0, maintenance: [], nozzle: '0,4 mm' }, { id: 'x', name: 'X1C', model: 'Bambu Lab X1 Carbon', kind: 'drucker', status: 'bereit', location: '', hoursTotal: 0, maintenance: [], nozzle: '0,4 mm' },
  { id: 'a', name: 'AMS', model: '', kind: 'ams', parentId: 'p', status: 'bereit', location: '', hoursTotal: 0, maintenance: [], slots: [{ index: 1, spoolId: 'w1' }, { index: 2, spoolId: 'w2' }, { index: 3, spoolId: 'blau' }, { index: 4 }] }];
const teil = (material, color, grams, filament = 1) => ({ material, color, grams, filament });
const wahl = (parts, spools, printerId = 'p', prints = []) => rollenVorschlag(parts, { spools, devices: dev, printerId, prints });
{
  ok('near colours are near, others are not', farbabstand('#000000', '#1b1b1f') < 12 && farbabstand('#ffffff', '#efeee8') < 12 && farbabstand('#ff0000', '#0000ff') > 100 && farbabstand('#ff0000', 'rot') === undefined, J([farbabstand('#000000', '#1b1b1f'), farbabstand('#ffffff', '#efeee8')]));
  const [a] = wahl([teil('PLA', '#ffffff', 50)], [sp('rot', 'PLA', '#ff0000'), sp('w', 'PLA', '#f4f4f0'), sp('g', 'PETG', '#ffffff')]); gleich('same material and colour: certain', [a.spoolId, a.sicher, a.grund], ['w', true, 'PLA w: gleiches Material, gleiche Farbe, genug Filament.']);
  const [b] = wahl([teil('PLA', '#ffffff', 50, 2)], [sp('w1', 'PLA', '#ffffff'), sp('w2', 'PLA', '#ffffff')]); gleich('two that fit: the slot with the number of the filament', [b.spoolId, b.sicher, b.andere], ['w2', true, ['w1']]);
  const [c] = wahl([teil('PLA', '#ffffff', 50, 4)], [sp('w1', 'PLA', '#ffffff'), sp('w2', 'PLA', '#ffffff')]); gleich('the number does not help: the first slot, and it is said', [c.spoolId, c.sicher, /zweite Rolle/.test(c.grund)], ['w1', false, true]);
  const [d] = wahl([teil('PLA', '#ffffff', 50)], [sp('q', 'PLA', '#ffffff', 900), sp('r', 'PLA', '#ffffff', 300)]); gleich('two in the shelf: the one further used up, and it is said', [d.spoolId, d.sicher], ['r', false]);
  const [e] = wahl([teil('PLA', '#ffffff', 50)], [sp('w1', 'PLA', '#ffffff', 20), sp('voll', 'PLA', '#ffffff', 900)]); gleich('not enough in the AMS: the full one from the shelf', [e.spoolId, e.sicher], ['voll', true]);
  const [f] = wahl([teil('PLA', '#ffffff', 50)], [sp('w1', 'PLA', '#ffffff', 80, { reservedGrams: 60 })]); gleich('none has enough: named, with the grams', [f.spoolId, f.sicher, /nur 20 g frei, gebraucht werden 50 g/.test(f.grund)], ['w1', false, true]);
  const [g] = wahl([teil('PLA', '#ffffff', 50)], [sp('w1', 'PLA', '#ffffff', 900, { emptiedAt: 'x' })]); gleich('a spool that was put away is never proposed', [g.spoolId, g.grund], [undefined, 'Keine Rolle PLA mehr da.']);
  const [h] = wahl([teil('PLA', '#ffffff', 50)], [sp('cf', 'PLA-CF', '#ffffff'), sp('plus', 'PLA+', '#ffffff')]); gleich('PLA+ is PLA, PLA-CF is not', [h.spoolId, h.andere], ['plus', []]);
  const [i] = wahl([teil('TPU-AMS', '#ffffff', 50)], [sp('t', 'TPU', '#ffffff')]); gleich('another kind of the family is a guess', [i.spoolId, i.sicher, /andere Sorte TPU/.test(i.grund)], ['t', false, true]);
  const [k] = wahl([teil('PLA', '#ff0000', 50)], [sp('b', 'PLA', '#0000ff')]); gleich('another colour, the only spool: named and said', [k.spoolId, k.sicher, /einzige Rolle PLA, andere Farbe als in der Datei \(Rot\)/.test(k.grund)], ['b', false, true]);
  const [l] = wahl([teil('PLA', '#ff0000', 50)], [sp('b', 'PLA', '#0000ff'), sp('n', 'PLA', '#00ff00')]); gleich('another colour, several: asked', [l.spoolId, l.grund], [undefined, 'Kein PLA in Rot da. Welche Rolle soll es sein?']);
  const m = wahl([teil('PLA', '#dddddd', 50, 1), teil('PLA', '#ffffff', 50, 2)], [sp('w', 'PLA', '#ffffff')]); gleich('two colours never share a spool: it goes to the one it fits', m.map((x) => x.spoolId), [undefined, 'w']);
  const n = wahl([teil('PLA', '#ffffff', 60, 1), teil('PLA', '#ffffff', 60, 2)], [sp('w', 'PLA', '#ffffff', 100)]); gleich('one colour twice: the grams of both count', n.map((x) => [x.spoolId, x.sicher]), [['w', true], ['w', false]]);
  const o = wahl([{ meters: 3 }], [sp('r', 'PLA', '#ff0000')], 'x', [{ id: 'd', printerId: 'x', spoolId: 'r', gramsPlanned: 5, status: 'fertig', finishedAt: '2026-12-01T10:00:00Z' }]); gleich('no material: the spool that was on the printer, and it is said', [o[0].spoolId, o[0].sicher, /zuletzt an diesem Drucker/.test(o[0].grund)], ['r', false, true]);
  gleich('no material and no print before: asked', wahl([{ meters: 3 }], [sp('r', 'PLA', '#ff0000')], 'x').map((x) => [x.spoolId, x.sicher]), [[undefined, false]]);
  const [q] = wahl([teil('PLA', '#ffffff', 50)], [sp('s', 'PLA', '#ffffff', 900), sp('t', 'PLA', '#ffffff', 900, { tray: 'AMS A2 · X1C' })], 'x'); gleich('a slot the printer reported counts, for that printer', [q.spoolId, q.sicher], ['t', true]);
  gleich('no spools at all, no parts at all', [wahl([teil('PLA', '#ffffff', 5)], []).map((x) => x.spoolId), wahl([], [])], [[undefined].map(() => undefined), []]);
}
// ---- the form ----
{
  const spools = [sp('w1', 'PLA', '#ffffff'), sp('blau', 'PETG', '#0a2989')], lager = { spools, devices: dev, prints: [], defaultPrinterId: 'x' };
  const d = await lies([[INFO, info([P1, P2])]]); const a = druckwerte(d, lager, { index: 1, printerId: 'x' });
  gleich('the values of the form: name with its plate, the printer it was sliced for, minutes, lines', a.felder, { name: 'Haken · Platte 1', printerId: 'p', minutes: 204, teile: [{ spoolId: 'w1', grams: 60 }, { spoolId: 'blau', grams: 24 }] });
  gleich('all certain: nothing to say', a.hinweise, []);
  const pr = mitTeilen(a.felder.teile); gleich('… and they are the parts of a print', [pr.spoolId, pr.gramsPlanned, pr.parts.length], ['w1', 84, 2]);
  gleich('the other plate', druckwerte(d, lager, { index: 2 }).felder.minutes, 10);
  const c = await gc(';FLAVOR:Marlin\n;TIME:5400\n;Filament used: 4.5m\n;Generated with Cura_SteamEngine 5.9.0\nG28\n'), k = druckwerte(c, lager, { printerId: 'x' });
  ok('what the file does not say is missing, and said', !('printerId' in k.felder) && k.felder.minutes === 90 && J(k.felder.teile) === '[{}]' && k.hinweise.some((x) => /Gramm/.test(x)) && k.hinweise.some((x) => /kein Material/.test(x)), J(k));
  const o = druckwerte({ kind: 'gcode', name: 'x', plates: [{ index: 1, minutes: 5, grams: 7.4, parts: [{ material: 'PLA', color: '#ffffff' }] }], printerModel: 'Creality K1', nozzle: 0.6 }, lager, { printerId: 'p' });
  ok('another printer and another nozzle are said; one filament takes the weight of the plate', /Creality K1/.test(o.hinweise[0]) && /0,6 mm.*0,4 mm/.test(o.hinweise[1]) && o.felder.teile[0].grams === 7, J(o));
  const p = druckwerte(await lies([[MODELL, modell('Vase')]], 'Vase.3mf'), lager); ok('a project only brings its name, and says why', J(p.felder) === '{"name":"Vase"}' && /noch nicht geschnitten/.test(p.hinweise[0]), J(p));
  const v = druckwerte({ kind: 'geschnitten', name: 'n'.repeat(80), plates: [{ index: 1, parts: Array.from({ length: 40 }, () => teil('PLA', '#ffffff', 0.3)) }, { index: 2, parts: [] }] }, lager); ok('40 filaments: as many as a print takes, no line of 0 g, a name that fits', v.felder.teile.length === 24 && v.felder.teile.every((x) => x.grams === 1) && v.felder.name.length === 80 && v.felder.name.endsWith(' · Platte 1'), J(v.felder.name));
  gleich('"X1C" and "Bambu Lab X1 Carbon" are one printer', druckerFuer({ printerModel: 'Bambu Lab X1 Carbon' }, [{ ...dev[1], model: 'X1C' }]).length, 1);
}
console.log(bad ? `\n${bad} failed` : '\nall good'); process.exit(bad ? 1 : 0);
