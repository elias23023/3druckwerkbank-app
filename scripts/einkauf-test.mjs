// node scripts/einkauf-test.mjs   the order of the shopping list (src/lib/einkauf.ts), and that both shells draw it that way. Without a browser.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { einkaufsreihen, nachbar } from '../src/lib/einkauf.ts';

const ids = (l) => l.map((x) => x.id).join('');
const liste = [['a', 1], ['b', 0], ['c', 1], ['d', 0], ['e', 0]].map(([id, d]) => ({ id, done: !!d }));
const { offen, erledigt } = einkaufsreihen(liste);
assert.equal(ids(offen), 'bde', 'what is to buy, in the order it was written down');
assert.equal(ids(erledigt), 'ca', 'what is bought, the newest first');
assert.equal(ids(liste), 'abcde', 'the list of the store stays as it is');
assert.deepEqual(einkaufsreihen([]), { offen: [], erledigt: [] });
assert.deepEqual([nachbar(liste, 'b')?.id, nachbar(liste, 'e')?.id, nachbar(liste, 'a'), nachbar([{ id: 'x', done: false }], 'x')], ['d', 'd', undefined, undefined], 'the keyboard goes on with the next open row, from the last one back');
// 176 bought rows stood above the 4 open ones: no shell draws the raw list any more
for (const f of ['src/worlds/Material.tsx', 'src/mobile/Mobile.tsx']) {
  const s = fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
  assert.match(s, /<Einkaufszeilen shopping=\{shopping\}/, f); assert.doesNotMatch(s, /shopping\](\.sort\([^\n]*)?\.map\(|\{shopping\.map\(/, f);
}
assert.match(fs.readFileSync(new URL('../src/ui/Einkaufszeilen.tsx', import.meta.url), 'utf8'), /auf \? erledigt\.map\(zeile\) : \[\]/, 'the bought rows are built only while the fold is open');
console.log('einkauf-test: OK');
