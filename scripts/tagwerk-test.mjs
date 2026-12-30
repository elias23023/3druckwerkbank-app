// node scripts/tagwerk-test.mjs   the reckoning behind the signs, the lights and the warm air of the main islands and behind the
// Tagwerk on the quote sheet (src/lib/tagwerk.ts), without a browser.
// Set the workshop time zone before the module builds its date formatters, including on UTC runners.
process.env.TZ = 'Europe/Vienna';
const { lebenszeichen, tagwerk, tagBeginn, laeufe, kurzeDauer, fastLeer, ueberfaellig, wartungsTermine, HOECHSTENS } = await import('../src/lib/tagwerk.ts');
let bad = 0; const ok = (name, good, info = '') => { if (!good) bad += 1; console.log(`${good ? 'OK  ' : 'FAIL'} ${name} ${good ? '' : info}`); };
const J = (x) => JSON.stringify(x);
const at = (h, m = 0, tag = 13) => new Date(2026, 11, tag, h, m, 0, 0);          // 13 Dec 2026, local
const iso = (d) => d.toISOString();
const NOW = at(17, 12), now = NOW.getTime();
const drucker = (id = 'd1', extra = {}) => ({ id, name: id.toUpperCase(), model: '', kind: 'drucker', status: 'bereit', location: '', hoursTotal: 0, maintenance: [], ...extra });
const druck = (id, extra = {}) => ({ id, printerId: 'd1', name: id, kind: 'final', status: 'läuft', estimatedMinutes: 100, startedAt: iso(at(16, 26)), gramsPlanned: 50, queueOrder: 0, ...extra });
const rolle = (id, rest, res = 0, label = id) => ({ id, label, material: 'PLA', brand: '', colorName: '', colorHex: '#888888', initialGrams: 1000, remainingGrams: rest, reservedGrams: res, location: '' });
const leer = { prints: [], devices: [], spools: [] };

// ---- signs, light, warm air ----
let z = lebenszeichen(leer, now);
ok('the empty workshop: no sign, no light, no warm air', z.schilder.length === 0 && !z.schild.druck && !z.schild.material && !z.licht.druck && !z.licht.material && !z.luft, J(z));
z = lebenszeichen({ prints: [], devices: [drucker()], spools: [rolle('s1', 800)] }, now);
ok('a printer and a full spool, nothing going on: still nothing', z.schilder.length === 0 && !z.licht.druck && !z.luft, J(z));

z = lebenszeichen({ ...leer, devices: [drucker()], prints: [druck('a')] }, now);   // 46 of 100 minutes
ok('a print runs: "46 %, noch 54 min", light and warm air at the Druck island', z.schild.druck?.text === '46 %, noch 54 min' && z.schild.druck.anlass === 'druck' && z.licht.druck && z.luft && !z.licht.material, J(z));
z = lebenszeichen({ ...leer, prints: [druck('a', { estimatedMinutes: 184, startedAt: iso(new Date(now - 84 * 60_000)) })] }, now);
ok('a long print: "46 %, noch 1 h 40"', z.schild.druck?.text === '46 %, noch 1 h 40', J(z.schild));
ok('short durations', kurzeDauer(100) === '1 h 40' && kurzeDauer(120) === '2 h' && kurzeDauer(25) === '25 min' && kurzeDauer(65) === '1 h 05' && kurzeDauer(-3) === '0 min');
z = lebenszeichen({ ...leer, prints: [druck('a'), druck('b', { printerId: 'd2', estimatedMinutes: 60, startedAt: iso(at(16, 42)) })] }, now);
ok('two prints: the one that is done first gives the time', z.schild.druck?.text === '2 Drucke, noch 30 min' && z.schilder.length === 1, J(z.schild));

z = lebenszeichen({ ...leer, prints: [druck('a', { resultDue: true })] }, now);
ok('a result is due: "Ergebnis buchen", the light stays on, no warm air', z.schild.druck?.text === 'Ergebnis buchen' && z.schild.druck.anlass === 'ergebnis' && z.licht.druck && !z.luft, J(z));
z = lebenszeichen({ ...leer, prints: [druck('a', { resultDue: true }), druck('b', { resultDue: true }), druck('c')] }, now);
ok('a due result comes before a running print (one sign per island)', z.schild.druck?.text === '2 Ergebnisse buchen' && z.schilder.length === 1 && z.luft, J(z));

