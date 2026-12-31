/**
 * Numbers in form fields. While someone types, a number field holds TEXT: an emptied field stays empty (it used to jump to "0",
 * and "45" typed after it read "045"). The number is worked out when the form needs it (the reason beside a locked button,
 * saving). No imports: scripts/zahl-test.mjs loads this file as it is.
 */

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

/**
 * A duration as people write it, in whole minutes: "204", "3h24", "3:24", "3 h 24 min", "3,5 h", "45 min", "1d 2h", and what a
 * slicer shows ("3h 24m 12s"). A bare number is minutes, as the field always meant it. `undefined`: not readable, or nothing in it.
 */
export function dauer(text: unknown): number | undefined {
  if (typeof text === 'number') return Number.isFinite(text) && text > 0 ? Math.max(1, Math.round(text)) : undefined;
  if (typeof text !== 'string') return undefined;
  const t = text.trim().toLowerCase().replace(/,(?=\d)/g, '.').replace(/\s+/g, ''); if (!t) return undefined;
  const fertig = (m: number) => (Number.isFinite(m) && m > 0 ? Math.max(1, Math.round(m)) : undefined);
  if (/^\d+(\.\d+)?$/.test(t)) return fertig(Number(t));
  const uhr = /^(\d+):([0-5]?\d)(?::([0-5]?\d))?h?$/.exec(t); if (uhr) return fertig(Number(uhr[1]) * 60 + Number(uhr[2]) + Number(uhr[3] ?? 0) / 60);
  const z = '(\\d+(?:\\.\\d+)?)', m = new RegExp(`^(?:${z}(?:d|t|tage?|tag))?(?:${z}(?:h|std|stunden?|stunde)\\.?)?(?:${z}(?:m|min|minuten?|minute)?\\.?)?(?:${z}(?:s|sek|sekunden?)\\.?)?$`).exec(t);
  if (!m || (m[1] === undefined && m[2] === undefined && m[3] === undefined && m[4] === undefined)) return undefined;
  return fertig(Number(m[1] ?? 0) * 1440 + Number(m[2] ?? 0) * 60 + Number(m[3] ?? 0) + Number(m[4] ?? 0) / 60);
}
/** What a duration field shows for minutes: "3 h 24 min", readable by `dauer` again. */
export const dauerText = (min: number | undefined | null): string => { if (typeof min !== 'number' || !Number.isFinite(min) || min <= 0) return ''; const m = Math.max(1, Math.round(min)), h = Math.floor(m / 60), r = m % 60; return [h ? `${h} h` : '', r || !h ? `${r} min` : ''].filter(Boolean).join(' '); };
