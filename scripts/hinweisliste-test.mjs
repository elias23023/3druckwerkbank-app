// node scripts/hinweisliste-test.mjs   the list of hints (src/lib/hinweisliste.ts): order, "Später", what is new, follow-up of a failed print. No browser.
import assert from 'node:assert/strict';
import { SPAETER_MS, folgeTitel, hatFolge, hinweisMarke, legeWeg, leseGesehen, leseSpaeter, neue, ruht, sortiert } from '../src/lib/hinweisliste.ts';
const h = (id, level) => ({ id, level });
const T = Date.parse('2026-12-30T12:00:00Z');
// order: conflicts, warnings, notes; within a level as they came
const l = [h('due', 'warn'), h('m1', 'warn'), h('s1', 'bad'), h('low', 'info'), h('t', 'warn'), h('s2', 'bad')];
assert.deepEqual(sortiert(l).map((x) => x.id), ['s1', 's2', 'due', 'm1', 't', 'low']);
assert.deepEqual(l.map((x) => x.id), ['due', 'm1', 's1', 'low', 't', 's2']);   // the list handed in stays as it is
// "Später": a week, then it is back; a note that became a warning is back at once
let s = legeWeg({}, h('low', 'info'), T);
assert.equal(ruht(s, h('low', 'info'), T + SPAETER_MS - 1), true);
assert.equal(ruht(s, h('low', 'info'), T + SPAETER_MS), false);
assert.equal(ruht(s, h('low', 'warn'), T), false);
assert.equal(ruht(s, h('low2', 'info'), T), false);
s = legeWeg(s, h('m1', 'warn'), T + 1000);
assert.deepEqual(leseSpaeter(JSON.stringify(s), T + 2000), s);
assert.deepEqual(leseSpaeter(JSON.stringify(s), T + SPAETER_MS + 500), { [hinweisMarke(h('m1', 'warn'))]: T + 1000 + SPAETER_MS });   // what is over falls out
assert(!JSON.stringify(s).includes('m1'));   // no id in the clear
// damaged or foreign notes never hide anything
for (const x of [null, '', '{', '[]', '"a"', '{"a":"b"}', '{"A B":9e15}', JSON.stringify({ abc: T * 9 }), JSON.stringify({ abc: null })]) assert.deepEqual(leseSpaeter(x, T), {}, String(x));
for (const x of [null, '', '{', '{}', '7', '[1,null,"A-"]']) assert.equal(leseGesehen(x).size, 0, String(x));
// new since the sheet was last open
const g = leseGesehen(JSON.stringify([hinweisMarke(h('m1', 'warn')), hinweisMarke(h('low', 'info'))]));
assert.deepEqual(neue(l, g).map((x) => x.id), ['due', 's1', 't', 's2']);
assert.deepEqual(neue([h('low', 'warn')], g).length, 1);
// follow-up of a failed print
const pr = { name: 'Halter v2', projectId: 'p' }; const t = (title, x = {}) => ({ projectId: 'p', title, done: false, ...x });
assert.equal(hatFolge(pr, []), false);
assert.equal(hatFolge(pr, [t('Regal streichen')]), false);
assert.equal(hatFolge(pr, [t('Ursache prüfen: Halter v1')]), true);              // an open one of the project
assert.equal(hatFolge(pr, [t('Ursache prüfen: Halter v1', { done: true })]), false);
assert.equal(hatFolge(pr, [t(folgeTitel(pr), { done: true })]), true);           // its own one, ticked: the hint came back for ever before
assert.equal(hatFolge(pr, [t(folgeTitel(pr), { skipped: true })]), true);
assert.equal(hatFolge(pr, [t(folgeTitel(pr), { projectId: 'q' })]), false);
console.log('OK · Reihenfolge der Hinweise, „Später“, Neues seit dem letzten Öffnen, Folgeaufgabe');
