/**
 * Two people, one entry: what each of them changed since the state both knew is laid together, field by field, instead of the
 * later one replacing the earlier one. Pure: no store, no React, no network (test: scripts/zusammenfuehren-test.mjs). The sync
 * (src/lib/live.ts) calls it when a foreign change arrives for an entry with unsent changes of this browser, and when the server
 * did not store a change because somebody else had written the entry meanwhile.
 *
 * The rules, for one entry with `base` (what both knew), `mine` (this browser) and `theirs` (the account):
 *   - field by field at the top level: changed only by them -> theirs; only by me -> mine; both to the same -> that;
 *     both differently -> mine stays, and the field is named in `kept`
 *   - a field that is a list of objects with `id` (milestones, files, history, maintenance ...) is merged element by element
 *     by the same rules: added by either side stays, removed by one side and untouched by the other goes, removed by one and
 *     changed by the other stays (removing is the more destructive step); order: theirs first, my additions appended
 *     (only what I put in front of everything that was there, as in a history kept newest first, stays in front)
 *   - an AMOUNT (grams of a spool, hours of a printer) both changed is what was there plus both differences, never below 0;
 *     a number somebody SET (the scales, hours typed in) is a statement: it stands, and only the single bookings after it that
 *     its side does not have are taken off again (see AMOUNTS)
 *   - every other list and every object counts as one value
 *   - no `base` known (this browser never agreed on the entry, or the record of it is gone): mine wins as a whole, and every
 *     field that differs is named in `kept`
 *   - deleted by them, changed by me: mine stays, the entry comes back (`back`)
 *   - deleted by me, changed by them: THEIR entry stays (`stays`)
 *   - moved to the trash (`deletedAt`: a project is never removed, only marked) is a deletion in everything but the storage,
 *     and the two rules above hold for it: trashed by them while I changed another field: merged, and out of the trash again
 *     (`back`); trashed by me while they changed another field: theirs stays as it is (`stays`)
 *   - a print that is booked on their side and not on mine is theirs as a whole (`booked`): a booking is never merged away,
 *     and a half-booked print (their result, my running state) would book the material twice. Unless both knew the booking: then
 *     I took it back ("Rückgängig"), a change like any other
 *   - a print one side took out of the queue while the other started it: it runs (`stays`, `back`), it is on the printer. And
 *     what a started print prints with (spool, printer, grams, time) is what the starting side had, not what the other changed
 *   - `at` and `allDay` of an appointment are one value: whoever moved it says both
 *   - the spools of a print and what each gives (`spoolId`, `parts`, the two sums) are one value where a version has several
 *     (`teileMischen`, src/lib/druckteile.ts), and so are start and end of a print both corrected
 *   - stamps of the last change (`updatedAt`) are not content: the later one stays, and they are never named
 */
import { gutschrift, reserviert, rollenVon, teileMischen, teileVon, wegAm } from './druckteile.ts';

export type Entry = Record<string, unknown>;
export interface Merged {
  /** The entry as it is from now on; `null`: it is deleted. */
  value: Entry | null;
  /** Fields taken from them. */
  taken: string[];
  /** Fields both changed differently: mine stays. */
  kept: string[];
  /** The result is what the account already has: nothing needs sending. */
  same: boolean;
  /** They deleted it, I changed it: it is there again. */
  back?: boolean;
  /** I deleted it, they changed it: it stays. */
  stays?: boolean;
  /** Their booked print replaced my unbooked one as a whole. */
  booked?: boolean;
}

const STAMPS = new Set(['updatedAt', 'weighedAt', 'drawnAt', 'heldAt', 'hoursSetAt', 'takenAt']);
/** Fields that only mean something together: the second goes with whoever wins the first. */
const PAIRS: Record<string, [string, string]> = { appointments: ['at', 'allDay'] };

/**
 * The amounts. Two people who book 40 g and 60 g from the same spool of 500 g leave 400 g, not 460 or 440: what each took is a
 * difference to what both knew, and differences add up. `set`: the stamp of a number somebody typed or a printer measured
 * (`upsertSpool`, `upsertDevice` in src/store.ts write it), `moved`: the stamp of the last booking. The stamps also keep two
 * equal bookings apart (40 g and 40 g are 80 g): without them both entries would look the same and one booking would be lost.
 * A booking both sides HAVE is one booking (the answer to a save was lost: the account holds mine already): the hand bookings say it
 * by their id, the prints by themselves (`countedBy`). What was booked after a statement is told by the time of each single booking
 * (`handBookings[].at`, `takenAt` of a print): one stamp for the last of them could not say which ones the scales had seen.
 */
const AMOUNTS: Record<string, Record<string, { set?: string; moved?: string }>> = {
  spools: { remainingGrams: { set: 'weighedAt', moved: 'drawnAt' }, reservedGrams: {} },
  devices: { hoursTotal: { set: 'hoursSetAt' } },
};
const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const text = (v: unknown): string => (typeof v === 'string' ? v : '');
const glatt = (n: number) => Math.max(0, Math.round(n * 1e6) / 1e6);
/** The side of a merge. */
type Side = 'mine' | 'theirs';
/** What the merge has to know besides the three versions: the list the entry belongs to, what a print counted twice (`doubled`), and what the prints `side` ended after `since` did, without those the other side ended as well (`late`; `last`: when that side booked last, for a print without a time of its own). */
export interface Context { coll?: string; doubled?: (field: string) => number; late?: (field: string, since: string, side: Side, last: string) => number }
type Hand = { id: unknown; at: unknown; grams: unknown };
const hand = (x: Entry): Hand[] => (Array.isArray(x.handBookings) ? (x.handBookings as Hand[]).filter((h) => isObj(h) && num(h.grams)) : []);
const without = (list: Hand[], ...others: Entry[]) => { const ids = new Set(others.flatMap(hand).map((h) => h.id)); return list.filter((h) => !ids.has(h.id)); };
const gramsOf = (list: Hand[]) => list.reduce((n, h) => n + (h.grams as number), 0);
/** Bookings by hand both sides have and `base` has not: the account holds mine already. */
const shared = (b: Entry, m: Entry, t: Entry) => { const theirs = new Set(hand(t).map((h) => h.id)); return without(hand(m), b).filter((h) => theirs.has(h.id)); };

