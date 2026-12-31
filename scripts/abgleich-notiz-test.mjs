#!/usr/bin/env node
// What a closed window leaves behind: src/lib/abgleichNotiz.ts (the whole way through two windows: scripts/geschichten-test.mjs).
// node scripts/abgleich-notiz-test.mjs
import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs';
let room = Infinity; const all = new Map();
class Storage { getItem(k) { return all.get(k) ?? null; } setItem(k, v) { if (v.length > room) throw new Error('full'); all.set(k, v); } removeItem(k) { all.delete(k); } }
globalThis.localStorage = new Proxy(new Storage(), { get: (t, k) => (typeof t[k] === 'function' ? t[k].bind(t) : t[k]), ownKeys: () => [...all.keys()], getOwnPropertyDescriptor: (_, k) => (all.has(k) ? { configurable: true, enumerable: true, value: all.get(k) } : undefined) });
const { NOTE, asStates, dropNotes, followed, notesFor, outdated, writeNote } = await import('../src/lib/abgleichNotiz.ts');
let n = 0; const ok = (x) => { n += 1; console.log('OK  ' + x); }; const J = JSON.stringify; const note = (l, x = {}) => ({ userId: 1, wid: 7, at: '2026-12-31T10:00:00.000Z', l, ...x });
const t = (title) => ({ id: 't', title });

writeNote(localStorage, 'a', note([{ k: 'tasks/t', v: t('neu'), b: J(t('alt')) }])); writeNote(localStorage, 'b', note([{ k: 'tasks/t', v: t('davor') }], { at: '2026-12-31T09:00:00.000Z' })); writeNote(localStorage, 'c', note([{ k: 'tasks/t', v: t('fremd') }], { userId: 2 })); all.set(NOTE + 'x', '{kaputt');
assert.deepEqual(notesFor(1, 7, 'me').notes.map((x) => x.l[0].v.title), ['davor', 'neu']); assert.equal(notesFor(1, 7, 'a').notes.length, 1); assert.equal(notesFor(1, 8, 'me').notes.length, 0); ok('the notes of this account and this workshop, the oldest first, never the own one, and no unreadable one');
notesFor(1, 7, 'me').done(); assert.deepEqual([...all.keys()], [NOTE + 'c', NOTE + 'x']); dropNotes((x) => x.userId === 2); assert.deepEqual([...all.keys()], [NOTE + 'c']); dropNotes(); assert.equal(all.size, 0); ok('they go once they are laid in, and when the account goes');
writeNote(localStorage, 'a', note([{ k: 'tasks/t', v: t('x') }])); writeNote(localStorage, 'a', note([])); assert.equal(all.size, 0); room = 20; writeNote(localStorage, 'a', note([{ k: 'tasks/t', v: t('x') }])); assert.equal(all.size, 0); room = Infinity; ok('nothing waits, or there is no room: no note');
writeNote(localStorage, 'a', note([{ k: 'projects/p', v: { id: 'p', notes: 'x'.repeat(900_000) }, b: 'y'.repeat(900_000) }, { k: 'tasks/t', v: t('x') }])); const l = notesFor(1, 7, 'me').notes[0].l; assert.equal(l[0].b, ''); assert.equal('b' in l[1], false); dropNotes(); ok('a very large one goes without what was agreed, and says that something was');

writeNote(localStorage, 'a', note([{ k: 'tasks/t', v: t('x') }], { rev: 6 })); let f = notesFor(1, 7, 'me', 5); assert.equal(f.notes.length, 0); assert.ok(f.later); f.done(); assert.ok(all.has(NOTE + 'a')); f = notesFor(1, 7, 'me', 6); assert.equal(f.notes.length, 1); assert.ok(!f.later); f.done(); ok('a note from a window that had loaded more waits until this one has, too');

const now = { tasks: [t('alt'), { id: 'z', title: 'z' }], settings: { theme: 'hell' } }; const base = (b) => b;
const s = asStates(now, [{ k: 'tasks/t', v: t('neu'), b: J(t('alt')) }, { k: 'tasks/neu', v: { id: 'neu', title: 'n' } }, { k: 'tasks/z', v: null, b: J({ id: 'z', title: 'z' }) }], base);
assert.deepEqual(s.base.state.tasks.map((x) => x.id), ['t', 'z']); assert.deepEqual(s.mine.state.tasks, [t('neu'), { id: 'neu', title: 'n' }]); assert.equal(s.theirs.state.tasks, now.tasks); assert.equal(s.base.state.tasks[1], now.tasks[1]); ok('three versions of the workshop: before, as the closed window left it, as it is here');
assert.equal(asStates(now, [{ k: 'tasks/t', v: t('alt') }, { k: 'tasks/t', v: t('q'), in: true }, { k: 'fremd/x', v: { id: 'x' } }], base), null); ok('nothing new in it: nothing is touched');

writeNote(localStorage, 'a', note([{ k: 'tasks/t', v: t('erst'), s: ['1'] }, { k: 'tasks/u', v: { id: 'u' } }])); const of = { u: 1, w: 7 }; followed(() => outdated([['tasks/t', J(t('erst'))]], of)); assert.ok(notesFor(1, 7, 'me').notes[0].l[0].v); outdated([['tasks/t', J(t('anders'))]], of); outdated([['tasks/t', J(t('erst'))]], { u: 1, w: 8 }); outdated([['tasks/t', J(t('erst'))]], {}); assert.ok(notesFor(1, 7, 'me').notes[0].l[0].v);
outdated([['tasks/t', J(t('erst'))], ['tasks/u', J({ id: 'u' })]], of); assert.deepEqual(notesFor(1, 7, 'me').notes[0].l, [{ k: 'tasks/t', s: ['1'], in: true }]); ok('a window that goes on from a note and changes the entry: the older word is not laid over the newer one (and opening another workshop changes nothing in it)');

const tor = readFileSync(new URL('../server/tor.js', import.meta.url), 'utf8'), stays = new RegExp(/STAYS = \/(.*?)\/;/.exec(tor)[1]); assert.ok(tor.includes("const APP = '3druckwerkbank:'") && !stays.test((NOTE + 'abc').slice('3druckwerkbank:'.length))); ok('the gate of a private site clears the notes with the workshop');
console.log(`${n} passed`);
