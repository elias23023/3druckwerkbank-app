import type { Device, EnergyEntry, PrintJob, Settings, Spool, Task, WeatherHour } from '../types';
import { druckplan } from './druckplan';
import type { Lauf } from './tagwerk';
import { fmtTime } from './format';
import { pvKw, tagWort } from './wetterrechnen';

const minute = 60_000;
const hour = 60 * minute;
const horizon = 48 * hour;
const positive = (n: number | undefined): n is number => n !== undefined && Number.isFinite(n) && n > 0;
const ceilMinute = (ms: number) => Math.ceil(ms / minute) * minute;

type Werkstatt = {
  devices: Device[]; prints: PrintJob[]; spools: Spool[];
  /** the open dryings: a spool in the dryer starts no print before it is dry */
  tasks?: readonly Task[];
  /** what runs now, with the end the printer reports (laeufe, src/lib/tagwerk.ts) */
  laeufe?: readonly Lauf[];
  settings: Pick<Settings, 'defaultPrinterId' | 'printerWatts'>;
};

/** Reuse the queue's checks for material, running jobs, maintenance and paused printers. */
export function solarVorgabe(workshop: Werkstatt, now: number) {
  const next = druckplan(workshop, now).queue.find(item => item.window);
  const printer = workshop.devices.find(d =>
    d.kind === 'drucker' && d.id === (next?.job.printerId ?? workshop.settings.defaultPrinterId));
  const configured = workshop.settings.printerWatts;
  const power = positive(printer?.wattage) ? { watts: printer.wattage, source: printer.name }
    : positive(configured) ? { watts: configured, source: 'Einstellungen' }
    : { watts: 120, source: 'Richtwert' };
  return {
    name: next?.job.name, earliest: next?.window?.start ?? now,
    minutes: Math.ceil(next?.job.estimatedMinutes ?? 120), ...power,
  };
}

export function energieBilanz(entries: readonly EnergyEntry[], now: number) {
  const result = { messung: { wh: 0, count: 0 }, schaetzung: { wh: 0, count: 0 } };
  const from = now - 30 * 24 * hour;
  for (const entry of entries) {
    const time = Date.parse(entry.at);
    if (!(time >= from && time <= now) || !Number.isFinite(entry.wh) || entry.wh < 0) continue;
    if (entry.source !== 'messung' && entry.source !== 'schaetzung') continue;
    const group = result[entry.source];
    group.wh += entry.wh;
    group.count++;
  }
  return result;
}

interface SolarWindow {
  start: number;
  end: number;
  generatedWh: number;
  usableWh: number;
  demandWh: number;
  mark: { von: number; bis: number; text: string };
}
interface SolarInput {
  hours: readonly Pick<WeatherHour, 'time' | 'ghi' | 'isDay'>[];
  kwp: number;
  now: number;
  earliest?: number;
  minutes: number;
  watts: number;
}
type SolarResult = { problem: string; best?: undefined; first?: undefined }
  | { problem?: undefined; best: SolarWindow; first: SolarWindow | null };

/** Hourly values follow the same buckets as the workshop's chart. An hour with excess PV
 * cannot compensate for a shortfall in another hour. No storage or baseload is assumed. */