/** A spool keeps its last bookings by hand only (`bookConsumption`, src/store.ts): a new one pushes the oldest out of the list. */
export const HAND_MAX = 200;
/** How many of the oldest bookings of `b` the new ones of one side pushed out of its list. Nobody took those back. */
const pushedOut = (b: Entry, x: Entry) => Math.max(0, hand(b).length + without(hand(x), b).length - HAND_MAX);
/** The other way round: bookings by hand both sides have taken back (one of them without hearing that it had arrived). It is one taking back. (Not what only fell out of a full list on either side: its grams would go off once more.) */
const undone = (b: Entry, m: Entry, t: Entry) => without(hand(b).slice(Math.max(pushedOut(b, m), pushedOut(b, t))), m, t);

/** One amount both sides moved. `undefined`: it cannot be reckoned (no number was agreed on), the ordinary rule holds. */
function amount(k: string, how: { set?: string; moved?: string }, b: Entry, m: Entry, t: Entry, ctx: Context): { v: number; from: 'both' | 'mine' | 'theirs' } | undefined {
  const [vb, vm, vt] = [b[k], m[k], t[k]]; if (!num(vb) || !num(vm) || !num(vt)) return undefined;
  const said = (x: Entry) => !!how.set && text(x[how.set]) > text(b[how.set]);
  if (!said(m) && !said(t)) return { v: glatt(vb + (vm - vb) + (vt - vb) + (ctx.doubled?.(k) ?? 0) + (how.moved ? gramsOf(shared(b, m, t)) - gramsOf(undone(b, m, t)) : 0)), from: 'both' };
  const mineSays = said(m) && !(said(t) && text(t[how.set as string]) >= text(m[how.set as string]));
  const [word, other] = mineSays ? [m, t] : [t, m];
  // booked by the other side after the number was set: that still goes off. Booked before, or booked on both sides: whoever set the
  // number saw it gone already, or it is in the number since
  const since = text(word[how.set as string]);
  const later = (ctx.late?.(k, since, mineSays ? 'theirs' : 'mine', how.moved ? text(other[how.moved]) : '') ?? 0) - (how.moved ? gramsOf(without(hand(other), b, word).filter((h) => text(h.at) > since)) : 0);
  return { v: glatt((word[k] as number) + later), from: later ? 'both' : mineSays ? 'mine' : 'theirs' };
}

/** The lines a booking by hand writes under the notes of a spool: added by both, both stay (`known`: they have bookings of mine, their lines stand there already). `null`: something else was written. */
function bothLines(b: unknown, m: unknown, t: unknown, known: boolean): string | null {
  const base = text(b), plus = (x: string) => (x.startsWith(base) && (base ? x[base.length] === '\n' : /^\d{1,2}\.\s?\d{1,2}\.\s?\d{4}: .* g gebucht/.test(x)) ? x.slice(base.length).replace(/^\n/, '') : null);
  if (typeof m !== 'string' || typeof t !== 'string') return null;
  const [pm, pt] = [plus(m), plus(t)]; if (!pm || !pt) return null;
  const [lm, lt] = [pm.split('\n'), pt.split('\n')]; let i = 0; while (known && i < lm.length && lm[i] === lt[i]) i += 1;
  return [t, ...lm.slice(i)].join('\n');
}

/** A print both sides know about, in its versions: what both knew, mine, theirs, and what stands after the merge. */
export interface Printed { base: unknown; mine: unknown; theirs: unknown; merged: unknown; /** what I had sent of it without an answer, and it arrived: both sides have it. Counts only for a spool or printer where the same is not known (`reckoned`) */ shared?: boolean; /** the revision of the workshop the print stands in the account with */ rev?: number; /** (with `shared`) the print as it stands there now: somebody may have changed it after mine arrived */ there?: unknown }
/**
 * The prints that count for one entry. `arrived`: what I had sent of it stands in the account, its base is that. `rev`: the revision
 * their version of it was written with. Older than my print there: somebody wrote it a moment before, so it was not stored with the
 * print and what the print took is not in it. That is only a guess once somebody touched the print again (it has a newer revision
 * then), so the number itself is asked first (`contains`, with `at`: the entry it is about).
 */
