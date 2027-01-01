/**
 * The stamps that decide which of two bookings came first (`weighedAt`, `drawnAt`, `heldAt`, `hoursSetAt`, `takenAt`,
 * `handBookings[].at`; src/lib/zusammenfuehren.ts AMOUNTS) go by the clock of the server: a computer whose clock is an hour slow
 * would weigh a spool "before" the print the phone has just booked, and its grams would go off the scales' number once more.
 * What the user reads (when a print ended, the diary) stays the time of the device.
 * The difference comes from the head of any answer of the server (`Date`, whole seconds); a clock that is right within 5 s is left alone.
 * Kept in memory only: without an answer the device's clock holds, as before. Pure (test: scripts/serverzeit-test.mjs).
 *
 * The same difference tells the user when the clock of the device is wrong by five minutes or more (`uhrSatz`, shown among the hints):
 * what the user reads and what the year book counts (start and end of a print, "heute", the day of the weather) goes by that clock.
 * It is said only once two answers that lie AWAY apart agree within AGREE: one answer alone may carry an old date (a copy out of a
 * cache keeps the date it was written with, so a second one differs by the time between them), and a server whose date jumps to and
 * fro never gets two alike in a row. A server whose clock is steadily wrong cannot be told from here; the hint names what it compared.
 * A hint that stands is taken away only by an answer that finds the clock right or measures it more than NEAR apart: the date of an
 * answer lies somewhere between asking and hearing, so on a slow line two measurements of the same clock differ by up to 20 s, and
 * a hint that left with each of them came back as "neu" every time.
 */
const RIGHT = 5_000;
const HOLD = 120_000; // (longer than this no later stamp is held up: those from before the first answer lie hours ahead when the clock is that fast, and a weighing among them would swallow what the others book until then)
let off = 0, last = 0;
const FALSCH = 5 * 60_000, AGREE = 5_000, AWAY = 10_000, NEAR = 60_000;
let uhr = 0, erste: { d: number; at: number } | undefined;
/** `date`: the head of the answer, `asked` and `got`: the device's time before and after. An answer that took long says little. */
export function heardServer(date: string | null | undefined, asked: number, got: number) {
  const at = date ? Date.parse(date) : NaN; if (!Number.isFinite(at) || got < asked || got - asked > 20_000) return;
  const d = at + 500 - (asked + got) / 2; off = Math.abs(d) <= RIGHT ? 0 : Math.round(d);
  if (Math.abs(d) < FALSCH) { uhr = 0; erste = undefined; }
  else if (!erste || Math.abs(d - erste.d) > AGREE) { if (Math.abs(d - uhr) > NEAR) uhr = 0; erste = { d, at: got }; }
  else if (got - erste.at >= AWAY) uhr = Math.round(d);
}
/**
 * "Die Uhr dieses Geräts geht etwa 3 Stunden nach", or nothing: while the clock is right within five minutes, and while nothing is known
 * (no server, no answer yet, one answer alone). `ms`: how far the server is ahead of the device. A wrong time zone beside the right
 * world time is not seen from here.
 */
export function uhrSatz(ms = uhr): string | undefined {
  const a = Math.abs(ms); if (!Number.isFinite(a) || a < FALSCH) return undefined;
  const min = Math.round(a / 60_000), h = Math.round(a / 3_600_000), t = Math.round(a / 86_400_000);
  return `Die Uhr dieses Geräts geht etwa ${min < 60 ? `${min} Minuten` : h < 24 ? (h === 1 ? 'eine Stunde' : `${h} Stunden`) : t === 1 ? 'einen Tag' : `${t} Tage`} ${ms > 0 ? 'nach' : 'vor'}`;
}
/** Now, as the server counts, never earlier than the stamp before by a little (the difference is known to about a second, and a clock is set right now and then). */
export const stempel = (now = Date.now()): string => { const t = now + off; last = t > last || last - t > HOLD ? t : last; return new Date(last).toISOString(); };
