// The bench of printers in the 3D-Druck world (src/lib/werkbank.ts), without a browser. node scripts/werkbank-test.mjs
import { createServer } from 'vite';
const vite = await createServer({ configFile: false, server: { middlewareMode: true, hmr: false, watch: null }, optimizeDeps: { noDiscovery: true } });
const { werkbank, aufDerBank, gewaehlterPlatz, mitFrage, PLAETZE } = await vite.ssrLoadModule('/src/lib/werkbank.ts'); const { fragen } = await vite.ssrLoadModule('/src/lib/unbekannterDruck.ts'); const { druckplan } = await vite.ssrLoadModule('/src/lib/druckplan.ts');
let bad = 0; const ok = (n, v, x = '') => { console.log(v ? 'OK  ' : 'FAIL', n, v ? '' : x); if (!v) bad++; }; const J = JSON.stringify, H = 3600_000;
const T = new Date(2026, 10, 13, 12, 40).getTime(), iso = (h) => new Date(T + h * H).toISOString();
const dev = (id, more = {}) => ({ id, name: id, model: 'Modell', nozzle: '0,4 mm', kind: 'drucker', status: 'bereit', hoursTotal: 0, maintenance: [], ...more });
const spool = { id: 's', name: 's', material: 'PLA', colorHex: '#123456', remainingGrams: 900, reservedGrams: 50, initialGrams: 1000 };
const pr = (id, printerId, status, more = {}) => ({ id, printerId, name: id, kind: 'final', status, estimatedMinutes: 120, gramsPlanned: 10, queueOrder: 0, spoolId: 's', ...more });
const bank = (prints, devices, melden = []) => werkbank({ devices, prints }, druckplan({ prints, devices, spools: [spool, { ...spool, id: 's2' }] }, T).queue, T, melden);
const spaet = { maintenance: [{ id: 'm', title: 'x', due: iso(-48), done: false }] };

