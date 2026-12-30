// node scripts/zusammenfuehren-test.mjs
// Two people, one entry: the rules of src/lib/zusammenfuehren.ts, without a browser and without a server.
import assert from 'node:assert/strict';
import { merge3, sameValue, fieldWords, entryWords, memberWords, mergeNotice, foreignNotice, foreignWhat, settleProject, settleSpool } from '../src/lib/zusammenfuehren.ts';

let n = 0; const ok = (name) => { n += 1; console.log('OK ' + name); };
const base = { id: 'p1', name: 'Gartenhaus', notes: '', stage: 'Idee', tags: ['holz'], island: { kind: 'bibliothek', libraryId: 'werkstatt' }, updatedAt: '2026-12-30T10:00:00.000Z',
  milestones: [{ id: 'm1', title: 'Skizze', done: false, order: 0 }, { id: 'm2', title: 'Druck', done: false, order: 1 }] };
const with_ = (o, p) => ({ ...o, ...p });

// ---- sameValue ----
assert(sameValue({ a: 1, b: [1, { c: 2 }] }, { b: [1, { c: 2 }], a: 1 }));
assert(sameValue({ a: 1, b: undefined }, { a: 1 }));
assert(!sameValue({ a: 1 }, { a: '1' })); assert(!sameValue([1, 2], [2, 1])); assert(!sameValue(null, {})); assert(!sameValue([], {}));
ok('gleicher Inhalt, egal in welcher Reihenfolge der Schlüssel');

// ---- field by field ----
{
  // only they changed
  let r = merge3(base, base, with_(base, { name: 'Gartenhaus 2' }));
  assert.equal(r.value.name, 'Gartenhaus 2'); assert.deepEqual(r.taken, ['name']); assert.deepEqual(r.kept, []); assert.equal(r.same, true);
  // only I changed
  r = merge3(base, with_(base, { notes: 'Dach fehlt' }), base);
  assert.equal(r.value.notes, 'Dach fehlt'); assert.deepEqual([r.taken, r.kept], [[], []]); assert.equal(r.same, false);
  // both, different fields: both survive
  r = merge3(base, with_(base, { notes: 'Dach fehlt', updatedAt: '2026-12-30T10:05:00.000Z' }), with_(base, { name: 'Gartenhaus 2', updatedAt: '2026-12-30T10:03:00.000Z' }));
  assert.equal(r.value.name, 'Gartenhaus 2'); assert.equal(r.value.notes, 'Dach fehlt');
  assert.deepEqual(r.taken, ['name']); assert.deepEqual(r.kept, []); assert.equal(r.same, false);
  assert.equal(r.value.updatedAt, '2026-12-30T10:05:00.000Z'); // the later stamp, and it is never named
  // both to the same
  r = merge3(base, with_(base, { stage: 'Druck' }), with_(base, { stage: 'Druck' }));
  assert.equal(r.value.stage, 'Druck'); assert.deepEqual([r.taken, r.kept, r.same], [[], [], true]);
  // both differently: mine stays and is named
  r = merge3(base, with_(base, { name: 'Laube', notes: 'a' }), with_(base, { name: 'Schuppen', stage: 'Druck' }));
  assert.equal(r.value.name, 'Laube'); assert.equal(r.value.stage, 'Druck'); assert.equal(r.value.notes, 'a');
  assert.deepEqual(r.kept, ['name']); assert.deepEqual(r.taken, ['stage']); assert.equal(r.same, false);
  // a field they added, a field they removed, a field I removed
  r = merge3(base, with_(base, { tags: undefined }), with_(base, { archivedAt: '2026-12-30', island: undefined }));
  assert.equal(r.value.archivedAt, '2026-12-30'); assert(!('island' in r.value)); assert(!('tags' in r.value));
  assert.deepEqual(r.taken.sort(), ['archivedAt', 'island']);
  // objects and plain lists count as one value
  r = merge3(base, with_(base, { tags: ['holz', 'garten'], island: { kind: 'foto' } }), with_(base, { tags: ['holz', 'dach'], island: { kind: 'bibliothek', libraryId: 'ideen' } }));
  assert.deepEqual(r.value.tags, ['holz', 'garten']); assert.deepEqual(r.value.island, { kind: 'foto' }); assert.deepEqual(r.kept.sort(), ['island', 'tags']);
  // the inputs are never changed
  const b = structuredClone(base), m = with_(structuredClone(base), { name: 'A' }), t = with_(structuredClone(base), { notes: 'B' });
  const before = JSON.stringify([b, m, t]); merge3(b, m, t); assert.equal(JSON.stringify([b, m, t]), before);
  ok('Feld für Feld: nur sie, nur ich, beide gleich, beide verschieden, Stempel');
}

