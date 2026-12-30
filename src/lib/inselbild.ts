// Which file an island fetches (Runde 3, T6 and T7). Pure: no DOM, no React. Test: node scripts/inselbild-test.mjs
// (it also checks that every width named here exists under public/img).
//
// Until 30.12. the browser chose from a srcset with a `sizes` guess, and only for the main islands; a library island got one
// fixed file by its size class. So the featured project fetched 2048 px for 1 152 (682 kB), its neighbours 640 px for 258,
// and the five small islands of the Start 640 px for 345 to 390 (DPR 1) or 1254 px for 750 to 780 (DPR 2), because there
// was no file in between. Now the island reckons its own width in device pixels and takes the smallest file that fills it.

/** The six main islands: day and night picture exist in all of these widths (420 and 840 since Runde 3, scripts/optimize-island.mjs). */
export const BREITEN_HAUPT: readonly number[] = [256, 420, 640, 840, 1254, 2048];
/** Every library island: day and night picture. */
export const BREITEN: readonly number[] = [256, 640, 1254];
export const HAUPTINSELN: ReadonlySet<string> = new Set(['heute', 'projekte', 'druck', 'material', 'wetter', 'archiv']);
/** Library islands whose DAY picture also exists as -2048 (source of 1700 px and more; their night pictures end at 1254). */
export const MIT_2048: ReadonlySet<string> = new Set([
  'art-gehaeuse', 'art-halterung', 'art-organizer', 'art-reparatur',
  'bereich-garten', 'bereich-haushalt', 'bereich-smarthome', 'bereich-technik', 'bereich-werkstatt',
  'druckhuette', 'garten-ring', 'labor', 'metall', 'pavillon', 'pergola', 'projekt-garten', 'rahmen', 'staffelei',
]);

/** The widths in which an island's picture exists, smallest first. */
export function inselbreiten(id: string, nacht: boolean): readonly number[] {
  if (HAUPTINSELN.has(id)) return BREITEN_HAUPT;
  return !nacht && MIT_2048.has(id) ? [...BREITEN, 2048] : BREITEN;
}

/** How much smaller than the island a file may be on a plain screen: 9 % (not to be seen; a neighbour in the row is 281 px wide at 1920 x 1080 and keeps its 256 px file). */
export const KNAPP = 0.91;

/** The file width for an island that is `px` device pixels wide: the smallest allowed width that fills it, else the largest.
 *  `scharf` (a screen with DPR 1.5 and more): between two files the smaller one is taken up to their geometric mean, the
 *  rule browsers use for a srcset on such screens (the next file up is two to three times as heavy, the difference hard to see).
 *  `min`/`max`: the owner's choice „fein“ / „sparsam“ (src/lib/geraetegrafik.ts); if they leave nothing, the nearest width. */
export function inselbreite(px: number, breiten: readonly number[], o: { min?: number; max?: number; scharf?: boolean } = {}): number {
  const min = o.min ?? 0, max = o.max ?? Infinity;
  let ok = breiten.filter((w) => w >= min && w <= max);
  if (!ok.length) { const ziel = max < Infinity ? max : min; ok = [breiten.reduce((a, b) => (Math.abs(b - ziel) < Math.abs(a - ziel) ? b : a))]; }
  const need = Number.isFinite(px) && px > 0 ? px : 0;
  const i = ok.findIndex((w) => w >= need * (o.scharf ? 1 : KNAPP));
  if (i < 0) return ok[ok.length - 1];
  return o.scharf && i > 0 && need < Math.sqrt(ok[i - 1] * ok[i]) ? ok[i - 1] : ok[i];
}
