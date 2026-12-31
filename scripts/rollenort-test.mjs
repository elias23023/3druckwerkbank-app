// node scripts/rollenort-test.mjs   where a spool is (src/lib/rollenort.ts): the slot is read from the devices, the storage place
// stays the owner's, old texts are cleaned while loading. Pure rules first, then the store (loaded the way the app's bundler does).
process.env.TZ = 'Europe/Vienna';
import { createServer } from 'vite';
import { fachAusText, fachVon, heimatort, mitOrt, ortLesen, ortsverb, rollenort, slottexte } from '../src/lib/rollenort.ts';
let bad = 0; const ok = (name, good, info = '') => { if (!good) bad += 1; console.log(`${good ? 'OK  ' : 'FAIL'} ${name} ${good ? '' : info}`); };
const J = (x) => JSON.stringify(x);

const ams = { id: 'ams', name: 'AMS', slots: [{ index: 1 }, { index: 2, spoolId: 'a' }] };
const a = { id: 'a', location: 'Regal B2' }, b = { id: 'b', location: 'Regal A1' };
ok('a spool in a slot says the slot, its storage place waits', rollenort(a, [ams]) === 'AMS Slot 2' && heimatort(a, [ams]) === 'Regal B2');
ok('a spool on the shelf says its storage place and nothing twice', rollenort(b, [ams]) === 'Regal A1' && heimatort(b, [ams]) === '');
ok('what the printer reported stands before the slot', rollenort({ ...a, tray: 'AMS A1' }, [ams]) === 'AMS A1');
ok('fachVon names device and slot', J(fachVon('a', [ams])) === J({ deviceId: 'ams', index: 2, name: 'AMS Slot 2' }) && fachVon('b', [ams]) === undefined);
const l = [a, b]; const m = mitOrt(l, [ams]);
ok('mitOrt changes only what is away from home', m[0].location === 'AMS Slot 2' && m[1] === b && a.location === 'Regal B2');
ok('mitOrt: everything at home is the same list', mitOrt(l, []) === l);
// two AMS of one name, the sentence, a slot typed as a place
{ const zwei = [{ id: 'd1', name: 'X1C' }, { id: 'd2', name: 'P1S' }, { id: 'm1', name: 'AMS', parentId: 'd1', slots: [{ index: 1, spoolId: 'a' }] }, { id: 'm2', name: 'AMS', parentId: 'd2', slots: [{ index: 1, spoolId: 'b' }] }];
  ok('two AMS of the same name are told apart by their printer', rollenort(a, zwei) === 'AMS (X1C) Slot 1' && rollenort(b, zwei) === 'AMS (P1S) Slot 1', rollenort(a, zwei));
  ok('... and by their number where no printer tells them apart', rollenort(b, zwei.map((x) => ({ ...x, parentId: undefined }))) === 'AMS (2) Slot 1'); }
ok('the sentence fits the place', J(['im Drucker', 'Rollenhalter außen · X1C', 'AMS Slot 2'].map(ortsverb)) === J(['Steckt', 'Hängt am', 'Liegt in']));
ok('the name of a slot typed as a place is that slot', J(fachAusText(' ams slot 2 ', [ams])) === J({ deviceId: 'ams', index: 2, name: 'AMS Slot 2' }) && fachAusText('AMS Slot 9', [ams]) === undefined && fachAusText('Regal A1', [ams]) === undefined && fachAusText('', [ams]) === undefined);
// old texts
const O = (t, tray, n = [{ name: 'AMS', slots: [1, 2, 3, 4].map((index) => ({ index })) }], bambu = true) => J(ortLesen(t, tray, { slots: slottexte(n), bambu }));
ok('old: the text of a slot that exists goes', O('AMS Slot 4') === J({ location: '' }) && O('AMS Slot 4', 'AMS A1') === J({ location: '', tray: 'AMS A1' }));
ok('old: an AMS with a name of its own', O('Kiste Slot 2', undefined, [{ name: 'Kiste', slots: [{ index: 2 }] }]) === J({ location: '' }) && O('Kiste Slot 2') === J({ location: 'Kiste Slot 2' }));
ok('old: a tray reported by the printer moves to its own field', O('AMS A1 · X2D') === J({ location: '', tray: 'AMS A1 · X2D' }) && O('Rollenhalter außen') === J({ location: '', tray: 'Rollenhalter außen' }) && O('AMS HT A') === J({ location: '', tray: 'AMS HT A' }) && O('im Drucker') === J({ location: '', tray: 'im Drucker' }));
ok('... only where a printer or a spool of the Bambu cloud is', O('im Drucker', undefined, [], false) === J({ location: 'im Drucker' }) && O('AMS A1', undefined, [], false) === J({ location: 'AMS A1' }));
ok('old: what a person typed stays', ['Regal A1', 'AMS Regal', 'neben dem AMS', 'Slot 3', 'Regal Slot 3', '', 'Mein altes AMS, Slot 3', 'Schublade unter dem AMS Slot 3', 'AMS 2 Slot 1', 'AMS Slot 12'].every((t) => O(t) === J({ location: t })));

