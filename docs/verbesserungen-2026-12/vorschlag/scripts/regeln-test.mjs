// Vorschlag für <repo>/scripts/regeln-test.mjs  (läuft mit  node scripts/regeln-test.mjs , ohne neues Paket, wie rollen-test.mjs)
// Erster Test für die Regeln, die Browser und Server teilen: Was der Browser als Beispiel-Werkstatt anlegt, muss der Server annehmen.
// Sobald normalizeState in einer eigenen Datei ohne Store liegt (z. B. src/lib/normalize.ts), kommen hier die schiefen Eingaben dazu:
// normalizeState(schief) -> jeder Eintrag durch checkItem -> kein Fehler.
import { makeSeed, makeEmptySeed } from '../src/seed.ts';
import { checkItem, COLLECTIONS, IMAGE_DATA as SERVER_BILD } from '../server/workshops.js';
import { readFileSync } from 'node:fs';

let ok = 0, bad = 0; const say = (name, cond, info = '') => { if (cond) ok++; else bad++; console.log(`${cond ? 'OK  ' : 'FAIL'} ${name}${cond ? '' : ' ' + info}`); };
const fail = (status, text) => { throw new Error(`${status} ${text}`); };

for (const [name, seed] of [['Beispiel-Werkstatt', makeSeed()], ['leere Werkstatt', makeEmptySeed()]]) {
  let n = 0; const refused = [];
  for (const coll of COLLECTIONS) { if (coll === 'settings') continue; for (const it of seed[coll] ?? []) { n++; try { checkItem(coll, it.id, it, fail); } catch (e) { refused.push(`${coll}/${it.id}: ${e.message}`); } } }
  say(`${name}: der Server nimmt alle ${n} Einträge an`, refused.length === 0, refused.slice(0, 3).join(' | '));
  say(`${name}: jede Liste des Stands ist eine Liste, die der Server kennt`, Object.keys(seed).filter((k) => Array.isArray(seed[k])).every((k) => COLLECTIONS.includes(k)), Object.keys(seed).filter((k) => Array.isArray(seed[k]) && !COLLECTIONS.includes(k)).join(', '));
}
// die Bildregel steht an zwei Stellen: beide müssen dasselbe annehmen und ablehnen
const store = readFileSync(new URL('../src/store.ts', import.meta.url), 'utf8'); const browserBild = eval(/const IMAGE_DATA = (\/.*?\/[a-z]*);/.exec(store)[1]);
const proben = { 'sauberes PNG': 'data:image/png;base64,iVBORw0KGgo=', 'Zeilenumbruch im Bild': 'data:image/png;base64,iVBO\nRw0KGgo=', 'SVG': 'data:image/svg+xml;base64,PHN2Zz4=', 'fremde Adresse': 'https://example.org/x.png' };
for (const [name, v] of Object.entries(proben)) say(`Bildregel gleich in Browser und Server: ${name}`, browserBild.test(v) === SERVER_BILD.test(v), `Browser ${browserBild.test(v)}, Server ${SERVER_BILD.test(v)}`);
console.log(`\n${ok} OK, ${bad} FAIL`); process.exit(bad ? 1 : 0);
