import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode, type SyntheticEvent } from 'react';
import { IX } from './Icons';
import { gehtBogen } from './gehen';
import { nachDemBogen, schlucktTaste, schlucktTipp, type Druck, type Sperre } from '../lib/doppeltipp';
import { setSheetLeave, clearSheetLeave } from '../lib/verlauf';
import { useStore } from '../store';
import { bogenBearbeitet, LESE_ZEILE, LESE_GRUND } from '../lib/lesen';
import { useLeser, sperreAn } from './Lesen';

// (never what the page itself keeps out of the Tab order: the star on a card of the shelf took the focus of a closed report)
const FOCUSABLE = ['button:not([disabled])', '[href]', 'input:not([disabled]):not([type="hidden"])', 'select:not([disabled])', 'textarea:not([disabled])', '[tabindex]'].map((x) => `${x}:not([tabindex="-1"])`).join(', ');

type FieldEl = HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;
const valueOf = (el: FieldEl) => (el instanceof HTMLInputElement && (el.type === 'checkbox' || el.type === 'radio') ? String(el.checked) : el.value);
/** A field whose input waits for "Speichern". Fields that save at once say so with `data-sofort` (on themselves or around them). */
const isField = (t: unknown): t is FieldEl => (t instanceof HTMLInputElement || t instanceof HTMLTextAreaElement || t instanceof HTMLSelectElement) && !t.closest('[data-sofort]');

// ---- where the focus goes back to ----
// The opener is remembered as a trail: itself and everything around it, innermost first. If the opener is gone when the sheet
// closes (a deleted row, a page that changed), the focus goes to the first control of the nearest part that is still there.
type Trail = HTMLElement[];
/** The trail of the sheet that is open now: a sheet opened from inside a sheet (Menü → Einstellungen) inherits its opener. */
let openTrail: Trail | null = null;
const there = (x: HTMLElement | undefined) => !!x && x.isConnected && !x.closest('[inert]');   // (a leaving picture is in the document, but inert: src/ui/gehen.ts)
const trailOf = (a: Element | null): Trail => { const t: Trail = []; for (let p = a instanceof HTMLElement ? a : null; p && p !== document.body && p !== document.documentElement; p = p.parentElement) t.push(p); return t; };
/** Read while the sheet renders for the first time: a field with autoFocus takes the focus in the commit, before any effect. */
const openerNow = (): Trail => { const a = document.activeElement; return a?.closest('.sheet') ? openTrail ?? [] : trailOf(a); };
function giveBack(trail: Trail) {
  const take = (x: HTMLElement | undefined, quiet: boolean) => { if (!x) return false; x.focus?.(quiet ? { preventScroll: true } : undefined); return document.activeElement === x; };
  const from = trail.findIndex(there); if (from < 0) return;
  if (from === 0 && take(trail[0], false)) return;
  // (quietly: the first control of a long list may be far up, and the page must not jump there)
  for (const part of trail.slice(from)) if (take(part.matches(FOCUSABLE) ? part : Array.from(part.querySelectorAll<HTMLElement>(FOCUSABLE)).find((x) => x.getClientRects().length > 0 && !x.closest('[inert]')), true)) return;
}
/** Does the on-screen keyboard write into this element? */
const writes = (a: Element | null) => a instanceof HTMLTextAreaElement || (a instanceof HTMLInputElement && !/^(checkbox|radio|range|file|button|submit|reset|color|hidden)$/.test(a.type)) || (a instanceof HTMLElement && a.isContentEditable);

// ---- the second half of a double press (src/lib/doppeltipp.ts) ----
let letzter: Druck | undefined, sperre: Sperre | undefined;
if (typeof document !== 'undefined') {
  const halt = (e: Event) => { e.preventDefault(); e.stopPropagation(); };
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' && e.key !== ' ') { letzter = undefined; return; }
    if (schlucktTaste(sperre, performance.now(), e.repeat) && !writes(document.activeElement)) { halt(e); return; }
    letzter = { at: performance.now() };
  }, true);
  document.addEventListener('keyup', () => { if (sperre?.haelt) sperre = { ...sperre, haelt: false }; if (letzter && letzter.x === undefined) letzter = { at: performance.now() }; }, true);   // (the space bar presses when it comes up)
  // (`detail` 0: the click a key or a script made)
  document.addEventListener('click', (e) => { if (!e.detail) return; if (schlucktTipp(sperre, performance.now(), e.clientX, e.clientY)) halt(e); else letzter = { at: performance.now(), x: e.clientX, y: e.clientY }; }, true);
}

