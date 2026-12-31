/**
 * The life of a spool (Runde 3, wave C): which prints drew from it, and the line its sheet draws of them: from the day it was
 * opened to today, every print a step down, the dryings between. Pure reckoning: scripts/rollenleben-test.mjs loads this file
 * as it is. A print with several spools is in the life of each of them, with what it took from THIS one.
 *
 * What is known: the grams that are on the spool NOW, and what each booked print took. So the heights are reckoned backwards
 * from today. What went without a print (a deleted print, a booking without a note from before 30.12., a rest entered by hand) has no date: with
 * an opening date it is a dashed slope from the full spool down to the first known step, never a step at an invented day.
 */

import type { PrintPart } from '../types';
import { jeTeil } from './druckteile.ts';

/** A print as the life of a spool needs it (PrintJob, src/types.ts). */
export interface Lebensdruck { id: string; spoolId?: string; projectId?: string; name: string; status: string; result?: string; gramsUsed?: number; gramsPlanned: number; finishedAt?: string; startedAt?: string; parts?: PrintPart[]; booked?: boolean; imported?: boolean }
interface Lebensrolle { id: string; initialGrams: number; remainingGrams: number; reservedGrams: number; openedAt?: string; lastDriedAt?: string; emptiedAt?: string; notes?: string; weighedAt?: string; handBookings?: readonly { at: string; grams: number; note?: string }[] }
/** A print from outside whose grams never left the rest of the spool: it is shown, it does not count. (Weighed since then: the number contains it.) */
export const nichtAbgezogen = (p: Lebensdruck, spool: Pick<Lebensrolle, 'weighedAt'>): boolean => p.imported !== undefined && p.booked !== true && !((ms(spool.weighedAt) ?? 0) > druckzeit(p));
interface Trockenaufgabe { kind: string; spoolId?: string; done: boolean; doneAt?: string }

const ms = (iso?: string) => { const t = Date.parse(iso ?? ''); return Number.isFinite(t) ? t : undefined; };
const druckzeit = (p: Lebensdruck) => ms(p.finishedAt) ?? ms(p.startedAt) ?? 0;

/**
 * Every booked print that drew from the spool, the newest first, what they took together, and for how many prints like the
 * last good one the free rest still lasts (undefined without such a print).
 */
export function rollenleben<T extends Lebensdruck>(spool: Pick<Lebensrolle, 'id' | 'remainingGrams' | 'reservedGrams' | 'weighedAt'>, prints: readonly T[]): { drucke: T[]; summe: number; letzter?: number; reicht?: number } {
  // (the same spool twice in one print, taken out and put in again: one step with both amounts)
  const mein = prints.flatMap((p) => { const l = jeTeil(p).filter((x) => x.spoolId === spool.id); return l.length > 1 ? [{ ...l[0], gramsPlanned: l.reduce((n, x) => n + (x.gramsPlanned ?? 0), 0), gramsUsed: l.reduce((n, x) => n + (x.gramsUsed ?? 0), 0) }] : l; });
  const drucke = mein.filter((p) => (p.gramsUsed ?? 0) > 0 && p.status !== 'wartend' && p.status !== 'geplant' && p.status !== 'läuft').sort((a, b) => druckzeit(b) - druckzeit(a));
  const summe = drucke.reduce((a, p) => a + (nichtAbgezogen(p, spool) ? 0 : p.gramsUsed ?? 0), 0);
  const letzter = drucke.find((p) => p.status === 'fertig' && p.result !== 'fehldruck')?.gramsUsed;
  return { drucke, summe, letzter, reicht: letzter ? Math.floor(Math.max(0, spool.remainingGrams - spool.reservedGrams) / letzter) : undefined };
}

/** What a mark on the line says: how a print ended, a booking by hand, a drying, the day the spool was opened. */
export type Zeichen = 'gut' | 'nacharbeit' | 'fehl' | 'abbruch' | 'hand' | 'trocken' | 'offen';
export interface Station {
  zeichen: Zeichen;
  /** when, in ms; 0: a print without a date (it stands at the beginning) */
  t: number;
  /** where on the line, 0 to 100 */
  x: number;
  /** grams this took (0 for a drying and the opening) */
  g: number;
  /** grams on the spool afterwards */
  rest: number;
  /** the height is a guess: it stands on the dashed slope of what went without a print */
  etwa?: boolean;
  /** the print behind the step */
  printId?: string;
  /** what a booking by hand was for */
  wofuer?: string;
}
export interface Lebenslinie {
  stationen: Station[];
  /** the day the line begins with, and whether it is the opening */
  von: number; geoeffnet: boolean;
  /** the grams at the top of the drawing (a full spool) */
  voll: number;
  /** the height the known steps begin with; below `voll` when something went without a print */
  anfang: number;
  /** grams that went without a print or a noted booking */
  ohne: number;
  /** the line ends here: the spool was put away as used up; without it, the line ends today */
  bis?: number;
}

