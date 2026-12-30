/**
 * The list of hints behind the bolt (src/ui/Hinweise.tsx), as pure rules (test: scripts/hinweisliste-test.mjs): the order, what
 * is put off ("Später") and what is new since the sheet was last open. Both notes stay in this browser, as short marks without
 * a name of a thing in them.
 */
export type Stufe = 'bad' | 'warn' | 'info';
export interface Zeile { id: string; level: Stufe }
const RANG: Record<Stufe, number> = { bad: 0, warn: 1, info: 2 };

/** What keeps you from working first, plain notes last; within a level the order stays (a booking that waits is put in front). */
export const sortiert = <T extends Zeile>(list: readonly T[]): T[] => [...list].sort((a, b) => RANG[a.level] - RANG[b.level]);

/** A short mark of a hint: its number and its level. A note that turns into a warning is another hint: it comes back and counts as new. */
export const hinweisMarke = (h: Zeile): string => { let x = 5381; for (const c of `${h.id}.${h.level}`) x = ((x * 33) ^ c.charCodeAt(0)) >>> 0; return x.toString(36); };

/** "Später": a week of rest. */
export const SPAETER_MS = 7 * 86_400_000;
const MAX = 300;
export type Spaeter = Readonly<Record<string, number>>;
const zahlen = (v: unknown): [string, number][] => (v && typeof v === 'object' && !Array.isArray(v) ? Object.entries(v as Record<string, unknown>).filter((e): e is [string, number] => /^[0-9a-z]{1,8}$/.test(e[0]) && typeof e[1] === 'number' && Number.isFinite(e[1])) : []);
/** What was put off and still rests. A time further ahead than a week (a clock that stood wrong) does not hide a hint for ever. */
export function leseSpaeter(text: string | null, now: number): Spaeter {
  try { return Object.fromEntries(zahlen(JSON.parse(text ?? '{}')).filter(([, bis]) => bis > now && bis <= now + SPAETER_MS).slice(-MAX)); } catch { return {}; }
}
export const legeWeg = (s: Spaeter, h: Zeile, now: number): Spaeter => Object.fromEntries([...Object.entries(s).filter(([k, bis]) => bis > now && k !== hinweisMarke(h)), [hinweisMarke(h), now + SPAETER_MS] as [string, number]].slice(-MAX));
export const ruht = (s: Spaeter, h: Zeile, now: number): boolean => (s[hinweisMarke(h)] ?? 0) > now;

/** The marks that stood in the sheet when it was last open. */
export function leseGesehen(text: string | null): ReadonlySet<string> {
  try { const v: unknown = JSON.parse(text ?? '[]'); return new Set(Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string' && /^[0-9a-z]{1,8}$/.test(x)).slice(-MAX) : []); } catch { return new Set(); }
}
export const neue = <T extends Zeile>(list: readonly T[], gesehen: ReadonlySet<string>): T[] => list.filter((h) => !gesehen.has(hinweisMarke(h)));

/**
 * Has this failed print been followed up? An open task that says so ("Ursache prüfen", "Nacharbeit"), or one of the two for
 * exactly this print, done or skipped as well: before, the hint came back for ever once the task was ticked.
 */
export const hatFolge = (pr: { name: string; projectId?: string }, tasks: readonly { projectId?: string; title: string; done: boolean; skipped?: boolean }[]): boolean =>
  tasks.some((t) => t.projectId === pr.projectId && /Ursache|Nacharbeit/.test(t.title) && ((!t.done && !t.skipped) || t.title.includes(pr.name)));
/** The words of that task, the same the store writes when a failed print is booked. */
export const folgeTitel = (pr: { name: string }) => `Ursache prüfen: ${pr.name}`;
