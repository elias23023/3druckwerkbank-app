/**
 * "Mein Jahr 2026": what the picture of a year shows and where it stands (drawn by src/ui/Jahresbild.tsx). Pure reckoning, no
 * canvas and no store, so the arrangement can be checked for every number of pieces (scripts/jahresbild-test.mjs).
 */
import type { ArchiveReport, Project } from '../types';
import type { Chapter } from './jahrbuch';

/** Portrait 4:5, the shape every messenger shows whole. */
export const BILD = { w: 2160, h: 2700 } as const;
/** At most this many pieces; a longer year names the rest in words. */
export const HOECHSTENS = 9;
/** The rows, back to front: the pieces hover over the clouds like the islands of the start page. */
const REIHEN: Record<number, number[]> = { 1: [1], 2: [2], 3: [1, 2], 4: [2, 2], 5: [2, 3], 6: [3, 3], 7: [2, 3, 2], 8: [3, 2, 3], 9: [3, 3, 3] };
/** The field of the pieces between the title and the numbers. */
const FELD = { x: 90, y: 590, w: BILD.w - 180, h: 1530 };

export interface Platz { /** middle of the picture */ x: number; y: number; /** the box the picture fits into */ w: number; h: number; /** middle of the first line of its name */ name: number; /** width a name may take */ nameW: number }

export function plaetzeImBild(anzahl: number): Platz[] {
  const n = Math.min(HOECHSTENS, Math.max(0, Math.floor(anzahl))); if (!n) return [];
  const reihen = REIHEN[n], hoch = FELD.h / reihen.length, out: Platz[] = [];
  reihen.forEach((k, r) => {
    const breit = FELD.w / k, w = Math.min(breit * .84, 1240), h = Math.min(hoch - 135, w * .86);
    for (let i = 0; i < k; i++) {
      const oben = FELD.y + r * hoch + (hoch - h - 120) / 2;
      out.push({ x: FELD.x + breit * (i + .5), y: oben + h / 2, w, h, name: oben + h + 56, nameW: breit - 50 });
    }
  });
  return out;
}

const jahrVon = (iso?: string) => { const d = new Date(iso ?? ''); return Number.isFinite(d.getTime()) ? d.getFullYear() : undefined; };
/** The year has something to show: a piece or a number. (A milestone or a lesson alone makes a year of the book, but no picture.) */
export const zeigbar = (b: Pick<Chapter, 'started' | 'archived' | 'prints'>) => b.started + b.archived + b.prints > 0;
/** The pieces of the year in the order they were finished. Too many: favourites first, then the newest. Nothing finished yet: the ideas that began.
 *  A piece kept as a template is a piece like the others, as in the numbers under the picture (yearbook, src/lib/jahrbuch.ts). */
export function werkeDesJahres(projects: readonly Project[], jahr: number): { werke: Project[]; weitere: number; begonnen: boolean } {
  const da = projects.filter((p) => !p.deletedAt);
  let alle = da.filter((p) => jahrVon(p.archivedAt) === jahr); const begonnen = !alle.length;
  if (begonnen) alle = da.filter((p) => jahrVon(p.createdAt) === jahr);
  const zeit = (p: Project) => Date.parse((begonnen ? p.createdAt : p.archivedAt) ?? '') || 0;
  const wahl = alle.length > HOECHSTENS ? [...alle].sort((a, b) => Number(!!b.favorite) - Number(!!a.favorite) || zeit(b) - zeit(a)).slice(0, HOECHSTENS) : alle;
  return { werke: [...wahl].sort((a, b) => zeit(a) - zeit(b)), weitere: alle.length - wahl.length, begonnen };
}

/** The numbers under the pieces, only the ones that say something. */
export function jahreszahlen(b: Pick<Chapter, 'started' | 'archived' | 'prints' | 'grams' | 'hours'>, num: (n: number, digits?: number) => string): { wert: string; wort: string }[] {
  const out: { wert: string; wort: string }[] = [];
  if (b.archived) out.push({ wert: num(b.archived), wort: b.archived === 1 ? 'Projekt fertig' : 'Projekte fertig' });
  else if (b.started) out.push({ wert: num(b.started), wort: b.started === 1 ? 'Projekt begonnen' : 'Projekte begonnen' });
  if (b.prints) out.push({ wert: num(b.prints), wort: b.prints === 1 ? 'Druck' : 'Drucke' });
  if (b.hours >= 1) out.push({ wert: num(Math.round(b.hours)), wort: Math.round(b.hours) === 1 ? 'Druckstunde' : 'Druckstunden' });
  if (b.grams >= 1) out.push(b.grams >= 1000 ? { wert: num(b.grams / 1000, 1), wort: 'kg Filament' } : { wert: num(Math.round(b.grams)), wort: 'g Filament' });
  return out;
}

/** One sentence the year taught: from a favourite first, then from the newest piece; short enough for one line of handwriting. */
export function lehreDesJahres(werke: readonly Project[], berichte: ReadonlyMap<string, Pick<ArchiveReport, 'lessons'>>): string | undefined {
  const reihe = [...werke].reverse().sort((a, b) => Number(!!b.favorite) - Number(!!a.favorite));
  for (const p of reihe) for (const l of [...(berichte.get(p.id)?.lessons ?? []), ...(p.experiences ?? [])]) { const t = typeof l === 'string' ? l.trim() : ''; if (t.length > 3 && t.length <= 64) return t; }
  return undefined;
}