export function reckoned(prints: readonly Printed[], arrived?: boolean, rev = Infinity, at?: { coll: string; id: string; agreed: Entry | undefined; theirs: Entry | null }): Printed[] {
  const list = prints.filter((p) => !(p.shared && arrived)), says = at ? contains(list, at.coll, at.id, at.agreed, at.theirs) : undefined;
  return list.map((p) => (p.shared && !(says ?? !(p.rev! > rev)) ? { ...p, theirs: p.base } : p));
}
/** Are the prints I had sent (`shared`) in the number the account has? What it moved since both agreed is what the prints of the others took, with mine or without. Undefined: it does not come out either way, or somebody set the number. */
function contains(prints: readonly Printed[], coll: string, id: string, agreed: Entry | undefined, theirs: Entry | null): boolean | undefined {
  const field = coll === 'spools' ? 'remainingGrams' : 'hoursTotal', set = AMOUNTS[coll]?.[field]?.set, was = agreed?.[field], is = theirs?.[field];
  if (!agreed || !theirs || !set || !num(was) || !num(is) || text(agreed[set]) !== text(theirs[set])) return undefined;
  const e = (p: unknown) => effect(p, coll, id, field, was, text(agreed[set])), sum = (l: readonly Printed[]) => l.reduce((n, p) => n + e(p.there ?? p.theirs) - e(p.base), 0);
  const mine = sum(prints.filter((p) => p.shared)), others = sum(prints.filter((p) => !p.shared)), moved = is - was + gramsOf(without(hand(theirs), agreed));
  const all = Math.abs(moved - others - mine) < 1e-3, none = Math.abs(moved - others) < 1e-3; return all === none ? undefined : all;
}
/** Nobody booked anything on this spool (this printer) there since both agreed: what a print took is then not in it, though the print itself has arrived (the two were not stored together, and somebody else wrote the spool meanwhile). */
export const ungebucht = (coll: string, agreed: Entry | undefined, theirs: Entry | null): boolean => !!agreed && !!theirs && (coll === 'spools' ? text(agreed.drawnAt) === text(theirs.drawnAt) && agreed.remainingGrams === theirs.remainingGrams : coll === 'devices' && agreed.hoursTotal === theirs.hoursTotal);
/** What one print does to an amount: a waiting or running one holds its grams back, an ended one took grams off its spool and gave its printer hours. */
function effect(p: unknown, coll: string, id: string, field: string, most: number, seen = ''): number {
  if (!isObj(p)) return 0;
  const ended = p.booked === true || (p.status === 'abgebrochen' && p.booked !== false);   // (false: a print from outside, never taken off)
  if (coll === 'spools') {
    if (field === 'reservedGrams') return ended ? 0 : reserviert(p as Druck).get(id) ?? 0;
    // (weighed after the grams had left: the number contains them whatever the print says since, a correction moved nothing there)
    if (field === 'remainingGrams') return ended ? -Math.min(most, wegVon(p, id, (at) => !seen || at >= seen)) : 0;
  }
  if (coll === 'devices' && p.printerId === id && field === 'hoursTotal' && ended) return seen && wegAm(p as Weg) < seen ? 0 : gutschrift(p as Weg);
  return 0;
}
type Weg = Parameters<typeof wegAm>[0] & Parameters<typeof gutschrift>[0];
/** What an ended print took from a spool, of those parts whose time (`wegAm`) counts. */
const wegVon = (p: Entry, id: string, zaehlt: (at: string) => boolean): number => teileVon(p as Druck).reduce((n, x) => (x.spoolId === id && zaehlt(wegAm(p as Weg, x)) ? n + Math.max(0, (x.used ?? 0) - (x.over ?? 0)) : n), 0);
type Druck = Parameters<typeof reserviert>[0];
/**
 * The same print ended on both sides ("Ergebnis buchen" on the phone and on the computer): each side took its grams, but it is one
 * print. Answers how far the sum of both differences is off for an entry of `coll`: what the merged print does, instead of what
 * each side's version did.
 */
export const doubledBy = (prints: readonly Printed[], coll: string, id: string, base: Entry | null | undefined) => (field: string): number => {
  const vorrat = base?.remainingGrams, most = num(vorrat) ? vorrat : Infinity, seen = text(base?.[coll === 'devices' ? 'hoursSetAt' : 'weighedAt']); const e = (p: unknown) => effect(p, coll, id, field, most, seen);
  return prints.reduce((sum, p) => sum + e(p.merged) + e(p.base) - e(p.mine) - e(p.theirs), 0);
};
/** A print that has ended, one way or the other. */
export const over = (p: unknown) => isObj(p) && (p.booked === true || p.status === 'abgebrochen');
/**
 * What the prints that changed on either side say about the amounts of one entry (`Context`). `prints`: ALL of them, also those only
 * one side changed (its other two versions are then the same object): after a weighing every one of them may be a booking the
 * scales have not seen.
 */
export const countedBy = (prints: readonly Printed[], coll: string, id: string, base: Entry | null | undefined): Pick<Context, 'doubled' | 'late'> => ({
  doubled: doubledBy(prints, coll, id, base),
  late: (field, since, side, last) => {
    const most = num(base?.remainingGrams) ? base.remainingGrams : Infinity;
    return prints.reduce((sum, p) => {
      const [x, word] = side === 'mine' ? [p.mine, p.theirs] : [p.theirs, p.mine]; if (!over(x) || over(p.base) || over(word)) return sum;
      if (text((x as Entry).takenAt)) return sum + effect(x, coll, id, field, most, since);
      const at = isObj(p.base) ? last || text((x as Entry).finishedAt) : '';   // (a print booked before 30.12. has no time of its own)
      return at > since ? sum + effect(x, coll, id, field, most) : sum;
    }, 0);
  },
});
/**
 * A spool or printer that is no clash, though BOTH sides changed a print it belongs to: one corrected the grams and the other the
 * time, or one changed the spool while the other booked the print. It says what that one version of the print made of it; where
 * another version stands now, it has to fit that one. (Both made the same of it: it is in the number once.) `rev`: the revision the
 * entry was written with. The same as their print: the two were stored together, and the number says what THEIR version made of it.
 * The same object where nothing is off.
 */
export function settleOneSided<T extends Entry>(v: T, coll: string, prints: readonly Printed[], rev?: number): T {
  const both = prints.filter((p) => !p.shared && p.mine !== p.base && p.theirs !== p.base); if (!both.length) return v;
  const vorrat = v.remainingGrams, most = num(vorrat) ? vorrat : Infinity, seen = text(v[coll === 'devices' ? 'hoursSetAt' : 'weighedAt']);
  let out = v; for (const k of Object.keys(AMOUNTS[coll] ?? {})) {
    if (!num(v[k])) continue; const e = (p: unknown) => effect(p, coll, text(v.id), k, most, seen);
    const d = both.reduce((sum, p) => { const m = e(p.mine), t = e(p.theirs); if (rev !== undefined && p.rev === rev) return sum + e(p.merged) - t; return sum + e(p.merged) - m + (Math.abs(m - t) < 1e-9 ? 0 : e(p.base) - t); }, 0);
    if (Math.abs(d) > 1e-6) out = { ...out, [k]: glatt((v[k] as number) + d) };
  }
  return out;
}
/** The spools and printers a print both sides acted on names in any of its versions: what they say has to fit to the print as it is now (`settleSpool`, `settlePrinter`). */
export function touchedBy(prints: readonly Printed[]): { spools: Set<string>; printers: Set<string> } {
  const spools = new Set<string>(), printers = new Set<string>();
  for (const p of prints) { if (p.mine === p.base || p.theirs === p.base) continue; for (const v of [p.base, p.mine, p.theirs, p.merged]) if (isObj(v)) { for (const s of rollenVon(v as Druck)) spools.add(s); if (text(v.printerId)) printers.add(text(v.printerId)); } }
  return { spools, printers };
}

