// node scripts/geraeteform-test.mjs   the short way to a first printer and its AMS (src/lib/geraeteform.ts)
import { MODELLE, einzigerDrucker, geraetename, neuesAms } from '../src/lib/geraeteform.ts';
import { wartungsseite } from '../src/lib/wartung.ts';
let bad = 0; const ok = (name, good, info = '') => { if (!good) bad += 1; console.log(`${good ? 'OK  ' : 'FAIL'} ${name} ${good ? '' : info}`); };
ok('every model of the tiles finds the page of its maker, each its own', (() => { const u = MODELLE.map((m) => wartungsseite(m)?.url); return u.every(Boolean) && new Set(u).size === MODELLE.length; })());
ok('a name nobody else has', geraetename('P1S', []) === 'P1S' && geraetename('P1S', [{ id: 'a', name: 'p1s' }]) === 'P1S 2' && geraetename('P1S', [{ id: 'a', name: 'P1S' }, { id: 'b', name: 'P1S 2' }]) === 'P1S 3' && geraetename('P1S', [{ id: 'a', name: 'P1S' }], 'a') === 'P1S');
const p = (id) => ({ id, name: id, kind: 'drucker' });
ok('an AMS belongs to the only printer; with two it asks', einzigerDrucker([p('a'), { id: 'w', name: 'w', kind: 'werkzeug' }]) === 'a' && einzigerDrucker([p('a'), p('b')]) === undefined && einzigerDrucker([]) === undefined);
const a = neuesAms('x', [p('a')]);
ok('the AMS: four empty slots, connected, no made-up facts', a.parentId === 'a' && a.slots.length === 4 && a.slots.every((s) => !s.spoolId) && a.model === '' && !('wattage' in a) && neuesAms('x', [p('a'), p('b')]).parentId === undefined && neuesAms('x', [p('a'), p('b')], 'b').parentId === 'b');
console.log(bad ? `${bad} failed` : 'all passed'); process.exit(bad ? 1 : 0);
