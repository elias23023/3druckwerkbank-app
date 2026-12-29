import { useEffect, useRef } from 'react';
import { useStore } from '../store';
import { flushSync, saveWarning } from '../lib/cloud';
import { applyUpdate, useUpdateReady } from '../lib/pwa';
import { dropNotice, useNotice } from '../lib/notice';
import { IRefresh } from './Icons';

function canReload() {
  const state = useStore.getState();
  const reason = state.ui.sheet || state.ui.commandOpen ? 'Bitte schließe zuerst das offene Fenster.' : saveWarning();
  if (reason) state.toast('Update wartet. ' + reason);
  return !reason;
}
async function requestUpdate() {
  if (useStore.getState().ui.sheet || useStore.getState().ui.commandOpen) { canReload(); return; }
  await flushSync();
  applyUpdate(canReload);
}

/** A hint with a button stays while it is looked at: under the pointer, with the focus inside, in a hidden tab. `hold` hears each change (and once at the start). */
function watchHeld(el: HTMLElement, hold: (paused: boolean) => void) {
  let hover = el.matches(':hover') && matchMedia('(hover: hover)').matches;
  let focused = el.contains(document.activeElement);
  const sync = () => hold(document.hidden || focused || hover);
  const enter = (event: PointerEvent) => { hover = event.pointerType !== 'touch'; sync(); };
  const leave = () => { hover = false; sync(); };
  const focus = () => { focused = true; sync(); };
  const blur = () => { focused = false; sync(); };
  el.addEventListener('pointerenter', enter);
  el.addEventListener('pointerleave', leave);
  el.addEventListener('focusin', focus);
  el.addEventListener('focusout', blur);
  document.addEventListener('visibilitychange', sync);
  sync();
  return () => {
    el.removeEventListener('pointerenter', enter);
    el.removeEventListener('pointerleave', leave);
    el.removeEventListener('focusin', focus);
    el.removeEventListener('focusout', blur);
    document.removeEventListener('visibilitychange', sync);
  };
}
const NOTICE_MS = 8000; // as long as a "Rückgängig": both offer a step that needs reading first

/** Kurzer Hinweis am unteren Rand; nach dem Löschen oder Abbrechen mit „Rückgängig“. Ohne anderen Hinweis: „Neue Version“, wenn ein neuerer Stand der App bereitliegt.
 *  key per toast: a new toast is a new element, so the old one is really removed and (Wasser-Look) leaves softly as an inert copy under the new one (wasser.js, option "toasts").
 *  Order: the store's hint first (a "Rückgängig" keeps its full time whatever else wants to speak), then a hint that offers a step
 *  (src/lib/notice.ts: an entry the account did not take, "Ansehen"), then the new version. */
export function Toast() {
  const toast = useStore((s) => s.ui.toast); const undo = useStore((s) => s.undo);
  const update = useUpdateReady();
  const offered = useNotice(); const step = toast ? null : offered;
  const notice = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = notice.current;
    if (!el || !toast?.undo) return;
    const off = watchHeld(el, (paused) => useStore.getState().pauseUndo(toast.id, paused));
    return () => { off(); useStore.getState().pauseUndo(toast.id, false); };
  }, [toast]);
  // The offered step has its own time. It runs only while the hint is on the screen: covered by a hint of the store it waits and
  // then comes back for its whole time.
  useEffect(() => {
    const el = notice.current;
    if (!el || !step) return;
    let left = NOTICE_MS, since = 0; let timer: ReturnType<typeof setTimeout> | undefined;
    const off = watchHeld(el, (paused) => {
      if (paused && timer !== undefined) { clearTimeout(timer); timer = undefined; left = Math.max(0, left - (performance.now() - since)); }
      else if (!paused && timer === undefined) { since = performance.now(); timer = setTimeout(() => dropNotice(step.id), left); }
    });
    return () => { off(); clearTimeout(timer); };
  }, [step]);
  if (!toast && !step && !update) return null;
  return (
    <div ref={notice} key={toast?.id ?? (step ? `step-${step.id}` : 'update')} className="glass glass--strong toast" role="status">
      <span>{toast?.text ?? step?.text ?? 'Neue Version verfügbar'}</span>
      {step ? (
        <button className="btn btn--sm toast__undo" onClick={step.run}><span>{step.label}</span></button>
      ) : !toast ? (
        <button className="btn btn--sm toast__undo" onClick={requestUpdate}>
          <IRefresh width={15} height={15} aria-hidden /> <span>Neu laden</span>
        </button>
      ) : toast.undo ? (
        <button className="btn btn--sm toast__undo" onClick={undo} aria-keyshortcuts="Control+Z Meta+Z"
          title="Rückgängig (Strg+Z oder ⌘Z)"><span>Rückgängig</span></button>
      ) : null}
    </div>
  );
}
