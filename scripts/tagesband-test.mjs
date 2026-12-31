// node scripts/tagesband-test.mjs   the band of the day on Heute (src/lib/tagesband.ts) without a browser: what stands on it and
// what beside it, midnight and the change of summer time, day and night, rain and the solar window, and the words on their lanes.
process.env.TZ = 'Europe/Vienna';
const { tagesband: band, legeAus, bandEnde } = await import('../src/lib/tagesband.ts');
const tagesband = (q, now) => band(q, now, now.getTime() + 16 * 3600_000);   // (sixteen hours in every case below, so the shares are easy to read)
const { ansteht } = await import('../src/lib/heuteplan.ts');
const { laeufe, wartungsTermine } = await import('../src/lib/tagwerk.ts');
let bad = 0; const ok = (name, good, info = '') => { if (!good) bad += 1; console.log(`${good ? 'OK  ' : 'FAIL'} ${name} ${good ? '' : typeof info === 'string' ? info : JSON.stringify(info)}`); };
const J = JSON.stringify, H = 3600_000;
const at = (h, m = 0, tag = 20, mon = 10) => new Date(2026, mon, tag, h, m); const iso = (d) => new Date(d).toISOString();
const NOW = at(12, 40);
const leer = { laeufe: [], faellig: [], tasks: [], appointments: [], kommt: [] };
const task = (id, due, more = {}) => ({ id, title: id, done: false, kind: 'allgemein', order: 0, createdAt: iso(at(8)), due: due && iso(due), ...more });
const termin = (id, t) => ({ id, title: id, at: iso(t), kind: 'termin' });
const druck = (id, start, min, more = {}) => ({ id, printerId: 'x', name: id, kind: 'final', status: 'läuft', estimatedMinutes: min, startedAt: iso(start), gramsPlanned: 1, queueOrder: 0, ...more });
const nah = (a, b) => Math.abs(a - b) < 1e-6;

// ---- nothing, and what counts ----
let b = tagesband(leer, NOW);
ok('nothing at all: the band says so (no place, no event)', b.leer && !b.punkte.length && !b.nacht && !b.spaeter);
const ende = (d) => (bandEnde(d.getTime()) - d.getTime()) / H;
ok('it reaches one hour past midnight, and never less than twelve hours', ende(at(7)) === 18 && ende(at(12)) === 13 && ende(at(13)) === 12 && ende(at(22)) === 12 && band(leer, at(7)).bis === at(1, 0, 21).getTime());
ok('one hour past midnight also where the clock is changed', bandEnde(at(7, 0, 24, 9).getTime()) === at(1, 0, 25, 9).getTime());
b = tagesband({ ...leer, laeufe: laeufe({ devices: [], prints: [druck('clip', at(11), 200)] }, NOW.getTime()), tasks: [task('grat', at(16, 10), { projectId: 'p' }), task('alt', at(10)), task('uebermorgen', at(9, 0, 22)), task('ohne'), task('fertig', at(15), { done: true }), task('weg', at(15), { skipped: true })], appointments: [termin('call', at(15, 10)), termin('vorbei', at(12, 10))] }, NOW);
ok('in the order of time: the end of the print, the appointment, the task; overdue, past, done, skipped and far things are not on it', J(b.punkte.map((p) => [p.key, p.zeit])) === J([['d:clip', '14:20'], ['a:call', '15:10'], ['t:grat', '16:10']]), b.punkte);
ok('the place is the share of the sixteen hours', nah(b.punkte[1].x, 2.5 / 16) && nah(b.laeufe[0].bis, (100 / 60) / 16), b.punkte);
ok('a print knows its sheet, a task its project', b.punkte[0].printId === 'clip' && b.punkte[2].projectId === 'p' && !b.leer);
b = tagesband({ ...leer, faellig: [{ id: 'f', name: 'Halter' }] }, NOW);
ok('a result that waits stands at the very beginning', b.punkte[0].x === 0 && b.punkte[0].zeit === 'jetzt' && b.punkte[0].text === 'Halter: Ergebnis buchen');
b = tagesband({ ...leer, laeufe: laeufe({ devices: [], prints: [druck('gross', at(12), 30 * 60)] }, NOW.getTime()) }, NOW);
ok('a print longer than the band: its line runs to the end and its words name the day', b.punkte[0].x === 1 && b.punkte[0].danach && b.punkte[0].zeit === 'morgen 18:00' && b.laeufe[0].offen, b);
b = tagesband({ ...leer, laeufe: [{ name: 'P1S', anteil: 0.3, zustand: 'pause' }] }, NOW);
ok('a print that pauses has a line but no hour', b.laeufe.length === 1 && b.laeufe[0].offen && !b.punkte.length && !b.leer);
b = tagesband({ ...leer, tasks: [task('a', at(15)), task('b', at(15))], appointments: [termin('c', at(15))] }, NOW);
ok('three things at the same minute: all three', b.punkte.length === 3 && b.punkte.every((p) => p.x === b.punkte[0].x));
ok('a date that cannot be read is left out', tagesband({ ...leer, tasks: [{ ...task('x'), due: 'morgen' }], appointments: [{ id: 'y', title: 'y', at: '', kind: 'termin' }] }, NOW).leer);

