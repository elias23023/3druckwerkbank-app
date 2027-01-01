// node scripts/rollenform-test.mjs   drying profiles by material and the name of a spool without a name (src/lib/rollenform.ts),
// without a browser. The list below is today's DRYING_PROFILES (src/types.ts); the test must not depend on its values.
const { materialfamilie, trockenprofile, farbwort, rollenname, buchungsstand, rolleLeer, FARBKACHELN, farbeAusWort, rollenvorschlag, marken, eigenerName, gewichtGrund, rollengewicht } = await import('../src/lib/rollenform.ts');
import fs from 'node:fs';
let bad = 0; const ok = (name, good, info = '') => { if (!good) bad += 1; console.log(`${good ? 'OK  ' : 'FAIL'} ${name} ${good ? '' : info}`); };
const J = (x) => JSON.stringify(x);
const P = ['PLA Basic', 'PLA Matte', 'PLA-CF', 'PETG Basic', 'PETG HF', 'PETG Matte', 'PETG-CF', 'TPU for AMS', 'Support For PLA/PETG'].map((name) => ({ name }));
const namen = (m) => trockenprofile(m, P).map((p) => p.name);

ok('the family is the first word', materialfamilie('PETG-CF') === 'PETG' && materialfamilie('pla+') === 'PLA' && materialfamilie(' TPU 95A') === 'TPU' && materialfamilie('') === '');
ok('PLA gets the PLA profiles, the first as the suggestion', J(namen('PLA')) === J(['PLA Basic', 'PLA Matte', 'PLA-CF']), J(namen('PLA')));
ok('PETG gets the PETG profiles', J(namen('PETG')) === J(['PETG Basic', 'PETG HF', 'PETG Matte', 'PETG-CF']), J(namen('PETG')));
ok('a material named like a profile gets that one first', namen('PETG HF')[0] === 'PETG HF' && namen('pla-cf')[0] === 'PLA-CF' && namen('PETG HF').length === 4, J(namen('PETG HF')));
ok('TPU', J(namen('TPU')) === J(['TPU for AMS']) && J(namen('TPU 95A')) === J(['TPU for AMS']));
ok('ABS and ASA get no profile (never one for PLA)', namen('ABS').length === 0 && namen('ASA').length === 0, J([namen('ABS'), namen('ASA')]));
ok('PA and PC get none either: PA is not PLA', namen('PA').length === 0 && namen('PC').length === 0 && namen('PA-CF').length === 0);
ok('no material, no profile', namen('').length === 0 && namen('   ').length === 0);
ok('an empty list of profiles', trockenprofile('PLA', []).length === 0);
ok('the given objects come back untouched', trockenprofile('PLA', P)[0] === P[0]);

ok('colour words', farbwort('#4a90d9') === 'Blau' && farbwort('#000000') === 'Schwarz' && farbwort('#FFFFFF') === 'Weiß' && farbwort('#888888') === 'Grau', J(['#4a90d9', '#000000', '#FFFFFF', '#888888'].map(farbwort)));
ok('the manufacturer colours of the app', J(['#FFD00B', '#F75403', '#00AE42', '#EB3A3A', '#002E96', '#DFD1A7', '#7248BD', '#789D4A', '#489FDF', '#F7F3F0'].map(farbwort)) === J(['Gelb', 'Orange', 'Grün', 'Rot', 'Blau', 'Beige', 'Violett', 'Grün', 'Blau', 'Weiß']), J(['#FFD00B', '#F75403', '#00AE42', '#EB3A3A', '#002E96', '#DFD1A7', '#7248BD', '#789D4A', '#489FDF', '#F7F3F0'].map(farbwort)));
ok('short values and no hash', farbwort('#f00') === 'Rot' && farbwort('00ff00') === 'Grün');
ok('brown, turquoise, pink', farbwort('#6b3e1e') === 'Braun' && farbwort('#1fb5b5') === 'Türkis' && farbwort('#e0489a') === 'Pink', J(['#6b3e1e', '#1fb5b5', '#e0489a'].map(farbwort)));
ok('what is no colour has no word', farbwort('') === '' && farbwort('blau') === '' && farbwort('#12') === '' && farbwort(undefined) === '');

ok('a new spool without a name: material and colour', rollenname('PLA', '', '#4a90d9') === 'PLA Blau');
ok('the typed colour name wins', rollenname('PETG', 'Eisblau', '#000000') === 'PETG Eisblau');
ok('a colour name that starts with the material stands alone', rollenname('PETG', 'PETG HF Yellow', '#FFD00B') === 'PETG HF Yellow');
ok('a colour name that only begins with the same letters keeps the material', rollenname('PLA', 'Platin', '#cccccc') === 'PLA Platin' && rollenname('PLA', 'PLA+ Rot', '#ff0000') === 'PLA+ Rot' && rollenname('PLA', 'PLA-CF Schwarz', '#000000') === 'PLA-CF Schwarz');
ok('no colour: the material alone; nothing at all: "Rolle"', rollenname('ABS', '', 'x') === 'ABS' && rollenname('', '', '') === 'Rolle' && rollenname(' ', ' ', '#fff') === 'Weiß');