const faellig = { id: 'm1', title: 'Bett reinigen', due: iso(at(9, 0, 12)), done: false };
z = lebenszeichen({ ...leer, devices: [drucker('d1', { maintenance: [faellig, { id: 'm2', title: 'x', due: iso(at(9, 0, 20)), done: false }, { id: 'm3', title: 'y', due: iso(at(9, 0, 1)), done: true }] })] }, now);
ok('maintenance overdue: its sign, no light', z.schild.druck?.text === 'Wartung überfällig' && z.schild.druck.anlass === 'wartung' && !z.licht.druck && !z.luft, J(z));
ok('overdue is the rule of the notes: not done and the date has passed', ueberfaellig(faellig, now) && !ueberfaellig({ ...faellig, done: true }, now) && !ueberfaellig({ ...faellig, due: iso(at(18)) }, now));
z = lebenszeichen({ ...leer, devices: [drucker('d1', { maintenance: [faellig] })], prints: [druck('a')] }, now);
ok('a running print comes before overdue maintenance', z.schild.druck?.anlass === 'druck', J(z.schild));

// ---- upcoming maintenance: elapsed hours and local calendar days are different ----
const punkt = (id, due, done = false) => ({ id, title: id, due, done });
const inHours = h => iso(new Date(now + h * 3_600_000));
const plan = [
  drucker('b', { maintenance: [punkt('72h', inHours(72)), punkt('nachts', iso(at(0, 0, 14))), punkt('alt', inHours(-30))] }),
  drucker('a', { maintenance: [punkt('24h', inHours(24)), punkt('jetzt', inHours(0)), punkt('fertig', inHours(-5), true), punkt('falsch', 'x')] }),
];
const kurz = wartungsTermine(plan, NOW, 24), lang = wartungsTermine(plan, NOW, 72);
ok('24 h excludes closed, invalid and boundary entries and sorts across devices', J(kurz.map(x => x.m.id)) === J(['alt','jetzt','nachts']), J(kurz));
ok('72 h includes the 24 h boundary but not the 72 h boundary', J(lang.map(x => x.m.id)) === J(['alt','jetzt','nachts','24h']), J(lang));
ok('late only after due time, local midnight belongs to tomorrow', J(kurz.map(x => x.wann)) === J(['überfällig','Heute · 17:12 Uhr','Morgen · 00:00 Uhr']), J(kurz));
const termin = (start, due, hours) => wartungsTermine([drucker('a', { maintenance: [punkt('x', due)] })], new Date(start), hours)[0];
const spring = termin('2026-03-28T23:30:00+01:00', '2026-03-30T00:01:00+02:00', 24);
ok('spring shift: in 23 h 31 min it can be the day after tomorrow', spring?.tag === '30.3.', J(spring));
const fall = '2026-10-25T00:01:00+02:00', lateEvening = '2026-10-25T23:30:00+01:00';
ok('autumn shift: later today can be more than 24 h away', !termin(fall, lateEvening, 24) && termin(fall, lateEvening, 72)?.tag === 'Heute');
ok('autumn shift: tomorrow still starts at local midnight', termin(fall, '2026-10-26T00:00:00+01:00', 72)?.tag === 'Morgen');

z = lebenszeichen({ ...leer, spools: [rolle('s1', 90, 0, 'ABS Grau'), rolle('s2', 640)] }, now);
ok('a spool almost empty: "ABS Grau fast leer" at the Material island', z.schild.material?.text === 'ABS Grau fast leer' && !z.schild.druck && !z.licht.material, J(z));
ok('almost empty is the rule of the notes: less than 100 g free', fastLeer(rolle('a', 99)) && !fastLeer(rolle('a', 100)) && fastLeer(rolle('a', 300, 250)) && fastLeer(rolle('a', 0)));
z = lebenszeichen({ ...leer, spools: [rolle('s1', 90), rolle('s2', 20), rolle('s3', 500, 450)] }, now);
ok('a long name is cut', lebenszeichen({ ...leer, spools: [rolle('s1', 20, 0, 'PETG Basic Weiß · AMS A1 außen')] }, now).schild.material?.text === 'PETG Basic Weiß · AMS… fast leer', J(lebenszeichen({ ...leer, spools: [rolle('s1', 20, 0, 'PETG Basic Weiß · AMS A1 außen')] }, now).schild));
ok('three spools almost empty: one sentence', z.schild.material?.text === '3 Rollen fast leer', J(z.schild));

