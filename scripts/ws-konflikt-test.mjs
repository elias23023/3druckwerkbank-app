// Test of the decision "two people, one entry" (server/workshops.js: `sift`, `sameJson`): plain node, no database, no server.
// What the route does around it (lock, transaction, live channel, `by` in the entries) is tested by scripts/ws-api.mjs against a server.
// node scripts/ws-konflikt-test.mjs
import fs from 'node:fs';
import { keepBooked, sift, sameJson, sameRow } from '../server/workshops.js';

const out = []; const ok = (name, cond, info = '') => { out.push(!!cond); console.log(`${cond ? 'OK  ' : 'FAIL'} ${name} ${cond ? '' : info}`); };
const op = (coll, id, value, more = {}) => ({ coll, id, value: value === null ? null : { id, ...value }, ...more });
const have = (rev, value, by = 7, more = {}) => ({ rev, value, by, ...more });
const store = (o) => new Map(Object.entries(o));
const ids = (list) => list.map((o) => `${o.coll}/${o.id}`).join(' ');

// --- the same JSON value
ok('same value, other order of the keys', sameJson({ id: 'p', name: 'Haus', tags: ['a', 'b'], island: { x: 1, y: 2 } }, { island: { y: 2, x: 1 }, tags: ['a', 'b'], name: 'Haus', id: 'p' }));
ok('another value in a field', !sameJson({ id: 'p', name: 'Haus' }, { id: 'p', name: 'Hof' }));
ok('a field more or less', !sameJson({ id: 'p' }, { id: 'p', note: '' }) && !sameJson({ id: 'p', note: '' }, { id: 'p' }));
ok('a field that is null is not a missing field', !sameJson({ id: 'p', due: null }, { id: 'p' }));
ok('the order of a list counts', !sameJson({ t: ['a', 'b'] }, { t: ['b', 'a'] }) && !sameJson({ t: ['a'] }, { t: ['a', 'a'] }));
ok('a list is not an object, a number is not its text', !sameJson({ t: [] }, { t: {} }) && !sameJson({ n: 1 }, { n: '1' }) && !sameJson({ n: 0 }, { n: false }) && !sameJson({ n: null }, { n: 0 }));
ok('deleted equals deleted, and nothing else', sameJson(null, null) && !sameJson(null, { id: 'p' }) && !sameJson({ id: 'p' }, null));
ok('lists of entries deep down', sameJson({ files: [{ id: 'f', dataUrl: 'x', w: 1 }] }, { files: [{ w: 1, id: 'f', dataUrl: 'x' }] }) && !sameJson({ files: [{ id: 'f' }] }, { files: [{ id: 'g' }] }));

