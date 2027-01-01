/**
 * One print, several spools (PrintJob.parts, since 31.12.2026): a print in four colours, or one whose spool ran empty and was
 * followed by another. Pure, types only: scripts/druckteile-test.mjs. Every place that asks what a print takes from which spool
 * asks here and never `print.spoolId` next to `print.gramsUsed`: those two speak of the whole print.
 *
 * The shape is chosen so that a browser with an OLDER app in the same shared workshop does no harm:
 *   - `spoolId` stays the main spool (the first part that has one) and `gramsPlanned` / `gramsUsed` stay the SUM. An older app
 *     draws the right total everywhere, and when it books such a print it does what it always did: all of it from the main spool.
 *   - `parts` only stands where one spool does not tell it (or where a spool held less than was booked, `over`). A print with one
 *     spool looks as it always did, also in the account.
 *   - An older app keeps `parts` when it writes the print but does not know what they mean. So they count only as long as they fit
 *     the three fields above; where they do not, the older app wrote later, and its fields are the truth.
 */
import type { PrintJob, PrintPart } from '../types';
import { datumLesen } from './format.ts';

type Kern = Partial<Pick<PrintJob, 'gramsPlanned' | 'spoolId' | 'gramsUsed' | 'parts' | 'material' | 'eurPerKg'>>;
const pos = (n: unknown) => (typeof n === 'number' && n > 0 && n <= 1e15 /* beyond every real amount: none */ ? n : 0);
const rund = (n: number) => Math.round(n * 1000) / 1000;
const summe = (l: readonly PrintPart[], f: 'grams' | 'used') => l.reduce((n, x) => n + pos(x[f]), 0);
/** Never more: an AMS chain has 16 slots, a few changes come on top. */
export const TEILE_HOECHSTENS = 24;

/** The parts of a print, always at least one. `used` stands in them once the print is over. */
export function teileVon(pr: Kern): PrintPart[] {
  const eins: PrintPart = { spoolId: pr.spoolId, grams: pos(pr.gramsPlanned), ...(pr.gramsUsed === undefined ? {} : { used: pos(pr.gramsUsed) }), ...(pr.material === undefined ? {} : { material: pr.material }), ...(pr.eurPerKg === undefined ? {} : { eurPerKg: pr.eurPerKg }) };
  const l = pr.parts; if (!Array.isArray(l) || !l.length) return [eins];
  if (Math.abs(summe(l, 'grams') - pos(pr.gramsPlanned)) > 0.5 || (pr.gramsUsed !== undefined && Math.abs(summe(l, 'used') - pos(pr.gramsUsed)) > 0.5)) return [eins];
  if (l[0].spoolId === pr.spoolId) return l;
  // (an older app deleted the main spool: it took the id off the print and left its material there)
  return pr.spoolId === undefined ? [{ ...l[0], spoolId: undefined, material: pr.material ?? l[0].material, eurPerKg: pr.eurPerKg ?? l[0].eurPerKg }, ...l.slice(1)] : [eins];
}

/** The fields of the print that say its parts: lays them over a print (`{ ...pr, ...mitTeilen(parts) }`). `gebucht`: the print is over, its sum of `used` counts. */
export function mitTeilen(parts: readonly PrintPart[], gebucht = false): Pick<PrintJob, 'spoolId' | 'gramsPlanned' | 'parts' | 'material' | 'eurPerKg'> & { gramsUsed?: number } {
  // the same spool twice in one stretch of the print is one part (two lines of the form); what came before a change stays apart
  const l: PrintPart[] = [];
  for (const x of parts) {
    const da = x.spoolId ? l.findIndex((y) => y.spoolId === x.spoolId && y.since === x.since && y.until === x.until) : -1;
    if (da < 0) { l.push({ ...x }); continue; }
    const y = l[da]; l[da] = { ...y, grams: pos(y.grams) + pos(x.grams), ...(y.used === undefined && x.used === undefined ? {} : { used: pos(y.used) + pos(x.used) }), ...(y.over || x.over ? { over: pos(y.over) + pos(x.over) } : {}) };
  }
  if (!l.length) l.push({ grams: 0 });
  const haupt = l.findIndex((x) => !!x.spoolId); if (haupt > 0) l.unshift(...l.splice(haupt, 1));
  const [a] = l, einfach = l.length === 1 && !a.over && !a.since && !a.until;
  return { spoolId: a.spoolId, gramsPlanned: rund(summe(l, 'grams')), ...(gebucht ? { gramsUsed: rund(summe(l, 'used')) } : {}), parts: einfach ? undefined : l.slice(0, TEILE_HOECHSTENS), material: a.spoolId ? undefined : a.material, eurPerKg: a.spoolId ? undefined : a.eurPerKg };
}

