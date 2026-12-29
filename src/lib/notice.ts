/**
 * A hint that offers one step ("Ansehen") and may take its time. It is not the store's toast: that one is replaced by every
 * new hint, and a hint with "Rückgängig" loses its offer when it is replaced (src/store.ts `showToast`). This one waits
 * underneath instead: src/ui/Toast.tsx shows it only while the store has no hint of its own, and its time runs only while it
 * is on the screen. One at a time; a newer one takes the place of an older one.
 * No store and no sync in here, so the main bundle can show what the live sync (a late chunk) has to say.
 */
import { useSyncExternalStore } from 'react';

export interface Notice { id: number; text: string; label: string; run: () => void }

let current: Notice | null = null; let count = 0;
const subs = new Set<() => void>();
const set = (n: Notice | null) => { current = n; subs.forEach((l) => l()); };

/** Shows the hint (after a hint of the store, if one is up). Answers its number for `dropNotice`. */
export function offer(text: string, label: string, run: () => void): number { set({ id: ++count, text, label, run }); return count; }
/** Takes the hint away: its time is over, its step was taken, or what it spoke about is settled. Without a number: whatever is there. */
export function dropNotice(id?: number) { if (current && (id === undefined || current.id === id)) set(null); }
/** The step could not be taken yet (an open sheet asks first): the hint stays, and its time on the screen starts anew (a new object for src/ui/Toast.tsx, the same number). */
export function renewNotice(id: number) { if (current && current.id === id) set({ ...current }); }
export const currentNotice = () => current;
export function useNotice(): Notice | null { return useSyncExternalStore((l) => { subs.add(l); return () => subs.delete(l); }, () => current); }
