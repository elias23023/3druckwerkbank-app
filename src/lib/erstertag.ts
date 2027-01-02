import type { Device, PrintJob, Project, Spool } from '../types';
import { fmtNum, mehr } from './format.ts';

/**
 * The first day, as pure reckoning (no store, no React, no clock; checked without a browser: scripts/erstertag-test.mjs):
 * what the welcome says about the account, where the card „Erste Schritte“ stands, what that card says about the account,
 * when an empty workshop is only on its way from the account, and what stands where nothing is counted yet.
 * Used by src/ui/Erststart.tsx, src/ui/ErsteSchritte.tsx, src/ui/Startsatz.tsx, the settings (src/ui/About.tsx), the sheet
 * „Werkstatt wählen“ (src/ui/BereichBogen.tsx) and the sheet of a device (src/forms/GeraetSheet.tsx).
 */

/** What the app knows of the account service when it speaks about it (a part of AuthState, src/lib/cloud.ts). */
export interface KontoLage { ready: boolean; configured: boolean; user: { email: string } | null }

/**
 * The welcome's one line about the account, and only what this page can keep: the same workshop on every device needs an
 * account service. A page
 * without the service says where the data stay. Somebody who is signed in already (the private site asks at its gate) is told
 * what that means here. Empty until the server has answered, so no sentence is shown that is taken back a moment later.
 */
export function kontoSatz(a: KontoLage): string {
  if (!a.ready) return '';
  if (a.user) return `Du bist angemeldet als ${a.user.email}. Deine eigene Werkstatt wird in deinem Konto gespeichert.`;
  if (!a.configured) return 'Alles, was du anlegst, bleibt in diesem Browser.';
  return 'Ohne Konto bleibt alles in diesem Browser. Mit Konto hast du dieselbe Werkstatt auf jedem Gerät und kannst sie mit anderen teilen. Das geht auch später.';
}

/**
 * The line beside „Konto & Abgleich“ in the settings: what the account is for, and only the ways to sign in that this page has
 * (Google only where it is set up). A page without the service says so. Empty until the server has answered and while it is
 * away, so nothing is said that the next answer takes back.
 */
export function kontoHinweis(a: KontoLage & { google?: boolean; reach?: 'ok' | 'weg' | 'ohne' }): string {
  if (!a.ready) return '';
  if (a.user) return `Angemeldet als ${a.user.email}.`;
  if (a.reach === 'weg') return '';
  if (!a.configured) return 'Hier gibt es kein Konto. Alles bleibt in diesem Browser.';
  return `Anmelden mit ${a.google ? 'Google oder E-Mail' : 'E-Mail'}: dieselbe Werkstatt auf jedem Gerät.`;
}

/**
 * The account in the card „Erste Schritte“: one quiet line that is no duty and counts for nothing. Only where the server
 * answers: `offen` = nobody is signed in, the line leads to the account sheet; `dabei` = signed in, the line only
 * says so. Everywhere else (a static page, a server that is away, the answer not there yet): no line.
 */
export function kontoZeile(a: KontoLage): 'offen' | 'dabei' | null {
  if (!a.ready || !a.configured) return null;
  return a.user ? 'dabei' : 'offen';
}

/** What the card „Erste Schritte“ reads from the workshop. */
export interface SchritteDaten { devices: Pick<Device, 'kind'>[]; spools: Pick<Spool, 'id'>[]; projects: Pick<Project, 'deletedAt'>[]; prints: Pick<PrintJob, 'id' | 'status' | 'booked' | 'imported' | 'startedAt' | 'printerId' | 'queueOrder' | 'resultDue'>[] }
export interface SchritteStand {
  place: boolean; printer: boolean; spool: boolean; project: boolean;
  /**
   * the first print, a chain (a later line is never ticked without the one before): planned (one waits, or it is started),
   * started (it runs, also one that only the printer knows; or it ran here and was not cancelled), booked. A print that was
   * cancelled counts for nothing, a finished one taken over from the Bambu cloud neither.
   */
  printed: boolean; started: boolean; booked: boolean;
  /** the print the two lines lead to: the first that waits in front of a free printer, the one whose result is due */
  startId?: string; dueId?: string;
  /** the four lines of the setting-up are ticked */
  all: boolean;
  /** printer, spool and project are there: the card goes on with the first print. It does not wait for the place of the weather. */
  bereit: boolean;
  /** the first result is booked: the card has done its work and has nothing left to show */
  fertig: boolean;
}
/** Where the way into the own workshop stands. `place`: a place for the weather is chosen (hasPlace, src/lib/weather.ts). */
export function schritteStand(s: SchritteDaten, place: boolean): SchritteStand {
  const printer = s.devices.some((d) => d.kind === 'drucker'), spool = s.spools.length > 0, project = s.projects.some((p) => !p.deletedAt);
  const booked = s.prints.some((p) => p.booked);
  const started = booked || s.prints.some((p) => p.status !== 'abgebrochen' && (p.status === 'läuft' || (!!p.startedAt && !p.imported)));
  const printed = started || s.prints.some((p) => !p.imported && (p.status === 'geplant' || p.status === 'wartend'));
  const startId = ([...s.prints].filter((p) => p.status === 'wartend').sort((a, b) => a.queueOrder - b.queueOrder).find((p) => !s.prints.some((o) => o.printerId === p.printerId && o.status === 'läuft')) ?? s.prints.find((p) => p.status === 'wartend'))?.id;
  const dueId = (s.prints.find((p) => p.status === 'läuft' && p.resultDue) ?? s.prints.find((p) => p.status === 'läuft'))?.id;
  const bereit = printer && spool && project;
  return { place, printer, spool, project, printed, started, booked, startId, dueId, all: place && bereit, bereit, fertig: bereit && booked };
}

