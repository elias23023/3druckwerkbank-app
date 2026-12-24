/**
 * „Ohne Termin“: the order of the things that have no clock time (src/lib/handgriffe.ts).
 *
 * In: the open tasks without a due date and, per printer, the print that waits in front, as `auftrag` when it can be
 * checked and started, as `hindernis` when something is in its way (`hinweis` says what).
 * Out: every valid entry once, in the order to show them. The first KURZ are the short view.
 *
 * The order:
 *   1. Obstacles come before prints that are free, in the whole list.
 *   2. If there is a task, one task is among the first three.
 *   3. Inside one kind the given order stays. Only on the way into the short view an entry of a project that is
 *      not shown there yet may overtake, and never by more than two places.
 *
 * Pure: no imports, no clock, no store. Nothing is started, nothing is changed, the result holds copies.
 */
export type Griff = { art: 'hindernis' | 'aufgabe' | 'auftrag'; id: string; titel: string; hinweis: string; drucker?: string; projekt?: string };

/** How many entries the short view shows. */
export const KURZ = 3;
/** How far variety may reach into a list: an entry never jumps more than two places. */
const WEITE = 3;

/** One key per thing. A task and a print may carry the same id, so `id` alone is not a key (React keys, `weich()`). */
export const griffKey = (g: Pick<Griff, 'art' | 'id'>): string => `${g.art === 'aufgabe' ? 'aufgabe' : 'auftrag'}:${g.id}`;

const leer = (v: unknown): boolean => typeof v !== 'string' || v.trim() === '';

/** A copy with the known fields only, or undefined for what cannot be shown: no kind, no id or no title. */
function sauber(k: unknown): Griff | undefined {
  if (typeof k !== 'object' || k === null) return undefined;
  const r = k as Record<string, unknown>;
  const art = r.art;
  if ((art !== 'hindernis' && art !== 'aufgabe' && art !== 'auftrag') || leer(r.id) || leer(r.titel)) return undefined;
  const g: Griff = { art, id: r.id as string, titel: r.titel as string, hinweis: typeof r.hinweis === 'string' ? r.hinweis : '' };
  if (!leer(r.drucker)) g.drucker = r.drucker as string;
  if (!leer(r.projekt)) g.projekt = r.projekt as string;
  return g;
}

export function handgriffe(kandidaten: readonly Griff[]): Griff[] {
  // every thing once, at the place where it first appears; an obstacle replaces the free print with the same id
  const gut: Griff[] = [];
  const platz = new Map<string, number>();
  for (const k of Array.isArray(kandidaten) ? (kandidaten as readonly unknown[]) : []) {
    const g = sauber(k);
    if (!g) continue;
    const key = griffKey(g), i = platz.get(key);
    if (i === undefined) { platz.set(key, gut.length); gut.push(g); }
    else if (g.art === 'hindernis' && gut[i]?.art === 'auftrag') gut[i] = g;
  }
  const von = (art: Griff['art']): Griff[] => gut.filter((g) => g.art === art);
  const hindernisse = von('hindernis'), auftraege = von('auftrag'), aufgaben = von('aufgabe');

  const kurz: Griff[] = [];
  /** Moves the next entry of a list into the short view: the first one, or a near one whose project is not shown yet. */
  const nimm = (liste: Griff[]): void => {
    const gezeigt = new Set(kurz.map((g) => g.projekt));
    const neu = liste.slice(0, WEITE).findIndex((g) => !g.projekt || !gezeigt.has(g.projekt));
    kurz.push(...liste.splice(Math.max(neu, 0), 1));
  };
  // with a task around, the prints get two places and the third is the task's; a place nobody needs goes to the tasks
  const drucke = aufgaben.length ? KURZ - 1 : KURZ;
  while (kurz.length < drucke && hindernisse.length) nimm(hindernisse);
  while (kurz.length < drucke && auftraege.length) nimm(auftraege);
  while (kurz.length < KURZ && aufgaben.length) nimm(aufgaben);
  return [...kurz, ...hindernisse, ...auftraege, ...aufgaben];
}
