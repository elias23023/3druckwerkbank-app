// node scripts/rollenleben-test.mjs   the life line of a spool (src/lib/rollenleben.ts): which prints drew from it, the heights
// reckoned backwards from today, bookings by hand, dryings, the places of crowded marks. Without a browser.
const { rollenleben, lebenslinie, handbuchungen, plaetze, zeichnung, naechste, schritt } = await import('../src/lib/rollenleben.ts');
let bad = 0; const ok = (name, good, info = '') => { if (!good) bad += 1; console.log(`${good ? 'OK  ' : 'FAIL'} ${name} ${good ? '' : info}`); };
const J = (x) => JSON.stringify(x), ids = (l) => l.map((x) => x.id).join('');

const PR = [
  { id: '1', spoolId: 'a', name: 'alt', status: 'fertig', result: 'erfolg', gramsUsed: 40, gramsPlanned: 40, finishedAt: '2026-12-01T10:00:00Z' },
  { id: '2', spoolId: 'a', name: 'neu', status: 'fertig', result: 'fehldruck', gramsUsed: 12, gramsPlanned: 60, finishedAt: '2026-12-20T10:00:00Z' },
  { id: '3', spoolId: 'a', name: 'mitte', status: 'fertig', result: 'nacharbeit', gramsUsed: 100, gramsPlanned: 90, finishedAt: '2026-12-10T10:00:00Z' },
  { id: '4', spoolId: 'a', name: 'wartet', status: 'wartend', gramsPlanned: 50 },
  { id: '5', spoolId: 'b', name: 'fremd', status: 'fertig', result: 'erfolg', gramsUsed: 70, gramsPlanned: 70, finishedAt: '2026-12-21T10:00:00Z' },
  { id: '6', spoolId: 'a', name: 'abgebrochen', status: 'abgebrochen', gramsUsed: 5, gramsPlanned: 30, finishedAt: '2026-12-22T10:00:00Z' },
];
const L = rollenleben({ id: 'a', remainingGrams: 800, reservedGrams: 50 }, PR);
ok('life of a spool: its booked prints, the newest first; waiting and foreign ones are left out', ids(L.drucke) === '6231', ids(L.drucke));
ok('life: what they took together', L.summe === 157);
ok('life: the last GOOD print is the measure (not the failed or cancelled one); free rest 750 g lasts 7 times', L.letzter === 100 && L.reicht === 7, J([L.letzter, L.reicht]));
ok('life: no print, no forecast', J(rollenleben({ id: 'z', remainingGrams: 100, reservedGrams: 0 }, PR)) === J({ drucke: [], summe: 0 }));
ok('life: the rest is too small for one more', rollenleben({ id: 'a', remainingGrams: 60, reservedGrams: 0 }, PR).reicht === 0);


const TAG = 86400_000, JETZT = Date.parse('2026-12-30T12:00:00Z'), vor = (d) => new Date(JETZT - d * TAG).toISOString();
const rolle = (o = {}) => ({ id: 'a', initialGrams: 1000, remainingGrams: 700, reservedGrams: 0, openedAt: vor(40), ...o });
const druck = (id, d, g, o = {}) => ({ id, spoolId: 'a', name: id, status: 'fertig', result: 'erfolg', gramsUsed: g, gramsPlanned: g, finishedAt: vor(d), ...o });
const linie = (s, p = [], t = []) => lebenslinie(s, p, t, JETZT);
const steigt = (l) => l.stationen.every((s, i) => i === 0 || s.x > l.stationen[i - 1].x), heil = (l) => !/NaN|undefined|Infinity/.test(J(l) + J(zeichnung(l, 50)));

