import { create } from 'zustand';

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
export const inselbilder = geraetewahl('3druckwerkbank:inselbilder', 'auto', ['sparsam', 'fein']);
export const istGrafikwahl = (k: string) => kartenglas.behalten(k) || inselbilder.behalten(k);

const datensparen = window.matchMedia('(prefers-reduced-data: reduce)');
export function useBildqualitaet() {
  const wahl = inselbilder.useWahl();
  const netz = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
  return wahl === 'auto' && (netz?.saveData || datensparen.matches)
    ? 'sparsam' : wahl;
}
