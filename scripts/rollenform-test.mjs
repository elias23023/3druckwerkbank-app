// node scripts/rollenform-test.mjs   drying profiles by material and the name of a spool without a name (src/lib/rollenform.ts),
// without a browser. The list below is today's DRYING_PROFILES (src/types.ts); the test must not depend on its values.
const { materialfamilie, trockenprofile, farbwort, rollenname } = await import('../src/lib/rollenform.ts');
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
console.log(bad ? `${bad} failed` : 'all passed'); process.exit(bad ? 1 : 0);
