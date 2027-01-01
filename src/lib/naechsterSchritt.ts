/**
 * The one next step of an opened project (pure reckoning: no store, no React, no clock, so it can be checked without a
 * browser: scripts/naechsterschritt-test.mjs). The head of the opened project names it on its main button, the phone does the
 * same. It only NAMES the step and says where it is done; nothing is started, booked or closed from here.
 *
 * `prints` is the list of the whole workshop (the queue of a printer is shared by all projects), `tasks` may be the whole
 * list as well: both are narrowed to the project in here. Cancelled and ignored prints count as not there.
 *
 * Order, the first that fits wins:
 *   1. buchen       a print of the project runs and its time is up (`resultDue`). Several: the one started first.
 *   2. starten      a print of the project waits in front: it is the first waiting print of its printer (lowest `queueOrder`
 *                   of all projects) and nothing runs on that printer. Several: the lowest `queueOrder`.
 *                   A caller that knows the plan of the print world hands in `sperre` (src/lib/startsperre.ts): if the start
 *                   of that print is locked there, the step says so instead of "Start eintragen" ("Rolle wechseln" when the
 *                   reason is the spool, else "Druck ansehen"), with the reason in `hinweis` and `gesperrt`. Without
 *                   `sperre` nothing changes.
 *   3. planen       the project has no print at all ("Druck planen"), unless it already counts as done (see 5.), or it stands
 *                   before the printing (Idee, Konstruktion, Planung) and has an open task: then the task is the step.
 *   4. aufgabe      an open task of the project, the first by `order` (same order: the first in the list).
 *   5. abschliessen nothing of the project runs or waits, no task is open, and the project counts as done: every milestone is
 *                   reached or skipped, or its station is "Abgeschlossen", or its last booked print is a FINAL one that came
 *                   out (whatever milestones are open: the hint names the first of them), or it has no milestones and its
 *                   progress is 100 % or its last booked print did not fail.
 *   6. planen       nothing runs or waits, no task is open, and the last booked print failed ("Druck neu planen"; `printId` names
 *                   the failed print, so the form can start from its fields).
 *   otherwise       no step (undefined), and `ohneSchritt` says why: a print runs, a print waits behind others, or a
 *                   milestone is still open. An archived project never has a step.
 *
 * Tie-breaks that were decided here:
 *   - A due result comes before everything, also before a waiting print of the same project (the printer is not free anyway).
 *   - A print with status "geplant" waits, but is never "in front": only a "wartend" print can be started (store: startNextPrint).
 *   - "Altes Teil vermessen" comes before "Druck planen": before the part is drawn there is nothing to print. From "Vorbereitung"
 *     on, a project without a print gets "Druck planen" first, whatever tasks it has.
 *   - A failed print brings its own task ("Ursache prüfen", store: finishPrint), so the task comes before "Druck neu planen".
 *   - All milestones reached wins over "Druck planen" (somebody who ticked everything is done, with or without a print in
 *     the app) and over "Druck neu planen".
 *   - While a print runs or waits behind others, an open task is the step; without one there is nothing to do.
 */
import { jeProjekt } from './jeProjekt.ts';
import type { PrintJob, Project, Task } from '../types';

export type Schritt = { art: 'planen' | 'starten' | 'buchen' | 'aufgabe' | 'abschliessen'; titel: string; hinweis: string; printId?: string; taskId?: string;
  /** art "starten" only: the plan locks the start, this is its reason */ gesperrt?: string; /** … and the reason is the spool: the step is taken in the form that changes the print */ rolle?: boolean;
  /** art "starten" only: it can start, but the plan says something against it (maintenance overdue, the spool is in the dryer). Said beside the button, which is then a plain one */ warnung?: string };
/** Why the start of a waiting print is locked (undefined: it can start). */
export type Sperre = (pr: PrintJob) => string | undefined;
type Kern = Pick<Project, 'id' | 'stage' | 'progress' | 'milestones' | 'archivedAt'>;

/** The prints as the printers see them: a print whose estimated time is up while its printer still works on it (`laeufe`, src/lib/tagwerk.ts) runs, its result is not due. Hand these in, and the step does not ask for a booking too early. */
export const wieGemeldet = (prints: readonly PrintJob[], laeufe: readonly { printId?: string }[]): readonly PrintJob[] =>
  prints.some((p) => p.resultDue && laeufe.some((l) => l.printId === p.id)) ? prints.map((p) => (p.resultDue && laeufe.some((l) => l.printId === p.id) ? { ...p, resultDue: false } : p)) : prints;

const zeit = (iso?: string) => { const t = iso ? Date.parse(iso) : NaN; return Number.isFinite(t) ? t : undefined; };
/** the stations before anything can be printed */
const VOR_DEM_DRUCK = new Set<Project['stage']>(['Idee', 'Konstruktion', 'Planung']);
const misslungen = (p: PrintJob) => p.status === 'fehlgeschlagen' || p.result === 'fehldruck';