const vite = await createServer({ configFile: false, server: { middlewareMode: true, hmr: false, watch: null }, optimizeDeps: { noDiscovery: true }, logLevel: 'silent' });
try {
  globalThis.window = Object.assign(new EventTarget(), { matchMedia: () => ({ matches: false }) });
  const memory = new Map();
  Object.defineProperty(globalThis, 'localStorage', { value: { getItem: (k) => memory.get(k) ?? null, setItem: (k, w) => memory.set(k, w), removeItem: (k) => memory.delete(k) } });
  const { useStore, normalizeState, normalizeOver } = await vite.ssrLoadModule('/src/store.ts');
  const st = () => useStore.getState(), rolle = (id) => st().spools.find((x) => x.id === id), wo = (id) => rollenort(rolle(id), st().devices);
  const sp = (id, location) => ({ id, label: id, material: 'PLA', brand: '', colorName: '', colorHex: '#888888', initialGrams: 1000, remainingGrams: 500, reservedGrams: 0, location });
  const geraet = { id: 'ams', name: 'AMS', model: '', kind: 'ams', status: 'bereit', location: '', hoursTotal: 0, maintenance: [], slots: [{ index: 1 }, { index: 2 }, { index: 3 }, { index: 4 }] };
  const frisch = () => useStore.setState({ projects: [], spools: [sp('grau', 'Regal B2'), sp('gruen', 'Regal B3')], devices: [geraet], prints: [], tasks: [], reports: [], shopping: [] });
  frisch(); st().assignSlot('ams', 4, 'grau'); st().assignSlot('ams', 4, 'gruen');
  ok('store: two spools never claim one slot, the one that left is at its place again', wo('gruen') === 'AMS Slot 4' && wo('grau') === 'Regal B2' && rolle('gruen').location === 'Regal B3', J([wo('gruen'), wo('grau')]));
  st().assignSlot('ams', 1, 'gruen'); ok('store: a spool sits in one slot only', wo('gruen') === 'AMS Slot 1' && !st().devices[0].slots[3].spoolId);
  st().assignSlot('ams', 1, undefined); ok('store: emptying the slot brings the place back', wo('gruen') === 'Regal B3');
  st().undo(); ok('store: and it can be taken back', wo('gruen') === 'AMS Slot 1', wo('gruen'));
  st().takeOut('gruen'); ok('store: takeOut', wo('gruen') === 'Regal B3' && st().devices[0].slots.every((x) => !x.spoolId));
  frisch(); st().assignSlot('ams', 2, 'grau'); st().deleteDevice('ams'); ok('store: the AMS is deleted, its spools are at their places', wo('grau') === 'Regal B2');
  frisch(); useStore.setState({ spools: [{ ...sp('grau', 'Regal B2'), tray: 'AMS A3' }] }); st().assignSlot('ams', 2, 'grau'); ok('store: a tap is newer than what the printer said before', wo('grau') === 'AMS Slot 2');
  frisch(); useStore.setState({ spools: [{ ...sp('grau', 'Regal B2'), tray: 'im Drucker' }] }); st().takeOut('grau'); ok('store: „Nicht mehr im Drucker“', wo('grau') === 'Regal B2');
  // loading
  const alt = { devices: [{ ...geraet, name: 'Kiste', slots: [{ index: 1, spoolId: 'x' }, { index: 3 }] }], spools: [sp('x', 'Kiste Slot 1'), sp('y', 'Schublade unter dem AMS Slot 1'), sp('z', 'Regal A1'), { ...sp('v', 'AMS B2'), bambuUid: 'm' }] };
  const n = normalizeState(alt); ok('loading cleans the old texts', J(n.spools.map((s) => [s.location, s.tray])) === J([['', undefined], ['Schublade unter dem AMS Slot 1', undefined], ['Regal A1', undefined], ['', 'AMS B2']]), J(n.spools.map((s) => [s.location, s.tray])));
  ok('loading twice changes nothing', J(normalizeState(n)) === J(n));
  const cur = { ...n, projects: [], tasks: [], prints: [], reports: [], appointments: [], shopping: [], energy: [] };
  const o = normalizeOver({ ...cur, spools: [...cur.spools, sp('w', 'Kiste Slot 3')] }, cur); ok('a change of another member is cleaned with the names of all devices, the others stay the same objects', o.spools[4].location === '' && o.spools[0] === cur.spools[0], J(o.spools[4]));
  // spools and slots of a foreign backup (31.12.2026: an object as `openedAt` broke the sheet of the spool, one as `price` gave NaN)
  { const s = (x) => normalizeState({ spools: [{ ...sp('g', 'R'), ...x }] }).spools[0]; const text = ['openedAt', 'lastDriedAt', 'emptiedAt', 'profile', 'notes', 'reorderUrl', 'bambuUid', 'tray', 'price'];
    ok('a spool keeps no field of the wrong type', [{ a: 1 }, 7, [1], true, null].every((g) => text.every((k) => k === 'price' && g === 7 ? s({ price: 7 }).price === 7 : s({ [k]: g })[k] === undefined)), J(s(Object.fromEntries(text.map((k) => [k, { a: 1 }])))));
    ok('a link to buy it again stays as typed, never another scheme', s({ reorderUrl: 'www.shop.at/pla' }).reorderUrl === 'www.shop.at/pla' && s({ reorderUrl: 'https://shop.at' }).reorderUrl === 'https://shop.at' && ['javascript:alert(1)', ' data:text/html,x'].every((u) => s({ reorderUrl: u }).reorderUrl === undefined));
    ok('a tray is a short text', s({ tray: 'x'.repeat(5000) }).tray.length === 80);
    ok('slots are whole numbers, each one once', J(normalizeState({ devices: [{ ...geraet, slots: [{ index: 1, spoolId: 'x' }, { index: 1, spoolId: 'y' }, { index: 'zwei', spoolId: {} }, null, { index: 2, spoolId: { a: 1 } }] }] }).devices[0].slots) === J([{ index: 1, spoolId: 'x' }, { index: 2 }])); }
  // the link of a found model
  const p = (x) => normalizeState({ projects: [{ id: 'p', name: 'p', ...x }] }).projects[0];
  ok('the link of a model: http(s) only', p({ modelUrl: 'https://makerworld.com/de/models/1' }).modelUrl === 'https://makerworld.com/de/models/1' && ['javascript:alert(1)', 'data:text/html,x', '/api/x', 5, { a: 1 }].every((u) => p({ modelUrl: u }).modelUrl === undefined));
  ok('the note of its licence: words, not too many', p({ modelLicence: 'CC BY' }).modelLicence === 'CC BY' && p({ modelLicence: 'x'.repeat(900) }).modelLicence.length === 200 && p({ modelLicence: { a: 1 } }).modelLicence === undefined);
} finally { await vite.close(); }
console.log(bad ? `${bad} failed` : 'all passed'); process.exit(bad ? 1 : 0);