const isObj = (v: unknown): v is Entry => typeof v === 'object' && v !== null && !Array.isArray(v);

/** The same content, whatever the order of the keys (a value from the server and the same value from the store). `undefined` equals a missing key. */
export function sameValue(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (Array.isArray(a) || Array.isArray(b)) {
    if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false;
    return a.every((x, i) => sameValue(x, b[i]));
  }
  if (!isObj(a) || !isObj(b)) return false;
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  for (const k of keys) if (!sameValue(a[k], b[k])) return false;
  return true;
}

type Row = Entry & { id: string | number };
/** A list the merge can take apart: every element an object with its own `id`, no `id` twice. An empty list counts. */
function rows(v: unknown): Map<string, Row> | null {
  if (!Array.isArray(v)) return null;
  const m = new Map<string, Row>();
  for (const x of v) {
    if (!isObj(x) || (typeof x.id !== 'string' && typeof x.id !== 'number')) return null;
    const id = String(x.id); if (m.has(id)) return null;
    m.set(id, x as Row);
  }
  return m;
}

/** Field by field. `clash` hears every field both changed differently (mine stays), `took` every field that came from them. */
function fields(base: Entry, mine: Entry, theirs: Entry, took: (k: string) => void, clash: (k: string) => void, ctx: Context = {}): Entry {
  const amounts = (ctx.coll && AMOUNTS[ctx.coll]) || {};
  const out: Entry = {};
  // their order of keys first, then what only I have: a merged entry that equals theirs then has their text as well
  const keys = new Set([...Object.keys(theirs), ...Object.keys(mine)]);
  for (const k of keys) {
    const b = base[k], m = mine[k], t = theirs[k];
    let v: unknown;
    // (an amount both moved, asked first: two equal bookings reach the same number and are still two)
    // (nor does it matter who moved it where a print counts otherwise than its side booked it: deleted there after it had arrived)
    const both = !sameValue(b, m) && !sameValue(b, t), off = !both && !!amounts[k] && !sameValue(m, t) && !(amounts[k].set && (mine[amounts[k].set] ?? theirs[amounts[k].set])) && !!ctx.doubled?.(k);
    const sum = amounts[k] && (both || off) ? amount(k, amounts[k], base, mine, theirs, ctx) : undefined;
    const lines = !sum && ctx.coll === 'spools' && k === 'notes' && !sameValue(m, t) ? bothLines(b, m, t, shared(base, mine, theirs).length > 0) : null;
    if (sum) { v = sum.v; if (sum.from === 'mine') { if (!sameValue(m, t)) clash(k); } else took(k); }
    else if (lines !== null) { v = lines; took(k); }
    else if (sameValue(m, t)) v = t;
    else if (STAMPS.has(k)) v = String(m ?? '') > String(t ?? '') ? m : t;
    else if (sameValue(b, m)) { v = t; took(k); }
    else if (sameValue(b, t)) v = m;
    else {
      const list = lists(b, m, t, () => took(k), () => clash(k));
      if (list) v = list; else { v = m; clash(k); }
    }
    if (v !== undefined) out[k] = v;
  }
  const pair = ctx.coll ? PAIRS[ctx.coll] : undefined;
  if (pair) { const [lead, rest] = pair, from = sameValue(base[lead], mine[lead]) && !sameValue(base[lead], theirs[lead]) ? theirs : sameValue(base[lead], mine[lead]) ? undefined : mine; if (from) { if (from[rest] === undefined) delete out[rest]; else out[rest] = from[rest]; } }
  return out;
}

/** Both changed a list of objects with `id`: element by element. `null`: it is no such list, it counts as one value. */
function lists(b: unknown, m: unknown, t: unknown, took: () => void, clash: () => void): unknown[] | null {
  if (Array.isArray(b)) { m ??= []; t ??= []; }   // (the last element was taken away and the field with it: an empty list, not "no list")
  const mine = rows(m), theirs = rows(t), base = b === undefined ? new Map<string, Row>() : rows(b);
  if (!mine || !theirs || !base) return null;
  const out: unknown[] = [];
  for (const [id, their] of theirs) {
    const my = mine.get(id), old = base.get(id);
    if (my) {
      if (sameValue(my, their)) out.push(their);
      else if (!old) { out.push(my); clash(); } // both added an element with the same id, differently
      else out.push(fields(old, my, their, took, clash));
    } else if (!old) { out.push(their); took(); }  // added by them
    else if (!sameValue(old, their)) { out.push(their); took(); } // removed by me, changed by them: it stays
    // else: removed by me, untouched by them: it goes
  }
  // What I put in front of everything that was there (a history is kept newest first) stays in front; every other addition of mine
  // follows theirs.
  const front: unknown[] = []; let head = [...mine.keys()].some((id) => base.has(id) || theirs.has(id));
  for (const [id, my] of mine) {
    if (theirs.has(id)) { head = false; continue; }
    const old = base.get(id);
    if (!old) (head ? front : out).push(my);        // added by me
    else { head = false; if (!sameValue(old, my)) out.push(my); else took(); } // removed by them: changed by me it stays, untouched it goes
  }
  return [...front, ...out];
}

/** A print starts, ends and is booked once: another moment there is somebody else's. (`takenAt` too: a print whose time ran out ends at the same reckoned moment on both devices.) */
const ONCE = new Set(['startedAt', 'finishedAt', 'takenAt']);

