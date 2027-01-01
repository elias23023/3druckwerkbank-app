import { useSyncExternalStore } from 'react';
import { leseRuhezeit, ruheStandard, type Ruhezeit } from '../lib/hinweiszeiten';

// Apart from its field in the settings (Hinweiszeiten.tsx): the bolt in the head reads it with the first picture.
// Only the two clock times and the switch live here. Never copy them into the synced workshop.
export const RUHE_KEY = '3druckwerkbank:ruhezeit:v1';
function read() {
  try { return leseRuhezeit(localStorage.getItem(RUHE_KEY)); } catch { return ruheStandard; }
}
let current = read();
const listeners = new Set<() => void>();
export function update(next: Ruhezeit) {
  current = next;
  listeners.forEach(fn => fn());
}
function changed(event: StorageEvent) {
  if (event.key === RUHE_KEY || event.key === null) update(read());
}
function subscribe(fn: () => void) {
  if (!listeners.size) window.addEventListener('storage', changed);
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
    if (!listeners.size) window.removeEventListener('storage', changed);
  };
}
export const useRuhezeit = () => useSyncExternalStore(subscribe, () => current);