// ---- lists of objects with id ----
{
  const ms = (list) => with_(base, { milestones: list });
  const [m1, m2] = base.milestones;
  // I tick one, they rename the other and add a third
  let r = merge3(base, ms([{ ...m1, done: true }, m2]), ms([m1, { ...m2, title: 'Probedruck' }, { id: 'm3', title: 'Lack', done: false, order: 2 }]));
  assert.deepEqual(r.value.milestones, [{ ...m1, done: true }, { ...m2, title: 'Probedruck' }, { id: 'm3', title: 'Lack', done: false, order: 2 }]);
  assert.deepEqual(r.taken, ['milestones']); assert.deepEqual(r.kept, []);
  // both add: theirs first, mine appended
  r = merge3(base, ms([m1, m2, { id: 'x', title: 'Meins', done: false, order: 2 }]), ms([{ id: 'y', title: 'Ihres', done: false, order: 0 }, m1, m2]));
  assert.deepEqual(r.value.milestones.map((x) => x.id), ['y', 'm1', 'm2', 'x']); assert.deepEqual(r.kept, []);
  // removed by them and untouched by me goes; removed by me and untouched by them goes
  r = merge3(base, ms([m1, m2, { id: 'x', title: 'Meins', done: false, order: 2 }]), ms([m2]));
  assert.deepEqual(r.value.milestones.map((x) => x.id), ['m2', 'x']);
  r = merge3(base, ms([m2]), ms([m1, { ...m2, done: true }]));
  assert.deepEqual(r.value.milestones, [{ ...m2, done: true }]);
  // removed by one, changed by the other: it stays
  r = merge3(base, ms([{ ...m1, title: 'Skizze neu' }, m2]), ms([m2, { id: 'z', title: 'Z', done: false, order: 3 }]));
  assert.deepEqual(r.value.milestones.map((x) => x.title), ['Druck', 'Z', 'Skizze neu']);
  r = merge3(base, ms([m2, { id: 'q', title: 'Q', done: false, order: 3 }]), ms([{ ...m1, done: true }, m2]));
  assert.deepEqual(r.value.milestones.map((x) => x.id), ['m1', 'm2', 'q']); assert.equal(r.value.milestones[0].done, true);
  // the same element changed differently by both: field by field inside, mine stays where both touched the same field
  r = merge3(base, ms([{ ...m1, title: 'Meine Skizze', done: true }, m2]), ms([{ ...m1, title: 'Ihre Skizze', order: 5 }, m2]));
  assert.deepEqual(r.value.milestones[0], { id: 'm1', title: 'Meine Skizze', done: true, order: 5 }); assert.deepEqual(r.kept, ['milestones']);
  // a list that did not exist at the base: both sides' elements stay
  const bare = { id: 'p', name: 'A' };
  r = merge3(bare, { ...bare, files: [{ id: 'f1', name: 'a' }] }, { ...bare, files: [{ id: 'f2', name: 'b' }] });
  assert.deepEqual(r.value.files.map((f) => f.id), ['f2', 'f1']);
  // a history, newest first: both put a note in front. Both notes stay in front of what was there (the app shows the first eight).
  const h = (id) => ({ id, at: '2026-12-30', type: 'notiz', title: id });
  r = merge3({ id: 'p', history: [h('alt2'), h('alt1')] }, { id: 'p', history: [h('ich'), h('alt2'), h('alt1')] }, { id: 'p', history: [h('sie'), h('alt2'), h('alt1')] });
  assert.deepEqual(r.value.history.map((e) => e.id), ['ich', 'sie', 'alt2', 'alt1']); assert.deepEqual(r.kept, []);
  r = merge3({ id: 'p', history: [h('alt1')] }, { id: 'p', history: [h('ich2'), h('ich1'), h('alt1'), h('hinten')] }, { id: 'p', history: [h('alt1')], name: 'x' });
  assert.deepEqual(r.value.history.map((e) => e.id), ['ich2', 'ich1', 'alt1', 'hinten']);
  // no ids, or an id twice: one value, mine stays
  r = merge3({ id: 'p', req: [{ spoolId: 'a', grams: 1 }] }, { id: 'p', req: [{ spoolId: 'a', grams: 2 }] }, { id: 'p', req: [{ spoolId: 'a', grams: 3 }] });
  assert.deepEqual(r.value.req, [{ spoolId: 'a', grams: 2 }]); assert.deepEqual(r.kept, ['req']);
  r = merge3({ id: 'p', l: [{ id: 1 }, { id: 1 }] }, { id: 'p', l: [{ id: 1, a: 1 }] }, { id: 'p', l: [{ id: 1, b: 1 }] });
  assert.deepEqual(r.value.l, [{ id: 1, a: 1 }]); assert.deepEqual(r.kept, ['l']);
  ok('Listen mit Kennung: je Element, ihre zuerst, meine neuen hinten, Entfernen gegen Ändern');
}

