import { useEffect, useRef, useState } from 'react';

export interface Sprungziel { /** the id of the heading (or any element) the section starts with */ id: string; name: string }

/** No smooth scrolling where movement is reduced: the app's own setting (App.tsx writes data-motion) or the system's. */
const ruhig = () => { try { return document.documentElement.dataset.motion === 'reduziert' || window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return true; } };

/** Where each section begins on the way down (the place the body is rolled to when its heading stands under the bar), and
 *  the end of that way (`max`). Sections that begin beyond the end (the last ones of a sheet, shorter than the window) can
 *  never be reached that way: they share the rest of the way evenly, the last one begins at the very end. So every section
 *  has a stretch in which it is the marked one, and a jump to a reachable section marks exactly that one. */
export function schwellen(beginn: number[], max: number): number[] {
  const j = beginn.findIndex((b) => b > max); if (j < 0) return beginn;
  const prev = j > 0 ? beginn[j - 1] : 0; const n = beginn.length - j;
  return beginn.map((b, i) => (i < j ? b : prev + ((max - prev) * (i - j + 1)) / n));
}
/** The section in view at this place of the way: the last one that has begun (the first one while nothing can be rolled). */
export function abschnitt(schwelle: number[], top: number, max: number): number {
  if (max <= 0) return 0;
  let k = 0; schwelle.forEach((t, i) => { if (top >= t - 1.5) k = i; });
  return k;
}

/** The sections that are on the page, measured: where each begins, the end of the way, the thresholds. */
function weg(bar: HTMLElement, body: HTMLElement, ids: string) {
  const top = body.getBoundingClientRect().top; const off = bar.offsetHeight + 8;
  const found = ids.split(' ').map((id) => ({ id, h: document.getElementById(id) })).filter((x): x is { id: string; h: HTMLElement } => !!x.h && body.contains(x.h));
  if (!found.length) return null;
  const max = Math.max(0, body.scrollHeight - body.clientHeight);
  const beginn = found.map((x, i) => (i === 0 ? 0 : Math.max(0, x.h.getBoundingClientRect().top - top + body.scrollTop - off)));
  return { ids: found.map((x) => x.id), beginn, max, schwelle: schwellen(beginn, max) };
}

/**
 * A jump bar for a long sheet: one button per section. A tap rolls the sheet to the section, the section in view is marked.
 * It is NOT a filter: everything stays in the one scrolling sheet and no state is lost. Exactly one is always chosen, so the
 * row is a row of `tabs` (the water bubble follows the class `on`; not a `seg`: tools address the choices of a sheet as
 * „the first .seg“).
 *
 * It stands as the FIRST child of the scrolling body (`.sheet__body`) and sticks to its top; the sections start at the
 * elements with the given ids. Which section is „in view“: `schwellen` and `abschnitt` above.
 * Sizes and the sticking: src/styles/runde/einstellungen.css, block „Sprungleiste“.
 */
export function Sprungleiste({ ziele, label = 'Abschnitte' }: { ziele: Sprungziel[]; label?: string }) {
  const bar = useRef<HTMLElement>(null);
  const [on, setOn] = useState(ziele[0]?.id ?? '');
  // a jump is under way: the bar keeps the chosen section until the rolling has come to rest (it would run through the others)
  const jump = useRef(false);
  const ids = ziele.map((z) => z.id).join(' ');
  useEffect(() => {
    const el = bar.current; const body = el?.parentElement; if (!el || !body) return;
    let rest = 0;
    const read = () => { const w = weg(el, body, ids); if (w) setOn(w.ids[abschnitt(w.schwelle, body.scrollTop, w.max)]); };
    const onScroll = () => {
      window.clearTimeout(rest);
      if (jump.current) { rest = window.setTimeout(() => { jump.current = false; }, 160); return; }
      read();
    };
    const own = () => { jump.current = false; };   // the person rolls: the bar follows again at once
    read();
    body.style.scrollPaddingTop = `${el.offsetHeight + 8}px`; // a field that takes the focus must not come to rest under the bar
    body.addEventListener('scroll', onScroll, { passive: true });
    body.addEventListener('wheel', own, { passive: true }); body.addEventListener('touchmove', own, { passive: true });
    return () => { window.clearTimeout(rest); body.style.scrollPaddingTop = ''; body.removeEventListener('scroll', onScroll); body.removeEventListener('wheel', own); body.removeEventListener('touchmove', own); };
  }, [ids]);
  const go = (id: string, tasten = false) => {
    const el = bar.current; const body = el?.parentElement; const w = el && body ? weg(el, body, ids) : null; const k = w ? w.ids.indexOf(id) : -1; if (!body || !w || k < 0) return;
    const to = Math.max(0, Math.min(w.max, w.beginn[k]));
    setOn(id);
    // by keyboard the focus goes along to the heading, else the next Tab would undo the jump
    if (tasten) { const h = document.getElementById(id); if (h) { if (!h.hasAttribute('tabindex')) h.tabIndex = -1; h.focus({ preventScroll: true }); } }
    if (Math.abs(to - body.scrollTop) < 2) return;
    jump.current = true;
    body.scrollTo({ top: to, behavior: ruhig() ? 'auto' : 'smooth' });
  };
  return (
    <nav ref={bar} className="sprung" aria-label={label}>
      <div className="tabs">{ziele.map((z) => <button key={z.id} type="button" aria-pressed={z.id === on} className={z.id === on ? 'on' : ''} onClick={(e) => go(z.id, e.detail === 0)}>{z.name}</button>)}</div>
    </nav>
  );
}
