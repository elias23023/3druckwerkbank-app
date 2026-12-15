import { useCallback, useEffect, useRef, useState, type ReactNode, type SyntheticEvent } from 'react';
import { IX } from './Icons';
import { gehtBogen } from './gehen';
import { setSheetLeave, clearSheetLeave } from '../lib/verlauf';

const FOCUSABLE = 'button:not([disabled]), [href], input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

type FieldEl = HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;
const valueOf = (el: FieldEl) => (el instanceof HTMLInputElement && (el.type === 'checkbox' || el.type === 'radio') ? String(el.checked) : el.value);
/** A field whose input waits for "Speichern". Fields that save at once say so with `data-sofort` (on themselves or around them). */
const isField = (t: unknown): t is FieldEl => (t instanceof HTMLInputElement || t instanceof HTMLTextAreaElement || t instanceof HTMLSelectElement) && !t.closest('[data-sofort]');

/**
 * `sofort`: every field of this sheet saves at once (settings, lists, a form that keeps a draft), so leaving it never asks.
 *
 * Typed input must not get lost: a sheet remembers what each field held when it was first seen. Leaving the sheet without its own
 * buttons (Escape, a click beside it, the X, the browser's back button) asks „Eingaben verwerfen?“ while a field holds something
 * else AND was typed into. Saving and the form's own „Abbrechen“ close through the store and never ask. A field that an action
 * emptied again („Verbrauch buchen“, a line added with Enter) holds what it held before and does not count; neither does a field
 * the form itself rewrote (the rest of a spool after a booking).
 */
export function Sheet({ title, onClose, children, foot, icon, sofort }: { title: string; onClose: () => void; children: ReactNode; foot?: ReactNode; icon?: ReactNode; sofort?: boolean }) {
  const ref = useRef<HTMLElement>(null);
  const close = useRef(onClose); close.current = onClose;
  const direct = useRef(!!sofort); direct.current = !!sofort;
  const [ask, setAsk] = useState(false); const asking = useRef(false); asking.current = ask;
  const seen = useRef(new Map<FieldEl, { was: string; typed: boolean; changed: boolean }>());
  const lastField = useRef<FieldEl | null>(null);
  const note = (e: SyntheticEvent, typed: boolean) => {
    const t = e.target; if (direct.current || !isField(t)) return;
    lastField.current = t;
    const s = seen.current.get(t);
    if (!s) seen.current.set(t, typed ? { was: '\u0000', typed: true, changed: true } : { was: valueOf(t), typed: false, changed: false });   // (typed into before it was ever seen: what it held is unknown, it counts)
    else if (typed) { s.typed = true; s.changed = valueOf(t) !== s.was; }
  };
  // (a changed field that is not on the page any more - another step, another tab - still counts: its input lives on in the form)
  const unsaved = () => !direct.current && [...seen.current].some(([el, s]) => s.typed && (el.isConnected ? valueOf(el) !== s.was : s.changed));
  const leave = useCallback(() => { if (unsaved()) { setAsk(true); return false; } close.current(); return true; }, []);
  const stay = () => { setAsk(false); const f = lastField.current; if (f && f.isConnected) f.focus(); else ref.current?.focus(); };
  // soft leaving (Wasser-Look): the sheet and its scrim stay as a picture for the look's leaving time (src/ui/gehen.ts)
  const setRef = useCallback((el: HTMLElement | null) => { ref.current = el; return gehtBogen(el); }, []);
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    const el = ref.current;
    // focus moves into the dialog (unless a field asked for it via autoFocus) and returns to the opener afterwards
    if (el && !el.contains(document.activeElement)) el.focus();
    // what the fields hold at the start (a field that comes later is noted when it gets the focus)
    if (el && !direct.current) el.querySelectorAll<HTMLElement>('input, textarea, select').forEach((f) => { if (isField(f) && !seen.current.has(f)) seen.current.set(f, { was: valueOf(f), typed: false, changed: false }); });
    const on = (e: KeyboardEvent) => {
      // keys from the search dialog (opened over the sheet with Ctrl+K) are not the sheet's: neither Escape nor Tab
      if ((e.target as HTMLElement | null)?.closest?.('.cmd')) return;
      if (e.key === 'Escape') { e.stopPropagation(); if (asking.current) stay(); else leave(); return; }
      if (e.key !== 'Tab' || !el) return;
      const items = Array.from(el.querySelectorAll<HTMLElement>(FOCUSABLE)).filter((x) => x.offsetParent !== null);
      if (items.length === 0) return;
      const first = items[0], last = items[items.length - 1];
      if (!el.contains(document.activeElement)) { e.preventDefault(); first.focus(); }
      else if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    };
    const warn = (event: BeforeUnloadEvent) => {
      if (!unsaved()) return;
      event.preventDefault();
      event.returnValue = true;
    };
    window.addEventListener('beforeunload', warn);
    window.addEventListener('keydown', on);
    setSheetLeave(leave);   // the browser's back button leaves the sheet the same way (src/lib/verlauf.ts)
    return () => { window.removeEventListener('beforeunload', warn); window.removeEventListener('keydown', on); clearSheetLeave(leave); if (before && document.contains(before)) before.focus?.(); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <>
      <div className="sheet-back" ref={gehtBogen} onClick={leave} />
      <aside ref={setRef} className="glass glass--strong sheet" role="dialog" aria-modal="true" aria-label={title} tabIndex={-1} onFocus={(e) => note(e, false)} onInput={(e) => note(e, true)} onChange={(e) => note(e, true)}>
        <div className="sheet__head">{icon}<h2>{title}</h2><button className="btn btn--icon btn--ghost" onClick={leave} aria-label="Schließen"><IX /></button></div>
        <div className="sheet__body">{children}</div>
        {foot ? <div className="sheet__foot">{foot}</div> : null}
        {ask ? (
          <div className="sheet__frage" role="alertdialog" aria-label="Eingaben verwerfen?">
            <b className="small">Eingaben verwerfen?</b>
            <button className="btn btn--sm btn--danger" onClick={() => close.current()}>Verwerfen</button>
            <button className="btn btn--sm btn--primary" autoFocus onClick={stay}>Weiter bearbeiten</button>
          </div>
        ) : null}
      </aside>
    </>
  );
}
