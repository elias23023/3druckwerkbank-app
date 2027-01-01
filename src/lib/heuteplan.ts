/**
 * What Heute says about the day (pure reckoning: no store, no React, no clock of its own, so it can be checked without a
 * browser: scripts/heuteplan-test.mjs).
 *
 * `tagesAufgaben`  the open tasks in the order of the day: overdue first (the oldest first), then what is due today by its
 *                  hour, then tasks without a date in the order made by hand, then what is due later.
 * `heuteErledigt`  the tasks ticked today (a tick carries its time since 30.12.; older ticks are not listed).
 * `projektTermine` the dates a person gave a project (Geplanter Start, Endtermin). They are whole days: the form stores the
 *                  day as UTC midnight, so the day is read from the text, not from the local clock.
 * `terminLage`     where an appointment or a reminder stands now, and when it stops saying anything.
 * `ansteht`        one list of what comes up: appointments, project dates, maintenance. Overdue first, then by time.
 * `tagessatz`      one sentence for the greeting: the next thing to do, in the evening what the day brought.
 * `alsNaechstes`   the card "Als Nächstes" of the phone's Start: what has a date within a week, of every kind.
 * `hake`, `aufMorgen`, `hakenHinweis`, `wartungHinweis`  what the task actions of the store do (toggleTask, postponeTask and
 *                  the words of their hints), reckoned here so the rules can be checked: a drying is not moved to tomorrow,
 *                  and a tick taken back gives the spool its earlier date.
 * `spaetWort`      words of the surface that follow a rule.
 *
 * What has an hour stands on the band of the day (src/lib/tagesband.ts).
 */
import type { Appointment, PrintJob, Project, Spool, Task, TaskKind } from '../types';
import { genannt } from './rueckgaengig.ts';
import type { wartungsTermine } from './tagwerk';   // (type only: the callers hand the list in, so this file runs without a bundler)

/** maintenance that is due: what `wartungsTermine(devices, now, hours)` of src/lib/tagwerk.ts answers */
export type Wartungsliste = ReturnType<typeof wartungsTermine>;

const uhr = new Intl.DateTimeFormat('de-AT', { hour: '2-digit', minute: '2-digit' });
const datum = new Intl.DateTimeFormat('de-AT', { day: 'numeric', month: 'numeric' });
const mitJahr = new Intl.DateTimeFormat('de-AT', { day: 'numeric', month: 'numeric', year: 'numeric' });
/** "17.11."; with its year once the same day and month could be meant twice (more than eleven months ahead) */
const tagwort = (at: number, now: Date) => (at >= new Date(now.getFullYear(), now.getMonth() + 11, now.getDate()).getTime() ? mitJahr : datum).format(at);
const ms = (iso?: string) => { const t = iso ? new Date(iso).getTime() : NaN; return Number.isFinite(t) ? t : undefined; };
const mitternacht = (now: Date, plus = 0) => new Date(now.getFullYear(), now.getMonth(), now.getDate() + plus).getTime();

const KIND: Record<TaskKind, string> = { allgemein: 'Aufgabe', druck: 'Druck', wartung: 'Wartung', nacharbeit: 'Nacharbeit', einkauf: 'Einkauf', trocknung: 'Trocknung' };
/** the kind of a task as a word of the surface (the stored values are lower-case keys) */
export const kindWort = (k?: string) => (k && Object.hasOwn(KIND, k) ? KIND[k as TaskKind] : 'Aufgabe');

/** "in 20 min", "in 3 h", "seit 2 h", "seit 3 Tagen": how far an hour is away, short enough for the second line of a row */
export function abstand(at: number, now: number): string {
  const min = Math.round(Math.abs(at - now) / 60_000), vor = at < now;
  const wie = min < 1 ? '' : min < 60 ? `${min} min` : min < 36 * 60 ? `${Math.round(min / 60)} h` : `${Math.round(min / 1440)} Tagen`;
  return !wie ? 'jetzt' : vor ? `seit ${wie}` : `in ${wie}`;
}

export type Lage = 'ueber' | 'heute' | 'ohne' | 'spaeter';
export interface Aufgabenzeile { t: Task; lage: Lage; at?: number; /** "seit 2 h", "13:40", "morgen 09:00", "17.11." */ wann: string }
export interface Tagesaufgaben { zeilen: Aufgabenzeile[]; offen: number; /** overdue or due today */ heute: number; ueber: number }

