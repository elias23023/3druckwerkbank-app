/**
 * The few reckonings about prints that the start of the app needs (src/App.tsx, src/store.ts), in a file of their own with
 * no imports but types: so the main script does not carry the files they come from (src/lib/druckplan.ts, src/lib/erstertag.ts,
 * src/lib/zahl.ts), which only the worlds and the sheets need. Those files hand the names on, so everything else imports them
 * from there as before. Checked where they were: scripts/druckplan-test.mjs, scripts/erstertag-test.mjs, scripts/zahl-test.mjs.
 */
import type { PrintJob } from '../types';

/** Which running print the print world shows when the person picked none: the one that needs them first.
 *  A print whose result is due comes before one that still runs, the standard printer before the others. */
export function hauptdruck(running: readonly PrintJob[], standard?: string, pick?: string) {
  const first = (list: readonly PrintJob[]) => list.find(p => p.printerId === standard) ?? list[0];
  return running.find(p => p.id === pick) ?? first(running.filter(p => p.resultDue)) ?? first(running);
}

/**
 * The small feast of the first print (Runde 3c): the first result was just booked. For the rest of that day the card „Erste
 * Schritte“ is one line and the Druck island keeps its light; at five the next morning the place is free. Only while it is
 * the one result of the workshop, so a workshop that has long been printing never meets it. The day is the one on which the
 * result was entered (`bookedAt`): a print that ended last night and is booked in the morning has its feast today. An older
 * entry without it counts from its end.
 */
export function ersterDruckFrisch(prints: readonly { booked?: boolean; imported?: boolean; status: string; finishedAt?: string; bookedAt?: string }[], now: number): boolean {
  const g = prints.filter((p) => p.status === 'fertig' && p.booked && !p.imported); if (g.length !== 1) return false;
  const at = Date.parse(g[0].bookedAt ?? g[0].finishedAt ?? ''); if (!Number.isFinite(at)) return false;
  const d = new Date(at), ende = new Date(d.getFullYear(), d.getMonth(), d.getDate() + (d.getHours() < 5 ? 0 : 1), 5).getTime();
  return now >= at - 60_000 && now < ende;
}

/** The longest print the app believes, in minutes: 30 days. More is a slip or a wrong paste, and a date reckoned with it can be none at all. */
export const DAUER_HOECHSTENS = 30 * 1440;
export const zuLang = (min: number | undefined): boolean => min !== undefined && min > DAUER_HOECHSTENS;
