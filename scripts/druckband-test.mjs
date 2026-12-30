// The print plan as a band (src/lib/druckband.ts), without a browser. node scripts/druckband-test.mjs
import { createServer } from 'vite';
const vite = await createServer({ configFile: false, server: { middlewareMode: true, hmr: false, watch: null }, optimizeDeps: { noDiscovery: true } });
const { druckband, druckbandSatz } = await vite.ssrLoadModule('/src/lib/druckband.ts'); const { druckplan } = await vite.ssrLoadModule('/src/lib/druckplan.ts');
let bad = 0; const ok = (n, v, x = '') => { console.log(v ? 'OK  ' : 'FAIL', n, v ? '' : x); if (!v) bad++; }; const J = JSON.stringify, H = 3600_000, nah = (a, b) => Math.abs(a - b) < 1e-6;
const T = new Date(2026, 10, 13, 12, 40).getTime(), iso = (h) => new Date(T + h * H).toISOString();
const dev = (id, name = id) => ({ id, name, kind: 'drucker', status: 'bereit', hoursTotal: 0, maintenance: [] }), spool = { id: 's', colorHex: '#123456', remainingGrams: 900, reservedGrams: 50, initialGrams: 1000 };
const pr = (id, printerId, status, more = {}) => ({ id, printerId, name: id, kind: 'final', status, estimatedMinutes: 120, gramsPlanned: 10, queueOrder: 0, spoolId: 's', ...more });
const band = (prints, devices, more = {}) => druckband({ plan: druckplan({ prints, devices, spools: [spool] }, T), devices, spools: [spool], now: T, ...more });

ok('nothing planned: no band', band([], [dev('a')]) === null);
let b = band([pr('l', 'a', 'läuft', { startedAt: iso(-1) }), pr('w', 'a', 'wartend', { queueOrder: 1 })], [dev('a'), dev('b')]);
const [l, w] = b.spuren[0].bloecke; const x = (h) => (h * H + (T - b.von)) / (b.bis - b.von);
ok('the band reaches back to the start of the running print and 24 hours ahead', b.von === T - H && b.bis === T + 24 * H, J([b.von - T, b.bis - T]));
ok('the running print: from its start over now to its end, in the colour of its spool', l.art === 'laeuft' && nah(l.von, 0) && nah(l.bis, x(1)) && l.farbe === '#123456' && nah(b.jetzt, x(0)), J(l));
ok('the waiting one follows as the plan says', w.art === 'geplant' && w.von >= l.bis - 1e-9 && nah(w.bis - w.von, 2 / 25), J(w));
ok('up to three printers: an empty one keeps its line', b.spuren.length === 2 && b.spuren[1].bloecke.length === 0);
ok('the sentence', druckbandSatz(b) === 'a: 2 Drucke, b: nichts geplant', druckbandSatz(b));
b = band([pr('l', 'a', 'läuft', { startedAt: iso(-9), estimatedMinutes: 1800 })], [dev('a')]);
ok('a long print: three hours of the past at most, and it goes on beyond the right end when it does', b.von === T - 3 * H && b.spuren[0].bloecke[0].von === 0 && !b.spuren[0].bloecke[0].weiter && band([pr('l', 'a', 'läuft', { startedAt: iso(-1), estimatedMinutes: 1800 })], [dev('a')]).spuren[0].bloecke[0].weiter === true);
b = band([pr('l', 'a', 'läuft', { startedAt: iso(-3), resultDue: true })], [dev('a')]);
ok('time is up: the block waits at now', b.spuren[0].bloecke[0].art === 'faellig' && nah(b.spuren[0].bloecke[0].bis, b.jetzt) && druckbandSatz(b) === 'a: Ergebnis offen', J(b.spuren));
b = band([pr('w', 'a', 'wartend', { spoolId: 'weg' })], [dev('a')]);
ok('blocked (its spool is gone): hatched from now on, as long as it takes', b.spuren[0].bloecke[0]?.art === 'offen' && nah(b.spuren[0].bloecke[0].von, 0) && nah(b.spuren[0].bloecke[0].bis, 2 / 24), J(b.spuren));
b = band([pr('w', 'c', 'wartend')], ['a', 'b', 'c', 'd'].map((i) => dev(i)));
ok('more than three printers: only those with work', b.spuren.map((s) => s.id).join() === 'c');
ok('filtered to one printer', band([pr('w', 'c', 'wartend'), pr('v', 'a', 'wartend')], [dev('a'), dev('c')], { nur: 'c' }).spuren.length === 1 && band([pr('w', 'c', 'wartend')], [dev('a'), dev('c')], { nur: 'a' }) === null);
b = band([], [dev('a')], { laeufe: [{ printerId: 'a', name: 'Teil', ende: T + 2 * H }] });
ok('only the printer knows the job: a plain block without a print', b.spuren[0].bloecke[0].art === 'geraet' && b.spuren[0].bloecke[0].id === 'a' && !b.spuren[0].bloecke[0].farbe);
b = band([pr('l', 'a', 'läuft', { startedAt: iso(-1) })], [dev('a')], { laeufe: [{ printerId: 'a', name: 'l', ende: T + 3 * H }] });
ok('the end the printer reports counts before the estimate', nah(b.spuren[0].bloecke[0].bis, 4 / 25), J(b.spuren));

