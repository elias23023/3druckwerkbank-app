/**
 * Why the start of a waiting print is locked right now, for the one next step of a project (src/lib/naechsterSchritt.ts).
 * The answer is the plan of the print world (src/lib/druckplan.ts): what is locked there is locked in the step, with the same
 * reason. `startSperre` is pure (the clock is handed in); the hook reads the store and the shared clock (full minutes are
 * enough: the reasons follow the lists of the store, not the second).
 */
import { useMemo } from 'react';
import type { Device, PrintJob, Spool } from '../types';
import { useStore } from '../store';
import { druckplan } from './druckplan';
import { useNow } from './time';

/** For a waiting print: the reason its start is locked, undefined when it can start (or when the plan does not know it). */
export function startSperre(w: { devices: readonly Device[]; prints: readonly PrintJob[]; spools: readonly Spool[] }, now: number): (pr: Pick<PrintJob, 'id'>) => string | undefined {
  const locked = new Map<string, string>();
  for (const x of druckplan(w, now).queue) if (!x.ready) locked.set(x.job.id, x.reason ?? 'Noch nicht an der Reihe');
  return (pr) => locked.get(pr.id);
}

export function useStartSperre(): (pr: Pick<PrintJob, 'id'>) => string | undefined {
  const devices = useStore((st) => st.devices), prints = useStore((st) => st.prints), spools = useStore((st) => st.spools);
  const now = useNow('minute').getTime();
  return useMemo(() => startSperre({ devices, prints, spools }, now), [devices, prints, spools, now]);
}
