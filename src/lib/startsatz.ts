/**
 * The one sentence of the start page: what is worth knowing about YOUR workshop right now, in two seconds (Runde 3d). It
 * reckons nothing new, it chooses: the first of these that is true. Pure, no store and no React (scripts/startsatz-test.mjs);
 * drawn by src/ui/Startsatz.tsx on both shells.
 */
import type { PrintJob, Project, Task } from '../types';
import { hatBild } from './jahresbild.ts';
import type { Ziel } from './kompass';
import type { Lauf } from './tagwerk';

export type Satzziel = Ziel | { art: 'welt'; welt: 'druck' | 'heute' | 'archiv' } | { art: 'jahrbuch'; /** the year the sentence speaks of: the book may already have a newer one */ jahr: number } | { art: 'bericht'; projectId: string };
export interface Startsatz { text: string; ziel: Satzziel }

export interface Startlage {
  prints: readonly (Pick<PrintJob, 'id' | 'name' | 'status' | 'resultDue' | 'printerId'> & Partial<Pick<PrintJob, 'projectId'>>)[];
  /** what runs, by the estimate or by the printer's own report (laeufe, src/lib/tagwerk.ts) */
  laeufe: readonly Lauf[];
  /** the projects as they are, archived ones too */
  projects: readonly Pick<Project, 'id' | 'name' | 'progress' | 'stage' | 'archivedAt' | 'deletedAt' | 'isTemplate'>[];
  /** open tasks of the day: overdue ones and all that are due today (tagesAufgaben, src/lib/heuteplan.ts) */
  heute: readonly Pick<Task, 'title'>[]; ueberfaellig: number;
  /** all tasks of the day are done (tagGeschafft) */
  geschafft: boolean;
  /** a waiting print that could start this minute; `grund`: what the plan of the print world still says against it (src/lib/druckplan.ts) */
  bereit?: { name: string; projectId: string; grund?: string };
  /** a piece of the archive that was finished on this day in an earlier year, and what to call the day ("Heute vor einem Jahr") */
  jahrestag?: { projectId: string; name: string; anlass: string };
  /** what the year holds that ends or has just ended (yearbook, src/lib/jahrbuch.ts) */
  jahr?: { year: number; started: number; archived: number; prints: number };
  /** the year whose book was opened on this device already: its sentence has done its work (src/ui/Startsatz.tsx) */
  bildGesehen?: number;
}

const WORT = ['Null', 'Ein', 'Zwei', 'Drei', 'Vier', 'Fünf', 'Sechs', 'Sieben', 'Acht', 'Neun', 'Zehn', 'Elf', 'Zwölf'];
const wort = (n: number) => WORT[n] ?? String(n);
const uhr = new Intl.DateTimeFormat('de-AT', { hour: '2-digit', minute: '2-digit' }), wochentag = new Intl.DateTimeFormat('de-AT', { weekday: 'long' });
/** "um 14:20", "morgen um 02:20", "am Samstag um 09:00"; '' when the end is unknown. */
export function umWann(ende: number | undefined, now: number): string {
  if (ende === undefined || !Number.isFinite(ende)) return '';
  const tag = (t: number) => { const d = new Date(t); return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86_400_000; }, n = tag(ende) - tag(now);
  return `${n <= 0 ? '' : n === 1 ? 'morgen ' : `am ${wochentag.format(ende)} `}um ${uhr.format(ende)}`;
}
/** A name inside the sentence: long ones are cut, so the sentence stays one line. */
const kurz = (name: string, max = 34) => { const t = name.trim(); return `„${t.length > max ? t.slice(0, max - 1).trimEnd() + '…' : t}“`; };
/** What prints right now, as one sentence with the end; undefined when nothing runs. The greeting of Heute says it too. */
export function laufsatz(laeufe: readonly Lauf[], now: number): string | undefined {
  const reihe = [...laeufe].sort((a, b) => (a.ende ?? Infinity) - (b.ende ?? Infinity)), l = reihe[0], n = reihe.length; if (!l) return undefined;
  const wann = umWann(l.ende, now);
  return n > 1 ? `${wort(n)} Drucke laufen${wann ? `, ${wann} ist der erste fertig` : ''}.`
    : l.zustand === 'pause' ? `${kurz(l.name)} macht gerade Pause.` : l.zustand === 'beginnt' ? `${kurz(l.name)} beginnt gerade.` : wann ? `${kurz(l.name)} ist ${wann} fertig.` : `${kurz(l.name)} wird gerade gedruckt.`;
}
/** 27 December to 6 January: the days when one looks back. The picture is about the year that ends or has just ended. */
export function rueckblick(now: Date): { year: number; wende: boolean } | undefined {
  const m = now.getMonth(), d = now.getDate();
  if (m === 11 && d >= 27) return { year: now.getFullYear(), wende: d === 31 };
  if (m === 0 && d <= 6) return { year: now.getFullYear() - 1, wende: d === 1 };
  return undefined;
}
/** The book of `year` is open on `now`: is that the picture the start page announces these days? Only then the device notes
 *  it as seen. The book of another year, or any book outside the days of looking back, says nothing about the picture to come. */
export const merktBild = (year: number, now: Date): boolean => rueckblick(now)?.year === year;
/** A note read back on `now` can only be true once its year was looked back on, from 27 December of that year. A note for a
 *  later year was left by the book of the new year, opened before merktBild was asked: it would silence the picture at that
 *  year's end. src/ui/Startsatz.tsx does not count it and takes it away. */
export const merkerGilt = (year: number, now: Date): boolean => now.getTime() >= new Date(year, 11, 27).getTime();