const voll = { devices: [drucker('d1', { maintenance: [faellig] }), { ...drucker('t1'), kind: 'trockner', status: 'trocknet' }], prints: [druck('a', { resultDue: true }), druck('b', { printerId: 'd2' })], spools: [rolle('s1', 90, 0, 'ABS Grau')] };
z = lebenszeichen(voll, now);
ok('everything at once: at most two signs, the most urgent first, one per island', z.schilder.length === 2 && z.schilder.length <= HOECHSTENS && z.schilder[0].anlass === 'ergebnis' && z.schilder[1].anlass === 'rolle' && z.schild.druck === z.schilder[0] && z.schild.material === z.schilder[1], J(z.schilder));
ok('a running dryer lights the Material island', z.licht.material && z.licht.druck);
ok('a dryer that is only ready does not', !lebenszeichen({ ...leer, devices: [{ ...drucker('t1'), kind: 'trockner', status: 'bereit' }] }, now).licht.material);

// ---- printers reported by the Bambu cloud ----
const bambu = (state, extra = {}, id = 'SN1') => ({ id, live: { state, ...extra } });
z = lebenszeichen({ ...leer, devices: [drucker('d1', { bambuId: 'SN1' })] }, now, [bambu('RUNNING', { percent: 46, remainingMin: 100 })]);
ok('a printer at work without a print in the workshop: sign, light, warm air', z.schild.druck?.text === '46 %, noch 1 h 40' && z.licht.druck && z.luft, J(z));
z = lebenszeichen({ ...leer, devices: [drucker('d1', { bambuId: 'SN1' })], prints: [druck('a')] }, now, [bambu('RUNNING', { percent: 61, remainingMin: 12 })]);
ok('known both ways: counted once, with the numbers of the printer', z.schild.druck?.text === '61 %, noch 12 min', J(z.schild));
z = lebenszeichen({ ...leer, devices: [drucker('d-x1c')], prints: [druck('a', { printerId: 'd-x1c' })] }, now, [bambu('RUNNING', { percent: 46, remainingMin: 54 }, 'demo:d-x1c')]);
ok('the example workshop (demo:<id>): counted once', z.schild.druck?.text === '46 %, noch 54 min' && laeufe({ devices: [drucker('d-x1c')], prints: [druck('a', { printerId: 'd-x1c' })] }, now, [bambu('RUNNING', {}, 'demo:d-x1c')]).length === 1, J(z.schild));
z = lebenszeichen({ ...leer, devices: [drucker('d1', { bambuId: 'SN1' })] }, now, [bambu('PAUSE', { percent: 46, remainingMin: 100 })]);
ok('a paused printer: "Pause bei 46 %", light, no warm air', z.schild.druck?.text === 'Pause bei 46 %' && z.licht.druck && !z.luft, J(z));
z = lebenszeichen(leer, now, [bambu('PREPARE')]);
ok('a printer that prepares: "Druck beginnt"', z.schild.druck?.text === 'Druck beginnt' && z.licht.druck && !z.luft, J(z));
z = lebenszeichen(leer, now, [bambu('IDLE'), bambu('FINISH', {}, 'SN2'), { id: 'SN3', live: null }]);
ok('idle, finished and silent printers: nothing', z.schilder.length === 0 && !z.licht.druck, J(z));
ok('an AMS that dries lights the Material island', lebenszeichen(leer, now, [bambu('IDLE', { ams: [{ dryMin: 0 }, { dryMin: 95 }] })]).licht.material && !lebenszeichen(leer, now, [bambu('IDLE', { ams: [{ dryMin: 0 }] })]).licht.material);