/** what the reckoning needs to know about the project, worked out once */
function lage(p: Kern, tasks: readonly Task[], prints: readonly PrintJob[]) {
  const mine = jeProjekt(prints, p.id).filter((x) => x.status !== 'abgebrochen' && !x.ignored);
  const faellig = mine.filter((x) => x.status === 'läuft' && x.resultDue)
    .map((x, i) => ({ x, i, t: zeit(x.startedAt) ?? Infinity })).sort((a, b) => a.t - b.t || a.i - b.i).map((e) => e.x);
  const vorn = mine.filter((x) => x.status === 'wartend'
    && !prints.some((o) => o.printerId === x.printerId && o.status === 'läuft')
    && !prints.some((o) => o.printerId === x.printerId && o.status === 'wartend' && o.id !== x.id && (o.queueOrder < x.queueOrder || (o.queueOrder === x.queueOrder && prints.indexOf(o) < prints.indexOf(x)))))
    .sort((a, b) => a.queueOrder - b.queueOrder);
  const laeuft = mine.filter((x) => x.status === 'läuft' && !x.resultDue);
  const wartet = mine.filter((x) => x.status === 'wartend' || x.status === 'geplant');
  const offen = jeProjekt(tasks, p.id).filter((t) => !t.done && !t.skipped)
    .map((t, i) => ({ t, i })).sort((a, b) => a.t.order - b.t.order || a.i - b.i).map((e) => e.t);
  // the last booked print: the latest end, without a date the later one in the list
  const gebucht = mine.filter((x) => x.status === 'fertig' || x.status === 'fehlgeschlagen')
    .map((x, i) => ({ x, i, t: zeit(x.finishedAt) ?? -Infinity })).sort((a, b) => b.t - a.t || b.i - a.i).map((e) => e.x);
  const letzter = gebucht[0] as PrintJob | undefined;
  const meilenstein = [...p.milestones].sort((a, b) => a.order - b.order).find((m) => !m.done && !m.skipped);
  const gelungen = !!letzter && letzter.kind === 'final' && letzter.status === 'fertig' && !misslungen(letzter);
  const fertig = gelungen || p.stage === 'Abgeschlossen' || (p.milestones.length > 0 ? !meilenstein : p.progress >= 100 || (!!letzter && !misslungen(letzter)));
  return { mine, faellig, vorn, laeuft, wartet, offen, letzter, meilenstein, gelungen, fertig, aktiv: faellig.length + laeuft.length + wartet.length > 0 };
}

export function naechsterSchritt(p: Kern, tasks: readonly Task[], prints: readonly PrintJob[], sperre?: Sperre, warnung?: Sperre): Schritt | undefined {
  if (p.archivedAt) return undefined;
  const l = lage(p, tasks, prints);
  if (l.faellig.length) return { art: 'buchen', titel: 'Ergebnis buchen', hinweis: `Die Druckzeit von „${l.faellig[0].name}“ ist um.`, printId: l.faellig[0].id };
  if (l.vorn.length) {
    const v = l.vorn[0], grund = sperre?.(v);
    if (grund) { const rolle = /Rolle/.test(grund); return { art: 'starten', titel: rolle ? 'Rolle wechseln' : 'Druck ansehen', hinweis: `„${v.name}“ kann nicht starten: ${grund}.`, printId: v.id, gesperrt: grund, rolle }; }
    const gegen = warnung?.(v);
    return { art: 'starten', titel: 'Start eintragen', hinweis: `„${v.name}“ wartet auf den Start.`, printId: v.id, ...(gegen ? { warnung: gegen } : {}) };
  }
  if (l.mine.length === 0 && !l.fertig && !(l.offen.length && VOR_DEM_DRUCK.has(p.stage))) return { art: 'planen', titel: 'Druck planen', hinweis: 'Noch ist kein Druck geplant.' };
  if (l.offen.length) return { art: 'aufgabe', titel: l.offen[0].title, hinweis: l.offen.length === 1 ? 'Eine Aufgabe ist offen.' : `Die erste von ${l.offen.length} offenen Aufgaben.`, taskId: l.offen[0].id };
  if (l.aktiv) return undefined;
  if (l.fertig) return { art: 'abschliessen', titel: 'Projekt abschließen', hinweis: p.milestones.length > 0 && !l.meilenstein ? 'Alle Meilensteine sind erreicht.' : l.gelungen && l.meilenstein ? `Der Finaldruck ist gelungen. Offen ist noch „${l.meilenstein.title}“.` : 'Nichts ist mehr offen.' };
  if (l.letzter && misslungen(l.letzter)) return { art: 'planen', titel: 'Druck neu planen', hinweis: `„${l.letzter.name}“ ist misslungen.`, printId: l.letzter.id };
  return undefined;
}

/** Why a project has no step right now, and what the sentence is about: the print to look at, or the milestone to tick. */
export interface Ruhe { satz: string; printId?: string; milestoneId?: string }
export function ruhelage(p: Kern, tasks: readonly Task[], prints: readonly PrintJob[]): Ruhe | undefined {
  if (p.archivedAt || naechsterSchritt(p, tasks, prints)) return undefined;
  const l = lage(p, tasks, prints);
  if (l.laeuft.length) return { printId: l.laeuft[0].id, satz: l.laeuft.length === 1 ? `Der Druck „${l.laeuft[0].name}“ läuft.` : `${l.laeuft.length} Drucke laufen.` };
  if (l.wartet.length) return { printId: l.wartet[0].id, satz: l.wartet.length === 1 ? `„${l.wartet[0].name}“ wartet in der Reihe.` : `${l.wartet.length} Drucke warten in der Reihe.` };
  if (l.meilenstein) return { milestoneId: l.meilenstein.id, satz: `Meilenstein „${l.meilenstein.title}“ ist offen.` };
  return undefined;
}

/**
 * The same as one short sentence, for the place where the step would stand
 * (undefined when there is a step, and for an archived project).
 */
export const ohneSchritt = (p: Kern, tasks: readonly Task[], prints: readonly PrintJob[]): string | undefined => ruhelage(p, tasks, prints)?.satz;
