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
