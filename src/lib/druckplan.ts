import type { Device, PrintJob, Spool, Task } from '../types';
import { fmtEur, fmtGrams, fmtNum, fmtTime, tagUhr } from './format';
import { druckStunden } from './buchung';
import { reserviert, rollenImDruck, teileVon } from './druckteile.ts';
import { ueberfaellig, type Lauf } from './tagwerk';

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
const millis = (iso?: string) => iso ? Date.parse(iso) : NaN;
const positive = (n?: number) => n !== undefined && Number.isFinite(n) && n > 0 ? n : 0;
const validTime = (time: number) => Number.isFinite(new Date(time).getTime());
const duration = (job: PrintJob) => positive(job.estimatedMinutes) * MINUTE;

interface Werkstatt {
  devices: readonly Device[];
  prints: readonly PrintJob[];
  spools: readonly Spool[];
  /** what runs now (laeufe, src/lib/tagwerk.ts): the end a printer reports counts before the estimate */
  laeufe?: readonly Lauf[];
  /** the open dryings (kind 'trocknung') say which spool is in the dryer and until when: every caller hands them in */
  tasks?: readonly Task[];
}
interface Window { start: number; end: number }
export interface Druckfenster {
  job: PrintJob;
  window?: Window;
  ready: boolean;
  reason?: string;
}
export interface Druckfolge {
  running: Druckfenster[];
  queue: Druckfenster[];
}

// Intervals are disjoint and sorted. A short job can fit before a reservation on a different printer.
function freeSlot(slots: Window[], start: number, length: number) {
  let i = 0;
  for (const slot of slots) {
    if (start + length <= slot.start) break;
    start = Math.max(start, slot.end);
    i++;
  }
  const window = { start, end: start + length };
  if (!validTime(window.end)) return;
  slots.splice(i, 0, window);
  return window;
}

/** The times at which any of several spools is taken, disjoint and sorted: a print waits until all of its spools are free. */
function gemeinsam(lists: Window[][]): Window[] {
  const out: Window[] = [];
  for (const w of lists.flat().sort((a, b) => a.start - b.start)) { const last = out[out.length - 1]; if (last && w.start < last.end) last.end = Math.max(last.end, w.end); else out.push({ ...w }); }
  return out;
}

export const WARTUNG_UEBER = 'Wartung überfällig';
/** A spool that was put away as used up feeds no print any more: the print waits until another one is chosen (it keeps its place in the queue). */
export const ROLLE_WEG = 'Rolle aufgebraucht';
const TROCKNET = ' trocknet noch bis ';
/** Is the spool still in the dryer? It warns, it does not lock: someone may have taken it out early. */
export const trocknetNoch = (reason?: string): boolean => !!reason?.includes(TROCKNET);
/** When a spool comes out of the dryer; a time that is over or unknown holds nothing up. */
export function imTrockner(tasks: readonly Pick<Task, 'kind' | 'spoolId' | 'done' | 'skipped' | 'due'>[], now: number): Map<string, number> {
  const bis = new Map<string, number>();
  for (const t of tasks) if (t.kind === 'trocknung' && t.spoolId && !t.done && !t.skipped && millis(t.due) > now) bis.set(t.spoolId, Math.max(bis.get(t.spoolId) ?? 0, millis(t.due)));
  return bis;
}
/** Is this a reason another spool solves? The surface then offers "Andere Rolle wählen" instead of a locked start. */
export const rolleWaehlen = (reason?: string): boolean => !!reason && (reason === ROLLE_WEG || reason === 'Rolle fehlt' || reason.endsWith(' auf der Rolle'));

/** Project the stored queue, in its existing priority order. Never move a job or book material here.
 *  A printer has one lane and each physical spool can feed just one lane at a time. */
