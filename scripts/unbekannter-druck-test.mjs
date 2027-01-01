#!/usr/bin/env node
// node scripts/unbekannter-druck-test.mjs   a print the Bambu printer reports and the workshop does not know: when it is asked
// for, what is entered, which planned print it may be, and how it is known again when it ends (src/lib/unbekannterDruck.ts).
const { druckname, meldedruck, rolleImFach, druckZumAuftrag, passendePlaene, planwort, fragen, stummMarke, stummLesen, STUMM_HOECHSTENS, istStumm, druckId, auftragId, eintrag, geplantGestartet, satz, angaben, druckAusAuftrag } = await import('../src/lib/unbekannterDruck.ts');
const { auftraegeVon, mitAuftraegen, notizVon } = await import('../src/lib/druckgrund.ts');
const passenderPlan = (g, l) => passendePlaene(g, l)[0];
let bad = 0; const ok = (name, good, info = '') => { if (!good) bad += 1; console.log(`${good ? 'OK  ' : 'FAIL'} ${name} ${good ? '' : typeof info === 'string' ? info : JSON.stringify(info)}`); };
const now = Date.parse('2026-12-28T12:00:00Z'), M = 60_000, iso = (min) => new Date(now + min * M).toISOString();
const p1s = { id: 'd', name: 'P1S', kind: 'drucker', status: 'bereit', bambuId: 'b1', maintenance: [] }, rolle = (id, x = {}) => ({ id, label: id, material: 'PLA', colorHex: '#ff0000', remainingGrams: 500, initialGrams: 1000, reservedGrams: 0, location: '', ...x });
const live = (x = {}) => ({ at: now, state: 'RUNNING', percent: 25, remainingMin: 90, file: 'Kabelclip v2.gcode.3mf', nr: ['900', '901'], start: now - 30 * M, ...x });
const ger = (l = {}, x = {}) => ({ id: 'b1', name: 'Werkstatt', model: 'P1S', online: true, live: live(l), job: null, ...x });
const druck = (id, x = {}) => ({ id, name: id, printerId: 'd', kind: 'final', status: 'wartend', estimatedMinutes: 60, gramsPlanned: 20, queueOrder: 0, ...x });
const lage = (x = {}) => ({ prints: [], devices: [p1s], spools: [], ...x }), eine = (w = {}, g = ger()) => fragen(lage(w), [g], now)[0], les = (g, spools = [], devices = [p1s]) => meldedruck(g, p1s, { spools, devices }, now);

// ---- what the printer says ----
ok('the name without path and endings', druckname('/cache/Kabelclip v2.gcode.3mf') === 'Kabelclip v2' && druckname('a.3mf') === 'a' && druckname('Halter.gcode') === 'Halter' && druckname('') === undefined && druckname(undefined) === undefined);
let g = les(ger());
ok('start, end and the whole time from the printer', g.start === now - 30 * M && g.ende === now + 90 * M && g.minuten === 120 && !g.etwa, g);
ok('no grams reported: empty, and the line says so', !g.gramm && g.teile.length === 1 && g.teile[0].grams === 0 && angaben(g, now).includes('Gramm meldet der Drucker nicht'), g);
ok('the sentence', satz(g) === 'P1S druckt „Kabelclip v2“.' && !/undefined/.test(satz(les(ger({ file: undefined })))), satz(g));
g = les(ger({ start: undefined, nr: undefined }));
ok('no start anywhere: it counts from now with the rest as its time, and the line says so', g.start === undefined && g.minuten === 90 && /Start unbekannt/.test(angaben(g, now)[0]), g);
g = les(ger({ start: undefined }, { job: { id: '900', title: 'Kabelclip v2', minutes: 100, status: 4 } }));
ok('… the planned time of the cloud gives an approximate one', g.etwa === true && g.start === now - 10 * M && /^Start etwa /.test(angaben(g, now)[0]), g);
ok('neither rest nor planned time: no question yet (the print would be over at once)', les(ger({ remainingMin: undefined })) === undefined && !eine({}, ger({ remainingMin: undefined })));
ok('a start in the future or a year ago is no start', les(ger({ start: now + 60 * M })).start === undefined && les(ger({ start: now - 400 * 24 * 60 * M })).start === undefined);
const auftrag = { id: '900', title: 'Kabelclip v2', grams: 30, minutes: 120, start: iso(-30), status: 4, filaments: [{ type: 'PLA', color: '#ff0000', grams: 20, slot: 0 }, { type: 'PETG', color: '#00ff00', grams: 10, slot: 1 }] };
g = les(ger({}, { job: auftrag }), [rolle('rot', { tray: 'AMS A1' })]);
ok('grams per filament, the spool by its slot, an unknown one by material and colour only', g.gramm && g.teile.length === 2 && g.teile[0].spoolId === 'rot' && g.teile[0].grams === 20 && g.teile[1].spoolId === undefined && g.teile[1].material === 'PETG', g.teile);
ok('the last run of the same file in the list is not this print: its grams are not taken', !les(ger({ nr: ['950'] }, { job: { ...auftrag, status: 2, end: iso(-300) } })).gramm);
ok('one filament without a weight takes the weight of the job', les(ger({}, { job: { ...auftrag, filaments: [{ type: 'PLA', slot: 0 }] } })).teile[0].grams === 30);

