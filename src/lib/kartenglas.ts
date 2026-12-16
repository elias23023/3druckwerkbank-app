import { create } from 'zustand';

// Per browser, shared by the demo and the private workspace. Never part of the synced settings.
const key = '3druckwerkbank:kartenglas';
export type Kartenglas = 'system' | 'fluss' | 'kontrast';

export function istGlaswahl(k: string) {
  return k === key && lesen() !== 'system';
}

function lesen(): Kartenglas {
  try {
    const wert = localStorage.getItem(key);
    if (wert === 'fluss' || wert === 'kontrast') return wert;
  } catch { /* Local storage may be blocked. */ }
  return 'system';
}

export const useKartenglas = create<Kartenglas>(() => lesen());

export function waehleKartenglas(wert: Kartenglas) {
  useKartenglas.setState(wert, true);
  try {
    if (wert === 'system') localStorage.removeItem(key);
    else localStorage.setItem(key, wert);
    return true;
  } catch {
    return false;
  }
}