/**
 * The line under the head of the card. The four lines of the setting-up count as four. With printer, spool and project the
 * first print is counted alone, its three lines, and named. A place that is still open stays a line of the card and is no
 * part of that count: else „2 von 4“ became „0 von 4“ with the project, the ticks gone without a word.
 */
export function schritteWort(st: SchritteStand): string {
  const zeilen = st.bereit ? [st.printed, st.started, st.booked] : [st.place, st.printer, st.spool, st.project];
  return `${st.bereit ? 'Der erste Druck: ' : ''}${zeilen.filter(Boolean).length} von ${zeilen.length} erledigt`;
}

/** Every list of a workshop (as `hasData` in src/lib/cloud.ts: a new list of the store belongs here too; scripts/erstertag-test.mjs compares the two). */
const LISTEN = ['spools', 'prints', 'tasks', 'devices', 'reports', 'appointments', 'shopping', 'energy'] as const;
/** The workshop holds nothing (a project in the bin is nothing). */
export function werkstattLeer(s: { projects: readonly { deletedAt?: string }[] } & { [K in (typeof LISTEN)[number]]?: readonly unknown[] }): boolean {
  return !s.projects.some((p) => !p.deletedAt) && !LISTEN.some((k) => s[k]?.length);
}
/**
 * The moment after a sign-in: the page draws an empty workshop before the one of the account has arrived (the private site
 * keeps no copy in the browser). Until then the card „Erste Schritte“ and the sentence of the start page say nothing, so
 * nobody reads „0 von 4“ over a workshop that is only on its way. True while the workshop on the screen is empty and either
 * the server has not answered yet, or somebody is signed in and the sync has not loaded (`sync`: SyncStatus of
 * src/lib/cloud.ts, 'aus' until it begins). An error, a conflict, a server that is away: the workshop counts as there, and
 * a workshop that is really empty shows its card with the first answer. Never in the example.
 */
export function kommtNoch(a: { ready: boolean; user: unknown }, sync: string, leer: boolean, demo: boolean): boolean {
  return !demo && leer && (!a.ready || (!!a.user && (sync === 'aus' || sync === 'lädt')));
}

/**
 * What a workshop holds, on the sheet „Werkstatt wählen“: its running projects and its spools. One that holds nothing at all
 * (`leer`: werkstattLeer; for the workshop that is not open: `peekWorkspace`, src/lib/workspace.ts, asks the same of its
 * stored state) says so instead of two noughts. Two noughts stay where something else is there (a printer, an archived
 * project): „leer“ would not be true.
 */
export const bestand = (c: { projects: number; spools: number }, leer: boolean): string => (leer ? 'Noch leer.' : `${mehr(c.projects, 'Projekt', 'Projekte')} · ${mehr(c.spools, 'Rolle', 'Rollen')}`);

/**
 * The hours of a device on its sheet: the text, `null` for no field at all. Only a printer counts hours (booked prints add
 * to them). An AMS or a dryer has the field once hours were typed in. A printer nobody has said anything about shows a
 * dash, not „0 h“: nothing is known, a nought typed in by hand (`hoursSetAt`) is a statement and stays.
 */
export function stundenFeld(d: Pick<Device, 'kind' | 'hoursTotal' | 'hoursSetAt'>): string | null {
  if (d.kind === 'werkzeug') return null;
  if (d.hoursTotal > 0 || (d.kind === 'drucker' && d.hoursSetAt)) return `${fmtNum(d.hoursTotal)} h`;
  return d.kind === 'drucker' ? '–' : null;
}

/**
 * (Runde 3) „Ersten Druck planen“ with several running projects: the project worked on last, not simply the newest one.
 * "Worked on" is the later of the project's own last change and the newest task that was added to it (a task does not
 * touch its project). `running`: the running projects as the store lists them (activeProjects); none: undefined.
 */
export function ersterDruckProjekt<T extends { id: string; updatedAt?: string; createdAt?: string }>(running: readonly T[], tasks: readonly { projectId?: string; createdAt?: string }[] = []): T | undefined {
  const zuletzt = (p: T) => tasks.reduce((m, t) => (t.projectId === p.id && (t.createdAt ?? '') > m ? t.createdAt ?? '' : m), p.updatedAt || p.createdAt || '');
  let best: T | undefined, at = '';
  for (const p of running) { const z = zuletzt(p); if (!best || z > at) { best = p; at = z; } }
  return best;
}

/**
 * The small feast of the first print (Runde 3c): the first result was just booked. For the rest of that day the card „Erste
 * Schritte“ is one line and the Druck island keeps its light; at five the next morning the place is free. Only while it is
 * the one result of the workshop, so a workshop that has long been printing never meets it. The day is the one on which the
 * result was entered (`bookedAt`): a print that ended last night and is booked in the morning has its feast today. An older
 * entry without it counts from its end.
 */
export function ersterDruckFrisch(prints: readonly { booked?: boolean; imported?: boolean; status: string; finishedAt?: string; bookedAt?: string }[], now: number): boolean {
  const g = prints.filter((p) => p.status === 'fertig' && p.booked && !p.imported); if (g.length !== 1) return false;
  const at = Date.parse(g[0].bookedAt ?? g[0].finishedAt ?? ''); if (!Number.isFinite(at)) return false;
  const d = new Date(at), ende = new Date(d.getFullYear(), d.getMonth(), d.getDate() + (d.getHours() < 5 ? 0 : 1), 5).getTime();
  return now >= at - 60_000 && now < ende;
}