/** Words on a button that already closes the sheet or leads out of it: beside one of these the phone needs no "Fertig" of its own. */
const SCHLIESST = /^(Fertig|Schließen|Abbrechen|Zurück|Nicht jetzt|Noch nicht|Später|Speichern)/;
const fussOhneEnde = (el: HTMLElement) => !el.querySelector('.sheet__body > .steps') && !Array.from(el.querySelectorAll('.sheet__foot button:not([data-fertig])')).some((b) => SCHLIESST.test((b.textContent ?? '').trim()));

/**
 * `sofort`: every field of this sheet saves at once (settings, lists, a form that keeps a draft), so leaving it never asks.
 *
 * Typed input must not get lost: a sheet remembers what each field held when it was first seen. Leaving the sheet without its own
 * buttons (Escape, a click beside it, the X, the browser's back button) asks „Eingaben verwerfen?“ while a field holds something
 * else AND was typed into. Saving and the form's own „Abbrechen“ close through the store and never ask. A field that an action
 * emptied again („Verbrauch buchen“, a line added with Enter) holds what it held before and does not count; neither does a field
 * the form itself rewrote (the rest of a spool after a booking).
 *
 * `haelt`: the sheet shows something that is gone for good once it closes, and its `onClose` asks about that itself (the recovery codes,
 * src/ui/KontoSicherheit.tsx). Leaving then only starts that question: it answers false, so the back button keeps its entry, the search
 * and „Ansehen“ stop, and the browser warns before a reload.
 */
