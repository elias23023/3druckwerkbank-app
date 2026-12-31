// Test of the decision behind the clean-up of orphaned files (server/files.js): plain node, no database, no disk.
// node scripts/files-aufraeumen-test.mjs
import { fileRefs, pickOrphans, pickStray } from '../server/files.js';

const out = []; const ok = (name, cond, info = '') => { out.push(!!cond); console.log(`${cond ? 'OK  ' : 'FAIL'} ${name} ${cond ? '' : info}`); };
const same = (a, b) => JSON.stringify([...a].sort()) === JSON.stringify([...b].sort());
const DAY = 24 * 60 * 60 * 1000; const AGE = 30 * DAY; const now = Date.UTC(2026, 11, 1);
const hex = (n) => n.toString(16).padStart(32, '0'); const url = (id) => `/api/files/${id}`;
const file = (id, days, orphanDays = null) => ({ id, created: now - days * DAY, orphanSince: orphanDays === null ? null : now - orphanDays * DAY });
const entry = (...ids) => JSON.stringify({ id: 'p-1', name: 'Projekt', files: ids.map((id, i) => ({ id: `f${i}`, dataUrl: url(id) })) });

const A = hex(1), B = hex(2), C = hex(3), D = hex(4);

// referenced files stay, however old
let r = pickOrphans([file(A, 400, 100)], [entry(A)], now, AGE);
ok('referenced file is kept', r.remove.length === 0, JSON.stringify(r));
ok('referenced file loses its orphan mark', same(r.clear, [A]) && r.mark.length === 0, JSON.stringify(r));
r = pickOrphans([file(A, 400), file(B, 400, 90), file(C, 400, 90)], [JSON.stringify({ id: 'p', island: { photoDataUrl: url(A) }, files: [{ id: 'x', url: url(B) }], notes: `siehe https://example.org${url(C)} im Text` })], now, AGE);
ok('reference found as island picture, as file link and inside a text', r.remove.length === 0 && same(r.clear, [B, C]), JSON.stringify(r));
r = pickOrphans([file(A, 400, 90)], [JSON.stringify({ theme: 'dunkel', bild: url(A) })], now, AGE);
ok('reference in the settings of a member counts', r.remove.length === 0, JSON.stringify(r));

// young files stay
r = pickOrphans([file(A, 1)], [], now, AGE);
ok('young unreferenced file is kept and marked', r.remove.length === 0 && same(r.mark, [A]), JSON.stringify(r));
r = pickOrphans([file(A, 29.9, 29.9)], [], now, AGE);
ok('just below the age: kept, not marked twice', r.remove.length === 0 && r.mark.length === 0, JSON.stringify(r));
r = pickOrphans([file(A, 400)], [], now, AGE);
ok('old file seen without a reference for the first time: marked, not deleted', r.remove.length === 0 && same(r.mark, [A]), JSON.stringify(r));
r = pickOrphans([file(A, 400, 3)], [], now, AGE);
ok('old file whose reference went 3 days ago is kept', r.remove.length === 0 && r.mark.length === 0, JSON.stringify(r));

// old orphans go
r = pickOrphans([file(A, 400, 31), file(B, 400, 31), file(C, 2), file(D, 400, 5)], [entry(B)], now, AGE);
ok('old unreferenced file is deleted, the others stay', same(r.remove, [A]) && same(r.clear, [B]) && same(r.mark, [C]), JSON.stringify(r));
r = pickOrphans([file(A, 30, 30)], [], now, AGE);
ok('exactly at the age: deleted', same(r.remove, [A]), JSON.stringify(r));
r = pickOrphans([file(A, 0), file(B, 0)], [entry(B)], now, 0);
ok('age 0 (test variant): unreferenced goes at once, referenced stays', same(r.remove, [A]) && r.mark.length === 0, JSON.stringify(r));
r = pickOrphans([{ id: A, created: NaN, orphanSince: now - 99 * DAY }, { id: B, created: null, orphanSince: now - 99 * DAY }], [], now, AGE);
ok('file without a readable upload time is never deleted', r.remove.length === 0, JSON.stringify(r));

