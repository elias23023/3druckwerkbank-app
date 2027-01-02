/**
 * Gemeinsame Werkstatt (Node.js-Server): Abgleich je Eintrag statt als ein großer Block, mit Live-Kanal.
 * Der Store ist die lokale Kopie der gerade gewählten Werkstatt. Geänderte Einträge gehen kurz nach der Eingabe einzeln zum Server
 * (`/workshops/:id/ops`); Änderungen anderer kommen über Server-Sent Events an und werden nachgeladen (`/items?since=`).
 * Regeln: Trifft eine fremde Änderung auf einen Eintrag mit eigener, noch nicht gesendeter Änderung, wird beides Feld für Feld
 * zusammengeführt (src/lib/zusammenfuehren.ts); wo beide dasselbe Feld verschieden geändert haben, bleibt die eigene Fassung, und das
 * wird gesagt. Der Server speichert eine Änderung nicht, wenn jemand den Eintrag nach dem hier bekannten Stand (`base`) geschrieben
 * hat: Dann wird nachgeladen, zusammengeführt und neu gesendet.
 * Beim ersten Abgleich der persönlichen Werkstatt mit Daten auf beiden Seiten entscheidet der Nutzer.
 */
import { useSyncExternalStore } from 'react';
import { loadBambu, setLeseRolle, setRollenwerk } from './bambu';
import { rollenAbgleich, bibliothekAbgleich } from './bambuRollen';
import { abgleichBeleg, fensterRegeln, useStore, flushStore, storeStands, storeWriteFailed, suggestedProgress } from '../store';
import type { PersistedState, PrintJob, Project } from '../types';
import { rollenVon } from './druckteile.ts';
import { basesOff, keepRecord } from './abgleichBasis';
import { NETZ } from './verbindung';
import { asStates, dropNotes, followed, holdWindow, isFollowing, isGone, keepNote, NOTE, noteOwners, notesFor, whenGone, writeNote, type Line } from './abgleichNotiz';
import { drueber } from './speicher';
import { internals as c } from './cloud';
import { batches, Calm, connectionSentence, HintQueue, MERGE_GIVEN_UP, Refusals, refusalNotice, retryDelay, retrySentence, Rounds, unsentKeys, withRole, type Op, type Rejected } from './syncBatch';
import { agreedAfter, countedBy, entryWords, foreignNotice, foreignWhat, memberWords, merge3, mergeNotice, over, quietChange, reckoned, sameValue, settleOneSided, ungebucht, settlePrinter, settleProject, settleSpool, touchedBy, wokenPrints, type Entry, type Foreign, type Printed, type Told } from './zusammenfuehren';
import { isDemo } from './workspace';
import { DEFAULT_SETTINGS } from '../seed';
import { clearFileCache } from './pwa';
import { allowPhotoMove } from './staging';
import { entryTarget, lookAt } from './eintragZiel';
import { dropNotice, offer, renewNotice } from './notice';
import { leaveSheetForCommand } from './verlauf';
import { navigate, parseHash } from '../router';

const COLLS = ['projects', 'devices', 'spools', 'tasks', 'prints', 'reports', 'appointments', 'shopping', 'energy'] as const;
export type Role = 'owner' | 'editor' | 'reader';
export const ROLE_LABEL: Record<Role, string> = { owner: 'Eigentümer', editor: 'Bearbeiter', reader: 'Leser' };
export interface Workshop { id: number; name: string; personal: boolean; role: Role; members: number }
export interface Member { id: number; email: string; name?: string | null; avatar?: string | null; role: Role }
export interface LiveState {
  on: boolean; workshops: Workshop[]; activeId: number | null; role: Role | null; members: Member[]; invites: { email: string; role: Role }[]; online: boolean;
  /** Entries of the open workshop that the server did not take. They lie in this browser only. An entry leaves the list when it is changed (it is then sent again) or when the server takes it. */
  rejected: Rejected[];
  /**
   * How many entries lie in this browser and not in the account, counted after each round of the sync (so not while a change
   * waits its 0.7 s). Refused entries count. It stays true after the sync has stopped: a session that ended (401) leaves the
   * number of entries that wait here for the next sign-in.
   */
  waiting: number;
}

let live: LiveState = { on: false, workshops: [], activeId: null, role: null, members: [], invites: [], online: false, rejected: [], waiting: 0 };
setLeseRolle(() => live.role === 'reader');
setRollenwerk({ rollenAbgleich, bibliothekAbgleich });   // (bambu.ts stands in the main script and does not bring the reckoning of the spools itself)
const subs = new Set<() => void>();
const setLive = (p: Partial<LiveState>) => { live = { ...live, ...p }; subs.forEach((l) => l()); };
export function useLive(): LiveState { return useSyncExternalStore((l) => { subs.add(l); return () => subs.delete(l); }, () => live); }
/** The state right now, for code outside React (the hook above is for components). */
export const liveNow = (): LiveState => live;

type Item = { coll: string; id: string; rev: number; value: Record<string, unknown> | null; /** the account that wrote it last (a server before 30.12. names none) */ by?: number | null };
type ItemsAnswer = { rev: number; role: Role; items: Item[] };
type Values = Map<string, unknown>;
interface Meta {
  userId: number; wid: number; rev: number; hashes: Record<string, string>; /** the own settings are kept on this device only (see `shut`) */ shut?: boolean;
  /**
   * Entries changed here and not sent yet: what was agreed on them last (as text). After a reload this is what tells "they
   * changed the name, I changed the note" from "we both changed everything" (`open`). Only for entries that wait, and only
   * small ones (`basesNow`): an entry without it is merged as a whole (mine stays, and that is said).
   * While the sync does not run (the app opened without network, the session ended) the first change of an entry puts its
   * base here as well: src/lib/abgleichBasis.ts, in the main bundle.
   */
  bases?: Record<string, string>;
  /** the workshop beside this record carries a mark (src/lib/speicher.ts `WILL_MARKE`) */ marke?: 1;
}
/** The record beside the workshop of THIS window (key 3druckwerkbank:live; `abgleichBeleg` in src/store.ts says why it is never read from the storage here). */
const readMeta = (): Meta | null => { try { return JSON.parse(abgleichBeleg.lies() ?? 'null'); } catch { return null; } };
const activeKey = (uid: number) => `3druckwerkbank:werkstatt:${uid}`;
const clientId = Math.random().toString(36).slice(2, 12);

let userId = 0, wid = 0, rev = 0, gen = 0;
let acked = 0; // the newest revision a save of this window was answered with: its agreed entries are that far, though the rest may not be loaded yet (`rev`)
let es: EventSource | null = null;
let unsub: (() => void) | null = null;
let timer: ReturnType<typeof setTimeout> | null = null, retry: ReturnType<typeof setTimeout> | null = null, pullTimer: ReturnType<typeof setTimeout> | null = null, moveTimer: ReturnType<typeof setTimeout> | null = null;
let pushing: Promise<void> | null = null, again = false, applying = false, armed = false;
let behind = false; // somebody else wrote while a push was on its way: fetched as soon as it is done
let retryFn: (() => void) | null = null, tries = 0; // what the pause before the next try waits for; "online" and the return to the tab do it at once
// The own settings were refused (a reader at a server that takes nothing from readers): they stay as they are in this browser
// and are not sent again while this workshop is open. Not a refused entry: nothing is wrong, and nothing is said.
let shut = false;
let noticeId = 0, noticeKey = ''; // the hint about a refused entry that is up, and the entry it names
const synced = new Map<string, string>();   // Eintrag -> zuletzt abgeglichener Inhalt (als Text), so wie er lokal aussieht
let lastObj = new Map<string, unknown>();    // Eintrag -> Objekt, das zuletzt geprüft wurde (erspart das Vergleichen unveränderter Einträge)
let pendingRemote: Values | null = null;     // Stand aus dem Konto, solange der Nutzer beim ersten Abgleich noch nicht gewählt hat
let heldBack: (() => void) | null = null;    // the account's state waits: what lies here is nowhere else and could not be kept (`keepsNothing` in `open`)

/** Alle Einträge des Stores als flache Liste: „liste/kennung“ -> Eintrag; die Einstellungen als eigener Eintrag je Mitglied. */
function items(uid = userId): Values {
  const s = useStore.getState() as unknown as Record<string, unknown>; const m: Values = new Map();
  for (const coll of COLLS) for (const it of (s[coll] as { id: string }[] | undefined) ?? []) m.set(`${coll}/${it.id}`, it);
  m.set(`settings/u${uid}`, s.settings); return m;
}
const own = () => `settings/u${userId}`;
function toState(m: Values): PersistedState {
  const out: Record<string, unknown> = { version: 1 }; for (const coll of COLLS) out[coll] = [];
  for (const [k, v] of m) { const i = k.indexOf('/'); const coll = k.slice(0, i); if (coll === 'settings') out.settings = v; else (out[coll] as unknown[]).push(v); }
  return out as unknown as PersistedState;
}
const fromAnswer = (r: ItemsAnswer): Values => { const m: Values = new Map(); for (const it of r.items) if (it.value !== null) m.set(`${it.coll}/${it.id}`, it.value); return m; };
const hasContent = (m: Values) => [...m.keys()].some((k) => !k.startsWith('settings/'));
const count = (m: Values) => { const n = (p: string) => [...m.keys()].filter((k) => k.startsWith(p)).length; return { projects: n('projects/'), spools: n('spools/'), devices: n('devices/') }; };

