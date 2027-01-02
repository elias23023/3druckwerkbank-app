import { useSyncExternalStore } from 'react';

/* ---- one clock for the whole app --------------------------------------------------------------------------------
 * Until 29.12. every useNow kept a setInterval of its own: four ran side by side at one second (App, the top bar, the
 * clock of the Heute island, the open world), each started a React pass of its own (22 to 38 passes in 10 s), and all
 * of them went on in a hidden tab. Now ONE timer wakes at the next boundary of the finest step somebody listens to
 * (full seconds and full minutes of the wall clock), tells only the listeners whose step has turned, and React renders
 * them in one pass. In a hidden tab there is no timer at all; when the tab shows again the clock catches up at once. */
export type ClockStep = 'second' | 'minute';
type Listener = () => void;
type Beat = { turn: number; date: Date; listeners: Set<Listener>; sub: (f: Listener) => () => void; snap: () => Date };
const beats = new Map<number, Beat>();                             // one entry per step in ms; kept once made (a handful)
let timer: ReturnType<typeof setTimeout> | undefined;
let struck = -1;                                                   // Date.now() of the last strike
const shown = () => typeof document === 'undefined' || document.visibilityState !== 'hidden';
const msOf = (every: number | ClockStep) => (every === 'minute' ? 60_000 : every === 'second' ? 1000 : Math.max(100, Math.round(every) || 1000));
function beatOf(step: number): Beat {
  let b = beats.get(step);
  if (!b) { const t = Date.now(); const made: Beat = (b = { turn: Math.floor(t / step), date: new Date(t), listeners: new Set(), sub: (f) => listen(made, f), snap: () => made.date }); beats.set(step, b); }
  return b;
}
function arm(stands = false) {
  if (timer !== undefined) { clearTimeout(timer); timer = undefined; }
  if (!shown()) return;
  const t = Date.now(); let wait = Infinity;
  // (a step that has turned and is not yet told is due NOW: a listener that came or went just after a boundary, before the due
  //  timer could fire, used to set it for the boundary after that one, and the others lost a step - a minute on the clock)
  for (const [step, b] of beats) if (b.listeners.size) wait = Math.min(wait, Math.floor(t / step) === b.turn ? step - (t % step) : 0);
  // (a clock that stands still - the tools fix Date for their pictures - must not wake every ms just below a boundary)
  if (wait !== Infinity) timer = setTimeout(strike, stands ? Math.max(wait, 1000) : wait);
}
function strike() {
  const t = Date.now(); const stands = t === struck; struck = t;
  // (a timer that fires a hair early finds no step turned and is simply set again; a late one, after sleep, tells everybody once)
  for (const [step, b] of beats) { const turn = Math.floor(t / step); if (turn === b.turn) continue; b.turn = turn; b.date = new Date(t); for (const f of [...b.listeners]) f(); }
  arm(stands);
}
function listen(b: Beat, f: Listener) {
  b.listeners.add(f);
  if (shown()) { if (timer === undefined) strike(); else arm(); }   // (the first listener starts the clock; a finer step may have to wake it sooner)
  return () => { b.listeners.delete(f); arm(); };
}
if (typeof document !== 'undefined') document.addEventListener('visibilitychange', () => { if (shown()) strike(); else arm(); });

/** The time, renewed at every full step of the shared clock: `useNow()` every second, `useNow('minute')` at the full minute,
 *  a number = that many ms (useNow(10_000)). Between two steps the same Date object comes back, so a part that asks for
 *  minutes is not rendered every second. Ask for the coarsest step the part can live with. */
export function useNow(every: number | ClockStep = 1000): Date {
  const b = beatOf(msOf(every));
  return useSyncExternalStore(b.sub, b.snap);
}
/** The same clock for code outside of React (and for effects that must not render): `f` is called with the time in ms at every
 *  full step, not in a hidden tab, and once at once when the tab shows again after a step has passed. Returns the way to stop. */
export function onClock(every: number | ClockStep, f: (now: number) => void): () => void {
  const b = beatOf(msOf(every));
  return listen(b, () => f(b.date.getTime()));
}

export type DayPhase = 'nacht' | 'morgen' | 'tag' | 'abend';

/** Phase from sunrise/sunset (ISO strings in local tz) with golden windows of ±45 min; without them a day from 07:00 to 18:00. */
export function dayPhase(now: Date, sunrise?: string, sunset?: string): DayPhase {
  const t = now.getTime();
  // (a value that cannot be read counts as missing: NaN compares false everywhere and made every hour "tag", also midnight)
  const read = (iso: string | undefined, hour: number) => { const at = iso ? new Date(iso).getTime() : NaN; return Number.isNaN(at) ? new Date(now).setHours(hour, 0, 0, 0) : at; };
  const sr = read(sunrise, 7), ss = read(sunset, 18);
  const g = 45 * 60 * 1000;
  if (t < sr - g || t > ss + g) return 'nacht';
  if (t < sr + g) return 'morgen';
  if (t > ss - g) return 'abend';
  return 'tag';
}

export function greeting(now: Date): string {
  if (now.getMonth() === 0 && now.getDate() === 1) return 'Gutes neues Jahr';   // (for this one day, whatever the hour)
  const h = now.getHours();
  if (h < 5) return 'Gute Nacht';
  if (h < 11) return 'Guten Morgen';
  if (h < 17) return 'Guten Tag';
  if (h < 22) return 'Guten Abend';
  return 'Gute Nacht';
}

export const QUOTES = [
  'Kleine Ideen können große Dinge bewegen.',
  'Jeder Fehldruck ist ein Schritt näher am Teil.',
  'Aus Ideen wird morgen Realität.',
  'Mehr machen, mit Ideen, die bleiben.',
  'Erst messen, dann drucken.',
  'Ein ruhiger Drucker ist ein guter Drucker.',
  'Gute Ideen brauchen die richtigen Werkstoffe.',
  'Schicht für Schicht entsteht etwas.',
  'Das Beste entsteht beim zweiten Versuch.',
  'Werkstattzeit ist gute Zeit.',
];
export function quoteOfDay(now: Date): string {
  const dayN = Math.floor((now.getTime() - now.getTimezoneOffset() * 60_000) / 86400000); // wechselt um Mitternacht Ortszeit
  return QUOTES[dayN % QUOTES.length];
}

/** Hour of day (0–24, fractional) of an ISO string. */
export const hourOf = (iso: string) => {
  const d = new Date(iso);
  return d.getHours() + d.getMinutes() / 60;
};
export const sameDay = (a: Date, b: Date) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