// ---- Tagwerk ----
const fertig = (id, start, ende, extra = {}) => druck(id, { status: 'fertig', result: 'erfolg', startedAt: iso(start), finishedAt: iso(ende), estimatedMinutes: 22, gramsPlanned: 9, gramsUsed: 9, booked: true, ...extra });
let t = tagwerk(leer, NOW);
ok('a day without an event: empty, the quote stays', t.leer && t.satz === '' && t.fakten.length === 0, J(t));
t = tagwerk({ devices: [drucker()], prints: [fertig('k', at(3, 0), at(3, 22)), druck('a', { estimatedMinutes: 146 })] }, NOW);   // 16:26 + 146 min = 18:52
ok('"Ein Druck fertig, einer läuft noch bis 18:52."', t.satz === 'Ein Druck fertig, einer läuft noch bis 18:52.' && !t.leer && t.fertig === 1 && t.laeuft === 1, J(t));
ok('the small facts: grams and print time', J(t.fakten) === J(['9 g Filament', '22 min Druckzeit']), J(t.fakten));
t = tagwerk({ devices: [], prints: [fertig('k', at(3, 0), at(3, 22)), fertig('l', at(8, 0), at(9, 40), { gramsUsed: 1250 }), fertig('alt', at(10, 0, 12), at(11, 0, 12)), fertig('f', at(12), at(13), { result: 'fehldruck' }), druck('due', { resultDue: true })] }, NOW);
ok('two prints of today; yesterday, a misprint and a due result do not count', t.satz === 'Zwei Drucke fertig.' && t.fertig === 2 && t.laeuft === 0, J(t));
ok('kilograms and hours', J(t.fakten) === J(['1,26 kg Filament', '2 h 02 min Druckzeit']), J(t.fakten));
t = tagwerk({ devices: [], prints: [fertig('k', at(3, 0), at(3, 22), { startedAt: undefined })] }, NOW);
ok('without a start time the estimate counts', t.minuten === 22, J(t));
t = tagwerk({ devices: [], prints: [druck('a', { estimatedMinutes: 146 }), druck('b', { printerId: 'd2', estimatedMinutes: 600 })] }, NOW);   // 16:26 + 10 h = 02:26
ok('two running, the last ends tomorrow', t.satz === 'Zwei Drucke laufen noch bis morgen 02:26.' && t.fakten.length === 0, J(t));
const gewartet = [drucker('d1', { maintenance: [{ id: 'm1', title: 'x', due: iso(at(9)), done: true, doneAt: iso(at(10)) }, { id: 'm2', title: 'y', due: iso(at(9)), done: true, doneAt: iso(at(10, 0, 12)) }, { id: 'm3', title: 'z', due: iso(at(9)), done: false }] })];
t = tagwerk({ devices: gewartet, prints: [] }, NOW);
ok('only maintenance done today: its own sentence', t.satz === 'Eine Wartung erledigt.' && t.wartung === 1 && t.fakten.length === 0, J(t));
t = tagwerk({ devices: gewartet, prints: [fertig('k', at(3, 0), at(3, 22))] }, NOW);
ok('maintenance beside a print: a fact', t.satz === 'Ein Druck fertig.' && t.fakten.at(-1) === '1 Wartung erledigt', J(t));
t = tagwerk({ devices: [drucker('d1', { bambuId: 'SN1' })], prints: [] }, NOW, { meldungen: [bambu('RUNNING', { percent: 46, remainingMin: 100 })] });
ok('a printer of the Bambu cloud at work: "Ein Druck läuft noch bis 18:52."', t.satz === 'Ein Druck läuft noch bis 18:52.', J(t));
t = tagwerk({ devices: [], prints: [] }, NOW, { meldungen: [bambu('PAUSE', { percent: 46 })] });
ok('a paused printer has no end time', t.satz === 'Ein Druck läuft noch.', J(t));
// the night after: at 01:30 it is still the evening of the day before
const nachts = at(1, 30, 14);
ok('the day starts at midnight, before sunrise it is the day before', tagBeginn(NOW).getTime() === at(0).getTime() && tagBeginn(nachts, true).getTime() === at(0).getTime() && tagBeginn(nachts).getTime() === at(0, 0, 14).getTime());
t = tagwerk({ devices: [], prints: [fertig('k', at(15, 0), at(15, 22))] }, nachts, { seit: tagBeginn(nachts, true) });
ok('after midnight the Tagwerk of the evening stays', t.satz === 'Ein Druck fertig.', J(t));
ok('and is gone in the morning', tagwerk({ devices: [], prints: [fertig('k', at(15, 0), at(15, 22))] }, at(8, 0, 14)).leer);
ok('a broken date does not count and does not throw', tagwerk({ devices: [], prints: [fertig('k', at(3), at(3, 22), { finishedAt: 'nix' })] }, NOW).leer);

