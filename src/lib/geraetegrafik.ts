import { create } from 'zustand';
import { blattseiten, lichtfarben, profilBehalten, ziele } from './designprofile';

// Per browser, shared by the demo and the private workspace. Never part of the synced settings.
function geraetewahl<T extends string>(key: string, standard: T, werte: readonly T[]) {
  function lesen(): T {
    try {
      const wert = localStorage.getItem(key);
      return werte.find(v => v === wert) ?? standard;
    } catch { return standard; }
  }
  const useWahl = create<T>(() => lesen());
  function waehle(wert: T) {
    useWahl.setState(wert, true);
    try {
      if (wert === standard) localStorage.removeItem(key);
      else localStorage.setItem(key, wert);
      return true;
    } catch { return false; }
  }
  return { useWahl, waehle, behalten: (k: string) => k === key && lesen() !== standard };
}

export const kartenglas = geraetewahl('3druckwerkbank:kartenglas', 'system', ['fluss', 'kontrast']);
/** „Schrift: Groß“ (src/lib/schriftgroesse.ts). Per device on purpose: the screen across the room and the phone in the hand need different sizes. */
export const schriftgrad = geraetewahl('3druckwerkbank:schrift', 'normal', ['gross']);
export const inselbilder = geraetewahl('3druckwerkbank:inselbilder', 'auto', ['sparsam', 'fein']);
export const lichtsaum = geraetewahl('3druckwerkbank:lichtsaum', 'natur', lichtfarben.slice(1));
export const ersteBlattseite = geraetewahl('3druckwerkbank:blattseite', 'auto', blattseiten.slice(1));
export const lieblingsinsel = geraetewahl('3druckwerkbank:lieblingsinsel', 'heute', ziele.slice(1));
export const istGrafikwahl = (k: string) => kartenglas.behalten(k) || schriftgrad.behalten(k) || inselbilder.behalten(k) ||
  lichtsaum.behalten(k) || ersteBlattseite.behalten(k) || lieblingsinsel.behalten(k) || profilBehalten(k);

const datensparen = window.matchMedia('(prefers-reduced-data: reduce)');
export function useBildqualitaet() {
  const wahl = inselbilder.useWahl();
  const netz = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
  return wahl === 'auto' && (netz?.saveData || datensparen.matches)
    ? 'sparsam' : wahl;
}
