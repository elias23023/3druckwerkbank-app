import { druckplan } from '../lib/druckplan';
import { useStore } from '../store';

/**
 * "Start eintragen", the same everywhere it stands: with nothing in the way the print runs with this one tap (the store offers
 * "Rückgängig"). Where the plan of the print world holds it back or warns (overdue maintenance), or another print of this printer
 * is in front, its sheet opens and says why. `gesagt`: the warning stands beside the button that was pressed, so the person has
 * read it. Answers whether it runs.
 */
export function starteDruck(printId: string, gesagt = false): boolean {
  const s = useStore.getState(), p = s.prints.find((x) => x.id === printId); if (!p) return false;
  const vorn = druckplan(s, Date.now()).queue.find((x) => x.job.printerId === p.printerId);
  if (p.status === 'wartend' && vorn?.job.id === p.id && vorn.ready && (gesagt || !vorn.reason)) { s.startNextPrint(p.printerId); if (useStore.getState().prints.find((x) => x.id === p.id)?.status === 'läuft') return true; }
  s.openSheet({ kind: 'druck', printId }); return false;
}