// ---- the spool in a slot ----
const ams = (trays, x = {}) => ger({ ams: [{ id: 0, trays }], ...x }), fach = (n, gg, spools, devices = [p1s]) => rolleImFach(n, gg, 'd', { spools, devices });
ok('by its mark, before what stands in the shelf', fach(2, ams([{ slot: 2, type: 'PLA', color: '#ff0000', uid: 'u7' }]), [rolle('a'), rolle('b', { bambuUid: 'u7' })]) === 'b');
ok('two of the same kind: none is taken', fach(2, ams([{ slot: 2, type: 'PLA', color: '#ff0000' }]), [rolle('a'), rolle('b')]) === undefined);
ok('one of its kind is taken, a used-up one is not', fach(2, ams([{ slot: 2, type: 'PLA', color: '#FF0000' }]), [rolle('a')]) === 'a' && fach(2, ams([{ slot: 2, type: 'PLA', color: '#ff0000' }]), [rolle('a', { emptiedAt: iso(-9) })]) === undefined);
ok('an empty slot has no spool', fach(1, ams([{ slot: 1, empty: true }]), [rolle('a', { tray: 'AMS A2' })]) === undefined);
const zwei = [p1s, { ...p1s, id: 'e', name: 'X1C', bambuId: 'b2' }];
ok('two printers: the slot of the other one is not this slot', fach(0, ams([{ slot: 0, type: 'PETG' }]), [rolle('a', { tray: 'AMS A1' })], zwei) === undefined && fach(0, ams([{ slot: 0, type: 'PETG' }]), [rolle('a', { tray: 'AMS A1 · Werkstatt' }), rolle('b', { tray: 'AMS A1 · Andere' })], zwei) === 'a');
ok('a slot filled by hand in the workshop', fach(1, ams([]), [rolle('a')], [p1s, { id: 'ams', kind: 'ams', parentId: 'd', slots: [{ index: 2, spoolId: 'a' }] }]) === 'a');

// ---- when to ask ----
ok('an unknown print is asked for', eine()?.g.name === 'Kabelclip v2');
ok('not while a print of the workshop runs there or waits for its result', !eine({ prints: [druck('x', { status: 'läuft', startedAt: iso(-10) })] }) && !eine({ prints: [druck('x', { status: 'läuft', startedAt: iso(-200), resultDue: true })] }));
ok('not for a printer the workshop has not taken over, nor for one that is done', !eine({ devices: [{ ...p1s, bambuId: undefined }] }) && !eine({}, ger({ state: 'FINISH' })) && !eine({}, ger({ state: 'IDLE' })));
ok('not for a report of an hour ago', !eine({}, ger({ at: now - 60 * M })));
ok('booked a little early while the printer still works: not asked again, by its number', !eine({ prints: [druck('x', { status: 'fertig', startedAt: iso(-900), finishedAt: iso(-800), notes: 'Bambu-Auftrag 901' })] }));
ok('… and without a number, by the time', !eine({ prints: [druck('x', { status: 'fertig', startedAt: iso(-28), finishedAt: iso(-1) })] }));
ok('the print before this one is another one', !!eine({ prints: [druck('Kabelclip v2', { status: 'fertig', startedAt: iso(-160), finishedAt: iso(-35) })] }));
ok('another number is another print, also at the same time', !!eine({ prints: [druck('x', { status: 'fertig', startedAt: iso(-28), finishedAt: iso(-1), notes: 'Bambu-Auftrag 9' })] }));

