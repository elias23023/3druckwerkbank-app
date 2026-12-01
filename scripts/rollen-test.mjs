// node scripts/rollen-test.mjs [<datei.json>]   the reckoning that brings the spools of the printers into the material
// (src/lib/bambuRollen.ts), without a browser. With a file (a list of printers as the server reports them) it only prints what would happen.
import { readFileSync } from 'node:fs';
import { rollenAbgleich, bibliothekAbgleich, farbname, trayOrt } from '../src/lib/bambuRollen.ts';
let n = 0; const newId = () => `s-neu${++n}`;
if (process.argv[2]) { const j = JSON.parse(readFileSync(process.argv[2], 'utf8')); const r = j.filaments ? bibliothekAbgleich(j.filaments, j.drucker ?? [], [], { anlegen: true }) : rollenAbgleich(j, [], { anlegen: 'alle', newId }); console.log(`${r.neu} neu:`); for (const s of r.rollen) console.log(`  ${s.label} | ${s.material} | ${s.colorHex} | ${s.remainingGrams} / ${s.initialGrams} g | ${s.location} | Marke ${s.bambuUid ? 'ja' : 'nein'}`); process.exit(0); }
let bad = 0; const ok = (name, good, info = '') => { if (!good) bad += 1; console.log(`${good ? 'OK  ' : 'FAIL'} ${name} ${good ? '' : info}`); };
const dev = (trays, ext) => [{ id: 'x', name: 'X2D', model: 'X2D', online: true, live: { at: 0, ams: [{ id: 0, trays }, { id: 128, trays: [{ slot: 0, type: 'PLA-S', name: 'Support for PLA', remain: 57, grams: 500, tag: true, uid: 'u-ht' }] }], ext } }];
const T = [{ slot: 0, type: 'PETG', name: 'PETG Basic', color: '#ffffff', remain: 85, grams: 1000, tag: true, uid: 'u1', tempMin: 230, tempMax: 260 }, { slot: 1, empty: true }, { slot: 2, type: 'PLA', color: '#ff8800' }, { slot: 3, type: 'PETG', name: 'PETG Basic', color: '#4f2c1d', remain: 14, grams: 1000, tag: true, uid: 'u4' }];
let r = rollenAbgleich(dev(T), [], { anlegen: 'alle', newId });
ok('all four spools are made, the empty tray is not', r.neu === 4 && r.geaendert === 0 && r.rollen.length === 4, JSON.stringify(r));
const a1 = r.rollen.find((s) => s.bambuUid === 'u1');
ok('a tagged spool: name with colour, rest, place, profile, fixed id', a1?.id === 's-bu1' && a1.label === 'PETG Basic Weiß' && a1.remainingGrams === 850 && a1.initialGrams === 1000 && a1.location === 'AMS A1' && a1.brand === 'Bambu Lab' && a1.profile === '230–260 °C' && a1.reservedGrams === 0, JSON.stringify(a1));
ok('a spool without a tag: full weight, own id; the AMS HT by its name', r.rollen.some((s) => s.material === 'PLA' && !s.bambuUid && s.remainingGrams === 1000 && s.location === 'AMS A3' && s.id.startsWith('s-neu')) && r.rollen.find((s) => s.bambuUid === 'u-ht')?.location === 'AMS HT A');
const lager = r.rollen;
ok('a second run changes nothing', (() => { const x = rollenAbgleich(dev(T), lager, { anlegen: 'alle', newId }); return x.neu === 0 && x.geaendert === 0; })());
r = rollenAbgleich(dev(T), [], { anlegen: 'marke', newId });
ok('the running comparison only makes tagged spools', r.neu === 3 && r.rollen.every((s) => s.bambuUid));
r = rollenAbgleich(dev(T), [], { anlegen: 'keine', newId }); ok('without making: nothing', r.rollen.length === 0);
// the measured rest follows, from one per cent step on; a precise value booked by hand stays within that step
const eigen = lager.map((s) => (s.bambuUid === 'u1' ? { ...s, remainingGrams: 853 } : s));
ok('3 g apart: the booked value stays', rollenAbgleich(dev(T), eigen, { anlegen: 'marke', newId }).geaendert === 0);
const weiter = T.map((t) => (t.uid === 'u1' ? { ...t, remain: 80 } : t)); r = rollenAbgleich(dev(weiter), eigen, { anlegen: 'marke', newId });
ok('a per cent step and more: the measured rest is taken', r.geaendert === 1 && r.rollen[0].bambuUid === 'u1' && r.rollen[0].remainingGrams === 800, JSON.stringify(r.rollen));
// the spool moves to another tray, another leaves the printer
const getauscht = [{ ...T[3], slot: 0 }, { slot: 1, empty: true }, T[2], { slot: 3, empty: true }]; r = rollenAbgleich(dev(getauscht), lager, { anlegen: 'marke', newId });
ok('moved spool gets its new tray, the one taken out loses its place', r.rollen.find((s) => s.bambuUid === 'u4')?.location === 'AMS A1' && r.rollen.find((s) => s.bambuUid === 'u1')?.location === '' && r.neu === 0, JSON.stringify(r.rollen.map((s) => [s.bambuUid, s.location])));
// a spool the owner made by hand before is adopted, not doubled
const hand = [{ id: 's-hand', label: 'Mein PETG braun', material: 'petg', brand: '', colorName: 'braun', colorHex: '#4F2C1D', initialGrams: 1000, remainingGrams: 400, reservedGrams: 120, location: 'Regal A1' }];
r = rollenAbgleich(dev([T[3]]), hand, { anlegen: 'alle', newId }); const ad = r.rollen.find((s) => s.id === 's-hand');
ok('a hand-made spool of the same material and colour is adopted', r.neu === 1 && ad?.bambuUid === 'u4' && ad.label === 'Mein PETG braun' && ad.remainingGrams === 140 && ad.reservedGrams === 120 && ad.location === 'AMS A4', JSON.stringify(r.rollen));
ok('two trays of the same kind without a tag take two different spools', (() => { const two = [{ slot: 0, type: 'PLA', color: '#000000' }, { slot: 1, type: 'PLA', color: '#000000' }]; const x = rollenAbgleich(dev(two), [], { anlegen: 'alle', newId }); const y = rollenAbgleich(dev(two), x.rollen, { anlegen: 'alle', newId }); return x.rollen.filter((s) => s.material === 'PLA').length === 2 && y.neu === 0; })());
ok('the spool outside and two printers', (() => { const d2 = [...dev(T, { slot: 254, type: 'TPU', color: '#112233' }), { id: 'y', name: 'A1', model: 'A1', online: true, live: { at: 0, ams: [{ id: 0, trays: [{ slot: 0, type: 'PLA', color: '#00ff00', tag: true, uid: 'u9' }] }] } }]; const x = rollenAbgleich(d2, [], { anlegen: 'alle', newId }); return x.rollen.find((s) => s.material === 'TPU')?.location === 'Rollenhalter außen · X2D' && x.rollen.find((s) => s.bambuUid === 'u9')?.location === 'AMS A1 · A1'; })());
ok('a printer without a report changes nothing', rollenAbgleich([{ id: 'z', name: 'A1', model: 'A1', online: false, live: null }], lager, { anlegen: 'alle', newId }).rollen.length === 0);
ok('colour names', farbname('#ffffff') === 'Weiß' && farbname('#000000') === 'Schwarz' && farbname('#001489') === 'Blau' && farbname('#4f2c1d') === 'Braun' && farbname('#ff8800') === 'Orange' && farbname('#00aa44') === 'Grün' && farbname('#888888') === 'Grau' && farbname('nix') === '' && farbname(undefined) === '', [farbname('#001489'), farbname('#4f2c1d'), farbname('#ff8800'), farbname('#00aa44')].join());
ok('places', trayOrt(0, 0) === 'AMS A1' && trayOrt(1, 3) === 'AMS B4' && trayOrt(128, 0) === 'AMS HT A' && trayOrt(0, 254) === 'Rollenhalter außen');
// the filament library of the account
const L = [{ id: '1', vendor: 'Bambu Lab', type: 'PLA', name: 'PLA Wood', color: '#d8c9a3', rest: 580, gewicht: 1000, uid: 'u1' }, { id: '2', vendor: 'Bambu Lab', type: 'PETG', name: 'PETG Basic', color: '#000000', rest: 1000, gewicht: 1000, uid: 'u2', inPrinter: true, dev: 0, ams: 0, slot: 2 }, { id: '3', vendor: 'Bambu Lab', type: 'PETG', name: 'PETG Basic', color: '#000000', rest: 110, gewicht: 1000, uid: 'u3' },
  { id: '4', vendor: 'eSun', type: 'PLA', name: 'PLA+', color: '#ff0000', rest: 400, gewicht: 1000 }, { id: '5', type: 'PLA', name: 'PLA Basic', color: '#00ff00', rest: 0, gewicht: 1000, leer: true, uid: 'u5' }, { id: '6', type: 'PLA-S', name: 'Support for PLA', rest: 285, gewicht: 500, uid: 'u6', inPrinter: true, dev: 0, ams: 128, slot: 0 }, { id: '7' }];