// ---- what has no hour stands beside it ----
const geraet = { id: 'p1s', name: 'P1S', model: '', kind: 'drucker', status: 'bereit', location: '', hoursTotal: 0, maintenance: [{ id: 'm1', title: 'Bett', due: iso(at(9, 0, 19)), done: false }, { id: 'm2', title: 'Düse', due: iso(at(18)), done: false }, { id: 'm3', title: 'Riemen', due: iso(at(9, 0, 23)), done: false }] };
const ap = [termin('call', at(15, 10)), termin('garten', at(12, 40, 21))];
b = tagesband({ ...leer, appointments: ap, kommt: ansteht({ appointments: ap, projects: [{ id: 'r', name: 'Regal', stage: 'Druck', plannedEnd: '2026-11-20T00:00:00.000Z' }], wartung: wartungsTermine([geraet], NOW, 168) }, NOW) }, NOW);
ok('maintenance with an hour today stands on the band', b.punkte.some((p) => p.key === 'w:m2' && p.zeit === '18:00' && p.deviceId === 'p1s'), b.punkte);
ok('beside it: overdue maintenance, the project date (a whole day has no hour), what comes after the band; nothing twice', J(b.ausserdem.map((k) => k.key)) === J(['w:m1', 'p:r:ende', 'a:garten', 'w:m3']), b.ausserdem.map((k) => k.key));

// ---- the hours: midnight, summer time ----
b = tagesband(leer, NOW);
ok('every second hour, midnight carries the name of the new day', J(b.stunden.map((s) => s.text)) === J(['14:00', '16:00', '18:00', '20:00', '22:00', 'Samstag', '02:00', '04:00']) && b.stunden[5].tag, b.stunden.map((s) => s.text));
b = tagesband({ ...leer, tasks: [task('n', at(0, 20, 21))] }, NOW);
ok('twenty past midnight is on the band, at its real distance', b.punkte[0].zeit === '00:20' && nah(b.punkte[0].x, (11 + 40 / 60) / 16));
const herbst = at(20, 0, 24, 9); b = tagesband({ ...leer, tasks: [task('n', at(8, 0, 25, 9))] }, herbst);   // 25 Oct 2026: the clock goes back, the night has 13 hours from 20:00 to 8:00
ok('the clock goes back: eight in the morning is thirteen hours away, no hour is named twice', nah(b.punkte[0].x, 13 / 16) && new Set(b.stunden.map((s) => s.text)).size === b.stunden.length, b.stunden);
const fruehling = at(20, 0, 28, 2); b = tagesband({ ...leer, tasks: [task('n', at(8, 0, 29, 2))] }, fruehling);   // 29 Mar 2026
ok('the clock goes forward: only eleven hours, and the hour that does not exist is not named', nah(b.punkte[0].x, 11 / 16) && !b.stunden.some((s) => s.text === '02:00'), b.stunden);

