/**
 * What a window leaves behind when it goes with changes the account does not have yet (closed right after typing, closed without a
 * network): a small note in the browser's storage, "3druckwerkbank:offen:<window>". Another window of this browser lays it into
 * its own workshop at once, otherwise the next start does. Needed because all windows share ONE stored workshop: with an account
 * each of them writes its own state there, so what the closed one had typed is gone with the next change of the open one.
 * The note holds data of the workshop: it goes when the account goes (`dropNotes`: src/lib/cloud.ts; the gate, server/tor.js, and
 * a private site clear every key with the prefix 3druckwerkbank:).
 * Pure but for the storage handed in (test: scripts/abgleich-notiz-test.mjs).
 */

export const NOTE = '3druckwerkbank:offen:';
type Obj = Record<string, unknown>;
/** One entry: `v` as it is in the window that went (null: deleted there), `b` what it had agreed on with the account (text; '': something, but the text is not known; left out: the entry is new), `s` what it had sent without an answer, the oldest first ('': a deletion), `f` the last of them was heard to fail. */
export interface Line { k: string; v?: unknown; b?: string; s?: string[]; f?: true; /** a window went on from `v` and changed it (`outdated`): only `s` still says something */ in?: true }
export interface Note { userId: number; wid: number; at: string; /** the revision of the workshop its window had loaded up to */ rev?: number; /** its window lives, but goes on without it (`stop` in src/lib/live.ts) */ given?: true; l: Line[] }
type Keys = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

/** A note takes at most this much (characters): the browser's storage holds about 5 million, and the workshop itself lies there too. */
const MOST = 1_500_000;
export function writeNote(store: Keys, me: string, note: Note | null) {
  try {
    if (!note?.l.length) { store.removeItem(NOTE + me); return; }
    let text = JSON.stringify(note);
    if (text.length > MOST) text = JSON.stringify({ ...note, l: note.l.map(({ b, ...x }) => (b === undefined ? x : { ...x, b: '' })) });   // (without what was agreed: the entry then counts as a whole)
    if (text.length > MOST) return;
    store.setItem(NOTE + me, text);
  } catch { try { store.removeItem(NOTE + me); } catch { /* no storage */ } /* full: the workshop beside it holds the change until another window writes */ }
}
const noteKeys = () => { try { return Object.keys(localStorage).filter((k) => k.startsWith(NOTE)); } catch { return []; } };
const read = (k: string): Note | null => { try { const n = JSON.parse(localStorage.getItem(k) ?? 'null') as Note | null; return n && typeof n.userId === 'number' && typeof n.wid === 'number' && Array.isArray(n.l) ? n : null; } catch { return null; } };
/**
 * Another account opens its workshop here while this one holds changes its own account never got: they stay as a note of the old
 * account (`given`: no window stands behind it) and are laid in when it signs in again. What a closed window noted already is not
 * noted twice: laid in twice, its grams would go off twice. Answers whether all of it is kept now; nothing is replaced before that.
 */
export function keepNote(store: Keys, name: string, note: Note): boolean {
  const had = new Set(noteKeys().flatMap((k) => { const n = read(k); return n?.userId === note.userId && n.wid === note.wid ? n.l.filter((x) => !x.in).map((x) => `${x.k} ${JSON.stringify(x.v ?? null)}`) : []; }));
  const l = note.l.filter((x) => !had.has(`${x.k} ${JSON.stringify(x.v ?? null)}`)); if (!l.length) return true;
  const text = JSON.stringify({ ...note, l });
  try { store.setItem(NOTE + name, text); if (store.getItem(NOTE + name) === text) return true; } catch { /* full */ }
  try { store.removeItem(NOTE + name); } catch { /* no storage */ } return false;
}
/** How many changes of OTHER accounts wait in this browser for their sign-in. */
export const waitingForOthers = (userId: number): number => noteKeys().reduce((s, k) => { const n = read(k); return s + (n && n.userId !== userId ? n.l.filter((x) => !x.in && !x.k.startsWith('settings/')).length : 0); }, 0);
/**
 * Is the window that left a note really gone? A tab that is only hidden leaves one too (a phone kills it without another word), but
 * it holds its changes itself and may go on from them: taken over by another tab meanwhile, the older word came back over the newer
 * one. So each window holds a lock of its own name as long as it lives; the browser lets it go when the page is gone, however it went.
 * Without this part of the browser every note counts as left behind.
 */
const LOCK = '3druckwerkbank:fenster:';
const locks = (): LockManager | undefined => (typeof navigator === 'undefined' ? undefined : navigator.locks);
export function holdWindow(me: string) { void locks()?.request(LOCK + me, () => new Promise<void>(() => { /* until the page goes */ })).catch(() => { /* not allowed here */ }); }
export const isGone = async (window: string): Promise<boolean> => { const l = locks(); if (!l) return true; try { return await l.request(LOCK + window, { ifAvailable: true }, (got) => !!got); } catch { return true; } };
export const whenGone = (window: string, then: () => void) => { void locks()?.request(LOCK + window, () => { then(); }).catch(() => { /* not allowed here */ }); };
/** The windows of this account that left a note, and the workshop each is about. */
export const noteOwners = (userId: number, me: string): { window: string; wid: number; given: boolean; count: number }[] => noteKeys().filter((k) => k !== NOTE + me).flatMap((k) => { const n = read(k); return n?.userId === userId ? [{ window: k.slice(NOTE.length), wid: n.wid, given: !!n.given, count: n.l.filter((x) => !x.in).length }] : []; });
/**
 * The notes of other windows about this workshop, the oldest first, and the way to remove them once they are laid in. `rev`: how
 * far this window has loaded. A note from further on has to wait (`later`): what it agreed on and this window has not heard of yet
 * would read as taken away here. `gone`: is the window of that name gone (`isGone`)?
 */
