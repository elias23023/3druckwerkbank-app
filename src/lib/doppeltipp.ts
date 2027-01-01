/**
 * The second half of a double press. A button of a sheet books and closes it; the focus goes back to what opened the sheet, and the
 * page lies under the finger again. The printer is free by then, so a second Enter on the same spot started the next print, and a
 * second tap on the phone hit the navigation. For a moment after a sheet closed through a press, the same press does nothing.
 * Pure: scripts/doppeltipp-test.mjs. The listeners: src/ui/Sheet.tsx.
 */
export interface Druck { at: number; /** where the pointer was; a key has no place */ x?: number; y?: number }
/** What is ignored now, and until when. `haelt`: the key that closed the sheet is still down. */
export interface Sperre { bis: number; x?: number; y?: number; haelt?: boolean }

const TASTE = 600, TIPP = 400, FLECK = 24;

/** A sheet closes at `now`: after a press in this very moment the next one is watched; after Escape, a slow save or the back button nothing is. */
export function nachDemBogen(letzter: Druck | undefined, now: number): Sperre | undefined {
  if (!letzter || now - letzter.at > 120) return undefined;
  return letzter.x === undefined ? { bis: now + TASTE, haelt: true } : { bis: now + TIPP, x: letzter.x, y: letzter.y };
}
/** Enter or Space: swallowed for a moment, and as long as the key was never let go (a held key repeats). */
export const schlucktTaste = (s: Sperre | undefined, now: number, repeat: boolean): boolean => !!s && s.x === undefined && (now < s.bis || (repeat && !!s.haelt));
/** A tap: swallowed only on the same spot, so a deliberate press elsewhere always counts. */
export const schlucktTipp = (s: Sperre | undefined, now: number, x: number, y: number): boolean => !!s && s.x !== undefined && now < s.bis && Math.hypot(x - s.x, y - (s.y ?? 0)) < FLECK;
