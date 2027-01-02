// node scripts/zusammenfuehren-test.mjs
// Two people, one entry: the rules of src/lib/zusammenfuehren.ts, without a browser and without a server.
import assert from 'node:assert/strict';
import { agreedAfter, reckoned, merge3, sameValue, fieldWords, entryWords, memberWords, mergeNotice, foreignNotice, foreignWhat, settleProject, settleSpool, settlePrinter, touchedBy, countedBy, doubledBy, wokenPrints } from '../src/lib/zusammenfuehren.ts';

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
  // one word for one thing (docs/regeln/oberflaeche.md, „Wörter“): the log of a project is its „Tagebuch“, the account is „abgeglichen“
  assert.equal(fieldWords(['history']), 'Tagebuch'); assert.equal(fieldWords(['name', 'history']), 'Name und Tagebuch');
  {
    const fs = await import('node:fs'), wurzel = new URL('../src/', import.meta.url), ohneKommentar = (src) => src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[\s;{}(),])\/\/[^\n]*/g, '$1');
    const sagt = fs.readdirSync(wurzel, { recursive: true }).map((f) => String(f).replaceAll('\\', '/')).filter((f) => /\.tsx?$/.test(f) && !f.startsWith('wasser/'))
      .filter((f) => /synchronis/i.test(ohneKommentar(fs.readFileSync(new URL(f, wurzel), 'utf8')).replace(/'konto anmelden login google sync synchronisation [^']*'/, '')));   // (the search still finds the account under the old word)
    assert.deepEqual(sagt, [], `„synchronisiert“ statt „abgeglichen“ in: ${sagt.join(', ')}`);
    assert.match(fs.readFileSync(new URL('lib/workspace.ts', wurzel), 'utf8'), /Wird mit deinem Konto abgeglichen, sobald du angemeldet bist\./);
  }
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
// ---- amounts: grams and hours of two people add up ----
{
  const T = (m) => new Date(Date.UTC(2026, 11, 30, 10, m)).toISOString();
  const spool = { id: 's1', label: 'PETG', remainingGrams: 500, reservedGrams: 0 };
  const book = (s, g, m) => ({ ...s, remainingGrams: Math.max(0, s.remainingGrams - g), drawnAt: T(m), handBookings: [...(s.handBookings ?? []), { id: `hb${m}`, at: T(m), grams: g }], notes: `${s.notes ? s.notes + '\n' : ''}30.12.2026: ${g} g gebucht – ${m}` });
  const weigh = (s, g, m) => ({ ...s, remainingGrams: g, weighedAt: T(m) });
  const M = (b, m, t, x) => merge3(b, m, t, { coll: 'spools', ...x });
  let r = M(spool, book(spool, 40, 1), book(spool, 60, 2));
  assert.equal(r.value.remainingGrams, 400); assert.deepEqual(r.value.handBookings.map((x) => x.grams).sort(), [40, 60]); assert.deepEqual(r.kept, []); assert.equal(r.same, false);
  assert.equal(r.value.notes.split('\n').length, 2, 'both lines of the notes');
  r = M(book(spool, 40, 1), book(book(spool, 40, 1), 10, 3), book(book(spool, 40, 1), 60, 2)); assert.equal(r.value.remainingGrams, 390); assert.equal(r.value.notes.split('\n').length, 3);
  ok('Rolle: ich buche 40 g, sie bucht 60 g, von 500 bleiben 400, beide Buchungen stehen in der Liste');
  r = M(spool, book(spool, 40, 1), { ...book(spool, 40, 2) }); assert.equal(r.value.remainingGrams, 420);
  ok('... und zweimal dieselbe Menge sind zwei Buchungen');
  assert.equal(M({ ...spool, remainingGrams: 50 }, book({ ...spool, remainingGrams: 50 }, 40, 1), book({ ...spool, remainingGrams: 50 }, 30, 2)).value.remainingGrams, 0);
  assert.equal(M({ ...spool, remainingGrams: 100.1 }, book({ ...spool, remainingGrams: 100.1 }, 0.1, 1), book({ ...spool, remainingGrams: 100.1 }, 0.2, 2)).value.remainingGrams, 99.8);
  ok('... nie unter 0, und ohne Rechenreste');
  // the scales: a statement
  r = M(spool, weigh(spool, 300, 5), book(spool, 60, 2)); assert.equal(r.value.remainingGrams, 300); assert.deepEqual(r.kept, ['remainingGrams']);
  r = M(spool, book(spool, 60, 2), weigh(spool, 300, 5)); assert.equal(r.value.remainingGrams, 300); assert(!r.kept.includes('remainingGrams'));
  ok('Rest genau eingegeben, die Buchung davor steckt schon darin: 300 bleibt 300, auf beiden Seiten');
  r = M(spool, weigh(spool, 300, 5), book(spool, 60, 9)); assert.equal(r.value.remainingGrams, 240); assert.deepEqual(r.kept, []);
  r = M(spool, book(spool, 60, 9), weigh(spool, 300, 5)); assert.equal(r.value.remainingGrams, 240);
  ok('... was danach gebucht wurde, geht noch ab');
  assert.equal(M(spool, weigh(spool, 300, 5), weigh(spool, 310, 7)).value.remainingGrams, 310); assert.equal(M(spool, weigh(spool, 310, 7), weigh(spool, 300, 5)).value.remainingGrams, 310);
  ok('... zweimal gewogen: das spätere Gewicht gilt');
  r = M(weigh(spool, 300, 5), spool, book(weigh(spool, 300, 5), 40, 9)); assert.equal(r.value.remainingGrams, 460);
  ok('... das Wiegen hier zurückgenommen, dort 40 g gebucht: 500 weniger 40');
  // one stamp for the last booking does not tell which ones the scales had seen: every booking has its own time
  for (const [m, t] of [[weigh(spool, 460, 5), book(book(spool, 40, 1), 60, 9)], [book(book(spool, 40, 1), 60, 9), weigh(spool, 460, 5)]]) assert.equal(M(spool, m, t).value.remainingGrams, 400);
  for (const [m, t] of [[weigh(spool, 448, 5), book(weigh(spool, 450, 1), 50, 9)], [book(weigh(spool, 450, 1), 50, 9), weigh(spool, 448, 5)]]) assert.equal(M(spool, m, t).value.remainingGrams, 398);
  ok('... eine Buchung vor dem Wiegen, eine danach: nur die zweite geht ab, auch wenn beide gewogen haben');
  // the answer to a save was lost: what the account has is my own first booking
  r = M(spool, book(book(spool, 100, 1), 60, 3), book(spool, 100, 1)); assert.equal(r.value.remainingGrams, 340); assert.equal(r.value.handBookings.length, 2); assert.equal(r.value.notes.split('\n').length, 2);
  r = M(spool, book(book(spool, 100, 1), 60, 3), book(book(spool, 100, 1), 20, 4)); assert.equal(r.value.remainingGrams, 320); assert.equal(r.value.notes.split('\n').length, 3);
  assert.equal(M(spool, book(weigh(spool, 450, 1), 60, 3), weigh(spool, 450, 1)).value.remainingGrams, 390);
  ok('eine Buchung, die das Konto schon hat (die Antwort ging verloren), geht kein zweites Mal ab');
  // old entries without stamps, and lists that have no amounts
  assert.equal(M({ ...spool }, { ...spool, remainingGrams: 460 }, { ...spool, remainingGrams: 440 }).value.remainingGrams, 400);
  r = merge3(spool, { ...spool, remainingGrams: 460 }, { ...spool, remainingGrams: 440 }); assert.equal(r.value.remainingGrams, 460); assert.deepEqual(r.kept, ['remainingGrams']);
  assert.equal(merge3({ id: 'd', hoursTotal: 100 }, { id: 'd', hoursTotal: 102 }, { id: 'd', hoursTotal: 101.5 }, { coll: 'devices' }).value.hoursTotal, 103.5);
  assert.equal(merge3({ id: 'd', hoursTotal: 100 }, { id: 'd', hoursTotal: 102 }, { id: 'd', hoursTotal: 40, hoursSetAt: T(3) }, { coll: 'devices' }).value.hoursTotal, 40);
  ok('Druckstunden eines Druckers zählen zusammen, von Hand gesetzte gelten');

  // one print, ended on both sides
  const druck = { id: 'pr', spoolId: 's1', printerId: 'd', status: 'läuft', gramsPlanned: 50, startedAt: T(0), estimatedMinutes: 120 };
  const fertig = (g) => ({ ...druck, status: 'fertig', booked: true, gramsUsed: g, finishedAt: new Date(Date.UTC(2026, 11, 30, 12)).toISOString() });
  const b = { ...spool, reservedGrams: 50 }, geraet = { id: 'd', hoursTotal: 10 };
  const nach = (g, m) => ({ ...b, remainingGrams: b.remainingGrams - g, reservedGrams: 0, drawnAt: T(m) });
  const beide = (mg, tg) => { const mine = fertig(mg), theirs = fertig(tg), merged = merge3(druck, mine, theirs, { coll: 'prints' }).value; const p = [{ base: druck, mine, theirs, merged }];
    return { merged, s: M(b, nach(mg, 1), nach(tg, 2), { doubled: doubledBy(p, 'spools', 's1', b) }).value, d: merge3(geraet, { ...geraet, hoursTotal: 12, status: 'bereit' }, { ...geraet, hoursTotal: 12 }, { coll: 'devices', doubled: doubledBy(p, 'devices', 'd', geraet) }).value }; };
  let x = beide(50, 50); assert.equal(x.s.remainingGrams, 450); assert.equal(x.s.reservedGrams, 0); assert.equal(x.d.hoursTotal, 12);
  x = beide(40, 60); assert.equal(x.merged.gramsUsed, 40); assert.equal(x.s.remainingGrams, 460);
  ok('derselbe Druck auf zwei Geräten gebucht: seine Gramm und Stunden zählen einmal');
  // cancelled here, booked there: the booked one stands, what I had taken off comes back
  const ab = { ...druck, status: 'abgebrochen', gramsUsed: 20, finishedAt: T(30) }, th = fertig(50), m = merge3(druck, ab, th, { coll: 'prints' }); assert(m.booked);
  assert.equal(M(b, nach(20, 1), nach(50, 2), { doubled: doubledBy([{ base: druck, mine: ab, theirs: th, merged: m.value }], 'spools', 's1', b) }).value.remainingGrams, 450);
  ok('... hier abgebrochen, dort gebucht: es gilt die Buchung, einmal');

  // the scales and the prints: only a print the scales had not seen goes off, by the time it was booked (its end is hours before)
  { const at = (p, m) => ({ ...p, takenAt: T(m) }), sp = (g, r, m, w) => ({ ...b, remainingGrams: g, reservedGrams: r, ...(m ? { drawnAt: T(m) } : {}), ...(w ? { weighedAt: T(w) } : {}) });
    const C = (mine, theirs, p, l = [p]) => M(b, mine, theirs, countedBy(l, 'spools', 's1', b)).value.remainingGrams; const x40 = fertig(40);
    // booked by both, weighed by me in between
    assert.equal(C(sp(395, 0, 1, 5), sp(460, 0, 9), { base: druck, mine: at(x40, 1), theirs: at(x40, 9), merged: at(x40, 1) }), 395);
    // booked only there: after my weighing, before it, and a print the merge did not touch
    assert.equal(C(sp(395, 50, 0, 5), sp(460, 0, 9), { base: druck, mine: druck, theirs: at(x40, 9), merged: x40 }), 355);
    assert.equal(C(sp(395, 50, 0, 5), sp(460, 0, 3), { base: druck, mine: druck, theirs: at(x40, 3), merged: x40 }), 395);
    // (booked before the prints had a time of their own: the stamp of the spool, as until now)
    assert.equal(C(sp(395, 50, 0, 5), sp(460, 0, 9), { base: druck, mine: druck, theirs: x40, merged: x40 }), 355);
    const g = { id: 'd', hoursTotal: 10 }, h = countedBy([{ base: druck, mine: druck, theirs: at(x40, 9), merged: x40 }], 'devices', 'd', g);
    assert.equal(merge3(g, { ...g, hoursTotal: 200, hoursSetAt: T(5) }, { ...g, hoursTotal: 12 }, { coll: 'devices', ...h }).value.hoursTotal, 202);
    ok('gewogen und Drucke gebucht: ab geht, was nach dem Wiegen gebucht wurde und diese Seite nicht schon hat, ebenso Druckstunden'); }

  // chance: two sides, many steps, against one person who did it all in order
  let z = 7; const rnd = (k) => { z = (z * 1103515245 + 12345) % 2147483648; return z % k; };
  for (let run = 0; run < 3000; run++) {
    const start = { sp: { id: 's1', remainingGrams: 20000, reservedGrams: 0 }, pr: new Map() }; for (let i = 0; i < 3; i++) { start.pr.set('b' + i, { id: 'b' + i, spoolId: 's1', status: 'läuft', gramsPlanned: 100 + i }); start.sp.reservedGrams += 100 + i; }
    const seite = (wer) => { const s = { sp: start.sp, pr: new Map(start.pr) }; for (let i = 0; i < 1 + rnd(5); i++) { const g = 1 + rnd(90), what = rnd(4), k = 'b' + rnd(3), p = s.pr.get(k), at = T(rnd(500));
      if (what === 0) s.sp = { ...s.sp, remainingGrams: s.sp.remainingGrams - g, drawnAt: at };
      else if (what === 1 && p.status === 'läuft') { s.pr.set(k, { ...p, status: 'fertig', booked: true, gramsUsed: g }); s.sp = { ...s.sp, remainingGrams: s.sp.remainingGrams - g, reservedGrams: s.sp.reservedGrams - p.gramsPlanned, drawnAt: at }; }
      else if (what === 2 && p.status === 'läuft') { s.pr.set(k, { ...p, status: 'abgebrochen', gramsUsed: g }); s.sp = { ...s.sp, remainingGrams: s.sp.remainingGrams - g, reservedGrams: s.sp.reservedGrams - p.gramsPlanned, drawnAt: at }; }
      else if (what === 3) { const id = wer + i; s.pr.set(id, { id, spoolId: 's1', status: 'wartend', gramsPlanned: g }); s.sp = { ...s.sp, reservedGrams: s.sp.reservedGrams + g, heldAt: at }; } } return s; };
    const A = seite('a'), B = seite('t'); const fassungen = [], alle = new Map(B.pr);
    for (const [id, p] of A.pr) { const o = start.pr.get(id), t = B.pr.get(id); const v = p === o ? t : t === undefined || t === o ? p : merge3(o, p, t, { coll: 'prints' }).value; alle.set(id, v); if (o && p !== o) fassungen.push({ base: o, mine: p, theirs: t, merged: v }); }
    const hand = (s) => start.sp.remainingGrams - s.sp.remainingGrams - [...s.pr.values()].reduce((a, p) => a + (p.gramsUsed ?? 0), 0);
    const soll = start.sp.remainingGrams - hand(A) - hand(B) - [...alle.values()].reduce((a, p) => a + (p.gramsUsed ?? 0), 0), halt = [...alle.values()].filter((p) => ['läuft', 'wartend'].includes(p.status)).reduce((a, p) => a + p.gramsPlanned, 0);
    if (A.sp === start.sp || B.sp === start.sp) continue;
    const v = M(start.sp, A.sp, B.sp, { doubled: doubledBy(fassungen, 'spools', 's1', start.sp) }).value;
    assert.equal(v.remainingGrams, soll, `run ${run}`); assert.equal(v.reservedGrams, halt, `run ${run} reserved`);
  }
  ok('3000 zufällige Paare: Rest und Reservierung sind, was ein Einzelner nacheinander gebucht hätte');
}

// ---- a project comes back from the trash: its waiting prints wait again ----
{
  const at = '2026-12-30T10:00:00.000Z', p = { id: 'p1', deletedAt: at }, pr = (x) => ({ id: 'a', projectId: 'p1', status: 'abgebrochen', finishedAt: '2026-12-30T10:00:00.040Z', gramsPlanned: 20, ...x });
  const w = wokenPrints({ id: 'p1' }, p, [pr(), pr({ id: 'b', startedAt: at }), pr({ id: 'c', finishedAt: '2026-12-29T10:00:00.000Z' }), pr({ id: 'd', projectId: 'x' }), pr({ id: 'e', status: 'fertig', booked: true })]);
  assert.deepEqual(w.map((x) => [x.id, x.status, 'finishedAt' in x]), [['a', 'wartend', false]]);
  assert.equal(wokenPrints(p, { id: 'p1' }, [pr()]).length, 1); assert.equal(wokenPrints({ id: 'p1' }, { id: 'p1' }, [pr()]).length, 0);
  ok('Projekt aus dem Papierkorb zurück: nur die Drucke, die das Löschen aus der Reihe nahm, warten wieder');
}
// ---- two people, the same print ----
{
  const w = { id: 'x', name: 'Clip', status: 'wartend', spoolId: 'r', printerId: 'd', gramsPlanned: 100, estimatedMinutes: 60 }, los = { ...w, status: 'läuft', startedAt: '2026-12-30T10:00:00.000Z' }, P = (b, m, t) => merge3(b, m, t, { coll: 'prints' });
  const fertig = { ...los, status: 'fertig', booked: true, gramsUsed: 100, finishedAt: '2026-12-30T11:00:00.000Z' }, weg = { ...w, status: 'abgebrochen', finishedAt: '2026-12-30T10:05:00.000Z' }, andere = { ...w, spoolId: 'r2', gramsPlanned: 80, name: 'Clip 2' };
  let r = P(w, weg, los); assert.equal(r.value.status, 'läuft'); assert(r.stays && r.same); r = P(w, los, weg); assert.equal(r.value.status, 'läuft'); assert(r.back && !r.same); assert.equal('finishedAt' in r.value, false);
  ok('aus der Reihe genommen und gleichzeitig gestartet: der Druck läuft, egal wer zuerst da war');
  for (const an of [los, fertig]) { r = P(w, an, andere); assert.equal(r.value.spoolId, 'r'); assert.equal(r.value.gramsPlanned, 100); assert.equal(r.value.name, 'Clip 2'); assert(r.kept.includes('spoolId')); assert(!r.same); }
  r = P(w, andere, los); assert.equal(r.value.spoolId, 'r'); assert.equal(r.value.status, 'läuft'); assert.equal(r.value.name, 'Clip 2');
  assert.equal(P(w, los, { ...w, spoolId: undefined, material: 'PLA' }).value.spoolId, undefined); // (the spool was deleted there: the print does not name it any more)
  ok('andere Rolle eingetragen, während der Druck startete: er druckt mit der, mit der er gestartet ist');
  r = P(fertig, los, { ...fertig, projectId: 'p' }); assert.equal(r.value.booked, undefined); assert.equal(r.value.status, 'läuft'); assert.equal(r.value.projectId, 'p'); assert.equal(P(fertig, { ...fertig, projectId: 'p' }, los).value.booked, undefined);
  assert(P(los, { ...los, resultDue: true }, fertig).booked);
  ok('eine Buchung, die beide kannten, lässt sich zurücknehmen; eine, die hier niemand sah, bleibt');
  const t = touchedBy([{ base: w, mine: andere, theirs: los, merged: r.value }, { base: w, mine: w, theirs: { ...w, spoolId: 'r9' }, merged: w }]); assert.deepEqual([...t.spools].sort(), ['r', 'r2']); assert.deepEqual([...t.printers], ['d']);
  const d = { id: 'd', status: 'druckt' }; assert.equal(settlePrinter(d, [w, fertig]).status, 'bereit'); assert.equal(settlePrinter(d, [los]), d); assert.equal(settlePrinter({ ...d, status: 'bereit' }, [los]).status, 'druckt'); assert.equal(settlePrinter({ ...d, status: 'wartung' }, [los]).status, 'wartung');
  ok('ein Drucker druckt genau dann, wenn ein Druck auf ihm läuft');
}
// ---- an appointment: the moment and "whole day" are one value ----
{
  const a = { id: 'a', title: 'T', at: '2027-01-04T09:00:00.000Z' }, stunde = { ...a, at: '2027-01-05T23:30:00.000Z' }, tag = { ...a, at: '2027-01-08T00:00:00.000Z', allDay: true }, M = (m, t) => merge3(a, m, t, { coll: 'appointments' }).value;
  assert.deepEqual(M(stunde, tag), stunde); assert.deepEqual(M(tag, stunde), tag); assert.deepEqual(M({ ...a, title: 'Neu' }, tag), { ...tag, title: 'Neu' }); assert.deepEqual(M(tag, { ...a, title: 'Neu' }), { ...tag, title: 'Neu' });
  ok('Termin: wer ihn verlegt, bestimmt auch, ob er ganztägig ist');
}
// ---- an emptied list whose field is gone; a booking taken back twice; what was written before the trash ----
{
  const b = { id: 'r', remainingGrams: 460, handBookings: [{ id: 'h', at: '2026-12-30T10:00:00.000Z', grams: 40 }] }, back = { id: 'r', remainingGrams: 500 };
  let r = merge3(b, back, { ...b, remainingGrams: 400, handBookings: [{ id: 'h2', at: '2026-12-30T11:00:00.000Z', grams: 60 }, ...b.handBookings] }, { coll: 'spools' });
  assert.equal(r.value.remainingGrams, 440); assert.deepEqual(r.value.handBookings.map((h) => h.id), ['h2']); assert(!r.kept.includes('handBookings'));
  ok('die letzte Zeile einer Liste entfernt, dort kam eine dazu: die neue bleibt, die entfernte geht');
  r = merge3(b, back, { ...back, label: 'Neu' }, { coll: 'spools' }); assert.equal(r.value.remainingGrams, 500); ok('dieselbe Buchung auf beiden Seiten zurückgenommen: die Gramm kommen einmal zurück');
  r = merge3(base, with_(base, { notes: 'davor', deletedAt: '2026-12-30T11:00:00.000Z' }), with_(base, { name: 'Dort' }), { coll: 'projects' }); assert(r.stays && !r.same); assert.equal(r.value.notes, 'davor'); assert.equal(r.value.name, 'Dort'); assert(!r.value.deletedAt);
  r = merge3(base, with_(base, { deletedAt: '2026-12-30T11:00:00.000Z' }), with_(base, { name: 'Dort' }), { coll: 'projects' }); assert(r.stays && r.same); ok('hier weggeworfen, dort weiter bearbeitet: es bleibt, mit dem, was hier davor hineingeschrieben wurde');
}
// ---- sent, and no answer came ----
{
  const b = { id: 'p', name: 'Alt', notes: '', history: [], updatedAt: '1' }, sent = { ...b, notes: 'gestern', updatedAt: '2' }, A = (mine, theirs, s = [sent], c = 'projects') => agreedAfter(b, s, mine, theirs, c);
  assert.equal(A(b, { ...sent }), sent); assert.equal(A(b, { ...sent, name: 'Dort' }), sent); assert.equal(merge3(A(b, sent), b, sent).value.notes, ''); ok('im Konto steht, was ich schickte: es kam an, „Rückgängig“ gilt');
  assert.equal(A(sent, { ...b, name: 'Dort', updatedAt: '3' }), b); ok('es fehlt dort: es kam nie an und bleibt eine eigene Änderung');
  assert.equal(merge3(A(sent, { ...b, notes: 'heute', updatedAt: '3' }), sent, { ...b, notes: 'heute', updatedAt: '3' }).value.notes, 'heute'); ok('dort steht im selben Feld etwas Neueres: das bleibt');
  const zwei = { ...b, progress: 50, history: [{ id: 'h1' }] }; assert.equal(A(zwei, { ...b, progress: 50, history: [{ id: 'h2' }] }, [zwei]), b); ok('ein gleicher Wert allein beweist nichts: beide hakten etwas ab');
  assert.equal(agreedAfter(b, [null], null, null), undefined); assert.equal(agreedAfter(b, [sent], sent, null), b); assert.equal(agreedAfter(undefined, [sent], sent, { ...sent, name: 'x' }), sent); ok('gelöscht, und dort ist es weg: vereinbart ist nichts mehr');
  const p = { id: 'd', status: 'läuft', spoolId: 'r' }, ich = { ...p, status: 'fertig', booked: true, gramsUsed: 66, finishedAt: 'b' }; assert.equal(agreedAfter(p, [ich], ich, { ...ich, finishedAt: 'a' }, 'prints'), p); assert.equal(agreedAfter(p, [{ ...ich, takenAt: '9' }], ich, { ...ich, takenAt: '8' }, 'prints'), p); ok('derselbe Druck auf beiden Geräten beendet: die Buchung dort ist nicht meine, auch bei gleicher Endzeit');
}
{ // sent several times without an answer: what proves the arrival, and what does not (each case lost something in scripts/geschichten.mjs)
  const zeile = (id) => ({ id, title: id }), b = { id: 'p', name: 'Alt', progress: 0, history: [zeile('h0')] }, eins = { ...b, progress: 50, history: [zeile('h1'), zeile('h0')] }, zwei = { ...eins, progress: 0 };
  assert.equal(agreedAfter(b, [eins, zwei], zwei, { ...b, name: 'Dort', history: [zeile('x'), zeile('h0')] }, 'projects'), b); ok('zurück auf den alten Wert gestellt: dass er dort steht, beweist nichts');
  assert.equal(agreedAfter(b, [eins, { ...eins, notes: 'n' }], { ...eins, notes: 'n' }, { ...eins, name: 'Dort' }, 'projects'), eins); ok('nur das Erste ist angekommen: das Zweite gilt weiter als nicht gesendet');
  const ohne = { ...b, history: [zeile('h1')] }, mit = { ...b, history: [zeile('h1'), zeile('h0')] };
  assert.notEqual(agreedAfter(b, [ohne, mit], mit, { ...b, name: 'Dort' }, 'projects'), mit); ok('eine Zeile, die immer dort stand, beweist nicht, dass mein Stand angekommen ist');
  assert.notEqual(agreedAfter(b, [mit, b, mit, b], mit, { ...b, name: 'Dort' }, 'projects'), mit); ok('eine Zeile, die dort nie stand, fehlt nicht als Beweis');
  const N = { ...b, notes: 'Düse 0,6' }, F = { ...N, favorite: true }, dort = { ...b, favorite: true };
  assert.equal(agreedAfter(b, [N, F], F, dort, 'projects'), b); assert.equal(agreedAfter(b, [N, F], F, { ...dort, notes: 'Dort' }, 'projects'), F); assert.equal(agreedAfter(b, [N, F], F, { ...F, name: 'Dort' }, 'projects'), F); ok('das Letzte steht auch dort, das davor Geschickte fehlt: es war nicht meins, nichts davon kam an');
  assert.deepEqual(agreedAfter(b, [N], N, { ...b, notes: 'Küche' }, 'projects'), N); assert.equal(agreedAfter(b, [N], N, { ...b, notes: 'Küche' }, 'projects', false), b); ok('gehört, dass das Senden scheiterte: dann wird nicht geraten, beide schrieben etwas anderes');
  { const an = { id: 'a', status: 'läuft', startedAt: 'a' }, fertig = { ...an, status: 'fertig', booked: true, finishedAt: 'e' }, weg = { ...an, status: 'abgebrochen', finishedAt: 'e' }; assert.equal(merge3(fertig, weg, an, { coll: 'prints' }).value.finishedAt, 'e'); ok('gebucht, zurückgenommen, dann abgebrochen: der Druck hat ein Ende'); }
  const druck = (id, was, x) => ({ base: was, mine: x, theirs: x, merged: x }), lauf = { id: 'a', printerId: 'd', status: 'läuft', startedAt: '2026-12-31T10:00:00.000Z', estimatedMinutes: 60 }, aus = { ...lauf, status: 'fertig', booked: true, result: 'erfolg', finishedAt: '2026-12-31T11:00:00.000Z' };
  const meins = { ...druck('a', lauf, aus), shared: true, rev: 9 }, andere = druck('b', undefined, { ...aus, id: 'b' }), D = { id: 'd', hoursTotal: 100 }, r = (stunden, rev) => reckoned([meins, andere], false, rev, { coll: 'devices', id: 'd', agreed: D, theirs: { ...D, hoursTotal: stunden } })[0].theirs === aus;
  assert.deepEqual([r(102, 5), r(101, 12), r(105, 5), r(105, 12)], [true, false, false, true]); ok('ob mein Druck in den Stunden dort steckt, sagt zuerst die Zahl und nur sonst die Revision');
  const w = { id: 'd', status: 'wartend' }, l = { ...w, status: 'läuft', startedAt: 'a' }, e = { ...l, status: 'fertig', booked: true }, C = { coll: 'prints' };
  assert.equal(merge3(undefined, w, l, C).value, l); assert.equal(merge3(undefined, l, e, C).value, e); assert.equal(merge3(undefined, e, l, C).value, e); ok('ein neuer Druck in zwei Fenstern: der weitere Stand gilt');
}

// ---- a full list of bookings by hand (200): what falls out of it on both sides was not taken back by both ----
{
  const at = (i) => new Date(Date.parse('2026-12-01T08:00:00.000Z') + i * 60_000).toISOString(), hb = (i, grams = 5) => ({ id: `h${i}`, at: at(i), grams });
  const voll = { id: 'r', remainingGrams: 4000, reservedGrams: 0, drawnAt: at(199), handBookings: Array.from({ length: 200 }, (_, i) => hb(i)) };
  const bucht = (s, g, i) => ({ ...s, remainingGrams: s.remainingGrams - g, drawnAt: at(i), handBookings: [...s.handBookings, hb(i, g)].slice(-200) });
  let r = merge3(voll, bucht(voll, 40, 300), bucht(voll, 60, 301), { coll: 'spools' });
  assert.equal(r.value.remainingGrams, 3900); assert.equal(r.value.handBookings.length, 200); assert.deepEqual(r.value.handBookings.slice(-2).map((h) => h.grams).sort(), [40, 60]); assert.equal(r.value.handBookings[0].id, 'h2');
  r = merge3(voll, bucht(bucht(voll, 40, 300), 10, 302), bucht(voll, 60, 301), { coll: 'spools' }); assert.equal(r.value.remainingGrams, 3890); assert.equal(r.value.handBookings.length, 200);
  // (and what both really took back still counts once, in a full list as in a short one)
  const ohne = (s, i) => ({ ...s, remainingGrams: s.remainingGrams + 5, handBookings: s.handBookings.filter((h) => h.id !== `h${i}`) });
  r = merge3(voll, ohne(voll, 199), ohne(voll, 199), { coll: 'spools' }); assert.equal(r.value.remainingGrams, 4005);
  r = merge3(voll, bucht(ohne(voll, 199), 40, 300), ohne(voll, 199), { coll: 'spools' }); assert.equal(r.value.remainingGrams, 3965); assert.equal(r.value.handBookings.length, 200);
  ok('200 Handbuchungen: zwei neue zählen je einmal, die Liste bleibt bei 200, gemeinsam Zurückgenommenes zählt weiter einmal');
}

console.log(`${n} Gruppen bestanden`);