/** A print as one print per part: for every reckoning that goes by spool. (`prints.flatMap(jeTeil)`; a print with one spool is itself.) */
export function jeTeil<T extends Kern>(pr: T): T[] {
  if (!pr.parts) return [pr];
  return teileVon(pr).map((x) => ({ ...pr, parts: undefined, spoolId: x.spoolId, gramsPlanned: x.grams, gramsUsed: pr.gramsUsed === undefined ? undefined : pos(x.used), material: x.material, eurPerKg: x.eurPerKg }));
}

/** Does the print hold grams back on its spools? (planning reserves, booking, cancelling and removing give it back) */
export const haeltFest = (pr: Pick<PrintJob, 'status' | 'booked'>): boolean => !pr.booked && (pr.status === 'wartend' || pr.status === 'läuft' || pr.status === 'geplant');
/** What a print holds back, per spool. */
export function reserviert(pr: Kern & Pick<PrintJob, 'status' | 'booked'>): Map<string, number> {
  const m = new Map<string, number>(); if (haeltFest(pr)) for (const x of teileVon(pr)) if (x.spoolId) m.set(x.spoolId, (m.get(x.spoolId) ?? 0) + pos(x.grams));
  return m;
}
/** What a print took off its spools, per spool; `over` is not in it: the spool never had that. */
export function entnommen(pr: Kern): Map<string, number> {
  const m = new Map<string, number>(); for (const x of teileVon(pr)) if (x.spoolId) m.set(x.spoolId, (m.get(x.spoolId) ?? 0) + Math.max(0, pos(x.used) - pos(x.over)));
  return m;
}
/**
 * When the grams of a part left its spool: at its change, else when the print ENDED, not when somebody booked the result (often the
 * next morning). A spool weighed after that has seen them, whatever is booked, corrected or merged later. Never after the booking
 * itself. (A print booked before 30.12. knows one time only.) Without a part: the moment the printer was done.
 */
export function wegAm(pr: Pick<PrintJob, 'finishedAt' | 'takenAt'>, x?: Pick<PrintPart, 'until'>): string {
  let t = ''; for (const y of [x?.until, pr.finishedAt, pr.takenAt]) if (typeof y === 'string' && y && (!t || y < t)) t = y;
  return t;
}
/**
 * The hours the print GAVE its printer when it was booked; they go when it is removed. Its start and its end say it, but only since
 * bookings carry their own time (`takenAt`): before, the app gave the estimate, wrote the moment of the booking as the end, and
 * gave nothing for a cancelled print (one with grams is from the weeks between, and has its hours).
 */