// ---- no base ----
{
  const mine = with_(base, { name: 'Laube', notes: 'x' }), theirs = with_(base, { name: 'Schuppen', stage: 'Druck', updatedAt: '2027-01-01' });
  for (const b of [undefined, null]) {
    const r = merge3(b, mine, theirs);
    assert.deepEqual(r.value, mine); assert.deepEqual(r.taken, []); assert.deepEqual(r.kept.sort(), ['name', 'notes', 'stage']); assert.equal(r.same, false);
  }
  const r = merge3(undefined, mine, structuredClone(mine)); assert.equal(r.same, true); assert.deepEqual(r.kept, []);
  ok('ohne bekannten Ausgangsstand: meine Fassung ganz, jedes abweichende Feld genannt');
}

// ---- deleting ----
{
  const changed = with_(base, { name: 'Laube' });
  let r = merge3(base, changed, null);                 // deleted by them, changed by me
  assert.deepEqual(r.value, changed); assert.equal(r.back, true); assert.equal(r.same, false);
  r = merge3(base, base, null);                         // deleted by them, untouched by me
  assert.equal(r.value, null); assert.equal(r.same, true); assert(!r.back);
  r = merge3(undefined, changed, null);                 // nothing to compare with: it comes back
  assert.deepEqual(r.value, changed); assert.equal(r.back, true);
  r = merge3(base, null, with_(base, { stage: 'Druck' })); // deleted by me, changed by them
  assert.equal(r.value.stage, 'Druck'); assert.equal(r.stays, true); assert.equal(r.same, true);
  r = merge3(base, null, structuredClone(base));        // deleted by me, untouched by them: my deletion stands and is sent
  assert.equal(r.value, null); assert.equal(r.same, false); assert(!r.stays);
  r = merge3(undefined, null, base);                    // nothing to compare with: theirs stays
  assert.deepEqual(r.value, base); assert.equal(r.stays, true);
  r = merge3(base, null, null); assert.equal(r.value, null); assert.equal(r.same, true);
  ok('Löschen gegen Ändern: geändert gewinnt, und es wird gesagt');
}