export function solarplan({ hours, kwp, now, earliest = now, minutes, watts }: SolarInput): SolarResult {
  if (!positive(kwp)) return { problem: 'Die Anlagengröße fehlt.' };
  if (!Number.isInteger(minutes) || minutes < 1 || minutes > 2880) {
    return { problem: 'Bitte gib 1 bis 2.880 Minuten ein.' };
  }
  if (!positive(watts) || watts > 10000) return { problem: 'Bitte gib eine Leistung über 0 bis 10.000 W ein.' };
  const length = minutes * minute;
  const from = ceilMinute(Math.max(now, earliest));
  const until = now + horizon;
  if (!Number.isFinite(from) || from + length > until) return { problem: 'Der Druck passt nicht mehr in die nächsten 48 Stunden.' };
  const demandWh = watts * minutes / 60;
  const slots = new Map<number, { index: number; watts: number }>();
  const duplicates = new Set<number>();
  const starts = new Set([from, until - length]);
  hours.forEach((h, index) => {
    const time = Date.parse(h.time);
    if (!Number.isFinite(time) || time + hour <= from || time >= until) return;
    // At a spring clock change, JS can silently normalise a nonexistent local 02:00 to 03:00.
    if (/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(h.time) && new Date(time).getHours() !== Number(h.time.slice(11, 13))) return;
    if (slots.has(time)) duplicates.add(time);
    const power = pvKw(h.ghi, kwp) * 1000;
    if (!Number.isFinite(h.ghi) || h.ghi < 0 || !Number.isFinite(power)) return;
    slots.set(time, { index, watts: h.isDay ? power : 0 });
    // A sliding integral over piecewise-constant power changes slope only when either end
    // crosses an hourly boundary. Include both so even a 37-minute print is evaluated exactly.
    starts.add(time);
    starts.add(time + hour - length);
  });
  for (const duplicate of duplicates) slots.delete(duplicate);
  const sorted = [...slots.keys()].sort((a, b) => a - b);
  function evaluate(start: number): SolarWindow | null {
    const end = start + length;
    const initial = sorted.find(t => t <= start && t + hour > start);
    if (initial === undefined) return null;
    const first = slots.get(initial)!;
    let generatedWh = 0, usableWh = 0, bis = 0;
    for (let t = initial; t < end; t += hour) {
      const slot = slots.get(t);
      if (!slot) return null;
      const fraction = (Math.min(end, t + hour) - Math.max(start, t)) / hour;
      generatedWh += slot.watts * fraction;
      usableWh += Math.min(watts, slot.watts) * fraction;
      bis = slot.index + Math.min(1, (end - t) / hour);
    }
    const von = first.index + (start - initial) / hour;
    return { start, end, generatedWh, usableWh: Math.min(demandWh, usableWh), demandWh,
      mark: { von, bis, text: 'Druckfenster' } };
  }

  let best: SolarWindow | null = null, first: SolarWindow | null = null;
  for (const start of [...starts].sort((a, b) => a - b)) {
    if (start < from || start + length > until) continue;
    const slot = evaluate(start);
    if (!slot) continue;
    if (start === from) first = slot;
    // Prefer the earlier start when both would yield the same useful energy for the print.
    if (!best || slot.usableWh > best.usableWh + 1e-8) best = slot;
  }
  if (!best) return { problem: 'Für die ganze Druckdauer fehlen zusammenhängende Wetterstunden.' };
  if (!best.usableWh) return { problem: 'Für diesen Druck ist in den verfügbaren Stunden kein Solarertrag zu erwarten.' };
  return { best, first };
}

/** How much of the print the sun carries in this window, in whole percent (never more than it is). */
export const solarProzent = (w: Pick<SolarWindow, 'usableWh' | 'demandWh'>): number => Math.floor((100 * w.usableWh) / w.demandWh + 1e-8);
export interface Sonnenfenster { start: number; end: number; prozent: number }
/**
 * When the next print of the plan gets its sun. The one answer for the card of the day, the band of Heute and the world
 * Wetter: three hours of the plant's best yield on one page and the window of the next print on the other sent people to
 * two different days.
 */
export function sonnenfenster(workshop: Werkstatt & { settings: Pick<Settings, 'pvKwp'> }, hours: SolarInput['hours'], clock: number): Sonnenfenster | null {
  const kwp = workshop.settings.pvKwp; if (!positive(kwp) || !hours.length) return null;
  const now = ceilMinute(clock), v = solarVorgabe(workshop, now);
  const { best } = solarplan({ hours, kwp, now, earliest: v.earliest, minutes: v.minutes, watts: v.watts });
  return best ? { start: best.start, end: best.end, prozent: solarProzent(best) } : null;
}
/** "jetzt", "heute ab 13:01", "morgen ab 10:00", "Sa ab 09:30": where the window begins, as short as the card of the day needs it. */
export function fensterAb(start: number, now: Date): string {
  if (start <= ceilMinute(now.getTime())) return 'jetzt';
  const d = new Date(start), tag = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  return `${tagWort(tag, now)} ab ${fmtTime(d)}`;
}
