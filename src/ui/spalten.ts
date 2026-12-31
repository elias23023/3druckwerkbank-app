/*
 * One rule for a field, measured by scripts/wasser/raster.mjs in every world at 1920 x 1080 and 2000 x 993:
 *   side column   22 % wide, 3.2 % from the edge     fields of a world   about four
 *   main field    46 % wide, centred (27 %)          bottom line         10.5 %, the same for all three
 *   head of a field 17 px serif                      body 14 px, small 13 px (--g-13), never under 12 px (--g-12)
 */
/** One grid for all worlds on the fixed stage: two side columns of the same width and a main field centred under the island and the dock. */
export const SPALTE = '22%';
export const HAUPT_LINKS = '27%';
export const HAUPT_BREITE = '46%';
/** The line all fields of a world stand on: free of the dock, the same for main field and columns. */
export const UNTEN = '10.5%';
