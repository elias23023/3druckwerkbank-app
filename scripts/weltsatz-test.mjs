// node scripts/weltsatz-test.mjs   the facts under the names of the worlds (src/lib/weltsatz.ts).
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { archivSatz, projekteSatz } from '../src/lib/weltsatz.ts';
const p = (stage, progress, mehr = {}) => ({ stage, progress, ...mehr }), now = new Date(2026, 11, 31, 12), weg = (y) => p('Abgeschlossen', 100, { archivedAt: new Date(y, 5, 1).toISOString() });
assert.equal(projekteSatz([]), 'Hier wächst, was du baust. Eine Idee reicht für den Anfang.');
assert.equal(projekteSatz([p('Druck', 90), p('Druck', 20), p('Konstruktion', 10)]), 'Drei in Arbeit, eins fast fertig.');
assert.equal(projekteSatz([p('Druck', 40), p('Idee', 0), p('Idee', 0)]), 'Eins in Arbeit, zwei Ideen warten.');
assert.equal(projekteSatz([p('Druck', 100), p('Druck', 90)]), 'Zwei in Arbeit, eins ist fertig.');
assert.equal(projekteSatz([p('Idee', 0)]), 'Eine Idee wartet.');
assert.equal(projekteSatz([p('Druck', 40), p('Planung', 0), p('Idee', 0)]), 'Eins in Arbeit, eins geplant, eine Idee.', 'an idea is not planned');
assert.equal(projekteSatz([p('Planung', 0), p('Idee', 0), p('Idee', 0)]), 'Eins geplant, zwei Ideen.');
assert.equal(projekteSatz([weg(2026), p('Druck', 90, { deletedAt: 'x' }), p('Druck', 90, { isTemplate: true }), p('Druck', 50)]), 'Eins in Arbeit.', 'archived, deleted and templates do not count');
assert.equal(archivSatz([], now), 'Was fertig wird, bekommt hier seinen Platz.');
assert.equal(archivSatz([weg(2026)], now), 'Ein Projekt fertig, in diesem Jahr.');
assert.equal(archivSatz([weg(2026), weg(2026), weg(2025)], now), 'Drei Projekte fertig, zwei davon in diesem Jahr.');
assert.equal(archivSatz([weg(2025), weg(2025)], new Date(2027, 0, 1)), 'Zwei Projekte fertig, in diesem Jahr noch keins.');
assert.equal(archivSatz(Array.from({ length: 13 }, () => weg(2026)), now), '13 Projekte fertig, alle in diesem Jahr.');
// the slogans do not come back into the head of the world
assert.doesNotMatch(fs.readFileSync(new URL('../src/worlds/Projekte.tsx', import.meta.url), 'utf8'), /Schritt für Schritt/);
console.log('weltsatz ok');