// ---- Runde 3: the dryer on the sign of the Material island (it stands last, behind the four events) ----
const trocknung = (id, bis, extra = {}) => ({ id, title: id, done: false, kind: 'trocknung', spoolId: 's1', order: 0, createdAt: iso(at(10)), due: iso(bis), ...extra });
z = lebenszeichen({ ...leer, spools: [rolle('s1', 800)], tasks: [trocknung('t', at(0, 12, 14))] }, now);
ok('a dryer that runs: "Trockner läuft noch 7 h" on Material, the island has its lights on, nothing on Druck', z.schilder.length === 1 && z.schild.material?.anlass === 'trockner' && z.schild.material.text === 'Trockner läuft noch 7 h' && z.licht.material && !z.schild.druck && !z.licht.druck, J(z));
z = lebenszeichen({ ...leer, tasks: [trocknung('spaet', at(23, 0)), trocknung('frueh', at(17, 42), { spoolId: 's2' })] }, now);
ok('two dryers: the one that is done first speaks', z.schild.material?.text === 'Trockner läuft noch 30 min', J(z.schild.material));
z = lebenszeichen({ ...leer, tasks: [trocknung('t', at(16, 0)), trocknung('u', at(23, 0), { spoolId: 's2' })] }, now);
ok('a drying that is over waits for you: "Rolle fertig getrocknet" (before a dryer that still runs)', z.schild.material?.text === 'Rolle fertig getrocknet' && z.licht.material, J(z));
ok('two that are over are counted; the light is off when no dryer runs any more', (() => { const y = lebenszeichen({ ...leer, tasks: [trocknung('t', at(16, 0)), trocknung('u', at(15, 0), { spoolId: 's2' })] }, now); return y.schild.material?.text === '2 Rollen fertig getrocknet' && !y.licht.material; })());
z = lebenszeichen({ ...leer, spools: [rolle('s1', 60)], tasks: [trocknung('t', at(23, 0))] }, now);
ok('a spool that is almost empty keeps the sign of Material: the dryer never takes a sign from the four events', z.schild.material?.anlass === 'rolle' && z.schilder.length === 1 && z.licht.material, J(z.schilder));
z = lebenszeichen({ prints: [druck('a', { resultDue: true })], devices: [drucker('d1', { maintenance: [{ id: 'm', title: 'x', due: iso(at(9)), done: false }] })], spools: [], tasks: [trocknung('t', at(23, 0))] }, now);
ok('at most two signs, one per island: result on Druck, the dryer on Material', z.schilder.length === HOECHSTENS && z.schilder[0].anlass === 'ergebnis' && z.schilder[1].anlass === 'trockner', J(z.schilder));
ok('ticked, skipped, without a spool, without an end, or no tasks handed in: no dryer sign', [
  { tasks: [trocknung('t', at(23, 0), { done: true })] }, { tasks: [trocknung('t', at(23, 0), { skipped: true })] }, { tasks: [trocknung('t', at(23, 0), { spoolId: undefined })] },
  { tasks: [trocknung('t', at(23, 0), { due: undefined })] }, { tasks: [{ ...trocknung('t', at(23, 0)), kind: 'allgemein' }] }, {},
].every((x) => { const y = lebenszeichen({ ...leer, ...x }, now); return y.schilder.length === 0 && !y.licht.material; }));
console.log(bad ? `${bad} failed` : 'all passed'); process.exit(bad ? 1 : 0);
