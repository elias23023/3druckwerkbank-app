// Which island pictures ("Projektwelten") the project form offers first. Pure and without imports: the library of worlds
// (LIB in src/forms/ProjektForm.tsx) comes in as data, so this file knows no island by name. Test: node scripts/projektwelt-test.mjs
//
// A world fits a project by its kind (2 points), by each area it shares (1 each) and by words: a word of the project's name or
// tags that is also a word of the world's name (2) or of its hint (1), as in "Sensorhalter Garten" and "Garten & Outdoor"
// (at most 3 points, so words never beat the picture painted for the project's kind).
// A world painted for exactly one kind or area (`own`) gets 3 more when that kind or area is the project's, and never fills
// up the list for another project. Ties: worlds the workshop uses more often, then the library's order; among worlds that
// do not fit at all the fallback world (the form's default) leads.

export type Welt = { id: string; name: string; hint: string; types: readonly string[]; areas: readonly string[]; own?: 'type' | 'area' };
export type WeltFrage = { type: string; areas: readonly string[]; tags: readonly string[]; name: string };
export type WeltWahl = {
  /** how many suggestions (3) */ anzahl?: number;
  /** worlds that are never offered here (the two frames for an own picture) */ ohne?: readonly string[];
  /** how many projects of the workshop use a world (id -> number) */ benutzt?: Readonly<Record<string, number>>;
  /** the world that leads when nothing fits at all (the form's default) */ notfalls?: string;
};

export const WELT_ANZAHL = 3;
const WORT_PUNKTE = 3, TEIL_AB = 5;

const klein = (t: string) => t.toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss');
/** the words of a text, lower case, umlauts written out, without one-letter and two-letter scraps */
export const worte = (t: string): string[] => [...new Set(klein(t).split(/[^a-z0-9]+/).filter((w) => w.length >= 3))];
/** "Halterungen" -> "halter": the ending goes when at least five letters stay */
const stamm = (w: string) => { for (const e of ['ungen', 'ung', 'en', 'er', 'e', 'n', 's']) if (w.endsWith(e) && w.length - e.length >= TEIL_AB) return w.slice(0, -e.length); return w; };
const gleicherAnfang = (a: string, b: string) => { let i = 0; while (i < a.length && a[i] === b[i]) i += 1; return i; };
/** two words mean the same thing: equal, one (without its ending, five letters or more) is part of the other, or both begin with the same five letters ("Spulenhalter", "Spulenlager") */
export const passt = (a: string, b: string) => { if (a === b) return true; const x = stamm(a), y = stamm(b); return (x.length >= TEIL_AB && b.includes(x)) || (y.length >= TEIL_AB && a.includes(y)) || gleicherAnfang(a, b) >= TEIL_AB; };

/** how well a world fits the project; -1: painted for another kind or area, never a suggestion */
export function weltPunkte(l: Welt, p: WeltFrage): number {
  const t = !!p.type && l.types.includes(p.type), a = l.areas.filter((x) => p.areas.includes(x)).length;
  const titel = worte(l.name), bild = worte(l.hint);
  const w = Math.min(WORT_PUNKTE, worte(`${p.name} ${p.tags.join(' ')}`).reduce((n, x) => n + (titel.some((y) => passt(x, y)) ? 2 : bild.some((y) => passt(x, y)) ? 1 : 0), 0));
  const n = (t ? 2 : 0) + a + w + ((l.own === 'type' && t) || (l.own === 'area' && a > 0) ? 3 : 0);
  return n === 0 && l.own ? -1 : n;
}

/** every world that may be offered, best first (the same question always gives the same order) */
export function weltRang<T extends Welt>(lib: readonly T[], p: WeltFrage, o: WeltWahl = {}): T[] {
  const ohne = o.ohne ?? [], oft = (l: T) => o.benutzt?.[l.id] ?? 0;
  return lib.map((l, i) => ({ l, i, n: weltPunkte(l, p) })).filter((x) => !ohne.includes(x.l.id))
    .sort((x, y) => y.n - x.n || (x.n <= 0 ? Number(y.l.id === o.notfalls) - Number(x.l.id === o.notfalls) : 0) || oft(y.l) - oft(x.l) || x.i - y.i).map((x) => x.l);
}

/** the three (anzahl) worlds the form shows first */
export const weltVorschlaege = <T extends Welt>(lib: readonly T[], p: WeltFrage, o: WeltWahl = {}): T[] => weltRang(lib, p, o).slice(0, o.anzahl ?? WELT_ANZAHL);

/**
 * What the form shows: `vorn` without a tap, `rest` behind "Alle Welten zeigen" (library order).
 * `zuerst`: the world the project had when the form opened; it stands first and the suggestions follow (editing).
 * `gewaehlt`: the world chosen right now; when it is neither first nor a suggestion it is `dazu`, so the closed list still shows
 * what is chosen. While the list is open it stays at its place in `rest` (nothing moves under the finger).
 */
export function weltAuswahl<T extends Welt>(lib: readonly T[], p: WeltFrage, o: WeltWahl & { zuerst?: string; gewaehlt?: string } = {}): { vorn: T[]; rest: T[]; dazu?: T } {
  const ohne = o.ohne ?? [], darf = (l: T) => !ohne.includes(l.id);
  const erste = o.zuerst ? lib.find((l) => l.id === o.zuerst && darf(l)) : undefined;
  const vorn = [...(erste ? [erste] : []), ...weltRang(lib, p, o).filter((l) => l !== erste).slice(0, o.anzahl ?? WELT_ANZAHL)];
  const rest = lib.filter((l) => darf(l) && !vorn.includes(l));
  return { vorn, rest, dazu: o.gewaehlt ? rest.find((l) => l.id === o.gewaehlt) : undefined };
}

/** the world a new project gets when nobody chose one by hand: the best suggestion if something speaks for it, else none (the default stays) */
export function weltVorwahl<T extends Welt>(lib: readonly T[], p: WeltFrage, o: WeltWahl = {}): T | undefined {
  const l = weltRang(lib, p, o)[0];
  return l && weltPunkte(l, p) > 0 ? l : undefined;
}
