// node scripts/format-quelle-test.mjs   the words for stored keys in src/lib/format.ts (sourceLabel, resultLabel), without a browser.
const { sourceLabel, resultLabel } = await import('../src/lib/format.ts');
let bad = 0; const ok = (name, good, info = '') => { if (!good) bad += 1; console.log(`${good ? 'OK  ' : 'FAIL'} ${name} ${good ? '' : info}`); };

ok('a measured value reads "Messung"', sourceLabel('messung') === 'Messung', sourceLabel('messung'));
ok('an estimate reads "Schätzung" (with ä, capital)', sourceLabel('schaetzung') === 'Schätzung', sourceLabel('schaetzung'));
ok('no source: nothing', sourceLabel(undefined) === '' && sourceLabel('') === '');
ok('a key nobody knows (foreign data) is shown as it is, never dropped', sourceLabel('zaehler') === 'zaehler');
ok('no raw key is its own label', ['messung', 'schaetzung'].every((k) => sourceLabel(k) !== k));
ok('resultLabel still answers (same file)', resultLabel('erfolg') === 'Erfolg' && resultLabel() === '');

console.log(bad ? `\n${bad} FAILED` : '\nall passed');
process.exit(bad ? 1 : 0);
