import type { WorldId } from '../types';

// Only these five choices can survive sign-out. No names, photos, project IDs or settings object.
export const lichtfarben = ['natur', 'rose', 'salbei'] as const;
export const blattseiten = ['auto', 'spruch', 'tagwerk'] as const;
export const ziele = ['heute', 'projekte', 'druck', 'material', 'wetter', 'archiv'] as const satisfies readonly WorldId[];
export const plaetze = ['1', '2', '3'] as const;
export type Platz = typeof plaetze[number];
export type Blattwahl = typeof blattseiten[number];
export type Designprofil = {
  glas: 'system' | 'fluss' | 'kontrast';
  bilder: 'auto' | 'sparsam' | 'fein';
  licht: typeof lichtfarben[number];
  blatt: Blattwahl;
  insel: WorldId;
};

function erlaubt<T extends string>(wahl: string, werte: readonly T[]): wahl is T {
  return werte.some(w => w === wahl);
}

export function profilcode(p: Designprofil) {
  return [p.glas, p.bilder, p.licht, p.blatt, p.insel].join('/');
}

export function profilLesen(wert: string | null): Designprofil | null {
  if (!wert || wert.length > 48) return null;
  const teile = wert.split('/');
  if (teile.length !== 5) return null;
  const [glas, bilder, licht, blatt, insel] = teile;
  if (!erlaubt(glas, ['system', 'fluss', 'kontrast']) || !erlaubt(bilder, ['auto', 'sparsam', 'fein']) ||
    !erlaubt(licht, lichtfarben) || !erlaubt(blatt, blattseiten) || !erlaubt(insel, ziele)) return null;
  return { glas, bilder, licht, blatt, insel };
}

const schluessel = (platz: Platz) => '3druckwerkbank:designprofil:' + platz;

export function profilHolen(platz: Platz) {
  try { return profilLesen(localStorage.getItem(schluessel(platz))); }
  catch { return null; }
}

export function profilBehalten(key: string) {
  return plaetze.some(platz => key === schluessel(platz) && !!profilHolen(platz));
}

export function profilAblegen(platz: Platz, profil: Designprofil | null) {
  if (!plaetze.includes(platz)) return false;
  try {
    if (profil === null) localStorage.removeItem(schluessel(platz));
    else {
      const code = profilcode(profil);
      if (!profilLesen(code)) return false;
      localStorage.setItem(schluessel(platz), code);
    }
    return true;
  } catch { return false; }
}

export function inselReihenfolge(ordnung: readonly WorldId[], favorit: WorldId) {
  return [favorit, ...ordnung.filter(w => w !== favorit)];
}

export type Blattwechsel = { seite: Exclude<Blattwahl, 'auto'>; abend: boolean; vorgabe: Blattwahl };

export function ersteSeite(vorgabe: Blattwahl, abend: boolean, wendbar: boolean, wechsel: Blattwechsel | null) {
  if (!wendbar) return 'spruch';
  if (wechsel && wechsel.abend === abend && wechsel.vorgabe === vorgabe) return wechsel.seite;
  return vorgabe === 'auto' ? (abend ? 'tagwerk' : 'spruch') : vorgabe;
}