// ---- the planned print ----
const wart = [druck('Vase', { queueOrder: 1 }), druck('kabelclip_v2', { queueOrder: 2 })];
ok('the planned one of the same name first', passenderPlan({ name: 'Kabelclip v2', printerId: 'd' }, wart)?.id === 'kabelclip_v2');
ok('also when it is planned for another printer', passenderPlan({ name: 'Kabelclip v2_plate_1', printerId: 'd' }, [druck('Kabelclip v2', { printerId: 'e' })])?.id === 'Kabelclip v2');
ok('else the only one that waits for this printer; of two none', passenderPlan({ name: 'plate_1', printerId: 'd' }, [wart[0], druck('q', { printerId: 'e' })])?.id === 'Vase' && !passenderPlan({ name: 'zzz', printerId: 'd' }, wart));
ok('without a name two empty names are not the same', !passenderPlan({ printerId: 'd' }, [druck('...', { printerId: 'e' })]));
g = les(ger({}, { job: auftrag })); let n = geplantGestartet(druck('Vase', { projectId: 'p', spoolId: 'rot', gramsPlanned: 55, notes: 'langsam', waitReason: 'Rolle fehlt' }), g, now);
ok('it runs as the printer says and keeps its name, project, spool, grams and note', n.status === 'läuft' && n.startedAt === iso(-30) && n.estimatedMinutes === 120 && n.name === 'Vase' && n.projectId === 'p' && n.spoolId === 'rot' && n.gramsPlanned === 55 && notizVon(n) === 'langsam' && auftraegeVon(n).join() === '900,901' && n.waitReason === undefined, n);
n = geplantGestartet(druck('Vase', { spoolId: 'rot', gramsPlanned: 0 }), les(ger({}, { job: { ...auftrag, filaments: undefined } })), now);
ok('a plan without grams takes the ones of the printer and keeps its spool', n.gramsPlanned === 30 && n.spoolId === 'rot', n);

{ const drei = [druck('a', { name: 'Kabelclip v2', projectId: 'p1', queueOrder: 3 }), druck('b', { name: 'kabelclip_v2', projectId: 'p2', printerId: 'e', queueOrder: 1 }), druck('c', { name: 'Kabelclip v2', projectId: 'p2', queueOrder: 2 }), druck('d', { name: 'Kabelclip v2', projectId: 'p2', queueOrder: 4 }), druck('v', { name: 'Vase' })];
  const l = eine({ prints: drei })?.plaene ?? []; ok('three planned ones of the same name: all of them are offered, those of this printer first', l.map((p) => p.id).join() === 'c,a,d,b', l.map((p) => p.id));
  ok('… told apart by their project; twins count once', new Set(l.filter((p) => p.name === 'Kabelclip v2').map(planwort)).size === 2 && planwort(l[0]) !== planwort(l[1]) && planwort(l[0]) === planwort(l[2])); }
{ // the clock of this computer is two hours behind: what the printer says is in its future
  const spaet = { at: now + 120 * M, start: now + 90 * M, remainingMin: 60 }, u = les(ger(spaet)); ok('a clock that is behind: start and time are right all the same', u?.start === now - 30 * M && u.minuten === 90 && u.ende === now + 60 * M && eintrag(u, [], now).start === iso(-30), u);
  ok('… and without a number the id is the one of the other devices', druckId(les(ger({ ...spaet, nr: undefined })), []) === druckId(meldedruck(ger({ ...spaet, nr: undefined }), p1s, { spools: [], devices: [p1s] }, now + 121 * M), []));
  const o = les(ger({ at: now + 120 * M, start: undefined, nr: undefined, remainingMin: 60 })); ok('… without a start the time is the rest, not two hours more', o?.minuten === 60 && o.start === undefined, o); }
{ const u = les(ger({ state: 'PAUSE', at: now - 180 * M, start: now - 240 * M, remainingMin: 60 })); ok('paused for three hours: the rest is still to come, and no hour is named for the end', u.minuten === 300 && u.ende === now + 60 * M && angaben(u, now)[1] === 'pausiert, danach noch 1 h', [u, angaben(u, now)]);
  const ruht = (t) => meldedruck(ger({ state: 'PAUSE', nr: undefined, start: undefined, remainingMin: 60 }, { job: { title: 'Kabelclip v2', minutes: 120, status: 4 } }), p1s, { spools: [], devices: [p1s] }, t); ok('… and „Nicht fragen“ holds while it pauses', istStumm(ruht(now + 90 * M), [stummMarke(ruht(now), now)], now + 90 * M)); }