/**
 * What counts as known by both for an entry this browser SENT without hearing whether it arrived (the answer was lost, the page
 * was closed while it was on its way). `sent`: what was sent, the oldest first (null: a deletion), `theirs`: what the account has.
 *   - the account shows it: it arrived, and that is what both know. Taking it back here is then a change like any other, and what
 *     the others did afterwards is theirs. A new element of a list proves it. An equal field alone does not: both may have ticked
 *     a step and come to 50 %. It counts only when nothing I had sent with it is missing there, and nothing of what I had sent
 *     before either: each save carries the whole entry. (The time of a print runs out on both devices by itself; the spool changed
 *     here an hour before must not count as known by both for that.)
 *   - something I sent is missing there: it never arrived, my change is an unsent one like any other.
 *   - neither is to be seen, and the account has something else in a field I have not touched since: whoever wrote that
 *     most likely had mine before their eyes (a send that got no answer usually arrived), so theirs stands. Without this the
 *     computer would put the note from yesterday evening back over the one the phone made of it this morning.
 *     Amounts and lists do not need the guess: their single bookings and elements say what arrived.
 *     `guess` false: the page lived and heard the send FAIL. Then it hardly ever arrived (no network at all), and mine is a change
 *     like any other: both wrote another note, mine stays, and that is said.
 */
export function agreedAfter(base: Entry | undefined, sent: readonly (Entry | null)[], mine: Entry | null, theirs: Entry | null, coll?: string, /** see the last rule */ guess = true): Entry | undefined {
  if (!theirs) return sent.includes(null) ? undefined : base;
  const exact = sent.find((s) => s && sameValue(s, theirs)); if (exact) return exact;
  const amounts = (coll && AMOUNTS[coll]) || {}; const b = base ?? {}; let last: Entry | undefined, lost = false;
  for (let i = sent.length - 1; i >= 0; i -= 1) {
    const s = sent[i]; if (!s) continue; last ??= s;
    if (!base && !sent[i - 1]) return s;   // (a new entry: with this id it can only be mine)
    // (sent after another one: only what is new in it speaks for it, the older one may have arrived alone)
    const v = sent[i - 1] ?? b; let sure = false, like = false, missing = false;
    for (const k of Object.keys({ ...v, ...s })) {
      if (k in amounts || sameValue(v[k], s[k]) || (coll === 'devices' && k === 'status')) continue;   // (whoever ends the print sets the printer free)
      const [was, now, there, first] = [rows(v[k] ?? []), rows(s[k] ?? []), rows(theirs[k] ?? []), rows(b[k] ?? [])];
      if ((Array.isArray(v[k]) || Array.isArray(s[k])) && was && now && there) {
        for (const id of now.keys()) if (!was.has(id)) { if (!there.has(id)) missing = true; else if (!first?.has(id)) sure = true; }
        for (const id of was.keys()) if (!now.has(id)) { if (there.has(id)) missing = true; else if (first?.has(id)) like = true; }   // (never there, as far as both know: gone says nothing)
      } else if (sameValue(s[k], theirs[k])) like ||= !sameValue(b[k], theirs[k]);   // (back to what it was before: says nothing)
      // (what I booked last is not in what they have: another booking of the same print, or my last correction, which the account has not seen)
      else if ((k === 'takenAt' && text(theirs[k])) || (k === 'drawnAt' && text(s[k]) > text(theirs[k]))) missing = true;
      else if (ONCE.has(k) || (!STAMPS.has(k) && (sameValue(b[k], theirs[k]) || sameValue(v[k], theirs[k])))) missing = true;
    }
    if (sure || (like && !missing && !(sent[i - 1] && lacks(b, s, theirs, amounts, coll)))) return s;
    if (missing) lost = true;
  }
  if (!last || !base || !mine || lost || !guess) return base;
  // (no guess about a print that is over: its spool and its printer are reckoned from what both knew of it, and would go by another state)
  if (coll === 'prints' && (over(last) || over(base))) return base;
  const out: Entry = { ...base };
  for (const k of Object.keys({ ...base, ...last })) if (!(k in amounts) && !STAMPS.has(k) && !rows(last[k] ?? base[k]) && sameValue(mine[k], last[k]) && !sameValue(theirs[k], base[k])) out[k] = last[k];
  return out;
}

/** Something of what `s` changed since `b` is certainly not in `theirs`: it stands there as it was. (Somebody else's value on top of it says nothing.) */
const lacks = (b: Entry, s: Entry, theirs: Entry, amounts: Record<string, unknown>, coll?: string): boolean => Object.keys({ ...b, ...s }).some((k) => {
  if (k in amounts || sameValue(b[k], s[k]) || (coll === 'devices' && k === 'status')) return false;
  const [was, now, there] = [rows(b[k] ?? []), rows(s[k] ?? []), rows(theirs[k] ?? [])];
  if ((Array.isArray(b[k]) || Array.isArray(s[k])) && was && now && there) return [...now.keys()].some((id) => !was.has(id) && !there.has(id)) || [...was.keys()].some((id) => !now.has(id) && there.has(id));
  if (k === 'drawnAt') return text(s[k]) > text(theirs[k]);
  return !STAMPS.has(k) && !sameValue(s[k], theirs[k]) && (ONCE.has(k) || sameValue(b[k], theirs[k]));
});

const differing = (a: Entry, b: Entry) => [...new Set([...Object.keys(a), ...Object.keys(b)])].filter((k) => !STAMPS.has(k) && !sameValue(a[k], b[k]));

/**
 * One entry. `base`: what both sides knew (`undefined`: not known). `mine`, `theirs`: `null` means deleted on that side.
 */
