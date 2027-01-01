/**
 * A dropdown that saves at once (src/ui/Sofortwahl.tsx): which change counts. With the mouse and the finger one picks, and that is
 * the answer. With the arrow keys one only walks: every option on the way is a change for the browser, and "Nacharbeit" was seven
 * entries in the diary of the project. So a walk counts once, with Enter or when the field is left. Pure: scripts/sofortwahl-test.mjs.
 */
export interface Wahl { /** where the keys stand, not saved yet */ offen?: string; /** a key is down in the field: the next change is a step of a walk */ geht?: boolean }
export type Zug = { art: 'taste'; key: string } | { art: 'los' } | { art: 'wechsel'; wert: string } | { art: 'weg' };

/** One event in the field; `fest`: this value is to be saved now. */
export function zug(w: Wahl, z: Zug, steht: string): { w: Wahl; fest?: string } {
  const fest = (wert?: string) => (wert === undefined || wert === steht ? { w: {} } : { w: {}, fest: wert });
  if (z.art === 'wechsel') return w.geht ? { w: { ...w, offen: z.wert } } : fest(z.wert);
  if (z.art === 'weg') return fest(w.offen);
  if (z.art === 'los') return { w: { offen: w.offen } };
  // (Enter and Escape: also the two ways out of the opened list, whose change then counts at once)
  if (z.key === 'Enter') return fest(w.offen);
  if (z.key === 'Escape') return { w: {} };
  return { w: { ...w, geht: true } };
}
