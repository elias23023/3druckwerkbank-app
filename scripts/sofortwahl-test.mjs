// A dropdown that saves at once: a pick counts, a walk with the arrow keys counts once (src/lib/sofortwahl.ts). No browser.
import assert from 'node:assert/strict';
import { globSync, readFileSync } from 'node:fs';
import { zug } from '../src/lib/sofortwahl.ts';

const spiel = (steht, ...zuege) => { let w = {}; const fest = []; for (const z of zuege) { const r = zug(w, z, steht); w = r.w; if (r.fest !== undefined) { fest.push(r.fest); steht = r.fest; } } return { fest, w }; };
const taste = (key) => ({ art: 'taste', key }), los = { art: 'los' }, weg = { art: 'weg' }, wechsel = (wert) => ({ art: 'wechsel', wert });
const pfeil = (wert) => [taste('ArrowDown'), wechsel(wert), los];

assert.deepEqual(spiel('a', los, wechsel('c')).fest, ['c'], 'the mouse: at once');
assert.deepEqual(spiel('a', wechsel('c')).fest, ['c'], 'a list of the phone: at once');
assert.deepEqual(spiel('a', ...pfeil('b'), ...pfeil('c'), ...pfeil('d')).fest, [], 'walking writes nothing');
assert.deepEqual(spiel('a', ...pfeil('b'), ...pfeil('c'), ...pfeil('d'), weg).fest, ['d'], '... leaving the field does, once');
assert.deepEqual(spiel('a', ...pfeil('b'), taste('Enter'), los, weg).fest, ['b'], '... or Enter, once');
assert.deepEqual(spiel('a', ...pfeil('b'), taste('Escape'), los, weg).fest, [], 'Escape takes it back');
assert.deepEqual(spiel('a', ...pfeil('b'), ...pfeil('a'), weg).fest, [], 'back where it was: nothing to save');
assert.deepEqual(spiel('a', taste(' '), los, taste('Enter'), wechsel('c'), los).fest, ['c'], 'the opened list, chosen with Enter');
assert.deepEqual(spiel('a', taste('Tab'), weg).fest, [], 'passing by');

// The places that write at once use it, and the ones that ask have a button beside the list.
const lies = (f) => readFileSync(new URL(`../src/${f}`, import.meta.url), 'utf8');
for (const f of ['worlds/ProjektInnen.tsx', 'mobile/MProjekt.tsx', 'ui/Werkstatt.tsx', 'ui/Druckplan.tsx', 'forms/ProjektDetail.tsx', 'forms/GeraetForm.tsx', 'forms/ProjektForm.tsx', 'forms/SpuleForm.tsx', 'ui/About.tsx']) assert.match(lies(f), /<Sofortwahl /, f);
for (const f of ['worlds/ProjektInnen.tsx', 'mobile/MProjekt.tsx', 'ui/Projektweg.tsx']) { assert.match(lies(f), /waehleStation\(/, f); assert.doesNotMatch(lies(f), /setStage\(/, f); }
// (a bare select may choose, filter or fill a form; one that calls the store writes with every arrow key. `value=""`: it acts and falls back, so the second entry was never reached)
for (const f of globSync('**/*.tsx', { cwd: new URL('../src', import.meta.url) })) for (const m of lies(f).matchAll(/<select\b.*/g)) { const kopf = m[0].split('<option')[0]; assert.doesNotMatch(kopf, /onChange=\{\(?e\w*\)? => (\{ )?(s|st|a|useStore\.getState\(\))\.\w+\(/, `${f}: saves with every arrow key`); assert.doesNotMatch(kopf, /value=""/, `${f}: takes the first entry with the first arrow key`); }
for (const f of ['ui/Druckfrage.tsx', 'forms/EingangBogen.tsx']) assert.doesNotMatch(lies(f), /onChange=\{\(e\) => \{ if \(e\.target\.value\)/, `${f}: the first arrow key would save`);
console.log('OK Sofortwahl · Auswählen zählt sofort, Durchblättern einmal, „Abgeschlossen“ öffnet den Bogen');
