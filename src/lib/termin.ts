/**
 * The fields of the appointment sheet (src/forms/TerminForm.tsx) and what is stored (pure: no store, no React, no clock of its own;
 * scripts/termin-test.mjs). A day and an hour are what the clock on the wall says: `new Date(y, m, d, h, min)` finds the moment
 * for it, in summer time and in winter time. An appointment for the whole day stores its day as UTC midnight and is read from the
 * text again, like the dates of a project (src/lib/heuteplan.ts), so it stays the same day wherever the browser stands.
 */
import type { Appointment } from '../types';

const zwei = (n: number) => String(n).padStart(2, '0');
/** "2026-12-31" of the local day, the value of a date field. */
export const tagText = (d: Date): string => `${String(d.getFullYear()).padStart(4, '0')}-${zwei(d.getMonth() + 1)}-${zwei(d.getDate())}`;
/** The same hour `n` days later, by the calendar: over the change of the clocks a day is 23 or 25 hours long, and 7 times 24 hours can end on the 8th day. */
export const inTagen = (n: number, ab: Date = new Date()): string => { const d = new Date(ab); d.setDate(d.getDate() + n); return d.toISOString(); };
const zeitText = (d: Date): string => `${zwei(d.getHours())}:${zwei(d.getMinutes())}`;

export interface Terminfelder { tag: string; /** '' = the whole day */ zeit: string }

/** What is stored for a day and an hour; undefined: the day cannot be read. */
export function terminZeit(f: Terminfelder): Pick<Appointment, 'at' | 'allDay'> | undefined {
  const t = /^(\d{4})-(\d{2})-(\d{2})$/.exec(f.tag), z = /^(\d{2}):(\d{2})/.exec(f.zeit); if (!t) return undefined;
  if (!z) return { at: `${f.tag}T00:00:00.000Z`, allDay: true };
  const d = new Date(+t[1], +t[2] - 1, +t[3], +z[1], +z[2]); return Number.isFinite(d.getTime()) ? { at: d.toISOString(), allDay: undefined } : undefined;
}
/** The fields of a stored appointment. */
export function terminFelder(a: Pick<Appointment, 'at' | 'allDay'>): Terminfelder {
  if (a.allDay) return { tag: a.at.slice(0, 10), zeit: '' };
  const d = new Date(a.at); return Number.isFinite(d.getTime()) ? { tag: tagText(d), zeit: zeitText(d) } : { tag: '', zeit: '' };
}
/** The hour that is stored when the chosen one does not exist on that day (the clocks go forward: 02:30 becomes 03:30), else undefined. */
export function andereZeit(f: Terminfelder): string | undefined { const z = terminZeit(f); if (!z || z.allDay) return undefined; const { zeit } = terminFelder(z); return zeit === f.zeit.slice(0, 5) ? undefined : zeit; }
/** What a new one starts with: the moment that was tapped on the band, else the next full hour, late in the evening tomorrow at nine. */
export function terminStart(now: Date, at?: number): Terminfelder {
  const d = new Date(at ?? now); if (at === undefined) { if (d.getHours() >= 21) { d.setDate(d.getDate() + 1); d.setHours(9, 0, 0, 0); } else d.setHours(d.getHours() + 1, 0, 0, 0); }
  return { tag: tagText(d), zeit: zeitText(d) };
}
/** Is the chosen time over? (the whole day: only once the day is) */
export const vorbei = (f: Terminfelder, now: Date): boolean => { const z = terminZeit(f); return !!z && (z.allDay ? f.tag < tagText(now) : new Date(z.at).getTime() < now.getTime() - 60_000); };

const wochentag = new Intl.DateTimeFormat('de-AT', { weekday: 'long' });
/** The days one tap away: today, tomorrow, the next Saturday (or Monday, where Saturday is that close), in a week. */
export function tagwahl(now: Date): { tag: string; wort: string }[] {
  const in_ = (n: number) => new Date(now.getFullYear(), now.getMonth(), now.getDate() + n, 12);
  const bis = (ziel: number) => (ziel - now.getDay() + 7) % 7; const ende = bis(6) > 1 ? bis(6) : bis(1) || 7;
  return [{ n: 0, wort: 'Heute' }, { n: 1, wort: 'Morgen' }, ...(ende < 7 ? [{ n: ende, wort: wochentag.format(in_(ende)) }] : []), { n: 7, wort: 'In einer Woche' }].map(({ n, wort }) => ({ tag: tagText(in_(n)), wort }));
}