export function druckplan({ devices, prints, spools, laeufe, tasks = [] }: Werkstatt, now: number): Druckfolge {
  const printers = new Map(devices.filter(d => d.kind === 'drucker').map(d => [d.id, d]));
  const active = prints.filter(p => p.status === 'läuft');
  const waiting = prints.filter(p => p.status === 'wartend').sort((a, b) => a.queueOrder - b.queueOrder);
  const printerEnd = new Map<string, number>();
  const held = new Set<string>();
  const blockedSpools = new Set<string>(); const weg = new Set(spools.filter(s => s.emptiedAt).map(s => s.id));
  const slots = new Map<string, Window[]>();
  const trocken = imTrockner(tasks, now);

  // enqueuePrint already reserved these grams. Count them once, in queue order. Keep other reservations intact.
  const reserved = new Map<string, number>();
  for (const p of [...active, ...waiting]) {
    for (const [id, g] of reserviert(p)) reserved.set(id, (reserved.get(id) ?? 0) + g);
  }
  const grams = new Map(spools.map(s => {
    const other = Math.max(0, positive(s.reservedGrams) - (reserved.get(s.id) ?? 0));
    return [s.id, Math.max(0, positive(s.remainingGrams) - other)];
  }));
  /** the spools that feed a print now: one that was taken out of it is free */
  const feeds = rollenImDruck;
  const running = active.map((job): Druckfenster => {
    const start = millis(job.startedAt);
    const gemeldet = job.resultDue ? undefined : laeufe?.find(l => l.printId === job.id)?.ende;
    const end = gemeldet === undefined ? start + duration(job) : Math.max(gemeldet, now + MINUTE);   // ("0 min left" is not done yet)
    const known = start <= now && end > start && validTime(end);
    const window = known ? { start, end } : undefined;
    const reason = active.some(p => p !== job && p.printerId === job.printerId) ? 'Zwei Drucke auf einem Drucker'
      : feeds(job).some(id => active.some(p => p !== job && feeds(p).includes(id))) ? 'Rolle auf zwei Druckern belegt'
      : job.resultDue || (known && end <= now) ? 'Ergebnis buchen'
      : !known ? 'Endzeit unbekannt' : undefined;
    if (reason) held.add(job.printerId);
    else printerEnd.set(job.printerId, end);
    for (const id of feeds(job)) {
      if (reason || !window) blockedSpools.add(id);
      else slots.set(id, [window]);
    }
    for (const [id, g] of reserviert(job)) grams.set(id, Math.max(0, (grams.get(id) ?? 0) - g));
    return { job, window, ready: false, reason };
  });

  const queue = waiting.map((job): Druckfenster => {
    const { printerId } = job;
    const printer = printers.get(printerId);
    // Pausing a job does not release its reserved grams. Only moving it back or removing it does.
    // A print with several spools needs every one of them: one that is missing or short holds it back.
    const rollen = [...reserviert(job)].map(([id, need]) => ({ id, need, remaining: grams.get(id) })), ohne = teileVon(job).some(x => !x.spoolId && positive(x.grams) > 0);
    for (const x of rollen) if (x.remaining !== undefined) grams.set(x.id, Math.max(0, x.remaining - x.need));
    const block = (reason: string): Druckfenster => {
      held.add(printerId);
      return { job, ready: false, reason };
    };
    if (job.waitReason) return block(job.waitReason);
    if (!printer) return block('Drucker fehlt');
    if (printer.status === 'offline') return block('Drucker offline');
    if (printer.status === 'wartung') return block('Drucker in Wartung');
    if (held.has(printerId)) return block('Vorheriger Druck offen');
    if (printer.status === 'druckt' && !printerEnd.has(printerId)) return block('Drucker belegt · Ende offen');
    if (rollen.some(x => weg.has(x.id))) return block(ROLLE_WEG);
    if (!duration(job)) return block('Dauer fehlt');
    if (rollen.some(x => x.remaining === undefined)) return block('Rolle fehlt');
    if (rollen.some(x => blockedSpools.has(x.id))) return block('Rolle belegt · Ende offen');
    const knapp = rollen.find(x => (x.remaining ?? 0) < x.need);
    if (knapp) {
      const missing = knapp.need - (knapp.remaining ?? 0);
      return block(fmtGrams(missing) + (missing === 1 ? ' fehlt' : ' fehlen') + ' auf der Rolle');
    }

    const earliest = printerEnd.get(printerId) ?? now;
    const belegt = gemeinsam(rollen.map(x => slots.get(x.id) ?? []));
    const frei = freeSlot([...belegt], earliest, duration(job));   // (when printer and spools are free, the dryer left aside)
    const nass = rollen.reduce<{ id: string; bis: number } | undefined>((a, x) => { const bis = trocken.get(x.id) ?? 0; return bis > (a?.bis ?? 0) ? { id: x.id, bis } : a; }, undefined);
    const wartet = frei && nass && nass.bis > frei.start ? nass : undefined;
    const window = wartet ? freeSlot(belegt, Math.max(earliest, wartet.bis), duration(job)) : frei;
    if (!frei || !window) return block('Dauer prüfen');
    for (const x of rollen) slots.set(x.id, gemeinsam([slots.get(x.id) ?? [], [window]]));
    printerEnd.set(printerId, window.end);
    const reason = wartet ? `${spools.find(s => s.id === wartet.id)?.label || 'Die Rolle'}${TROCKNET}${tagUhr(wartet.bis, now)}`
      : window.start > earliest ? 'Verschoben · Rolle zuerst anderweitig belegt'
      : ohne ? 'Keine Rolle zugeordnet'
      // (round 3) overdue maintenance warns, it does not block: a start entered here only records what happened at the printer
      : printer.maintenance.some(m => ueberfaellig(m, now)) ? WARTUNG_UEBER
      : printer.maintenance.some(m => ueberfaellig(m, window.end)) ? 'Wartung vor Druckende fällig' : undefined;
    return { job, window, ready: frei.start === now, reason };
  });
  return { running, queue };
}

