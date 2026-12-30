/**
 * The wiring of src/lib/abgleichBasis.ts: store, storage and checksum. In the main bundle (started in src/main.tsx), because
 * the live sync is a late part that is not there when the app opens without network.
 */
import { useStore, storeWriteFailed } from '../store';
import { internals } from './cloud';
import { isDemo } from './workspace';
import { watchBases } from './abgleichBasis';

const META_KEY = '3druckwerkbank:live'; // the record of the sync: META_KEY in src/lib/live.ts
const COLLS = ['projects', 'devices', 'spools', 'tasks', 'prints', 'reports', 'appointments', 'shopping', 'energy'] as const; // as in src/lib/live.ts
let started = false;
export function startBaseWatch() {
  if (started || isDemo) return; started = true;
  watchBases({
    subscribe: (heard) => { useStore.subscribe((next, prev) => heard(next as unknown as Record<string, unknown>, prev as unknown as Record<string, unknown>)); },
    colls: COLLS,
    read: () => localStorage.getItem(META_KEY),
    write: (text) => localStorage.setItem(META_KEY, text),
    hash: internals.hash,
    skip: () => storeWriteFailed,
  });
}
