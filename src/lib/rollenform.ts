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

// ---- a new spool with few taps ----
/** The twelve plain colours of the form. Each value reads back as its own word (`farbwort`), but the last: filament without a
 *  colour has no value, the drawing needs one. */
export const FARBKACHELN: readonly { wort: string; hex: string }[] = [
  { wort: 'Schwarz', hex: '#1b1c1f' }, { wort: 'Weiß', hex: '#f4f4f1' }, { wort: 'Grau', hex: '#8d9196' }, { wort: 'Rot', hex: '#cf2b2e' },
  { wort: 'Orange', hex: '#f2811d' }, { wort: 'Gelb', hex: '#f6c915' }, { wort: 'Grün', hex: '#2f9e50' }, { wort: 'Blau', hex: '#2566c4' },
  { wort: 'Violett', hex: '#7146b0' }, { wort: 'Braun', hex: '#7a4a2b' }, { wort: 'Beige', hex: '#dcc9a3' }, { wort: 'Transparent', hex: '#e9ecec' },
];
/** Further words people write for a colour; the compound ones first ("eisblau" is no plain blue). */
const FARBWORTE: readonly [string, string][] = [
  ['eisblau', '#a9d3e6'], ['himmelblau', '#6db7e8'], ['nachtblau', '#16264f'], ['marine', '#16264f'], ['petrol', '#0f6a73'], ['türkis', '#1fa9a4'], ['mint', '#9fdcc0'], ['oliv', '#6d7136'],
  ['anthrazit', '#383c41'], ['silber', '#b9bdc2'], ['kupfer', '#b06a3f'], ['bronze', '#8c6a3c'], ['gold', '#cda349'], ['bordeaux', '#6d1a2a'], ['weinrot', '#6d1a2a'], ['rosa', '#f0a5bd'], ['pink', '#e4458f'], ['magenta', '#c9298f'],
  ['lila', '#8a55c0'], ['violett', '#7146b0'], ['natur', '#e9e2d0'], ['creme', '#efe4c8'], ['elfenbein', '#efe4c8'], ['holz', '#b98a55'], ['transparent', '#e9ecec'], ['klar', '#e9ecec'],
  ['schwarz', '#1b1c1f'], ['weiß', '#f4f4f1'], ['weiss', '#f4f4f1'], ['grau', '#8d9196'], ['rot', '#cf2b2e'], ['orange', '#f2811d'], ['gelb', '#f6c915'], ['grün', '#2f9e50'], ['gruen', '#2f9e50'], ['blau', '#2566c4'], ['braun', '#7a4a2b'], ['beige', '#dcc9a3'],
  ['black', '#1b1c1f'], ['white', '#f4f4f1'], ['grey', '#8d9196'], ['gray', '#8d9196'], ['red', '#cf2b2e'], ['yellow', '#f6c915'], ['green', '#2f9e50'], ['blue', '#2566c4'], ['brown', '#7a4a2b'],
];
/** The colour value of a typed colour name: "Schwarz", "Matt Schwarz", "dunkelgrün", "Hellblau", also in "PLA Schwarz". Nothing
 *  for a name without a colour word in it. The last colour word counts ("Blau-Grün" is a green). */
export function farbeAusWort(text: string): string {
  const worte = String(text ?? '').toLowerCase().split(/[^\p{L}]+/u).filter(Boolean);
  for (const w of worte.reverse()) {
    const f = FARBWORTE.find(([x]) => w.endsWith(x)); if (!f) continue;
    const m = /^(hell|dunkel)/.exec(w); if (!m) return f[1];
    const ziel = m[1] === 'hell' ? 255 : 0, teil = m[1] === 'hell' ? 0.45 : 0.42;
    return `#${[1, 3, 5].map((i) => { const v = parseInt(f[1].slice(i, i + 2), 16); return Math.round(v + (ziel - v) * teil).toString(16).padStart(2, '0'); }).join('')}`;
  }
  return '';
}

interface Vorbild { material: string; brand: string; price?: number; initialGrams: number }
/** What the next spool probably is like: material, maker, weight and price of the one entered last. An empty workshop: PLA, 1 kg.
 *  `material`: the one that was chosen now; only a spool of the same material says what it costs, else maker and price stay empty. */
export function rollenvorschlag(spools: readonly Vorbild[], material?: string): Vorbild {
  const wort = material?.trim().toLowerCase(), l = wort === undefined ? spools[spools.length - 1] : [...spools].reverse().find((s) => s.material.trim().toLowerCase() === wort);
  if (wort !== undefined && !l) return { material: material as string, brand: '', price: undefined, initialGrams: 1000 };
  return l ? { material: l.material || 'PLA', brand: l.brand ?? '', price: l.price, initialGrams: l.initialGrams > 0 ? l.initialGrams : 1000 } : { material: 'PLA', brand: '', price: undefined, initialGrams: 1000 };
}
/** What the weight of a spool still needs before it can be saved; '' when it stands there. A field that was emptied is unknown, and
 *  the app makes up no grams: the kilo is a proposal when the form opens (`rollenvorschlag`), never a value put in behind one's back. */
export const gewichtGrund = (initialGrams: unknown): string => (Number(initialGrams) >= 1 ? '' : 'Gewicht neu fehlt');
/** Weight and rest as they are saved: the rest never above the weight and never below 0. Nothing while the weight is missing. */
export function rollengewicht(initialGrams: unknown, remainingGrams: unknown): { initialGrams: number; remainingGrams: number } | undefined {
  if (gewichtGrund(initialGrams)) return undefined;
  const initial = Number(initialGrams); return { initialGrams: initial, remainingGrams: Math.min(initial, Math.max(0, Number(remainingGrams) || 0)) };
}
/** The makers in the workshop, the most used first: the suggestions of the field "Marke". */
export function marken(spools: readonly { brand: string }[]): string[] {
  const n = new Map<string, number>(); for (const s of spools) { const b = s.brand?.trim(); if (b) n.set(b, (n.get(b) ?? 0) + 1); }
  return [...n].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'de')).map(([b]) => b);
}
/** A name that no other spool has: "PLA Schwarz", then "PLA Schwarz #2". Only for a name the app makes itself. */
export function eigenerName(name: string, spools: readonly { id: string; label: string }[], selbst?: string): string {
  const da = new Set(spools.filter((s) => s.id !== selbst).map((s) => s.label.trim().toLowerCase()));
  if (!da.has(name.toLowerCase())) return name;
  for (let i = 2; ; i += 1) if (!da.has(`${name} #${i}`.toLowerCase())) return `${name} #${i}`;
}
