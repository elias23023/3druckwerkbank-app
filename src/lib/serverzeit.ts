/**
 * The stamps that decide which of two bookings came first (`weighedAt`, `drawnAt`, `heldAt`, `hoursSetAt`, `takenAt`,
 * `handBookings[].at`; src/lib/zusammenfuehren.ts AMOUNTS) go by the clock of the server: a computer whose clock is an hour slow
 * would weigh a spool "before" the print the phone has just booked, and its grams would go off the scales' number once more.
 * What the user reads (when a print ended, the diary) stays the time of the device.
 * The difference comes from the head of any answer of the server (`Date`, whole seconds); a clock that is right within 5 s is left alone.
 * Kept in memory only: without an answer the device's clock holds, as before. Pure (test: scripts/serverzeit-test.mjs).
 */
const RIGHT = 5_000;
const DAY = 86_400_000; // (a clock that was days ahead and is set right: its stamps must not hold all later ones up)
let off = 0, last = 0;
/** `date`: the head of the answer, `asked` and `got`: the device's time before and after. An answer that took long says little. */
export function heardServer(date: string | null | undefined, asked: number, got: number) {
  const at = date ? Date.parse(date) : NaN; if (!Number.isFinite(at) || got < asked || got - asked > 20_000) return;
  const d = at + 500 - (asked + got) / 2; off = Math.abs(d) <= RIGHT ? 0 : Math.round(d);
}
/** Now, as the server counts, never earlier than the stamp before (a clock set right in between). */
export const stempel = (now = Date.now()): string => { const t = now + off; last = t > last || last - t > DAY ? t : last; return new Date(last).toISOString(); };