/** "22:10 – 23:46", "22:10 – morgen 01:30", "Fr 01:30 – 03:06": a day is said once, where it changes (twice it took the room of the name). */
export function fensterText({ start, end }: Window, now: number) {
  const same = new Date(start).toDateString() === new Date(end).toDateString();
  return `${tagUhr(start, now)} – ${same ? fmtTime(new Date(end)) : tagUhr(end, now)}`;
}

export type Ergebnis = NonNullable<PrintJob['result']> | 'abgebrochen' | 'offen';
interface Filter { days?: number; printerId?: string; result?: Ergebnis }

/** Only an actual start makes a cancellation a print. Finishing is confirmed by hand, so elapsed wall time up to
 *  confirmation is not a measurement of printer use: `minutes` are the hours of druckStunden (src/lib/buchung.ts), from
 *  start to end and never more than the estimate, so a print that failed early or was cancelled counts what it really ran. */
export function druckhistorie(prints: readonly PrintJob[], now: number, filter: Filter = {}) {
  const since = filter.days ? now - filter.days * DAY : -Infinity;
  const rows: { job: PrintJob; at: number; result: Ergebnis }[] = [];
  let minutes = 0, grams = 0, failedGrams = 0, measured = 0;
  const counts: Record<Ergebnis, number> = { erfolg: 0, fehldruck: 0, nacharbeit: 0, abgebrochen: 0, offen: 0 };
  for (const job of prints) {
    if (filter.printerId && job.printerId !== filter.printerId) continue;
    const cancelled = job.status === 'abgebrochen' && Number.isFinite(millis(job.startedAt));
    if (!cancelled && job.status !== 'fertig' && job.status !== 'fehlgeschlagen') continue;
    const at = millis(job.finishedAt);
    if (at > now || at < since || (filter.days && !Number.isFinite(at))) continue;
    const result = cancelled ? 'abgebrochen' : job.status === 'fehlgeschlagen' ? 'fehldruck' : job.result ?? 'offen';
    if (filter.result && result !== filter.result) continue;
    rows.push({ job, at, result });
    counts[result]++;
    minutes += druckStunden(job) * 60;
    if (job.gramsUsed !== undefined && Number.isFinite(job.gramsUsed) && job.gramsUsed >= 0) {
      measured++;
      grams += job.gramsUsed;
      if (result === 'fehldruck') failedGrams += job.gramsUsed;
    }
  }
  const time = (at: number) => Number.isFinite(at) ? at : -Infinity;
  rows.sort((a, b) => time(b.at) - time(a.at));
  const rated = counts.erfolg + counts.fehldruck + counts.nacharbeit;
  const success = rated ? Math.round(counts.erfolg * 100 / rated) : undefined;
  return { rows, counts, rated, success, minutes: Math.round(minutes), grams, failedGrams, measured };
}