// (Runde 3) booking by hand reckons with the grams the sheet shows
ok('a rest of 89,5 g reads 90 g, and 90 can be booked', J(buchungsstand(89.5, 90)) === J({ rest: 90, zuViel: false, buchbar: true }));
ok('91 from 89,5 g is too much, and the reason names 90', J(buchungsstand(89.5, 91)) === J({ rest: 90, zuViel: true, buchbar: false }));
ok('whole grams as before: 90 of 90 goes, 500 of 90 does not, 0 and nothing are no booking', buchungsstand(90, 90).buchbar && buchungsstand(90, 500).zuViel && !buchungsstand(90, 0).buchbar && !buchungsstand(90, undefined).buchbar && !buchungsstand(90, undefined).zuViel);
ok('a decimal entry within the shown rest goes', buchungsstand(89.5, 12.5).buchbar && buchungsstand(89.5, 90.4).buchbar && buchungsstand(89.5, 90.5).zuViel);
ok('0,4 g is an empty spool: nothing to book, rest 0', J(buchungsstand(0.4, 1)) === J({ rest: 0, zuViel: true, buchbar: false }) && rolleLeer(0.4) && rolleLeer(0) && rolleLeer(undefined) && !rolleLeer(0.5) && !rolleLeer(89.5));
// a new spool with few taps
ok('twelve tiles, and the drawn colour of each reads as its own word (the clear one as white)', FARBKACHELN.length === 12 && FARBKACHELN.every((f) => farbwort(f.hex) === (f.wort === 'Transparent' ? 'Weiß' : f.wort)), J(FARBKACHELN.map((f) => [f.wort, farbwort(f.hex)])));
ok('a typed colour word gives its value: "Schwarz" is not drawn blue', farbwort(farbeAusWort('Schwarz')) === 'Schwarz' && farbeAusWort('PLA Schwarz') === farbeAusWort('schwarz') && farbeAusWort('Matt Weiß') === farbeAusWort('weiss') && FARBKACHELN.every((f) => farbeAusWort(f.wort) === f.hex), J(FARBKACHELN.map((f) => [f.wort, farbeAusWort(f.wort)])));
ok('compound and shaded words', farbwort(farbeAusWort('Eisblau')) === 'Blau' && farbeAusWort('Eisblau') !== farbeAusWort('Blau') && farbwort(farbeAusWort('dunkelgrün')) === 'Grün' && farbeAusWort('Hellblau') > farbeAusWort('Blau') && farbeAusWort('Blau-Grün') === farbeAusWort('Grün'), J([farbeAusWort('Eisblau'), farbeAusWort('dunkelgrün'), farbeAusWort('Hellblau')]));
ok('a name without a colour gives none', farbeAusWort('Galaxy') === '' && farbeAusWort('') === '' && farbeAusWort(undefined) === '' && farbeAusWort('#3') === '');
const sp = (id, label, x = {}) => ({ id, label, material: 'PETG', brand: 'Extrudr', price: 24.9, initialGrams: 750, ...x });
ok('the next spool is like the one before; the first one is a kilo of PLA', J(rollenvorschlag([sp('a', 'x', { material: 'ABS' }), sp('b', 'y')])) === J({ material: 'PETG', brand: 'Extrudr', price: 24.9, initialGrams: 750 }) && rollenvorschlag([]).material === 'PLA' && rollenvorschlag([]).initialGrams === 1000 && rollenvorschlag([]).price === undefined);
ok('another material: maker and price of the last spool of THAT material, never of another one', J(rollenvorschlag([sp('a', 'x', { material: 'TPU', brand: 'SUNLU', price: 31.9, initialGrams: 500 }), sp('b', 'y')], 'tpu ')) === J({ material: 'TPU', brand: 'SUNLU', price: 31.9, initialGrams: 500 }) && J(rollenvorschlag([sp('b', 'y')], 'PLA')) === J({ material: 'PLA', brand: '', price: undefined, initialGrams: 1000 }), J(rollenvorschlag([sp('b', 'y')], 'PLA')));
ok('the makers of the workshop, the most used first, none twice', J(marken([sp('a', ''), sp('b', '', { brand: 'eSUN' }), sp('c', '', { brand: 'eSUN ' }), sp('d', '', { brand: '' })])) === J(['eSUN', 'Extrudr']));
ok('two black spools are told apart by their names', eigenerName('PLA Schwarz', []) === 'PLA Schwarz' && eigenerName('PLA Schwarz', [sp('a', 'PLA Schwarz')]) === 'PLA Schwarz #2' && eigenerName('PLA Schwarz', [sp('a', 'pla schwarz'), sp('b', 'PLA Schwarz #2')]) === 'PLA Schwarz #3' && eigenerName('PLA Schwarz', [sp('a', 'PLA Schwarz')], 'a') === 'PLA Schwarz');
// the weight of a new spool is never made up: an emptied field ("Gewicht neu") is asked for, it does not become a kilo
ok('an empty or zero weight is missing, and says so', [0, undefined, '', NaN, -5, 0.4].every((g) => gewichtGrund(g) === 'Gewicht neu fehlt') && gewichtGrund(1000) === '' && gewichtGrund(1) === '' && gewichtGrund(250.5) === '');
ok('without a weight nothing is saved, never 1000 g', [0, undefined, NaN].every((g) => rollengewicht(g, 200) === undefined));
ok('with a weight: the rest never above it, never below 0, an empty rest is 0', J(rollengewicht(750, 200)) === J({ initialGrams: 750, remainingGrams: 200 }) && J(rollengewicht(750, 900)) === J({ initialGrams: 750, remainingGrams: 750 }) && J(rollengewicht(750, -3)) === J({ initialGrams: 750, remainingGrams: 0 }) && J(rollengewicht(750, undefined)) === J({ initialGrams: 750, remainingGrams: 0 }));
{ const form = fs.readFileSync(new URL('../src/forms/SpuleForm.tsx', import.meta.url), 'utf8');
  ok('the form saves weights only through rollengewicht, and both of its buttons know the reason', !/\|\|\s*1000/.test(form) && !/initialGrams:\s*(initial|Math\.)/.test(form) && (form.match(/rollengewicht\(/g) ?? []).length === 2 && (form.match(/gewichtGrund\(/g) ?? []).length >= 2); }
console.log(bad ? `${bad} failed` : 'all passed'); process.exit(bad ? 1 : 0);
