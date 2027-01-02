import type { WeatherCache, WeatherData, WeatherHour } from '../types';
import { fmtDayShort, fmtDuration, fmtNum, fmtTime } from './format';
import { rund, schneit, stundeWort, todayDaily, weatherAlerts } from './weather';

/**
 * What the weather page says in words and as "right now" (pure, no store, no React; scripts/wetter-test.mjs).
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
/** The one line under the weather in both shells: when the data is from, and that the service did not answer. */
export const standZeile = (w: WeatherCache | undefined, now: Date, laeuft = false): string => {
  if (!w) return laeuft ? 'Wetter wird geladen …' : '';
  const stand = standText(w.fetchedAt, now);
  if (laeuft) return stand ? `${stand} · wird aktualisiert …` : 'Wetter wird geladen …';
  return w.error ? `${stand ? `${stand} · ` : ''}Wetterdienst nicht erreichbar` : stand;
};

export { schneit };   // (the codes of snow stand in ./weather.ts, once)
/** An hour counts as wet from 0,1 mm with a risk of at least 30 %. */
export const nass = (h: WeatherHour) => h.precip >= 0.1 && h.precipProb >= 30;
/** The next wet hour from the running one on, or undefined: the forecast stays dry as far as it reaches. */
export const naechsterRegen = (hourly: WeatherHour[], now: Date): WeatherHour | undefined => { const t0 = Math.floor(now.getTime() / HOUR) * HOUR; return hourly.find((h) => new Date(h.time).getTime() >= t0 && nass(h)); };
/** What falls in the wet piece that begins with hour `ab` (the hours after it as long as they stay wet): a piece in which it snows is snow. */
export function nassWort(hourly: WeatherHour[], ab: WeatherHour): 'Regen' | 'Schnee' {
  const i = hourly.indexOf(ab); let ende = i; while (i >= 0 && ende + 1 < hourly.length && nass(hourly[ende + 1])) ende++;
  return (i < 0 ? [ab] : hourly.slice(i, ende + 1)).some(schneit) ? 'Schnee' : 'Regen';
}
/**
 * The next six hours in a few words, for the small weather field: "Regen ab 13:00 (80 %)", "vorerst trocken". The same wet hours
 * and the same word as the band of the day below it (src/lib/tagesband.ts): a wet piece in which it snows is snow. `code`: the
 * weather of right now; when that is wet already, its own name says it ('').
 */
export function regenAussicht(hourly: WeatherHour[], now: Date, code?: number): string {
  const lauf = laufendeStunde(hourly, now); if (!lauf) return '';
  const ab = hourly.indexOf(lauf), i = hourly.findIndex((h, k) => k >= ab && k < ab + 6 && nass(h)), esRegnet = code !== undefined && code >= 51;
  if (i < 0) return esRegnet ? '' : 'vorerst trocken';
  if (i === ab && esRegnet) return '';
  return `${nassWort(hourly, hourly[i])} ${i === ab ? 'jederzeit' : `ab ${fmtTime(hourly[i].time)}`} (${hourly[i].precipProb}\u00a0%)`;
}
/**
 * One sentence of the day from the forecast: the highest value still to come (by night the lowest), whether and when it
 * rains, how long it stays light, and the strongest warning (left out with `ohneWarnung`). Null when the forecast does not reach now.
 * "Heute bis 10°, trocken, hell bis 16:23. Frost ab morgen 3 Uhr."
 */
