/**
 * Druckertagebuch: what ONE printer did in the last weeks, week by week (pure reckoning, no store and no React; test:
 * scripts/druckertagebuch-test.mjs). Print time and grams of the booked prints, failed prints and maintenance that was
 * ticked, each in the week it happened. A week is seven days counted back from now, the last one ends now.
 * Print time is the planned time of a print (finishing is confirmed by hand, so the wall time is no measurement).
 */
import type { MaintenanceItem, PrintJob } from '../types';

const WEEK = 7 * 86400_000;
export interface Tagebuchwoche { start: number; end: number; minuten: number; gramm: number; drucke: number; fehl: number; wartung: number }
export interface Tagebuch { wochen: Tagebuchwoche[]; maxMinuten: number; maxGramm: number; drucke: number; fehl: number; wartung: number; leer: boolean }

export function druckertagebuch(prints: readonly PrintJob[], maintenance: readonly MaintenanceItem[], printerId: string, now: number, weeks = 8): Tagebuch {
  const first = now - weeks * WEEK;
  const wochen: Tagebuchwoche[] = Array.from({ length: weeks }, (_, i) => ({ start: first + i * WEEK, end: first + (i + 1) * WEEK, minuten: 0, gramm: 0, drucke: 0, fehl: 0, wartung: 0 }));
  const week = (at: number) => (Number.isFinite(at) && at >= first && at <= now ? wochen[Math.min(weeks - 1, Math.floor((at - first) / WEEK))] : undefined);
  for (const p of prints) {
    if (p.printerId !== printerId || (p.status !== 'fertig' && p.status !== 'fehlgeschlagen')) continue;
    const w = week(Date.parse(p.finishedAt ?? '')); if (!w) continue;
    w.drucke++;
    if (p.status === 'fehlgeschlagen' || p.result === 'fehldruck') w.fehl++;
    if (Number.isFinite(p.estimatedMinutes) && p.estimatedMinutes > 0) w.minuten += p.estimatedMinutes;
    const g = p.gramsUsed ?? p.gramsPlanned;
    if (Number.isFinite(g) && g > 0) w.gramm += g;
  }
  for (const m of maintenance) { const w = m.done ? week(Date.parse(m.doneAt ?? '')) : undefined; if (w) w.wartung++; }
  const sum = (f: (w: Tagebuchwoche) => number) => wochen.reduce((n, w) => n + f(w), 0);
  const drucke = sum((w) => w.drucke), wartung = sum((w) => w.wartung);
  return { wochen, maxMinuten: Math.max(0, ...wochen.map((w) => w.minuten)), maxGramm: Math.max(0, ...wochen.map((w) => w.gramm)), drucke, fehl: sum((w) => w.fehl), wartung, leer: drucke === 0 && wartung === 0 };
}
