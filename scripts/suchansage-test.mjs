// node scripts/suchansage-test.mjs   what the search says about its list (src/lib/suchansage.ts), without a browser: the sentence a
// screen reader hears while typing and the line that tells the list was cut; and that CommandBar.tsx shows both, on the phone too.
import fs from 'node:fs';
const { suchansage, suchrest } = await import('../src/lib/suchansage.ts');
let bad = 0; const ok = (name, good, info = '') => { if (!good) bad += 1; console.log(`${good ? 'OK  ' : 'FAIL'} ${name} ${good ? '' : info}`); };
const sag = (q, treffer, mehr = 0, bereit = true) => suchansage({ bereit, q, treffer, mehr });

ok('no question: nothing is said (the suggestions are no hits)', sag('', 9) === '' && sag('   ', 9) === '', sag('', 9));
ok('the search is not loaded yet: nothing is said', sag('rolle', 0, 0, false) === '');
ok('nothing found', sag('xyz', 0) === 'Nichts gefunden.', sag('xyz', 0));
ok('one hit, seven hits: the word is the same in both', sag('a', 1) === '1 Treffer' && sag('a', 7) === '7 Treffer', `${sag('a', 1)} | ${sag('a', 7)}`);
ok('a list that was cut names how many more fit and what helps', sag('a', 14, 9) === '14 Treffer, 9 weitere: tippe genauer', sag('a', 14, 9));
ok('one more is „1 weiterer“', sag('a', 14, 1) === '14 Treffer, 1 weiterer: tippe genauer' && suchrest(1) === 'und 1 weiterer: tippe genauer', `${sag('a', 14, 1)} | ${suchrest(1)}`);
ok('the line under the list: only while something is left out', suchrest(0) === '' && suchrest(-1) === '' && suchrest(9) === 'und 9 weitere: tippe genauer', suchrest(9));

// ---- the bar shows it: a status outside the list, and the line without the condition "not on the phone" ----
const bar = fs.readFileSync(new URL('../src/ui/CommandBar.tsx', import.meta.url), 'utf8');
ok('CommandBar.tsx speaks the sentence in a status that always stands', /<span className="m-nur-sr" role="status">\{suchansage\(/.test(bar), 'no status with suchansage');
ok('the offer „Aufgabe anlegen“ is not counted as a hit', /treffer: hits\.filter\(\(h\) => h\.group !== 'Neu'\)\.length/.test(bar));
ok('the phone gets the line too: it stands in the list, the foot of keys stays on the desk', /mobile && rest \?/.test(bar) && /cmd__rest/.test(bar), 'no line for the phone');
ok('the file of the sentence imports nothing (it is loaded with the first file)', !/^\s*import\s/m.test(fs.readFileSync(new URL('../src/lib/suchansage.ts', import.meta.url), 'utf8')));

console.log(bad ? `\n${bad} failed` : '\nall passed'); process.exit(bad ? 1 : 0);
