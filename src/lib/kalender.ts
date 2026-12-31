/**
 * One appointment as a calendar file (iCalendar, RFC 5545), written here in the browser: no service is asked, the file goes to the
 * calendar the person opens it with. Pure (scripts/termin-test.mjs).
 *
 * The moment is written in UTC ("…Z"): it was reckoned from the clock on the wall when it was entered, summer time included, so
 * every calendar shows the right hour in its own zone and no table of time zones has to travel with the file. A whole day is a
 * date without a zone. A reminder rings at its time; an appointment follows what the calendar does by itself.
 */
export interface Kalendereintrag { id: string; title: string; /** as stored: a moment, or with `allDay` the day in its first ten characters */ at: string; allDay?: boolean; erinnerung?: boolean; notiz?: string }

const STUNDE = 3600_000;
const text = (s: string) => s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r\n|\r|\n/g, '\\n').replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, '');
const stempel = (t: number) => new Date(t).toISOString().replace(/[-:]|\.\d{3}/g, '');
/** Lines longer than 75 bytes go on in the next line behind a space; a letter of several bytes is never cut. */
function falten(zeile: string): string {
  const enc = new TextEncoder(); let out = '', n = 0;
  for (const c of zeile) { const b = enc.encode(c).length; if (n + b > 75) { out += '\r\n '; n = 1; } out += c; n += b; }
  return out;
}
export function kalenderdatei(e: Kalendereintrag, jetzt: number): string {
  const tag = e.at.slice(0, 10), start = Date.parse(e.at);
  const zeit = e.allDay
    ? [`DTSTART;VALUE=DATE:${tag.replace(/-/g, '')}`, `DTEND;VALUE=DATE:${new Date(Date.parse(`${tag}T00:00:00Z`) + 24 * STUNDE).toISOString().slice(0, 10).replace(/-/g, '')}`]
    : [`DTSTART:${stempel(start)}`, `DTEND:${stempel(start + (e.erinnerung ? STUNDE / 4 : STUNDE))}`];
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//3Druckwerkbank//Termine//DE', 'CALSCALE:GREGORIAN', 'BEGIN:VEVENT', `UID:${e.id.replace(/[^\w-]/g, '-')}@3druckwerkbank.com`, `DTSTAMP:${stempel(jetzt)}`, ...zeit,
    `SUMMARY:${text(e.title)}`, ...(e.notiz ? [`DESCRIPTION:${text(e.notiz)}`] : []),
    ...(e.erinnerung ? ['BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${text(e.title)}`, `TRIGGER:${e.allDay ? 'PT9H' : 'PT0S'}`, 'END:VALARM'] : []),
    'END:VEVENT', 'END:VCALENDAR', ''].map(falten).join('\r\n');
}
/** "Paket-abholen.ics": letters, digits and dashes, whatever the title says. */
export const kalendername = (title: string): string => `${title.normalize('NFC').replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-+|-+$/g, '').slice(0, 50) || 'Termin'}.ics`;
/** The planned end of a project as a whole day; undefined without one, and for a project that is closed. */
export function endEintrag(p: { id: string; name: string; plannedEnd?: string; archivedAt?: string }): Kalendereintrag | undefined {
  return p.archivedAt || !/^\d{4}-\d{2}-\d{2}/.test(p.plannedEnd ?? '') ? undefined : { id: `ende-${p.id}`, title: `${p.name}: Endtermin`, at: p.plannedEnd!, allDay: true };
}
/** Hands the browser the file; it opens or saves it (the calendar of the computer or phone takes it from there). */
export function gibKalenderdatei(e: Kalendereintrag) {
  const url = URL.createObjectURL(new Blob([kalenderdatei(e, Date.now())], { type: 'text/calendar;charset=utf-8' })); const a = document.createElement('a');
  a.href = url; a.download = kalendername(e.title); a.click(); setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