const RANG: Record<Lage, number> = { ueber: 0, heute: 1, ohne: 2, spaeter: 3 };
export function tagesAufgaben(tasks: readonly Task[], now: Date): Tagesaufgaben {
  const t0 = now.getTime(), morgen = mitternacht(now, 1), ueberm = mitternacht(now, 2);
  const zeilen = tasks.filter((t) => !t.done && !t.skipped).map((t, i): Aufgabenzeile & { i: number } => {
    const at = ms(t.due);
    const lage: Lage = at === undefined ? 'ohne' : at < t0 ? 'ueber' : at < morgen ? 'heute' : 'spaeter';
    const wann = at === undefined ? '' : lage === 'ueber' ? abstand(at, t0) : lage === 'heute' ? uhr.format(at) : at < ueberm ? `morgen ${uhr.format(at)}` : tagwort(at, now);
    return { t, lage, at, wann, i };
  }).sort((a, b) => RANG[a.lage] - RANG[b.lage] || (a.lage === 'ohne' ? a.t.order - b.t.order : (a.at ?? 0) - (b.at ?? 0)) || a.i - b.i)
    .map(({ t, lage, at, wann }) => ({ t, lage, at, wann }));
  const ueber = zeilen.filter((z) => z.lage === 'ueber').length;
  return { zeilen, offen: zeilen.length, ueber, heute: ueber + zeilen.filter((z) => z.lage === 'heute').length };
}

/** ticked today, the latest first */
export function heuteErledigt(tasks: readonly Task[], now: Date): Task[] {
  const ab = mitternacht(now), bis = mitternacht(now, 1);
  return tasks.filter((t) => { const at = ms(t.doneAt); return t.done && at !== undefined && at >= ab && at < bis; }).sort((a, b) => (ms(b.doneAt) ?? 0) - (ms(a.doneAt) ?? 0));
}

/** the local midnight of the day a project date names ("2026-11-22T00:00:00.000Z" is 22 Nov, wherever the browser stands) */
const tagVon = (iso?: string) => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso ?? ''); if (!m) return undefined; const t = new Date(+m[1], +m[2] - 1, +m[3]).getTime(); return Number.isFinite(t) ? t : undefined; };
/** "heute", "morgen", "in 3 Tagen", "seit gestern", "seit 4 Tagen" */
export function tagAbstand(tag: number, now: Date): string {
  const n = Math.round((tag - mitternacht(now)) / 86400_000);
  return n === 0 ? 'heute' : n === 1 ? 'morgen' : n > 1 ? `in ${n} Tagen` : n === -1 ? 'seit gestern' : `seit ${-n} Tagen`;
}

export interface Projekttermin { key: string; projectId: string; name: string; art: 'start' | 'ende'; at: number; late: boolean; wann: string; text: string }
type Projektkern = Pick<Project, 'id' | 'name' | 'plannedStart' | 'plannedEnd' | 'archivedAt' | 'deletedAt' | 'isTemplate' | 'stage'>;
/**
 * The dates of the running projects within `tage` days. An end date that has passed stays (the project is not closed yet);
 * a planned start only counts while the project is still an idea, and only from today on.
 */
export function projektTermine(projects: readonly Projektkern[], now: Date, tage = 14): Projekttermin[] {
  const heute = mitternacht(now), bis = mitternacht(now, tage + 1);
  const out: Projekttermin[] = [];
  for (const p of projects) {
    if (p.archivedAt || p.deletedAt || p.isTemplate || p.stage === 'Abgeschlossen') continue;
    const ende = tagVon(p.plannedEnd), start = tagVon(p.plannedStart);
    if (start !== undefined && p.stage === 'Idee' && start >= heute && start < bis) out.push({ key: `${p.id}:start`, projectId: p.id, name: p.name, art: 'start', at: start, late: false, wann: tagAbstand(start, now), text: `${p.name}: geplanter Start` });
    if (ende !== undefined && ende < bis) { const late = ende < heute; out.push({ key: `${p.id}:ende`, projectId: p.id, name: p.name, art: 'ende', at: ende, late, wann: tagAbstand(ende, now), text: `${p.name}: Endtermin` }); }
  }
  return out.sort((a, b) => a.at - b.at);
}

/** A reminder nobody ticked stands under „Außerdem“ for so many days after its time (a hobbyist may open the app only at the weekend), then it goes by itself. */
export const ERINNERT_TAGE = 7;
/**
 * Where an appointment stands now; undefined: it says nothing any more. An appointment is over an hour after it began (one for
 * the whole day with its day), nobody has to tidy it up. A reminder stays, as late, until it is ticked or ERINNERT_TAGE are over.
 */
