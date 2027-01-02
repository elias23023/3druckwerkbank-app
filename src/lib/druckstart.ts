/**
 * What the store itself needs of a print the Bambu printer reports (src/lib/unbekannterDruck.ts): the planned print started
 * as the printer says, and the marks of "Nicht fragen" read from foreign data. In a file of their own, so the main script does
 * not carry the whole reckoning of the question (and the spools of the cloud behind it: src/lib/bambuRollen.ts) before a
 * printer has said anything. unbekannterDruck.ts hands the names on; checked there: scripts/unbekannter-druck-test.mjs.
 */
import type { PrintJob } from '../types';
import { mitAuftraegen } from './druckgrund.ts';
import { mitTeilen, teileVon } from './druckteile.ts';
import type { Meldedruck } from './unbekannterDruck.ts';

// ---- "Nicht fragen", for one person and one print ----
export const STUMM_HOECHSTENS = 20;
/** Foreign data: the marks that are marks, the newest ones. */
export function stummLesen(v: unknown): string[] | undefined { const l = Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string' && x.length <= 200 && /^[^|]*\|[a-z0-9]+\|[a-z0-9]+$/.test(x)).slice(-STUMM_HOECHSTENS) : []; return l.length ? l : undefined; }

// ---- the answer ----
export const ab = (g: Meldedruck, now: number) => new Date(Math.min(g.start ?? now, now)).toISOString();
/** The planned print, started as the printer says. Its name, project and spools are what somebody planned and stay; grams only where the plan has none. */
export function geplantGestartet(p: PrintJob, g: Meldedruck, now: number): PrintJob {
  const leer = !teileVon(p).some((x) => x.grams > 0), rolle = leer && !g.teile.some((x) => x.spoolId) ? p.spoolId : undefined;
  return { ...p, ...(leer && g.gramm ? mitTeilen(rolle && g.teile.length === 1 ? [{ spoolId: rolle, grams: g.teile[0].grams }] : g.teile) : {}), status: 'läuft', printerId: g.printerId, startedAt: ab(g, now), estimatedMinutes: g.minuten, waitReason: undefined, notes: mitAuftraegen(p, g.nummern) };
}