// ---- a booked print stays booked ----
{
  const p = { id: 'd1', name: 'Halter', status: 'läuft', gramsPlanned: 40, notes: '' };
  const booked = { ...p, status: 'fertig', result: 'erfolg', booked: true, gramsUsed: 38 };
  let r = merge3(p, { ...p, resultDue: true, notes: 'meine' }, booked);
  assert.deepEqual(r.value, booked); assert.equal(r.booked, true); assert.equal(r.same, true); assert.deepEqual(r.kept, []);
  r = merge3(undefined, { ...p, resultDue: true }, booked); assert.deepEqual(r.value, booked); assert.equal(r.booked, true);
  r = merge3(p, null, booked); assert.deepEqual(r.value, booked); assert.equal(r.stays, true);
  // both booked: an ordinary merge, and it is still booked
  r = merge3(p, { ...booked, notes: 'meine' }, { ...booked, name: 'Halter 2' });
  assert.equal(r.value.booked, true); assert.equal(r.value.notes, 'meine'); assert.equal(r.value.name, 'Halter 2'); assert(!r.booked);
  // booked here, not there: mine, field by field (their copy is the old one)
  r = merge3(p, booked, { ...p, notes: 'ihre' });
  assert.equal(r.value.booked, true); assert.equal(r.value.status, 'fertig'); assert.equal(r.value.notes, 'ihre');
  ok('ein gebuchter Druck bleibt gebucht');
}

