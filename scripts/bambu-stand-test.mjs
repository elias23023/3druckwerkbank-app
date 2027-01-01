#!/usr/bin/env node
// node scripts/bambu-stand-test.mjs   what the report of a Bambu printer means: at work or not, over and how, in words
// (src/lib/bambuStand.ts), without a browser, a server or a printer.
const { STATE, bambuEnde, bambuEta, bambuLine, bambuPhase, isBusy, trayActive, wifiText } = await import('../src/lib/bambuStand.ts');
let bad = 0; const ok = (name, good, info = '') => { if (!good) bad += 1; console.log(`${good ? 'OK  ' : 'FAIL'} ${name} ${good ? '' : typeof info === 'string' ? info : JSON.stringify(info)}`); };
const now = new Date(2026, 11, 28, 12, 0).getTime(), l = (state, x = {}) => ({ at: now, state, ...x }), d = (live, x = {}) => ({ id: 'b', name: 'P1S', model: 'P1S', online: true, live, ...x });

ok('printing, pausing, preparing and slicing are work', ['RUNNING', 'PAUSE', 'PREPARE', 'SLICING'].every((s) => isBusy(l(s))));
ok('ready, over, failed, offline, unknown and no report are none', ['IDLE', 'FINISH', 'FAILED', 'OFFLINE', 'INIT', 'NEUES'].every((s) => !isBusy(l(s))) && !isBusy(null) && !isBusy(undefined) && !isBusy({ at: now }));
ok('FINISH is a finished print', bambuEnde(d(l('FINISH'))) === 'fertig');
ok('FAILED is a print that was broken off, never a finished one', bambuEnde(d(l('FAILED'))) === 'abgebrochen');
ok('nothing else is an end: not 100 %, not idle, not an unknown state', [l('RUNNING', { percent: 100, remainingMin: 0 }), l('IDLE', { percent: 100 }), l('NEUES'), null].every((x) => bambuEnde(d(x)) === null));
ok('the phase while it prints', bambuPhase(l('RUNNING', { stage: 2 })) === 'heizt das Druckbett' && bambuPhase(l('PAUSE', { stage: 6 })) === 'Pause: Filament ist aus' && bambuPhase(l('RUNNING', { stage: 0 })) === 'druckt');
ok('… an unknown phase falls back to the state', bambuPhase(l('RUNNING', { stage: 200 })) === 'druckt' && bambuPhase(l('RUNNING', { stage: -1 })) === 'druckt');
ok('… and an old phase says nothing once the print is over', bambuPhase(l('FINISH', { stage: 2 })) === STATE.FINISH && bambuPhase(l('IDLE', { stage: 7 })) === 'bereit');
ok('no report yet', bambuPhase(null) === 'online, noch kein Stand' && bambuPhase(null, false) === 'offline' && bambuLine(d(null)) === 'online, noch kein Stand' && bambuLine(d(null, { online: false })) === 'offline' && bambuLine(undefined) === null);
ok('an unknown state is shown as it came, without a meaning', bambuPhase(l('NEUES')) === 'neues');
ok('the end counts from the report, not from the clock of the page', bambuEta(l('RUNNING', { remainingMin: 60 }), now + 10 * 60_000) === bambuEta(l('RUNNING', { remainingMin: 60 }), now) && /^fertig um 13:00$/.test(bambuEta(l('RUNNING', { remainingMin: 60 }), now)), String(bambuEta(l('RUNNING', { remainingMin: 60 }), now)));
ok('… tomorrow with its day, never in the past, none without a rest or once it is over', /^fertig \S+ um /.test(bambuEta(l('RUNNING', { remainingMin: 900 }), now)) && !/^fertig um 1[0-2]:[0-5]/.test(bambuEta(l('RUNNING', { remainingMin: 5 }), now + 120 * 60_000)) && bambuEta(l('RUNNING'), now) === null && bambuEta(l('FINISH', { remainingMin: 5 }), now) === null);
ok('the line: numbers only while it works', bambuLine(d(l('RUNNING', { percent: 41.6, remainingMin: 70, file: 'Halter.3mf', nozzle: 220 }))) === 'druckt · 42 % · noch 1 h 10 min · Halter.3mf · Düse 220 °C' && bambuLine(d(l('FINISH', { percent: 100, remainingMin: 0, file: 'Halter.3mf', nozzle: 40 }))) === 'fertig', String(bambuLine(d(l('RUNNING', { percent: 41.6, remainingMin: 70, file: 'Halter.3mf', nozzle: 220 })))));
ok('the slot at work: unit and slot, a unit of one slot, the holder outside', trayActive(l('RUNNING', { trayNow: 5 }), 1, 1) && !trayActive(l('RUNNING', { trayNow: 5 }), 0, 1) && trayActive(l('RUNNING', { trayNow: 128 }), 128, 0) && trayActive(l('RUNNING', { trayNow: 254 }), 0, 254) && !trayActive(l('RUNNING'), 0, 0) && !trayActive(l('IDLE', { trayNow: 255 }), 0, 254));
ok('the wireless in words, at its limits', wifiText(-55) === 'sehr gut' && wifiText(-56) === 'gut' && wifiText(-68) === 'mittel' && wifiText(-76) === 'schwach');
process.exit(bad ? 1 : 0);