export function Sheet({ title, onClose, children, foot, icon, sofort, haelt, stand, ruht }: { /** saving takes a moment: the fields hold still */ ruht?: boolean; title: string; onClose: () => void; children: ReactNode; foot?: ReactNode; icon?: ReactNode; sofort?: boolean; haelt?: boolean; stand?: number }) {
  const ref = useRef<HTMLElement>(null);
  const close = useRef(onClose); close.current = onClose;
  // A member who only reads the open workshop, in a sheet that would edit it (src/lib/lesen.ts): a line at the top says so, the
  // parts that write are locked (src/ui/Lesen.tsx), and since nothing can be typed, leaving never asks.
  const leser = useLeser(); const art = useStore((s) => s.ui.sheet?.kind);
  const nurLesen = leser !== null && bogenBearbeitet(art);
  const leseZeile = useId();
  const direct = useRef(!!sofort || nurLesen); direct.current = !!sofort || nurLesen;
  const [ask, setAsk] = useState(false); const asking = useRef(false); asking.current = ask;
  const seen = useRef(new Map<FieldEl, { was: string; typed: boolean; changed: boolean }>());
  const lastField = useRef<FieldEl | null>(null);
  // `stand`: a form that saved and goes on with the next entry ("Speichern und noch eine") counts it up: what was typed before is saved
  useEffect(() => { if (!stand) return; seen.current.clear(); ref.current?.querySelectorAll<HTMLElement>('input, textarea, select').forEach((f) => { if (isField(f)) seen.current.set(f, { was: valueOf(f), typed: false, changed: false }); }); }, [stand]);
  const note = (e: SyntheticEvent, typed: boolean) => {
    const t = e.target; if (direct.current || !isField(t)) return;
    lastField.current = t;
    const s = seen.current.get(t);
    if (!s) seen.current.set(t, typed ? { was: '\u0000', typed: true, changed: true } : { was: valueOf(t), typed: false, changed: false });   // (typed into before it was ever seen: what it held is unknown, it counts)
    else if (typed) { s.typed = true; s.changed = valueOf(t) !== s.was; }
  };
  // (a changed field that is not on the page any more - another step, another tab - still counts: its input lives on in the form)
  const unsaved = () => !direct.current && [...seen.current].some(([el, s]) => s.typed && (el.isConnected ? valueOf(el) !== s.was : s.changed));
  const holds = useRef(false); holds.current = !!haelt;
  const leave = useCallback(() => { if (unsaved()) { setAsk(true); return false; } const held = holds.current; close.current(); return !held; }, []);
  const stay = () => { setAsk(false); const f = lastField.current; if (f && f.isConnected) f.focus(); else ref.current?.focus(); };
  // soft leaving (Wasser-Look): the sheet and its scrim stay as a picture for the look's leaving time (src/ui/gehen.ts)
  const setRef = useCallback((el: HTMLElement | null) => { ref.current = el; return gehtBogen(el); }, []);
  // what opened the sheet, read before the first commit (in an effect a field with autoFocus already holds the focus)
  const opener = useRef<Trail | null>(null); if (opener.current === null) opener.current = openerNow();
  // A field with autoFocus takes the focus while the sheet still stands beside the page (it slides in), and the browser rolls
  // the stage to show it: 12 px to the left, for good. The scrim is set before the fields of the sheet are (it comes first),
  // so it notes how far everything around the sheet is rolled; right after the commit that is put back.
  const rolled = useRef<[HTMLElement, number, number][]>([]);
  const auto = useRef<HTMLElement | null>(null);
  const setBack = useCallback((el: HTMLDivElement | null) => { if (el) { rolled.current = []; for (let p = el.parentElement; p; p = p.parentElement) rolled.current.push([p, p.scrollLeft, p.scrollTop]); const a = document.activeElement; if (!there(opener.current?.[0]) && a instanceof HTMLElement && a !== document.body && !a.closest('.sheet')) opener.current = trailOf(a); /* opened from the search: its own opener has the focus again by now, before a field with autoFocus takes it */ } return gehtBogen(el); }, []);
  // What stands around the sheet and clips its overflow (.stage: `overflow: hidden`) cannot be rolled by a person, but the
  // browser rolls it: a focus on a control that is only partly in view centres it (a button of the foot that is still coming
  // in, the sheet while it slides), and so does a click made by a tool. The stage is wider inside than it shows (the landscape
  // stands 40 px out), so it then stood 40 px to the left for good and the logo was cut. As long as the sheet is open, and
  // when the focus goes back as it closes, such a box stays where it was when the sheet opened. Only the axis that clips:
  // a stage that rolls up and down (narrow window) keeps rolling. Not the page itself: on a phone the browser moves it for
  // the on-screen keyboard.
  const hold = useCallback(() => {
    for (const [p, x, y] of rolled.current) {
      if (p === document.body || p === document.documentElement || (p.scrollLeft === x && p.scrollTop === y)) continue;
      const c = getComputedStyle(p);
      if (p.scrollLeft !== x && c.overflowX === 'hidden') p.scrollLeft = x;
      if (p.scrollTop !== y && c.overflowY === 'hidden') p.scrollTop = y;
    }
  }, []);
  // the phone shell: a sheet without a foot gets one with "Fertig" (the X at the top is out of the thumb's reach)
  const [handy, setHandy] = useState(() => !!document.querySelector('.m-shell'));
  // A sheet that saves at once may bring a foot that only leads elsewhere („Bearbeiten“, „Alle Geräte“): "Fertig" then stands at its
  // right end. Looked up after every drawing, because the foot follows the state of the sheet (a device, a print, the account).
  const [ohneEnde, setOhneEnde] = useState(false);
  useLayoutEffect(() => { const el = ref.current; if (el && handy) setOhneEnde(!!sofort && !!foot && fussOhneEnde(el)); });
  // Where a hint stands on the phone while this sheet is open: above the sheet, where it covers nothing. Where the sheet leaves no
  // room there (a phone held sideways, the keyboard is out), above the buttons of its foot. (runde/handy.css: --bogen-hinweis)
  const platzFuerHinweis = useCallback(() => {
    const el = ref.current, shell = el?.parentElement; if (!el || !shell?.classList.contains('m-shell')) return;
    const unten = parseFloat(el.style.bottom) || 0, hoch = el.offsetHeight, fuss = el.querySelector<HTMLElement>(':scope > .sheet__foot');
    const px = Math.round(unten + 8 + (shell.clientHeight - unten - hoch >= 76 || !fuss ? hoch : hoch - fuss.offsetTop));
    if (shell.dataset.bogen !== `${px}`) { shell.dataset.bogen = `${px}`; shell.style.setProperty('--bogen-hinweis', `${px}px`); }
  }, []);
  useLayoutEffect(platzFuerHinweis);
  useLayoutEffect(() => { const shell = ref.current?.parentElement; return () => { if (shell) { delete shell.dataset.bogen; shell.style.removeProperty('--bogen-hinweis'); } }; }, []);
  // On the desktop a sheet is as high as what it holds (boegen.css) and never gets lower while it is open: what a search or a folded
  // part takes away leaves room, and foot and row of buttons stay where the hand is.
  useEffect(() => {
    const el = ref.current; if (!el || typeof ResizeObserver === 'undefined') return;
    let high = 0;
    const ro = new ResizeObserver(() => { platzFuerHinweis(); const h = el.offsetHeight; if (h > high) { high = h; el.style.setProperty('--bogen-hoch', `${h}px`); } });
    ro.observe(el); return () => ro.disconnect();
  }, [platzFuerHinweis]);
  useLayoutEffect(() => {
    const el = ref.current; if (!el) return;
    for (const [p, x, y] of rolled.current) { if (p.scrollLeft !== x) p.scrollLeft = x; if (p.scrollTop !== y) p.scrollTop = y; }
    if (el.contains(document.activeElement) && document.activeElement !== el) auto.current = document.activeElement as HTMLElement;   // the field with autoFocus
    setHandy(!!el.closest('.m-shell'));
  }, []);
  useEffect(() => {
    const el = ref.current;
    // the opener went with this commit (the search, a row that was replaced): whoever holds the focus now stands for it
    // (the search has given the focus back to its own opener by now)
    const held = document.activeElement;
    if (!there(opener.current?.[0]) && held instanceof HTMLElement && held !== document.body && !held.closest('.sheet')) opener.current = trailOf(held);
    const before = opener.current ?? []; openTrail = before;
    // focus moves into the dialog and returns to the opener afterwards. A field that asked for the focus via autoFocus has it;
    // if something took it away since (the sheet before this one, the search, React's StrictMode in development), it gets it
    // back - without rolling anything
    if (el && !el.contains(document.activeElement)) (auto.current?.isConnected ? auto.current : el).focus({ preventScroll: true });
    // what the fields hold at the start (a field that comes later is noted when it gets the focus)
    if (el && !direct.current) el.querySelectorAll<HTMLElement>('input, textarea, select').forEach((f) => { if (isField(f) && !seen.current.has(f)) seen.current.set(f, { was: valueOf(f), typed: false, changed: false }); });
    const on = (e: KeyboardEvent) => {
      // keys from the search dialog (opened over the sheet with Ctrl+K) are not the sheet's: neither Escape nor Tab
      if ((e.target as HTMLElement | null)?.closest?.('.cmd')) return;
      if (e.key === 'Escape') { e.stopPropagation(); if (asking.current) stay(); else leave(); return; }
      if (e.key !== 'Tab' || !el) return;
      const items = Array.from(el.querySelectorAll<HTMLElement>(FOCUSABLE)).filter((x) => x.offsetParent !== null);
      if (items.length === 0) return;
      // (Runde 3, suche-tasten) a hint with a step („Rückgängig“, „Ansehen“) stands over the sheet: its button is the last stop of the circle
      const tat = document.querySelector<HTMLElement>('.toast:not(.wa-geht) .toast__undo'); if (tat && !asking.current) items.push(tat);
      const first = items[0], last = items[items.length - 1];
      if (tat && last === tat && document.activeElement !== tat && !e.shiftKey && document.activeElement === items[items.length - 2]) { e.preventDefault(); tat.focus(); return; }
      if (tat && document.activeElement === tat) { e.preventDefault(); (e.shiftKey ? items[items.length - 2] ?? first : first).focus(); return; }
      if (!el.contains(document.activeElement)) { e.preventDefault(); first.focus(); }
      else if (e.shiftKey && (document.activeElement === first || document.activeElement === el)) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    };
    const warn = (event: BeforeUnloadEvent) => {
      if (!unsaved() && !holds.current) return;
      event.preventDefault();
      event.returnValue = true;
    };
    window.addEventListener('beforeunload', warn);
    window.addEventListener('keydown', on);
    // The browser rolls AFTER it has told of the focus or the key, and tells of the rolling late (Chromium: about 0.1 s, the
    // stage would be seen jumping there and back). So: looked at before the next picture after every focus and key, and
    // when the browser tells of a rolling (a tool's click; scroll events do not bubble, they are caught on their way down).
    let frame = 0; const soon = () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(hold); };
    for (const name of ['focusin', 'keydown', 'input']) document.addEventListener(name, soon, true);
    document.addEventListener('scroll', hold, true);
    setSheetLeave(leave);   // the browser's back button leaves the sheet the same way (src/lib/verlauf.ts)
    // (the focus goes back first: an opener that stands half out of the stage would roll it, and that is put back as well)
    return () => { window.removeEventListener('beforeunload', warn); window.removeEventListener('keydown', on); clearSheetLeave(leave); if (openTrail === before) openTrail = null; sperre = nachDemBogen(letzter, performance.now()); giveBack(before); hold(); cancelAnimationFrame(frame); for (const name of ['focusin', 'keydown', 'input']) document.removeEventListener(name, soon, true); document.removeEventListener('scroll', hold, true); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // (before the first picture, and again whenever the form adds a part or unlocks one of its buttons)
  useLayoutEffect(() => {
    const el = ref.current; if (!el || !leser) return;   // (a sheet that is a reader's own may still hold a part that writes: `data-lesen="zu"`)
    const lock = () => sperreAn(el, nurLesen ? leseZeile : '', nurLesen); lock();
    const seher = new MutationObserver(lock); seher.observe(el, { subtree: true, childList: true, attributes: true, attributeFilter: ['disabled', 'readonly'] });
    return () => seher.disconnect();
  }, [!!leser, nurLesen, leseZeile]); // eslint-disable-line react-hooks/exhaustive-deps
  // a control that held the focus was locked or taken away („Weiter“ in the wizard, a deleted row): the focus fell to the page
  // behind the sheet. It comes back to the sheet (the search over the sheet keeps its own focus). Right after the drawing the locked
  // button still holds it, the browser takes it away with the next picture.
  useEffect(() => { const el = ref.current, a = document.activeElement; if (el && (a === document.body || (a && el.contains(a) && a.matches(':disabled'))) && !asking.current && !document.querySelector('.cmd')) el.focus({ preventScroll: true }); });
  // The on-screen keyboard covers the lower part of the page without making it shorter (iOS, Chrome on Android): the foot with
  // „Speichern“ would lie behind it. While a field of the sheet is written in, the sheet stands on the keyboard: its lower edge
  // follows the visible part of the page (visualViewport) and it is no taller than that part. Not while the page is zoomed.
  useEffect(() => {
    const vv = window.visualViewport, el = ref.current; if (!vv || !el) return;
    let lifted = false, base = 0;
    const fit = () => {
      const a = document.activeElement;
      const inset = Math.abs(vv.scale - 1) < 0.01 && el.contains(a) && writes(a) ? Math.round(document.documentElement.clientHeight - vv.height - vv.offsetTop) : 0;
      if (inset < 60) { if (lifted) { lifted = false; el.style.bottom = ''; el.style.maxHeight = ''; el.style.minHeight = ''; platzFuerHinweis(); } return; }
      // (the sheet of the desktop hangs from the top edge and ends with its content: there it only becomes shorter)
      const haengt = !el.closest('.m-shell');
      if (!lifted) base = haengt ? parseFloat(getComputedStyle(el).top) || 14 : parseFloat(getComputedStyle(el).bottom) || 0;   // (0 as a bottom sheet, the drawer's margin otherwise)
      lifted = true;
      if (haengt) el.style.minHeight = '0'; else el.style.bottom = `${base + inset}px`;
      el.style.maxHeight = `${Math.max(180, Math.round(vv.height) - 2 * (base || 4))}px`;
      platzFuerHinweis();
      // the field being written in stays in view: only the body of the sheet rolls, never the page
      const body = el.querySelector<HTMLElement>('.sheet__body');
      if (body && a && body.contains(a)) { const f = a.getBoundingClientRect(), b = body.getBoundingClientRect(); if (f.bottom > b.bottom) body.scrollTop += f.bottom - b.bottom + 12; else if (f.top < b.top) body.scrollTop -= b.top - f.top + 12; }
    };
    vv.addEventListener('resize', fit); vv.addEventListener('scroll', fit); el.addEventListener('focusin', fit);
    return () => { vv.removeEventListener('resize', fit); vv.removeEventListener('scroll', fit); el.removeEventListener('focusin', fit); };
  }, []);
  return (
    <>
      <div className="sheet-back" ref={setBack} onClick={leave} />
      <aside ref={setRef} className="glass glass--strong sheet" role="dialog" aria-modal="true" aria-label={title} tabIndex={-1} data-lesen={nurLesen ? 'nur' : undefined} onFocus={(e) => note(e, false)} onInput={(e) => note(e, true)} onChange={(e) => note(e, true)}>
        <div className="sheet__head">{icon}<h2>{title}</h2><button className="btn btn--icon btn--ghost" onClick={leave} aria-label="Schließen"><IX /></button></div>
        {nurLesen ? <p className="sheet__lesen small" role="note" id={leseZeile}>{LESE_ZEILE}</p> : null}
        {/* (the key: should the role change while the sheet is open, body and foot are drawn anew, without the locks) */}
        <div className="sheet__body" key={leser ? 'lesen' : 'body'} inert={ruht}>{children}</div>
        {foot ? <div className="sheet__foot" key={leser ? 'lesen-fuss' : 'fuss'}>{foot}{nurLesen ? <span className="xs muted grund sheet__lesegrund" role="note">{LESE_GRUND}</span> : null}{handy && ohneEnde ? <button className="btn btn--ghost bogen-fertig" data-fertig onClick={leave}>Fertig</button> : null}</div> : handy ? <div className="sheet__foot"><button className="btn btn--ghost grow" onClick={leave}>Fertig</button></div> : null}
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
