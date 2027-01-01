/**
 * What the search says about its list in words: the sentence a screen reader hears while typing, and the line that tells that the
 * list was cut. Pure, and without any import: CommandBar.tsx is in the first file, src/lib/search.ts comes late.
 */
export interface Suchstand { /** the search is loaded */ bereit: boolean; /** what was typed */ q: string; /** rows found (the offer „Aufgabe anlegen“ is none) */ treffer: number; /** hits that fit but are not shown */ mehr: number }

const weitere = (mehr: number): string => `${mehr === 1 ? '1 weiterer' : `${mehr} weitere`}: tippe genauer`;

/** "und 9 weitere: tippe genauer", or nothing while the list shows every hit. */
export const suchrest = (mehr: number): string => (mehr > 0 ? `und ${weitere(mehr)}` : '');

/** Nothing without a question (the suggestions are no hits) and before the search is there; else the number of hits, and how many more fit. */
export function suchansage({ bereit, q, treffer, mehr }: Suchstand): string {
  if (!bereit || !q.trim()) return '';
  if (treffer <= 0) return 'Nichts gefunden.';
  return `${treffer} Treffer${mehr > 0 ? `, ${weitere(mehr)}` : ''}`;
}
