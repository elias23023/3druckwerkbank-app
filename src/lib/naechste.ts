/**
 * In which order the running projects say their next step ("Als Nächstes" on Heute, "Jetzt" in the empty search): first what only
 * waits for you (a result to book, a print that can start this minute, one whose start is still locked), then the project somebody last did something for. A
 * project nobody has touched since it was written down is an idea: it speaks only where nothing else does (`ideen`).
 * Pure: the steps are handed in (naechsterSchritt, ruhelage), so this file runs without a bundler. scripts/naechste-test.mjs.
 */
import type { PrintJob, Project, Task } from '../types';
import type { Ruhe, Schritt } from './naechsterSchritt';
import { jeProjekt } from './jeProjekt.ts';

type Kern = Pick<Project, 'id' | 'stage' | 'favorite' | 'createdAt' | 'milestones' | 'versions' | 'history'>;
/** A project with its step; `ruhe` instead of `s`: no step, only the milestone that is open. */
export interface Vorhaben<P> { p: P; s?: Schritt; ruhe?: Ruhe }

const VOR_DEM_DRUCK = new Set<Project['stage']>(['Idee', 'Konstruktion', 'Planung']);
const ms = (iso?: string) => { const t = iso ? Date.parse(iso) : NaN; return Number.isFinite(t) ? t : 0; };

/** When something was last done for the project: a print, a ticked or written task, a version, a line of its history, at least its beginning. */
export function letzteTat(p: Kern, tasks: readonly Task[], prints: readonly PrintJob[]): number {
  return Math.max(ms(p.createdAt), ...p.history.map((h) => ms(h.at)), ...p.versions.map((v) => ms(v.createdAt)),
    ...jeProjekt(prints, p.id).flatMap((x) => (!x.ignored ? [ms(x.startedAt), ms(x.finishedAt), ms(x.takenAt)] : [])),
    ...jeProjekt(tasks, p.id).flatMap((t) => [ms(t.createdAt), ms(t.doneAt)]));
}
/** Written down and nothing more: no print, no task, no version, no milestone reached, its station still before the printing. */
export const unberuehrt = (p: Kern, tasks: readonly Task[], prints: readonly PrintJob[]): boolean => VOR_DEM_DRUCK.has(p.stage) && !p.versions.length && !p.milestones.some((m) => m.done)
  && !jeProjekt(tasks, p.id).length && !jeProjekt(prints, p.id).some((x) => !x.ignored) && !p.history.some((h) => h.type !== 'angelegt');

/** `reihe`: what to say, in its order; `ideen`: the untouched ones, the newest first (say them only when `reihe` is empty). */
export function schrittreihe<P extends Kern>(alle: readonly Vorhaben<P>[], tasks: readonly Task[], prints: readonly PrintJob[]): { reihe: Vorhaben<P>[]; ideen: Vorhaben<P>[] } {
  const wartet = (v: Vorhaben<P>) => (v.s?.art === 'buchen' ? 0 : v.s?.art === 'starten' ? (v.s.gesperrt ? 2 : 1) : 3);
  const mit = alle.filter((v) => v.s || v.ruhe).map((v) => ({ v, rang: wartet(v), tat: letzteTat(v.p, tasks, prints), idee: unberuehrt(v.p, tasks, prints) }))
    .sort((a, b) => a.rang - b.rang || b.tat - a.tat || Number(b.v.p.favorite) - Number(a.v.p.favorite));
  return { reihe: mit.filter((x) => !x.idee).map((x) => x.v), ideen: mit.filter((x) => x.idee).map((x) => x.v) };
}
