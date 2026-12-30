// node scripts/jetzt-test.mjs   which print the "Jetzt-Streifen" of the phone names and what it says (src/lib/jetzt.ts), without a browser.
// What runs is reckoned by `laeufe` (src/lib/tagwerk.ts), handed in here as the hook of the strip does it.
const { fertigUm, jetztStreifen, jetztSatz, jetztZeile, nurDrucker } = await import('../src/lib/jetzt.ts');
const { laeufe } = await import('../src/lib/tagwerk.ts');
let bad = 0; const ok = (name, good, info = '') => { if (!good) bad += 1; console.log(`${good ? 'OK  ' : 'FAIL'} ${name} ${good ? '' : JSON.stringify(info)}`); };
const NOW = Date.parse('2026-12-30T12:00:00Z'), vor = (min) => new Date(NOW - min * 60_000).toISOString();
const d = (id, seit, dauer, more = {}) => ({ id, name: `Druck ${id}`, status: 'läuft', startedAt: vor(seit), estimatedMinutes: dauer, printerId: 'x', ...more });
const geraete = [{ id: 'x', name: 'X1C', kind: 'drucker', bambuId: 'B1' }];
const st = (prints, meldungen = []) => jetztStreifen(prints, geraete, laeufe({ prints, devices: geraete }, NOW, meldungen));

let j = st([]); ok('nothing runs: no strip', j === null, j);
j = st([{ ...d('w', 0, 60), status: 'wartend', startedAt: undefined }, { ...d('f', 90, 60), status: 'fertig' }]); ok('waiting and finished prints are not shown', j === null, j);
j = st([d('a', 45, 60)]); ok('percent, end, printer', j.printId === 'a' && j.pct === 75 && j.drucker === 'X1C' && j.zustand === 'druckt' && j.weitere === 0 && j.ende === NOW + 15 * 60_000, j);
ok('… its sentence and its line', jetztSatz(j, '13:15') === 'X1C: Druck a, 75 %, fertig 13:15' && jetztZeile(j, '13:15') === 'X1C · fertig 13:15', jetztSatz(j, '13:15'));
j = st([d('a', 10, 60), d('b', 100, 120), d('c', 1, 600)]); ok('several run: the one that ends first, the others counted', j.printId === 'b' && j.weitere === 2 && jetztZeile(j, '12:20').endsWith('· +2'), j);
ok('… and its sentence', jetztSatz(j, '12:20').endsWith(', 2 weitere Drucke laufen'), jetztSatz(j, '12:20'));
j = st([d('a', 59, 60), d('b', 200, 120, { resultDue: true }), d('c', 300, 120, { resultDue: true })]); ok('a result that waits goes first, the longest waiting of them', j.printId === 'c' && j.zustand === 'ergebnis' && j.pct === 100 && j.weitere === 2, j);
ok('… and its sentence', jetztSatz(j, '09:00') === 'X1C: Druck c, Zeit abgelaufen. Ergebnis buchen, 2 weitere Drucke laufen', jetztSatz(j, '09:00'));
j = st([d('a', 70, 60)]); ok('time over but not yet marked: 100 %, not over it', j.pct === 100 && j.zustand === 'druckt', j);
j = st([d('a', -5, 60, { printerId: 'weg' })]); ok('started "in the future", printer gone: 0 %, no name', j.pct === 0 && j.drucker === '' && jetztSatz(j, '13:05') === 'Druck a, 0 %, fertig 13:05', j);
j = st([d('a', 0, 0)]); ok('an estimate of 0 minutes does not divide by zero', Number.isFinite(j.pct), j);