// an id that is the beginning of another id
r = pickOrphans([file('12', 400, 31), file('123', 400, 31)], [`{"dataUrl":"/api/files/123"}`], now, AGE);
ok('/api/files/12 is not taken for /api/files/123', same(r.remove, ['12']) && same(r.clear, ['123']), JSON.stringify(r));
r = pickOrphans([file('12', 400, 31), file('123', 400, 31)], [`{"dataUrl":"/api/files/12"}`], now, AGE);
ok('and the other way round', same(r.remove, ['123']) && same(r.clear, ['12']), JSON.stringify(r));
r = pickOrphans([file(A, 400, 31)], [`{"a":"/api/files/${A.slice(0, 31)}","b":"/api/files/${A}0","c":"/api/file/${A}"}`], now, AGE);
ok('shorter, longer or similar addresses are no reference', same(r.remove, [A]), JSON.stringify(r));

// cap
const many = Array.from({ length: 50 }, (_, i) => file(hex(100 + i), 400, 31));
r = pickOrphans(many, [], now, AGE, 7);
ok('cap respected', r.remove.length === 7 && r.mark.length === 0, String(r.remove.length));
r = pickOrphans(many, [], now, AGE, 0);
ok('cap 0 deletes nothing', r.remove.length === 0, String(r.remove.length));
r = pickOrphans(Array.from({ length: 500 }, (_, i) => file(hex(1000 + i), 400, 31)), [], now, AGE);
ok('default cap is 200 per workshop', r.remove.length === 200, String(r.remove.length));

// helpers and empty input
ok('no files, no work', JSON.stringify(pickOrphans([], [entry(A)], now, AGE)) === '{"remove":[],"mark":[],"clear":[]}');
ok('fileRefs collects from several texts and ignores non-texts', same(fileRefs([entry(A, B), null, 5, entry(C)]), [A, B, C]));
r = pickOrphans([file(A, 400, 31), file(B, 400, 31)], fileRefs([entry(B)]), now, AGE);
ok('a prepared set of references works like texts', same(r.remove, [A]), JSON.stringify(r));

// files on the disk that no row knows
const disk = (id, days, seen = null) => ({ id, at: now - days * DAY, since: seen === null ? null : now - seen * DAY });
const none = new Set(); const rowsOf = (n) => new Set(Array.from({ length: n }, (_, i) => hex(5000 + i))); const strays = (n, seen = 31) => Array.from({ length: n }, (_, i) => disk(hex(100 + i), 90, seen)); const quiet = (x, n) => !x.remove.length && !x.mark.length && !x.keep.length && x.odd === n;
r = pickStray([{ id: hex(5000), at: now - 90 * DAY, since: null }, disk(A, 40, 31), disk(B, 40, 3), disk(C, 90), { id: D, at: NaN, since: now - 90 * DAY }], rowsOf(60), none, now, AGE);
ok('a file without a row goes when a run saw it 30 days ago; seen first today it is only marked, however old it is', same(r.remove, [A]) && same(r.mark, [C]) && same(r.keep, [B, D]), JSON.stringify(r));
r = pickStray([disk(A, 3, 40)], rowsOf(60), none, now, AGE); ok('written again since: kept', r.remove.length === 0 && same(r.keep, [A]), JSON.stringify(r));
r = pickStray([disk(A, 90, 90), disk(B, 90, 90)], rowsOf(60), new Set([A]), now, AGE); ok('a file an entry still names stays although its row is gone', same(r.remove, [B]) && !r.keep.length && !r.mark.length, JSON.stringify(r));
for (const [n, m] of [[1, 0], [40, 0], [50, 0], [300, 1], [60, 61], [200, 300], [7, 69]]) ok(`${n} files without a row beside ${m} rows: another database, nothing is touched and nothing marked`, quiet(pickStray(strays(n), rowsOf(m), none, now, AGE), n));
r = pickStray(strays(300), rowsOf(3000), none, now, AGE, 200); ok('many strays beside ten times as many rows go in portions, the others keep their mark', r.remove.length === 200 && r.keep.length === 100, `${r.remove.length} ${r.keep.length}`);

console.log(`${out.filter(Boolean).length}/${out.length} passed`);
process.exit(out.every(Boolean) ? 0 : 1);