let b = bibliothekAbgleich(L, ['X2D', 'A1'], [], { anlegen: true });
ok('library: every spool with rest is made, the used-up one and the empty entry are not', b.neu === 5 && b.geaendert === 0 && !b.rollen.some((s) => s.bambuUid === 'u5'), JSON.stringify(b.rollen.map((s) => s.label)));
const w = b.rollen.find((s) => s.bambuUid === 'u1');
ok('library: grams as the cloud gives them, maker, place', w?.label === 'PLA Wood Hellgelb' || (w?.remainingGrams === 580 && w.initialGrams === 1000 && w.brand === 'Bambu Lab' && w.location === '' && w.id === 's-bu1'), JSON.stringify(w));
ok('library: two spools of the same kind get numbers, the one in the printer its tray', b.rollen.filter((s) => s.label.startsWith('PETG Basic Schwarz')).map((s) => s.label).sort().join('|') === 'PETG Basic Schwarz|PETG Basic Schwarz #2' && b.rollen.find((s) => s.bambuUid === 'u2')?.location === 'AMS A3' && b.rollen.find((s) => s.bambuUid === 'u6')?.location === 'AMS HT A');
ok('library: a spool without a tag is known by its number in the library', b.rollen.find((s) => s.brand === 'eSun')?.bambuUid === 'lib4' && b.rollen.find((s) => s.brand === 'eSun')?.id === 's-blib4');
ok('library: a second run changes nothing', (() => { const x = bibliothekAbgleich(L, ['X2D'], b.rollen, { anlegen: true }); return x.neu === 0 && x.geaendert === 0; })());
const spaeter = L.map((f) => (f.id === '1' ? { ...f, rest: 520 } : f.id === '2' ? { ...f, inPrinter: false, ams: undefined, slot: undefined } : f.id === '3' ? { ...f, inPrinter: true, dev: 0, ams: 0, slot: 2 } : f));
b = bibliothekAbgleich(spaeter, ['X2D'], b.rollen, { anlegen: true });
ok('library: rest follows, a spool taken out loses its tray, the new one gets it', b.neu === 0 && b.rollen.find((s) => s.bambuUid === 'u1')?.remainingGrams === 520 && b.rollen.find((s) => s.bambuUid === 'u2')?.location === '' && b.rollen.find((s) => s.bambuUid === 'u3')?.location === 'AMS A3', JSON.stringify(b.rollen.map((s) => [s.bambuUid, s.remainingGrams, s.location])));
ok('library and trays know the same spool as one', (() => { const viaTray = rollenAbgleich(dev([{ slot: 0, type: 'PLA', name: 'PLA Wood', color: '#d8c9a3', remain: 58, grams: 1000, tag: true, uid: 'u1' }]), [], { anlegen: 'marke', newId }).rollen; const x = bibliothekAbgleich(L, ['X2D'], viaTray, { anlegen: true }); return viaTray.some((s) => s.id === 's-bu1') && !x.rollen.some((s) => s.id !== 's-bu1' && s.bambuUid === 'u1') && x.neu === 4; })());
ok('library: a hand-made spool of the same material and colour is adopted with its name and reservation', (() => { const x = bibliothekAbgleich([L[3]], [], [{ id: 's-h', label: 'Rotes PLA', material: 'PLA', brand: '', colorName: '', colorHex: '#FF0000', initialGrams: 1000, remainingGrams: 900, reservedGrams: 50, location: 'Regal' }], { anlegen: true }); return x.neu === 0 && x.rollen[0].id === 's-h' && x.rollen[0].label === 'Rotes PLA' && x.rollen[0].remainingGrams === 400 && x.rollen[0].reservedGrams === 50 && x.rollen[0].location === 'Regal' && x.rollen[0].bambuUid === 'lib4'; })());
ok('library: without making, unknown spools stay out', bibliothekAbgleich(L, [], [], { anlegen: false }).rollen.length === 0);
console.log(bad ? `${bad} failed` : 'all passed'); process.exit(bad ? 1 : 0);
