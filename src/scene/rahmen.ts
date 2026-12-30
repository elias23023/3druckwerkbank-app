import { useSyncExternalStore } from 'react';

// How many device pixels one cqw of the island frame is (.frame, global.css): the Stage measures the frame and tells it here,
// every island reads it to pick its file (src/lib/inselbild.ts). Before the first measurement: the frame as global.css lays
// it out on the wide stage (16:9, fitted into the window).
const guess = () => Math.min(window.innerWidth, window.innerHeight * 16 / 9);
let frame = 0;
const subs = new Set<() => void>();
const tell = () => { for (const f of subs) f(); };
/** The Stage: the frame's width in CSS pixels (0 = not known any more). */
export function setRahmen(width: number) { const w = Math.round(width); if (w !== frame) { frame = w; tell(); } }
const snapshot = () => Math.round((frame || guess()) * (window.devicePixelRatio || 1)) / 100;
function subscribe(f: () => void) {
  subs.add(f); if (subs.size === 1) window.addEventListener('resize', tell);
  return () => { subs.delete(f); if (!subs.size) window.removeEventListener('resize', tell); };
}
/** Device pixels per cqw of the island frame; renewed when the window or the zoom changes. */
export const useRahmen = () => useSyncExternalStore(subscribe, snapshot);
