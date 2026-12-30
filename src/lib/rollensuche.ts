/**
 * Finding a spool among 30 and 100 (Runde 3, Material): the search over everything a spool says, the marks "Wenig" and "Leer",
 * the colours that are there, the order of the list, the groups of the spool wall, and the short lists of "Fehlmengen & Einkauf".
 * Pure reckoning with no imports (the threshold "fast leer" and the colour word are handed in): scripts/rollensuche-test.mjs
 * loads this file as it is.
 */

export interface Rolle {
  id: string; label: string; material: string; brand: string; colorName: string; colorHex: string;
  initialGrams: number; remainingGrams: number; reservedGrams: number; location: string; notes?: string; emptiedAt?: string;
}
export type Rollenzustand = 'leer' | 'wenig' | 'gut';
export type Rollenordnung = 'material' | 'label' | 'avail';
export type Marke = 'wenig' | 'leer';

const falte = (s: string) => String(s ?? '').toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss');

/** Grams nobody has reserved. */
export const freiGramm = (s: Pick<Rolle, 'remainingGrams' | 'reservedGrams'>) => Math.max(0, s.remainingGrams - s.reservedGrams);

/** Spools that still stand in the shelf: everything that was not put away as used up. */
export const imRegal = <T extends { emptiedAt?: string }>(spools: readonly T[]): T[] => spools.filter((s) => !s.emptiedAt);
export const aufgebraucht = <T extends { emptiedAt?: string }>(spools: readonly T[]): T[] => spools.filter((s) => !!s.emptiedAt);
/**
 * (Runde 3) What a select offers for NEW work (a print, a need, a slot): the spools in the shelf. A used-up spool that is already
 * chosen there stays in the list, so the field still names it (history stays true); `rollenwahlname` marks it.
 */
export const waehlbar = <T extends { id: string; emptiedAt?: string }>(spools: readonly T[], gewaehlt?: string): T[] => spools.filter((s) => !s.emptiedAt || s.id === gewaehlt);
export const rollenwahlname = (s: { label: string; emptiedAt?: string }) => (s.emptiedAt ? `${s.label} (aufgebraucht)` : s.label);
/** The quiet sign of the Material island and the tile on the phone: the spools in the shelf ("1 Rolle", "9 Rollen"); nothing without one. */
export const rollenschild = (spools: readonly { emptiedAt?: string }[]): string | undefined => { const n = imRegal(spools).length; return n ? `${n} ${n === 1 ? 'Rolle' : 'Rollen'}` : undefined; };

/** Empty (nothing on it), low (less free than the threshold) or good. One threshold for the whole app: FAST_LEER_G (src/lib/tagwerk.ts). */
export function rollenzustand(s: Pick<Rolle, 'remainingGrams' | 'reservedGrams'>, grenze: number): Rollenzustand {
  return !(s.remainingGrams >= 0.5) ? 'leer' : freiGramm(s) < grenze ? 'wenig' : 'gut';   // (below half a gram the sheet reads "0 g" and calls the spool empty: src/lib/rollenform.ts)
}

export interface Suchrahmen {
  /** below so many free grams a spool is "wenig" */
  grenze: number;
  /** ids of the spools that dry right now */
  trocknet?: ReadonlySet<string>;
  /** a plain word for a colour value (farbwort, src/lib/rollenform.ts) */
  farbwort?: (hex: string) => string;
}

/** Everything a spool can be found by, folded: its own words and the words of its state. */
export function suchtext(s: Rolle, r: Suchrahmen): string {
  const z = rollenzustand(s, r.grenze);
  return falte([
    s.label, s.material, s.brand, s.colorName, r.farbwort?.(s.colorHex) ?? '', s.location, s.notes ?? '',
    z === 'leer' ? 'leer' : z === 'wenig' ? 'wenig knapp' : '', s.reservedGrams > 0 ? 'reserviert' : '',
    r.trocknet?.has(s.id) ? 'trockner trocknet' : '', s.emptiedAt ? 'aufgebraucht' : '',
  ].join(' '));
}

