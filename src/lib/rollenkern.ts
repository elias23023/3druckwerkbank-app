/**
 * The few reckonings about spools that the start of the app needs (src/store.ts, the signs of the islands:
 * src/lib/inselstand.ts), in a file of their own with no imports: so the main script does not carry the spool form's and the
 * spool search's reckoning (src/lib/rollenform.ts, src/lib/rollensuche.ts). Those files hand the names on, so everything else
 * imports them from there as before. Checked where they were: scripts/rollenform-test.mjs, scripts/rollensuche-test.mjs.
 */

/**
 * (Runde 3) What a print keeps of its spool when the spool is deleted: the material and, where the spool had a price, the price
 * per kilogram. So a finished print still says what it was printed with, and its material cost stays the number it was.
 */
export function druckFilament(sp: { material: string; price?: number; initialGrams: number }): { material: string; eurPerKg?: number } {
  const kg = (Number(sp.initialGrams) > 0 ? Number(sp.initialGrams) : 1000) / 1000;
  return { material: sp.material, ...(typeof sp.price === 'number' && Number.isFinite(sp.price) && sp.price >= 0 ? { eurPerKg: Math.round((sp.price / kg) * 10000) / 10000 } : {}) };
}
export const rolleLeer = (restGramm: number | undefined) => !((Number(restGramm) || 0) >= 0.5);

/** Spools that still stand in the shelf: everything that was not put away as used up. */
export const imRegal = <T extends { emptiedAt?: string }>(spools: readonly T[]): T[] => spools.filter((s) => !s.emptiedAt);
/** The quiet sign of the Material island and the tile on the phone: the spools in the shelf ("1 Rolle", "9 Rollen"); nothing without one. */
export const rollenschild = (spools: readonly { emptiedAt?: string }[]): string | undefined => { const n = imRegal(spools).length; return n ? `${n} ${n === 1 ? 'Rolle' : 'Rollen'}` : undefined; };