ok('line: nothing drew from it, no line', linie(rolle()) === undefined && linie(rolle({ lastDriedAt: vor(3) })) === undefined);
const A = linie(rolle(), [druck('1', 20, 200), druck('2', 10, 100, { result: 'fehldruck' })]);
ok('line: opening, two steps, heights from today backwards', J(A.stationen.map((s) => [s.zeichen, s.x, s.rest])) === J([['offen', 0, 1000], ['gut', 50, 800], ['fehl', 75, 700]]) && A.ohne === 0 && A.anfang === 1000, J(A.stationen));
ok('drawing: steps down, no slope when every gram is known', zeichnung(A, 50).linie === 'M0 0H50V10H75V15H100' && !zeichnung(A, 50).schraeg, J(zeichnung(A, 50)));
const B = linie(rolle({ remainingGrams: 420 }), [druck('1', 20, 36), druck('2', 10, 29)]);
ok('a deleted print or a rest entered by hand: a dashed slope to the first known step', B.ohne === 515 && B.anfang === 485 && zeichnung(B, 50).schraeg.linie === 'M0 0L50 25.75' && heil(B), J(B));
const C = linie(rolle({ remainingGrams: 420, openedAt: undefined }), [druck('1', 20, 36)]);
ok('no opening date: the line begins with the first print, without a slope', !C.geoeffnet && C.stationen.length === 1 && C.von === Date.parse(vor(20)) && !zeichnung(C, 50).schraeg && C.ohne === 544, J(C));
const D = linie(rolle({ openedAt: vor(5) }), [druck('1', 20, 200), druck('2', 2, 100)]);
ok('a print from before the opening: the line begins with the print', !D.geoeffnet && D.von === Date.parse(vor(20)) && D.stationen.length === 2 && steigt(D), J(D));
ok('opened on the day of the first print', linie(rolle({ openedAt: vor(19.6) }), [druck('1', 20, 300)]).geoeffnet);
const notiz = 'Läuft gut\n13.12.2026: 40 g gebucht – Kalibrierung\n1.12.2026: 12.5 g gebucht – Test – zwei\n40 g gebucht – ohne Tag';
ok('bookings by hand are read from the notes', J(handbuchungen(notiz).map((b) => [new Date(b.t).getDate(), b.g, b.wofuer])) === J([[13, 40, 'Kalibrierung'], [1, 12.5, 'Test – zwei']]) && handbuchungen(undefined).length === 0, J(handbuchungen(notiz)));
ok('bookings by hand: entries and their lines in the notes count once, older lines too', J(handbuchungen(notiz, [{ at: '2026-12-13T09:00:00', grams: 40, note: 'Kalibrierung' }, { at: '2026-12-14T09:00:00', grams: 7 }, { at: 'kaputt', grams: 5 }]).map((b) => b.g)) === J([40, 7, 12.5]));
{ const e = { at: '2026-12-13T09:00:00', grams: 40, note: 'Kalibrirung' }, h = handbuchungen('13.12.2026: 40 g gebucht – Kalibrierung', [e]);
  ok('a word corrected in the notes: still one booking, with the corrected word', h.length === 1 && h[0].wofuer === 'Kalibrierung' && e.note === 'Kalibrirung', J(h));
  ok('two bookings of the same day and weight stay two', handbuchungen('13.12.2026: 40 g gebucht – A\n13.12.2026: 40 g gebucht – B', [{ ...e, note: 'B' }]).map((b) => b.wofuer).sort().join() === 'A,B'); }
{ const l = linie(rolle({ remainingGrams: 650, handBookings: [{ at: vor(5), grams: 50 }] }), [druck('1', 20, 300)]); ok('a booking without a note is a step at its own day, the heights before it stay', l.ohne === 0 && l.stationen[1].rest === 700 && l.stationen[2].zeichen === 'hand' && l.stationen[2].rest === 650, J(l)); }
const E = linie(rolle({ remainingGrams: 947.5, notes: notiz }));
ok('bookings alone draw a line', E.stationen.map((s) => s.zeichen).join() === 'offen,hand,hand' && E.ohne === 0 && E.stationen[2].wofuer === 'Kalibrierung' && heil(E), J(E));
const F = linie(rolle({ lastDriedAt: vor(15) }), [druck('1', 20, 200), druck('2', 10, 100)], [{ kind: 'trocknung', spoolId: 'a', done: true, doneAt: vor(15) }, { kind: 'trocknung', spoolId: 'a', done: true, doneAt: vor(30) }, { kind: 'trocknung', spoolId: 'a', done: false }, { kind: 'trocknung', spoolId: 'b', done: true, doneAt: vor(12) }]);
ok('dryings between the prints: each once, only of this spool', F.stationen.map((s) => s.zeichen).join() === 'offen,trocken,gut,trocken,gut' && F.stationen[3].rest === 800, J(F.stationen));
const G = linie(rolle({ remainingGrams: 420, lastDriedAt: vor(30) }), [druck('1', 20, 100)]);
ok('a drying on the slope stands on the slope, as a guess', G.stationen[1].etwa === true && G.stationen[1].rest < 1000 && G.stationen[1].rest > 520, J(G.stationen));
const H = linie(rolle({ remainingGrams: 0, emptiedAt: vor(3) }), [druck('1', 20, 600), druck('2', 5, 400)]);
ok('used up: the line ends with the day it was put away', H.bis === Date.parse(vor(3)) && H.stationen[2].rest === 0 && H.stationen[2].x < 100 && heil(H), J(H));
const I = linie(rolle({ remainingGrams: 900 }), [druck('1', 20, 600), druck('2', 5, 400)]);
ok('refilled or corrected upwards: never above full', I.stationen.every((s) => s.rest <= 1000) && I.anfang === 1000 && I.ohne === 0 && heil(I), J(I));
const K = linie(rolle({ remainingGrams: 200 }), Array.from({ length: 40 }, (_, i) => druck('n' + i, 1 + i * 0.05, 20)));
ok('40 prints in two days: all stand on the line, in order, apart, before today', K.stationen.length === 41 && steigt(K) && K.stationen.at(-1).x < 100 && K.stationen.slice(1).every((s, i) => i === 0 || s.x - K.stationen[i].x > 2.2) && heil(K), J(K.stationen.map((s) => s.x)));
ok('200 prints still draw', (() => { const l = linie(rolle({ remainingGrams: 0 }), Array.from({ length: 200 }, (_, i) => druck('n' + i, i / 10, 5))); return steigt(l) && heil(l) && l.stationen.at(-1).x < 100; })());
ok('a print without a date and broken dates do not break it', heil(linie(rolle({ openedAt: 'x', lastDriedAt: 'y' }), [druck('1', 1, 10, { finishedAt: undefined }), druck('2', 1, 10, { finishedAt: 'kaputt' })])));
ok('places: true to time where there is room', J(plaetze([10, 50, 90], 0, 100, 2)) === J([10, 50, 90]) && J(plaetze([], 0, 1, 2)) === '[]');
ok('the nearest mark, and today at the end', naechste(A, 48) === 1 && naechste(A, 99) === -1 && naechste(A, 0) === 0);
ok('arrow keys: back from today, forward to today, never past the beginning', schritt(A, -1, -1) === 2 && schritt(A, 2, 1) === -1 && schritt(A, 0, -1) === 0 && schritt(A, -1, 1) === -1);

// the three words under the line stand in one row and give way to each other: laid over it, the middle one covered "geöffnet 07.11.2026" on the phone
const css = (await import('node:fs')).readFileSync(new URL('../src/styles/runde/material.css', import.meta.url), 'utf8'), regel = (n) => css.slice(css.indexOf('\n' + n + ' {')).split('}')[0];
ok('the words under the line share a row', /display: flex/.test(regel('.rl-achse')) && /text-overflow: ellipsis/.test(regel('.rl-achse__mitte')) && !/absolute/.test(regel('.rl-achse__mitte')), regel('.rl-achse__mitte'));

console.log(bad ? `\n${bad} FAILED` : '\nall good');
process.exit(bad ? 1 : 0);
