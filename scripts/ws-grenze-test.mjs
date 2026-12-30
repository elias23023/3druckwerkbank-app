// How much one workshop holds (server/workshops.js: `overLimit`, `LIMITS`), and that years of real work stay far below it: plain
// node, no database. The route around it: scripts/ws-api.mjs.  node scripts/ws-grenze-test.mjs
import assert from 'node:assert/strict'; import { LIMITS, overLimit } from '../server/workshops.js'; import { grosseWerkstatt } from './daten-gross.mjs';
let n = 0; const ok = (was) => { n++; console.log('OK  ' + was); };
const max = { entries: 10, rows: 20, bytes: 1000 }; const op = (id, value, coll = 'tasks') => ({ coll, id, value }); const v = (l = 1) => ({ t: 'x'.repeat(l) });
assert.equal(overLimit({ entries: 9, rows: 9, bytes: 0 }, [op('a', v())], new Map(), max), null); assert.equal(overLimit({ entries: 9, rows: 9, bytes: 0 }, [op('a', v()), op('b', v())], new Map(), max).id, 'b'); ok('the first entry too many is named, the last free place is taken');
assert.equal(overLimit({ entries: 50, rows: 50, bytes: 0 }, [op('a', v()), op('b', null)], new Map([['tasks/a', 9], ['tasks/b', 9]]), max), null); ok('a workshop over the limit can be changed and tidied up');
assert.equal(overLimit({ entries: 10, rows: 10, bytes: 0 }, [op('b', null), op('a', v())], new Map([['tasks/b', 9]]), max), null); assert.equal(overLimit({ entries: 10, rows: 10, bytes: 0 }, [op('a', v()), op('b', null)], new Map([['tasks/b', 9]]), max)?.id, 'a'); ok('deleting makes room for what follows');
assert.equal(overLimit({ entries: 10, rows: 12, bytes: 0 }, [op('a', v())], new Map([['tasks/a', null]]), max)?.id, 'a'); assert.equal(overLimit({ entries: 1, rows: 20, bytes: 0 }, [op('a', v())], new Map(), max)?.id, 'a'); assert.equal(overLimit({ entries: 1, rows: 20, bytes: 0 }, [op('a', v())], new Map([['tasks/a', null]]), max), null); ok('bringing back a deleted entry counts, its empty row is used again');
assert.equal(overLimit({ entries: 1, rows: 1, bytes: 990 }, [op('a', v(100))], new Map(), max)?.id, 'a'); assert.equal(overLimit({ entries: 1, rows: 1, bytes: 1200 }, [op('a', v(100))], new Map([['tasks/a', 500]]), max), null); assert.equal(overLimit({ entries: 1, rows: 1, bytes: 990 }, [op('a', v(100))], new Map([['tasks/a', 50]]), max)?.id, 'a'); ok('size: growing over the limit is refused, shrinking never');
assert.equal(overLimit({ entries: 10, rows: 20, bytes: 1000 }, [op('u1', v(100), 'settings')], new Map(), max), null); ok('the own settings always fit');
assert.equal(overLimit({ entries: 9, rows: 9, bytes: 0 }, [op('a', v()), op('a', v(2))], new Map(), max), null); ok('the same entry twice counts once');
assert.equal(overLimit({ entries: 5, rows: 19, bytes: 0 }, [op('nie1', null), op('nie2', null), op('a', v())], new Map(), max), null); assert.equal(overLimit({ entries: 5, rows: 19, bytes: 0 }, [op('a', v()), op('a', null), op('b', v())], new Map(), max)?.id, 'b'); ok('deleting what never was takes no row');
if (!process.env.WB_MAX_ENTRIES) for (const jahre of [1, 3, 6]) {
  const w = grosseWerkstatt({ jahre, jetzt: Date.parse('2026-12-30T12:00:00Z') }); const l = ['projects', 'devices', 'spools', 'tasks', 'prints', 'reports', 'appointments', 'shopping', 'energy'].flatMap((k) => w[k] ?? []); const bytes = l.reduce((a, x) => a + Buffer.byteLength(JSON.stringify(x)), 0);
  assert.ok(l.length * 8 < LIMITS.entries && bytes * 8 < LIMITS.bytes); ok(`${jahre} busy year(s): ${l.length} entries, ${(bytes / 1048576).toFixed(1)} MB, the limit is ${Math.floor(LIMITS.entries / l.length)} times (size: ${Math.floor(LIMITS.bytes / bytes)} times) as much`);
}
console.log(`${n} passed`);
