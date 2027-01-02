/**
 * What the task actions of the store do (toggleTask, postponeTask and the words of their hints) and what the sign of the
 * Heute island counts (src/lib/inselstand.ts): the part of the day's reckoning the start of the app needs. In a file of its
 * own, so the main script does not carry the whole plan of the day (src/lib/heuteplan.ts), which only Heute, the phone, the
 * search and the forms need. heuteplan.ts hands the names on; checked there: scripts/heuteplan-test.mjs. Pure: no store, no
 * React, no clock of its own.
 */
import type { Spool, Task } from '../types';
import { genannt } from './rueckgaengig.ts';

export const ms = (iso?: string) => { const t = iso ? new Date(iso).getTime() : NaN; return Number.isFinite(t) ? t : undefined; };
export const mitternacht = (now: Date, plus = 0) => new Date(now.getFullYear(), now.getMonth(), now.getDate() + plus).getTime();

/** ticked today, the latest first */
export function heuteErledigt(tasks: readonly Task[], now: Date): Task[] {
  const ab = mitternacht(now), bis = mitternacht(now, 1);
  return tasks.filter((t) => { const at = ms(t.doneAt); return t.done && at !== undefined && at >= ab && at < bis; }).sort((a, b) => (ms(b.doneAt) ?? 0) - (ms(a.doneAt) ?? 0));
}

/** A drying that names its spool: its `due` is the END OF THE DRYING (startDrying in src/store.ts; the material world reads it as such), not a date somebody chose. */
export const istTrocknung = (t: Pick<Task, 'kind' | 'spoolId'>): boolean => t.kind === 'trocknung' && !!t.spoolId;
/** "Auf morgen" is for tasks whose date is only a plan. Moving a drying would move the end of the drying on its spool. */
export const verschiebbar = (t: Pick<Task, 'kind' | 'spoolId'>): boolean => !istTrocknung(t);
/**
 * "Auf morgen": the task gets tomorrow 9:00. Answers THE SAME list when nothing moves (no such task, a drying), so the
 * store sets nothing and no hint "Auf morgen verschoben" appears (the undo compares references).
 */
export function aufMorgen(tasks: Task[], tid: string, now: Date): Task[] {
  const t = tasks.find((x) => x.id === tid); if (!t || !verschiebbar(t)) return tasks;
  const d = new Date(now); d.setDate(d.getDate() + 1); d.setHours(9, 0, 0, 0); const due = d.toISOString();
  return tasks.map((x) => (x.id === tid ? { ...x, due } : x));
}
/**
 * The tick of a task and its way back. Ticking a drying notes it on its spool (lastDriedAt = the time of the tick, the same
 * stamp as doneAt) and keeps on the task what the spool said before (`driedBefore`, '' = never dried). Unticking gives the
 * spool that earlier value back, but only while the spool still carries this tick's stamp: a drying entered by hand
 * afterwards ("Trocknung erfasst") stays. `spools` is only in the answer when a spool changed.
 */
export function hake(w: { tasks: Task[]; spools: Spool[] }, tid: string, at: string): { tasks: Task[]; spools?: Spool[] } {
  const t = w.tasks.find((x) => x.id === tid); if (!t) return { tasks: w.tasks };
  const sp = istTrocknung(t) ? w.spools.find((x) => x.id === t.spoolId) : undefined;
  if (!t.done) {
    const tasks = w.tasks.map((x) => (x.id === tid ? { ...x, done: true, skipped: false, doneAt: at, ...(sp ? { driedBefore: sp.lastDriedAt ?? '' } : {}) } : x));
    return sp ? { tasks, spools: w.spools.map((x) => (x.id === sp.id ? { ...x, lastDriedAt: at } : x)) } : { tasks };
  }
  const tasks = w.tasks.map((x) => (x.id === tid ? { ...x, done: false, skipped: false, doneAt: undefined, driedBefore: undefined } : x));
  const zurueck = !!sp && t.driedBefore !== undefined && !!t.doneAt && sp.lastDriedAt === t.doneAt;
  return zurueck ? { tasks, spools: w.spools.map((x) => (x.id === sp.id ? { ...x, lastDriedAt: t.driedBefore || undefined } : x)) } : { tasks };
}
/** The hint after a tick: a drying names its spool ("ASA Weiß ist getrocknet"), every other task its title („Werkbank aufräumen“ erledigt), so several ticks in a row are told apart. */
export function hakenHinweis(t: Pick<Task, 'kind' | 'spoolId' | 'title'> | undefined, spools: readonly Pick<Spool, 'id' | 'label'>[]): string {
  const name = t && istTrocknung(t) ? spools.find((x) => x.id === t.spoolId)?.label?.trim() : undefined;
  return name ? `${name} ist getrocknet` : `${genannt(t?.title, 'Aufgabe')} erledigt`;
}
/** The hint after a maintenance point was ticked: it names the point. */
export const wartungHinweis = (title?: string): string => (title?.trim() ? `„${title.trim()}“ erledigt` : 'Wartung abgehakt');
