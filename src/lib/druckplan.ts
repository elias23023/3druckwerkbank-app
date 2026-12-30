import type { Device, PrintJob, Spool } from '../types';
import { fmtGrams, fmtTime } from './format';
import { ueberfaellig } from './tagwerk';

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

export const WARTUNG_UEBER = 'Wartung überfällig';

/** Project the stored queue, in its existing priority order. Never move a job or book material here.
 *  A printer has one lane and each physical spool can feed just one lane at a time. */
export function druckplan({ devices, prints, spools }: Werkstatt, now: number): Druckfolge {
  const printers = new Map(devices.filter(d => d.kind === 'drucker').map(d => [d.id, d]));
  const active = prints.filter(p => p.status === 'läuft');
  const waiting = prints.filter(p => p.status === 'wartend').sort((a, b) => a.queueOrder - b.queueOrder);
  const printerEnd = new Map<string, number>();
  const held = new Set<string>();
  const blockedSpools = new Set<string>();
  const slots = new Map<string, Window[]>();

  // enqueuePrint already reserved these grams. Count them once, in queue order. Keep other reservations intact.
  const reserved = new Map<string, number>();
  for (const p of [...active, ...waiting]) {
    if (p.spoolId) reserved.set(p.spoolId, (reserved.get(p.spoolId) ?? 0) + positive(p.gramsPlanned));
  }
  const grams = new Map(spools.map(s => {
    const other = Math.max(0, positive(s.reservedGrams) - (reserved.get(s.id) ?? 0));
    return [s.id, Math.max(0, positive(s.remainingGrams) - other)];
  }));
  const running = active.map((job): Druckfenster => {
    const start = millis(job.startedAt);
    const end = start + duration(job);
    const known = start <= now && end > start && validTime(end);
    const window = known ? { start, end } : undefined;
    const reason = active.some(p => p !== job && p.printerId === job.printerId) ? 'Zwei Drucke auf einem Drucker'
      : job.spoolId && active.some(p => p !== job && p.spoolId === job.spoolId) ? 'Rolle auf zwei Druckern belegt'
      : job.resultDue || (known && end <= now) ? 'Ergebnis buchen'
      : !known ? 'Endzeit unbekannt' : undefined;
    if (reason) held.add(job.printerId);
    else printerEnd.set(job.printerId, end);
    if (job.spoolId) {
      if (reason || !window) blockedSpools.add(job.spoolId);
      else slots.set(job.spoolId, [window]);
      grams.set(job.spoolId, Math.max(0, (grams.get(job.spoolId) ?? 0) - positive(job.gramsPlanned)));
    }
    return { job, window, ready: false, reason };
  });

  const queue = waiting.map((job): Druckfenster => {
    const { printerId, spoolId } = job;
    const printer = printers.get(printerId);
    // Pausing a job does not release its reserved grams. Only moving it back or removing it does.
    const remaining = spoolId ? grams.get(spoolId) : undefined;
    if (spoolId && remaining !== undefined) grams.set(spoolId, Math.max(0, remaining - positive(job.gramsPlanned)));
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
    if (!duration(job)) return block('Dauer fehlt');
    if (spoolId && remaining === undefined) return block('Rolle fehlt');
    if (spoolId && blockedSpools.has(spoolId)) return block('Rolle belegt · Ende offen');
    if (remaining !== undefined && remaining < job.gramsPlanned) {
      const missing = job.gramsPlanned - remaining;
      return block(fmtGrams(missing) + (missing === 1 ? ' fehlt' : ' fehlen') + ' auf der Rolle');
    }

    const earliest = printerEnd.get(printerId) ?? now;
    const used = spoolId ? slots.get(spoolId) ?? [] : [];
    const window = freeSlot(used, earliest, duration(job));
    if (!window) return block('Dauer prüfen');
    if (spoolId) slots.set(spoolId, used);
    printerEnd.set(printerId, window.end);
    const reason = window.start > earliest ? 'Verschoben · Rolle zuerst anderweitig belegt'
      : !spoolId && job.gramsPlanned > 0 ? 'Keine Rolle zugeordnet'
      // (round 3) overdue maintenance warns, it does not block: a start entered here only records what happened at the printer
      : printer.maintenance.some(m => ueberfaellig(m, now)) ? WARTUNG_UEBER
      : printer.maintenance.some(m => ueberfaellig(m, window.end)) ? 'Wartung vor Druckende fällig' : undefined;
    return { job, window, ready: window.start === now, reason };
  });
  return { running, queue };
}

const calendarDay = new Intl.DateTimeFormat('de-AT', { day: '2-digit', month: '2-digit' });
export function fensterText({ start, end }: Window, now: number) {
  const today = new Date(now).toDateString();
  const stamp = (n: number) => {
    const d = new Date(n);
    return (d.toDateString() === today ? '' : calendarDay.format(d) + ' ') + fmtTime(d);
  };
  return stamp(start) + ' – ' + stamp(end);
}

export type Ergebnis = NonNullable<PrintJob['result']> | 'abgebrochen' | 'offen';
interface Filter { days?: number; printerId?: string; result?: Ergebnis }

/** Only an actual start makes a cancellation a print. Finishing is confirmed by hand, so elapsed
 *  wall time up to confirmation is not a measurement of printer use. */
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
    if (!cancelled) minutes += positive(job.estimatedMinutes);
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
  return { rows, counts, rated, success, minutes, grams, failedGrams, measured };
}

/** Estimated energy of finished prints in kWh: print time x the printer's power, the formula of the print's sheet.
 *  A cancelled print has no known print time and counts nothing. */
export function druckenergie(rows: readonly { job: PrintJob; result: Ergebnis }[], devices: readonly Device[], watts: number) {
  const power = new Map(devices.map(d => [d.id, d.wattage]));
  let wh = 0;
  for (const { job, result } of rows) {
    if (result === 'abgebrochen') continue;
    wh += positive(job.estimatedMinutes) / 60 * positive(power.get(job.printerId) ?? watts);
  }
  return wh / 1000;
}

/** Which running print the print world shows when the person picked none: the one that needs them first.
 *  A print whose result is due comes before one that still runs, the standard printer before the others. */
export function hauptdruck(running: readonly PrintJob[], standard?: string, pick?: string) {
  const first = (list: readonly PrintJob[]) => list.find(p => p.printerId === standard) ?? list[0];
  return running.find(p => p.id === pick) ?? first(running.filter(p => p.resultDue)) ?? first(running);
}
