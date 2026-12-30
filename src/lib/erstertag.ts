import type { Device, PrintJob, Project, Spool } from '../types';

/**
 * The first day, as pure reckoning (no store, no React, no clock; checked without a browser: scripts/erstertag-test.mjs):
 * what the welcome says about the account, where the card „Erste Schritte“ stands, and what that card says about the account.
 * Used by src/ui/Erststart.tsx, src/ui/ErsteSchritte.tsx and the settings (src/ui/About.tsx).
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
  /** the first print: planned, started (it runs or ran; a print taken over from the Bambu cloud was not started here), booked */
  printed: boolean; started: boolean; booked: boolean;
  /** the print the two lines lead to: the first that waits in front of a free printer, the one whose result is due */
  startId?: string; dueId?: string;
  /** the four lines of the setting-up are ticked: the card goes on with the first print */
  all: boolean;
  /** the first result is booked: the card has done its work and has nothing left to show */
  fertig: boolean;
}
/** Where the way into the own workshop stands. `place`: a place for the weather is chosen (hasPlace, src/lib/weather.ts). */
export function schritteStand(s: SchritteDaten, place: boolean): SchritteStand {
  const printer = s.devices.some((d) => d.kind === 'drucker'), spool = s.spools.length > 0, project = s.projects.some((p) => !p.deletedAt);
  const printed = s.prints.some((p) => p.booked || (!p.imported && (p.status === 'geplant' || p.status === 'wartend' || p.status === 'läuft')));
  const started = s.prints.some((p) => p.status === 'läuft' || p.booked || (!!p.startedAt && !p.imported)), booked = s.prints.some((p) => p.booked);
  const startId = ([...s.prints].filter((p) => p.status === 'wartend').sort((a, b) => a.queueOrder - b.queueOrder).find((p) => !s.prints.some((o) => o.printerId === p.printerId && o.status === 'läuft')) ?? s.prints.find((p) => p.status === 'wartend'))?.id;
  const dueId = (s.prints.find((p) => p.status === 'läuft' && p.resultDue) ?? s.prints.find((p) => p.status === 'läuft'))?.id;
  const all = place && printer && spool && project;
  return { place, printer, spool, project, printed, started, booked, startId, dueId, all, fertig: all && printed && started && booked };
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
 * (Runde 3) The first result was just booked: the card „Erste Schritte“ says so once more before it goes. Only while it is the
 * one result of the workshop and at most a day old, so a workshop that has long been printing never meets it.
 */
export function ersterDruckFrisch(prints: readonly { booked?: boolean; imported?: boolean; status: string; finishedAt?: string }[], now: number): boolean {
  const g = prints.filter((p) => p.status === 'fertig' && p.booked && !p.imported);
  const alter = g.length === 1 ? now - Date.parse(g[0].finishedAt ?? '') : NaN;
  return alter >= -60_000 && alter <= 24 * 3600_000;
}
