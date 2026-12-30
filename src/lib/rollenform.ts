/**
 * Small reckonings of the spool form (src/forms/SpuleForm.tsx): which drying profiles belong to a material, and the name a
 * spool gets when the field is left empty. No imports (the list of profiles is handed in): scripts/rollenform-test.mjs loads
 * this file as it is.
 */

/** The family of a material or of a profile name: its first word in capitals ("PETG-CF" and "PETG HF" are PETG, "PLA+" is PLA). */
export function materialfamilie(name: string): string {
  return (String(name ?? '').trim().toUpperCase().match(/^[A-Z0-9]+/) ?? [''])[0];
}

/**
 * The drying profiles that fit a material, the best one first: a profile with exactly the material's name, then the others of
 * its family in their own order. Nothing fits (ABS, ASA, PA, PC with today's list): an empty list. The form then offers no
 * profile at all - never one of another material, and no values of our own.
 */
export function trockenprofile<T extends { name: string }>(material: string, alle: readonly T[]): T[] {
  const fam = materialfamilie(material); if (!fam) return [];
  const genau = String(material).trim().toUpperCase();
  const passt = alle.filter((p) => materialfamilie(p.name) === fam);
  return [...passt.filter((p) => p.name.trim().toUpperCase() === genau), ...passt.filter((p) => p.name.trim().toUpperCase() !== genau)];
}

/** A plain German word for a colour value ("#4a90d9" is "Blau"); nothing for a value that is no colour. Coarse on purpose. */
export function farbwort(hex: string): string {
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(String(hex ?? '').trim()); if (!m) return '';
  const h6 = m[1].length === 3 ? m[1].replace(/./g, '$&$&') : m[1];
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(h6.slice(i, i + 2), 16) / 255);
  const max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2, d = max - min;
  const s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));
  if (l < 0.13) return 'Schwarz';
  if (l > 0.93 || (s < 0.12 && l > 0.85)) return 'Weiß';
  if (s < 0.12) return 'Grau';
  const hue = (60 * (max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4) + 360) % 360;
  if (hue >= 20 && hue < 65 && s < 0.55 && l > 0.68) return 'Beige';
  if (hue < 15 || hue >= 345) return 'Rot';
  if (hue < 40) return l < 0.4 ? 'Braun' : 'Orange';
  if (hue < 68) return 'Gelb';
  if (hue < 165) return 'Grün';
  if (hue < 195) return 'Türkis';
  if (hue < 255) return 'Blau';
  if (hue < 290) return 'Violett';
  return 'Pink';
}

/**
 * The name of a spool whose "Bezeichnung" was left empty: material and colour ("PLA Blau"). The typed colour name wins over
 * the word for the colour value; a colour name that already starts with the material ("PETG HF Yellow") stands alone.
 */
export function rollenname(material: string, colorName: string, colorHex: string): string {
  const mat = String(material ?? '').trim(), farbe = String(colorName ?? '').trim() || farbwort(colorHex);
  if (farbe && mat && farbe.toUpperCase().startsWith(mat.toUpperCase()) && !/^\p{L}/u.test(farbe.slice(mat.length))) return farbe; // "Platin" does not name PLA
  return [mat, farbe].filter(Boolean).join(' ') || 'Rolle';
}

/**
 * (Runde 3) Booking by hand reckons with the grams the sheet SHOWS (whole grams): a rest of 89,5 g reads "90 g", so 90 can be
 * booked (the store stops at 0), and a rest below half a gram is an empty spool (`rolleLeer`: what the sheet and the offer
 * "Als aufgebraucht ablegen" ask after a booking, read from the store, so a booking that was stopped offers nothing).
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
export function buchungsstand(restGramm: number | undefined, eingabe: number | undefined): { rest: number; zuViel: boolean; buchbar: boolean } {
  const rest = Math.round(Math.max(0, Number(restGramm) || 0));
  const zuViel = eingabe !== undefined && Math.round(eingabe) > rest;
  return { rest, zuViel, buchbar: eingabe !== undefined && eingabe > 0 && rest > 0 && !zuViel };
}