/**
 * What was booked by hand: the entries of the spool, and for bookings from before 30.12. the lines `bookConsumption`
 * (src/store.ts) writes into the notes: "13.11.2026: 40 g gebucht – Kalibrierung". A line that has its
 * entry (same day, same grams) counts once: its words are the user's, who may have corrected them since, and are the ones shown.
 */
export function handbuchungen(notes?: string, eintraege: Lebensrolle['handBookings'] = []): { t: number; g: number; wofuer: string }[] {
  const out: { t: number; g: number; wofuer: string }[] = [];
  for (const e of eintraege) { const t = ms(e.at); if (t !== undefined && e.grams > 0) out.push({ t, g: e.grams, wofuer: (e.note ?? '').trim() }); }
  const offen = [...out], tag = (t: number) => new Date(t).toDateString();
  for (const zeile of String(notes ?? '').split('\n')) {
    const m = /^(\d{1,2})\.\s?(\d{1,2})\.\s?(\d{4}): (\d+(?:\.\d+)?) g gebucht – (.*)$/.exec(zeile.trim()); if (!m) continue;
    const t = new Date(+m[3], +m[2] - 1, +m[1], 12).getTime(), g = Number(m[4]);
    const gleich = offen.filter((e) => tag(e.t) === tag(t) && Math.abs(e.g - g) < 1), eintrag = gleich.find((e) => e.wofuer === m[5].trim()) ?? gleich[0];
    if (eintrag) { eintrag.wofuer = m[5].trim() || eintrag.wofuer; offen.splice(offen.indexOf(eintrag), 1); continue; }
    if (Number.isFinite(t) && g > 0) out.push({ t, g, wofuer: m[5].trim() });
  }
  return out;
}

/** Places on the line (0 to 100), true to time, but never closer than `min`: marks that crowd push each other apart and keep their order. */
export function plaetze(zeiten: readonly number[], von: number, bis: number, min: number): number[] {
  const n = zeiten.length; if (!n) return [];
  const luecke = Math.min(min, 100 / (n + 1)), spanne = Math.max(1, bis - von);
  const x = zeiten.map((t) => Math.min(100, Math.max(0, ((t - von) / spanne) * 100)));
  for (let i = 1; i < n; i++) x[i] = Math.max(x[i], x[i - 1] + luecke);
  let ende = 100 - luecke;   // (the last one keeps its distance to "heute")
  for (let i = n - 1; i >= 0; i--) { x[i] = Math.min(x[i], ende); ende = x[i] - luecke; }
  return x.map((v) => Math.round(Math.max(0, v) * 100) / 100);
}

const zeichenVon = (p: Lebensdruck): Zeichen => (p.status === 'abgebrochen' ? 'abbruch' : p.result === 'fehldruck' || p.status === 'fehlgeschlagen' ? 'fehl' : p.result === 'nacharbeit' ? 'nacharbeit' : 'gut');
const STUNDE = 3600_000;