// ---- a connected Bambu printer ----
j = st([d('a', 45, 60)], [{ id: 'B1', live: { state: 'RUNNING', percent: 60, remainingMin: 30 } }]); ok('the printer knows better than the estimate; the print still opens', j.printId === 'a' && j.pct === 60 && j.ende === NOW + 30 * 60_000 && j.weitere === 0, j);
j = st([], [{ id: 'B1', live: { state: 'RUNNING', percent: 12, remainingMin: 90 } }]); ok('a print nobody entered: the printer is named once, its device opens', !j.printId && j.deviceId === 'x' && j.name === 'X1C' && j.drucker === '' && jetztZeile(j, '14:30') === 'fertig 14:30', j);
j = st([], [{ id: 'fremd', live: { state: 'PAUSE', percent: 12 } }]); ok('a printer that is no device here, paused: no end is claimed', !j.printId && !j.deviceId && j.ende === undefined && jetztZeile(j, '') === 'Pause' && jetztSatz(j, '') === 'Drucker, 12 %, Pause', [j, jetztSatz(j, '')]);
j = st([], [{ id: 'B1', live: { state: 'IDLE', percent: 100 } }]); ok('an idle printer: no strip', j === null, j);
j = st([d('a', 70, 60, { resultDue: true })], [{ id: 'B1', live: { state: 'RUNNING', percent: 88, remainingMin: 9 } }]); ok('time up here, the printer still works on it: one print, not two', j.printId === 'a' && j.zustand === 'ergebnis' && j.weitere === 0, j);
j = st([d('a', 70, 60, { resultDue: true }), d('b', 10, 60)], [{ id: 'B1', live: { state: 'RUNNING', percent: 20, remainingMin: 40 } }]); ok('… and with a second print entered on the same printer: two', j.printId === 'a' && j.weitere === 1, j);
// a report grows old: the end stays where it was said, and a silent printer no longer "prints"
j = st([], [{ id: 'B1', live: { at: NOW - 5 * 60_000, state: 'RUNNING', percent: 40, remainingMin: 90 } }]); ok('the end is reckoned from the moment of the report', j.ende === NOW + 85 * 60_000, j);
j = st([], [{ id: 'B1', live: { at: NOW - 16 * 60_000, state: 'RUNNING', percent: 40, remainingMin: 90 } }]); ok('silent for a quarter of an hour: no strip', j === null, j);
j = st([d('a', 45, 60)], [{ id: 'B1', live: { at: NOW - 3600_000, state: 'RUNNING', percent: 5, remainingMin: 90 } }]); ok('… and a print entered here falls back to its estimate', j.pct === 75 && j.ende === NOW + 15 * 60_000, j);
j = st([], [{ id: 'B1', live: { at: NOW - 3 * 3600_000, state: 'PAUSE', percent: 40 } }]); ok('a print that pauses since hours is still there', j?.zustand === 'pause', j);
// Start: only what the printer alone knows
const zwei = [...geraete, { id: 'y', name: 'P1S', kind: 'drucker', bambuId: 'B2' }], beide = laeufe({ prints: [d('a', 0, 60)], devices: zwei }, NOW, [{ id: 'B2', live: { state: 'RUNNING', percent: 10, remainingMin: 180 } }]);
j = jetztStreifen([], zwei, nurDrucker([d('a', 0, 60)], beide)); ok('Start: the printer\'s own print is named though another one ends first', j?.drucker === '' && j.name === 'P1S' && j.weitere === 0, j);
ok('… and one that waits for its result is not named twice', nurDrucker([d('a', 70, 60, { resultDue: true })], laeufe({ prints: [d('a', 70, 60, { resultDue: true })], devices: geraete }, NOW, [{ id: 'B1', live: { state: 'RUNNING', percent: 90, remainingMin: 5 } }])).length === 0);
// the day belongs to the hour when it is not today
const um = (y, m, t, h, min = 0) => new Date(y, m - 1, t, h, min).getTime(), jetzt = um(2026, 12, 30, 14, 25);
ok('today: the hour alone; tomorrow, this week, later: with the day', fertigUm(um(2026, 12, 30, 18), jetzt) === '18:00' && fertigUm(um(2026, 12, 31, 13, 25), jetzt) === 'morgen 13:25' && /^Fr\.? 02:20$/.test(fertigUm(um(2027, 1, 1, 2, 20), jetzt)) && /^9\.\s?1\.? 08:00$/.test(fertigUm(um(2027, 1, 9, 8), jetzt)) && fertigUm(undefined, jetzt) === '', [fertigUm(um(2027, 1, 1, 2, 20), jetzt), fertigUm(um(2027, 1, 9, 8), jetzt)]);
ok('five minutes over midnight is tomorrow, the change of the clock is one day', fertigUm(um(2026, 12, 31, 0, 5), um(2026, 12, 30, 23, 55)) === 'morgen 00:05' && fertigUm(um(2026, 10, 25, 12), um(2026, 10, 24, 12)) === 'morgen 12:00');
console.log(bad ? `\n${bad} FAIL` : '\nall cases OK'); process.exit(bad ? 1 : 0);