export function terminLage(a: Pick<Appointment, 'at' | 'kind' | 'allDay' | 'doneAt'>, now: Date): { at: number; late: boolean; wann: string } | undefined {
  const t0 = now.getTime(), heute = mitternacht(now), morgen = mitternacht(now, 1), ueberm = mitternacht(now, 2), bleibt = a.kind === 'erinnerung';
  const at = a.allDay ? tagVon(a.at) : ms(a.at); if (at === undefined || a.doneAt) return undefined;
  if (at < (a.allDay ? heute : bleibt ? t0 : t0 - 3600_000)) return bleibt && at >= mitternacht(now, -ERINNERT_TAGE) ? { at, late: true, wann: a.allDay ? tagAbstand(at, now) : abstand(at, t0) } : undefined;
  // (just after midnight one that began before it is still on: it says „Gestern“)
  return { at, late: false, wann: at < morgen ? (a.allDay ? 'Heute' : `${at < heute ? 'Gestern ' : ''}${uhr.format(at)}`) : at < ueberm ? (a.allDay ? 'Morgen' : `Morgen ${uhr.format(at)}`) : tagwort(at, now) };
}

export interface Anstehend { key: string; art: 'termin' | 'projekt' | 'wartung'; at: number; late: boolean; wann: string; text: string; projectId?: string; deviceId?: string; wartungId?: string; terminId?: string; /** a reminder: it has a tick */ hakbar?: boolean }
/** What comes up, as one list. Maintenance as handed in (Heute: within three days, as before), project dates within two weeks, every appointment that is still to come. */
export function ansteht(w: { appointments: readonly Appointment[]; projects: readonly Projektkern[]; wartung: Wartungsliste }, now: Date): Anstehend[] {
  const termine: Anstehend[] = w.appointments.flatMap((a) => { const l = terminLage(a, now); return l ? [{ key: `a:${a.id}`, art: 'termin' as const, ...l, text: a.title, terminId: a.id, hakbar: a.kind === 'erinnerung' || undefined }] : []; });
  const projekt: Anstehend[] = projektTermine(w.projects, now).map((p) => ({ key: `p:${p.key}`, art: 'projekt' as const, at: p.at, late: p.late, wann: p.wann.charAt(0).toUpperCase() + p.wann.slice(1), text: p.text, projectId: p.projectId }));
  const wartung: Anstehend[] = w.wartung.map(({ d, m, at, late, tag }) => ({ key: `w:${m.id}`, art: 'wartung' as const, at, late, wann: late ? 'überfällig' : tag === 'Heute' ? uhr.format(at) : tag === 'Morgen' ? `Morgen ${uhr.format(at)}` : tag, text: `${d.name}: ${m.title}`, deviceId: d.id, wartungId: m.id }));
  return [...termine, ...projekt, ...wartung].sort((a, b) => Number(b.late) - Number(a.late) || a.at - b.at);
}

/**
 * One sentence for the greeting. `abend`: what the Tagwerk says about the day (src/lib/tagwerk.ts, `tagwerk().satz`), handed in
 * from 18:00 on; it speaks when nothing is overdue and nothing is due any more today. `druck`: when the running print is done, as a sentence.
 * The tasks stand right below with their hours: the greeting never repeats their first row, it says how much the day holds.
 */