// --- which changes are stored
let r = sift([op('projects', 'p-1', { name: 'Meins' })], store({ 'projects/p-1': have(6, { id: 'p-1', name: 'Ihres' }) }), 5);
ok('written after what the sender knows, and different: not stored, named with what is stored', r.write.length === 0 && r.conflicts.length === 1 && JSON.stringify(r.conflicts[0]) === JSON.stringify({ coll: 'projects', id: 'p-1', rev: 6, value: { id: 'p-1', name: 'Ihres' }, by: 7 }), JSON.stringify(r));
r = sift([op('projects', 'p-1', { name: 'Meins' })], store({ 'projects/p-1': have(5, { id: 'p-1', name: 'Ihres' }) }), 5);
ok('an entry the sender knows (rev = base) is stored', ids(r.write) === 'projects/p-1' && r.conflicts.length === 0 && r.same === 0, JSON.stringify(r));
r = sift([op('projects', 'p-1', { name: 'Meins' })], store({ 'projects/p-1': have(3, { id: 'p-1', name: 'Ihres' }) }), 5);
ok('an older entry (rev < base) is stored', ids(r.write) === 'projects/p-1' && r.conflicts.length === 0, JSON.stringify(r));
r = sift([op('projects', 'p-neu', { name: 'Neu' })], store({}), 0);
ok('an entry that does not exist yet never conflicts (base 0 too)', ids(r.write) === 'projects/p-neu' && r.conflicts.length === 0, JSON.stringify(r));
r = sift([op('projects', 'p-1', { name: 'Gleich', tags: ['a'] })], store({ 'projects/p-1': have(9, { tags: ['a'], name: 'Gleich', id: 'p-1' }) }), 5);
ok('newer but the same: no conflict and nothing to store, and it is counted', r.write.length === 0 && r.conflicts.length === 0 && r.same === 1, JSON.stringify(r));
r = sift([op('tasks', 't-1', null)], store({ 'tasks/t-1': have(9, { id: 't-1', title: 'Geändert' }, 3) }), 5);
ok('a deletion against a newer change conflicts', r.write.length === 0 && r.conflicts.length === 1 && r.conflicts[0].value.title === 'Geändert' && r.conflicts[0].rev === 9 && r.conflicts[0].by === 3, JSON.stringify(r));
r = sift([op('tasks', 't-1', { title: 'Meins' })], store({ 'tasks/t-1': have(9, null) }), 5);
ok('a change against a newer deletion conflicts, the stored value is null', r.write.length === 0 && r.conflicts.length === 1 && r.conflicts[0].value === null && r.conflicts[0].rev === 9, JSON.stringify(r));
r = sift([op('tasks', 't-1', null)], store({ 'tasks/t-1': have(9, null) }), 5);
ok('deleted by both: no conflict, nothing to store', r.write.length === 0 && r.conflicts.length === 0 && r.same === 1, JSON.stringify(r));
r = sift([{ coll: 'settings', id: 'u4', value: { theme: 'hell' } }], store({ 'settings/u4': have(9, { theme: 'dunkel' }, 4) }), 5);
ok('the own settings never conflict', ids(r.write) === 'settings/u4' && r.conflicts.length === 0, JSON.stringify(r));
r = sift([op('prints', 'pr-1', { booked: true, result: 'ok' }, { held: true })], store({ 'prints/pr-1': have(9, { id: 'pr-1', booked: true, result: 'ok' }) }), 5);
ok('a print the server put in place itself (booked stays booked) is stored as ever', ids(r.write) === 'prints/pr-1' && r.conflicts.length === 0, JSON.stringify(r));
r = sift([op('prints', 'pr-1', { booked: true, result: 'ok' })], store({ 'prints/pr-1': have(9, { id: 'pr-1', booked: true, result: 'fehl' }) }), 5);
ok('two bookings of one print that differ: the later one is a conflict', r.write.length === 0 && r.conflicts.length === 1 && r.conflicts[0].value.result === 'fehl', JSON.stringify(r));
r = sift([op('projects', 'p-1', { name: 'Meins' })], store({ 'projects/p-1': have(9, null, null, { broken: true }) }), 5);
ok('a stored entry nobody can read protects nothing', ids(r.write) === 'projects/p-1' && r.conflicts.length === 0, JSON.stringify(r));
r = sift([op('projects', 'p-1', { name: 'Meins' })], store({ 'projects/p-1': { rev: 9, value: { id: 'p-1' } } }), 5);
ok('a writer nobody knows is null', r.conflicts.length === 1 && r.conflicts[0].by === null, JSON.stringify(r));

// --- a booked print stays booked, unless the sender knew the booking and takes it back
{
  const db = new Map([['pr-1', { rev: 9, value: { id: 'pr-1', booked: true } }]]), laeuft = [op('prints', 'pr-1', { status: 'läuft' }), op('spools', 's-1', { rest: 500 }), op('prints', 'pr-2', { status: 'läuft' })];
  let l = keepBooked(laeuft, db, 8); ok('a sender who has not seen the booking: the stored print takes the place of the copy', l[0].held === true && l[0].value.booked === true && l[1] === laeuft[1] && l[2] === laeuft[2], JSON.stringify(l));
  l = keepBooked(laeuft, db, null); ok('... an older browser without a base as well', l[0].held === true);
  l = keepBooked(laeuft, db, 9); ok('a sender who knew it takes it back ("Rückgängig" after the save)', l.every((o, i) => o === laeuft[i]), JSON.stringify(l));
  const s = sift([op('prints', 'pr-1', { booked: true }), op('tasks', 't-1', { title: 'x' })], store({ 'prints/pr-1': have(9, { id: 'pr-1', booked: true }) }), 5); ok('what was left out because it is stored already is named', s.left.join() === 'prints/pr-1' && s.same === 1, JSON.stringify(s));
}