ok('a name from the printer cannot turn the sentence round', satz(les(ger({ file: 'Vase \u202e\u2066gnp\u0007.gcode' }))) === 'P1S druckt „Vase gnp“.', satz(les(ger({ file: 'Vase \u202e\u2066gnp\u0007.gcode' }))));

// ---- the entry ----
let e = eintrag(g, [], now, { projectId: 'p' });
ok('the entry: name, project, start, time, grams, numbers', e.id === 'pr-b900' && e.start === iso(-30) && e.plan.name === 'Kabelclip v2' && e.plan.projectId === 'p' && e.plan.estimatedMinutes === 120 && e.plan.gramsPlanned === 30 && e.plan.parts.length === 2 && auftraegeVon(e.plan).join() === '900,901', e);
ok('without a project it has none', !('projectId' in eintrag(g, [], now).plan));
const ohne = les(ger({ nr: undefined })), ganzOhne = les(ger({ nr: undefined, start: undefined }));
ok('without a number the id is the same on every device', druckId(ohne, []) === druckId(les(ger({ nr: undefined, remainingMin: 80 })), []) && druckId(ohne, []) !== druckId(les(ger({ nr: undefined, start: now - 5 * M })), []));
ok('… without a start too: the first one that is free', druckId(ganzOhne, []).endsWith('-1') && druckId(ganzOhne, [druck(druckId(ganzOhne, []))]).endsWith('-2'));
{ const x = (rest) => les(ger({ nr: undefined, start: undefined, remainingMin: rest }, { job: { title: 'Kabelclip v2', minutes: 120, status: 4 } })); ok('… a reckoned start does not change the id from report to report', x(90).etwa === true && x(90).start !== x(80).start && druckId(x(90), []) === druckId(x(80), [])); }
ok('an id never carries what a number should not hold', auftragId('../9 9<') === 'pr-b99' && auftragId('9'.repeat(99)).length < 80);

// ---- known again when it ends ----
const ende = { id: '900', title: 'Kabelclip v2', minutes: 118, start: iso(-120), end: iso(-2), status: 2 };
ok('by its number, whatever the times say', druckZumAuftrag(ende, 'd', [druck('x', { status: 'läuft', startedAt: iso(500), notes: 'Bambu-Auftrag 900\nBambu-Auftrag 901' })])?.id === 'x');
ok('77 is not 771', !druckZumAuftrag({ id: '77', title: 'a' }, 'd', [druck('x', { status: 'fertig', notes: 'Bambu-Auftrag 771' })]) && auftraegeVon({ notes: 'Bambu-Auftrag 771\nsiehe Bambu-Auftrag 77' }).join() === '771');
ok('started by hand, no number: by printer and time', druckZumAuftrag(ende, 'd', [druck('von Hand', { status: 'läuft', startedAt: iso(-100), estimatedMinutes: 90 })])?.id === 'von Hand');
ok('… not on another printer, not a planned one, not the one before', !druckZumAuftrag(ende, 'd', [druck('a', { printerId: 'e', status: 'fertig', startedAt: iso(-120), finishedAt: iso(-2) }), druck('b', {}), druck('c', { status: 'fertig', startedAt: iso(-300), finishedAt: iso(-118) })]));
ok('a try of five minutes in the hours of another print is its own', !druckZumAuftrag({ id: '5', title: 'Probe', start: iso(-100), end: iso(-95), status: 3 }, 'd', [druck('lang', { status: 'fertig', startedAt: iso(-120), finishedAt: iso(-2) })]));

