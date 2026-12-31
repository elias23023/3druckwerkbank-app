/** Are two words meant to be the same one: a slip of the finger, an ending of the grammar. For the search and its questions; pure, no imports. */

/** At most one edit between the two (a letter missing, too many, another one, two swapped). */
export function fastGleich(a: string, b: string): boolean {
  if (a === b) return true;
  const la = a.length, lb = b.length; if (Math.abs(la - lb) > 1) return false;
  let i = 0; while (i < la && i < lb && a[i] === b[i]) i += 1;
  if (la === lb) return a.slice(i + 1) === b.slice(i + 1) || (a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2));
  return la < lb ? a.slice(i) === b.slice(i + 1) : a.slice(i + 1) === b.slice(i);
}
/** "aufgaben" also asks for "aufgabe": a trailing en, n, e or s goes when four letters stay ... */
export const stamm = (w: string) => { const m = /^(.{4,}?)(?:en|n|e|s)$/.exec(w); return m ? m[1] : w; };
/** ... and it fits a word that is this stem with an ending of its own ("aufgab": "aufgabe"; not "best": "bestand"). */
export const imStamm = (st: string, list: string[]) => list.some((x) => x.startsWith(st) && x.length <= st.length + 2);