// --- a whole request: the rest is stored, in the order sent
const mixed = [op('projects', 'p-1', { name: 'Meins' }), op('tasks', 't-1', { title: 'frei' }), op('spools', 's-1', { rest: 40 }), op('tasks', 't-2', null), { coll: 'settings', id: 'u4', value: { theme: 'hell' } }, op('devices', 'd-1', { name: 'X1' })];
r = sift(mixed, store({ 'projects/p-1': have(8, { id: 'p-1', name: 'Ihres' }), 'spools/s-1': have(7, { id: 's-1', rest: 40 }), 'tasks/t-2': have(2, { id: 't-2', title: 'alt' }), 'devices/d-1': have(6, { id: 'd-1', name: 'P1S' }, 2) }), 5);
ok('one request: the conflicts are named, the equal one dropped, the rest stored in the order sent', ids(r.write) === 'tasks/t-1 tasks/t-2 settings/u4' && ids(r.conflicts) === 'projects/p-1 devices/d-1' && r.conflicts[1].by === 2 && r.same === 1, JSON.stringify(r));
ok('what is stored is what was sent, untouched', r.write[0] === mixed[1] && r.write[1] === mixed[3] && r.write[2] === mixed[4]);
r = sift([op('projects', 'p-1', { name: 'Eins' }), op('projects', 'p-1', { name: 'Zwei' })], store({ 'projects/p-1': have(8, { id: 'p-1', name: 'Ihres' }) }), 5);
ok('the same entry twice in a request is named once', r.write.length === 0 && r.conflicts.length === 1 && r.same === 0, JSON.stringify(r));
r = sift([op('projects', 'p-1', { name: 'Ihres' }), op('projects', 'p-1', { name: 'Zwei' })], store({ 'projects/p-1': have(8, { id: 'p-1', name: 'Ihres' }) }), 5);
ok('twice in a request, once equal and once not: the difference is a conflict', r.write.length === 0 && r.conflicts.length === 1, JSON.stringify(r));
r = sift([op('projects', 'a/b', { name: 'x' }), op('projects', 'a', { name: 'y' })], store({ 'projects/a/b': have(8, { id: 'a/b', name: 'z' }) }), 5);
ok('an id with a slash is not taken for another entry', ids(r.write) === 'projects/a' && r.conflicts.length === 1 && r.conflicts[0].id === 'a/b', JSON.stringify(r));
const deep = (n) => { let v = { id: 'p' }; for (let i = 0; i < n; i++) v = { id: 'p', in: v }; return v; };
r = sift([{ coll: 'projects', id: 'p', value: deep(200) }], store({ 'projects/p': have(8, deep(200)) }), 5);
ok('a deeply nested entry is compared like any other', r.write.length === 0 && r.conflicts.length === 0, JSON.stringify(r).slice(0, 100));