/** The line of a spool; undefined while nothing with a date drew from it (then there is nothing to tell). `min`: how close two marks may stand. */
export function lebenslinie(spool: Lebensrolle, prints: readonly Lebensdruck[], tasks: readonly Trockenaufgabe[], jetzt: number, min = 2.4): Lebenslinie | undefined {
  type Roh = Omit<Station, 'x' | 'rest'>;
  const zuege: Roh[] = [
    ...rollenleben(spool, prints).drucke.filter((p) => !nichtAbgezogen(p, spool)).map((p) => ({ zeichen: zeichenVon(p), t: druckzeit(p), g: p.gramsUsed ?? 0, printId: p.id })),
    ...handbuchungen(spool.notes, spool.handBookings).map((b) => ({ zeichen: 'hand' as const, t: Math.min(b.t, jetzt), g: b.g, wofuer: b.wofuer })),
  ];
  if (!zuege.length) return undefined;
  // every drying: the ticked tasks of this spool and the date it carries itself (a ticked task writes both: one mark)
  const trocken: number[] = [];
  for (const t of [ms(spool.lastDriedAt), ...tasks.filter((a) => a.kind === 'trocknung' && a.spoolId === spool.id && a.done).map((a) => ms(a.doneAt))]) if (t !== undefined && t <= jetzt && !trocken.some((u) => Math.abs(u - t) < STUNDE)) trocken.push(t);
  const datiert = zuege.filter((z) => z.t > 0).map((z) => z.t);
  const erster = datiert.length ? Math.min(...datiert) : jetzt, offen = ms(spool.openedAt);
  // a print from before the opening: the date of the opening is wrong, the line begins with the print. Midnight of the same day is not "before".
  const geoeffnet = offen !== undefined && offen <= erster + 24 * STUNDE;
  const leer = ms(spool.emptiedAt);
  const ende = Math.max(leer ?? jetzt, ...datiert), von = geoeffnet ? Math.min(offen as number, erster) : erster;
  const roh: Roh[] = [...zuege, ...trocken.filter((t) => t >= von && t <= ende).map((t) => ({ zeichen: 'trocken' as const, t, g: 0 }))].sort((a, b) => a.t - b.t);
  if (geoeffnet) roh.unshift({ zeichen: 'offen', t: von, g: 0 });
  const voll = Math.max(1, spool.initialGrams, spool.remainingGrams);
  const summe = zuege.reduce((a, z) => a + z.g, 0);
  const anfang = Math.min(voll, Math.max(0, spool.remainingGrams) + summe);
  // (without an opening the line shows a little of the time before the first step, else that step would be its edge)
  const x = plaetze(roh.map((r) => r.t || von), geoeffnet ? von : von - (ende - von) * 0.05, ende, min);
  if (geoeffnet) x[0] = 0;
  // backwards from today; more booked than ever was on it (a refill, a corrected rest): the line stays at the top until it fits
  const stationen: Station[] = new Array(roh.length); let nachher = Math.max(0, spool.remainingGrams);
  for (let i = roh.length - 1; i >= 0; i--) { stationen[i] = { ...roh[i], x: x[i], rest: Math.min(voll, nachher) }; nachher += roh[i].g; }
  const ohne = Math.max(0, voll - Math.max(0, spool.remainingGrams) - summe);
  if (geoeffnet) stationen[0].rest = voll;
  // a drying on the dashed slope stands on the slope
  const k = stationen.findIndex((s) => s.g > 0);
  if (geoeffnet && ohne >= 1) for (let i = 1; i < k; i++) stationen[i] = { ...stationen[i], rest: voll - ((voll - anfang) * stationen[i].x) / Math.max(1, stationen[k].x), etwa: true };
  return { stationen, von, geoeffnet, voll, anfang, ohne: ohne >= 1 ? ohne : 0, bis: leer };
}

export interface Zeichnung { /** the steps, from the first known height to the end */ flaeche: string; linie: string; /** what went without a print */ schraeg?: { flaeche: string; linie: string } }
/** The line as paths in a box of 100 x `h`: the known steps, and the dashed slope before them (only with an opening date). */
export function zeichnung(l: Lebenslinie, h: number): Zeichnung {
  const y = (g: number) => Math.round((1 - Math.min(1, Math.max(0, g / l.voll))) * h * 100) / 100;
  const stufen = l.stationen.filter((s) => s.g > 0);
  const schraeg = l.geoeffnet && l.ohne > 0 && stufen.length > 0, x0 = schraeg ? stufen[0].x : 0;
  let linie = `M${x0} ${y(l.anfang)}`;
  for (const s of stufen) linie += `H${s.x}V${y(s.rest)}`;
  linie += 'H100';
  return { linie, flaeche: `${linie}V${h}H${x0}Z`, schraeg: schraeg ? { linie: `M0 ${y(l.voll)}L${x0} ${y(l.anfang)}`, flaeche: `M0 ${y(l.voll)}L${x0} ${y(l.anfang)}V${h}H0Z` } : undefined };
}

/** The station nearest to a place on the line (0 to 100), or -1 for today (nearest to the end). */
export function naechste(l: Lebenslinie, x: number): number {
  let best = -1, d = Math.abs(100 - x);
  l.stationen.forEach((s, i) => { const e = Math.abs(s.x - x); if (e < d) { d = e; best = i; } });
  return best;
}
/** One step with the arrow keys: from today (-1) back to the last station, from the last one forward to today. */
export function schritt(l: Lebenslinie, wo: number, dir: -1 | 1): number {
  const n = l.stationen.length, i = wo < 0 ? n : wo, k = Math.min(n, Math.max(0, i + dir));
  return k >= n ? -1 : k;
}
