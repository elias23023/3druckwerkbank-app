import type { PrintJob } from '../types';
import { rollenVon } from './druckteile.ts';

/**
 * Moving a waiting print in the queue (src/ui/Druckplan.tsx, `movePrint` in src/store.ts). The queue is one list over all printers, but
 * each printer takes the next one that is ITS own: a job that changed places with one of another printer stood where it was. So it
 * is put before (or behind) the next one it stands in line with: on the same printer, or for the same spool. Pure: scripts/reihe-test.mjs.
 */
type Job = PrintJob;
const wartend = <J extends Job>(prints: readonly J[]) => prints.filter((p) => p.status === 'wartend').sort((a, b) => a.queueOrder - b.queueOrder);

const imWeg = (a: Job, b: Job) => a.printerId === b.printerId || rollenVon(a).some((r) => rollenVon(b).includes(r));

/** The print it would go past; undefined: nobody is before (or behind) it. */
export function tauschpartner<J extends Job>(prints: readonly J[], id: string, dir: -1 | 1): J | undefined {
  const q = wartend(prints), i = q.findIndex((p) => p.id === id); if (i < 0) return undefined;
  for (let k = i + dir; k >= 0 && k < q.length; k += dir) if (imWeg(q[i], q[k])) return q[k];
  return undefined;
}
/** The new places by print id; undefined: nothing to change. */
export function verschoben(prints: readonly Job[], id: string, dir: -1 | 1): Map<string, number> | undefined {
  const mit = tauschpartner(prints, id, dir); if (!mit) return undefined;
  const q = wartend(prints).map((p) => p.id), i = q.indexOf(id), j = q.indexOf(mit.id); q.splice(i, 1); q.splice(j, 0, id);   // (put before or behind it, not swapped: the ones between keep their order)
  return new Map(q.map((x, k) => [x, k]));
}
/** In the order of the clock: what starts first stands first. Without a time it stands at the end, in the order of the queue. */
export const nachUhr = <F extends { window?: { start: number } }>(queue: readonly F[]): F[] => queue.map((q, i) => ({ q, i })).sort((a, b) => ((a.q.window?.start ?? Infinity) === (b.q.window?.start ?? Infinity) ? a.i - b.i : (a.q.window?.start ?? Infinity) - (b.q.window?.start ?? Infinity))).map((x) => x.q);
