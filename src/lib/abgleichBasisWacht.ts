/**
 * The wiring of src/lib/abgleichBasis.ts: store, storage and checksum. In the main bundle (started in src/main.tsx), because
 * the live sync is a late part that is not there when the app opens without network.
 */
import { abgleichBeleg, useStore, storeWriteFailed } from '../store';
import { internals } from './cloud';
import { isDemo } from './workspace';
import { changedEntries, loading, watchBases } from './abgleichBasis';
import { anyNote, outdated } from './abgleichNotiz';
import { belegt } from './speicher';

const COLLS = ['projects', 'devices', 'spools', 'tasks', 'prints', 'reports', 'appointments', 'shopping', 'energy'] as const; // as in src/lib/live.ts
let started = false;
export function startBaseWatch() {
  if (started || isDemo) return; started = true;
  useStore.subscribe((next, prev) => {
    if (loading() || !anyNote()) return; const [a, b] = [prev, next] as unknown as Record<string, unknown>[]; const was = changedEntries(a, b, COLLS);
    for (const coll of COLLS) { const had = new Set((a[coll] as { id: string }[] ?? []).map((x) => x.id)); if (a[coll] !== b[coll]) for (const x of (b[coll] as { id: string }[] ?? [])) if (!had.has(x.id)) was.push([`${coll}/${x.id}`, 'null']); } // (one the note says was deleted, made again)
    outdated(was, belegt(abgleichBeleg.lies()));
  });
  watchBases({
    subscribe: (heard) => { useStore.subscribe((next, prev) => heard(next as unknown as Record<string, unknown>, prev as unknown as Record<string, unknown>)); },
    colls: COLLS,
    read: abgleichBeleg.lies,
    write: abgleichBeleg.setze,
    hash: internals.hash,
    skip: () => storeWriteFailed,
  });
}
