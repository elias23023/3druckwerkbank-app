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
 * account service, sharing it with others needs the Node server (`live`; the older PHP way knows no shared workshop). A page
 * without the service says where the data stay. Somebody who is signed in already (the private site asks at its gate) is told
 * what that means here. Empty until the server has answered, so no sentence is shown that is taken back a moment later.
 */
export function kontoSatz(a: KontoLage, live: boolean): string {
  if (!a.ready) return '';
  if (a.user) return `Du bist angemeldet als ${a.user.email}. Deine eigene Werkstatt wird in deinem Konto gespeichert.`;
  if (!a.configured) return 'Alles, was du anlegst, bleibt in diesem Browser.';
  return `Ohne Konto bleibt alles in diesem Browser. Mit Konto hast du dieselbe Werkstatt auf jedem Gerät${live ? ' und kannst sie mit anderen teilen' : ''}. Das geht auch später.`;
}

/**
 * The account in the card „Erste Schritte“: one quiet line that is no duty and counts for nothing. Only where the Node server
 * answers (`live`): `offen` = nobody is signed in, the line leads to the account sheet; `dabei` = signed in, the line only
 * says so. Everywhere else (the PHP build, a static page, a server that is away, the answer not there yet): no line.
 */
export function kontoZeile(a: KontoLage, live: boolean): 'offen' | 'dabei' | null {
  if (!live || !a.ready || !a.configured) return null;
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
