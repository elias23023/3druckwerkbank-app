// node scripts/zahl-test.mjs   number fields that hold text while someone types (src/lib/zahl.ts), without a browser.
const { zahl, zahlText, ordnen, ganz } = await import('../src/lib/zahl.ts');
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
console.log(bad ? `${bad} failed` : 'all passed'); process.exit(bad ? 1 : 0);
