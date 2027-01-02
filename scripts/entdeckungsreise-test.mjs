import assert from 'node:assert/strict';
import { reiseSchritt, stationen, stationsText } from '../src/lib/entdeckungsreise.ts';
import { ORDER } from '../src/scene/worldLayouts.ts';

assert.deepEqual(stationen.map(s => s.ziel), ['tag', 'ideen', ...ORDER, 'studio']);
assert.equal(new Set(stationen.map(s => s.titel)).size, stationen.length);
for (const [index, ort] of stationen.entries()) {
  assert.equal(reiseSchritt(index), index);
  assert(ort.titel.trim() && ort.text.trim() && ort.tipp.trim());
  assert.notEqual(ort.tipp, ort.text);
  assert(ort.text.length <= 116 && ort.tipp.length <= 116);
}

// A new workshop: the islands without anything of their own say what will stand there, and ask to open nothing.
const nichts = { devices: [], spools: [], projects: [] };
const voll = { devices: [{ kind: 'drucker' }], spools: [{}], projects: [{ archivedAt: '2026-12-01T10:00:00.000Z' }] };
const karg = stationen.filter(ort => ort.leer);
assert.deepEqual(karg.map(ort => ort.ziel), ['druck', 'material', 'archiv']);
for (const ort of stationen) {
  assert.equal(stationsText(ort, voll), ort, ort.ziel + ': a workshop that has it all hears the station itself');
  assert.equal(stationsText(ort, nichts), ort.leer ?? ort, ort.ziel);
  if (!ort.leer) continue;
  const { text, tipp } = ort.leer;
  assert(text.trim() && tipp.trim() && text !== tipp && text !== ort.text && tipp !== ort.tipp);
  assert(text.length <= 116 && tipp.length <= 116, ort.ziel + ': ' + text.length + ' ' + tipp.length);
  assert(!/\bÖffne\b|\bWähle\b|\bPrüfe\b/.test(text + ' ' + tipp), ort.ziel + ': nothing to open in an empty workshop');
  assert(/\.$/.test(text) && /\.$/.test(tipp) && !/[–—]/.test(text + tipp));
}
const nur = (ziel, w) => stationsText(stationen.find(ort => ort.ziel === ziel), { ...nichts, ...w });
const eigen = ziel => stationen.find(ort => ort.ziel === ziel);
// each island looks at its own things only
assert.equal(nur('druck', { devices: [{ kind: 'ams' }, { kind: 'werkzeug' }], spools: [{}] }), eigen('druck').leer, 'an AMS is no printer');
assert.equal(nur('druck', { devices: [{ kind: 'drucker' }] }), eigen('druck'));
assert.equal(nur('material', { devices: [{ kind: 'drucker' }] }), eigen('material').leer);
assert.equal(nur('material', { spools: [{}] }), eigen('material'));
assert.equal(nur('archiv', { projects: [{}, { archivedAt: '2026-12-01T10:00:00.000Z', deletedAt: '2026-12-02T10:00:00.000Z' }] }), eigen('archiv').leer, 'a running project and an archived one in the bin are no memory');
assert.equal(nur('archiv', { projects: [{ archivedAt: '2026-12-01T10:00:00.000Z' }] }), eigen('archiv'));
// the card of the tour reads its words through that choice, from the workshop on the screen, and never from the station directly
{
  const karte = (await import('node:fs')).readFileSync(new URL('../src/ui/Entdeckungsreise.tsx', import.meta.url), 'utf8');
  assert(/const \{ text, tipp: rat \} = useStore\(s => stationsText\(stationen\[index\], s\)\);/.test(karte), 'Entdeckungsreise.tsx: the words come from stationsText');
  assert(!/stationen\[[^\]]*\]\.(text|tipp)\b/.test(karte) && !/\{[^{}]*\b(text|tipp)\b[^{}]*\} = stationen\[/.test(karte), 'Entdeckungsreise.tsx: no words read past stationsText');
}
for (const eingabe of [-1, stationen.length, -2, Infinity, NaN, 1.5, '2', null]) {
  assert.equal(reiseSchritt(eingabe), null);
}
console.log('OK Entdeckungsreise, zwei Lieblingskarten, sechs Inseln und Designstudio, jede Station direkt erreichbar');
