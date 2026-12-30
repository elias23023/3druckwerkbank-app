/**
 * The "Jetzt-Streifen" of the phone: the one print that matters right now, as pure reckoning (test: scripts/jetzt-test.mjs).
 *
 * Which print: one whose time is up and whose result waits goes first (the longest waiting of them), otherwise the running
 * print that ends soonest. `weitere` counts the others. Nothing runs: null, the strip is not there.
 * What runs comes from `laeufe` (src/lib/tagwerk.ts), as for the signs on the islands: the prints of the workshop by their
 * estimate, and what a connected Bambu printer reports itself (its own percent and rest; also a print nobody entered here).
 */
import type { Device, PrintJob } from '../types';
import type { Lauf } from './tagwerk';   // (type only: the caller hands the list in, so this file runs without a bundler)

export interface Jetzt {
  /** the print of the workshop; missing when only the printer itself reports it */
  printId?: string;
  /** its printer, when it is one of the workshop */
  deviceId?: string;
  name: string;
  /** the printer's name, '' when the device is gone or the name says it already */
  drucker: string;
  /** 0 to 100, whole */
  pct: number;
  /** ergebnis: the time is up, the result is not booked yet */
  zustand: Lauf['zustand'] | 'ergebnis';
  /** when it is done (ms); unknown while the printer pauses or prepares */
  ende?: number;
  /** other prints that run or wait for their result */
  weitere: number;
}

type Druck = Pick<PrintJob, 'id' | 'name' | 'status' | 'startedAt' | 'estimatedMinutes' | 'resultDue' | 'printerId'>;

export function jetztStreifen(prints: readonly Druck[], devices: readonly Pick<Device, 'id' | 'name'>[], laeufe: readonly Lauf[]): Jetzt | null {
  const ende = (p: Druck) => { const t = Date.parse(p.startedAt ?? ''); return Number.isFinite(t) ? t + Math.max(1, p.estimatedMinutes) * 60_000 : 0; };
  const faellig = prints.filter((p) => p.status === 'läuft' && p.resultDue).sort((a, b) => ende(a) - ende(b));
  // a print whose time is up here while the printer still works on it is ONE print: its report is not counted beside it
  const eigen = (id: string) => prints.some((p) => p.status === 'läuft' && !p.resultDue && p.printerId === id);
  const rest = laeufe.filter((l) => !l.printerId || eigen(l.printerId) || !faellig.some((p) => p.printerId === l.printerId));
  const n = faellig.length + rest.length; if (!n) return null;
  const drucker = (id: string | undefined) => devices.find((d) => d.id === id);
  if (faellig.length) { const p = faellig[0], d = drucker(p.printerId); return { printId: p.id, deviceId: d?.id, name: p.name, drucker: d?.name ?? '', pct: 100, zustand: 'ergebnis', ende: ende(p) || undefined, weitere: n - 1 }; }
  const l = [...rest].sort((a, b) => (a.ende ?? Infinity) - (b.ende ?? Infinity))[0], d = drucker(l.printerId);
  const p = prints.find((x) => x.status === 'läuft' && !x.resultDue && x.printerId === l.printerId && x.name === l.name);
  return { printId: p?.id, deviceId: d?.id, name: l.name, drucker: d && d.name !== l.name ? d.name : '', pct: Math.round(Math.min(1, Math.max(0, l.anteil)) * 100), zustand: l.zustand, ende: l.ende, weitere: n - 1 };
}

/** What only a printer itself knows: no print of the workshop runs or waits on it (Start: the card „Läuft gerade“ lists the others). */
export const nurDrucker = (prints: readonly Pick<Druck, 'status' | 'printerId'>[], laeufe: readonly Lauf[]): Lauf[] =>
  laeufe.filter((l) => !prints.some((p) => p.status === 'läuft' && p.printerId === l.printerId));

const uhr = new Intl.DateTimeFormat('de-AT', { hour: '2-digit', minute: '2-digit' }), tag = new Intl.DateTimeFormat('de-AT', { weekday: 'short' }), datum = new Intl.DateTimeFormat('de-AT', { day: 'numeric', month: 'numeric' });
/** When it is done, with the day when that is not today: "14:20", "morgen 02:20", "Sa 09:00", '' when unknown. */
export function fertigUm(ende: number | undefined, now: number): string {
  if (ende === undefined || !Number.isFinite(ende)) return '';
  const t = (ms: number) => { const d = new Date(ms); return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86_400_000; };   // (calendar days, so a change of the clock does not count)
  const n = t(ende) - t(now), h = uhr.format(ende);
  return n <= 0 ? h : n === 1 ? `morgen ${h}` : n < 7 ? `${tag.format(ende)} ${h}` : `${datum.format(ende)} ${h}`;
}

/** The line under the name. `fertig`: the hour as `fertigUm` writes it ("14:20"), '' when the end is unknown. */
export const jetztZeile = (j: Jetzt, fertig: string): string => [
  j.drucker, j.zustand === 'ergebnis' ? 'Zeit abgelaufen' : j.zustand === 'pause' ? 'Pause' : j.zustand === 'beginnt' ? 'Druck beginnt' : fertig ? `fertig ${fertig}` : 'druckt', j.weitere > 0 ? `+${j.weitere}` : '',
].filter(Boolean).join(' · ');

/** What the strip says to a screen reader, in one sentence. */
export function jetztSatz(j: Jetzt, fertig: string): string {
  const wer = j.drucker ? `${j.drucker}: ` : '';
  const mehr = j.weitere > 0 ? `, ${j.weitere === 1 ? 'ein weiterer Druck läuft' : `${j.weitere} weitere Drucke laufen`}` : '';
  if (j.zustand === 'ergebnis') return `${wer}${j.name}, Zeit abgelaufen. Ergebnis buchen${mehr}`;
  return `${wer}${j.name}, ${j.pct} %${j.zustand === 'pause' ? ', Pause' : j.zustand === 'beginnt' ? ', Druck beginnt' : fertig ? `, fertig ${fertig}` : ''}${mehr}`;
}