export function tagessatz(w: { tasks: readonly Task[]; prints: readonly PrintJob[]; appointments?: readonly Appointment[] }, now: Date, o: { abend?: string; druck?: string; /** prints their printer still works on (`laeufe`, src/lib/tagwerk.ts): not finished, whatever the estimate says */ amWerk?: ReadonlySet<string> } = {}): string {
  const std = now.getHours();
  const wartet = w.prints.find((p) => p.status === 'läuft' && p.resultDue && !o.amWerk?.has(p.id));
  if (wartet) return `„${wartet.name}“ ist fertig gedruckt und wartet auf sein Ergebnis.`;
  const a = tagesAufgaben(w.tasks, now), nochHeute = a.zeilen.filter((z) => z.lage === 'heute'), letzte = nochHeute[nochHeute.length - 1];
  // (an appointment with an hour today that comes before the next task is what comes next)
  const termin = (w.appointments ?? []).flatMap((x) => { const l = terminLage(x, now); return l && !l.late && !x.allDay && l.at > now.getTime() && l.at < mitternacht(now, 1) ? [{ titel: x.title, at: l.at }] : []; }).sort((x, y) => x.at - y.at)[0];
  if (termin) return `${nochHeute.length && (nochHeute[0].at ?? 0) <= termin.at ? 'Heute noch' : 'Als Nächstes'}: ${termin.titel} (${abstand(termin.at, now.getTime())}).`;
  if (o.druck) return o.druck;
  if (a.ueber) return `${ANZAHL[a.ueber] ?? a.ueber} ${a.ueber === 1 ? 'Aufgabe ist' : 'Aufgaben sind'} überfällig${letzte ? `, ${`${ZAHL[nochHeute.length] ?? nochHeute.length} ${nochHeute.length === 1 ? 'ist' : 'sind'} heute noch dran`}` : ''}.`;
  if (letzte) return nochHeute.length === 1 ? `Heute steht nur eine Aufgabe an, bis ${uhr.format(letzte.at)}.` : `${ANZAHL[nochHeute.length] ?? nochHeute.length} Aufgaben für heute, die letzte um ${uhr.format(letzte.at)}.`;
  if (std >= 18 && o.abend) return o.abend;
  if (a.offen && std >= 5 && std < 21) return 'Für heute ist nichts fällig. Such dir etwas aus.';
  if (!a.offen && heuteErledigt(w.tasks, now).length) return 'Alles erledigt für heute.';
  return std < 5 || std >= 21 ? 'Die Werkstatt ruht. Morgen geht es weiter.' : std < 11 ? 'Ein guter Morgen, um etwas anzufangen.' : std < 18 ? 'Heute ist ein guter Tag, etwas zu erschaffen.' : 'Ein ruhiger Abend in der Werkstatt.';
}

const ANZAHL = ['', 'Eine', 'Zwei', 'Drei', 'Vier', 'Fünf', 'Sechs', 'Sieben', 'Acht', 'Neun', 'Zehn', 'Elf', 'Zwölf'], ZAHL = ANZAHL.map((x) => x.toLowerCase());

export interface Naechstes { key: string; art: 'druck' | 'termin' | 'wartung' | 'aufgabe' | 'projekt'; at: number; /** "Jetzt", "14:20", "Morgen", "16.11." */ t: string; text: string }
/**
 * What comes next, of every kind, within `tage` days: the end of a running print, appointments, maintenance, tasks with a
 * date and the dates of the projects. What is overdue stands first ("Jetzt"). `tasks`: the tasks that count (store: currentTasks);
 * `wartung`: `wartungsTermine(devices, now, tage * 24)`.
 */
export function alsNaechstes(w: { prints: readonly PrintJob[]; appointments: readonly Appointment[]; wartung: Wartungsliste; tasks: readonly Task[]; projects: readonly Projektkern[] }, now: Date, tage = 7): Naechstes[] {
  const t0 = now.getTime(), morgen = mitternacht(now, 1), ueberm = mitternacht(now, 2), bis = t0 + tage * 86400_000;
  const wann = (at: number) => (at < t0 ? 'Jetzt' : at < morgen ? uhr.format(at) : at < ueberm ? 'Morgen' : datum.format(at));
  const out: Naechstes[] = [];
  for (const p of w.prints) { const a = ms(p.startedAt); if (p.status !== 'läuft' || a === undefined) continue; const ende = a + Math.max(1, p.estimatedMinutes) * 60_000; out.push({ key: `d:${p.id}`, art: 'druck', at: ende, t: p.resultDue ? 'Jetzt' : wann(Math.max(ende, t0)), text: p.resultDue ? `Ergebnis buchen: ${p.name}` : `Druck fertig: ${p.name}` }); }
  for (const a of w.appointments) { const l = terminLage(a, now); if (l && l.at < bis) out.push({ key: `a:${a.id}`, art: 'termin', at: l.at, t: l.late ? 'Jetzt' : l.at < t0 ? l.wann : wann(l.at), text: a.title }); }
  for (const { d, m, at, late } of w.wartung) out.push({ key: `w:${m.id}`, art: 'wartung', at, t: wann(at), text: `${late ? 'Überfällig · ' : ''}${d.name}: ${m.title}` });
  for (const t of w.tasks) { const at = ms(t.due); if (!t.done && !t.skipped && at !== undefined && at < bis) out.push({ key: `t:${t.id}`, art: 'aufgabe', at, t: wann(at), text: `${at < t0 ? 'Überfällig · ' : ''}${t.title}` }); }
  for (const p of projektTermine(w.projects, now, tage)) out.push({ key: `p:${p.key}`, art: 'projekt', at: p.at, t: p.late ? 'Jetzt' : p.at < morgen ? 'Heute' : wann(p.at), text: `${p.late ? 'Überfällig · ' : ''}${p.text}` });
  return out.sort((a, b) => Math.max(a.at, t0) - Math.max(b.at, t0) || a.at - b.at);
}