// ---- the weather, only where it is known ----
const sonne = [{ sunrise: '2026-11-20T07:05', sunset: '2026-11-20T16:10' }, { sunrise: '2026-11-21T07:06', sunset: '2026-11-21T16:09' }];
const std = (nass = [], schnee = []) => Array.from({ length: 40 }, (_, i) => ({ at: at(12 + i).getTime(), temp: 10 - i / 4, nass: nass.includes(i), schnee: schnee.includes(i) }));
b = tagesband({ ...leer, wetter: { stunden: std(), sonne } }, NOW);
ok('by day the night begins at sunset and runs to the end of the band', b.nacht.length === 1 && nah(b.nacht[0].von, 3.5 / 16) && b.nacht[0].bis === 1 && b.sonne[0].art === 'unter' && b.sonne[0].zeit === '16:10' && !b.leer, b);
ok('every named hour has the temperature of the forecast', b.stunden[0].temp === 9.5 && b.stunden.every((s) => s.temp !== undefined));
b = tagesband({ ...leer, wetter: { stunden: std(), sonne } }, at(22));
ok('at night it begins dark and turns light at sunrise', b.nacht.length === 1 && b.nacht[0].von === 0 && nah(b.nacht[0].bis, (9 + 6 / 60) / 16) && b.sonne[0].art === 'auf', b.nacht);
b = tagesband({ ...leer, wetter: { stunden: std(), sonne } }, at(5));
ok('before sunrise: dark, light, dark again', b.nacht.length === 2 && b.nacht[0].von === 0 && b.nacht[1].bis === 1, b.nacht);
ok('without a place nobody claims day or night', tagesband({ ...leer, tasks: [task('a', at(15))] }, NOW).nacht === undefined);
b = tagesband({ ...leer, wetter: { stunden: std([0, 1, 5, 6, 7], [6]), sonne } }, NOW);
ok('wet hours that follow each other are one piece; it begins now or at its hour; snow says snow', b.regen.length === 2 && b.regen[0].von === 0 && b.regen[0].ab === 'jetzt' && b.regen[1].ab === 'ab 17:00' && b.regen[1].wort === 'Schnee' && nah(b.regen[1].bis - b.regen[1].von, 3 / 16), b.regen);
const f = (s, e, more = {}) => tagesband({ ...leer, wetter: { stunden: std(), sonne, fenster: { art: 'solar', start: s.getTime(), ende: e.getTime(), prozent: 100, ...more } } }, NOW);
b = f(at(13), at(16)); ok('a solar window on the band', b.fenster?.text === '100 % Solar' && b.fenster.titel.includes('13:00 bis 16:00') && !b.spaeter, b);
b = f(at(12), at(15)); ok('one that runs already: from now', b.fenster?.von === 0 && b.fenster.titel.includes('jetzt bis 15:00'), b.fenster);
b = f(at(10, 0, 21), at(13, 0, 21)); ok('one of tomorrow morning is a sentence', !b.fenster && b.spaeter === 'Gutes Druckfenster morgen ab 10:00, 100 % Solarstrom', b.spaeter);
b = f(at(10, 0, 21), at(13, 0, 21), { art: 'trocken', prozent: undefined }); ok('without solar: dry and mild', b.spaeter === 'Morgen ab 10:00 trocken und mild', b.spaeter);
b = f(at(10, 0, 21), at(13, 0, 21), { prozent: 30 }); ok('a window that carries less than half is not called good', b.spaeter === 'Druckfenster morgen ab 10:00, 30 % Solarstrom', b.spaeter);
ok('a window that is over is nothing', !f(at(9), at(12)).fenster && !f(at(9), at(12)).spaeter);

