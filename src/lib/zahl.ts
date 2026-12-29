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