// --- the route around it: read as text, so a change there that drops a rule is seen without a database
const src = fs.readFileSync(new URL('../server/workshops.js', import.meta.url), 'utf8');
const route = src.slice(src.indexOf("api.post('/workshops/:id/ops'"), src.indexOf("api.get('/workshops/:id/events'"));
const at = (t) => route.indexOf(t);
ok('the row of the workshop is locked before any entry is read', at('FROM workshops WHERE id = ? FOR UPDATE') > 0 && at('FROM workshops WHERE id = ? FOR UPDATE') < at("coll = 'prints'") && at("coll = 'prints'") < at('rev > ?'), 'order of the reads');
ok('the entries are read FOR UPDATE, only those newer than base', /FROM items WHERE workshop_id = \? AND coll = \? AND rev > \? AND id IN \([^)]*\)[^`]*\) FOR UPDATE`/.test(route) || /rev > \? AND id IN \(\$\{[^`]*\) FOR UPDATE`/.test(route), 'query');
ok('booked stays booked comes first, and what it put in place is marked', at('keepBooked(clean, booked, base)') > 0 && at('keepBooked(clean, booked, base)') < at('sift(list, stored, base)'));
ok('left out as equal: the answer says kept, so the sender loads what it has not seen', /if \(out\.same\) \{ kept = true; left = \[\.\.\.left, \.\.\.out\.left\]; \}/.test(route));
ok('without base nothing is looked at', /if \(base !== null\) \{[\s\S]*sift\(list, stored, base\)/.test(route) && /const base = req\.body\?\.base \?\? null;/.test(route));
ok('a base that is no whole number >= 0 is refused', /base !== null && !\(Number\.isSafeInteger\(base\) && base >= 0\)\) fail\(400/.test(route));
ok('nothing to store: no new revision and no message on the live channel', /if \(!list\.length\) return \{ rev: Number\(ws\.rev\), kept, conflicts, left, wrote: false \}/.test(route) && /if \(wrote\) tell\(id, /.test(route));
ok('the answer names conflicts only when there are some', /res\.json\(\{ ok: true, rev, kept, \.\.\.\(kept \? \{ left \} : \{\}\), \.\.\.\(conflicts\.length \? \{ conflicts \} : \{\}\) \}\)/.test(route));
ok('every write notes who wrote', /ON DUPLICATE KEY UPDATE json = VALUES\(json\), rev = VALUES\(rev\), deleted = VALUES\(deleted\), updated_by = VALUES\(updated_by\)/.test(src));
ok('the entries carry `by`', /"by":\$\{r\.updated_by === null/.test(src) && /SELECT coll, id, json, rev, deleted, updated_by FROM items/.test(src));

// --- which id of a request means a row
{
  const of = sameRow(['P-1', 'p-2', 'Ä-3', 'x ', 'weiß', 'P-2']); const J = (x) => JSON.stringify([...x].sort());
  ok('the exact id, otherwise the ones the column takes for the same', J(of('P-1')) === J(['P-1']) && J(of('p-1')) === J(['P-1']) && J(of('a-3')) === J(['Ä-3']) && J(of('X')) === J(['x ']) && J(of('p-2')) === J(['p-2']) && of('p-9').length === 0 && of('').length === 0, J(of('p-1')));
  const both = sameRow(['P-2', 'p-2 ', 'q']); ok('several ids for one row', J(both('p-2')) === J(['P-2', 'p-2 ']), J(both('p-2')));
  // 2000 stored rows, the same 2000 in capitals: compared pair by pair this held the server for over a second
  const list = Array.from({ length: 2000 }, (_, i) => `projekt-äöü-${i}-abcdef`); const t0 = performance.now(); const find = sameRow(list.map((x) => x.toUpperCase())); const hits = list.reduce((n, x) => n + find(x).length, 0); const ms = performance.now() - t0;
  const c0 = performance.now(); const C = new Intl.Collator('en', { sensitivity: 'base' }); for (let i = 0; i < 100_000; i += 1) C.compare(list[i % 2000], 'PROJEKT-ÄÖÜ-1-ABCDEF'); const each = (performance.now() - c0) / 100_000;
  ok('2000 ids in other capitals: all found, with less work than a tenth of all pairs', hits === 2000 && ms < each * 400_000 + 20, `${hits} hits, ${Math.round(ms)} ms, a pair takes ${(each * 1000).toFixed(2)} us`);
  ok('and the route uses it', /const rowOf = sameRow\(ids\)/.test(src) && !/filter\(\(x\) => SAME_ID/.test(src));
}
ok('a save waits in the line of its workshop before it takes a connection', /await oneByOne\(id, \(\) => inTx\(/.test(src));

console.log(`${out.filter(Boolean).length}/${out.length} passed`);
if (!out.every(Boolean)) process.exitCode = 1;
