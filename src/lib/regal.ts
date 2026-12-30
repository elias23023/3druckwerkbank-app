/**
 * The spool shelf: which boards it has and what stands on each (src/ui/Regal.tsx draws it, both shells). The shelf never rolls:
 * few spools stand large on one board, more of them smaller on two, many as their front faces on three or four.
 * Pure, no imports: scripts/regal-test.mjs.
 */
export type Stufe = 'gross' | 'mittel' | 'klein';
/** Up to so many spools one large board says everything (name, rest, place): no search, no filter, no second view needed. */
export const EIN_BRETT = 10;
const ZWEI_BRETTER = 22, JE_KLEIN = 20, BRETTER_KLEIN = 4;

export const regalstufe = (n: number): Stufe => (n <= EIN_BRETT ? 'gross' : n <= ZWEI_BRETTER ? 'mittel' : 'klein');
/** How many boards the desktop's shelf has for so many spools. */
export const brettzahl = (n: number): number => (n === 0 ? 0 : n <= EIN_BRETT ? 1 : n <= ZWEI_BRETTER ? 2 : Math.min(BRETTER_KLEIN, Math.ceil(n / JE_KLEIN)));

/** One material on one board; `anzahl` counts the whole group, also what stands on the next board. */
export interface Regalgruppe<T> { name: string; rollen: T[]; anzahl: number; /** the group began on the board above */ weiter?: boolean }

/**
 * Lays the groups on `zahl` boards. All boards hold about the same number of spools; where a material ends near the edge of a
 * board (at most a fifth of a board away) the next one begins on a new board instead of being cut in two.
 * `hoechstens`: never more spools on a board than this (the phone has room for four); then more boards are made.
 */
export function bretter<T>(gruppen: readonly { name: string; rollen: readonly T[] }[], zahl: number, hoechstens = Infinity): Regalgruppe<T>[][] {
  const flach = gruppen.flatMap((g) => g.rollen.map((r, i) => ({ r, g, erste: i === 0 }))), n = flach.length;
  if (!n) return [];
  const out: Regalgruppe<T>[][] = []; let ab = 0, bleiben = Math.max(1, Math.min(n, zahl));
  while (ab < n) {
    const rest = n - ab, ideal = Math.min(rest, hoechstens, Math.ceil(rest / bleiben)), spiel = Math.max(1, Math.round(ideal / 5));
    let bis = ab + ideal;
    if (bis < n) for (let d = 0; d <= spiel; d++) {   // the nearest place where a material begins
      const kurz = bis - d, lang = bis + d;
      if (kurz > ab && flach[kurz].erste) { bis = kurz; break; }
      if (lang < n && lang - ab <= hoechstens && flach[lang].erste) { bis = lang; break; }
    }
    const brett: Regalgruppe<T>[] = [];
    for (let i = ab; i < bis; i++) {
      const f = flach[i], g = brett[brett.length - 1];
      if (g && !f.erste) g.rollen.push(f.r); else brett.push({ name: f.g.name, rollen: [f.r], anzahl: f.g.rollen.length, ...(f.erste ? {} : { weiter: true }) });
    }
    out.push(brett); ab = bis; bleiben = Math.max(1, bleiben - 1);
  }
  return out;
}