export function merge3(base: Entry | null | undefined, mine: Entry | null, theirs: Entry | null, ctx: Context = {}): Merged {
  if (mine === null && theirs === null) return { value: null, taken: [], kept: [], same: true };
  if (theirs === null) {
    // deleted by them. Untouched here: it goes. Changed here (or nothing known to compare with): it comes back.
    if (base && sameValue(base, mine)) return { value: null, taken: [], kept: [], same: true };
    return { value: mine, taken: [], kept: [], same: false, back: true };
  }
  if (mine === null) {
    // deleted by me. Untouched by them: the deletion stands. Changed by them (or nothing known to compare with): theirs stays.
    if (base && sameValue(base, theirs)) return { value: null, taken: [], kept: [], same: false };
    return { value: theirs, taken: [], kept: [], same: true, stays: true };
  }
  if (sameValue(mine, theirs)) return { value: theirs, taken: [], kept: [], same: true };
  if (theirs.booked === true && mine.booked !== true && base?.booked !== true) return { value: theirs, taken: differing(mine, theirs), kept: [], same: true, booked: true };
  if (ctx.coll === 'prints' && base && !began(base)) {   // (taken out of the queue here, started there: a print on the printer stays)
    if (leftQueue(mine) && began(theirs)) return { value: theirs, taken: differing(mine, theirs), kept: [], same: true, stays: true };
    if (leftQueue(theirs) && began(mine)) return { value: mine, taken: [], kept: [], same: false, back: true };
  }
  // The trash. Only where one side put the entry there since both agreed (or nothing is known to compare with, as above).
  const trashT = !base?.deletedAt && !!theirs.deletedAt && !mine.deletedAt, trashM = !base?.deletedAt && !!mine.deletedAt && !theirs.deletedAt;
  if (trashM && (!base || touched(base, theirs))) {
    // (it stays, with what I had written into it before I threw it away)
    const { deletedAt: _, ...rest } = mine; if (!base || !touched(base, rest)) return { value: theirs, taken: [], kept: [], same: true, stays: true };
    const value = fields(base, rest, theirs, () => {}, () => {}, ctx); return { value, taken: [], kept: [], same: sameValue(value, theirs), stays: true };
  }
  if (!base) {
    if (trashT) return { value: mine, taken: [], kept: [], same: false, back: true };
    // (a print goes on in one direction: started or ended there and not here, my copy is the older one)
    if (ctx.coll === 'prints' && ((over(theirs) && !over(mine)) || (began(theirs) && !began(mine) && !leftQueue(mine)))) return { value: theirs, taken: differing(mine, theirs), kept: [], same: true };
    return { value: mine, taken: [], kept: differing(mine, theirs), same: false };
  }
  const taken = new Set<string>(), kept = new Set<string>();
  const value = fields(base, mine, theirs, (k) => taken.add(k), (k) => kept.add(k), ctx);
  if (ctx.coll === 'spools' && Array.isArray(value.handBookings) && value.handBookings.length > HAND_MAX) value.handBookings = value.handBookings.slice(-HAND_MAX);   // (both booked into a full list)
  // started by one side only: it prints with what that side had. (A spool the other side DELETED is gone from the print all the same.)
  if (ctx.coll === 'prints' && !began(base) && began(mine) !== began(theirs)) {
    const [on, off] = began(mine) ? [mine, theirs] : [theirs, mine];
    for (const k of SETUP) {
      if (off[k] === undefined || sameValue(on[k], off[k])) continue;
      if (on[k] === undefined) delete value[k]; else value[k] = on[k];
      if (on === theirs) { kept.delete(k); if (!sameValue(base[k], on[k])) taken.add(k); } else { taken.delete(k); kept.add(k); }
    }
  }
  if (ctx.coll === 'prints') {
    // (a print that began on one side only has the spools of that side, see SETUP; else mine where both changed them)
    const einer = !began(base) && began(mine) !== began(theirs), ich = einer ? began(mine) : true;
    const mix = teileMischen(base as Druck, (ich ? mine : theirs) as Druck, (ich ? theirs : mine) as Druck, einer);
    if (mix) { const meins = (mix.von === 'mine') === ich;
      for (const k of PARTS) {
        const v = mix.felder[k]; if (v === undefined) delete value[k]; else value[k] = v; taken.delete(k); kept.delete(k);
        if (meins ? !sameValue(theirs[k], v) && !sameValue(base[k], theirs[k]) : !sameValue(base[k], v)) (meins ? kept : taken).add(k);
      } }
    // (both ended it, or both corrected its times: start and end belong together, else it took as long as nobody said)
    if (over(mine) && over(theirs) && !sameValue([base.startedAt, base.finishedAt], [mine.startedAt, mine.finishedAt])) for (const k of ['startedAt', 'finishedAt']) if (mine[k] !== undefined) value[k] = mine[k];
    // (a print that has ended has an end: booked, taken back, and ended again at the same minute, that minute reads as untouched here and removed there)
    if (over(value) && value.finishedAt === undefined) { const at = over(mine) ? mine.finishedAt : theirs.finishedAt; if (at !== undefined) { value.finishedAt = at; taken.delete('finishedAt'); } }
  }
  if (trashT && touched(base, mine)) {
    // (what they changed before they threw it away is merged in like any other change; only the trash itself is not taken)
    delete value.deletedAt; taken.delete('deletedAt');
    return { value, taken: [...taken], kept: [...kept], same: false, back: true };
  }
  return { value, taken: [...taken], kept: [...kept], same: sameValue(value, theirs) };
}
const began = (p: Entry) => p.status === 'läuft' || p.booked === true || !!p.startedAt;
const leftQueue = (p: Entry) => p.status === 'abgebrochen' && !p.startedAt;
const SETUP = ['spoolId', 'printerId', 'gramsPlanned', 'estimatedMinutes'];
/** What a print says about its spools: one value where a version has several of them. */
const PARTS = ['spoolId', 'gramsPlanned', 'gramsUsed', 'parts', 'material', 'eurPerKg'];
/** Changed in content since `base`: any field but the stamp of the last change and the trash mark itself (throwing away touches both). */
const touched = (base: Entry, now: Entry) => differing(base, now).some((k) => k !== 'deletedAt');

/**
 * A merged project and its progress (the sync calls it for every merged entry of `projects`; `count`: the progress its milestones
 * give, `suggestedProgress` in src/store.ts).
 *   - closed (`archivedAt`): the progress is the one of the side that closed it. Closing sets 100 whatever the milestones say
 *     (`archiveProject`), and neither a recount nor my own number of the same moment may stand on a closed project.
 *   - otherwise, unless it was set by hand: where the milestones or the numbers of both sides came together it is counted anew
 *     from the merged milestones (either side's number speaks of its own ticks only).
 * The progress is then no field "mine stayed" for the hint.
 */
