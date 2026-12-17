import assert from 'node:assert/strict';
import { reiseSchritt, stationen } from '../src/lib/entdeckungsreise.ts';
import { ORDER } from '../src/scene/worldLayouts.ts';

assert.deepEqual(stationen.map(s => s.ziel), ['tag', 'ideen', ...ORDER, 'studio']);
assert.equal(new Set(stationen.map(s => s.titel)).size, stationen.length);
for (const [index, ort] of stationen.entries()) {
  assert.equal(reiseSchritt(index), index);
  assert(ort.titel.trim() && ort.text.trim() && ort.tipp.trim());
  assert.notEqual(ort.tipp, ort.text);
  assert(ort.text.length <= 116 && ort.tipp.length <= 116);
}
for (const eingabe of [-1, stationen.length, -2, Infinity, NaN, 1.5, '2', null]) {
  assert.equal(reiseSchritt(eingabe), null);
}
console.log('OK Entdeckungsreise, zwei Lieblingskarten, sechs Inseln und Designstudio, jede Station direkt erreichbar');
