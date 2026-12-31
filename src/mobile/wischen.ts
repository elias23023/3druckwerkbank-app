// A finger that pulls the row of a task aside: right = done, left = tomorrow (src/lib/handy.ts says from where on it counts).
// The page keeps its scrolling (touch-action: pan-y in runde/handy.css: up and down belongs to the browser, which then takes the
// finger away from here), and the back gesture of the system keeps the edges of the screen: a pull that starts there is none.
import { useRef, type PointerEvent, type MouseEvent } from 'react';
import { wischt, wischZiel, type Wisch } from '../lib/handy';

const RAND = 28;   // px at the left and right edge that belong to the system
export function useWischen(o: { frei: boolean; morgen: boolean; tu: (w: Wisch) => void }) {
  const z = useRef<{ id: number; x: number; y: number; dx: number; t: number; v: number; an: boolean } | null>(null), eben = useRef(false);
  const stelle = (el: HTMLElement, dx: number) => { if (dx) el.style.setProperty('--wisch', `${dx}px`); else el.style.removeProperty('--wisch'); };
  const los = (e: PointerEvent<HTMLElement>, fertig: boolean) => {
    const w = z.current, el = e.currentTarget; if (!w || w.id !== e.pointerId) return; z.current = null; if (!w.an) return;
    setTimeout(() => { eben.current = false; }, 60);   // (the click of this finger comes at once or, after a real pull, never: the next one is a keyboard's or a screen reader's)
    delete el.dataset.wisch; delete el.dataset.reif; el.dataset.ruck = ''; setTimeout(() => { delete el.dataset.ruck; }, 260);   // (cut at the row until it is back in place)
    const ziel = fertig ? wischZiel(w.dx, el.offsetWidth, performance.now() - w.t > 90 ? 0 : w.v, o.morgen) : null;
    if (ziel) o.tu(ziel);
    // (a row that leaves goes from where the finger let go of it: its picture is taken in this turn, src/ui/gehen.ts; one that stays slides back)
    requestAnimationFrame(() => stelle(el, 0));
  };
  return {
    onPointerDown: (e: PointerEvent<HTMLElement>) => { eben.current = false; if (!o.frei || !e.isPrimary || e.pointerType === 'mouse' || e.clientX < RAND || e.clientX > innerWidth - RAND) return; z.current = { id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, t: performance.now(), v: 0, an: false }; },
    onPointerMove: (e: PointerEvent<HTMLElement>) => {
      const w = z.current; if (!w || w.id !== e.pointerId) return; const el = e.currentTarget, dx = e.clientX - w.x, dy = e.clientY - w.y;
      if (!w.an) { if (!wischt(dx, dy)) { if (Math.abs(dy) > 14) z.current = null; return; } w.an = true; eben.current = true; w.x = e.clientX; el.setPointerCapture(e.pointerId); return; }
      const t = performance.now(); if (t > w.t) w.v = (dx - w.dx) / (t - w.t); w.t = t; w.dx = dx;
      el.dataset.wisch = dx > 0 ? 'erledigt' : 'morgen';
      const zu = dx < 0 && !o.morgen, reif = wischZiel(dx, el.offsetWidth, 0, o.morgen); if (reif) el.dataset.reif = ''; else delete el.dataset.reif;
      stelle(el, zu ? dx / 5 : dx);   // (what cannot go to tomorrow gives way a little and comes back)
    },
    onPointerUp: (e: PointerEvent<HTMLElement>) => los(e, true), onPointerCancel: (e: PointerEvent<HTMLElement>) => los(e, false),
    onClickCapture: (e: MouseEvent<HTMLElement>) => { if (eben.current) { eben.current = false; e.preventDefault(); e.stopPropagation(); } },   // (the finger that pulled does not also open the project)
  };
}