export function settleProject(m: Merged, mine: Entry | null, theirs: Entry | null, count: (p: Entry) => number): Merged {
  if (!m.value || m.same) return m;
  let progress: unknown;
  if (m.value.archivedAt) progress = (theirs?.archivedAt ? theirs : mine?.archivedAt ? mine : m.value).progress;
  else if (m.value.progressManual !== true && Array.isArray(m.value.milestones) && ['milestones', 'progress'].some((k) => m.taken.includes(k) || m.kept.includes(k))) progress = count(m.value);
  else return m;
  const value = sameValue(progress, m.value.progress) ? m.value : { ...m.value, progress };
  return { ...m, value, kept: m.kept.filter((k) => k !== 'progress'), same: !m.back && sameValue(value, theirs) };
}

/**
 * What a spool holds back for prints follows from the prints, not from two numbers laid together: two people who acted on the same
 * print (one gave it another spool, the other started and booked it) leave a reservation nobody releases, and a spool that is there
 * again after one side deleted it keeps the one of prints that no longer name it (`deleteSpool`, src/store.ts).
 * The amount must be the sum of what the prints that name the spool and still hold a reservation
 * (waiting or running, not booked) planned: nothing else ever releases it (`finishPrint` and `cancelPrint` go by the print's spool).
 * Answers the spool as it shall be: the same object when the number is right already.
 */
export function settleSpool(spool: Entry, prints: readonly unknown[]): Entry {
  let grams = 0;
  for (const p of prints) {
    if (isObj(p)) grams += reserviert(p as Druck).get(text(spool.id)) ?? 0;
  }
  return Math.abs((typeof spool.reservedGrams === 'number' ? spool.reservedGrams : 0) - grams) < 1e-6 ? spool : { ...spool, reservedGrams: glatt(grams) };
}
/** The same for a printer: it says "druckt" exactly while a print runs on it (an idle one only; "wartung" and "offline" are the person's word). */
export function settlePrinter(device: Entry, prints: readonly unknown[]): Entry {
  const runs = prints.some((p) => isObj(p) && p.printerId === device.id && p.status === 'läuft' && p.booked !== true);
  return device.status === 'druckt' && !runs ? { ...device, status: 'bereit' } : device.status === 'bereit' && runs ? { ...device, status: 'druckt' } : device;
}

/**
 * A project that comes back from the trash (`back`: they threw it away while I worked on it; `stays`: I did, they worked on it).
 * Throwing it away also took its waiting prints out of the queue (`deleteProject`, src/store.ts: each cancelled in the same
 * moment); that half of the deletion goes with it. `mine` and `theirs`: the two versions of the project, `prints`: all prints
 * as they stand after the merge. Answers the prints that wait again. A running print is never cancelled by the trash.
 */
export function wokenPrints(mine: Entry | null, theirs: Entry | null, prints: readonly unknown[]): Entry[] {
  const at = Date.parse(text((theirs?.deletedAt ?? mine?.deletedAt) as unknown)), pid = (theirs ?? mine)?.id; if (!Number.isFinite(at)) return [];
  return prints.filter((p): p is Entry => isObj(p) && p.projectId === pid && p.status === 'abgebrochen' && p.booked !== true && !p.startedAt && Math.abs(Date.parse(text(p.finishedAt)) - at) < 3000)
    .map(({ finishedAt: _, ...p }) => ({ ...p, status: 'wartend' }));
}

/**
 * A change that is no news to anybody: nothing differs but the stamp of the last change and what every browser sets by itself
 * (`resultDue`: the estimated time of a print is up). No hint for it.
 */
const QUIET = new Set([...STAMPS, 'resultDue']);
export function quietChange(before: unknown, after: unknown): boolean {
  if (!isObj(before) || !isObj(after)) return false;
  return [...new Set([...Object.keys(before), ...Object.keys(after)])].every((k) => QUIET.has(k) || sameValue(before[k], after[k]));
}

// ---- Saying it ----

/** German names of the fields a hint may name. A field that is not here is counted, not named.
 *  One word for one thing: `history` is the log of a project, which the app calls „Tagebuch“ („Verlauf“ is what a device and the plan show). */
const FIELD: Record<string, string> = {
  name: 'Name', title: 'Titel', label: 'Name', description: 'Beschreibung', notes: 'Notiz', note: 'Notiz',
  stage: 'Station', status: 'Status', progress: 'Fortschritt', priority: 'Priorität', difficulty: 'Schwierigkeit',
  due: 'Termin', at: 'Termin', plannedStart: 'Termin', plannedEnd: 'Termin', tags: 'Tags', areas: 'Bereiche', type: 'Art', kind: 'Art',
  favorite: 'Favorit', island: 'Insel', milestones: 'Meilensteine', versions: 'Versionen', files: 'Dateien', history: 'Tagebuch',
  experiences: 'Erfahrungen', requiredSpools: 'Bedarf', plannedHours: 'Dauer', estimatedMinutes: 'Dauer',
  material: 'Material', brand: 'Marke', colorName: 'Farbe', colorHex: 'Farbe', location: 'Ort', price: 'Preis',
  initialGrams: 'Gewicht', remainingGrams: 'Gewicht', hoursTotal: 'Druckstunden', reservedGrams: 'Gewicht', gramsPlanned: 'Gewicht', gramsUsed: 'Gewicht',
  profile: 'Trocknung', lastDriedAt: 'Trocknung', reorderUrl: 'Einkaufslink', url: 'Link', qty: 'Menge', done: 'Haken',
  model: 'Modell', nozzle: 'Düse', slots: 'Slots', maintenance: 'Wartung', maintenanceUrl: 'Wartungsseite',
  printerId: 'Drucker', spoolId: 'Rolle', parts: 'Rolle', reasons: 'Grund', startedAt: 'Zeiten', finishedAt: 'Zeiten', projectId: 'Projekt', result: 'Ergebnis', lessons: 'Erkenntnisse',
};
/** "Name", "Name und Termin", "Name, Termin und 2 weiteren Feldern", "einem Feld", "3 Feldern" (dative, after "Bei"). */
export function fieldWords(keys: string[]): string {
  const named = [...new Set(keys.map((k) => FIELD[k]).filter(Boolean))].slice(0, 3);
  const rest = keys.filter((k) => !FIELD[k]).length + Math.max(0, new Set(keys.map((k) => FIELD[k]).filter(Boolean)).size - 3);
  if (!named.length) return rest === 1 ? 'einem Feld' : `${rest} Feldern`;
  const tail = rest ? (rest === 1 ? 'einem weiteren Feld' : `${rest} weiteren Feldern`) : '';
  const parts = tail ? [...named, tail] : named;
  return parts.length === 1 ? parts[0] : `${parts.slice(0, -1).join(', ')} und ${parts[parts.length - 1]}`;
}

