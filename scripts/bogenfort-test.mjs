// node scripts/bogenfort-test.mjs   a sheet whose entry is gone (src/lib/bogenfort.ts): which sheets stand on an entry, and that the
// host of the sheets asks before it draws one. The second half runs the real store in memory: no browser, no account, no network.
import fs from 'node:fs';
import { createServer } from 'vite';
import { bogenFort, FORT_WORT } from '../src/lib/bogenfort.ts';
let bad = 0; const ok = (name, good, info = '') => { if (!good) bad += 1; console.log(`${good ? 'OK  ' : 'FAIL'} ${name} ${good ? '' : info}`); };
const J = (x) => JSON.stringify(x);
const lies = (p) => fs.readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

const da = { prints: [{ id: 'd1' }], devices: [{ id: 'g1' }, { id: 'ams' }], projects: [{ id: 'p1' }, { id: 'korb', deletedAt: '2026-12-01T00:00:00Z' }], reports: [{ id: 'r1' }] }, leer = { prints: [], devices: [], projects: [], reports: [] };
const BOEGEN = [[{ kind: 'druck', printId: 'd1' }, 'druck'], [{ kind: 'geraet', deviceId: 'g1' }, 'geraet'], [{ kind: 'fach', deviceId: 'ams', index: 2 }, 'geraet'], [{ kind: 'version', projectId: 'p1' }, 'projekt'],
  [{ kind: 'abschliessen', projectId: 'p1' }, 'projekt'], [{ kind: 'projektDetail', projectId: 'p1', tab: 'drucke' }, 'projekt'], [{ kind: 'bericht', reportId: 'r1' }, 'bericht']];
ok('while the entry is there every sheet is drawn as before', BOEGEN.every(([b]) => bogenFort(b, da) === undefined), J(BOEGEN.map(([b]) => bogenFort(b, da))));
ok('the entry is gone: the sheet says which one', BOEGEN.every(([b, art]) => bogenFort(b, leer) === art), J(BOEGEN.map(([b]) => bogenFort(b, leer))));
ok('a project in the bin is still there (its sheets show it)', bogenFort({ kind: 'projektDetail', projectId: 'korb', tab: 'notizen' }, da) === undefined);
ok('sheets without an entry, and forms that begin a new one, are never taken for gone', [{ kind: 'einstellungen' }, { kind: 'neu' }, { kind: 'spule' }, { kind: 'spule', spoolId: 'weg' }, { kind: 'projektForm' }, { kind: 'neuerDruck', aendern: 'weg' }, { kind: 'termin', terminId: 'weg' }, { kind: 'geraete' }, { kind: 'eingang' }].every((b) => bogenFort(b, leer) === undefined));
ok('each has a title and one plain sentence', Object.values(FORT_WORT).every((w) => w.titel && /^Diese[sn] \p{Lu}\p{L}+ gibt es nicht mehr\.$/u.test(w.satz)), J(FORT_WORT));

// every sheet that draws nothing without its entry is one the host knows (a new one of this kind must be added to bogenFort)
{
  const host = lies('src/ui/SheetHost.tsx'), nichts = [['src/forms/DruckSheet.tsx', 'druck'], ['src/forms/GeraetSheet.tsx', 'geraet'], ['src/ui/Fachwahl.tsx', 'fach'], ['src/forms/VersionSheet.tsx', 'version'], ['src/forms/AbschliessenSheet.tsx', 'abschliessen'], ['src/forms/ProjektDetail.tsx', 'projektDetail'], ['src/forms/BerichtSheet.tsx', 'bericht']];
  ok('the host asks before it draws a sheet', /const fort = useStore\(\(s\) => bogenFort\(sheet, s\)\);\s*if \(fort\) return <BogenFort art=\{fort\} \/>;\s*switch \(sheet\.kind\)/.test(host), 'src/ui/SheetHost.tsx');
  ok('its sheet closes like any other: a Sheet with „Schließen“, no component made inside a component', /^function BogenFort\(/m.test(host) && /<Sheet title=\{wort\.titel\} onClose=\{closeSheet\}/.test(host) && />Schließen<\/button>/.test(host));
  const wissend = new Set(BOEGEN.map(([b]) => b.kind)); const fremd = nichts.filter(([, kind]) => !wissend.has(kind) || !new RegExp(`case '${kind}':`).test(lies('src/lib/bogenfort.ts')));
  ok('the seven sheets that return nothing without their entry are all covered', fremd.length === 0 && nichts.every(([f]) => /return null|: null;/.test(lies(f))), J(fremd));
}

// ---- the real store: "Rückgängig" under an open sheet, and another device that removes the entry ----
const vite = await createServer({ configFile: false, server: { middlewareMode: true, hmr: false, watch: null }, optimizeDeps: { noDiscovery: true }, logLevel: 'silent' });
try {
  globalThis.window = Object.assign(new EventTarget(), { matchMedia: () => ({ matches: false }) });
  const memory = new Map();
  Object.defineProperty(globalThis, 'localStorage', { value: { getItem: (k) => memory.get(k) ?? null, setItem: (k, v) => memory.set(k, v), removeItem: (k) => memory.delete(k) } });
  globalThis.fetch = () => { throw new Error('no network in this test'); };
  const { useStore } = await vite.ssrLoadModule('/src/store.ts');
  const st = () => useStore.getState();
  useStore.setState({ projects: [], spools: [{ id: 'pla', label: 'pla', material: 'PLA', brand: '', colorName: '', colorHex: '#888888', initialGrams: 1000, remainingGrams: 500, reservedGrams: 0, location: '' }],
    devices: [{ id: 'a1', name: 'a1', model: '', kind: 'drucker', status: 'bereit', location: '', hoursTotal: 0, maintenance: [] }], prints: [], tasks: [], reports: [] });
  const id = st().enqueuePrint({ printerId: 'a1', spoolId: 'pla', name: 'Halter', kind: 'final', estimatedMinutes: 60, gramsPlanned: 40 });
  st().openSheet({ kind: 'druck', printId: id });
  ok('the sheet of a print that was just planned is drawn', !!id && bogenFort(st().ui.sheet, st()) === undefined, J(st().ui.sheet));
  st().undo();
  ok('"Rückgängig" under the open sheet: the print is gone, the store still names the sheet', !st().prints.some((x) => x.id === id) && st().ui.sheet?.kind === 'druck', J([st().prints.length, st().ui.sheet]));
  ok('... and the host shows „Diesen Druck gibt es nicht mehr.“ instead of nothing', bogenFort(st().ui.sheet, st()) === 'druck' && FORT_WORT.druck.satz === 'Diesen Druck gibt es nicht mehr.');
  st().closeSheet();
  st().openSheet({ kind: 'geraet', deviceId: 'a1' }); useStore.setState({ devices: [] });   // (as after a pull in which another device deleted the printer)
  ok('a device deleted elsewhere under its open sheet is said as well', bogenFort(st().ui.sheet, st()) === 'geraet');
  st().closeSheet();
} finally { await vite.close(); }
console.log(bad ? `${bad} failed` : 'all passed'); process.exit(bad ? 1 : 0);