const woerter = (text: string) => text.split(/[^a-z0-9]+/).filter(Boolean);

/**
 * The search. Every word of the question must be found. A long word (4 letters and more) may stand anywhere ("schwar" finds
 * "Tiefschwarz"). A short one (up to 3) must be a whole word: "PA" is the material PA and not the "pa" in "Transparent".
 * While nothing in the list has the short word as a whole one, it counts as the beginning of a word, so the list does not
 * fall empty on the way to "Schwarz".
 */
export function rollensuche<T extends Rolle>(spools: readonly T[], frage: string, r: Suchrahmen): T[] {
  const teile = woerter(falte(frage)); if (!teile.length) return [...spools];
  const texte = spools.map((s) => { const t = suchtext(s, r); return { t, w: woerter(t) }; });
  let passt = spools.map(() => true);
  for (const teil of teile) {
    let hier: boolean[];
    if (teil.length > 3) hier = texte.map((x) => x.t.includes(teil));
    else { hier = texte.map((x) => x.w.includes(teil)); if (!hier.some(Boolean)) hier = texte.map((x) => x.w.some((w) => w.startsWith(teil))); }
    passt = passt.map((p, i) => p && hier[i]);
  }
  return spools.filter((_, i) => passt[i]);
}

/** The marks "Wenig" and "Leer": none chosen shows everything, both chosen shows what is either. */
export function nachMarken<T extends Rolle>(spools: readonly T[], marken: readonly Marke[], grenze: number): T[] {
  if (!marken.length) return [...spools];
  return spools.filter((s) => { const z = rollenzustand(s, grenze); return (z === 'wenig' && marken.includes('wenig')) || (z === 'leer' && marken.includes('leer')); });
}

/** The colours that are there, each coarse word once with one steady value for the dot and its count, in the order of the rainbow. */
const FARBTOPF: Record<string, string> = { Schwarz: '#1c1c20', Grau: '#8a8f96', 'Weiß': '#f4f4f0', Beige: '#dfd1a7', Braun: '#7a5230', Rot: '#d0342c', Orange: '#f08a24', Gelb: '#f2d12e', 'Grün': '#2f9a4a', 'Türkis': '#1fa7a0', Blau: '#2a5fc4', Violett: '#7a48b8', Pink: '#e86aa6' };
const FARBFOLGE = Object.keys(FARBTOPF);
export function farbtoepfe(spools: readonly Rolle[], farbwort: (hex: string) => string): { wort: string; hex: string; n: number }[] {
  const map = new Map<string, { wort: string; hex: string; n: number }>();
  for (const s of spools) { const wort = farbwort(s.colorHex); if (!wort) continue; const e = map.get(wort); if (e) e.n += 1; else map.set(wort, { wort, hex: FARBTOPF[wort] ?? s.colorHex, n: 1 }); }
  const platz = (w: string) => { const i = FARBFOLGE.indexOf(w); return i < 0 ? FARBFOLGE.length : i; };
  return [...map.values()].sort((a, b) => platz(a.wort) - platz(b.wort) || a.wort.localeCompare(b.wort));
}

/** The order of the list. "avail": what runs out first stands on top (empty, then the least free grams). */
export function rollenordnung<T extends Rolle>(spools: readonly T[], sort: Rollenordnung): T[] {
  return [...spools].sort((a, b) => {
    if (sort === 'avail') return freiGramm(a) - freiGramm(b) || a.remainingGrams - b.remainingGrams || a.label.localeCompare(b.label);
    if (sort === 'label') return a.label.localeCompare(b.label);
    return a.material.localeCompare(b.material) || a.label.localeCompare(b.label);
  });
}