const KIND: Record<string, string> = {
  projects: 'ein Projekt', tasks: 'eine Aufgabe', spools: 'eine Rolle', prints: 'einen Druck', devices: 'ein Gerät',
  reports: 'einen Bericht', appointments: 'einen Termin', energy: 'einen Energie-Eintrag', shopping: 'einen Einkauf',
};
/** How a hint names an entry: its name in quotes, without one the kind ("eine Rolle"). */
export function entryWords(coll: string, value: unknown): string {
  const v = (value ?? {}) as Entry;
  const name = [v.name, v.title, v.label].find((t) => typeof t === 'string' && t.trim());
  return typeof name === 'string' ? `„${name.trim().slice(0, 60)}“` : KIND[coll] ?? 'einen Eintrag';
}

/** Who a hint names: the member's name, without one the part of the address before the @ (never the full address of others). */
export function memberWords(by: number | null | undefined, members: { id: number; email?: string; name?: string | null }[]): string | null {
  if (by === null || by === undefined) return null;
  const m = members.find((x) => x.id === by); if (!m) return null;
  const name = (m.name ?? '').trim() || (m.email ?? '').split('@')[0].trim();
  return name ? name.slice(0, 40) : null;
}

/** Who did it, as the subject of a sentence, with the verb form that goes with it ("Mara hat", "Mara und Jo haben", "Du hast auf einem anderen Gerät"). */
function subject(list: { who: string | null; self?: boolean }[]): { text: string; verb: string; self: boolean } {
  if (list.every((x) => x.self)) return { text: 'Du', verb: 'hast', self: true };
  const names = [...new Set(list.filter((x) => !x.self).map((x) => x.who))];
  if (names.length === 1) return { text: names[0] ?? 'Jemand', verb: 'hat', self: false };
  if (names.length === 2 && names.every(Boolean)) return { text: `${names[0]} und ${names[1]}`, verb: 'haben', self: false };
  return { text: 'Andere', verb: 'haben', self: false };
}
const elsewhere = (self: boolean) => (self ? ' auf einem anderen Gerät' : '');

/** One merged entry, as the hint needs it. */
export interface Told { coll: string; id: string; item: string; who: string | null; self?: boolean; kept: string[]; back?: boolean; stays?: boolean; booked?: boolean }

/** The one calm hint of a round of the sync in which entries were merged. */
export function mergeNotice(list: Told[]): string | undefined {
  if (!list.length) return undefined;
  const s = subject(list); const w = elsewhere(s.self);
  if (list.length === 1) {
    const [t] = list;
    if (t.back) return `${s.text} ${s.verb} ${t.item}${w} gelöscht, während du daran gearbeitet hast. Deine Fassung ist wieder da.`;
    if (t.stays) return `${s.text} ${s.verb} ${t.item}${w} geändert, während du es gelöscht hast. Der Eintrag bleibt.`;
    if (t.booked) return `${s.text} ${s.verb} ${t.item}${w} inzwischen gebucht. Der gebuchte Stand gilt.`;
    if (t.kept.length) return `${s.text} ${s.verb} ${t.item}${w} gleichzeitig geändert. Bei ${fieldWords(t.kept)} gilt deine Fassung.`;
    return `${s.text} ${s.verb} ${t.item}${w} gleichzeitig geändert. Beides ist drin.`;
  }
  const mineWon = list.filter((t) => t.kept.length || t.back).length; const theirsWon = list.filter((t) => t.stays || t.booked).length;
  const head = `${s.text} ${s.verb} ${list.length} Einträge${w} gleichzeitig geändert.`;
  if (!mineWon && !theirsWon) return `${head} Beides ist drin.`;
  const parts: string[] = [];
  if (mineWon) parts.push(mineWon === 1 ? 'Bei einem gilt deine Fassung' : `Bei ${mineWon} gilt deine Fassung`);
  if (theirsWon) parts.push(theirsWon === 1 ? `${mineWon ? 'bei' : 'Bei'} einem bleibt die andere` : `${mineWon ? 'bei' : 'Bei'} ${theirsWon} bleibt die andere`);
  return `${head} ${parts.join(', ')}.`;
}

/**
 * What a foreign change is to this browser: a new entry, a changed one, or one that is gone. An entry moved to the trash is gone
 * like a deleted one (it leaves every list). `null`: no news (deleted and never seen here, or it arrived in the trash already).
 */
export function foreignWhat(before: unknown, after: unknown): Foreign['what'] | null {
  const trashed = (v: unknown) => isObj(v) && !!v.deletedAt;
  if (after === null || after === undefined) return before === undefined || before === null || trashed(before) ? null : 'weg';
  if (before === undefined || before === null) return trashed(after) ? null : 'neu';
  return trashed(after) && !trashed(before) ? 'weg' : 'anders';
}

/** One entry another member wrote, as the quiet hint needs it. */
export interface Foreign { coll: string; id: string; item: string; who: string | null; what: 'neu' | 'anders' | 'weg' }
/** The quiet hint about what others changed without touching anything of mine. */
export function foreignNotice(list: Foreign[]): string | undefined {
  if (!list.length) return undefined;
  const s = subject(list);
  if (list.length === 1) {
    const [f] = list;
    return `${s.text} ${s.verb} ${f.item} ${f.what === 'neu' ? 'angelegt' : f.what === 'weg' ? 'gelöscht' : 'geändert'}.`;
  }
  const all = (w: Foreign['what']) => list.every((f) => f.what === w);
  return `${s.text} ${s.verb} ${list.length} Einträge ${all('neu') ? 'angelegt' : all('weg') ? 'gelöscht' : 'geändert'}.`;
}