// the printer needs longer than planned: the next block begins where the running one ends (plan and band read the same report)
const lauf = [{ printerId: 'a', printId: 'l', name: 'l', ende: T + 200 / 60 * H, zustand: 'druckt' }], pl = [pr('l', 'a', 'läuft', { startedAt: iso(-1) }), pr('w', 'a', 'wartend', { queueOrder: 1 })];
b = druckband({ plan: druckplan({ prints: pl, devices: [dev('a')], spools: [spool], laeufe: lauf }, T), devices: [dev('a')], spools: [spool], now: T, laeufe: lauf });
ok('nothing is drawn over the running print when it takes longer', b.spuren[0].bloecke.length === 2 && nah(b.spuren[0].bloecke[0].bis, (H + 200 / 60 * H) / (25 * H)) && b.spuren[0].bloecke[1].von >= b.spuren[0].bloecke[0].bis - 1e-9, J(b.spuren));
b = band([pr('l', 'a', 'läuft', { startedAt: iso(-3), resultDue: true }), pr('w', 'a', 'wartend', { queueOrder: 1 })], [dev('a')], { laeufe: [{ printerId: 'a', printId: 'l', name: 'l', ende: T + 45 / 60 * H, zustand: 'druckt' }] });
ok('estimate over, printer still at work: its block goes on to the reported end, the next one waits behind it', b.spuren[0].bloecke[0].art === 'laeuft' && nah(b.spuren[0].bloecke[0].bis, 3.75 / 27) && nah(b.spuren[0].bloecke[1].von, 3.75 / 27) && b.spuren[0].bloecke[1].art === 'offen', J(b.spuren));

const tag = (d) => ({ sunrise: new Date(2026, 10, d, 7, 0).toISOString(), sunset: new Date(2026, 10, d, 16, 20).toISOString() });
b = band([pr('w', 'a', 'wartend')], [dev('a')], { sonne: [tag(13), tag(14)] });
ok('the night: from sunset to the next sunrise', b.nacht.length === 1 && nah(b.nacht[0].von, (3 + 40 / 60) / 24) && nah(b.nacht[0].bis, (18 + 20 / 60) / 24), J(b.nacht));
ok('no forecast: no night, and nothing breaks', band([pr('w', 'a', 'wartend')], [dev('a')]).nacht.length === 0 && band([pr('w', 'a', 'wartend')], [dev('a')], { sonne: [{ sunrise: 'x', sunset: '' }] }).nacht.length === 0);
const N = new Date(2026, 10, 13, 23, 30).getTime(), pn = [pr('w', 'a', 'wartend')];
const n = druckband({ plan: druckplan({ prints: pn, devices: [dev('a')], spools: [spool] }, N), devices: [dev('a')], spools: [spool], now: N, sonne: [tag(13), tag(14), tag(15)] });
ok('at night it begins in the dark and gets dark again', n.nacht.length === 2 && n.nacht[0].von === 0 && nah(n.nacht[0].bis, 7.5 / 24) && n.nacht[1].bis === 1, J(n.nacht));
ok('every third hour, midnight with the day', b.stunden.map((s) => s.text).join() === '15,18,21,Sa,3,6,9,12' && b.stunden[3].tag === true, J(b.stunden));
console.log(bad ? `\n${bad} FAIL` : '\nall cases OK'); await vite.close(); process.exit(bad ? 1 : 0);
