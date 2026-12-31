// The folder of an opened project (src/lib/projektmappe.ts), without a browser. node scripts/projektmappe-test.mjs
const { projektmappe, geltendeVersion, bilderVon, modellAdresse, modellquelle } = await import('../src/lib/projektmappe.ts');
let bad = 0; const ok = (n, c, m = '') => { if (!c) bad++; console.log(`${c ? 'OK  ' : 'FAIL'} ${n}${c ? '' : ` ${m}`}`); };
const J = JSON.stringify, tag = (iso) => `am ${iso}`;
const leer = { versions: [], files: [], notes: '', experiences: [], toolIds: [] };
const v = (label, status, changes = []) => ({ id: label, label, status, changes, createdAt: '' });
const datei = (name, x = {}) => ({ id: name, name, kind: 'stl', createdAt: '2026-01-01', ...x });

let m = projektmappe(leer, [], [], tag);
ok('nothing in it: no line, everything offered', m.zeilen.length === 0 && m.leer.join() === 'versionen,dateien,notizen,werkzeuge', J(m));
m = projektmappe({ ...leer, notes: '  \n ', experiences: ['', '  '] }, [], [], tag);
ok('blanks are not content', m.zeilen.length === 0 && m.leer.includes('notizen'), J(m));

ok('the version that counts: final before current before best, never a rejected one while another is there', geltendeVersion([v('v1', 'final'), v('v2', 'aktuell'), v('v3', 'verworfen')]).label === 'v1' && geltendeVersion([v('v1', 'beste'), v('v2', 'aktuell'), v('v3', 'verworfen')]).label === 'v2' && geltendeVersion([v('v1', 'verworfen'), v('v2', 'verworfen')]).label === 'v2' && geltendeVersion([]) === undefined);
m = projektmappe({ ...leer, versions: [v('v3', 'aktuell', ['Wand 2 mm', '', 'Ablaufloch', 'Rest'])] }, [], [], tag);
ok('a version says what changed, two things at most', m.zeilen[0].text === 'v3: Wand 2 mm, Ablaufloch' && m.zeilen[0].neben === 'aktuell', J(m.zeilen));

m = projektmappe({ ...leer, files: [datei('a.stl'), datei('foto', { kind: 'foto', dataUrl: 'data:x' }), datei('b.3mf')] }, [], [], tag);
ok('files without the pictures, the first by name and how many more', m.zeilen.length === 1 && m.zeilen[0].text === 'a.stl' && m.zeilen[0].neben === '+1', J(m.zeilen));
m = projektmappe({ ...leer, files: [datei('foto', { kind: 'foto', dataUrl: 'data:x' })] }, [], [], tag);
ok('only pictures: "Dateien" is still offered', m.leer.includes('dateien'));
ok('pictures newest first, an entry without picture data is none', bilderVon({ files: [datei('alt', { dataUrl: 'x', createdAt: '2026-01-01' }), datei('ohne'), datei('neu', { dataUrl: 'x', createdAt: '2026-02-01' }), datei('kaputt', { dataUrl: 'x', createdAt: '?' })] }).map((f) => f.name).join() === 'neu,alt,kaputt');

const geraete = [{ id: 'w1', kind: 'werkzeug', name: 'Feile', status: 'bereit' }, { id: 'w2', kind: 'werkzeug', name: 'Zange', status: 'fehlt' }, { id: 'd1', kind: 'drucker', name: 'X1C', status: 'bereit' }];
m = projektmappe({ ...leer, toolIds: ['w1', 'd1', 'weg'] }, geraete, [], tag);
ok('tools by name; a printer or a deleted tool is none', m.zeilen[0].text === 'Feile' && !m.zeilen[0].warn, J(m.zeilen));
m = projektmappe({ ...leer, toolIds: ['w1', 'w2'] }, geraete, [], tag);
ok('a missing tool is what the line says', m.zeilen[0].text === 'Zange' && m.zeilen[0].neben === 'fehlt' && m.zeilen[0].warn, J(m.zeilen));

m = projektmappe({ ...leer, notes: ' Brim! ', experiences: ['alt', 'neu'] }, [], [{ title: 'v1 begonnen', at: '2026-11-11' }], tag);
ok('note, the last lesson with how many more, the latest of the diary with its day', J(m.zeilen.map((z) => [z.label, z.text, z.neben])) === J([['Notiz', 'Brim!', undefined], ['Gelernt', 'neu', '+1'], ['Tagebuch', 'v1 begonnen', 'am 2026-11-11']]).replaceAll('undefined', 'null'), J(m.zeilen));
// where a found model comes from
ok('the address of a model: what one types becomes a web page, or nothing', modellAdresse(' makerworld.com/de/models/1 ') === 'https://makerworld.com/de/models/1' && modellAdresse('http://x.at/a') === 'http://x.at/a' && ['javascript:alert(1)', 'data:text/html,x', 'Vase von Mara', 'vase', '', undefined, 'file:///etc'].every((x) => modellAdresse(x) === undefined));
ok('the page by the name one knows, any other by its host; the licence beside it', J(modellquelle({ modelUrl: 'https://www.printables.com/model/2', modelLicence: ' CC BY ' })) === J({ url: 'https://www.printables.com/model/2', name: 'Printables', lizenz: 'CC BY' }) && modellquelle({ modelUrl: 'https://notprintables.com/x' }).name === 'notprintables.com' && modellquelle({}) === undefined && modellquelle({ modelUrl: 'javascript:1' }) === undefined);
console.log(bad ? `\n${bad} FAILED` : '\nall good'); process.exit(bad ? 1 : 0);
