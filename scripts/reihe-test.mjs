// Moving a waiting print: only past one it stands in line with (same printer, same spool), and the plan stands in the order of the clock (src/lib/reihe.ts).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { nachUhr, tauschpartner, verschoben } from '../src/lib/reihe.ts';

const job = (id, printerId, queueOrder, status = 'wartend') => ({ id, printerId, queueOrder, status });
const prints = [job('c', 'x1', 3), job('a', 'x1', 1), job('b', 'p1', 2), job('l', 'x1', 0, 'läuft'), job('d', 'p1', 4)];
const folge = (m) => [...m].sort((x, y) => x[1] - y[1]).map((x) => x[0]);

assert.equal(tauschpartner(prints, 'c', -1).id, 'a', 'past the other printer: the neighbour is the one before it on its own');
assert.deepEqual(folge(verschoben(prints, 'c', -1)), ['c', 'a', 'b', 'd'], 'one tap, and it starts before the other one; the other printer keeps its order');
assert.equal(tauschpartner(prints, 'a', -1), undefined, 'the first one of its printer (the running print is none to change with)');
assert.equal(verschoben(prints, 'd', 1), undefined);
assert.equal(verschoben(prints, 'l', 1), undefined, 'only what waits can be moved');
assert.deepEqual(folge(verschoben([job('a', 'x1', 0), job('b', 'p1', 0), job('c', 'x1', 0)], 'a', 1)), ['b', 'c', 'a'], 'the same number twice (two devices met): moved all the same');

assert.equal(tauschpartner([{ ...job('a', 'x1', 0), spoolId: 'rot' }, { ...job('b', 'p1', 1), spoolId: 'rot' }], 'b', -1).id, 'a', 'two printers that wait for one spool: who comes first counts');
// c goes before a; b waits for the spool of a and must stay behind it (a mere swap put b before a)
assert.deepEqual(folge(verschoben([{ ...job('a', 'x1', 0), spoolId: 'rot' }, { ...job('b', 'p1', 1), spoolId: 'rot' }, { ...job('c', 'x1', 2), spoolId: 'blau' }], 'c', -1)), ['c', 'a', 'b'], 'the ones between keep their order');

const f = (id, start) => ({ id, ...(start === undefined ? {} : { window: { start } }) });
assert.deepEqual(nachUhr([f('a', 90), f('b'), f('c', 10), f('d', 90), f('e')]).map((x) => x.id), ['c', 'a', 'd', 'b', 'e']);

const lies = (x) => readFileSync(new URL(`../src/${x}`, import.meta.url), 'utf8');
assert.match(lies('store.ts'), /movePrint: [^\n]*[\s\S]{0,200}verschoben\(/);
assert.match(lies('ui/Druckplan.tsx'), /nachUhr\(/);
console.log('OK Reihe · verschieben nur, wo es etwas ändert, der Plan nach der Uhr');
