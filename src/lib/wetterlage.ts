import type { WeatherData, WeatherHour } from '../types';
import { fmtDayShort, fmtTime } from './format';

/**
 * What the weather is "right now" and when the forecast is from (pure, no store, no React; scripts/wetter-test.mjs).
 * The words of the weather pages stand in ./wettersatz.ts: this file is part of the main script, so nothing here imports from there.
 * The rule behind all of it: a stored forecast is never shown as the present. What was measured counts for 90 minutes,
 * after that the running hour of the forecast speaks and says so, and when the forecast no longer reaches now there is
 * no number at all.
 */
const HOUR = 3600_000;
const dayKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export interface Jetzt {
  /** gemessen: the service's current values, at most 90 minutes old. vorhersage: the running hour of the stored forecast. */
  art: 'gemessen' | 'vorhersage';
  time: string; temp: number; feels?: number; humidity?: number; precip: number; code: number; cloud: number; wind: number; isDay: boolean;
  pressure?: number; uv?: number; gust?: number; windDir?: number;
}
/** How long the service's "current" values count as the weather right now. */
export const FRISCH = 90 * 60_000;
/** The hour of the forecast that runs at `now` (its stamp is at most an hour ago), or undefined. */
export const laufendeStunde = (hourly: WeatherHour[], now: Date): WeatherHour | undefined => hourly.find((h) => { const t = new Date(h.time).getTime(); return t <= now.getTime() && now.getTime() < t + HOUR; });
/** The weather right now: measured while fresh, else from the running hour of the forecast; null when neither reaches now. */
export function jetztWerte(data: WeatherData | undefined, now: Date): Jetzt | null {
  if (!data?.hourly.length) return null;
  const c = data.current; const age = now.getTime() - new Date(c.time).getTime();
  if (Number.isFinite(age) && Math.abs(age) <= FRISCH) return { art: 'gemessen', ...c };
  const h = laufendeStunde(data.hourly, now); if (!h) return null;
  return { art: 'vorhersage', time: h.time, temp: h.temp, feels: h.feels, humidity: h.humidity, precip: h.precip, code: h.code, cloud: h.cloud, wind: h.wind, isDay: h.isDay, pressure: h.pressure, uv: h.uv, gust: h.gust, windDir: h.windDir };
}
/** The weather code of right now for the look of the scene (rain, fog, snow over the islands): from jetztWerte, so a stored forecast
 *  never rains over a day it does not know. Undefined: the scene follows the time of day alone. */
export const jetztCode = (data: WeatherData | undefined, now: Date): number | undefined => jetztWerte(data, now)?.code;

/** "Stand 12:30", "Stand Fr 12:30" (not today), "Stand 6.11. 12:30" (a week or more ago): when the forecast was fetched. */
export function standText(fetchedAt: string, now: Date): string {
  const t = new Date(fetchedAt); if (!Number.isFinite(t.getTime()) || t.getTime() === 0) return '';
  if (dayKey(t) === dayKey(now)) return `Stand ${fmtTime(t)}`;
  const tage = Math.abs(now.getTime() - t.getTime()) / 86400_000;
  return tage < 6 ? `Stand ${fmtDayShort(t.toISOString()).replace(/\.$/, '')} ${fmtTime(t)}` : `Stand ${t.getDate()}.${t.getMonth() + 1}. ${fmtTime(t)}`;
}