let [p] = bank([], [dev('a')]);
ok('nothing planned: „Druck planen“, never heavy', p.tat === 'planen' && !p.primary && p.was === 'Nichts geplant' && p.wort === 'bereit' && p.stand === 'Modell · 0,4 mm', J(p));
[p] = bank([pr('l', 'a', 'läuft', { startedAt: iso(-1) })], [dev('a')]);
ok('it runs: percent, rest and end, and the way to the print', p.tat === 'druck' && !p.primary && p.pct === 50 && p.stand === 'noch 1 h · bis 13:40' && !p.live, J(p));
[p] = bank([pr('l', 'a', 'läuft', { startedAt: iso(-3), resultDue: true }), pr('w', 'a', 'wartend')], [dev('a')]);
ok('time is up: „Ergebnis buchen“ is heavy and comes before the next start', p.tat === 'buchen' && p.primary && p.printId === 'l' && p.rang === 0 && p.warn, J(p));
[p] = bank([pr('w', 'a', 'wartend')], [dev('a')]);
ok('ready without any objection: a heavy start', p.tat === 'start' && p.primary && p.knopf === 'Start eintragen' && p.stand === 'dauert 2 h', J(p));
[p] = bank([pr('w', 'a', 'wartend')], [dev('a', spaet)]);
ok('maintenance overdue: the start stays on offer, plain, with its reason', p.tat === 'start' && !p.primary && p.warn && p.stand === 'Wartung überfällig' && p.knopf === 'Start trotzdem eintragen', J(p));
[p] = bank([pr('w', 'a', 'wartend', { spoolId: 'weg' })], [dev('a')]);
ok('blocked: the reason, and the button leads to the print', p.tat === 'druck' && !p.primary && p.warn && /Rolle/.test(p.stand) && p.printId === 'w', J(p));
const zwei = bank([pr('l', 'a', 'läuft', { startedAt: iso(-3), resultDue: true }), pr('w', 'b', 'wartend', { spoolId: 's2' })], [dev('a'), dev('b')]);
ok('a result waits elsewhere: only that one is heavy', zwei[0].primary && !zwei[1].primary && zwei[1].tat === 'start', J(zwei));
ok('the detail follows the print that needs the person', gewaehlterPlatz(zwei, 'b').id === 'a' && gewaehlterPlatz(zwei, 'b', 'b').id === 'b' && gewaehlterPlatz([]) === undefined);
ok('a printer with an open question comes before one that only runs, after one whose result waits', (() => { const l = [{ id: 'a', tat: 'druck', ton: 'lauf' }, { id: 'b', tat: 'geraet', ton: 'lauf' }]; return gewaehlterPlatz(l, 'a', undefined, ['b']).id === 'b' && gewaehlterPlatz(l, 'a').id === 'a' && gewaehlterPlatz(l, 'a', 'a', ['b']).id === 'a' && gewaehlterPlatz([{ ...l[0], tat: 'buchen' }, l[1]], 'a', undefined, ['b']).id === 'a'; })());
[p] = bank([], [dev('a', { bambuId: 'x' })], [{ id: 'x', name: 'a', online: true, live: { at: T, state: 'RUNNING', percent: 30, remainingMin: 60, file: 'teil.3mf' } }]);
ok('only the printer knows its job: its numbers, no print to open', p.live && p.pct === 30 && p.was === 'teil' && p.tat === 'geraet' && !p.primary, J(p));
// the printer works on a print nobody entered while prints wait for it: the question names the print, never the tile
{ const devices = [dev('a', { bambuId: 'x' })], melden = [{ id: 'x', name: 'a', online: true, live: { at: T, state: 'RUNNING', percent: 30, remainingMin: 60, file: 'Deckel.gcode.3mf' } }], fragt = (prints) => fragen({ prints, devices, spools: [spool] }, melden, T);
  let prints = [pr('Halter', 'a', 'wartend', { queueOrder: 0 }), pr('Deckel', 'a', 'wartend', { queueOrder: 1, spoolId: 's2' })], [k] = bank(prints, devices, melden), f = fragt(prints), m = mitFrage(k, f.some((x) => x.g.printerId === k.id));
  ok('"Halter" waits in front, the printer works on "Deckel": the bare tile is about the head of the queue, the question about "Deckel"', k.tat === 'start' && k.printId === 'Halter' && k.was === 'Deckel' && f.length === 1 && f[0].plaene.map((x) => x.id).join() === 'Deckel', J([k, f]));
  ok('… so with the question standing the tile enters no start and names no print: it leads to the printer', m.tat === 'geraet' && m.printId === undefined && m.knopf === 'Drucker ansehen' && !m.primary && m.was === 'Deckel' && m.pct === 30 && m.stand === k.stand, J(m));
  prints = [pr('Halter', 'a', 'wartend', { queueOrder: 0 }), pr('Sockel', 'a', 'wartend', { queueOrder: 1, spoolId: 's2' })]; [k] = bank(prints, devices, melden); f = fragt(prints);
  ok('two wait and none has that name: the question proposes none, and the tile starts none either', k.tat === 'start' && k.printId === 'Halter' && f.length === 1 && f[0].plaene.length === 0 && mitFrage(k, true).tat === 'geraet' && mitFrage(k, true).printId === undefined, J([k, f]));
  const [ruhig] = bank([pr('w', 'a', 'wartend')], [dev('a')]);
  ok('without a question a tile stays what it is, and so does one that is no start', mitFrage(k, false) === k && mitFrage(ruhig, false) === ruhig && mitFrage(zwei[0], true) === zwei[0]);
  // the wiring in the view (no browser here): every tile of the bench goes through `mitFrage`, and the bench itself never enters the start of a reported print
  const quelle = (await import('node:fs')).readFileSync(new URL('../src/worlds/Druck.tsx', import.meta.url), 'utf8');
  ok('the 3D-Druck world passes its tiles through mitFrage and leaves startReported to the question', /zeigen\.map\(\(p\) => [^\n]*mitFrage\(p, druckfragen\.some\(/.test(quelle) && !quelle.includes('startReported')); }
const viele = bank([pr('l', 'g', 'läuft', { startedAt: iso(-3), resultDue: true })], [...'abcdefg'].map((i) => dev(i))), b = aufDerBank(viele, 'f');
ok('more printers than places: the chosen and the urgent one stay, everybody in the usual order', b.zeigen.length === PLAETZE && b.rest === 7 - PLAETZE && b.zeigen.map((x) => x.id).join('') === 'abcfg', J(b.zeigen.map((x) => x.id)));
ok('up to five: all of them', aufDerBank(viele.slice(0, 5)).zeigen.length === 5 && aufDerBank(viele.slice(0, 5)).rest === 0);
ok('an AMS or a dryer has no place on the bench', bank([], [dev('a'), dev('t', { kind: 'trockner' })]).length === 1);
console.log(bad ? `\n${bad} FAIL` : '\nall cases OK'); await vite.close(); process.exit(bad ? 1 : 0);