// ---- the words on their lanes: nothing covers anything, whatever the times are ----
const pruefe = (pts, a, w) => {
  const x = new Map(pts.map((p) => [p.key, Math.round(p.x * w)]));
  for (const p of a.plaetze) { if (p.links < 0 || p.links + p.breite > w + 0.5) return `outside: ${p.key}`; if (x.get(p.key) !== (p.rechts ? p.links + p.breite : p.links)) return `pole beside its words: ${p.key}`; }
  for (const p of a.plaetze) for (const q of a.plaetze) { if (p === q) continue;
    if (p.spur === q.spur && p.links < q.links + q.breite && q.links < p.links + p.breite) return `two words on one place: ${p.key} ${q.key}`;
    if (p.spur < q.spur && x.get(p.key) > q.links && x.get(p.key) < q.links + q.breite) return `the pole of ${p.key} runs through ${q.key}`; }
  if (a.plaetze.length + a.ohne.length !== pts.length) return 'one is missing';
  return '';
};
const demo = [1, 1.67, 2.5, 3.5, 5].map((h, i) => ({ key: `k${i}`, x: h / 16 })), breit = [240, 200, 210, 220, 215];
let a = legeAus(demo, 1300, (i) => breit[i]);
ok('the example day at 1300 px: five things, all with words, none on another', !pruefe(demo, a, 1300) && !a.ohne.length && a.spuren <= 4, a);
a = legeAus([{ key: 'a', x: 0.5 }, { key: 'b', x: 0.5 }, { key: 'c', x: 0.5 }], 1300, () => 180);
ok('three at the same minute hang on one pole', a.spuren === 3 && !a.ohne.length && a.plaetze.every((p) => p.links === 650), a);
a = legeAus([{ key: 'a', x: 0.3 }], 1300, () => 180); ok('one thing alone needs one lane', a.spuren === 1);
a = legeAus([{ key: 'a', x: 1 }], 1300, () => 180); ok('at the end of the band the words stand to the left of the pole', a.plaetze[0].rechts && a.plaetze[0].links === 1120, a);
ok('nothing: no lane', legeAus([], 1300, () => 1).spuren === 0);
let schlecht = '', ohneNot = 0, r = 7; const zufall = () => { r = (r * 1103515245 + 12345) % 2147483648; return r / 2147483648; };
for (let n = 0; n < 6000 && !schlecht; n++) {
  const pts = Array.from({ length: 1 + Math.floor(zufall() * 9) }, (_, i) => ({ key: `z${i}`, x: Math.min(1, zufall() * 1.1) })).sort((p, q) => p.x - q.x); const br = pts.map(() => 60 + zufall() * 260), w = 500 + Math.floor(zufall() * 1200);
  const l = legeAus(pts, w, (i) => br[i]); const s = pruefe(pts, l, w); if (s) schlecht = `${s} ${J(pts)} w=${w} ${J(l)}`; if (pts.length <= 4 && l.ohne.length && pts.at(-1).x * w < w - 330) ohneNot++;
}
ok('6000 days thrown together: no word covers another, no pole runs through words, none is lost', !schlecht, schlecht);
ok('up to four things always keep their words', ohneNot === 0, String(ohneNot));
// ---- the printer still works on a print whose estimate is over: one event, not two ----
{ const geraete = [{ id: 'x', name: 'A1', kind: 'drucker', bambuId: 'SN' }], due = [druck('Halter', at(9, 40), 120, { resultDue: true })], melde = (state) => [{ id: 'SN', live: { state, percent: 80, remainingMin: 45 } }];
  const mit = (state) => tagesband({ ...leer, laeufe: laeufe({ devices: geraete, prints: due }, NOW.getTime(), melde(state)), faellig: due }, NOW).punkte.map((p) => [p.zeit, p.text, p.printId]);
  ok('estimate over, printer at work: only its end, with the name of the print', J(mit('RUNNING')) === J([['13:25', 'Halter fertig', 'Halter']]), mit('RUNNING'));
  ok('it stopped, or pauses: the result waits now', J(mit('FINISH')) === J([['jetzt', 'Halter: Ergebnis buchen', 'Halter']]) && J(mit('PAUSE')) === J(mit('FINISH')), mit('PAUSE')); }
// ---- after midnight the words for a reader carry the day ----
b = band({ ...leer, laeufe: laeufe({ devices: [], prints: [druck('Halter', at(21, 30), 530)] }, at(22, 30).getTime()), tasks: [task('Paket', at(9, 0, 21)), task('heute', at(23))] }, at(22, 30));
ok('short on the drawing, with its day in full; today has none', J(b.punkte.map((p) => [p.zeit, p.voll])) === J([['23:00', '23:00'], ['06:20', 'morgen 06:20'], ['09:00', 'morgen 09:00']]), b.punkte);
console.log(bad ? `\n${bad} FAIL` : '\nall cases OK'); process.exit(bad ? 1 : 0);
