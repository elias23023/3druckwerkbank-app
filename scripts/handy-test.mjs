// node scripts/handy-test.mjs   what only the phone reckons: the rows of a day, a swipe, the order of the projects, the tile „3D-Druck“,
// and the address of the page „Mehr“ (src/lib/handy.ts, src/router.ts). Without a browser.
import fs from 'node:fs';
import { aufgabenSicht, dringendZuerst, druckKurz, wischt, wischZiel } from '../src/lib/handy.ts';
let bad = 0; const ok = (name, good, info = '') => { if (!good) bad += 1; console.log(`${good ? 'OK  ' : 'FAIL'} ${name} ${good ? '' : JSON.stringify(info)}`); };
const J = JSON.stringify;

// The page asks for the phone shell together with the main script (vite.config.ts), under the very condition the app chooses the shell by
{ const q = (f, n) => fs.readFileSync(f, 'utf8').match(new RegExp(`${n} = '([^']+)'`))?.[1]; ok('the phone shell is fetched ahead where the app shows it', q('vite.config.ts', 'HANDY') && q('vite.config.ts', 'HANDY') === q('src/ui/Lazy.tsx', 'MOBILE_QUERY'), q('vite.config.ts', 'HANDY')); }

const Z = (lagen) => lagen.map((lage, i) => ({ t: { id: `${i}` }, lage, wann: '' })), sicht = (l, alle) => { const s = aufgabenSicht(Z(l), alle); return [s.zeigen.length, s.rest, s.spaeter]; };
ok('later days wait behind the tap, a task without a date does not', J(sicht(['ueber', 'heute', 'ohne', 'spaeter', 'spaeter'])) === J([3, 2, true]), sicht(['ueber', 'heute', 'ohne', 'spaeter', 'spaeter']));
ok('nine tasks of today: six and the rest', J(sicht(Array(9).fill('heute'))) === J([6, 3, false]));
ok('a single hidden row is shown instead of a button', J(sicht(['heute', 'spaeter'])) === J([2, 0, false]) && J(sicht(Array(7).fill('ohne'))) === J([7, 0, false]));
ok('asked for: all of them', J(sicht([...Array(9).fill('heute'), 'spaeter'], true)) === J([10, 0, false]) && J(sicht([])) === J([0, 0, false]));

ok('rolling the page is no swipe', !wischt(20, 40) && !wischt(14, 10) && !wischt(8, 0) && wischt(20, 5) && wischt(-30, 12));
ok('far enough: right is done, left is tomorrow', wischZiel(120, 330, 0, true) === 'erledigt' && wischZiel(-120, 330, 0, true) === 'morgen');
ok('a short pull springs back, a quick flick counts, a flick back does not', wischZiel(60, 330, .1, true) === null && wischZiel(60, 330, .8, true) === 'erledigt' && wischZiel(60, 330, -.8, true) === null);
ok('what cannot go to tomorrow (a drying) does not', wischZiel(-200, 330, -1, false) === null);

const P = [['a'], ['b', true], ['c'], ['d'], ['e', true], ['f']].map(([id, favorite]) => ({ id, favorite: !!favorite })), art = { c: 'druckt', d: 'ergebnis', f: 'blockiert', e: 'druckt' };
ok('projects: result, running, stopped, favourites, then as they stand', dringendZuerst(P, (p) => art[p.id] ?? 'station').map((p) => p.id).join('') === 'dcefba', dringendZuerst(P, (p) => art[p.id] ?? 'station').map((p) => p.id).join(''));

const D = (x) => ({ tat: 'planen', ton: 'ruhe', stand: '', primary: false, ...x });
ok('tile: no printer, free, ready', druckKurz([]).text === 'Noch kein Drucker' && druckKurz([D()]).text === 'Ein Drucker, frei' && druckKurz([D(), D({ tat: 'start', primary: true })]).text === 'Bereit zum Start');
ok('tile: running', druckKurz([D({ ton: 'lauf', tat: 'druck', pct: 46, stand: 'noch 1 h 40 · bis 12:00' }), D()]).text === '46 %, noch 1 h 40', druckKurz([D({ ton: 'lauf', tat: 'druck', pct: 46, stand: 'noch 1 h 40 · bis 12:00' })]));
ok('tile: a result to book comes before everything', druckKurz([D({ ton: 'lauf', tat: 'druck', pct: 46, stand: '' }), D({ tat: 'buchen', ton: 'faellig' })]).warn === true);

const { parseHash, routeHash, amSchreibtisch } = await import('../src/router.ts');
ok('#/mehr is an address of its own, both ways', parseHash('#/mehr').world === 'mehr' && routeHash({ world: 'mehr' }) === '#/mehr' && parseHash('#/druck').world === 'druck');
ok('on the desktop it is the start, everything else stays', amSchreibtisch({ world: 'mehr' }).world === 'start' && amSchreibtisch({ world: 'projekte', projectId: 'p' }).projectId === 'p');

// the pages, read as text
const lies = (f) => fs.readFileSync(new URL(`../src/${f}`, import.meta.url), 'utf8'), heute = lies('mobile/MHeute.tsx'), druck = lies('mobile/MDruck.tsx'), mehr = lies('mobile/MMehr.tsx');
ok('Heute takes a new task and moves one to tomorrow; it does not skip', heute.includes('<AufgabeNeu') && heute.includes('postponeTask') && !heute.includes('skipTask') && !heute.includes('legst du im Projekt an'));
ok('a start names its print and its warning', heute.includes('Nächster: '));
ok('3D-Druck has the inbox and the plan, Mehr has neither', druck.includes('title="Eingang"') && druck.includes('<Druckplan') && !mehr.includes('Druckplan') && !mehr.includes('Mobiler Begleiter'));
// (the second reading of round 5; the same things with a finger: scripts/wasser/handy.mjs)
ok('for a reader every tick on Heute is locked beforehand, as in the project', (heute.match(/<Check\b[^>]*/g) ?? []).length >= 3 && (heute.match(/<Check\b[^>]*/g) ?? []).every((x) => x.includes('zu={nurLesen}')), heute.match(/<Check\b[^>]*/g));
ok('words typed into „Neu“ go with the tile', ['projektForm', 'neuerDruck', 'termin'].every((k) => lies('mobile/NeuBogen.tsx').includes(`kind: '${k}', titel`)));
ok('a pull lets go of the click it holds back', /setTimeout\(\(\) => \{ eben\.current = false; \}/.test(lies('mobile/wischen.ts')));
ok('a reader is not offered „Idee festhalten“', /function Ideenknopf[\s\S]{0,400}useNurLesen\(\)[\s\S]{0,200}return null/.test(lies('ui/Tagwerk.tsx')));
console.log(bad ? `\n${bad} FAIL` : '\nall cases OK'); process.exit(bad ? 1 : 0);