/** The groups of the wall: by material when the list is sorted by material, otherwise one group without a name. */
export function wandgruppen<T extends Rolle>(liste: readonly T[], sort: Rollenordnung): { name: string; rollen: T[] }[] {
  if (sort !== 'material') return liste.length ? [{ name: '', rollen: [...liste] }] : [];
  const gruppen: { name: string; rollen: T[] }[] = [];
  for (const s of liste) { const g = gruppen[gruppen.length - 1]; if (g && g.name === s.material) g.rollen.push(s); else gruppen.push({ name: s.material, rollen: [s] }); }
  return gruppen;
}

/**
 * What "Fehlmengen & Einkauf" says about spools that run low: at most `hoechstens` rows, the lowest first, the count of the
 * rest, and the empty spools as a number only (an empty spool is not "wenig 0 g").
 */
export function knappe<T extends Rolle>(spools: readonly T[], grenze: number, hoechstens = 3): { zeilen: T[]; weitere: number; leer: number } {
  const wenig = rollenordnung(spools.filter((s) => rollenzustand(s, grenze) === 'wenig'), 'avail');
  return { zeilen: wenig.slice(0, hoechstens), weitere: Math.max(0, wenig.length - hoechstens), leer: spools.filter((s) => rollenzustand(s, grenze) === 'leer').length };
}

/** How far a drying has come (0..1) and how many minutes are left; `bis` is the end, `von` the start. */
export function trockenstand(von: string, bis: string, jetzt: number): { anteil: number; restMin: number } {
  const a = Date.parse(von), b = Date.parse(bis);
  if (!Number.isFinite(b)) return { anteil: 0, restMin: 0 };
  const restMin = Math.max(0, Math.ceil((b - jetzt) / 60_000));
  const dauer = Number.isFinite(a) && b > a ? b - a : 0;
  return { anteil: dauer ? Math.min(1, Math.max(0, (jetzt - a) / dauer)) : restMin ? 0 : 1, restMin };
}

/** A colour for a material in the donut: the known families keep theirs, every other name gets its own steady hue. */
const MATERIALFARBE: Record<string, string> = { PLA: '#4ccf7a', PETG: '#ffbd6b', ABS: '#7cc6ff', TPU: '#ff6b6b', ASA: '#c59bff', PA: '#9fd4ff', PC: '#dfe9ff' };
export function materialfarbe(name: string): string {
  const n = String(name ?? '').trim().toUpperCase(); if (MATERIALFARBE[n]) return MATERIALFARBE[n];
  let h = 0; for (const c of n) h = (h * 31 + c.charCodeAt(0)) % 360;
  return `hsl(${h} 62% 68%)`;
}

/** A print as the life of a spool needs it (PrintJob, src/types.ts). */
export interface Lebensdruck { id: string; spoolId?: string; projectId?: string; name: string; status: string; result?: string; gramsUsed?: number; gramsPlanned: number; finishedAt?: string; startedAt?: string }
/**
 * The life of a spool told by its prints: every booked print that drew from it, the newest first, what they took together,
 * and for how many prints like the last good one the free rest still lasts (undefined without such a print).
 */
export function rollenleben<T extends Lebensdruck>(spool: Pick<Rolle, 'id' | 'remainingGrams' | 'reservedGrams'>, prints: readonly T[]): { drucke: T[]; summe: number; letzter?: number; reicht?: number } {
  const zeit = (p: Lebensdruck) => Date.parse(p.finishedAt ?? p.startedAt ?? '') || 0;
  const drucke = prints.filter((p) => p.spoolId === spool.id && (p.gramsUsed ?? 0) > 0 && p.status !== 'wartend' && p.status !== 'geplant' && p.status !== 'läuft').sort((a, b) => zeit(b) - zeit(a));
  const summe = drucke.reduce((a, p) => a + (p.gramsUsed ?? 0), 0);
  const gut = drucke.find((p) => p.status === 'fertig' && p.result !== 'fehldruck');
  const letzter = gut?.gramsUsed;
  return { drucke, summe, letzter, reicht: letzter ? Math.floor(freiGramm(spool) / letzter) : undefined };
}