// ---- words ----
{
  assert.equal(fieldWords(['name']), 'Name');
  assert.equal(fieldWords(['name', 'due']), 'Name und Termin');
  assert.equal(fieldWords(['name', 'due', 'notes']), 'Name, Termin und Notiz');
  assert.equal(fieldWords(['name', 'due', 'notes', 'stage', 'zzz']), 'Name, Termin, Notiz und 2 weiteren Feldern');
  assert.equal(fieldWords(['name', 'unbekannt']), 'Name und einem weiteren Feld');
  assert.equal(fieldWords(['x']), 'einem Feld'); assert.equal(fieldWords(['x', 'y', 'z']), '3 Feldern');
  assert.equal(fieldWords(['remainingGrams', 'initialGrams']), 'Gewicht'); // two fields with one name are named once
  assert.equal(entryWords('projects', { name: ' Gartenhaus ' }), '„Gartenhaus“');
  assert.equal(entryWords('tasks', { title: 'Schleifen' }), '„Schleifen“');
  assert.equal(entryWords('spools', { label: '' }), 'eine Rolle'); assert.equal(entryWords('x', null), 'einen Eintrag');
  const members = [{ id: 1, email: 'mara.muster@example.com', name: 'Mara' }, { id: 2, email: 'jo@example.com', name: '  ' }, { id: 3, email: 'k@example.com', name: null }];
  assert.equal(memberWords(1, members), 'Mara'); assert.equal(memberWords(2, members), 'jo'); assert.equal(memberWords(3, members), 'k');
  assert.equal(memberWords(9, members), null); assert.equal(memberWords(null, members), null); assert.equal(memberWords(undefined, members), null);
  ok('Wörter für Felder, Einträge und Mitglieder (nie die ganze Adresse)');
}
{
  const t = (p = {}) => ({ coll: 'projects', id: 'p1', item: '„Gartenhaus“', who: 'Mara', kept: [], ...p });
  assert.equal(mergeNotice([]), undefined);
  assert.equal(mergeNotice([t()]), 'Mara hat „Gartenhaus“ gleichzeitig geändert. Beides ist drin.');
  assert.equal(mergeNotice([t({ kept: ['name', 'due'] })]), 'Mara hat „Gartenhaus“ gleichzeitig geändert. Bei Name und Termin gilt deine Fassung.');
  assert.equal(mergeNotice([t({ who: null })]), 'Jemand hat „Gartenhaus“ gleichzeitig geändert. Beides ist drin.');
  assert.equal(mergeNotice([t({ self: true })]), 'Du hast „Gartenhaus“ auf einem anderen Gerät gleichzeitig geändert. Beides ist drin.');
  assert.equal(mergeNotice([t({ back: true })]), 'Mara hat „Gartenhaus“ gelöscht, während du daran gearbeitet hast. Deine Fassung ist wieder da.');
  assert.equal(mergeNotice([t({ stays: true })]), 'Mara hat „Gartenhaus“ geändert, während du es gelöscht hast. Der Eintrag bleibt.');
  assert.equal(mergeNotice([t({ booked: true, item: '„Halter“' })]), 'Mara hat „Halter“ inzwischen gebucht. Der gebuchte Stand gilt.');
  assert.equal(mergeNotice([t(), t({ id: 'p2' })]), 'Mara hat 2 Einträge gleichzeitig geändert. Beides ist drin.');
  assert.equal(mergeNotice([t({ kept: ['name'] }), t({ id: 'p2' }), t({ id: 'p3', who: 'Jo' })]), 'Mara und Jo haben 3 Einträge gleichzeitig geändert. Bei einem gilt deine Fassung.');
  assert.equal(mergeNotice([t({ kept: ['name'] }), t({ id: 'p2', back: true }), t({ id: 'p3', stays: true })]), 'Mara hat 3 Einträge gleichzeitig geändert. Bei 2 gilt deine Fassung, bei einem bleibt die andere.');
  assert.equal(mergeNotice([t({ who: 'A' }), t({ who: 'B' }), t({ who: 'C' })]), 'Andere haben 3 Einträge gleichzeitig geändert. Beides ist drin.');
  const f = (p = {}) => ({ coll: 'projects', id: 'p1', item: '„Gartenhaus“', who: 'Mara', what: 'anders', ...p });
  assert.equal(foreignNotice([]), undefined);
  assert.equal(foreignNotice([f()]), 'Mara hat „Gartenhaus“ geändert.');
  assert.equal(foreignNotice([f({ what: 'neu' })]), 'Mara hat „Gartenhaus“ angelegt.');
  assert.equal(foreignNotice([f({ what: 'weg', who: null })]), 'Jemand hat „Gartenhaus“ gelöscht.');
  assert.equal(foreignNotice([f(), f({ id: 'p2', what: 'neu' })]), 'Mara hat 2 Einträge geändert.');
  assert.equal(foreignNotice([f({ what: 'neu' }), f({ id: 'p2', what: 'neu', who: 'Jo' })]), 'Mara und Jo haben 2 Einträge angelegt.');
  for (const s of [mergeNotice([t({ kept: ['a', 'b'] })]), foreignNotice([f(), f(), f()])]) assert(/\.$/.test(s) && !/undefined|null|@|  /.test(s), s);
  ok('Hinweise: ein Eintrag, mehrere, mehrere Leute, das eigene zweite Gerät');
}
// ---- the trash: a project is never removed, only marked (`deletedAt`), and the two delete rules hold for it ----
{
  const later = '2026-12-30T10:05:00.000Z', gone = '2026-12-30T10:04:00.000Z';
  // trashed by them, another field changed by me: merged, and out of the trash again
  let r = merge3(base, with_(base, { notes: 'Dach fehlt', updatedAt: later }), with_(base, { deletedAt: gone, updatedAt: gone }));
  assert.equal(r.value.deletedAt, undefined); assert(!('deletedAt' in r.value)); assert.equal(r.value.notes, 'Dach fehlt');
  assert.equal(r.back, true); assert.equal(r.same, false); assert.deepEqual([r.taken, r.kept], [[], []]);
  assert.equal(mergeNotice([{ coll: 'projects', id: 'p1', item: '„Gartenhaus“', who: 'Mara', kept: r.kept, back: r.back }]), 'Mara hat „Gartenhaus“ gelöscht, während du daran gearbeitet hast. Deine Fassung ist wieder da.');
  // what they changed before they threw it away is merged in
  r = merge3(base, with_(base, { notes: 'Dach fehlt' }), with_(base, { name: 'Gartenhaus 2', deletedAt: gone }));
  assert.equal(r.value.name, 'Gartenhaus 2'); assert.equal(r.value.notes, 'Dach fehlt'); assert(!('deletedAt' in r.value)); assert.deepEqual(r.taken, ['name']); assert.equal(r.back, true);
  // trashed by them, nothing but the stamp touched here (a copy that was only opened): it goes to the trash
  r = merge3(base, with_(base, { updatedAt: later }), with_(base, { deletedAt: gone, updatedAt: gone }));
  assert.equal(r.value.deletedAt, gone); assert.equal(r.back, undefined); assert.deepEqual(r.taken, ['deletedAt']);
  // trashed by me, another field changed by them: THEIR entry stays, as a whole, and nothing is sent
  const theirs = with_(base, { name: 'Gartenhaus 2', updatedAt: gone });
  r = merge3(base, with_(base, { deletedAt: later, updatedAt: later }), theirs);
  assert.equal(r.value, theirs); assert.equal(r.stays, true); assert.equal(r.same, true); assert.equal(r.value.deletedAt, undefined);
  // trashed by me, untouched by them but for the stamp: my trashing stands and is sent
  r = merge3(base, with_(base, { deletedAt: later, updatedAt: later }), with_(base, { updatedAt: gone }));
  assert.equal(r.value.deletedAt, later); assert.equal(r.stays, undefined); assert.equal(r.same, false);
  // both threw it away: no rule, it is in the trash
  r = merge3(base, with_(base, { deletedAt: later, notes: 'x' }), with_(base, { deletedAt: gone }));
  assert.equal(r.value.deletedAt, later); assert.equal(r.back, undefined); assert.equal(r.stays, undefined); assert.deepEqual(r.kept, ['deletedAt']);
  // it lay in the trash already and one side took it out: an ordinary change, no rule
  const trashed = with_(base, { deletedAt: gone });
  r = merge3(trashed, base, with_(trashed, { notes: 'x' }));
  assert(!r.value.deletedAt); assert.equal(r.value.notes, 'x'); assert.equal(r.back, undefined); assert.equal(r.stays, undefined);
  // nothing known to compare with: as for a real deletion (theirs gone -> mine is back; mine gone -> theirs stays)
  r = merge3(undefined, with_(base, { notes: 'x' }), with_(base, { deletedAt: gone }));
  assert.equal(r.back, true); assert(!r.value.deletedAt); assert.deepEqual(r.kept, []);
  r = merge3(undefined, with_(base, { deletedAt: later }), theirs);
  assert.equal(r.stays, true); assert.equal(r.value, theirs); assert.equal(r.same, true);
  ok('Papierkorb: von der anderen Seite gelöscht und hier geändert kommt zurück, hier gelöscht und dort geändert bleibt');
}

