/**
 * Files dragged over the app: where they may be let go, and what becomes of them (pure; scripts/dateiablage-test.mjs). It is part of
 * the first download, because a file dropped anywhere must never make the browser leave the app; reading a file is not (druckdatei.ts).
 */

/** `bogen`: the open form of a new print. `projekt`: an opened project, on its page or in its sheet. `druck`: the page 3D-Druck. */
export type Ablageort = { art: 'bogen' } | { art: 'druck' } | { art: 'projekt'; id: string; name: string; archiv: boolean };
export interface Ablagelage {
  world: string; projectId?: string; sheet?: { kind: string; projectId?: string; aendern?: string }; suche?: boolean; nurLesen?: boolean;
  /** the open form takes files (src/ui/Druckdatei.tsx says so while it stands) */ bogenNimmt?: boolean;
  projects: readonly { id: string; name: string; archivedAt?: string; deletedAt?: string }[];
}
export function ablageort(l: Ablagelage): Ablageort | undefined {
  if (l.nurLesen || l.suche) return undefined;
  if (l.sheet?.kind === 'neuerDruck') return l.bogenNimmt ? { art: 'bogen' } : undefined;
  if (l.sheet && l.sheet.kind !== 'projektDetail') return undefined;   // (another form is open: nothing may cover what is typed there)
  const pid = l.sheet?.projectId ?? (l.world === 'projekte' ? l.projectId : undefined), p = pid ? l.projects.find((x) => x.id === pid && !x.deletedAt) : undefined;
  if (p) return { art: 'projekt', id: p.id, name: p.name, archiv: !!p.archivedAt };
  return l.world === 'druck' && !l.sheet ? { art: 'druck' } : undefined;
}

/** What the name of a file says. `druck`: sliced for certain. `offen`: a .3mf, only its inside tells. Nothing: no file for a print. */
export function dateiart(name: string): 'druck' | 'offen' | undefined {
  const n = name.trim().toLowerCase();
  return /\.(?:gcode|gco|bgcode)$|\.gcode\.3mf$/.test(n) ? 'druck' : n.endsWith('.3mf') ? 'offen' : undefined;
}
/** A file at a project a print can be planned from: known by its name, or because the app looked inside when it was attached. */
export const planbar = (f: { name: string; url?: string; geschnitten?: boolean }): boolean => !!f.url && (f.geschnitten === true || dateiart(f.name) === 'druck');

/** The quiet sign while a file hangs at the pointer. */
export function ablagewort(o: Ablageort | undefined): { titel: string; satz: string } {
  if (o?.art === 'bogen') return { titel: 'Hier loslassen', satz: 'Der Bogen füllt sich aus der Druckdatei.' };
  if (o?.art === 'druck') return { titel: 'Druckdatei loslassen', satz: 'Daraus wird ein Druck geplant.' };
  if (o?.art === 'projekt') return { titel: `Zu „${o.name}“`, satz: o.archiv ? 'Die Datei kommt in die Mappe.' : 'Aus einer Druckdatei wird ein Druck, alles andere kommt in die Mappe.' };
  return { titel: 'Hier nicht', satz: 'Eine Druckdatei nimmt die Seite 3D-Druck oder ein geöffnetes Projekt.' };
}
export const KEINE_DRUCKDATEI = 'Hier passt eine Druckdatei: .gcode.3mf, .3mf oder .gcode.';

// ---- the open form as a taker ----
let nehmer: ((f: File) => void) | undefined;
/** The form says it takes files; the answer takes that back. */
export const nimmtDateien = (f: (x: File) => void) => { nehmer = f; return () => { if (nehmer === f) nehmer = undefined; }; };
export const bogenNehmer = () => nehmer;