/** A drying that names its spool: its `due` is the END OF THE DRYING (startDrying in src/store.ts; the material world reads it as such), not a date somebody chose. */
export const istTrocknung = (t: Pick<Task, 'kind' | 'spoolId'>): boolean => t.kind === 'trocknung' && !!t.spoolId;
/** "Auf morgen" is for tasks whose date is only a plan. Moving a drying would move the end of the drying on its spool. */
export const verschiebbar = (t: Pick<Task, 'kind' | 'spoolId'>): boolean => !istTrocknung(t);
/**
 * "Auf morgen": the task gets tomorrow 9:00. Answers THE SAME list when nothing moves (no such task, a drying), so the
 * store sets nothing and no hint "Auf morgen verschoben" appears (the undo compares references).
 */
export function aufMorgen(tasks: Task[], tid: string, now: Date): Task[] {
  const t = tasks.find((x) => x.id === tid); if (!t || !verschiebbar(t)) return tasks;
  const d = new Date(now); d.setDate(d.getDate() + 1); d.setHours(9, 0, 0, 0); const due = d.toISOString();
  return tasks.map((x) => (x.id === tid ? { ...x, due } : x));
}
/**
 * The tick of a task and its way back. Ticking a drying notes it on its spool (lastDriedAt = the time of the tick, the same
 * stamp as doneAt) and keeps on the task what the spool said before (`driedBefore`, '' = never dried). Unticking gives the
 * spool that earlier value back, but only while the spool still carries this tick's stamp: a drying entered by hand
 * afterwards ("Trocknung erfasst") stays. `spools` is only in the answer when a spool changed.
 */
export function hake(w: { tasks: Task[]; spools: Spool[] }, tid: string, at: string): { tasks: Task[]; spools?: Spool[] } {
  const t = w.tasks.find((x) => x.id === tid); if (!t) return { tasks: w.tasks };
  const sp = istTrocknung(t) ? w.spools.find((x) => x.id === t.spoolId) : undefined;
  if (!t.done) {
    const tasks = w.tasks.map((x) => (x.id === tid ? { ...x, done: true, skipped: false, doneAt: at, ...(sp ? { driedBefore: sp.lastDriedAt ?? '' } : {}) } : x));
    return sp ? { tasks, spools: w.spools.map((x) => (x.id === sp.id ? { ...x, lastDriedAt: at } : x)) } : { tasks };
  }
  const tasks = w.tasks.map((x) => (x.id === tid ? { ...x, done: false, skipped: false, doneAt: undefined, driedBefore: undefined } : x));
  const zurueck = !!sp && t.driedBefore !== undefined && !!t.doneAt && sp.lastDriedAt === t.doneAt;
  return zurueck ? { tasks, spools: w.spools.map((x) => (x.id === sp.id ? { ...x, lastDriedAt: t.driedBefore || undefined } : x)) } : { tasks };
}
/** The hint after a tick: a drying names its spool ("ASA Weiß ist getrocknet"), every other task its title („Werkbank aufräumen“ erledigt), so several ticks in a row are told apart. */
export function hakenHinweis(t: Pick<Task, 'kind' | 'spoolId' | 'title'> | undefined, spools: readonly Pick<Spool, 'id' | 'label'>[]): string {
  const name = t && istTrocknung(t) ? spools.find((x) => x.id === t.spoolId)?.label?.trim() : undefined;
  return name ? `${name} ist getrocknet` : `${genannt(t?.title, 'Aufgabe')} erledigt`;
}
/** The hint after a maintenance point was ticked: it names the point. */
export const wartungHinweis = (title?: string): string => (title?.trim() ? `„${title.trim()}“ erledigt` : 'Wartung abgehakt');

/** "überfällig seit 3 Tagen": the words of `ansteht().wann` behind "überfällig" (only the first letter goes down, nouns keep theirs). */
export const spaetWort = (wann: string): string => `überfällig ${wann.charAt(0).toLowerCase()}${wann.slice(1)}`;