// ---- "Nicht fragen" ----
g = les(ger()); let marke = stummMarke(g, now);
ok('put away: not asked again, and the mark names no file', !eine({ stumm: [marke] }) && !/kabel/i.test(marke), marke);
ok('the next print is asked for, also of the same file', !!eine({ stumm: [marke] }, ger({ nr: ['950'], start: now - 5 * M })));
marke = stummMarke(ohne, now);
ok('without a number: by file and time', istStumm(ohne, [marke], now + 60 * M) && !istStumm(les(ger({ nr: undefined, start: now + M * 0.5 })), [stummMarke(ohne, now - 20 * M)], now) && !istStumm(ganzOhne, [stummMarke(ganzOhne, now - 40 * 60 * M)], now));
ok('foreign marks: nonsense goes, the newest stay', stummLesen('x') === undefined && stummLesen([1, 'a', null]) === undefined && stummLesen([...Array(30)].map((_, i) => `${i}|a|b`)).length === STUMM_HOECHSTENS && stummLesen([...Array(30)].map((_, i) => `${i}|a|b`))[STUMM_HOECHSTENS - 1] === '29|a|b');
ok('numbers in front of the note, each once, the note stays', mitAuftraegen({ notes: 'Bambu-Auftrag 1\nBett kalt' }, ['1', '2', 'x y']) === 'Bambu-Auftrag 1\nBambu-Auftrag 2\nBett kalt' && mitAuftraegen({}, []) === undefined);
// ---- a job of the cloud's list for the inbox: nothing is made up (hard rule 20) ----
{ const j = (x = {}) => ({ id: '900', title: 'Deckel', start: iso(-300), end: iso(0), status: 2, grams: 41.6, ...x }), ohne = (x, ...weg) => { const o = j(x); for (const k of weg) delete o[k]; return o; }, aus = (x) => druckAusAuftrag(x, 'd');
  let d = aus(j({ minutes: 240 })).druck;
  ok('a finished job: its number makes id and note, its times are the cloud\'s, the planned time is the one it names', d?.id === auftragId('900') && d.notes === 'Bambu-Auftrag 900' && d.imported === true && d.status === 'fertig' && d.result === 'erfolg' && d.estimatedMinutes === 240 && d.startedAt === iso(-300) && d.finishedAt === iso(0) && d.gramsPlanned === 42 && d.gramsUsed === 42 && d.printerId === 'd' && d.name === 'Deckel', d);
  d = aus(j()).druck;
  ok('without a planned time: from its start to its end, never 60 minutes out of nothing', d?.estimatedMinutes === 300 && d.startedAt === iso(-300) && d.finishedAt === iso(0), d);
  ok('neither a planned time nor a start: the time is unknown, the job is not taken over', !aus(ohne({}, 'start')).druck && aus(ohne({}, 'start')).fehlt === 'dauer' && aus(j({ start: iso(5) })).fehlt === 'dauer' && aus(j({ start: iso(-31 * 24 * 60) })).fehlt === 'dauer');
  ok('with a planned time the start may be missing', aus(ohne({ minutes: 90 }, 'start')).druck?.estimatedMinutes === 90 && aus(ohne({ minutes: 90 }, 'start')).druck.startedAt === undefined);
  ok('without an end no end is made up (not the start, not now): not taken over', !aus(ohne({ minutes: 90 }, 'end')).druck && aus(ohne({ minutes: 90 }, 'end')).fehlt === 'ende' && aus(ohne({}, 'end', 'start')).fehlt === 'ende' && aus(j({ end: 'irgendwann' })).fehlt === 'ende');
  ok('a result only where the cloud says one: 2 done, 3 not done, anything else none', aus(j({ status: 3 })).druck.result === 'fehldruck' && [1, 5, undefined].every((st) => { const x = aus(j({ status: st })).druck; return x && !('result' in x) && x.status === 'fertig'; }));
  ok('one that still runs or has no number is nothing for the inbox, and nothing is said about it', JSON.stringify(aus(j({ status: 4 }))) === '{}' && JSON.stringify(aus(ohne({}, 'id'))) === '{}');
  ok('grams the cloud does not name stay out', (() => { const x = aus(ohne({}, 'grams')).druck; return x.gramsPlanned === 0 && x.gramsUsed === undefined && !x.parts; })());
  ok('it is known again in the list once it is entered', druckZumAuftrag(j(), 'd', [{ ...aus(j()).druck, queueOrder: 0 }])?.id === auftragId('900')); }
process.exit(bad ? 1 : 0);
