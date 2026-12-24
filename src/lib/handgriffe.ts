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
 *   3. Inside one kind the given order stays, in the short view too. Variety only decides who gets into the short
 *      view: an entry whose project is not among the chosen ones of its own kind (or that has no project) may pass
 *      at most two others. A task is never pushed out because a print of its project is shown.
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
  // Nur bei Platzmangel entscheidet die Projektvielfalt mit. Die wichtigste
  // Aufgabe bleibt vorn, auch wenn zu ihrem Projekt schon ein Druck ansteht.
  const nimm = (liste: Griff[], bis: number) => {
    const auswahl: Griff[] = [];
    while (liste.length && kurz.length + auswahl.length < bis) {
      const neu = liste.slice(0, WEITE).findIndex(g => !g.projekt || auswahl.every(w => w.projekt !== g.projekt));
      auswahl.push(...liste.splice(Math.max(neu, 0), 1));
    }
    const rang = (g: Griff) => platz.get(griffKey(g))!;
    kurz.push(...auswahl.sort((a, b) => rang(a) - rang(b)));
  };
  const drucke = aufgaben.length ? KURZ - 1 : KURZ;
  nimm(hindernisse, drucke);
  nimm(auftraege, drucke);
  nimm(aufgaben, KURZ);
  return [...kurz, ...hindernisse, ...auftraege, ...aufgaben];
}