/** What to do before a start that is possible but not without a remark (the reasons of druckplan). */
const VORHER: Record<string, string> = { 'Keine Rolle zugeordnet': ' Noch ist ihm keine Rolle zugeordnet.', 'Wartung überfällig': ' Vorher ist die Wartung dran.' };

/**
 * `ohneDruck`: the print is said right below already (the phone). Then its sentence comes last instead of first: whatever else
 * is true is said, but never that all is quiet. Undefined: a print runs, it is said below, and there is nothing else to say.
 */
export function startsatz(w: Startlage, now: Date, ohneDruck: true): Startsatz | undefined;
export function startsatz(w: Startlage, now: Date, ohneDruck?: false): Startsatz;
export function startsatz(w: Startlage, now: Date, ohneDruck?: boolean): Startsatz | undefined;
export function startsatz(w: Startlage, now: Date, ohneDruck = false): Startsatz | undefined {
  const t = now.getTime(), blick = rueckblick(now), jahr = blick && w.jahr?.year === blick.year && w.bildGesehen !== blick.year && w.jahr.archived + w.jahr.prints > 0 ? w.jahr : undefined;
  // (a year of prints without a project has a book and no picture: it is told as what it is)
  const jahresbild = (): Startsatz => ({ text: !hatBild(jahr!) ? `Dein Jahr ${jahr!.year}: ${jahr!.prints === 1 ? 'ein Druck' : `${jahr!.prints} Drucke`}. Blättere darin.` : jahr!.archived > 1 ? `${wort(jahr!.archived)} Projekte hast du ${jahr!.year} fertig gebaut. Dein Jahresbild ist da.` : `Dein Jahr ${jahr!.year} gibt es jetzt als Bild.`, ziel: { art: 'jahrbuch', jahr: jahr!.year } });
  // (the time was an estimate: a print its printer still works on runs, it is not asked for)
  const faellig = w.prints.filter((p) => p.status === 'läuft' && p.resultDue && !w.laeufe.some((l) => l.printId === p.id));
  const frage: Startsatz | undefined = faellig.length === 1 ? { text: `${kurz(faellig[0].name)} müsste fertig sein. Wie ist der Druck geworden?`, ziel: { art: 'druck', printId: faellig[0].id } }
    : faellig.length > 1 ? { text: `${wort(faellig.length)} Drucke müssten fertig sein. Wie sind sie geworden?`, ziel: { art: 'welt', welt: 'druck' } } : undefined;
  if (frage && !ohneDruck) return frage;
  if (jahr && blick!.wende) return jahresbild();
  const laeuft = laufsatz(w.laeufe, t);
  if (!ohneDruck && laeuft) return { text: laeuft, ziel: { art: 'welt', welt: 'druck' } };
  if (w.jahrestag) return { text: `${w.jahrestag.anlass} wurde ${kurz(w.jahrestag.name)} fertig.`, ziel: { art: 'bericht', projectId: w.jahrestag.projectId } };
  if (w.geschafft && !frage) return { text: now.getHours() >= 16 ? 'Alles für heute erledigt. Schönen Feierabend.' : 'Alles für heute erledigt. Der Tag gehört dir.', ziel: { art: 'welt', welt: 'heute' } };
  if (w.heute.length === 1) return { text: w.ueberfaellig ? `Eine Aufgabe wartet noch: ${kurz(w.heute[0].title)}.` : `Heute steht nur eins an: ${kurz(w.heute[0].title)}.`, ziel: { art: 'welt', welt: 'heute' } };
  if (w.heute.length > 1) return { text: `${wort(w.heute.length)} Aufgaben ${w.ueberfaellig === w.heute.length ? 'warten auf dich' : 'für heute'}, zuerst ${kurz(w.heute[0].title, 28)}.`, ziel: { art: 'welt', welt: 'heute' } };
  if (jahr) return jahresbild();   // (after the tasks: eleven days long it must not hide what is due)
  if (w.bereit) return { text: w.bereit.grund ? `${kurz(w.bereit.name)} wartet auf den Start.${VORHER[w.bereit.grund] ?? (w.bereit.grund.includes(' trocknet noch ') ? ` ${w.bereit.grund}.` : '')}` : `${kurz(w.bereit.name)} kann in den Druck. Rolle und Drucker sind bereit.`, ziel: { art: 'projekt', projectId: w.bereit.projectId } };
  const offen = w.projects.filter((p) => !p.deletedAt && !p.archivedAt && !p.isTemplate), amDruck = new Set(w.prints.flatMap((p) => (p.status === 'läuft' && p.projectId ? [p.projectId] : []))),
    vorn = offen.filter((p) => p.progress < 100 && !amDruck.has(p.id)).sort((a, b) => b.progress - a.progress)[0], fertig = offen.find((p) => p.progress >= 100);
  if (vorn && vorn.progress >= 50) return { text: `${kurz(vorn.name)} ist bei ${Math.round(vorn.progress)} %. Zeit zum Weiterbauen.`, ziel: { art: 'projekt', projectId: vorn.id } };
  if (frage || w.laeufe.length) return frage;
  // (done and not closed yet: said only where nothing is left to build on, it may stand like that for weeks)
  if (fertig) return { text: `${kurz(fertig.name)} ist fertig. Kommt es ins Archiv?`, ziel: { art: 'projekt', projectId: fertig.id } };
  if (vorn) return { text: `Alles ruhig. ${kurz(vorn.name)} wartet, bis du Lust hast.`, ziel: { art: 'projekt', projectId: vorn.id } };
  return { text: w.projects.some((p) => !p.deletedAt) ? 'Die Werkbank ist frei. Was baust du als Nächstes?' : 'Die Werkbank ist frei. Womit fängst du an?', ziel: { art: 'neu', was: 'projekt' } };
}