// ---- a foreign change, as this browser sees it ----
{
  const p = { id: 'p1', name: 'Gartenhaus' }, t = { ...p, deletedAt: '2026-12-30T10:04:00.000Z' };
  assert.equal(foreignWhat(undefined, p), 'neu'); assert.equal(foreignWhat(p, { ...p, name: 'x' }), 'anders'); assert.equal(foreignWhat(p, null), 'weg');
  assert.equal(foreignWhat(p, t), 'weg');        // moved to the trash: gone like a deleted one, not "geändert"
  assert.equal(foreignWhat(t, p), 'anders');     // taken out of the trash again
  assert.equal(foreignWhat(t, { ...t, name: 'x' }), 'anders');
  assert.equal(foreignWhat(undefined, null), null); assert.equal(foreignWhat(undefined, t), null); assert.equal(foreignWhat(t, null), null); // no news
  ok('fremde Änderung: neu, anders, weg; in den Papierkorb gelegt zählt als weg');
}

// ---- a merged project and its progress ----
{
  const count = (p) => { const m = p.milestones; return m.length ? Math.round(100 * m.filter((x) => x.done).length / m.length) : 0; };
  const open = with_(base, { progress: 50, milestones: [{ id: 'm1', title: 'Skizze', done: true, order: 0 }, { id: 'm2', title: 'Druck', done: false, order: 1 }] });
  const closed = (o) => with_(o, { stage: 'Abgeschlossen', progress: 100, archivedAt: '2026-12-30T10:04:00.000Z' });
  const settle = (b, mine, theirs) => settleProject(merge3(b, mine, theirs), mine, theirs, count);
  // they close it (100 whatever the milestones say), I changed the note: the closed project keeps 100
  let r = settle(open, with_(open, { notes: 'x' }), closed(open));
  assert.equal(r.value.archivedAt, '2026-12-30T10:04:00.000Z'); assert.equal(r.value.progress, 100); assert.equal(r.value.notes, 'x'); assert.equal(r.same, false);
  // they close it, I ticked a milestone off again in the same moment (my number is 0): still 100, and "Fortschritt" is not named
  const mineOff = with_(open, { progress: 0, milestones: open.milestones.map((m) => ({ ...m, done: false })) });
  r = settle(open, mineOff, closed(open));
  assert.equal(r.value.progress, 100); assert(!r.kept.includes('progress'));
  // I close it, they added a milestone (their number is 33): 100 stays
  const theirsMore = with_(open, { progress: 33, milestones: [...open.milestones, { id: 'm3', title: 'Lack', done: false, order: 2 }] });
  r = settle(open, closed(open), theirsMore);
  assert.equal(r.value.progress, 100); assert.equal(r.value.milestones.length, 3); assert(r.value.archivedAt); assert.equal(r.same, false);
  // not closed: both ticked a different milestone, the progress is counted anew from both
  const a = with_(base, { progress: 50, milestones: [{ ...base.milestones[0], done: true }, base.milestones[1]] });
  const b = with_(base, { progress: 50, milestones: [base.milestones[0], { ...base.milestones[1], done: true }] });
  r = settle(with_(base, { progress: 0 }), a, b);
  assert.equal(r.value.progress, 100); assert(!r.kept.includes('progress'));
  // set by hand: left alone
  r = settle(with_(base, { progress: 0 }), with_(a, { progress: 70, progressManual: true }), b);
  assert.equal(r.value.progress, 70);
  // nothing merged, or theirs as it is: untouched
  const same = merge3(base, base, with_(base, { name: 'x' })); assert.equal(settleProject(same, base, with_(base, { name: 'x' }), count), same);
  ok('Projekt: abgeschlossen bleibt bei 100 %, sonst zählt der Fortschritt aus den zusammengelegten Meilensteinen');
}

