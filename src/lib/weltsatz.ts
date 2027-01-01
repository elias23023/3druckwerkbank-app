/**
 * The line under the name of a world: a fact of today instead of a slogan (Runde 5). Material, Wetter and Heute reckon theirs in
 * their own files. Pure, only types (scripts/weltsatz-test.mjs).
 */
import type { Project } from '../types';

type Kern = Pick<Project, 'stage' | 'progress' | 'archivedAt' | 'deletedAt' | 'isTemplate'>;
const ZAHL = ['kein', 'eins', 'zwei', 'drei', 'vier', 'fünf', 'sechs', 'sieben', 'acht', 'neun', 'zehn', 'elf', 'zwölf'];
const zahl = (n: number) => ZAHL[n] ?? String(n), gross = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
/** From here on a project counts as nearly done. */
export const FAST_FERTIG = 80;

/** Projekte: "Drei in Arbeit, eins fast fertig." */
export function projekteSatz(projects: readonly Kern[]): string {
  const da = projects.filter((p) => !p.archivedAt && !p.deletedAt && !p.isTemplate);
  if (!da.length) return 'Hier wächst, was du baust. Eine Idee reicht für den Anfang.';
  // ("in Arbeit" as on the sign of the island and in the filter: neither an idea nor only planned)
  const ideen = da.filter((p) => p.stage === 'Idee').length, geplant = da.filter((p) => p.stage === 'Planung').length, baut = da.filter((p) => p.stage !== 'Idee' && p.stage !== 'Planung');
  const fertig = baut.filter((p) => p.progress >= 100).length, fast = baut.filter((p) => p.progress >= FAST_FERTIG && p.progress < 100).length;
  // (an idea is not planned yet: the two are named apart, as the stations on the same page call them)
  const ruht = geplant ? `${zahl(geplant)} geplant${ideen ? `, ${ideen === 1 ? 'eine Idee' : `${zahl(ideen)} Ideen`}` : ''}` : ideen === 1 ? 'eine Idee wartet' : ideen ? `${zahl(ideen)} Ideen warten` : '';
  if (!baut.length) return `${gross(ruht)}.`;
  const zweiter = fertig ? `${zahl(fertig)} ${fertig === 1 ? 'ist' : 'sind'} fertig` : fast ? `${zahl(fast)} fast fertig` : ruht;
  return `${gross(zahl(baut.length))} in Arbeit${zweiter ? `, ${zweiter}` : ''}.`;
}

/**
 * The second half of "… fertig, …": how many of them in this year. While this year has none yet, it tells of the year before instead
 * of "noch keins": on 1 January the archive is as full as the day before. The head of the Archiv and the search say the same;
 * `wort` writes the number (the head in words, the search in figures). `archiviert`: when each finished project was closed.
 */
export function fertigWann(archiviert: readonly string[], now: Date, wort: (n: number) => string = zahl): string {
  const im = (j: number) => archiviert.filter((a) => new Date(a).getFullYear() === j).length, heuer = im(now.getFullYear()), n = heuer || im(now.getFullYear() - 1);
  if (!n) return 'in diesem Jahr noch keins';
  const wann = heuer ? 'in diesem Jahr' : 'im letzten Jahr';
  return n < archiviert.length ? `${wort(n)} davon ${wann}` : n === 1 ? wann : `alle ${wann}`;
}

/** Archiv: "Zwölf Projekte fertig, sieben davon in diesem Jahr." */
export function archivSatz(projects: readonly Kern[], now: Date): string {
  const weg = projects.filter((p) => p.archivedAt && !p.deletedAt);
  if (!weg.length) return 'Was fertig wird, bekommt hier seinen Platz.';
  const alle = weg.length === 1 ? 'Ein Projekt fertig' : `${gross(zahl(weg.length))} Projekte fertig`;
  return `${alle}, ${fertigWann(weg.map((p) => p.archivedAt!), now)}.`;
}
