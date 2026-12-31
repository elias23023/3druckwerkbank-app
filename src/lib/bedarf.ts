/**
 * The material need of the projects against the stock (pure reckoning: no store, no React, no clock; scripts/bedarf-test.mjs).
 *
 * Until 12/2026 every place compared `need` with `remaining − reserved` on its own. That counted a project's own planned print
 * twice (the print reserves from the spool, the need then missed what the print had reserved), never let the need shrink after
 * printing, and never saw two projects wanting the same spool. One rule now, for the opened project, the project world, the
 * material world, the notes of the bell, the islands and the phone:
 *
 *   printed   grams of the project's booked prints that produced something (result "erfolg" or "nacharbeit") on that spool.
 *             A failed or cancelled print used filament, but the part is still to be printed: it does not shrink the need.
 *             A good print from ANOTHER spool of the same material AND colour that the project has no need on (the old one ran
 *             out, a fresh one took over) counts as well, for the need that is still open. A print in another colour of the
 *             material (a test from a leftover, a small part in a second colour) does not: nothing of this need was printed.
 *             Known limit: a replacement spool whose colour value differs slightly gets no credit (the need stays open).
 *   open      max(0, need − printed): what is still to be printed.
 *   own       what the project's own waiting or running prints have reserved on the spool (it is part of `reserved` of the spool).
 *   free      what the spool still holds for this project: remaining − reservations of prints that belong to no need on this
 *             spool − what projects earlier in the order still claim. The own reservation is NOT taken off: it is the need itself.
 *   ersatz    waiting or running prints of the project on ANOTHER spool of the same material and colour it has no need on (the
 *             spool of the need ran out and the print was given a fresh one): their grams are held back there, so they are not
 *             missing here. The same rule as for a good print from such a spool, one step earlier.
 *   missing   max(0, open − free − ersatz).
 *
 * Order of the projects on one spool: a project that already has a print reserved on it comes first (it is under way), then the
 * older project before the younger (`createdAt`), then the order of the list. Each claims max(open, own).
 * Archived and deleted projects need nothing in the workshop (werkstattBedarf, fehlend). Opened on its own (projektBedarf), such
 * a project is reckoned alone, so its Material panel still shows what it needed and what was printed.
 * A need whose spool is gone is left out (the spool was deleted).
 */
import type { PrintJob, Project, Spool } from '../types';
import { jeTeil } from './druckteile.ts';

type P = Pick<Project, 'id' | 'requiredSpools' | 'archivedAt' | 'deletedAt' | 'createdAt'>;
type Pr = Pick<PrintJob, 'projectId' | 'spoolId' | 'status' | 'result' | 'gramsPlanned' | 'gramsUsed' | 'booked'> & Partial<Pick<PrintJob, 'parts'>>;
type Sp = Pick<Spool, 'id' | 'material' | 'remainingGrams' | 'reservedGrams'> & Partial<Pick<Spool, 'colorHex' | 'emptiedAt'>>;

export interface Bedarf<TP extends P = Project, TS extends Sp = Spool> {
  p: TP; sp: TS;
  /** what the project says it needs of this spool */ need: number;
  /** already printed well for it */ printed: number;
  /** still to be printed */ open: number;
  /** reserved on the spool by the project's own waiting or running prints */ own: number;
  /** what the spool holds for this project */ free: number;
  /** what is not there */ missing: number;
}

/** a print that holds a reservation on its spool (enqueuePrint reserves, finishPrint and cancelPrint give it back) */
const haelt = (pr: Pr) => !pr.booked && (pr.status === 'wartend' || pr.status === 'läuft' || pr.status === 'geplant');
const gut = (pr: Pr) => pr.status === 'fertig' && (pr.result === 'erfolg' || pr.result === 'nacharbeit');
const grams = (n: unknown) => (typeof n === 'number' && Number.isFinite(n) && n > 0 ? n : 0);
/** what makes two spools "the same filament" for the credit of a good print: material and colour */
const sorte = (s: Sp) => `${s.material}|${(typeof s.colorHex === 'string' ? s.colorHex : '').trim().toLowerCase()}`;

let memo: { a: readonly unknown[]; b: readonly unknown[]; c: readonly unknown[]; r: Bedarf<P, Sp>[] } | undefined;

/** Every need of every running project, in the order of the list of projects (and of each project's needs). */
export function werkstattBedarf<TP extends P, TS extends Sp>(projects: readonly TP[], spools: readonly TS[], prints: readonly Pr[]): Bedarf<TP, TS>[] {
  // (the lists of the store are immutable: the same three lists give the same answer; the islands ask once per project and second)
  if (memo && memo.a === projects && memo.b === spools && memo.c === prints) return memo.r as Bedarf<TP, TS>[];
  const r = rechne(projects.filter((p) => !p.archivedAt && !p.deletedAt), spools, prints);
  memo = { a: projects, b: spools, c: prints, r: r as unknown as Bedarf<P, Sp>[] };
  return r;
}