// ---- a spool that is there again: what it holds back for prints ----
{
  const spool = { id: 's1', label: 'PLA weiß', remainingGrams: 780, reservedGrams: 120 };
  const print = (p) => ({ id: 'pr' + Math.random(), spoolId: 's1', status: 'wartend', gramsPlanned: 120, ...p });
  // I deleted it (my prints lost it), they booked from it: it stays, and no print names it any more -> nothing is reserved
  let r = merge3({ ...spool, remainingGrams: 800 }, null, spool); assert.equal(r.stays, true);
  let fit = settleSpool(r.value, [print({ spoolId: undefined })]); assert.equal(fit.reservedGrams, 0); assert.notEqual(fit, r.value); assert.equal(fit.remainingGrams, 780);
  // the print still names it: the number is right, the same object comes back (nothing to send)
  assert.equal(settleSpool(spool, [print()]), spool);
  // waiting and running count; booked, finished, cancelled and prints of other spools do not
  fit = settleSpool(spool, [print({ gramsPlanned: 50 }), print({ status: 'läuft', gramsPlanned: 30 }), print({ status: 'läuft', booked: true }), print({ status: 'fertig' }), print({ status: 'abgebrochen' }), print({ spoolId: 's2' }), null, 'x']);
  assert.equal(fit.reservedGrams, 80);
  assert.equal(settleSpool({ id: 's1' }, []).reservedGrams, undefined); // nothing reserved, nothing to hold: untouched
  ok('Rolle, die bleibt oder wiederkommt: reserviert ist, was ihre wartenden und laufenden Drucke planen');
}
console.log(`${n} Gruppen bestanden`);
