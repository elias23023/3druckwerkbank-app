/**
 * Numbers in form fields. While someone types, a number field holds TEXT: an emptied field stays empty (it used to jump to "0",
 * and "45" typed after it read "045"). The number is worked out when the form needs it (the reason beside a locked button,
 * saving). No imports but src/lib/druckkern.ts (which has none): scripts/zahl-test.mjs loads this file as it is.
 */
import { DAUER_HOECHSTENS } from './druckkern.ts';

/** The number a field text stands for; `undefined` for an empty field and for anything that is no number. A decimal comma counts. */
export function zahl(text: unknown): number | undefined {
  if (typeof text === 'number') return Number.isFinite(text) ? text : undefined;
  if (typeof text !== 'string') return undefined;
  const t = text.trim().replace(/\s+/g, '').replace(',', '.');
  if (!/^[+-]?(\d+\.?\d*|\.\d+)$/.test(t)) return undefined;
  const n = Number(t);
  return Number.isFinite(n) ? n : undefined;
}

/** What a field shows for a number: nothing for "no number", otherwise the number as the browser's number field reads it. */
export function zahlText(n: number | undefined | null): string {
  return typeof n === 'number' && Number.isFinite(n) ? String(n) : '';
}

/** Tidying when the field is left: "045" reads "45", "4,50" reads "4.5"; an empty or unreadable text stays as it is. */
export function ordnen(text: string): string {
  const n = zahl(text);
  return n === undefined ? text : zahlText(n);
}

/** A whole number within bounds for saving (minutes, grams), or `undefined` when the text gives none. */
export function ganz(text: unknown, min = 0, max = Number.MAX_SAFE_INTEGER): number | undefined {
  const n = zahl(text);
  return n === undefined ? undefined : Math.min(max, Math.max(min, Math.round(n)));
}

// the longest print the app believes (30 days) and the question after it: they stand in src/lib/druckkern.ts, where the store takes them from
export { DAUER_HOECHSTENS, zuLang } from './druckkern.ts';
/**
 * A duration as people write it, in whole minutes: "204", "3h24", "3:24", "3 24", "3.24", "3 h und 24 min", "3,5 h", "3½ h", "1d 2h",
 * and what a slicer shows ("3h 24m 12s", "45s"). A bare whole number is minutes, as the field always meant it; nobody means a minute and a
 * half with "1,5": that is hours. `undefined`: not readable, or nothing in it. Never more than one minute above DAUER_HOECHSTENS
 * (`zuLang`), so nothing that reckons with it can leave the calendar. The field shows how it was read (src/ui/Druckfelder.tsx).
 */
export function dauer(text: unknown): number | undefined {
  const fertig = (m: number) => (m > 0 ? Math.min(DAUER_HOECHSTENS + 1, Math.max(1, Math.round(m))) : undefined);
  if (typeof text === 'number') return Number.isNaN(text) ? undefined : fertig(text);
  if (typeof text !== 'string') return undefined;
  // "ca. 3 h", "3 h, 24 min", "3 h und 24 min", "3 1/2 h"
  const roh = text.trim().toLowerCase().replace(/^(?:ca\.?|circa|etwa|ungefähr|rund|~)\s*/, '').replace(/([a-zäöü.])\s*,\s*(?=\d)/g, '$1 ').replace(/\s+(?:und|u\.|\+)\s+/g, ' ').replace(/(\d)?\s*(½|1\/2|¼|1\/4|¾|3\/4)(?!\d)/g, (_, n: string | undefined, b: string) => `${n ?? 0}${b === '½' || b === '1/2' ? '.5' : b === '¼' || b === '1/4' ? '.25' : '.75'}`);
  // hours and minutes with only a blank or a dot between them, as the example in the field shows it
  const paar = /^(\d+)(?:\s+|\.)([0-5]\d)$/.exec(roh); if (paar) return fertig(Number(paar[1]) * 60 + Number(paar[2]));
  if (/\d\s+\d/.test(roh) || /^\d+\.\d{3,}$/.test(roh)) return undefined;   // ("3 240", "1.234": minutes with a gap for the thousands? "3 h 24 12 s"? nobody can tell)
  const t = roh.replace(/,(?=\d)/g, '.').replace(/\s+/g, ''); if (!t) return undefined;
  if (/^\d+$/.test(t)) return fertig(Number(t));
  if (/^\d+\.\d+$/.test(t)) return fertig(Number(t) * 60);
  const uhr = /^(\d+):([0-5]?\d)(?::([0-5]?\d))?(?:h|std\.?|stunden)?$/.exec(t); if (uhr) return fertig(Number(uhr[1]) * 60 + Number(uhr[2]) + Number(uhr[3] ?? 0) / 60);
  // (a number without a unit is minutes, and only at the very end: with the unit of the minutes left open, "45s" read as 4 minutes and 5 seconds)
  const z = '(\\d+(?:\\.\\d+)?)', m = new RegExp(`^(?:${z}(?:d|t|tage?|tag))?(?:${z}(?:h|std|stunden?|stunde)\\.?)?(?:${z}(?:m|min|minuten?|minute)\\.?)?(?:${z}(?:s|sek|sekunden?)\\.?|${z}\\.?)?$`).exec(t);
  if (!m || m.slice(1).every((x) => x === undefined) || (m[3] !== undefined && m[5] !== undefined)) return undefined;   // ("24m12": minutes twice)
  return fertig(Number(m[1] ?? 0) * 1440 + Number(m[2] ?? 0) * 60 + Number(m[3] ?? m[5] ?? 0) + Number(m[4] ?? 0) / 60);
}
/** What a duration field shows for minutes: "3 h 24 min", readable by `dauer` again. */
export const dauerText = (min: number | undefined | null): string => { if (typeof min !== 'number' || !Number.isFinite(min) || min <= 0) return ''; const m = Math.max(1, Math.round(min)), h = Math.floor(m / 60), r = m % 60; return [h ? `${h} h` : '', r || !h ? `${r} min` : ''].filter(Boolean).join(' '); };