/** The reckoning itself, for the projects handed in (no filter, no memo). */
function rechne<TP extends P, TS extends Sp>(active: readonly TP[], spools: readonly TS[], prints: readonly Pr[]): Bedarf<TP, TS>[] {
  const byId = new Map(spools.map((s) => [s.id, s]));
  const rows: (Bedarf<TP, TS> & { i: number; t: number; ersatz: number })[] = [];
  active.forEach((p, i) => {
    const mine = prints.filter((pr) => pr.projectId === p.id).flatMap(jeTeil);   // (a print with several spools counts on each of them with its share)
    const needIds = new Set(p.requiredSpools.map((r) => r.spoolId));
    // good prints from a spool the project has no need on: credit for an open need of the same material and colour
    const spare = new Map<string, number>();
    for (const pr of mine) if (gut(pr) && pr.spoolId && !needIds.has(pr.spoolId)) { const o = byId.get(pr.spoolId); if (o?.material) spare.set(sorte(o), (spare.get(sorte(o)) ?? 0) + grams(pr.gramsUsed)); }
    // ... and waiting ones on such a spool, as far as it holds their grams (what others have reserved on it is not theirs)
    const dort = new Map<string, number>();
    for (const pr of mine) if (haelt(pr) && pr.spoolId && !needIds.has(pr.spoolId)) dort.set(pr.spoolId, (dort.get(pr.spoolId) ?? 0) + grams(pr.gramsPlanned));
    const plan = new Map<string, number>();
    for (const [oid, g] of dort) { const o = byId.get(oid); if (o?.material && !o.emptiedAt) plan.set(sorte(o), (plan.get(sorte(o)) ?? 0) + Math.min(g, Math.max(0, grams(o.remainingGrams) - Math.max(0, grams(o.reservedGrams) - g)))); }
    const seen = new Set<string>();
    for (const r of p.requiredSpools) {
      const sp = byId.get(r.spoolId); if (!sp || seen.has(sp.id)) continue; seen.add(sp.id);
      const need = grams(r.grams);
      let printed = mine.reduce((a, pr) => a + (gut(pr) && pr.spoolId === sp.id ? grams(pr.gramsUsed) : 0), 0);
      const extra = Math.min(spare.get(sorte(sp)) ?? 0, Math.max(0, need - printed));
      if (extra > 0) { printed += extra; spare.set(sorte(sp), (spare.get(sorte(sp)) ?? 0) - extra); }
      const own = Math.min(grams(sp.reservedGrams), mine.reduce((a, pr) => a + (haelt(pr) && pr.spoolId === sp.id ? grams(pr.gramsPlanned) : 0), 0));
      const t = Date.parse(p.createdAt ?? '');
      const ersatz = Math.min(plan.get(sorte(sp)) ?? 0, Math.max(0, need - printed - (sp.emptiedAt ? 0 : own))); if (ersatz > 0) plan.set(sorte(sp), (plan.get(sorte(sp)) ?? 0) - ersatz);
      rows.push({ p, sp, need, printed, open: Math.max(0, need - printed), own, free: 0, missing: 0, i, ersatz, t: Number.isFinite(t) ? t : Infinity });
    }
  });
  // per spool: the stock is handed out in order
  const bySpool = new Map<string, typeof rows>();
  for (const row of rows) { const l = bySpool.get(row.sp.id); if (l) l.push(row); else bySpool.set(row.sp.id, [row]); }
  for (const [, list] of bySpool) {
    const sp = list[0].sp;
    const ownAll = Math.min(grams(sp.reservedGrams), list.reduce((a, x) => a + x.own, 0));
    // (a spool put away as used up holds nothing for new work, whatever rest is noted on it: its needs are missing)
    let pool = sp.emptiedAt ? 0 : Math.max(0, grams(sp.remainingGrams) - (grams(sp.reservedGrams) - ownAll));
    const order = [...list].sort((x, y) => (y.own > 0 ? 1 : 0) - (x.own > 0 ? 1 : 0) || x.t - y.t || x.i - y.i);
    for (const row of order) {
      row.free = pool; row.missing = Math.max(0, row.open - pool - row.ersatz);
      pool = Math.max(0, pool - Math.max(row.open - row.ersatz, row.own));
    }
  }
  return rows.map(({ i: _i, t: _t, ersatz: _e, ...row }) => row as Bedarf<TP, TS>);
}

/** The needs of one project (in the order it lists them), reckoned with the whole workshop in view. */
export function projektBedarf<TP extends P, TS extends Sp>(pid: string, projects: readonly TP[], spools: readonly TS[], prints: readonly Pr[]): Bedarf<TP, TS>[] {
  const rows = werkstattBedarf(projects, spools, prints).filter((b) => b.p.id === pid);
  if (rows.length) return rows;
  // an archived or deleted project takes no part in the workshop's reckoning: opened, it is reckoned alone
  const p = projects.find((x) => x.id === pid);
  return p && (p.archivedAt || p.deletedAt) ? rechne([p], spools, prints) : rows;
}

/** What is missing in the workshop: one line per project and spool. */
export function fehlend<TP extends P, TS extends Sp>(projects: readonly TP[], spools: readonly TS[], prints: readonly Pr[]): Bedarf<TP, TS>[] {
  return werkstattBedarf(projects, spools, prints).filter((b) => b.missing > 0);
}

/** One short phrase about a need, for the pill under the spool: what is true right now. */
export function bedarfSatz(b: Pick<Bedarf<P, Sp>, 'need' | 'printed' | 'open' | 'own' | 'missing'>, g: (n: number) => string): { text: string; ton: 'bad' | 'ok' } {
  if (b.missing > 0) return { text: `fehlen ${g(b.missing)}`, ton: 'bad' };
  if (b.open <= 0) return { text: b.need > 0 ? 'gedruckt' : 'reicht', ton: 'ok' };
  if (b.own > 0) return { text: `${g(b.own)} reserviert`, ton: 'ok' };
  return { text: 'reicht', ton: 'ok' };
}

/** How much a fresh print of the project should propose: the open need of the spool that no own print has reserved yet, at most what is free, else 30 g. */
export function druckVorschlag(b: Pick<Bedarf<P, Sp>, 'open' | 'own' | 'free'> | undefined): number {
  if (!b) return 30;
  const rest = Math.max(0, b.open - b.own), frei = Math.max(0, b.free - b.own);
  const n = Math.round(Math.min(rest, frei));
  return n > 0 ? n : 30;
}
