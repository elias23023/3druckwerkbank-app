let counter = 0;
export function id(prefix = 'x'): string {
  counter += 1;
  return `${prefix}-${Date.now().toString(36)}${counter.toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}
export const nowIso = () => new Date().toISOString();
/**
 * A day or a moment from foreign data, as the app writes them down itself: a year of four digits first, and a real date. Anything else is
 * none. The years outside are not harmless: "+275760-09-13" is the last day a browser can reckon with, and a print that starts then and
 * takes an hour ends on no day at all. That one print took every page from every member of its workshop.
 */
export const datumLesen = (v: unknown): string | undefined => (typeof v === 'string' && /^\d{4}-\d\d-\d\d/.test(v) && Number.isFinite(Date.parse(v)) ? v : undefined);
/** Control characters, invisible ones and those that turn the direction of writing: a name from a file or a printer must not be able to disguise itself. */
export const UNSICHTBAR = /[\u0000-\u001f\u007f-\u009f\u00ad\u061c\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufeff\ufff9-\uffff]/g;
/** A foreign name as it may be shown. (not the joiner of an emoji: in a name that is shown it does no harm) */
export const klarname = (name: string): string => name.replace(UNSICHTBAR, (c) => (c === '\u200d' ? c : ' ')).replace(/\s+/g, ' ').trim();
/** The name of a print as people say it: what the slicer hangs on its file is no part of it ("Vase.gcode.3mf" and "Vase" stood in one card). */
export const ohneEndung = (datei: string): string => datei.replace(/(\.gcode)?\.3mf$|\.gcode$|\.stl$/i, '');

const dateFmt = new Intl.DateTimeFormat('de-AT', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
const shortDate = new Intl.DateTimeFormat('de-AT', { day: '2-digit', month: '2-digit', year: 'numeric' });
const timeFmt = new Intl.DateTimeFormat('de-AT', { hour: '2-digit', minute: '2-digit' });
const dayShort = new Intl.DateTimeFormat('de-AT', { weekday: 'short' });

export const fmtLongDate = (d: Date) => dateFmt.format(d);
const kopfFmt = new Intl.DateTimeFormat('de-AT', { weekday: 'short', day: 'numeric', month: 'short' });
/** "Do, 31. Dez.": the day where the long date has no room. */
export const fmtTagKurz = (d: Date) => kopfFmt.format(d).replace('.,', ',');
export const fmtDate = (iso?: string) => { if (!iso) return '–'; const d = new Date(iso); return Number.isFinite(d.getTime()) ? shortDate.format(d) : '–'; };
/** "31.12.", and with its year once it is not this one ("31.12.25"): a short date in a list that may reach over the turn of the year. */
export const kurzTag = (iso: string | undefined, now = new Date()): string => { const s = fmtDate(iso), y = new Date(iso ?? NaN).getFullYear(); return s.length < 8 ? s : s.slice(0, 6) + (y === now.getFullYear() ? '' : s.slice(-2)); };
/** (a moment that is none reads "–", as in fmtDate: a page never stops because of a time it cannot write) */
const oder = (f: Intl.DateTimeFormat, iso: string | Date) => { const d = new Date(iso); return Number.isFinite(d.getTime()) ? f.format(d) : '–'; };
export const fmtTime = (iso: string | Date) => oder(timeFmt, iso);
export const fmtDayShort = (iso: string) => oder(dayShort, iso);
/** (what rounds to nothing is 0: -0,3 degrees read "-0 °C"; a minus is the real sign, not a hyphen that a line can break at) */
export const fmtNum = (n: number, digits = 0) => new Intl.NumberFormat('de-AT', { maximumFractionDigits: digits, minimumFractionDigits: digits }).format(Math.abs(n) < 0.5 / 10 ** digits ? 0 : n).replace('-', '−');
export const fmtEur = (n: number) => new Intl.NumberFormat('de-AT', { style: 'currency', currency: 'EUR' }).format(n);
// (the step to kilograms looks at the rounded value: 999,6 g is "1,00 kg", never "1 000 g")
export const fmtGrams = (g: number) => (Math.round(g) >= 1000 ? `${fmtNum(g / 1000, 2)} kg` : `${fmtNum(g)} g`);
export function fmtDuration(min: number): string {
  if (!Number.isFinite(min)) return '–';
  const m = Math.max(0, Math.round(min));
  const h = Math.floor(m / 60);
  const r = m % 60;
  if (h === 0) return `${r} min`;
  if (r === 0) return `${h} h`;
  return `${h} h ${r.toString().padStart(2, '0')} min`;
}
/** The local calendar day of a moment as a running number: two moments of one day have the same, midnight is the step. */
const dayNo = (ts: number) => { const d = new Date(ts); return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000; };
export function relTime(iso: string, now = Date.now()): string {
  const ts = new Date(iso).getTime(); if (!Number.isFinite(ts)) return '–';
  const diff = (ts - now) / 1000;
  const abs = Math.abs(diff);
  const past = diff < 0;
  const f = (n: number, u: string) => (past ? `vor ${n} ${u}` : `in ${n} ${u}`);
  if (abs < 60) return past ? 'gerade eben' : 'gleich';
  // the unit follows the rounded number: 59 min 40 s is "1 h", 23 h 40 min is a day, never "60 min" or "24 h"
  const min = Math.round(abs / 60); if (min < 60) return f(min, 'min');
  const h = Math.round(abs / 3600); if (h < 24) return f(h, 'h');
  // from a day on the calendar counts, not the elapsed hours: Wednesday 22:00 is not "gestern" on Friday morning.
  // (0 days: both ends of the 25-hour day when the clocks go back)
  const n = Math.abs(dayNo(ts) - dayNo(now));
  if (n === 0) return f(h, 'h');
  if (n === 1) return past ? 'gestern' : 'morgen';
  return n < 14 ? f(n, 'Tagen') : fmtDate(iso);
}
/** A moment with its day, for a sentence ("Start gestern 22:00"): "22:00" alone means today and nothing else. "heute 14:05", "gestern 22:00", "morgen 07:30", "am 28.12. um 22:00", in another year with it ("am 28.12.2025 um 22:00"); '–' without a date. */
export function wann(iso: string | undefined, now: number | Date = Date.now()): string {
  const d = new Date(iso ?? NaN), j = new Date(now); if (!Number.isFinite(d.getTime())) return '–';
  const n = dayNo(d.getTime()) - dayNo(j.getTime()), uhr = timeFmt.format(d);
  if (n >= -1 && n <= 1) return `${n === 0 ? 'heute' : n < 0 ? 'gestern' : 'morgen'} ${uhr}`;
  return `am ${d.getFullYear() === j.getFullYear() ? shortDate.format(d).slice(0, 6) : shortDate.format(d)} um ${uhr}`;
}
/** A time that may lie on another day, as short as a line of numbers needs it: "23:10", "morgen 01:30", "Sa 09:00", from a week away "14.01. 09:00". */
export function tagUhr(at: number | Date, now: number | Date = Date.now()): string {
  const d = new Date(at), n = dayNo(d.getTime()) - dayNo(new Date(now).getTime());
  return `${n === 0 ? '' : n === 1 ? 'morgen ' : n > 1 && n < 7 ? `${dayShort.format(d).replace('.', '')} ` : `${shortDate.format(d).slice(0, 6)} `}${timeFmt.format(d)}`;
}
/** A count with its noun in the right number: mehr(1, 'Projekt', 'Projekte') gives „1 Projekt“. The noun follows the number as it is shown (1,2 reads „1“). */
export const mehr = (n: number, one: string, many: string) => { const shown = fmtNum(n); return `${shown} ${shown === '1' ? one : many}`; };
/** The result of a print as the surface says it (the stored values are lower-case keys). */
const RESULT_LABEL: Record<string, string> = { erfolg: 'Erfolg', nacharbeit: 'Nacharbeit nötig', fehldruck: 'Fehldruck' };
export const resultLabel = (r?: string) => (r ? (Object.hasOwn(RESULT_LABEL, r) ? RESULT_LABEL[r] : r) : ''); // own keys only: "constructor" is no result
export const clamp = (n: number, a: number, b: number) => Math.min(b, Math.max(a, n));
export const fold = (s: string) => s.toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss');
/** Where a consumption value comes from, as the surface says it (stored: „messung“ / „schaetzung“). */
const SOURCE_LABEL: Record<string, string> = { messung: 'Messung', schaetzung: 'Schätzung' };
export const sourceLabel = (s?: string) => (s ? (Object.hasOwn(SOURCE_LABEL, s) ? SOURCE_LABEL[s] : s) : '');