export function notesFor(userId: number, wid: number, me: string, rev = Infinity, gone: (window: string) => boolean = () => true): { notes: Note[]; later: boolean; done: () => void } {
  const all = noteKeys().filter((k) => k !== NOTE + me).map((k) => [k, read(k)] as const).filter((x): x is readonly [string, Note] => x[1]?.userId === userId && x[1].wid === wid && (!!x[1].given || gone(x[0].slice(NOTE.length)))), mine = all.filter(([, n]) => !(n.rev! > rev));
  mine.sort((a, b) => (a[1].at < b[1].at ? -1 : 1));
  return { notes: mine.map(([, n]) => n), later: mine.length < all.length, done: () => { for (const [k] of mine) try { localStorage.removeItem(k); } catch { /* no storage */ } } };
}
let following = false;
/** Runs `fn`, which puts what ANOTHER window wrote into the store: no change of this one. */
export const isFollowing = () => following;
export const followed = (fn: () => void) => { following = true; try { fn(); } finally { following = false; } };
/**
 * This window goes on from what a note says (it has read it with the stored workshop) and changes it: the note's version is older
 * from now on and must not be laid over the newer one. What it says about sending stays. `was`: the changed entries as they were,
 * `of`: whose they are (a note about another workshop stays as it is: opening this one replaces the entries of that one here).
 */
export function outdated(was: readonly [string, string][], of: { u?: number; w?: number }) {
  if (following || !was.length || !of.w) return;
  for (const key of noteKeys()) {
    const n = read(key); if (!n || n.userId !== of.u || n.wid !== of.w) continue; let any = false;
    const l = n.l.map((x): Line | null => { if (x.in || !was.some(([k, t]) => k === x.k && t === JSON.stringify(x.v ?? null))) return x; any = true; return x.s ? { k: x.k, s: x.s, ...(x.f ? { f: x.f } : {}), in: true } : null; }).filter((x): x is Line => !!x);
    if (any) try { if (l.length) localStorage.setItem(key, JSON.stringify({ ...n, l })); else localStorage.removeItem(key); } catch { /* no storage: it stays as it is */ }
  }
}
/** Is there a note at all? */
export const anyNote = () => noteKeys().length > 0;
/** The entry "list/id" of a workshop, null when it has none. */
function entry(state: Obj, k: string): Obj | null {
  const i = k.indexOf('/'), list = state[k.slice(0, i)]; if (k.startsWith('settings/')) return (list ?? null) as Obj | null;
  return Array.isArray(list) ? (list as Obj[]).find((x) => x.id === k.slice(i + 1)) ?? null : null;
}
/** Removes notes (all, or those `keep` does not want): the account left this browser, or no longer has the workshop. */
export function dropNotes(keep: (n: Note) => boolean = () => false) { for (const k of noteKeys()) { const n = read(k); if (!n || !keep(n)) try { localStorage.removeItem(k); } catch { /* no storage */ } } }

/**
 * The three versions of the workshop a note stands for, as `drueber` (src/lib/speicher.ts) wants them: what both knew, what the
 * window that went made of it, and what stands here now (`now`). Entries the note does not name are the same object in all three.
 * null: everything in it is here already. `agreed`: what counts as known by both for an entry that was sent (`agreedAfter`).
 */
export function asStates(now: Obj, lines: readonly Line[], agreed: (base: Obj | undefined, sent: (Obj | null)[], mine: Obj | null, theirs: Obj | null, coll: string, guess: boolean) => Obj | undefined): { base: { state: Obj }; mine: { state: Obj }; theirs: { state: Obj } } | null {
  const base: Obj = {}, mine: Obj = {}, theirs: Obj = {}; let any = false;
  for (const { k, v, b, s, f, in: stands } of lines) {
    if (stands) continue;
    const i = k.indexOf('/'), coll = k.slice(0, i), id = k.slice(i + 1); const own = coll === 'settings';
    const list = now[coll]; if (own ? !list : !Array.isArray(list)) continue;
    const here = entry(now, k), left = (v ?? null) as Obj | null;
    if (JSON.stringify(here) === JSON.stringify(left)) continue;
    let was: Obj | undefined; try { was = b ? JSON.parse(b) as Obj : undefined; } catch { was = undefined; }
    if (s && b !== '') was = agreed(was, s.map((t) => (t ? JSON.parse(t) as Obj : null)), left, here, coll, !f);
    if (was && here && JSON.stringify(was) === JSON.stringify(here)) was = here;
    any = true;
    if (own) { base[coll] = was ?? here; mine[coll] = left ?? here; theirs[coll] = here; continue; }
    base[coll] ??= list; mine[coll] ??= list; theirs[coll] = list;
    const put = (l: unknown, x: Obj | null | undefined) => { const out = (l as Obj[]).filter((y) => y.id !== id || !!x).map((y) => (y.id === id ? x! : y)); return x && !out.includes(x) ? [...out, x] : out; };
    base[coll] = put(base[coll], was); mine[coll] = put(mine[coll], left);
  }
  return any ? { base: { state: base }, mine: { state: mine }, theirs: { state: theirs } } : null;
}
