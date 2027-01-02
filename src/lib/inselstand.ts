/**
 * The quiet sentence on the wooden sign of every main island: how the world stands ("6 Aufgaben offen", "9 Rollen",
 * "9 °C, klar"). One reckoning for the desktop scene (src/App.tsx) and the row of islands on the phone
 * (src/mobile/IslandNav.tsx). Druck and Material speak up when something is going on: that is `lebenszeichen`
 * (src/lib/tagwerk.ts), and `inselschild` puts the two together. An island with nothing to say (the empty workshop)
 * carries no sign. Pure, no store, no React (scripts/inselstand-test.mjs).
 */
import type { Device, PrintJob, Project, Settings, Spool, Task, WeatherData, WorldId } from '../types';
import { mehr } from './format';
import { heuteErledigt } from './aufgabentat';
import { projekteStand } from './projektreihe';
import { rollenschild } from './rollenkern';
import { tagGeschafft, type Lebenszeichen } from './tagwerk';
import { hasPlace, himmelKurz, rund } from './weather';
import { jetztWerte } from './wetterlage';

export interface Inselwerkstatt { tasks: Task[]; projects: Project[]; devices: Device[]; prints: PrintJob[]; spools: Spool[]; location: Settings['location']; wetter?: WeatherData }

export function inselstand(w: Inselwerkstatt, now: Date): Partial<Record<WorldId, string>> {
  const weg = new Set(w.projects.filter((p) => p.archivedAt || p.deletedAt).map((p) => p.id));
  const aufgaben = w.tasks.filter((t) => !(t.projectId && weg.has(t.projectId)));
  const offen = aufgaben.filter((t) => !t.done && !t.skipped).length, getan = heuteErledigt(aufgaben, now).length;
  const drucker = w.devices.filter((d) => d.kind === 'drucker').length, wartend = w.prints.filter((p) => p.status === 'wartend').length;
  const fertig = w.projects.filter((p) => p.archivedAt && !p.deletedAt).length;
  const c = hasPlace(w.location) ? jetztWerte(w.wetter, now) : undefined;   // (never a stored value as the present: lib/wetterlage.ts)
  return {
    // once something is ticked today the sign counts the progress of the day; the panel beside it names what is open. Once nothing of today is left it says so, and the hut has its lights on
    heute: offen ? (tagGeschafft(aufgaben, now) ? 'Für heute erledigt' : getan ? `${getan} von ${getan + offen} erledigt` : `${mehr(offen, 'Aufgabe', 'Aufgaben')} offen`) : w.tasks.length ? 'Alles erledigt' : undefined,
    projekte: projekteStand(w.projects.filter((p) => !weg.has(p.id))),   // ("2 Ideen", "3 Projekte, 1 in Arbeit": an idea does not "run")
    druck: drucker ? (wartend ? mehr(wartend, 'Druck wartet', 'Drucke warten') : drucker === 1 ? 'Drucker bereit' : `${drucker} Drucker bereit`) : undefined,
    material: rollenschild(w.spools),   // the spools in the shelf: one put away as used up is not counted
    wetter: c ? [`${rund(c.temp)}\u00a0°C`, himmelKurz(c.code)].filter(Boolean).join(', ') : undefined,
    archiv: fertig ? `${mehr(fertig, 'Projekt', 'Projekte')} fertig` : undefined,   // (the words the archive itself uses; on the phone's small sign they break in the middle)
  };
}

/** What the sign of an island says: first what is going on (with the colour of its state), else how the world stands (no colour). */
export function inselschild(world: WorldId, lz: Lebenszeichen, stand: Partial<Record<WorldId, string>>): { text: string; color?: string } | undefined {
  const s = world === 'druck' || world === 'material' ? lz.schild[world] : undefined;
  if (s) return { text: s.text, color: s.color };
  const ruhig = stand[world];
  return ruhig ? { text: ruhig } : undefined;
}