export function gutschrift(pr: Pick<PrintJob, 'status' | 'startedAt' | 'finishedAt' | 'takenAt' | 'gramsUsed' | 'estimatedMinutes'>): number {
  const h = (Date.parse(pr.finishedAt ?? '') - Date.parse(pr.startedAt ?? '')) / 3_600_000, lief = h > 0 ? h : 0;
  return pr.takenAt ? lief : pr.status !== 'abgebrochen' ? pos(pr.estimatedMinutes) / 60 : pr.gramsUsed === undefined ? 0 : lief;
}
/** Every spool the print names, each once. */
export const rollenVon = (pr: Kern): string[] => [...new Set(teileVon(pr).map((x) => x.spoolId).filter((x): x is string => !!x))];
/** Does the print take (or did it take) from this spool? */
export const nutztRolle = (pr: Kern, spoolId: string): boolean => pr.spoolId === spoolId || (!!pr.parts && rollenVon(pr).includes(spoolId));
/** The spools that feed the print now: without those that were taken out of it. */
export const jetzigeTeile = (pr: Kern): PrintPart[] => teileVon(pr).filter((x) => !x.until);
/** … as ids, each once. */
export const rollenImDruck = (pr: Kern): string[] => [...new Set(jetzigeTeile(pr).map((x) => x.spoolId).filter((x): x is string => !!x))];
/** The spool that feeds the print now: after a change the new one, with several the main one. For places that name one spool. */
export const jetzigeRolle = (pr: Kern): string | undefined => (jetzigeTeile(pr).find((x) => x.spoolId) ?? teileVon(pr)[0]).spoolId;
/** Of what material the print is (was): by its spools, else what it kept of a deleted one or heard from the printer. */
export const materialVon = (pr: Kern, spools: readonly { id: string; material: string }[]): string[] => [...new Set(teileVon(pr).map((x) => spools.find((s) => s.id === x.spoolId)?.material ?? x.material).filter((x): x is string => !!x))];
/** What the cloud says a job was printed from, as parts without a spool (which of the owner's spools it was, the cloud does not know). Empty: it said nothing usable. */
export function teileAusAuftrag(filamente: readonly { type?: string; color?: string; grams?: number }[] | undefined): Partial<PrintJob> {
  const l = (filamente ?? []).filter((x) => pos(x.grams)).map((x) => ({ grams: rund(pos(x.grams)), used: rund(pos(x.grams)), material: x.type, colorHex: x.color }));
  return l.length ? mitTeilen(teileLesen(l) ?? [], true) : {};
}

/** Grams for a sum handed in where the print has several spools: shared out as they were planned, the last part takes the rest of the rounding. */
export function verteilt(parts: readonly PrintPart[], gesamt: number): number[] {
  const plan = summe(parts, 'grams'); let rest = pos(gesamt);
  return parts.map((x, i) => { const g = i === parts.length - 1 ? rund(rest) : Math.min(rest, Math.round(plan > 0 ? (pos(gesamt) * pos(x.grams)) / plan : pos(gesamt) / parts.length)); rest = Math.max(0, rest - g); return g; });
}

/**
 * Two versions of one print, both with other spools or amounts than both knew: the spools of a print are ONE value (half of one list
 * and half of the other fits nothing), so one side's stands, mine where both changed them. But a spool the other side DELETED is
 * gone all the same: its part then keeps what that side wrote down of it. Answers the fields to lay over the merged print;
 * undefined: no version has parts, the ordinary rule holds (src/lib/zusammenfuehren.ts). `fest`: mine stands in any case (the print
 * began here), only deleted spools are taken from the other side.
 */
