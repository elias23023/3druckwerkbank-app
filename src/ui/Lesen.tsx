import { useSyncExternalStore } from 'react';
import { useStore } from '../store';
import { horcheLeser, leserJetzt, leserSatz, sperre, LESE_TITEL, LESE_GRUND, type Leser, type Teil } from '../lib/lesen';

/** The reader of the open workshop, `null` for everyone who may write (src/lib/lesen.ts). */
export function useLeser(): Leser | null { return useSyncExternalStore(horcheLeser, leserJetzt); }
/** `true` for a member who only reads the open workshop. For a control that writes at once: `disabled={nurLesen}` and `{...leseGrund(nurLesen)}`. */
export function useNurLesen(): boolean { return useLeser() !== null; }
/** What a control that is locked for a reader says about it (tooltip and screen reader). Nothing for everyone else. */
export const leseGrund = (nurLesen: boolean): { title?: string } => (nurLesen ? { title: LESE_TITEL } : {});
/** For the hidden file field of „Foto aufnehmen“ and „Foto hinzufügen“ outside a sheet, as its `onClick`: a reader hears the reason
 *  before the camera or the file chooser opens, not after a picture was taken. */
export function haltLeser(e: { preventDefault: () => void }) {
  const l = leserJetzt(); if (!l) return; e.preventDefault();
  const s = useStore.getState(); if (s.ui.toast?.text !== leserSatz(l)) s.toast(leserSatz(l));
}
/** The short word beside a locked control, for a reader only. */
export function NurLesen({ className = '' }: { className?: string }) {
  return useNurLesen() ? <span className={`xs muted nur-lesen ${className}`.trim()} role="note" title={LESE_TITEL}>{LESE_GRUND}</span> : null;
}

// ---- a sheet that would edit, for a reader ----
// The forms are not rewritten: the sheet goes over what stands in it and locks the parts that write (the rule: `sperre` in
// src/lib/lesen.ts). Fields become read-only (their text can still be marked and copied), ticks, choices of a list and buttons
// that do something are disabled; tabs, folds, links, rows that open what they name and the quiet buttons of the foot stay.
// A button that only leads somewhere says `data-lesen="frei"` (on itself or around it).
// React only writes an attribute when the form changes it, so a lock holds; where the form does unlock a button (`disabled`
// follows a field), the sheet's observer locks it again before the next picture.
const MARKE = 'data-lesen-zu';
type Feld = HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement | HTMLButtonElement;
const teilVon = (x: Feld, marke = x.closest('[data-lesen]')?.getAttribute('data-lesen')): Teil => ({
  tag: x.tagName.toLowerCase() as Teil['tag'], type: x instanceof HTMLInputElement ? x.type : undefined, cls: Array.from(x.classList),
  ort: x.closest('.sheet__head') ? 'kopf' : x.closest('.sheet__frage') ? 'frage' : x.closest('.sheet__foot') ? 'fuss' : 'inhalt',
  frei: marke === 'frei', zu: marke === 'zu', reiter: !!x.closest('.tabs, [role="tablist"]') || x.getAttribute('role') === 'tab', falte: x.hasAttribute('aria-expanded'),
});
/** Locks what a reader must not use in this sheet. Run again after every change of the sheet; it only touches what is still open.
 *  `ganz`: the sheet edits the workshop, the rule goes over all of it. Otherwise only the parts marked `data-lesen="zu"`. */
export function sperreAn(sheet: HTMLElement, zeile: string, ganz: boolean) {
  let fuss = false;
  for (const x of sheet.querySelectorAll<Feld>(ganz ? 'input, textarea, select, button' : '[data-lesen="zu"] :is(input, textarea, select, button), :is(input, textarea, select, button)[data-lesen="zu"]')) {
    const teil = teilVon(x); if (!ganz && !teil.zu) continue;
    const art = sperre(teil); if (!art) continue;
    if (art === 'lesen' && (x instanceof HTMLInputElement || x instanceof HTMLTextAreaElement)) { if (!x.readOnly) x.readOnly = true; }
    else if (!x.disabled) x.disabled = true;
    if (!x.hasAttribute(MARKE)) {
      x.setAttribute(MARKE, art);
      if (!x.title) x.title = LESE_TITEL;
      if (zeile && !x.hasAttribute('aria-describedby')) x.setAttribute('aria-describedby', zeile);
    }
    // a button drawn as a label around a hidden file field („Foto hinzufügen“)
    const label = x instanceof HTMLInputElement && x.type === 'file' ? x.closest('label') : null;
    if (label && label.getAttribute('aria-disabled') !== 'true') { label.setAttribute('aria-disabled', 'true'); if (!label.title) label.title = LESE_TITEL; }
    if (x instanceof HTMLButtonElement && x.closest('.sheet__foot')) fuss = true;
  }
  // the foot names the reason only where one of its buttons is locked
  if ((sheet.getAttribute('data-lesen-fuss') === '1') !== fuss) sheet.setAttribute('data-lesen-fuss', fuss ? '1' : '0');
}
