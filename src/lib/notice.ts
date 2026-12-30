/**
 * A hint that offers one step ("Ansehen") and may take its time. It is not the store's toast: that one is replaced by every
 * new hint, and a hint with "Rückgängig" loses its offer when it is replaced (src/store.ts `showToast`). This one waits
 * underneath instead: src/ui/Toast.tsx shows it only while the store has no hint of its own, and its time runs only while it
 * is on the screen. One at a time; a newer one takes the place of an older one. Only a quiet one (`calm`: what others changed,
 * what was merged) never pushes anything away: it waits behind the one that is up, see `offer`.
 * No store and no sync in here, so the main bundle can show what the live sync (a late chunk) has to say.
 */
import { useSyncExternalStore } from 'react';

export interface Notice { id: number; text: string; label: string; run: () => void; /** a quiet one: it waits for its turn and steps back for a pressing one */ calm?: boolean }

let current: Notice | null = null; let count = 0;
let waiting: Notice[] = []; // quiet hints behind the one that is up, in the order they came
const subs = new Set<() => void>();
const set = (n: Notice | null) => { current = n ?? waiting.shift() ?? null; subs.forEach((l) => l()); };

/**
 * Shows the hint (after a hint of the store, if one is up). Answers its number for `dropNotice`.
 * `calm`: a quiet hint (somebody else changed something). It never takes the place of a hint that is up: it waits behind it
 * and comes when that one has had its time. A hint without `calm` is pressing (an entry the account did not take): it comes
 * at once, and a quiet one that was up steps back and gets its whole time afterwards.
 */
export function offer(text: string, label: string, run: () => void, calm = false): number {
  if (calm) { const said = [current, ...waiting].find((x) => x?.calm && x.text === text); if (said) return said.id; } // the same quiet words are not said twice in a row
  const n: Notice = { id: ++count, text, label, run, ...(calm ? { calm } : {}) };
  if (calm && current) { waiting.push(n); return n.id; }
  if (current?.calm) waiting.unshift(current);
  current = null; set(n); return n.id;
}
/** Takes the hint away: its time is over, its step was taken, or what it spoke about is settled. Without a number: whatever is there (the waiting ones too). */
export function dropNotice(id?: number) {
  if (id === undefined) waiting = []; else waiting = waiting.filter((n) => n.id !== id);
  if (current && (id === undefined || current.id === id)) set(null);
}
/** The step could not be taken yet (an open sheet asks first): the hint stays, and its time on the screen starts anew (a new object for src/ui/Toast.tsx, the same number). */
export function renewNotice(id: number) { if (current && current.id === id) { current = { ...current }; subs.forEach((l) => l()); } }
export const currentNotice = () => current;
export function useNotice(): Notice | null { return useSyncExternalStore((l) => { subs.add(l); return () => subs.delete(l); }, () => current); }