export function teileMischen(base: Kern, mine: Kern, theirs: Kern, fest = false): { von: 'mine' | 'theirs'; felder: Record<string, unknown> } | undefined {
  if (!base.parts && !mine.parts && !theirs.parts) return undefined;
  const bild = (p: Kern) => JSON.stringify(teileVon(p).map((x) => [x.spoolId ?? '', x.grams, x.used ?? '', x.over ?? 0, x.since ?? '', x.until ?? '']));
  const mengen = (p: Kern) => JSON.stringify(teileVon(p).map((x) => [x.grams, x.used ?? '']).sort());
  const gleich = (p: Kern) => bild(p) === bild(base), wegM = ohneRolle(base, mine), wegT = ohneRolle(base, theirs);
  // (here only a spool was deleted, there the print was changed: their print stands, without the spool)
  const nurGeloescht = wegM.size > 0 && mengen(mine) === mengen(base) && !gleich(theirs);
  const ihres = !fest && (gleich(mine) || nurGeloescht), an = ihres ? theirs : mine, los = ihres ? wegM : wegT;
  // (both corrected a print whose spools are the same: row by row, or the grams the other one had booked for ITS row would be lost)
  const lage = (p: Kern) => JSON.stringify(teileVon(p).map((x) => [x.spoolId ?? '', x.since ?? '', x.until ?? '']));
  if (!fest && !gleich(mine) && !gleich(theirs) && lage(mine) === lage(base) && lage(theirs) === lage(base) && [mine, theirs].every((p) => p.gramsUsed !== undefined && base.gramsUsed !== undefined)) {
    const [b, m, t] = [base, mine, theirs].map(teileVon), wie = (a: PrintPart, c: PrintPart) => a.used === c.used && a.over === c.over;
    const reihen = m.map((x, i): PrintPart => { const meins = !wie(x, b[i]), y = meins ? x : t[i], { over: _, ...z } = { ...x, grams: x.grams === b[i].grams ? t[i].grams : x.grams, used: y.used }; return y.over ? { ...z, over: y.over } : z; });
    return { von: 'mine', felder: { ...mitTeilen(reihen, true) } };
  }
  const teile = teileVon(an).map((x): PrintPart => { const y = x.spoolId ? los.get(x.spoolId) : undefined; return y ? { ...x, spoolId: undefined, material: y.material, colorHex: y.colorHex, eurPerKg: y.eurPerKg } : x; });
  const neu = los.size ? mitTeilen(teile, an.gramsUsed !== undefined) : { spoolId: an.spoolId, gramsPlanned: an.gramsPlanned, gramsUsed: an.gramsUsed, parts: an.parts, material: an.material, eurPerKg: an.eurPerKg };
  return { von: ihres ? 'theirs' : 'mine', felder: { gramsUsed: undefined, ...neu } };
}
/** The spools of `base` that `p` no longer names, with the part that stands there without its spool: what the deletion of a spool leaves (`deleteSpool`, src/store.ts). */
function ohneRolle(base: Kern, p: Kern): Map<string, PrintPart> {
  const hat = new Set(rollenVon(p)), frei = teileVon(p).filter((x) => !x.spoolId), m = new Map<string, PrintPart>();
  for (const x of teileVon(base)) {
    if (!x.spoolId || hat.has(x.spoolId)) continue;
    const i = frei.findIndex((y) => y.grams === x.grams && y.used === x.used && y.since === x.since); if (i >= 0) m.set(x.spoolId, frei.splice(i, 1)[0]);
  }
  return m;
}

/** Foreign data: a list of parts as every page can draw it, or none. */
export function teileLesen(v: unknown): PrintPart[] | undefined {
  if (!Array.isArray(v)) return undefined;
  const wort = (x: unknown, n: number) => (typeof x === 'string' && x ? x.slice(0, n) : undefined), l: PrintPart[] = [];
  for (const x of v as (Record<string, unknown> | null)[]) {
    if (!x || typeof x !== 'object' || Array.isArray(x)) continue;
    const p: PrintPart = { spoolId: wort(x.spoolId, 80), grams: pos(x.grams), used: x.used === undefined ? undefined : pos(x.used), over: pos(x.over) || undefined, since: datumLesen(x.since), until: datumLesen(x.until), material: wort(x.material, 60), colorHex: typeof x.colorHex === 'string' && /^#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(x.colorHex) ? x.colorHex : undefined, eurPerKg: typeof x.eurPerKg === 'number' && x.eurPerKg >= 0 && x.eurPerKg <= 1e15 ? x.eurPerKg : undefined };
    // (the fields in the order they came: the sync compares texts, and another order would be a change that never ends)
    const w = p as unknown as Record<string, unknown>; l.push(Object.fromEntries(Object.keys('grams' in x ? x : { ...x, grams: 0 }).filter((k) => w[k] !== undefined).map((k) => [k, w[k]])) as unknown as PrintPart);
  }
  return l.length ? l.slice(0, TEILE_HOECHSTENS) : undefined;
}
