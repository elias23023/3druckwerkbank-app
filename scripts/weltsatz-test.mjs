// node scripts/weltsatz-test.mjs   the facts under the names of the worlds (src/lib/weltsatz.ts).
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { archivSatz, fertigWann, projekteSatz } from '../src/lib/weltsatz.ts';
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
// the year has just turned: the archive tells of the full year behind it, not of the empty one ahead
{ const neujahr = new Date(2027, 0, 1, 9), viele = (n, y) => Array.from({ length: n }, () => weg(y));
  assert.equal(archivSatz([...viele(15, 2026), weg(2025)], neujahr), '16 Projekte fertig, 15 davon im letzten Jahr.');
  assert.equal(archivSatz([weg(2026), weg(2026), weg(2025)], neujahr), 'Drei Projekte fertig, zwei davon im letzten Jahr.');
  assert.equal(archivSatz(viele(3, 2026), neujahr), 'Drei Projekte fertig, alle im letzten Jahr.');
  assert.equal(archivSatz([weg(2026)], neujahr), 'Ein Projekt fertig, im letzten Jahr.');
  assert.equal(archivSatz([...viele(3, 2026), weg(2027)], new Date(2027, 0, 20)), 'Vier Projekte fertig, eins davon in diesem Jahr.', 'the first one of the new year takes the word back');
  assert.equal(archivSatz([weg(2026), p('Abgeschlossen', 100, { archivedAt: weg(2026).archivedAt, deletedAt: 'x' })], neujahr), 'Ein Projekt fertig, im letzten Jahr.', 'a deleted one does not count');
  // the year is the one of the clock on the wall: closed at 00:30 on 1 January (in Vienna still 31 December in world time) is this year, 23:30 the last
  const um = (...x) => p('Abgeschlossen', 100, { archivedAt: new Date(...x).toISOString() });
  assert.equal(archivSatz([um(2027, 0, 1, 0, 30), um(2026, 11, 31, 23, 30)], neujahr), 'Zwei Projekte fertig, eins davon in diesem Jahr.');
  assert.equal(archivSatz([um(2026, 11, 31, 23, 30)], new Date(2027, 0, 1, 0, 10)), 'Ein Projekt fertig, im letzten Jahr.');
  assert.equal(archivSatz([um(2026, 11, 31, 23, 30)], new Date(2026, 11, 31, 23, 50)), 'Ein Projekt fertig, in diesem Jahr.');
  assert.equal(fertigWann([weg(2026).archivedAt, weg(2026).archivedAt, weg(2025).archivedAt], neujahr, String), '2 davon im letzten Jahr', 'the search writes figures');
  assert.equal(fertigWann(['kein Datum'], neujahr), 'in diesem Jahr noch keins', 'a date that cannot be read is no year'); }
assert.equal(archivSatz(Array.from({ length: 13 }, () => weg(2026)), now), '13 Projekte fertig, alle in diesem Jahr.');
// the slogans do not come back into the head of the world
assert.doesNotMatch(fs.readFileSync(new URL('../src/worlds/Projekte.tsx', import.meta.url), 'utf8'), /Schritt für Schritt/);
console.log('weltsatz ok');