/** Estimated energy of booked prints in kWh: the hours a print took (druckStunden, src/lib/buchung.ts: from start to end where both
 *  are known and never more than the estimate, else the estimate) x the printer's power, the formula of the print's sheet.
 *  A print that failed early or was cancelled counts the hours it really ran; a cancelled one without a known time counts nothing. */
export function druckenergie(rows: readonly { job: PrintJob; result: Ergebnis }[], devices: readonly Device[], watts: number) {
  const power = new Map(devices.map(d => [d.id, d.wattage]));
  let wh = 0;
  for (const { job } of rows) wh += druckStunden(job) * (positive(power.has(job.printerId) ? power.get(job.printerId) : job.watts) || positive(watts));
  return wh / 1000;
}

/**
 * The line about the power under a history: what all these prints took by their hours, and beside it what a meter measured. One reading
 * is one reading: it never stands for the prints nobody measured. (`gemessen`, `kwh` in kWh)
 */
export const stromzeile = (kwh: number, gemessen: number, preis: number): string => [kwh > 0 ? `≈ ${fmtNum(kwh, 2)} kWh · ≈ ${fmtEur(kwh * preis)} Strom` : '', gemessen > 0 ? `${fmtNum(gemessen, 2)} kWh am Zähler gemessen` : ''].filter(Boolean).join(' · ');

/**
 * The sums of the energy log (Einstellungen): what a meter measured and what somebody estimated, each alone and never added up (a
 * guess beside a reading is no reading). An entry that does not say it was measured counts as an estimate. The euros of an entry
 * are its own: its kWh at the price it was entered with.
 */
export function stromsummen(eintraege: readonly { wh: number; pricePerKwh: number; source?: string }[]): Record<'gemessen' | 'geschaetzt', { kwh: number; eur: number }> {
  const out = { gemessen: { kwh: 0, eur: 0 }, geschaetzt: { kwh: 0, eur: 0 } };
  for (const e of eintraege) { const kwh = positive(e.wh) / 1000, zu = e.source === 'messung' ? out.gemessen : out.geschaetzt; zu.kwh += kwh; zu.eur += kwh * positive(e.pricePerKwh); }
  return out;
}
/** … in words, a sum only where something stands: "Gemessen: 0,50 kWh · € 0,15. Geschätzt: 0,30 kWh · € 0,09"; '' while the log is empty. */
export const stromsummenSatz = (s: ReturnType<typeof stromsummen>): string => [s.gemessen.kwh > 0 ? `Gemessen: ${fmtNum(s.gemessen.kwh, 2)} kWh · ${fmtEur(s.gemessen.eur)}` : '', s.geschaetzt.kwh > 0 ? `Geschätzt: ${fmtNum(s.geschaetzt.kwh, 2)} kWh · ${fmtEur(s.geschaetzt.eur)}` : ''].filter(Boolean).join('. ');

/** What the main panel says about the print it shows. Ring and pill follow the printer where it reports work (`live`), so they
 *  never say „Zeit abgelaufen“ beside a live percent; the CALL always follows the print: a result that is due is booked through
 *  the amber button whatever the printer reports, as the island's sign and the plan row say. */
export function hauptstand(due: boolean, live: boolean) {
  return { faellig: due && !live, buchen: due };
}

/** The start button of an idle printer. Heavy only for a clean start while no result waits: a start against a warning
 *  (overdue maintenance, a spool in the dryer, no spool) is plain glass and the warning stands beside it. */
export function startknopf(slot: Pick<Druckfenster, 'ready' | 'reason'>, due = 0) {
  return { primary: slot.ready && !slot.reason && !due, text: slot.ready && (slot.reason === WARTUNG_UEBER || trocknetNoch(slot.reason)) ? 'Start trotzdem eintragen' : 'Start eintragen' };
}

/** Which running print the print world shows when the person picked none: the one that needs them first.
 *  A print whose result is due comes before one that still runs, the standard printer before the others. */
export function hauptdruck(running: readonly PrintJob[], standard?: string, pick?: string) {
  const first = (list: readonly PrintJob[]) => list.find(p => p.printerId === standard) ?? list[0];
  return running.find(p => p.id === pick) ?? first(running.filter(p => p.resultDue)) ?? first(running);
}

