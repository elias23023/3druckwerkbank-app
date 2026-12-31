import type { Project } from '../types';
import type { Aufgabenzeile } from './heuteplan';
import type { Platz } from './werkbank';

/** What only the phone reckons (src/mobile). Pure, only types: scripts/handy-test.mjs. */

/** The rows „Aufgaben“ shows before "n weitere": what is late, today's, and what has no date; what is planned for a later day waits
 *  behind the tap, and so does everything after `max` rows. One hidden row is not worth a button, it is shown. */
export const AUFGABEN_ZEILEN = 6;
export function aufgabenSicht(zeilen: readonly Aufgabenzeile[], alle: boolean, max = AUFGABEN_ZEILEN): { zeigen: Aufgabenzeile[]; rest: number; /** all hidden rows have a later day: the button says so */ spaeter: boolean } {
  if (alle) return { zeigen: [...zeilen], rest: 0, spaeter: false };
  const dran = zeilen.filter((z) => z.lage !== 'spaeter');
  const zeigen = dran.length <= max + 1 ? dran : dran.slice(0, max), rest = zeilen.length - zeigen.length;
  if (rest === 1 && zeigen.length <= max) return { zeigen: [...zeilen], rest: 0, spaeter: false };
  return { zeigen, rest, spaeter: rest > 0 && zeigen.length === dran.length };
}

/** A finger on a row of a task: to the right = done, to the left = tomorrow. It counts from a third of the row on, or a shorter
 *  quick flick; the slope keeps rolling the page apart from it. `v`: px per ms at the end. */
export const WISCH_AB = 12;
export type Wisch = 'erledigt' | 'morgen';
/** Is this movement a swipe at all? Sideways, clearly more than up or down. */
export const wischt = (dx: number, dy: number): boolean => Math.abs(dx) >= WISCH_AB && Math.abs(dx) > 1.6 * Math.abs(dy);
export function wischZiel(dx: number, breite: number, v: number, darfMorgen: boolean): Wisch | null {
  const weit = Math.abs(dx) >= Math.min(130, breite * .34), schnell = Math.abs(dx) >= 48 && Math.abs(v) >= .5 && Math.sign(v) === Math.sign(dx);
  if (!weit && !schnell) return null;
  return dx > 0 ? 'erledigt' : darfMorgen ? 'morgen' : null;
}

/** The list of projects on the phone: what needs the person or runs first, then the stopped ones, the favourites, then the usual order. */
export function dringendZuerst<P extends Pick<Project, 'id' | 'favorite'>>(list: readonly P[], art: (p: P) => 'ergebnis' | 'druckt' | 'blockiert' | 'station'): P[] {
  const rang = { ergebnis: 0, druckt: 1, blockiert: 2, station: 4 } as const;
  return list.map((p, i) => { const r = rang[art(p)]; return { p, i, r: r === 4 && p.favorite ? 3 : r }; }).sort((a, b) => a.r - b.r || a.i - b.i).map((x) => x.p);
}

/** What the tile „3D-Druck“ on the page „Mehr“ says, from the bench (src/lib/werkbank.ts): the one thing that matters most. */
export function druckKurz(plaetze: readonly Pick<Platz, 'tat' | 'pct' | 'ton' | 'stand' | 'primary'>[]): { text: string; warn?: boolean } {
  if (!plaetze.length) return { text: 'Noch kein Drucker' };
  const offen = plaetze.filter((p) => p.tat === 'buchen').length;
  if (offen) return { text: offen === 1 ? 'Ergebnis buchen' : `${offen} Ergebnisse buchen`, warn: true };
  const lauf = plaetze.filter((p) => p.ton === 'lauf');
  if (lauf.length > 1) return { text: `${lauf.length} Drucke laufen` };
  if (lauf.length) return { text: [`${lauf[0].pct ?? 0} %`, lauf[0].stand.split(' · ')[0]].filter(Boolean).join(', ') };
  if (plaetze.some((p) => p.tat === 'start' && p.primary)) return { text: 'Bereit zum Start' };
  return { text: plaetze.length === 1 ? 'Ein Drucker, frei' : `${plaetze.length} Drucker, frei` };
}
