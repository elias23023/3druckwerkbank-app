import { useMemo, useState } from 'react';
import { useStore } from '../store';
import type { PrintJob, Project, Spool, Task } from '../types';
import { fehlend } from './bedarf';
import { FAST_LEER_G } from './tagwerk';
import { farbwort } from './rollenform';
import { mitOrt } from './rollenort';
import { imRegal, nachMarken, rollenordnung, rollensuche, trockenstand, type Marke, type Rollenordnung } from './rollensuche';
import { useNow } from './time';

type Sortierung = Rollenordnung;

/** (Runde 3) The spools that still stand in the shelf; a spool put away as used up is in no list, select or sum. */
export const aktiveRollen = (spools: Spool[]) => imRegal(spools);
/** The spools that dry right now: every open task of kind 'trocknung' that names a spool (spool id → task). */
export function trocknende(tasks: Task[]): Map<string, Task> {
  const m = new Map<string, Task>();
  for (const t of tasks) if (t.kind === 'trocknung' && t.spoolId && !t.done && !t.skipped && !m.has(t.spoolId)) m.set(t.spoolId, t);
  return m;
}

/** (Runde 3) The state of every running drying, for the cards of the phone: spool id → share done and minutes left; it moves with the minute. */
export function useTrocknung(): ReadonlyMap<string, { anteil: number; restMin: number }> {
  const tasks = useStore((s) => s.tasks); const now = useNow('minute').getTime();
  return useMemo(() => { const m = new Map<string, { anteil: number; restMin: number }>(); for (const [id, t] of trocknende(tasks)) if (t.due) m.set(id, trockenstand(t.createdAt, t.due, now)); return m; }, [tasks, now]);
}

export function materialfilter(spools: Spool[], auswahl: string) {
  const mats = [...new Set(spools.map(s => s.material))].sort((a, b) => a.localeCompare(b));
  const mat = mats.length > 1 && mats.includes(auswahl) ? auswahl : 'alle';
  return { mats, mat, rollen: mat === 'alle' ? spools : spools.filter(s => s.material === mat) };
}

/** Search (material, notes and the words of the state included, src/lib/rollensuche.ts) and order. "avail": what runs out first on top. */
export function rollenliste(rollen: Spool[], sort: Sortierung = 'material', suche = '', trocknet?: ReadonlySet<string>) {
  return rollenordnung(rollensuche(rollen, suche, { grenze: FAST_LEER_G, trocknet, farbwort }), sort);
}

/**
 * What is missing in the workshop, one line per project and spool: the one reckoning of src/lib/bedarf.ts (what is still to be
 * printed against what the spool holds for that project; a project's own planned print is not counted against it, two projects on
 * one spool are). `prints` belongs to it: without the prints a need never shrinks.
 */
export function fehlmengen(projects: Project[], spools: Spool[], prints: PrintJob[] = []) {
  return fehlend(projects, spools, prints);
}

/** (Runde 3) what else narrows the list: the marks "Wenig"/"Leer", one colour word, and which spools dry (for the search) */
export interface Rollenwahl { marken?: readonly Marke[]; farbe?: string; trocknet?: ReadonlySet<string> }
export function useMaterialbestand(alle: Spool[], projects: Project[], sort: Sortierung = 'material', suche = '', wahl: Rollenwahl = {}) {
  const [auswahl, setMat] = useState('alle');
  const devices = useStore((s) => s.devices);
  const spools = useMemo(() => mitOrt(imRegal(alle), devices), [alle, devices]);   // a spool put away as used up is in no list; every other says where it is now (its slot in the AMS)
  const { mats, mat, rollen } = useMemo(() => materialfilter(spools, auswahl), [spools, auswahl]);
  const { marken, farbe, trocknet } = wahl;
  const list = useMemo(() => {
    let r = marken?.length ? nachMarken(rollen, marken, FAST_LEER_G) : rollen;
    if (farbe) r = r.filter((s) => farbwort(s.colorHex) === farbe);
    return rollenliste(r, sort, suche, trocknet);
  }, [rollen, sort, suche, marken, farbe, trocknet]);
  const prints = useStore((s) => s.prints);
  // (every spool, also one put away as used up: a need that still points to it is missing, as the opened project says)
  const shortages = useMemo(() => fehlmengen(projects, alle, prints), [projects, alle, prints]);
  // When the last matching spool disappears, adding another later must not revive the old filter.
  if (auswahl !== mat) setMat(mat);
  return { mats, mat, setMat, list, shortages, spools };
}
