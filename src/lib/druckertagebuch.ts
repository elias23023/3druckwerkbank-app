/**
 * Druckertagebuch: what ONE printer did in the last weeks, week by week (pure reckoning, no store and no React; test:
 * scripts/druckertagebuch-test.mjs). Print time and grams of the booked prints, failed prints and maintenance that was
 * ticked, each in the week it happened. A week is seven days counted back from now, the last one ends now.
 * Print time is what the whole app reckons with (druckStunden, src/lib/buchung.ts): from start to end, never more than the
 * estimate. A print that failed after twenty minutes counts twenty minutes, one that was cancelled counts the time it ran.
 */
import type { MaintenanceItem, PrintJob } from '../types';
import { druckStunden } from './buchung';

const WEEK = 7 * 86400_000;
export interface Tagebuchwoche { start: number; end: number; minuten: number; gramm: number; drucke: number; fehl: number; wartung: number }
export interface Tagebuch { wochen: Tagebuchwoche[]; maxMinuten: number; maxGramm: number; drucke: number; fehl: number; wartung: number; leer: boolean }

export function druckertagebuch(prints: readonly PrintJob[], maintenance: readonly MaintenanceItem[], printerId: string, now: number, weeks = 8): Tagebuch {
  const first = now - weeks * WEEK;
  const wochen: Tagebuchwoche[] = Array.from({ length: weeks }, (_, i) => ({ start: first + i * WEEK, end: first + (i + 1) * WEEK, minuten: 0, gramm: 0, drucke: 0, fehl: 0, wartung: 0 }));
  const week = (at: number) => (Number.isFinite(at) && at >= first && at <= now ? wochen[Math.min(weeks - 1, Math.floor((at - first) / WEEK))] : undefined);
  for (const p of prints) {
    const ab = p.status === 'abgebrochen';
    if (p.printerId !== printerId || (p.status !== 'fertig' && p.status !== 'fehlgeschlagen' && !ab)) continue;
    const w = week(Date.parse(p.finishedAt ?? '')); if (!w) continue;
    if (!ab) w.drucke++;
    if (p.status === 'fehlgeschlagen' || p.result === 'fehldruck') w.fehl++;
    w.minuten += Math.round(druckStunden(p) * 60);
    const g = p.gramsUsed ?? (ab ? 0 : p.gramsPlanned);
    if (Number.isFinite(g) && g > 0) w.gramm += g;
  }
  for (const m of maintenance) { const w = m.done ? week(Date.parse(m.doneAt ?? '')) : undefined; if (w) w.wartung++; }
  const sum = (f: (w: Tagebuchwoche) => number) => wochen.reduce((n, w) => n + f(w), 0);
  const drucke = sum((w) => w.drucke), wartung = sum((w) => w.wartung);
  return { wochen, maxMinuten: Math.max(0, ...wochen.map((w) => w.minuten)), maxGramm: Math.max(0, ...wochen.map((w) => w.gramm)), drucke, fehl: sum((w) => w.fehl), wartung, leer: drucke === 0 && wartung === 0 };
}