export function wettersatz(data: WeatherData | undefined, now: Date, ohneWarnung = false): string | null {
  if (!data?.hourly.length) return null;
  const today = todayDaily(data, now); const lauf = laufendeStunde(data.hourly, now); if (!today || !lauf) return null;
  const rise = new Date(today.sunrise), set = new Date(today.sunset);
  const i = data.daily.indexOf(today); const morgen = data.daily[i + 1];
  const nacht = now >= set || now < rise;
  // what is still to come: by day until sunset... the rest of the day; by night until the next sunrise
  const bis = now < rise ? rise.getTime() : nacht ? (morgen ? new Date(morgen.sunrise).getTime() : now.getTime() + 12 * HOUR) : new Date(today.date + 'T00:00').getTime() + 24 * HOUR;
  const t0 = new Date(lauf.time).getTime();
  const rest = data.hourly.filter((h) => { const t = new Date(h.time).getTime(); return t >= t0 && t < bis; });
  if (!rest.length) return null;
  const teile: string[] = [];
  teile.push(nacht ? `${now < rise ? 'Bis zum Morgen' : 'Heute Nacht'} mindestens ${rund(Math.min(...rest.map((h) => h.temp)))}°` : `Heute bis ${rund(Math.max(...rest.map((h) => h.temp)))}°`);   // (rund: never "-0°")
  const erste = rest.findIndex(nass);
  if (erste < 0) teile.push('trocken');
  else {
    const wort = rest.filter(nass).some(schneit) ? 'Schnee' : 'Regen'; const mm = rest.filter(nass).reduce((s, h) => s + h.precip, 0);   // (only what falls in the wet hours the words are about)
    let ende = erste; while (ende + 1 < rest.length && nass(rest[ende + 1])) ende++;
    const menge = mm >= 1 ? `, etwa ${fmtNum(mm)} mm` : '';
    if (erste === 0 && ende === rest.length - 1) teile.push(`${wort} ohne Pause${menge}`);
    else if (erste === 0) teile.push(rest.slice(ende + 1).some(nass) ? `${wort} mit Pausen${menge}` : `${wort} bis ${(new Date(rest[ende].time).getHours() + 1) % 24} Uhr${menge}`);   // ("bis 14 Uhr" only when it stays dry after that)
    else teile.push(`${wort} ab ${new Date(rest[erste].time).getHours()} Uhr${menge}`);
  }
  if (!nacht) teile.push(`hell bis ${fmtTime(set)}`); else if (now < rise) teile.push(`hell ab ${fmtTime(rise)}`); else if (morgen) teile.push(`hell ab ${fmtTime(new Date(morgen.sunrise))}`);
  let satz = `${teile.join(', ')}.`;
  if (ohneWarnung) return satz;   // (where the hints stand right under the sentence)
  // the strongest warning: storm, heavy rain or snow (in the words of its hint), then frost of today or tomorrow
  const al = weatherAlerts(data, now); const sturm = al.find((a) => a.kind === 'sturm'), regen = al.find((a) => a.kind === 'regen');
  const kalt = data.hourly.find((h) => { const t = new Date(h.time).getTime(); return t >= t0 && t < t0 + 24 * HOUR && h.temp <= 0; });
  if (sturm) satz += ` Sturmböen ${sturm.detail}.`;
  else if (regen && regen.at) satz += ` ${regen.title.replace(/ möglich$/, '')} ab ${regen.at === lauf.time ? 'jetzt' : stundeWort(regen.at, now)}.`;
  else if (kalt) satz += kalt === lauf ? ' Es friert.' : ` Frost ab ${stundeWort(kalt.time, now)}.`;
  return satz;
}

/* ---- small rules of the diagrams and the solar line (pure, so they can be tested without a browser) ---- */
/**
 * The hour under a pointer `pos` px right of the plot's left edge; every hour has `band` px. `versatz` 0: values stand at
 * their stamp, the hour reaches half a step to both sides. `versatz` 0,5: values of an hour (rain bars, solar power) stand
 * in its middle, the bar of hour i reaches from stamp i to stamp i + 1, and the pointer on it reads hour i.
 */
export const stundeUnter = (pos: number, band: number, n: number, versatz = 0): number => Math.min(Math.max(Math.round(pos / band - 0.5 - versatz), 0), Math.max(0, n - 1));
/** A span [a, b] made at least `min` wide around its middle and kept inside [lo, hi] (the bracket "Druckfenster" of a short print). */
export function mindestSpanne(a: number, b: number, min: number, lo: number, hi: number): [number, number] {
  if (b - a >= min || hi - lo < min) return [a, b];
  const m = Math.min(Math.max((a + b) / 2, lo + min / 2), hi - min / 2);
  return [m - min / 2, m + min / 2];
}
/**
 * What a solar window was computed for, in words: the user's own numbers, the next print of the queue by its name, or the
 * example the plan falls back to when nothing is planned (never "next print" for a print that does not exist).
 */
export const solarQuelle = (custom: boolean, preset: { name?: string; minutes: number } | null | undefined): string =>
  custom ? 'Eigene Werte' : preset?.name?.trim() || (preset ? `Beispiel (${fmtDuration(preset.minutes)})` : 'Beispiel');
