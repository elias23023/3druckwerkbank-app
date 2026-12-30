import { useSyncExternalStore } from 'react';

/**
 * Is a request to the weather service running right now? Set around fetchWeather (src/App.tsx), read by the refresh
 * buttons and the "Stand" line of the weather pages. Not part of the store: it is no data, and it must not be saved.
 * `zuletzt`: how the last request ended in this session (so a refresh that failed can say so).
 */
let laeuft = 0; let zuletzt: 'ok' | 'fehler' | null = null;
const hoerer = new Set<() => void>();
const sagen = () => hoerer.forEach((f) => f());
export const wetterLauf = {
  start() { laeuft++; sagen(); },
  ende(ok: boolean | null) { laeuft = Math.max(0, laeuft - 1); if (ok !== null) zuletzt = ok ? 'ok' : 'fehler'; sagen(); },
  laeuft: () => laeuft > 0,
  zuletzt: () => zuletzt,
};
const abo = (f: () => void) => { hoerer.add(f); return () => { hoerer.delete(f); }; };
/** true while a weather request runs */
export const useWetterLaeuft = () => useSyncExternalStore(abo, wetterLauf.laeuft, () => false);
