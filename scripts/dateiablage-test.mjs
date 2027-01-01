// node scripts/dateiablage-test.mjs   where a dragged file may be let go and what becomes of it (src/lib/dateiablage.ts). No browser.
import fs from 'node:fs';
import { ablageort, ablagewort, bogenNehmer, dateiart, nimmtDateien, planbar } from '../src/lib/dateiablage.ts';
let bad = 0; const J = JSON.stringify, gleich = (name, a, b) => { const good = J(a) === J(b); if (!good) bad += 1; console.log(`${good ? 'OK  ' : 'FAIL'} ${name} ${good ? '' : `${J(a)} instead of ${J(b)}`}`); };
const projects = [{ id: 'a', name: 'Haken' }, { id: 'z', name: 'Alt', archivedAt: 'x' }, { id: 'w', name: 'Weg', deletedAt: 'x' }], ort = (o) => ablageort({ world: 'start', projects, ...o });
const A = { art: 'projekt', id: 'a', name: 'Haken', archiv: false };
gleich('the page 3D-Druck takes a file', ort({ world: 'druck' }), { art: 'druck' });
gleich('an opened project takes it for itself', ort({ world: 'projekte', projectId: 'a' }), A);
gleich('… also a closed one, for its folder', ort({ world: 'projekte', projectId: 'z' }), { art: 'projekt', id: 'z', name: 'Alt', archiv: true });
gleich('its sheet counts as the project, wherever it was opened', ort({ world: 'heute', sheet: { kind: 'projektDetail', projectId: 'a' } }), A);
gleich('the other pages, a deleted project, the row of projects: nothing', [ort({}), ort({ world: 'heute' }), ort({ world: 'projekte' }), ort({ world: 'projekte', projectId: 'w' }), ort({ world: 'archiv', projectId: 'a' })].map((x) => x ?? null), [null, null, null, null, null]);
gleich('the open form takes it, on every page', ort({ world: 'heute', sheet: { kind: 'neuerDruck' }, bogenNimmt: true }), { art: 'bogen' });
gleich('… not the one that changes a waiting print, and not one without a printer', ort({ world: 'druck', sheet: { kind: 'neuerDruck', aendern: 'x' } }) ?? null, null);
gleich('under another form or the search nothing opens', [ort({ world: 'druck', sheet: { kind: 'spule' } }), ort({ world: 'druck', suche: true })].map((x) => x ?? null), [null, null]);
gleich('a reader: nowhere', [ort({ world: 'druck', nurLesen: true }), ort({ world: 'projekte', projectId: 'a', nurLesen: true })].map((x) => x ?? null), [null, null]);
gleich('what a name says', ['Haken.gcode.3mf', 'Haken.GCODE', 'x.gco', 'x.bgcode', 'x.3mf', 'x.stl', 'x.gcode.txt', 'gcode', '3mf'].map((n) => dateiart(n) ?? ''), ['druck', 'druck', 'druck', 'druck', 'offen', '', '', '', '']);
gleich('"Druck daraus planen": only what is sliced and lies on the server', [{ name: 'a.gcode.3mf', url: '/x' }, { name: 'a.gcode.3mf' }, { name: 'a.3mf', url: '/x' }, { name: 'a.3mf', url: '/x', geschnitten: true }, { name: 'a.stl', url: '/x' }].map(planbar), [true, false, false, true, false]);
gleich('the sign names the project; no dash as a parenthesis', [ablagewort(A).titel, [undefined, A, { ...A, archiv: true }, { art: 'druck' }, { art: 'bogen' }].some((o) => / [–-] /.test(ablagewort(o).satz))], ['Zu „Haken“', false]);
const f = () => 1, g = () => 2, los = nimmtDateien(f); nimmtDateien(g); los(); gleich('a form that closes only takes its own word back', bogenNehmer() === g, true);
// what reads a print file is no part of the first download: only import() may name it, besides types
{ const l = fs.readdirSync('src', { recursive: true }).filter((x) => /\.tsx?$/.test(x) && !/druckdatei(form)?\.ts$/.test(x)).filter((x) => /^import (?!type).*from '[^']*\/druckdatei(form)?(\.ts)?'/m.test(fs.readFileSync(`src/${x}`, 'utf8'))); gleich('the reader is only loaded when a file arrives', l, []); }
console.log(bad ? `\n${bad} failed` : '\nall good'); process.exit(bad ? 1 : 0);
