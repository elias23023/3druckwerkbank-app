// The project moves with its prints, but never by itself: after a booked result the app OFFERS the one step (tick the
// milestone that names this print). The offer is a hint with a step (src/lib/notice.ts): it waits under the hint with
// „Rückgängig“ and goes after its time. What is offered is reckoned in src/lib/buchung.ts. Call it right after `finishPrint`
// (the print sheet does). The other offer, the station „Druck“ at a start, is made by the store itself (startNextPrint).
import { useStore } from '../store';
import { meilensteinNachDruck } from '../lib/buchung';
import { offer, dropNotice, currentNotice } from '../lib/notice';

/** After a booked result: offer the one step that moves the project (src/lib/buchung.ts). It waits under the hint with „Rückgängig“ and does nothing by itself. */
export function bieteMeilenstein(printId: string) {
  const st = useStore.getState(); const pr = st.prints.find((x) => x.id === printId); const pj = pr?.projectId ? st.projects.find((x) => x.id === pr.projectId) : undefined;
  const vor = pr && pj ? meilensteinNachDruck(pj, pr.kind, pr.result) : undefined; if (!pr || !pj || !vor || vor.art !== 'meilenstein') return;
  const fits = () => { const now = useStore.getState(); return now.prints.some((x) => x.id === printId && x.booked) && now.projects.some((x) => x.id === pj.id && !x.archivedAt && x.milestones.some((m) => m.id === vor.milestoneId && !m.done && !m.skipped)); };
  const n = offer(vor.satz, vor.knopf, () => { dropNotice(n); if (fits()) useStore.getState().setMilestone(pj.id, vor.milestoneId, { done: true, skipped: false }); });
  // (the booking was taken back, or the milestone was ticked by hand: the offer goes; it is no longer watched once another hint took its place)
  const off = useStore.subscribe(() => { if (currentNotice()?.id !== n) off(); else if (!fits()) { dropNotice(n); off(); } });
}