/** Stand in den Store legen; danach gilt alles außer `keep` als abgeglichen. */
function apply(m: Values, keep: Set<string> = new Set(), andere = false) {
  // (another workshop: the record of the one before goes first. Beside the new one it would say "all of this was changed here")
  if (andere) abgleichBeleg.setze(null);
  applying = true; basesOff(true); try { useStore.getState().applyLive(toState(m), andere); } finally { applying = false; basesOff(false); }
  const cur = items(); const seen = lastObj; lastObj = new Map();
  for (const k of [...synced.keys()]) if (!keep.has(k) && !cur.has(k)) synced.delete(k);
  // (an entry that is still the same object was compared before and is not written out again: the store keeps unchanged entries, `normalizeOver`)
  for (const [k, v] of cur) if (!keep.has(k)) { if (!(seen.get(k) === v && synced.has(k))) synced.set(k, JSON.stringify(v)); lastObj.set(k, v); }
}
const refused = new Refusals();
const rounds = new Rounds(); // entries the server did not store because somebody else wrote them meanwhile: how often in a row
/** What differs from the agreed state. `all`: also the own settings while they are `shut` (they are not sent, but they are still this browser's and win over what arrives). */
function diff(all = false): Op[] {
  const cur = items(); const ops: Op[] = []; const skip = shut && !all ? own() : '';
  for (const [k, v] of cur) { if (k === skip || (lastObj.get(k) === v && synced.has(k))) continue; const text = JSON.stringify(v); if (synced.get(k) !== text) ops.push({ key: k, value: v, text }); else lastObj.set(k, v); }
  for (const k of synced.keys()) if (!cur.has(k)) ops.push({ key: k, value: null });
  return ops;
}
/** The checksum of what is agreed on an entry, reckoned once per content: `saveMeta` runs after every push, over every entry of the workshop. */
const sums = new Map<string, [text: string, sum: string]>();
const sumOf = (k: string, text: string) => { const had = sums.get(k); if (had && had[0] === text) return had[1]; const sum = c.hash(text); sums.set(k, [text, sum]); return sum; };
function saveMeta() {
  flushStore(true); // a large workshop is written a moment later than it changes: the record below must not be newer than the workshop it speaks of
  // the store itself could not be written (storage full): without this record the next start takes the safe way (ask, or take the server's state)
  // instead of sending the old stored copy as own changes and deletions
  // (the room the record took may be what the workshop needed: tried once more). The same when the workshop is no longer there (another window took
  // it out): a record beside nothing says "all of it was deleted here", and the next start would delete it in the account.
  if (storeWriteFailed || !storeStands()) { abgleichBeleg.setze(null); basesFor = ''; if (!storeWriteFailed) return; flushStore(true); if (storeWriteFailed || !storeStands()) { if (storeWriteFailed) c.setOnlyInAccount({ userId, wid }, (k) => { const t = synced.get(k); return !!t && t !== '\u0000'; }); return; } }
  c.setOnlyInAccount(null);
  if (sums.size > synced.size + 500) sums.clear(); // (entries of a workshop that was open before)
  const hashes: Record<string, string> = {}; for (const [k, v] of synced) hashes[k] = sumOf(k, v);
  const bases = basesNow(); basesFor = bases ? Object.keys(bases).join('\n') : '';
  const record = (b?: Record<string, string>) => JSON.stringify({ userId, wid, rev, marke: 1, hashes, ...(shut ? { shut } : {}), ...(b ? { bases: b } : {}) } satisfies Meta);
  // (full storage: once more without the bases, see `keepRecord`; the record is then asked for again when the list of waiting entries changes)
  if (keepRecord((t) => abgleichBeleg.setze(t), record, bases) !== 'ganz') basesFor = '';
  if (noted && !waitingSome()) forgetNote(); // all of it is in the account now
}
// The agreed state of the entries that wait here, for the record (`Meta.bases`). Small ones only: a project with embedded
// photos would fill the browser's storage a second time.
const BASE_ONE = 150_000, BASE_ALL = 600_000;
let basesFor = ''; // the entries the record holds a base for (so it is written anew only when that list changes)
function waitingBases(): string[] { return diff(true).map((o) => o.key).filter((k) => { const t = synced.get(k); return !!t && t !== '\u0000' && t.length <= BASE_ONE; }); }
function basesNow(): Record<string, string> | undefined {
  const out: Record<string, string> = {}; let size = 0;
  for (const k of waitingBases()) { const t = synced.get(k)!; if (size + t.length > BASE_ALL) continue; out[k] = t; size += t.length; }
  return size ? out : undefined;
}
// ---- closed with something unsent (src/lib/abgleichNotiz.ts) ----
/**
 * What was sent without hearing whether it arrived: the answer was lost, or the page went while it was on its way. The next
 * fetch tells: what the account shows of it counts as agreed (`agreedAfter`). Otherwise taking it back here ("Rückgängig") would
 * meet our own change as a foreign one and lose against it. Text per send, the oldest first; '' is a deletion.
 */
const unsure = new Map<string, string[]>(); let unsureOf = 0; // (of this workshop)
/**
 * New entries that came from another window of this browser: both windows send them. As they came is what this one goes by when the
 * account has more of them already; without it the older copy here would count as my change of all of it. (Not for what carries
 * amounts: those are reckoned from the last agreed state.)
 */
