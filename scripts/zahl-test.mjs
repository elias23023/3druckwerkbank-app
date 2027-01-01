// node scripts/zahl-test.mjs   number fields that hold text while someone types (src/lib/zahl.ts), without a browser.
const { zahl, zahlText, ordnen, ganz, dauer, dauerText, zuLang } = await import('../src/lib/zahl.ts');
let bad = 0; const ok = (name, good, info = '') => { if (!good) bad += 1; console.log(`${good ? 'OK  ' : 'FAIL'} ${name} ${good ? '' : info}`); };
const J = (x) => JSON.stringify(x);

ok('whole numbers and decimals', zahl('45') === 45 && zahl('4.5') === 4.5 && zahl('.5') === 0.5 && zahl('7.') === 7 && zahl('-3') === -3);
ok('a decimal comma counts', zahl('4,5') === 4.5 && zahl('1 250') === 1250);
ok('leading zeros do not make another number', zahl('045') === 45 && zahl('0') === 0 && zahl('000') === 0);
ok('an empty field is no number (never 0)', zahl('') === undefined && zahl('   ') === undefined);
ok('what is no number is no number', [zahl('abc'), zahl('4e'), zahl('1.2.3'), zahl('-'), zahl('1,2,3'), zahl(null), zahl(undefined), zahl({}), zahl('Infinity'), zahl('NaN')].every((x) => x === undefined));
ok('numbers pass, broken numbers do not', zahl(12) === 12 && zahl(0) === 0 && zahl(NaN) === undefined && zahl(Infinity) === undefined);

ok('a number as field text', zahlText(45) === '45' && zahlText(4.5) === '4.5' && zahlText(0) === '0');
ok('no number is an empty field', zahlText(undefined) === '' && zahlText(null) === '' && zahlText(NaN) === '');
ok('text and number agree both ways', [0, 1, 45, 4.5, 1250, 12.3].every((n) => zahl(zahlText(n)) === n));

ok('leaving the field tidies "045"', ordnen('045') === '45' && ordnen('4,50') === '4.5' && ordnen(' 90 ') === '90', J([ordnen('045'), ordnen('4,50'), ordnen(' 90 ')]));
ok('an emptied field stays empty when left', ordnen('') === '');
ok('unreadable text is left alone', ordnen('abc') === 'abc');

ok('whole numbers for saving', ganz('90') === 90 && ganz('89.6') === 90 && ganz('0.4', 1) === 1 && ganz('-5') === 0 && ganz('20', 1, 16) === 16);
ok('nothing typed, nothing saved', ganz('') === undefined && ganz('x', 1) === undefined);

// how long a print takes, the way it is typed or read off the slicer
for (const [t, m] of [['3h24', 204], ['3:24', 204], ['204', 204], ['3 h 24 min', 204], ['3h 24m', 204], ['1,5 h', 90], ['1.5h', 90], ['2 h', 120], ['45 min', 45], ['1d 2h', 1560], ['0:45', 45], ['3 24', 204], ['3.24', 204], ['1,5', 90], ['1.5', 90], ['1.75', 105], ['3 h, 24 min', 204], ['3 h und 24 min', 204], ['3½ h', 210], ['½ h', 30], ['3 1/2 h', 210], ['ca. 3 h', 180], ['3:24 Std', 204]]) ok(`"${t}" is ${m} minutes`, dauer(t) === m, String(dauer(t)));
// seconds alone, as a slicer writes a print of under a minute ("45s" read as 4 minutes and 5 seconds once); never less than a minute
for (const [t, m] of [['45s', 1], ['59s', 1], ['90s', 2], ['90 s', 2], ['30 sek', 1], ['3600s', 60], ['2h15s', 120], ['1h 30s', 61], ['1m 45s', 2], ['3h 24m 12s', 204], ['1d2h5', 1565], ['3std.24', 204], ['24min.', 24]]) ok(`"${t}" is ${m} minutes`, dauer(t) === m, String(dauer(t)));
for (const t of ['', '  ', 'abc', '-5', '3:99', '1.234', '3 240', '24m12', '3 h 24 12 s']) ok(`"${t}" is no duration`, dauer(t) === undefined, String(dauer(t)));
ok('no duration leaves the calendar: more than 30 days is "too long", whatever was pasted', [43_201, 1e12, 1e300, Infinity].every((n) => zuLang(dauer(n))) && zuLang(dauer('99999999999999')) && zuLang(dauer('31 d')) && !zuLang(dauer('30 d')));
ok('and back into the field', J([204, 45, 120, 1560].map(dauerText)) === J(['3 h 24 min', '45 min', '2 h', '26 h']) && [1, 59, 60, 61, 204, 2880].every((n) => dauer(dauerText(n)) === n), J([204, 45, 120, 1560].map(dauerText)));
console.log(bad ? `${bad} failed` : 'all passed'); process.exit(bad ? 1 : 0);
