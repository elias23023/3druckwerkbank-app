/**
 * A hint that offers one step ("Ansehen") and may take its time. It is not the store's toast: that one is replaced by every
 * new hint, and a hint with "Rückgängig" loses its offer when it is replaced (src/store.ts `showToast`). This one waits
 * underneath instead: src/ui/Toast.tsx shows it only while the store has no hint of its own, and its time runs only while it
 * is on the screen and is ONE time (`turnOf`: covered, it keeps the rest). One at a time; a newer one takes the place of an older one. Only a quiet one (`calm`: what others changed,
 * what was merged) never pushes anything away: it waits behind the one that is up, see `offer`.
 * No store and no sync in here, so the main bundle can show what the live sync (a late chunk) has to say.
 */
import { useSyncExternalStore } from 'react';

export interface Notice { id: number; text: string; label: string; run: () => void; /** a quiet one: it waits for its turn and steps back for a pressing one */ calm?: boolean;
  /** when it was said (ms) and how much of its time on the screen is left (ms): kept here, so a hint that was covered does not start anew */ born: number; left: number }

/** As long as a "Rückgängig": both offer a step that needs reading first. */
export const NOTICE_MS = 8000;
/** A hint that comes back from under a hint of the store stays at least this long (a flash of half a second helps nobody). */
export const BACK_MS = 2500;
/** A quiet hint ("Mara hat 2 Einträge geändert") says something about this moment: older than this when its turn comes, it is not said any more. */
export const CALM_STALE_MS = 20_000;
/**
 * How long the hint may be on the screen now; 0: not at all, take it away. (Runde 3) Until then a hint that a hint of the store
 * had covered came back for its whole 8 s each time, so a quiet one waiting behind it could appear 16 s and more after its
 * cause. Now a hint has ONE time on the screen: covered, it keeps what is left of it (at least `BACK_MS`), and a quiet one that
 * has grown old meanwhile is dropped. A pressing one (an entry the account did not take) is never dropped for its age.
 */
export function turnOf(n: Notice, now = Date.now()): number {
  if (n.calm && now - n.born > CALM_STALE_MS) return 0;
  return Math.max(BACK_MS, Math.min(NOTICE_MS, n.left));
}
/** src/ui/Toast.tsx reports what is left of the hint's time when it leaves the screen without being done (covered, paused). */
export function spend(n: Notice, left: number) { n.left = Math.max(0, left); }

let current: Notice | null = null; let count = 0;
let waiting: Notice[] = []; // quiet hints behind the one that is up, in the order they came
const subs = new Set<() => void>();
const set = (n: Notice | null) => {
  current = n;
  while (!current && waiting.length) { const w = waiting.shift()!; if (turnOf(w)) current = w; } // a quiet one that waited too long is passed over
  subs.forEach((l) => l());
};

/**
 * Shows the hint (after a hint of the store, if one is up). Answers its number for `dropNotice`.
 * `calm`: a quiet hint (somebody else changed something). It never takes the place of a hint that is up: it waits behind it
 * and comes when that one has had its time. A hint without `calm` is pressing (an entry the account did not take): it comes
 * at once, and a quiet one that was up steps back and gets its whole time afterwards.
 */
export function offer(text: string, label: string, run: () => void, calm = false): number {
  if (calm) { const said = [current, ...waiting].find((x) => x?.calm && x.text === text); if (said) return said.id; } // the same quiet words are not said twice in a row
  const n: Notice = { id: ++count, text, label, run, ...(calm ? { calm } : {}), born: Date.now(), left: NOTICE_MS };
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
export function renewNotice(id: number) { if (current && current.id === id) { current = { ...current, born: Date.now(), left: NOTICE_MS }; subs.forEach((l) => l()); } }
export const currentNotice = () => current;
export function useNotice(): Notice | null { return useSyncExternalStore((l) => { subs.add(l); return () => subs.delete(l); }, () => current); }