const handed = new Map<string, string>();
const hand = () => { for (const o of diff()) if (o.text && !synced.has(o.key) && !/^(prints|spools|devices)\//.test(o.key)) handed.set(o.key, o.text); };
const failed = new Set<string>(); // (of those: heard to fail on a page that lived, so it most likely never left. Without it: the page went, and what it sent on going usually arrives)
const unheard = (o: Op, how?: 'failed') => { if (how) failed.add(o.key); else failed.delete(o.key); const l = unsure.get(o.key) ?? [], t = o.value === null ? '' : o.text!; if (l[l.length - 1] !== t) unsure.set(o.key, [...l, t].slice(-4)); };
const heard = (t: string[]) => t.map((x) => (x ? parseBase(x) ?? null : null));
let noted = false;
let flying: Op[] = []; // on its way to the server right now
const waitingSome = () => diff(true).length > 0 || unsure.size > 0;
const forgetNote = () => { if (!noted) return; noted = false; writeNote(localStorage, clientId, null); };
/** What waits in this window. Before the workshop is loaded: from the record, as `waitingOnDevice` counts it. */
function lines(): Line[] {
  const meta = armed ? null : readMeta(); if (!armed && (!meta || meta.userId !== userId || (wid && meta.wid !== wid))) return [];
  const cur = items(); const keys = new Set([...(armed ? diff(true).map((o) => o.key) : unsentKeys(meta!.hashes ?? {}, cur, c.hash)), ...unsure.keys()]);
  return [...keys].map((k) => { const b = armed ? synced.get(k) : meta!.bases?.[k] ?? (Object.hasOwn(meta!.hashes, k) ? '' : undefined), s = unsure.get(k); return { k, v: cur.get(k) ?? null, ...(b === undefined ? {} : { b: b === '\u0000' ? '' : b }), ...(s ? { s, ...(failed.has(k) ? { f: true as const } : {}) } : {}) }; });
}
function leaveNote() { const l = lines(); noted = l.length > 0; writeNote(localStorage, clientId, l.length ? { userId, wid: wid || readMeta()!.wid, rev: armed ? Math.max(rev, acked) : readMeta()?.rev, at: new Date().toISOString(), l } : null); }
/** Lays lines of a note over the workshop in this window: three versions of each entry, as between two windows without an account. */
function layIn(l: readonly Line[]) {
  const states = asStates(Object.fromEntries(Object.entries(useStore.getState()).filter(([k]) => k === 'settings' || (COLLS as readonly string[]).includes(k))), l.map((x) => (x.k === own() ? { ...x, k: 'settings/' } : x)),
    (base, sent, mine, theirs, coll, guess) => agreedAfter(base, sent, mine, theirs, coll, guess));
  if (states) useStore.getState().applyLive({ ...useStore.getState(), ...(drueber(states.base, states.mine, states.theirs, fensterRegeln.eintrag, fensterRegeln.passt).state as PersistedState) });
}
/** What waits here before a workshop is taken over that never saw it; afterwards it is laid in again where that one holds the agreed state. */
c.setWaitingAgain(() => {
  const was = armed ? diff() : [];
  return () => { const cur = items(); layIn(was.filter((o) => (cur.has(o.key) ? JSON.stringify(cur.get(o.key)) : undefined) === synced.get(o.key)).map((o) => ({ k: o.key, v: o.value, b: synced.get(o.key) ?? '' }))); };
});
/**
 * The workshop in this browser is about to be replaced by the one of another account (or another one of this account). What its
 * record knows to be unsent stays as a note for its return. Answers how many entries that are, or -1 when there is no room for them.
 */
function keepUnsent(meta: Meta): number {
  const cur = items(meta.userId), sk = `settings/u${meta.userId}`, has = (k: string) => Object.hasOwn(meta.hashes ?? {}, k);
  const keys = unsentKeys(meta.hashes ?? {}, cur, c.hash).filter((k) => k !== sk || (!meta.shut && has(k))); if (!keys.length) return 0;
  const l = keys.map((k): Line => ({ k, v: cur.get(k) ?? null, ...(has(k) ? { b: meta.bases?.[k] ?? '' } : {}) }));
  return keepNote(localStorage, `konto-${meta.userId}-${meta.wid}-${Date.now().toString(36)}`, { userId: meta.userId, wid: meta.wid, rev: meta.rev, at: new Date().toISOString(), given: true, l }) ? keys.filter((k) => k !== sk).length : -1;
}
let noteLater = false; // (a note knows more of the account than this window: after the next fetch)
/** Takes over what other windows of this browser left behind. Answers what they had sent without an answer (`open` asks the account about it). */
function takeNotes(): Map<string, string[]> {
  const sent = new Map<string, string[]>(); const { notes, later, done } = notesFor(userId, wid, clientId, armed ? rev : readMeta()?.rev, (w) => gone.has(w)); noteLater = later; if (!notes.length) return sent;
  for (const n of notes) { layIn(n.l); for (const x of n.l) if (x.s) { sent.set(x.k, x.s); if (x.f) failed.add(x.k); else failed.delete(x.k); if (armed) unsure.set(x.k, [...unsure.get(x.k) ?? [], ...x.s].slice(-4)); } }
  flushStore(true); if (!storeWriteFailed) done(); // (not before it stands in the browser's storage)
  return sent;
}
// Only what a window left behind that is gone: one that is merely hidden holds its changes itself (`isGone`). It is taken over the moment it goes.
const gone = new Set<string>(), watched = new Set<string>();
async function askWindows() {
  for (const { window: w } of noteOwners(userId, clientId)) {
    if (gone.has(w)) continue; if (await isGone(w)) { gone.add(w); continue; }
    if (!watched.has(w)) { watched.add(w); whenGone(w, () => { watched.delete(w); gone.add(w); fetchNotes(); }); }
  }
}
function fetchNotes() { if (armed && !c.leaving()) { takeNotes(); if (noteLater) void pull(gen); } }
const onStorage = (e: StorageEvent) => { if (armed && e.key?.startsWith(NOTE) && e.newValue !== null) void askWindows().then(fetchNotes); };
/** Something typed without a network lies here for another workshop of this account: it goes there only when that one is opened. */
function sayElsewhere() {
  const n = noteOwners(userId, clientId).filter((x) => x.wid !== wid && x.count && (x.given || gone.has(x.window))), w = live.workshops.find((x) => x.id === n[0]?.wid); if (!w) return;
  const many = n.filter((x) => x.wid === w.id).reduce((s, x) => s + x.count, 0);
  const id = offer(many === 1 ? `Eine Änderung für „${w.name}“ ist noch nicht im Konto. Öffne die Werkstatt, dann geht sie hin.` : `${many} Änderungen für „${w.name}“ sind noch nicht im Konto. Öffne die Werkstatt, dann gehen sie hin.`, 'Öffnen', () => { dropNotice(id); void switchWorkshop(w.id); }, true); quiet.add(id);
}
/**
 * Entries that lie in this browser and not in the account. While the sync runs: what differs from the agreed state. Without it
 * (signed out, session ended, not loaded yet): read from the record the last sync left here, so it is true after a reload too.
 */
export function waitingOnDevice(): number {
  if (armed) return diff().length;
  const meta = readMeta(); if (isDemo || !meta) return 0;
  const sk = `settings/u${meta.userId}`;
  return unsentKeys(meta.hashes ?? {}, items(meta.userId), c.hash).filter((k) => !(meta.shut && k === sk)).length;
}
/** Keeps what the live state says in step with the lists in here: the refused entries, and how many entries wait on this device. */
function publish(waiting = waitingOnDevice()) {
  const rejected = refused.list;
  if (noticeId && !rejected.some((r) => `${r.coll}/${r.id}` === noticeKey)) { dropNotice(noticeId); noticeId = 0; } // settled: the hint about it has nothing to offer
  if (waiting !== live.waiting || JSON.stringify(rejected) !== JSON.stringify(live.rejected)) setLive({ rejected, waiting });
}
/**
 * Ein Druck, der im Konto schon gebucht ist, während er hier noch läuft: Dieser Browser hat das Buchen verpasst (zu, ohne Verbindung) und
 * seinen alten Stand nur selbst berührt (`tickPrints` setzt „Zeit abgelaufen“). Der alte Stand darf den gebuchten nicht ersetzen,
 * sonst läuft der Druck wieder, lässt sich ein zweites Mal buchen und zieht das Material doppelt ab.
 * `agreed`: der zuletzt abgeglichene Stand. War er schon gebucht, hat dieser Browser die Buchung zurückgenommen („Rückgängig“): eine
 * Änderung wie jede andere.
 */
const settled = (k: string, local: unknown, remote: unknown, agreed: unknown) => k.startsWith('prints/') && [remote, local, agreed].map((v) => (v as { booked?: boolean } | null | undefined)?.booked === true).join() === 'true,false,false';
const base = () => `/workshops/${wid}`;
// A hint of the sync must never take a "Rückgängig" away: every new hint in the store replaces the one before, and the offer to
// take a deletion back goes with it (src/store.ts `showToast`). So what the sync has to say waits until that hint has had its
// time (and what followed it, "Wiederhergestellt"), then comes, one after the other (`HintQueue`, src/lib/syncBatch.ts).
const hints = new HintQueue({
  current: () => useStore.getState().ui.toast,
  show: (text) => useStore.getState().toast(text),
  subscribe: (heard) => useStore.subscribe(heard),
});
const toast = (text: string) => hints.say(text);
/**
 * "Ansehen" in the hint about a refused entry: to the place where the entry can be changed. A sheet with typed input asks first,
 * as for the search. Answers whether the hint is done with (`lookAt`): not while the sheet asks.
 */
function look(coll: string, id: string): boolean {
  return lookAt(entryTarget(coll, id, useStore.getState()), {
    gone: () => toast('Diesen Eintrag gibt es hier nicht mehr.'),
    leave: leaveSheetForCommand,
    go: (to) => { if (to.hash) navigate(parseHash(to.hash)); if (to.sheet) useStore.getState().openSheet(to.sheet); },
  });
}
/** Says newly refused entries once, with the way to the first of them. The same content is not said again (`Refusals.fresh`). */
function tell(all = false) {
  const fresh = all ? refused.named : refused.fresh(); const text = refusalNotice(fresh); if (!text) return;
  const { coll, id } = fresh[0]; noticeKey = `${coll}/${id}`;
  // The hint goes only when the step was taken. A sheet that asks "Eingaben verwerfen?" first opened nothing: the hint stays
  // for a second try and gets its time anew (the same content is never said again, so nothing else would bring it back).
  const n = offer(text, 'Ansehen', () => { if (look(coll, id)) dropNotice(n); else renewNotice(n); }); noticeId = n;
}
/** A quiet hint with "Ansehen" where the entry can be looked at, without the step where it cannot (it is gone, or it has no place). */
function sayCalm(text: string, at?: { coll: string; id: string }) {
  if (!at || !entryTarget(at.coll, at.id, useStore.getState())) { toast(text); return; }
  const n = offer(text, 'Ansehen', () => { if (look(at.coll, at.id)) dropNotice(n); else renewNotice(n); }, true); quiet.add(n);
}
// The quiet hints that were offered (up, or waiting for their turn). They speak of the workshop that is open: when another one
// is opened or the sync stops they go, or "Ansehen" led into a workshop that does not have the entry, with a member's name
// from a copy that has just left this browser.
const quiet = new Set<number>();
function hush() { news.clear(); for (const n of quiet) dropNotice(n); quiet.clear(); }
/** What other members changed without touching anything of mine: one quiet hint, and not more often than every 10 s. */
const news = new Calm<Foreign>(10_000, (list) => {
  const text = foreignNotice(list); if (!text) return;
  sayCalm(text, list.length === 1 && list[0].what !== 'weg' ? list[0] : undefined);
});
/** One entry both sides changed: theirs as it arrived, who wrote it, and what this browser had agreed on last (as text; unknown without). */
type Clash = { key: string; theirs: Record<string, unknown> | null; by?: number | null; rev?: number; base?: string; /** `base` is what this browser had sent: it arrived (`agreedAfter`) */ arrived?: boolean };
/** A merged entry for the hint, with the account that wrote the other version (the name follows when the members are known: `named`). */
type ToldBy = Told & { by?: number | null };
const named = (list: ToldBy[]): Told[] => list.map((t) => (t.who || t.by === null || t.by === undefined ? t : { ...t, who: memberWords(t.by, live.members) }));
/** Prints this browser sent and the server left as they were (somebody had ended them already): what both knew and what was sent, until the pull that follows. */
const heldPrints = new Map<string, { base: Entry | undefined; mine: unknown; /** it was stored */ sent?: boolean }>();
const parseBase = (t?: string | null): Entry | undefined => { if (!t || t === '\u0000') return undefined; try { return JSON.parse(t) as Entry; } catch { return undefined; } };
/**
 * Lays together what both sides changed (src/lib/zusammenfuehren.ts). `cur`: the state as it shall be apart from the clashes
 * (my copy of each clashing entry is still in it), `pending`: the entries with unsent changes of this browser, `printed`: the
 * prints that arrived and are no clash (those only changed here are added below).
 * Their version goes into the store first, through the same door as all foreign data (`applyLive`, normalizeState): how it
 * looks here is what the merged entry is compared with from then on, so only a real difference is sent. Then the merged
 * entries follow, as changes of this browser. Answers what is worth saying.
 */
function mergeIn(cur: Values, clashes: Clash[], pending: Set<string>, printed: Printed[] = [], revs?: ReadonlyMap<string, number>): ToldBy[] {
  const mine = clashes.map((x) => (cur.get(x.key) ?? null) as Entry | null);
  const first: Values = new Map(cur); const rest = new Set(pending);
  for (const x of clashes) { rest.delete(x.key); if (x.theirs === null) first.delete(x.key); else first.set(x.key, x.theirs); }
  apply(first, rest);
  const seen = items(); const next: Values = new Map(seen); const keep = new Set(rest); const told: ToldBy[] = []; let moved = false; // (`moved`: something in `next` is not what `first` was; the number of waiting entries does not tell, they may have waited before)
  const put = (k: string, v: Entry | null) => { keep.add(k); moved = true; if (v === null) next.delete(k); else next.set(k, v); };
  // The prints first: grams and hours are added up from both sides (AMOUNTS), and a print both ended would count twice there.
  // `prints` says of each such print what both knew, what each made of it and what stands now (`doubledBy`).
  const clashing = new Set(clashes.map((x) => x.key));
  const back = new Set(printed.filter((p) => p.base && p.theirs === null && p.merged).map((p) => `prints/${(p.merged as Entry).id as string}`));   // (deleted there and changed here: it says itself what both knew)
  const prints = [...printed, ...[...pending].filter((k) => k.startsWith('prints/') && !clashing.has(k) && !back.has(k)).map((k): Printed => { const base = parseBase(synced.get(k)), mine = cur.get(k); return { base, mine, theirs: base, merged: mine }; })];
  const woken: Entry[] = []; const spools = new Set<string>(), printers = new Set<string>();
  const order = clashes.map((_, i) => i).sort((a, b) => Number(clashes[b].key.startsWith('prints/')) - Number(clashes[a].key.startsWith('prints/')) || a - b);
  for (const i of order) { const x = clashes[i];
    const theirs = (seen.get(x.key) ?? null) as Entry | null;
    const j = x.key.indexOf('/'); const coll = x.key.slice(0, j);
    const agreed = parseBase(x.base);
    let m = merge3(agreed, mine[i], theirs, { coll, ...countedBy(reckoned(prints, x.arrived, ungebucht(coll, agreed, theirs) ? -1 : x.rev, { coll, id: x.key.slice(j + 1), agreed, theirs }), coll, x.key.slice(j + 1), agreed) });
    // (stored a moment ago and changed here once more: what stands there is mine, the other side is as it was before that, see `pull`)
    const h = coll === 'prints' ? heldPrints.get(x.key) : undefined, still = h?.sent && sameValue(h.mine, x.theirs);
    if (coll === 'prints') prints.push({ base: h && (!h.sent || still) ? h.base : agreed, mine: mine[i], theirs: still ? h!.base : theirs, merged: m.value, shared: !still && !!theirs && sameValue(mine[i], theirs), rev: x.rev });   // (the very same print there: mine has arrived)
    // A project's progress is counted from its milestones unless it was set by hand (src/store.ts `setMilestone`); a closed
    // project keeps the progress of the side that closed it (`settleProject`).
    if (coll === 'projects') m = settleProject(m, mine[i], theirs, (p) => suggestedProgress(p as unknown as Project));
    if (coll === 'projects' && (m.back || m.stays)) woken.push(...wokenPrints(mine[i], theirs, [...next].filter(([k]) => k.startsWith('prints/')).map(([, v]) => v)));
    if (coll === 'spools') spools.add(x.key.slice(j + 1)); else if (coll === 'devices') printers.add(x.key.slice(j + 1));
    if (!m.same) put(x.key, m.value);
    if (!(m.taken.length || m.kept.length || m.back || m.stays || m.booked)) continue; // nothing of theirs met anything of mine
    told.push({ coll, id: x.key.slice(j + 1), item: entryWords(coll, m.value ?? mine[i] ?? theirs), who: memberWords(x.by, live.members), by: x.by, self: x.by === userId, kept: m.kept, back: m.back, stays: m.stays, booked: m.booked });
  }
  // A project is back from the trash: the prints the trash had taken out of the queue wait again (their grams follow below).
  for (const p of woken) { put(`prints/${p.id as string}`, p); for (const r of rollenVon(p as unknown as PrintJob)) spools.add(r); }
  // What a spool holds back and whether a printer is busy follows from the prints as they stand now, after all entries of this round
  // are laid together: two people who acted on the same print, or a spool that is there again after one side deleted it. A corrected
  // number is a change of this browser and is sent.
  const touched = touchedBy(prints); for (const id of touched.spools) spools.add(id); for (const id of touched.printers) printers.add(id);
  // (also where only they changed the print, but what I say about its spool or printer has not been sent: it was reckoned without that print)
  for (const k of waitingFor(printed, pending)) (k.startsWith('spools/') ? spools : printers).add(k.slice(k.indexOf('/') + 1));
  if (spools.size || printers.size) {
    const all = [...next].filter(([k]) => k.startsWith('prints/')).map(([, v]) => v);
    for (const [coll, ids, settle] of [['spools', spools, settleSpool], ['devices', printers, settlePrinter]] as const) for (const id of ids) {
      const k = `${coll}/${id}`, v = next.get(k) as Entry | undefined; if (!v) continue; const fit = settle(clashing.has(k) ? v : settleOneSided(v, coll, prints, revs?.get(k)), all); if (fit !== v) put(k, fit);
    }
  }
  if (moved) apply(next, keep);
  return told;
}
/** The revision each entry was written with by somebody else (of my own batch the server may have stored the spool and kept the print as it stood). */
const revsOf = (list: Item[]) => new Map(list.filter((it) => it.by !== userId).map((it) => [`${it.coll}/${it.id}`, it.rev]));
const printsFirst = (a: { coll: string }, b: { coll: string }) => Number(b.coll === 'prints') - Number(a.coll === 'prints');
/**
 * The spools and printers of a print I sent and that did NOT arrive: what I sent of them did not either, though the account may show
 * the very same number (both booked the same print, both took its hour: that is their hour, not mine).
 */
const besideOf = (sent: readonly (Entry | null)[]): string[] => sent.flatMap((p) => (p ? [...rollenVon(p as unknown as PrintJob)].map((x) => `spools/${x}`).concat(p.printerId ? `devices/${p.printerId as string}` : []) : []));
/**
 * What I sent of an entry that is gone from the account now: did it arrive first (then the deletion stands), or was it deleted while my
 * change lay here unsent (then mine comes back, and that is said)? It arrived when the entry was new (`known` false: how else could they
 * delete it), when the print it was sent with arrived (`beside`), when a print that had not ended was removed there as an ended one, or
 * when nobody heard the send fail.
 */
const stood = (k: string, known: boolean, base: Entry | undefined, mine: unknown, beside: Set<string>) => !known || beside.has(k) || !failed.has(k) || (k.startsWith('prints/') && !!base && !over(base) && over(mine));
/** The spools and printers of prints that arrived about which this browser has something unsent to say. */
const waitingFor = (printed: Printed[], pending: Set<string>) => printed.flatMap((p) => [p.base, p.theirs] as (Entry | null | undefined)[]).flatMap((v) => (v ? [...rollenVon(v as unknown as PrintJob).map((r) => `spools/${r}`), `devices/${v.printerId as string}`] : [])).filter((k) => pending.has(k));
/** The one calm hint of a round in which entries were merged, with the way to the first of them. */
function sayMerged(list: ToldBy[]) {
  const told = named(list); const text = mergeNotice(told); if (!text) return;
  sayCalm(text, told.find((t) => entryTarget(t.coll, t.id, useStore.getState())));
}
/**
 * What a spool holds back and whether a printer is busy follow from the prints, whoever acted on what in which order: after news
 * from the account every one of them is looked at once more, not only those a clash named. A tab that died in the middle left a free
 * printer with a running print, and nothing ever put that right. The corrected number is a change of this browser and is sent.
 */
function heal() {
  if (live.role === 'reader') return; const cur = items(), next: Values = new Map(cur), off: string[] = [], prints = [...cur].filter(([k]) => k.startsWith('prints/')).map(([, v]) => v);
  const held = prints.filter((p) => { const st = (p as Entry).status; return st === 'wartend' || st === 'läuft' || st === 'geplant'; });   // (only those hold something: a workshop has thousands that are over)
  for (const [k, v] of cur) { const settle = k.startsWith('spools/') ? settleSpool : k.startsWith('devices/') ? settlePrinter : undefined; if (!settle) continue; const fit = settle(v as Entry, held); if (fit !== v) { next.set(k, fit); off.push(k); } }
  if (off.length) apply(next, new Set([...diff(true).map((o) => o.key), ...off]));
  if (off.length) resend();
}
/** After a merge the merged entries wait to be sent: with the round that runs, or at once. */
function resend() { if (pushing) again = true; else if (armed && !timer && diff().length) void push(); }

/** The pause before the next try by itself; `wake` does the same at once. */
function later(fn: () => void) {
  if (retry) clearTimeout(retry);
  retryFn = fn; retry = setTimeout(() => { retry = null; retryFn = null; fn(); }, retryDelay(tries)); tries += 1;
}
/**
 * The session ended somewhere else or ran out (401). What was changed here stays in the store and in the record of the sync, and
 * goes to the account with the next sign-in (`open`). The sync stops here and now, not a moment later through src/lib/cloud.ts:
 * a round that is already on its way (fetch, then send) would otherwise set the state to "speichert" after it was set to "aus",
 * and it stayed there.
 */
function ended() { c.signedOut(); stop(); }
/** The opened workshop is gone for this account (deleted, removed, left): its pictures leave the service worker's store too (public/sw.js). */
const dropPictures = () => { void clearFileCache(userId || undefined); };

/**
 * The role an answer of the server names for the open workshop. It goes into the list of workshops too: the surface reads the
 * role there (src/ui/Bereich.tsx `offeneWerkstatt`: the reader guard of the store, the chip, the workshop sheet), and the list
 * only came anew with the live event "members". After a missed event (laptop asleep, phone in the background) a reader who was
 * made editor stayed locked out, and an editor who was made reader saw no "Nur lesen", until the page was loaded anew.
 * Answers whether anything changed.
 */
function takeRole(role: Role): boolean {
  const workshops = withRole(live.workshops, wid, role);
  if (live.role === role && workshops === live.workshops) return false;
  setLive({ role, workshops }); return true;
}
// The members and the list of workshops (names, roles, how many members) are asked for anew when something says they may be
// old: the live channel came back, the tab was away for a while, the server refused a change for the role. Never in a storm:
// what asks by itself (`force` not set) keeps a distance to the last question, whoever asked it.
const LIST_GAP = 20_000, AWAY = 30_000;
let listAt = 0, hiddenAt = 0, listAsked = 0, listShown = 0;
function refreshList(force = false) {
  if (!armed || !wid || c.leaving()) return;
  if (!force && Date.now() - listAt < LIST_GAP) return;
  void loadMembers();
}

const forbidden = (e: unknown) => (e as { status?: number; kind?: string } | null)?.status === 403 && (e as { kind?: string }).kind === 'forbidden';
async function pushOnce(g: number) { try { await sendOnce(g); } finally { if (g === gen) publish(); } }
const opsBody = (part: Op[]) => ({ client: clientId, base: rev, ops: part.map((o) => { const j = o.key.indexOf('/'); return { coll: o.key.slice(0, j), id: o.key.slice(j + 1), value: o.value }; }) });
/** While entries are on their way: the revision each of them has been loaded in meanwhile (Infinity: just as it was sent). */
const landed = new Map<string, number>();
async function sendOnce(g: number) {
  const pending = diff();
  // somebody else wrote these again and again while this browser merged and sent: enough rounds, they wait like refused ones
  for (const o of pending) if (rounds.over(o.key)) { refused.giveUp(o, MERGE_GIVEN_UP); rounds.done(o.key); }
  const ops = refused.eligible(pending);
  // what was agreed on the waiting entries goes into the record before the first try: without a connection the try fails, and
  // a reload after that must still know what both sides started from
  if (pending.length && waitingBases().join('\n') !== basesFor) saveMeta();
  publish(pending.length); // an entry that was changed or taken has left the list of the refused
  if (!pending.length) {
    if (['speichert', 'fehler'].includes(c.getSync().status)) c.setSync({ status: 'bereit', error: undefined });
    tries = 0;
    return;
  }
  // While refused entries wait, the state goes on saying so. (It was emptied with every round and filled again, and the hint
  // came anew each time: every 0.7 s after a change, over whatever hint was up, a "Rückgängig" included.)
  if (ops.length) c.setSync(refused.size ? { status: 'fehler', error: refused.message } : { status: 'speichert', error: undefined });
  try {
    let newRev = rev, sent = false;
    // A reader's own settings go alone: the server may take them (they are the member's, not the workshop's) while it refuses
    // everything else of a reader, and an older server refuses them too. Alone, its answer says which of the two it was.
    const sk = own(); const alone = live.role === 'reader' && ops.length > 1 ? ops.filter((o) => o.key === sk) : [];
    for (const group of alone.length ? [alone, ops.filter((o) => o.key !== sk)] : [ops]) for (const part of batches(group)) {
      while (part.length) {
        flying = [...part]; landed.clear(); const dark = typeof navigator !== 'undefined' && navigator.onLine === false; let r: { rev: number; kept?: boolean; conflicts?: { coll: string; id: string }[]; left?: string[] };
        try {
          // `base`: the revision this browser has loaded up to. An entry somebody wrote after it is not stored but named in
          // `conflicts` (server/workshops.js `sift`), so the later of two no longer replaces the earlier one without a word.
          // Small ones survive the page (`keepalive`): typed, and the tab closed right after.
          r = await c.call(`${base()}/ops`, { keepalive: textSize(part) < KEEPALIVE, json: opsBody(part) });
        } catch (e) {
          if (g !== gen) return;
          flying = [];
          if (!dark && !((e as { status?: number }).status! < 500)) part.forEach((o) => unheard(o, 'failed'));   // (without a network it did not even leave: nothing to guess about)
          // The own settings and nothing else, refused for the role: they stay as they are in this browser, quietly. Nothing is
          // loaded anew (that set them back to the defaults), nothing is asked again while this workshop is open.
          if (forbidden(e) && part.length === 1 && part[0].key === sk) { shut = true; saveMeta(); if (live.role !== 'reader') void loadMembers(); break; }
          // Only repeat the strictly smaller batch. A general error must never acknowledge any entry.
          if (!refused.refuse(part, e)) throw e;
          continue;
        }
        if (g !== gen) return;
        flying = [];
        // not stored: somebody else wrote these entries meanwhile. They stay unsent; the pull below brings the other version
        // and lays both together (`mergeIn`), the next round sends the result.
        const clash = new Set((r.conflicts ?? []).map((x) => `${x.coll}/${x.id}`));
        // (kept: a print in here may have been ended by somebody else already. What this browser made of it is needed once more,
        // when the pull below lays the grams of its spool together: `mergeIn`. `left` names them; what the server stored is no such print. Loaded meanwhile already: that is done, and done twice the grams go off twice)
        if (r.kept) for (const o of part) if (o.key.startsWith('prints/') && !clash.has(o.key) && !landed.has(o.key) && (r.left?.includes(o.key) ?? true)) heldPrints.set(o.key, { base: parseBase(synced.get(o.key)), mine: o.value });
        // An amount the server left as it was because it is the same number there: it may be somebody else's hour, not mine. The pull
        // below lays it together with the print it came from; until then it counts as unsent, or taking mine back would take theirs.
        const alike = (r.left ?? []).filter((k) => /^(spools|devices)\//.test(k) && !clash.has(k)).map((k) => [k, synced.get(k)] as const);
        for (const o of part) {
          if (alike.some(([k]) => k === o.key) && o.value !== null) { unsure.delete(o.key); rounds.done(o.key); continue; }
          if (clash.has(o.key)) { // (what was just sent did not arrive, for sure)
            const left = unsure.get(o.key)?.filter((t) => t !== (o.text ?? '')); if (left?.length) unsure.set(o.key, left); else unsure.delete(o.key);
            rounds.hit(o.key); continue;
          }
          // (the print was stored, its spool was not: somebody wrote that at the same moment. The pull below lays the spool together and has to know what this print took from it)
          if (clash.size && o.key.startsWith('prints/') && !heldPrints.has(o.key) && !landed.has(o.key)) heldPrints.set(o.key, { base: parseBase(synced.get(o.key)), mine: o.value, sent: true });
          rounds.done(o.key); unsure.delete(o.key);
          if (landed.get(o.key)! >= r.rev || (landed.has(o.key) && r.left?.includes(o.key))) continue; // (a load was quicker than this answer and has settled the entry, maybe with somebody's newer version, or with the one the server kept)
          if (o.value === null) { synced.delete(o.key); lastObj.delete(o.key); }
          else { synced.set(o.key, o.text!); lastObj.set(o.key, o.value); }
        }
        if (part.length > clash.size) sent = true;
        if (part.some((o) => o.value === null && !clash.has(o.key)) && refused.roomMade()) again = true;
        // kept: the server kept an entry of its own instead of ours (a booked print over our older copy, or an entry that already
        // equals what we sent, written in a revision we have not loaded): load. It says nothing about a booking, and no hint goes by it.
        const gap = r.rev !== newRev + 1 || !!r.kept || clash.size > 0;
        newRev = r.rev; acked = Math.max(acked, r.rev);
        if (gap) { await pull(g, true); if (g !== gen) return; }
        else rev = newRev;
        // (nothing new about it came with the pull: it stood there all along)
        if (rev >= r.rev) for (const [k, was] of alike) { const o = part.find((x) => x.key === k); if (o?.text && synced.get(k) === was) { synced.set(k, o.text); lastObj.set(k, o.value); } }
        if (clash.size) again = true;
        saveMeta();
        break;
      }
    }
    tries = 0; revive(g);
    const error = refused.message;
    if (error) {
      saveMeta();
      tell(); // once per refused content, and under a hint with "Rückgängig", never over it
      c.setSync({ status: 'fehler', error });
      return;
    }
    c.setSync({ status: 'bereit', ...(sent || !c.getSync().lastSyncAt ? { lastSyncAt: new Date().toISOString() } : {}), error: undefined, local: undefined, remote: undefined });
  } catch (e) {
    if (g !== gen) return;
    const err = e as Error & { kind?: string; status?: number };
    if (err.status === 401) { ended(); return; }
    // (the role this browser went by was old: `reload` takes the one the server names, then the members and the list come anew)
    if (forbidden(err)) { toast('Du hast in dieser Werkstatt nur Lesezugriff. Die Änderung wurde nicht gespeichert.'); await reload(g); if (g === gen) refreshList(true); return; }
    if (err.status === 404) { if (c.leaving()) return; toast('Diese Werkstatt gibt es für dich nicht mehr.'); dropPictures(); void start(userId); return; }
    if (err.status === 400 || err.status === 413) { c.setSync({ status: 'fehler', error: connectionSentence(err) }); return; } // ein Eintrag wird abgelehnt: nicht in Dauerschleife wiederholen
    c.setSync({ status: 'fehler', error: retrySentence(err, true) });
    later(() => { if (g === gen) void pull(g, true).then(() => { if (g === gen) void push(); }); }); // nach einer Pause zuerst holen, was inzwischen geschah
  }
}
/** Immer nur ein Speichervorgang; was währenddessen dazukommt, folgt direkt danach. */
function push(): Promise<void> {
  if (pushing) { again = true; return pushing; }
  const g = gen;
  const active = (async () => { do { again = false; await pushOnce(g); } while (again && g === gen && (c.getSync().status !== 'fehler' || c.getSync().error === refused.message)); })().finally(() => { if (pushing === active) pushing = null; if (behind && g === gen) { behind = false; void pull(g); } });
  pushing = active;
  return active;
}
/** Fremde Änderungen seit dem bekannten Stand holen. Ein Eintrag mit eigener, noch nicht gesendeter Änderung wird mit der fremden zusammengeführt (`mergeIn`). */
async function pull(g: number, quiet = false) {
  try {
    const from = rev, asked = new Map(unsure); const r = await c.call<ItemsAnswer>(`${base()}/items?since=${from}`);
    if (g !== gen) return;
    // Something was saved or fetched while this answer was on its way: it may be older than what stands here, and would put an
    // old value back under a new revision. The next edit of that entry would then replace the newer one in the account unseen.
    if (rev !== from) return pull(g, quiet);
    if (flying.length) for (const it of r.items) landed.set(`${it.coll}/${it.id}`, it.rev);
    let merged: ToldBy[] = []; const arrived = new Set<string>(), both: Printed[] = [];   // (`arrived`: a version this browser had sent stands in the account, amounts and all, not a guess about single fields. `both`: such prints)
    if (takeRole(r.role)) refreshList(true); // the role changed and the event about it was missed: the members are old as well
    if (unsure.size || flying.length) {
      const cur = items(), alone = new Set<string>(), beside = new Set<string>();
      for (const it of [...r.items].sort(printsFirst)) {
        const k = `${it.coll}/${it.id}`, air = flying.find((o) => o.key === k);
        // (on its way right now, and this answer was quicker than the one to it: that is my own change, not a foreign one, and taking it back meanwhile comes after it)
        const s = air && (air.value === null || it.value === null ? air.value === it.value : sameValue(air.value, it.value)) ? [...unsure.get(k) ?? [], air.text ?? ''] : unsure.get(k); if (air && s !== unsure.get(k)) landed.set(k, Infinity); if (!s || alone.has(k)) continue;
        if (it.value === null) {
          const v = cur.get(k), t = v === undefined ? undefined : JSON.stringify(v);
          if (s.includes('')) { if (it.coll === 'prints') both.push({ base: parseBase(synced.get(k)), mine: null, theirs: null, merged: null, shared: true, rev: it.rev }); synced.delete(k); lastObj.delete(k); r.items = r.items.filter((x) => x !== it); } // (my own deletion arrived. Taken back meanwhile: the entry is a new one and is sent)
          else if (t !== undefined && t === s.at(-1) && stood(k, synced.has(k), parseBase(synced.get(k)), v, beside)) { if (it.coll === 'prints') for (const x of besideOf([v as Entry])) beside.add(x); if (it.coll === 'prints') both.push({ base: parseBase(synced.get(k)), mine: v, theirs: null, merged: null }); synced.set(k, t); lastObj.set(k, v); } // (mine arrived, and it was deleted after that)
          continue;
        }
        const fit = agreedAfter(parseBase(synced.get(k)), heard(s), (cur.get(k) ?? null) as Entry | null, it.value, it.coll, !failed.has(k));
        if (fit) {
          const t = JSON.stringify(fit), whole = heard(s).some((x) => x && sameValue(x, fit));
          if (it.coll === 'prints') for (const x of besideOf(heard(s))) (whole ? beside : alone).add(x);
          if (t !== synced.get(k)) { if (whole) arrived.add(k); if (it.coll === 'prints') both.push({ base: parseBase(synced.get(k)), mine: fit, theirs: fit, merged: fit, shared: true, rev: it.rev, there: it.value }); }
          synced.set(k, t); lastObj.delete(k);
        }
      }
      // (what is not in the answer did not arrive. Sent after the question: still open)
      for (const it of r.items) unsure.delete(`${it.coll}/${it.id}`);
      for (const [k, s] of asked) if (unsure.get(k) === s) unsure.delete(k);
    }
    if (r.items.length) {
      const pending = new Set(diff(true).map((o) => o.key)); const cur = items(); let changed = false;
      const clashes: Clash[] = []; const others: [string, Foreign][] = []; const sk = own(); const printed: Printed[] = [...both];
      for (const it of r.items) {
        const k = `${it.coll}/${it.id}`; const held = heldPrints.get(k);
        // (stored a moment ago: only I changed it, and whoever wrote its spool at that moment had not seen it)
        if (held?.sent && !pending.has(k) && sameValue(held.mine, it.value)) printed.push({ base: held.base, mine: held.mine, theirs: held.base, merged: it.value });
        else if (held && !held.sent && !pending.has(k)) printed.push({ base: held.base, mine: held.mine, theirs: it.value, merged: it.value, shared: sameValue(held.mine, it.value) });   // (kept because it stood there already, by an earlier send without an answer)
        else if (it.coll === 'prints' && !pending.has(k)) printed.push({ base: cur.get(k), mine: cur.get(k), theirs: it.value, merged: it.value });
        if (pending.has(k)) {
          const agreed = it.coll === 'prints' ? parseBase(synced.get(k)) : undefined;
          if (settled(k, cur.get(k), it.value, agreed)) { pending.delete(k); printed.push({ base: held?.base ?? agreed, mine: cur.get(k), theirs: it.value, merged: it.value, rev: it.rev }); }
          else { if (k !== sk) clashes.push({ key: k, theirs: it.value, by: it.by, rev: it.rev, base: synced.get(k) ?? handed.get(k), arrived: arrived.has(k) }); continue; } // (the own settings stay this browser's, as a whole)
        } else if (it.by !== null && it.by !== undefined && it.by !== userId && k !== sk && !quietChange(cur.get(k), it.value)) {
          // written by another member, and nothing of mine in the way: worth a quiet word (not for the own second device).
          // A project moved to the trash is gone like a deleted entry (`foreignWhat`).
          const what = foreignWhat(cur.get(k), it.value);
          if (what) others.push([k, { coll: it.coll, id: it.id, item: entryWords(it.coll, it.value ?? cur.get(k)), who: memberWords(it.by, live.members), what }]);
        }
        changed = true; if (it.value === null) cur.delete(k); else cur.set(k, it.value);
      }
      // (an answer that was asked for before the print was stored brings its spool and not the print)
      for (const [k, h] of heldPrints) if (h.sent && !r.items.some((it) => `${it.coll}/${it.id}` === k)) printed.push({ base: h.base, mine: h.mine, theirs: h.base, merged: h.mine });
      if (clashes.length || printed.some((p) => p.mine !== p.base) || waitingFor(printed, pending).length) merged = mergeIn(cur, clashes, pending, printed, revsOf(r.items));
      else if (changed) apply(cur, pending);
      heldPrints.clear();
      heal();
      news.add(others);
    }
    rev = Math.max(rev, r.rev); saveMeta(); revive(g);
    if (noteLater) { takeNotes(); resend(); }
    if (merged.length) sayMerged(merged);
    if ((r.items.some((it) => it.value === null) && refused.roomMade()) || merged.length) resend();
    if (!quiet && c.getSync().status === 'fehler' && !diff().length) c.setSync({ status: 'bereit', error: undefined });
  } catch (e) { if (g !== gen) return; const err = e as { status?: number }; if (err.status === 401) ended(); else if (err.status === 404) { dropPictures(); void start(userId); }
    // too much at once for this account (many windows): ask again soon, or this window goes on showing the old state without a word
    else if (err.status === 429 && !pullTimer) pullTimer = setTimeout(() => { pullTimer = null; if (g === gen) void pull(g, quiet); }, 5_000 + Math.random() * 5_000);
  }
}
/** Alles neu vom Server (z. B. nach einer abgelehnten Änderung). */
async function reload(g: number) {
  try {
    const r = await c.call<ItemsAnswer>(`${base()}/items?since=0`); if (g !== gen) return;
    // The own settings are the member's, not the workshop's: what the server refused were entries of the workshop. Settings
    // changed here stay and wait to be sent on their own; without a copy on the server the ones of this browser stay as well
    // (the state from the server alone has none, and the store would fill in the defaults: light or dark, name and place were gone).
    const remote = fromAnswer(r); const sk = own(); const mine = items().get(sk); const theirs = remote.get(sk);
    const keep = new Set<string>();
    if (mine !== undefined && (theirs === undefined || synced.get(sk) !== JSON.stringify(mine))) { remote.set(sk, mine); keep.add(sk); }
    refused.clear(); synced.clear(); apply(remote, keep);
    if (keep.has(sk) && theirs !== undefined) synced.set(sk, '\u0000'); // there is a copy on the server, and it differs
    rev = r.rev; saveMeta(); takeRole(r.role); c.setSync({ status: 'bereit', error: undefined });
    if (diff().length) { if (pushing) again = true; else void push(); } // the settings that stayed: sent alone now
  }
  catch { c.setSync({ status: 'fehler', error: 'Der Stand konnte nicht neu geladen werden.' }); }
}

/** The live channel. A channel the server answered with an error is given up by the browser for good: `revive` opens it again. */
function listen(g: number) {
  if (es) es.close();
  es = new EventSource(`/api${base()}/events`);
  // (also after every gap in the channel: events were missed meanwhile, "members" among them, so the list is asked for as well)
  es.onopen = () => { setLive({ online: true }); if (g === gen) void pull(g, true).then(() => { if (g !== gen) return; refreshList(); if (diff().length) void push(); }); };
  es.onerror = () => setLive({ online: false });
  es.onmessage = (m) => {
    if (g !== gen) return; let d: { rev?: number; client?: string; members?: boolean; gone?: boolean; removed?: number; printers?: boolean } = {}; try { d = JSON.parse(m.data); } catch { return; }
    if (d.gone || d.removed === userId) { if (c.leaving()) return; toast(d.gone ? 'Diese Werkstatt wurde gelöscht.' : 'Du bist nicht mehr Mitglied dieser Werkstatt.'); dropPictures(); void start(userId); return; }
    if (d.members) void loadMembers();
    if (d.printers) void loadBambu(wid);
    if (d.rev && d.rev > rev && d.client !== clientId) { if (pullTimer) clearTimeout(pullTimer); pullTimer = setTimeout(() => { pullTimer = null; if (g === gen && !pushing) void pull(g); else if (g === gen) behind = true; }, 150); }
  };
}
const revive = (g: number) => { if (armed && g === gen && es && es.readyState === 2) listen(g); };
/**
 * Back in the network, or back in the tab: do at once what would otherwise wait for a timer (up to half a minute).
 * A pause before the next try ends now; otherwise, if something waits or went wrong, fetch first what happened meanwhile, then send.
 */
function wake() {
  if (!userId || c.leaving()) return;
  if (retry && retryFn) { const fn = retryFn; clearTimeout(retry); retry = null; retryFn = null; tries = 0; fn(); return; }
  if (!armed || pushing || c.getSync().status === 'konflikt') return;
  const g = gen;
  if (es && es.readyState === 2) { listen(g); return; } // its `onopen` fetches and sends
  if (c.getSync().status === 'fehler' || (!timer && diff().length)) void pull(g, true).then(() => { if (g === gen) void push(); });
}
const onOnline = () => wake();
/** The browser lets requests of this size outlive the page (64 kB in all, the head of the message included). */
const KEEPALIVE = 55_000;
const bytes = new TextEncoder();
const textSize = (ops: Op[]) => ops.reduce((n, o) => n + 120 + (o.text ? (o.text.length > KEEPALIVE ? o.text.length : bytes.encode(o.text).length) : 4), 0);
/**
 * The page is hidden or goes away before the next push (0.7 s after a change). What waits is noted for the other windows of this
 * browser and the next start, and sent at once: typed at the computer, closed, and read on the phone in the shop. The page may
 * never hear the answer, so the note says that it was sent.
 */
function onHide() {
  if (c.leaving() || !userId || isDemo) return;
  if (!armed) { leaveNote(); return; }
  if (c.getSync().status === 'konflikt') return;
  const under = new Map(flying.map((o) => [o.key, o.text])); const wait = refused.eligible(diff()).filter((o) => !under.has(o.key) || under.get(o.key) !== o.text);
  const send = live.online && wait.length > 0 && textSize(wait) + textSize(flying) < KEEPALIVE;
  // (hidden and closed are two events: what is on its way is named once, or it would seem to have been sent after the newer one)
  flying.filter((o) => !unsure.get(o.key)?.includes(o.text ?? '')).forEach((o) => unheard(o)); if (send) wait.forEach((o) => unheard(o));
  leaveNote(); if (timer && waitingBases().join('\n') !== basesFor) saveMeta();
  if (!send) return;
  if (!pushing) { if (timer) { clearTimeout(timer); timer = null; } void push(); }
  else void c.call(`${base()}/ops`, { keepalive: true, json: opsBody(wait) }).catch(() => {}); // (a round is under way and its loop ends with the page. Should the page go on, the round after it finds this saved)
}
// Back in the tab after a while: a channel that looks open may have slept through an event (a frozen tab, a phone in the pocket).
const onVisible = () => {
  if (document.visibilityState !== 'visible') { hiddenAt ||= Date.now(); onHide(); return; }
  const away = hiddenAt ? Date.now() - hiddenAt : 0; hiddenAt = 0;
  forgetNote(); // this window lives and holds it all itself: an old note would be laid over newer changes one day
  wake();
  if (away >= AWAY) refreshList();
};
let listening = false;
function listenWake(on: boolean) {
  if (on === listening || typeof window === 'undefined' || typeof document === 'undefined') return; listening = on;
  if (on) { window.addEventListener('online', onOnline); window.addEventListener('pagehide', onHide); window.addEventListener('storage', onStorage); document.addEventListener('visibilitychange', onVisible); }
  else { window.removeEventListener('online', onOnline); window.removeEventListener('pagehide', onHide); window.removeEventListener('storage', onStorage); document.removeEventListener('visibilitychange', onVisible); }
}

function arm(g: number) {
  armed = true; c.show({ userId, wid });
  if (!unsub) {
    let refs = COLLS.map((k) => (useStore.getState() as unknown as Record<string, unknown>)[k]).concat(useStore.getState().settings);
    unsub = useStore.subscribe(() => {
      if (applying) return;
      const s = useStore.getState() as unknown as Record<string, unknown>; const now = COLLS.map((k) => s[k]).concat(s.settings);
      if (now.every((x, i) => x === refs[i])) return; refs = now;
      if (!armed || c.getSync().status === 'konflikt') return;
      if (isFollowing()) hand();
      if (timer) clearTimeout(timer); timer = setTimeout(() => { timer = null; void push(); }, 700);
    });
  }
  takeNotes(); listen(g);
  // Die Baustelle zeigt eingebettete Fotos unverändert. Kein automatischer Dateiumzug.
  if (allowPhotoMove(location.hostname)) planMove(g, 25_000 + Math.random() * 15_000);
}

// ---- Umzug alter eingebetteter Fotos: aus den Bilddaten im Eintrag wird eine Datei auf dem Server ----
// Leise, einzeln und langsam, nur in Ruhe (verbunden, alles gesendet). Jeder Fehler beendet den Umzug bis zum nächsten Start;
// das eingebettete Bild bleibt dann, wie es ist. Das Inselbild (`island.photoDataUrl`) zieht nicht um: Es soll auch ohne Verbindung da sein.
const MAX_UPLOAD = 25 * 1024 * 1024;
const moveSkip = new Set<string>(); // Bilder, die in dieser Sitzung nicht umziehen (unlesbar, zu groß, vom Server nicht als Bild erkannt)
function planMove(g: number, ms: number, moved = 0, waits = 0) {
  if (moveTimer) clearTimeout(moveTimer);
  moveTimer = setTimeout(() => { moveTimer = null; void moveNext(g, moved, waits); }, ms);
}
function embeddedPhoto() {
  for (const p of useStore.getState().projects) for (const f of p.files ?? []) if (typeof f.dataUrl === 'string' && f.dataUrl.startsWith('data:image/') && !moveSkip.has(`${p.id}/${f.id}`)) return { pid: p.id, fid: f.id, name: f.name, data: f.dataUrl };
  return null;
}
function dataToBlob(data: string): Blob | null {
  const m = /^data:(image\/(?:jpeg|png|webp|gif|avif));base64,([A-Za-z0-9+/=]+)$/.exec(data); if (!m) return null;
  try { const bin = atob(m[2]); const bytes = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i); return new Blob([bytes], { type: m[1] }); } catch { return null; }
}
async function moveNext(g: number, moved: number, waits: number) {
  if (g !== gen || isDemo || !armed || !wid || !live.role || live.role === 'reader') return;
  const done = () => { if (moved > 0) toast(moved === 1 ? '1 Foto als Datei gespeichert' : `${moved} Fotos als Dateien gespeichert`); };
  const next = embeddedPhoto(); if (!next) { done(); return; }
  if (!live.online || pushing || timer || c.getSync().status !== 'bereit' || diff().length) { if (waits < 40) planMove(g, 30_000, moved, waits + 1); else done(); return; }
  const key = `${next.pid}/${next.fid}`; const blob = dataToBlob(next.data);
  if (!blob || blob.size > MAX_UPLOAD) { moveSkip.add(key); planMove(g, 500, moved); return; }
  try {
    const up = await uploadFile(blob, next.name || 'Foto');
    if (g !== gen) return; // Werkstatt gewechselt: die Datei bleibt ohne Verweis und wird vom Server aufgeräumt
    if (!up) return;
    if (!up.image) moveSkip.add(key);
    else {
      // erst ersetzen, wenn die Datei wirklich lesbar auf dem Server liegt: danach gibt es das Bild nur noch dort
      const back = await fetch(up.url, { credentials: 'same-origin' }); const got = back.ok ? await back.blob() : null;
      if (g !== gen) return;
      if (!got || got.size !== blob.size) throw new Error('Die Datei ist nicht lesbar.');
      useStore.getState().moveFilePicture(next.pid, next.fid, next.data, up.url, up.size);
      if (useStore.getState().projects.some((p) => p.id === next.pid && p.files.some((f) => f.id === next.fid && f.dataUrl === up.url))) moved += 1;
    }
  } catch { done(); return; } // voller Speicher, keine Verbindung, abgelehnt: aufhören, beim nächsten Start weiter
  planMove(g, 4_000, moved);
}

/** Eine Werkstatt öffnen: vollständig laden, mit der lokalen Kopie abgleichen, Live-Kanal starten. */
async function open(id: number, g: number) {
  if (es) { es.close(); es = null; } armed = false; flying = []; behind = false; pendingRemote = null; heldBack = null; refused.clear(); rounds.clear(); heldPrints.clear(); hush(); synced.clear(); lastObj = new Map(); shut = false;
  wid = id; acked = 0; c.setPlace(null); setLive({ activeId: id, members: [], invites: [], online: false, rejected: [] }); void loadBambu(id);
  try { localStorage.setItem(activeKey(userId), String(id)); } catch { /* ignore */ }
  c.setSync({ status: 'lädt', error: undefined, local: undefined, remote: undefined });
  let r: ItemsAnswer; const windows = askWindows();
  try { r = await c.call<ItemsAnswer>(`${base()}/items?since=0`); await windows; }
  catch (e) {
    if (g !== gen) return; const err = e as Error & { status?: number };
    if (err.status === 401) { ended(); return; }
    publish(); c.setSync({ status: 'fehler', error: retrySentence(err, live.waiting > 0) });
    later(() => { if (g === gen) void open(id, g); }); return;
  }
  if (g !== gen) return;
  tries = 0; rev = r.rev; c.setPlace({ userId, wid: id }); takeRole(r.role); const members = loadMembers();
  const remote = fromAnswer(r); let meta = readMeta(); const known = !!meta && meta.userId === userId && meta.wid === id;
  if (unsureOf !== id) unsure.clear(); unsureOf = id;
  // What other windows of this browser had not sent when they were closed goes in before the comparison: it is this browser's.
  const sent = known ? new Map([...takeNotes(), ...unsure]) : new Map<string, string[]>(); unsure.clear();
  if (sent.size) meta = readMeta(); // (with what was agreed on the entries the notes changed: src/lib/abgleichBasis.ts)
  const local = items(); const ws = live.workshops.find((w) => w.id === id);
  /** What was agreed on an entry when this browser and the account last met (`Meta.bases`); undefined: not kept. */
  const both: Printed[] = [], arrived = new Set<string>();   // (as in `pull`)
  const fit = new Map<string, string>(); // (what was agreed on an entry this browser had sent when it was closed: `agreedAfter`)
  const was = (k: string) => { const t = fit.get(k); if (t !== undefined) return t; const b = meta?.bases?.[k]; return b !== undefined && c.hash(b) === meta!.hashes[k] ? b : undefined; };
  if (known && meta) {
    const revs = new Map(r.items.map((it) => [`${it.coll}/${it.id}`, it]));
    // New here, sent, and not in the account: it never arrived, or somebody has deleted it since. Only the account can tell.
    const gone = new Set<string>(); const at = meta.rev;
    if (r.rev > at && [...sent].some(([k, s]) => s.at(-1) && !revs.has(k) && !Object.hasOwn(meta!.hashes, k) && local.has(k))) {
      try { const later = await c.call<ItemsAnswer>(`${base()}/items?since=${at}`); if (g !== gen) return; for (const it of later.items) if (it.value === null) gone.add(`${it.coll}/${it.id}`); } catch { if (g !== gen) return; /* not known: it stays */ }
    }
    const alone = new Set<string>(), beside = new Set<string>();
    for (const [k, s] of [...sent].sort(([a], [b]) => Number(b.startsWith('prints/')) - Number(a.startsWith('prints/')))) {
      if (alone.has(k)) continue; const v = local.get(k), it = revs.get(k), text = v === undefined ? undefined : JSON.stringify(v);
      if (it) {
        if (it.rev <= at) continue; // it did not arrive: an unsent change like any other
        const b = was(k) ?? (text !== undefined && c.hash(text) === meta.hashes[k] ? text : undefined);
        if (b === undefined && Object.hasOwn(meta.hashes, k)) continue; // (what was agreed is not known any more: merged as a whole)
        const a = agreedAfter(parseBase(b), heard(s), (v ?? null) as Entry | null, it.value, it.coll, !failed.has(k)); if (a) { const t = JSON.stringify(a), whole = heard(s).some((x) => x && sameValue(x, a)); fit.set(k, t); if (it.coll === 'prints') for (const y of besideOf(heard(s))) (whole ? beside : alone).add(y); if (t !== b) { if (whole) arrived.add(k); if (it.coll === 'prints') both.push({ base: parseBase(b), mine: a, theirs: a, merged: a, shared: true, rev: it.rev, there: it.value }); } }
      } else if (s.includes('')) { if (k.startsWith('prints/')) both.push({ base: parseBase(was(k)), mine: null, theirs: null, merged: null, shared: true }); delete meta.hashes[k]; } // my own deletion arrived. Taken back here: a new entry
      else if (text !== undefined && text === s.at(-1) && (gone.has(k) || Object.hasOwn(meta.hashes, k)) && stood(k, Object.hasOwn(meta.hashes, k), parseBase(was(k)), v, beside)) { if (k.startsWith('prints/')) for (const y of besideOf([v as Entry])) beside.add(y); if (k.startsWith('prints/')) both.push({ base: parseBase(was(k)), mine: v, theirs: null, merged: null }); local.delete(k); delete meta.hashes[k]; } // mine arrived, and it was deleted after that
    }
    // (made here, sent, and taken away again before the answer came: it is in the account, and this browser wants it gone)
    const taken = [...fit.keys()].filter((k) => !local.has(k) && !Object.hasOwn(meta!.hashes, k));
    // bekannte Werkstatt auf diesem Gerät: was hier seit dem letzten Abgleich geändert wurde (auch ohne Verbindung), bleibt und wird gesendet
    const mine = new Set<string>(); const closed: [string, unknown][] = [];   // (`closed`: prints ended here and booked in the account: the booked one stands, see `Printed`)
    for (const [k, v] of local) if (fit.has(k) ? fit.get(k) !== JSON.stringify(v) : meta.hashes[k] !== c.hash(JSON.stringify(v))) { if (settled(k, v, remote.get(k), parseBase(was(k)))) closed.push([k, v]); else mine.add(k); }
    for (const k of [...Object.keys(meta.hashes), ...taken]) if (!local.has(k)) mine.add(k);
    // own settings the server never got (see the end of `open`): they stay and are sent, by a reader too (a server that takes
    // nothing from readers refuses them, and they then stay in this browser quietly: `shut` in `sendOnce`)
    const sk = `settings/u${userId}`; const lost = !remote.has(sk) && local.has(sk);
    if (lost) mine.add(sk);
    const merged: Values = new Map(remote);
    for (const k of mine) { if (local.has(k)) merged.set(k, local.get(k)); else merged.delete(k); }
    if (lost) merged.set(sk, local.get(sk));
    apply(merged, mine);
    for (const k of mine) { if (local.has(k)) { if (remote.has(k)) synced.set(k, '\u0000'); else synced.delete(k); } else if (remote.has(k)) synced.set(k, '\u0000'); }
    // Changed here while this browser was away from the account (closed, no network), and changed in the account as well since
    // the two last agreed (the entry's revision is newer than the one of the record): laid together, not replaced. What was
    // agreed then comes from the record (`Meta.bases`); without it this browser's version stays as a whole, and that is said.
    const clashes: Clash[] = []; const told: ToldBy[] = []; const wieder: Printed[] = [];
    for (const k of mine) {
      if (k === sk) continue;
      const it = revs.get(k); const had = Object.hasOwn(meta.hashes, k);
      if (it && it.value !== null && it.rev > meta.rev) clashes.push({ key: k, theirs: it.value, by: it.by, rev: it.rev, base: was(k), arrived: arrived.has(k) });
      else if (it && it.value !== null) synced.set(k, was(k) ?? JSON.stringify(it.value)); // untouched there: it is what was agreed (also about an entry taken away here: somebody may bring it back before that arrives)
      else if (!it && had && local.has(k)) {
        // gone from the account, changed here: this browser's version comes back (the push below sends it as a new entry)
        const j = k.indexOf('/'); const coll = k.slice(0, j);
        if (coll === 'prints') wieder.push({ base: parseBase(was(k)), mine: local.get(k), theirs: null, merged: local.get(k) });   // (its spool there has its grams back already)
        told.push({ coll, id: k.slice(j + 1), item: entryWords(coll, local.get(k)), who: null, kept: [], back: true });
      }
    }
    const printed: Printed[] = [...both, ...wieder, ...closed.flatMap(([k, v]) => (was(k) === undefined ? [] : [{ base: parseBase(was(k)), mine: v, theirs: remote.get(k), merged: remote.get(k), rev: revs.get(k)?.rev }]))];
    if (clashes.length || printed.length) {
      const own = new Set(closed.map(([k]) => k)); // (and the prints only the account changed since: what they took may have to go off a weight set here)
      for (const it of r.items) { const k = `${it.coll}/${it.id}`; if (it.coll === 'prints' && it.rev > meta.rev && !mine.has(k) && !own.has(k)) printed.push({ base: local.get(k), mine: local.get(k), theirs: it.value, merged: it.value }); }
      told.push(...mergeIn(items(), clashes, new Set(mine), printed, revsOf(r.items)));
    }
    heal();
    arm(g); c.setSync({ status: 'bereit', lastSyncAt: new Date().toISOString() });
    // The record first, then the push. The store already holds what others changed (`apply` wrote it to the browser); with the
    // old record a tab closed before the first answer counted all of that as own changes at the next start, sent this device's
    // older copy over newer ones and brought back what others had deleted. What is `mine` stays so in the record: it carries
    // '\u0000' or no checksum.
    saveMeta(); sayElsewhere();
    if (diff().length) void push();
    publish(); // what was changed here without the account (no network, session ended) is known from the first moment
    // said once the members are known: the list was emptied above and comes with its own question, and without it every
    // merge at the start named "Jemand" (the question never fails loudly; without an answer the hint comes all the same)
    if (told.length) void members.then(() => { if (g === gen) sayMerged(told); });
    return;
  }
  // Liegt hier die Kopie einer ANDEREN Werkstatt (oder eines anderen Kontos), gehört der lokale Stand nicht in diese Werkstatt:
  // er wird nie hineingeschrieben, sondern durch den Stand vom Server ersetzt. Nur ohne jede Vorgeschichte gilt er als eigener Stand.
  // (the stored workshop says itself whose copy it is, also when the record beside it is gone or was another window's)
  // (`old`: a tab of an older build wrote its workshop over the one of this account. What it had sent is in the account; its state is
  // not asked about, one wrong tap would put it over everything since)
  const old = abgleichBeleg.verdeckt(), copy = meta ? { u: meta.userId, w: meta.wid } : old ?? abgleichBeleg.kopie() ?? c.shown();
  const foreign = !!meta || !!old?.w || (!!copy?.w && (copy.w !== id || copy.u !== userId));
  const over = !!old && old.w === id && old.u === userId && c.hasData(c.snapshot()) && [...local].some(([k, v]) => k !== own() && !sameValue(v, remote.get(k)));
  // (which workshop that tab had open is not known: the copy can come back here only when it has entries of this one)
  const kept = over && c.backupLocal('Ein Tab der alten Version', [...local.keys()].some((k) => k !== own() && remote.has(k)) ? { userId, wid: id } : undefined);
  // What the other account has already is not kept a second time. What it has not (written here after the sign-out, or without a
  // network) waits as a note for its return; without a record nobody knows, then the whole state is kept.
  let waits = 0, full = over && !kept;
  if (!over && foreign && c.hasData(c.snapshot())) { if (meta) { waits = keepUnsent(meta); full = waits < 0; } else if (copy!.u !== userId || copy!.w !== id) full = !c.backupLocal(copy?.u === userId ? 'Werkstatt gewechselt' : 'Kontowechsel', copy?.u && copy.w ? { userId: copy.u, wid: copy.w } : undefined); }
  const localHas = !foreign && c.hasData(c.snapshot()); const remoteHas = hasContent(remote);
  // This workshop never had room in this browser, so without a network an empty one stood here: what was written into that is new, every
  // entry of it, and goes in beside the rest (what had arrived before and was changed here since as well, if the account still has it as it was). No choice between "two stands" (one of them would have emptied the account).
  const away = localHas && remoteHas ? c.writtenAway({ userId, wid: id }) : null;
  if (away && [...away].every(([k, was]) => local.has(k) && (!remote.has(k) || c.hash(JSON.stringify(remote.get(k))) === was))) {
    const fresh = [...local].filter(([k]) => away.has(k));
    apply(new Map([...remote, ...fresh]), new Set(fresh.map(([k]) => k)), true); arm(g); saveMeta(); sayElsewhere(); c.setSync({ status: 'bereit', lastSyncAt: new Date().toISOString() }); void push(); return;
  }
  if (ws?.personal && localHas && remoteHas) {
    const same = remote.size === local.size && [...remote].every(([k, v]) => local.has(k) && JSON.stringify(local.get(k)) === JSON.stringify(v));
    if (!same) { pendingRemote = remote; c.setSync({ status: 'konflikt', error: 'In deinem Konto und in diesem Browser liegen unterschiedliche Stände.', local: count(local), remote: count(remote) }); publish(); return; }
  }
  // (not over the account sheet: right after the sign-in it says the same in its "Geschafft" view, and the hint lay on its links)
  if (ws?.personal && localHas && !remoteHas) { arm(g); await push(); if (g === gen && c.getSync().status === 'bereit' && useStore.getState().ui.sheet?.kind !== 'konto') toast('Deine Werkstatt ist jetzt in deinem Konto gespeichert'); return; }
  if (localHas && !ws?.personal) full = !c.backupLocal('Werkstatt gewechselt');
  const replace = () => {
    const sk = `settings/u${userId}`; const carried = !remote.has(sk);
    // eigene Einstellungen in eine neue Werkstatt mitnehmen. (Those of ANOTHER account that stood in this browser stay out: name and place are that member's, and would be sent as this one's.)
    if (carried) remote.set(sk, !copy?.u || copy.u === userId ? useStore.getState().settings : DEFAULT_SETTINGS);
    apply(remote, undefined, true); if (carried) synced.delete(sk); // not on the server yet: the push below sends them (a reader's too, see above)
    arm(g); saveMeta(); sayElsewhere(); if (over) toast(`Ein alter Tab hat die Werkstatt in diesem Browser überschrieben. Es gilt der Stand aus dem Konto${kept ? ', der andere ist gesichert' : ''}.`);
    c.setSync({ status: 'bereit', lastSyncAt: new Date().toISOString() });
    if (waits > 0 && copy!.u !== userId) toast(`${waits === 1 ? 'Eine Änderung des vorigen Kontos wartet' : `${waits} Änderungen des vorigen Kontos warten`} in diesem Browser. ${waits === 1 ? 'Sie geht' : 'Sie gehen'} ins Konto, sobald es sich hier wieder anmeldet.`);
    if (diff().length) void push(); else publish();
  };
  // No room for what would be lost here: nothing is replaced. The account sheet says so, with the file and the way on (`goOn`).
  if (full) { heldBack = () => { if (g === gen) replace(); }; c.setSync({ status: 'konflikt', platz: true, error: 'In diesem Browser liegt ein anderer Stand, der nicht im Konto ist.' }); publish(); return; }
  replace();
}
/** The state of this browser may go without a copy in it: the person has the file, or wants it gone (`heldBack`). */
export function goOn() { const go = heldBack; heldBack = null; if (go) { c.setSync({ platz: undefined }); go(); } }

export async function loadWorkshops() {
  const n = ++listAsked; const r = await c.call<{ workshops: Workshop[] }>('/workshops');
  // an answer that was asked for before one already shown is older than what stands there (two questions can overtake each other)
  if (n > listShown) { listShown = n; setLive({ workshops: r.workshops }); }
  return r.workshops;
}
export async function loadMembers() {
  if (!wid) return; const id = wid; listAt = Date.now();
  try {
    const r = await c.call<{ members: Member[]; invites: { email: string; role: Role }[]; role: Role }>(`/workshops/${id}/members`);
    if (id !== wid) return; // another workshop was opened meanwhile (or the sync stopped): these are not its members
    // the role into the list at once: the list itself comes with a second question, and that one may fail
    setLive({ members: r.members, invites: r.invites, role: r.role, workshops: withRole(live.workshops, id, r.role) });
    void loadWorkshops().catch(() => { listAt = 0; });
  } catch { listAt = 0; /* beim nächsten Mal: the next occasion asks again without waiting */ }
}

let held = false;
/** Nach der Anmeldung. */
export async function start(uid: number) {
  if (c.leaving()) return; // the account is being deleted
  stop(true); const g = ++gen; userId = uid; if (!held) { held = true; holdWindow(clientId); } setLive({ on: true }); listenWake(true);
  c.setSync({ status: 'lädt', error: undefined });
  let list: Workshop[];
  try { list = await loadWorkshops(); }
  catch (e) {
    if (g !== gen) return; const err = e as Error & { status?: number }; if (err.status === 401) { ended(); return; }
    publish(); c.setSync({ status: 'fehler', error: retrySentence(err, live.waiting > 0) });
    later(() => { if (g === gen) void start(uid); }); return;
  }
  if (g !== gen) return;
  tries = 0; const mine = list; dropNotes((n) => n.userId !== uid || mine.some((w) => w.id === n.wid));
  const want = Number((() => { try { return localStorage.getItem(activeKey(uid)); } catch { return null; } })()) || 0;
  const target = list.find((w) => w.id === want) ?? list.find((w) => w.personal) ?? list[0];
  if (!target) { c.setSync({ status: 'fehler', error: 'Keine Werkstatt gefunden.' }); return; }
  await open(target.id, g);
}
export function stop(keepUser = false) {
  // Counted before anything is let go: what waits here stays true in the live state after the sync has stopped (a session that
  // ended, a sign-out with the network gone). A start for the same account (`keepUser`) counts anew once it has loaded.
  const waiting = keepUser ? live.waiting : waitingOnDevice();
  // Without the sync this window follows the others of this browser (src/lib/cloud.ts, `storage`). What it had not sent goes over
  // their workshop first, if one of them has put its own into the storage.
  if (!keepUser && armed && !c.leaving() && abgleichBeleg.verdraengt()) {
    const l = lines(), at = { userId, wid };
    if (l.length) { applying = true; try { followed(() => { void useStore.persist.rehydrate(); }); if (abgleichBeleg.kopie()?.w === at.wid) layIn(l); else writeNote(localStorage, clientId, { ...at, at: new Date().toISOString(), given: true, l }); } finally { applying = false; } }
  }
  gen += 1; if (es) { es.close(); es = null; } if (unsub) { unsub(); unsub = null; }
  for (const t of [timer, retry, pullTimer, moveTimer]) if (t) clearTimeout(t); timer = retry = pullTimer = moveTimer = null; retryFn = null;
  if (!keepUser) tries = 0; // a new try of `start` comes through here as well: its pauses go on growing
  if (noticeId) { dropNotice(noticeId); noticeId = 0; }
  if (!keepUser) unsure.clear(); behind = false; flying = []; pushing = null; armed = false; again = false; pendingRemote = null; heldBack = null; refused.clear(); rounds.clear(); heldPrints.clear(); hush(); synced.clear(); lastObj = new Map(); shut = false; wid = 0; rev = 0; acked = 0; handed.clear(); c.setPlace(null); if (!keepUser) userId = 0;
  setLive({ on: false, workshops: [], activeId: null, role: null, members: [], invites: [], online: false, rejected: [], waiting }); void loadBambu(null);
  if (!keepUser) {
    listenWake(false);
    // Whoever stopped the sync may take the copy off this device right after (sign-out from a workshop of others, src/lib/cloud.ts
    // `clearDeviceCopy`): then nothing waits here any more. Looked at once more when that is done.
    setTimeout(() => { if (!live.on && !armed) { const now = waitingOnDevice(); if (now !== live.waiting) setLive({ waiting: now }); } }, 0);
  }
}
export function hasUnsavedChanges() { return !armed || !!timer || !!pushing || diff().length > 0; }
/** Ungespeichertes jetzt senden (vor Abmelden oder Werkstattwechsel). */
export async function flush() { if (!armed || c.getSync().status === 'konflikt') return; if (timer) { clearTimeout(timer); timer = null; } await push(); }
export async function syncNow() { if (!userId) return; if (!armed && c.getSync().status !== 'konflikt') { tries = 0; await start(userId); return; } const g = gen; refused.retry(); shut = false; if (retry) { clearTimeout(retry); retry = null; retryFn = null; } tries = 0; await flush(); if (g === gen && !pushing) await pull(g); }
/** Konflikt beim ersten Abgleich: den Stand dieses Browsers behalten (ersetzt den Stand im Konto). */
export async function keepLocal() {
  if (!pendingRemote) return; const g = gen; const remote = pendingRemote; pendingRemote = null;
  refused.clear(); synced.clear(); for (const k of remote.keys()) synced.set(k, '\u0000'); lastObj = new Map();
  arm(g); await push();
}
/** Konflikt beim ersten Abgleich: den Stand aus dem Konto übernehmen (der Stand des Browsers wird vorher gesichert). */
export function takeRemote(kept = true) {
  if (!pendingRemote) return; const g = gen; const remote = pendingRemote; pendingRemote = null;
  // an account without settings of this member (as in `open`): the ones of this browser stay instead of the defaults, and are sent
  const sk = own(); const carried = !remote.has(sk); if (carried) remote.set(sk, useStore.getState().settings);
  if (kept) c.backupLocal('Stand aus dem Konto übernommen', { userId, wid }); refused.clear(); synced.clear(); apply(remote, undefined, true); if (carried) synced.delete(sk); arm(g); saveMeta();
  c.setSync({ status: 'bereit', lastSyncAt: new Date().toISOString(), error: undefined, local: undefined, remote: undefined });
  toast(`Stand aus dem Konto übernommen.${kept ? ' Der vorige Stand dieses Browsers ist gesichert.' : ''}`);
  if (diff().length) void push(); else publish();
}

// ---- Werkstätten und Mitglieder ----
export async function switchWorkshop(id: number) {
  if (id === wid || !userId) return;
  await flush();
  if (hasUnsavedChanges()) {
    // only refused entries hold the workshop open: the connection is fine, so name them (again) with the way to the first
    if (refused.size && !pushing && !timer && diff().length === refused.size) tell(true);
    else toast('Es gibt noch ungespeicherte Änderungen. Bitte zuerst die Verbindung prüfen.');
    return;
  }
  const g = ++gen; if (unsub) { unsub(); unsub = null; }
  await open(id, g); const w = live.workshops.find((x) => x.id === id); if (w && g === gen) toast(`Werkstatt: ${w.name}`);
}
export async function createWorkshop(name: string) { const r = await c.call<{ id: number }>('/workshops', { json: { name } }); await loadWorkshops(); await switchWorkshop(r.id); }
export async function renameWorkshop(name: string) { await c.call(`${base()}/rename`, { json: { name } }); await loadWorkshops(); }
/** The server asks for the name and the password itself (POST /workshops/:id/delete), so an open session alone deletes nothing. */
export async function deleteWorkshop(name: string, password: string) { await c.call(`${base()}/delete`, { json: { name, password } }); dropPictures(); await start(userId); }
export async function invite(email: string, role: Role) { await c.call(`${base()}/invites`, { json: { email, role } }); await loadMembers(); }
export async function revokeInvite(email: string) { await c.call(`${base()}/invites/revoke`, { json: { email } }); await loadMembers(); }
export async function setRole(memberId: number, role: Role) { await c.call(`${base()}/members/${memberId}`, { json: { role } }); await loadMembers(); }
export async function removeMember(memberId: number) { await c.call(`${base()}/members/${memberId}/remove`, { json: {} }); if (memberId === userId) { dropPictures(); await start(userId); } else await loadMembers(); }
/** Datei in die geöffnete Werkstatt hochladen. `null`, wenn gerade keine Werkstatt mit Schreibrecht verbunden ist. */
export async function uploadFile(file: Blob, name: string): Promise<{ url: string; size: number; image: boolean } | null> {
  if (!live.on || !wid || live.role === 'reader') return null;
  // (without a network the browser's own words, "Failed to fetch", would be what the user reads)
  let r: Response; try { r = await fetch(`/api/workshops/${wid}/files`, { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/octet-stream', 'X-File-Name': encodeURIComponent(name) }, body: file }); } catch { throw Object.assign(new Error(NETZ), { kind: 'netz' }); }
  const j = await r.json().catch(() => null) as { ok?: boolean; url?: string; size?: number; image?: boolean; error?: string } | null;
  if (!r.ok || !j?.ok || !j.url) throw Object.assign(new Error(j?.error ?? 'Die Datei konnte nicht hochgeladen werden.'), { status: r.status });
  return { url: j.url, size: j.size ?? file.size, image: !!j.image };
}
