import { useEffect, useRef, useState } from 'react';
import { useStore } from '../store';
import { useRoute } from '../router';
import { WORLDS } from '../types';
import { flushSync, saveWarning } from '../lib/cloud';
import { applyUpdate, useUpdateReady } from '../lib/pwa';
import { dropNotice, spend, turnOf, useNotice } from '../lib/notice';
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
// „Strg Z“ or „⌘Z“: the key that takes the last step back, shown in the hint (until Runde 3 it stood only in a tooltip)
const MAC = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
function UndoKey() { return MAC ? <kbd className="toast__taste" aria-hidden>⌘Z</kbd> : <kbd className="toast__taste" aria-hidden>Strg Z</kbd>; }

/** Kurzer Hinweis am unteren Rand; nach dem Löschen oder Abbrechen mit „Rückgängig“. Ohne anderen Hinweis: „Neue Version“, wenn ein neuerer Stand der App bereitliegt.
 *  key per toast: a new toast is a new element, so the old one is really removed and (Wasser-Look) leaves softly as an inert copy under the new one (wasser.js, option "toasts").
 *  „Rückgängig“ is a small stack (src/lib/rueckgaengig.ts): the hint names how many steps it holds, the key takes them back one by one.
 *  Order: the store's hint first (a "Rückgängig" keeps its full time whatever else wants to speak), then a hint that offers a step
 *  (src/lib/notice.ts: an entry the account did not take, "Ansehen"), then the new version. */
/**
 * What a screen reader is told without asking: the hint (a print whose time is up, too: the store says it as a hint) and the page that was opened. The place for it is
 * always there; only its words change. (The hint itself was the live region until 30.12. It came and went together with its
 * words, and most readers say nothing then.)
 */
function Ansage({ text }: { text: string }) {
  const route = useRoute(); const page = route.projectId ? useStore.getState().projects.find((p) => p.id === route.projectId)?.name : WORLDS.find((w) => w.id === route.world)?.label ?? (route.world === 'mehr' ? 'Mehr' : 'Start');
  const [ort, setOrt] = useState(''); const first = useRef(true);
  useEffect(() => { if (first.current) { first.current = false; return; } setOrt(page ?? ''); }, [page]);
  return <>
    <span className="m-nur-sr" role="status">{text}</span>
    <span className="m-nur-sr" role="status">{ort}</span>
  </>;
}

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
  // The offered step has ONE time on the screen (src/lib/notice.ts `turnOf`). It runs only while the hint is shown: covered by a
  // hint of the store it waits and comes back for what is left (not for the whole time again); a quiet one that grew old is dropped.
  useEffect(() => {
    const el = notice.current;
    if (!el || !step) return;
    let left = turnOf(step), since = 0; let timer: ReturnType<typeof setTimeout> | undefined;
    if (!left) { dropNotice(step.id); return; }
    const off = watchHeld(el, (paused) => {
      if (paused && timer !== undefined) { clearTimeout(timer); timer = undefined; left = Math.max(0, left - (performance.now() - since)); }
      else if (!paused && timer === undefined) { since = performance.now(); timer = setTimeout(() => dropNotice(step.id), left); }
    });
    return () => { off(); if (timer !== undefined) { clearTimeout(timer); left = Math.max(0, left - (performance.now() - since)); } spend(step, left); };
  }, [step]);
  // while a hint stands over the page of the phone, the page has room at its end to come out from under it (runde/handy.css)
  const da = !!(toast || step || update);
  useEffect(() => { const shell = da ? document.querySelector<HTMLElement>('.m-shell') : null; if (!shell) return;
    /* room at the end only where the page rolls anyway: one that fits stays still */
    const seite = shell.querySelector('.m-main'); if (seite && seite.scrollHeight <= seite.clientHeight + 1) return;
    shell.dataset.hinweis = ''; return () => { delete shell.dataset.hinweis; }; }, [da]);
  const text = toast ? `${toast.text}${toast.undo ? `${/[.!?]$/.test(toast.text) ? '' : '.'} Rückgängig ist möglich.` : ''}` : step ? `${step.text} ${step.label}.` : update ? 'Neue Version verfügbar' : '';
  return (<>
    <Ansage text={text} />
    {!toast && !step && !update ? null : <div ref={notice} key={toast?.id ?? (step ? `step-${step.id}` : 'update')} className="glass glass--strong toast">
      <span>{toast?.text ?? step?.text ?? 'Neue Version verfügbar'}{toast?.steps ? <span className="toast__schritte"> · {toast.steps} Schritte</span> : null}</span>
      {step ? (
        <button className="btn btn--sm toast__undo" onClick={step.run}><span>{step.label}</span></button>
      ) : !toast ? (
        <button className="btn btn--sm toast__undo" onClick={requestUpdate}>
          <IRefresh width={15} height={15} aria-hidden /> <span>Neu laden</span>
        </button>
      ) : toast.undo ? (
        <>
          <button className="btn btn--sm toast__undo" onClick={undo} aria-keyshortcuts="Control+Z Meta+Z"
            title="Rückgängig (Strg+Z oder ⌘Z)"><span>Rückgängig</span></button>
          <UndoKey />
        </>
      ) : null}
    </div>}
  </>);
}
