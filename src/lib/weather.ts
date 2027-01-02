import type { Settings, WeatherData, WeatherDay, WeatherHour } from '../types';

// This file is also loaded by node itself (scripts/fachregeln-test.mjs), which resolves no import without its ending:
// it imports types only. The formatter below is fmtNum of ./format.ts, word for word.
// What only the weather pages reckon (place search, work outdoors, dew point, hints, diagrams) stands in ./wetterrechnen.ts:
// this file is part of the main script, so nothing here imports from there.
const fmtNum = (n: number, digits = 0) => new Intl.NumberFormat('de-AT', { maximumFractionDigits: digits, minimumFractionDigits: digits }).format(Math.abs(n) < 0.5 / 10 ** digits ? 0 : n).replace('-', '−');

/** `kurz`: the word for little room (the wooden sign of the island Wetter): one line on a phone. Where it is missing the label is short enough. */
export const WMO: Record<number, { label: string; kurz?: string; icon: 'sonne' | 'teils' | 'wolke' | 'nebel' | 'regen' | 'schnee' | 'schauer' | 'gewitter' }> = {
  0: { label: 'Klar', kurz: 'klar', icon: 'sonne' }, 1: { label: 'Überwiegend klar', kurz: 'klar', icon: 'sonne' }, 2: { label: 'Teilweise bewölkt', kurz: 'teils bewölkt', icon: 'teils' }, 3: { label: 'Bedeckt', kurz: 'bedeckt', icon: 'wolke' },
  45: { label: 'Nebel', icon: 'nebel' }, 48: { label: 'Reifnebel', icon: 'nebel' },
  51: { label: 'Leichter Nieselregen', kurz: 'Niesel', icon: 'regen' }, 53: { label: 'Nieselregen', kurz: 'Niesel', icon: 'regen' }, 55: { label: 'Starker Nieselregen', kurz: 'Niesel', icon: 'regen' },
  56: { label: 'Gefrierender Niesel', kurz: 'Eisregen', icon: 'regen' }, 57: { label: 'Gefrierender Niesel', kurz: 'Eisregen', icon: 'regen' },
  61: { label: 'Leichter Regen', kurz: 'Regen', icon: 'regen' }, 63: { label: 'Regen', icon: 'regen' }, 65: { label: 'Starker Regen', kurz: 'starker Regen', icon: 'regen' },
  66: { label: 'Gefrierender Regen', kurz: 'Eisregen', icon: 'regen' }, 67: { label: 'Gefrierender Regen', kurz: 'Eisregen', icon: 'regen' },
  71: { label: 'Leichter Schneefall', kurz: 'Schnee', icon: 'schnee' }, 73: { label: 'Schneefall', kurz: 'Schnee', icon: 'schnee' }, 75: { label: 'Starker Schneefall', kurz: 'starker Schnee', icon: 'schnee' }, 77: { label: 'Schneegriesel', kurz: 'Schnee', icon: 'schnee' },
  80: { label: 'Leichte Schauer', kurz: 'Schauer', icon: 'schauer' }, 81: { label: 'Schauer', icon: 'schauer' }, 82: { label: 'Heftige Schauer', kurz: 'starke Schauer', icon: 'schauer' },
  85: { label: 'Schneeschauer', icon: 'schnee' }, 86: { label: 'Starke Schneeschauer', kurz: 'Schneeschauer', icon: 'schnee' },
  95: { label: 'Gewitter', icon: 'gewitter' }, 96: { label: 'Gewitter mit Hagel', kurz: 'Gewitter', icon: 'gewitter' }, 99: { label: 'Schweres Gewitter', kurz: 'Gewitter', icon: 'gewitter' },
};
export const wmo = (code: number) => WMO[code] ?? { label: 'Unbekannt', icon: 'wolke' as const };
/** The codes of snowfall: the one list behind every word "Schnee" (hints, sentence of the day, answers for the workshop, band of the sky). */
const SCHNEE = new Set([71, 73, 75, 77, 85, 86]);
export const schneit = (h: Pick<WeatherHour, 'code'>) => SCHNEE.has(h.code);
/** The sky in one short word: "klar", "teils bewölkt", "Eisregen"; '' for a code nobody knows. */
export const himmelKurz = (code: number): string => WMO[code]?.kurz ?? WMO[code]?.label ?? '';

/** Is a place chosen? A new workshop starts without one (NO_PLACE, src/seed.ts): then nothing asks the weather service, and every view of the weather says so. */
export const hasPlace = (loc: Settings['location'] | undefined | null): boolean => !!loc && typeof loc.name === 'string' && loc.name.trim() !== '' && Number.isFinite(loc.lat) && Number.isFinite(loc.lon);

/** The set of fields asked for below. Raised when fields are added: a forecast stored with an older set is fetched again at
 *  once (App.tsx), so the diagrams do not wait half an hour for felt temperature, humidity and wind direction. */
export const WEATHER_FIELDS = 3;   // 3: rain, risk, radiation and gusts stand at the hour they belong to (readHourly)

type Lists = Record<string, unknown>;
/**
 * The hours of an Open-Meteo answer. The service stamps two kinds of values with the same time: instant ones (temperature,
 * wind, pressure, humidity, cloud cover, weather code) are AT the stamp, while rain amount, rain risk, radiation and gusts
 * are the sum, mean or maximum of the hour BEFORE the stamp (its documentation, column "valid time"). Here every hour
 * carries what belongs to the hour that BEGINS at its stamp: the preceding-hour values are taken from the next stamp.
 * So "13:00 · 75 %" means the risk from 13 to 14, and one hour of sun is counted where it shines. The last stamp of the
 * answer has no such values and is left out.
 */
export function readHourly(h: Lists): WeatherHour[] {
  const list = (k: string): unknown[] => (Array.isArray(h[k]) ? (h[k] as unknown[]) : []);
  const num = (k: string, i: number): number | undefined => { const x = list(k)[i]; return typeof x === 'number' && Number.isFinite(x) ? x : undefined; };
  const time = list('time') as string[];
  return time.slice(0, Math.max(0, time.length - 1)).map((t, i) => ({
    time: t, temp: num('temperature_2m', i) as number, code: num('weather_code', i) as number,
    precipProb: num('precipitation_probability', i + 1) ?? 0, precip: num('precipitation', i + 1) ?? 0, ghi: num('shortwave_radiation', i + 1) ?? 0, gust: num('wind_gusts_10m', i + 1),
    cloud: num('cloud_cover', i) ?? 0, isDay: list('is_day')[i] === 1, wind: num('wind_speed_10m', i) ?? 0, pressure: num('surface_pressure', i), uv: num('uv_index', i),
    feels: num('apparent_temperature', i), humidity: num('relative_humidity_2m', i), windDir: num('wind_direction_10m', i),
  }));
}
/**
 * A forecast as the browser stored it, brought to today's reading, or undefined when it cannot be. Set 2 stamped rain
 * amount, rain risk, radiation and gusts one hour late (at the END of their hour): the same shift readHourly makes moves
 * them to the hour they belong to, and the last hour, which has no such values, is left out. Anything older lacks whole
 * fields and is dropped: nothing is shown until the service answers. Works on any object with `data` (the stored cache).
 */
export function aufStand<T extends { data: WeatherData }>(w: T): T | undefined {
  const d = w.data; const v = d?.v ?? 0;
  if (!d || !Array.isArray(d.hourly) || !Array.isArray(d.daily) || !d.current) return undefined;
  if (v >= WEATHER_FIELDS || !d.hourly.length) return w;   // (an empty one shows nothing and only remembers the last failed try)
  if (v !== 2) return undefined;
  const hourly = d.hourly.slice(0, Math.max(0, d.hourly.length - 1)).map((h, i) => { const n = d.hourly[i + 1]; return { ...h, precipProb: n.precipProb, precip: n.precip, ghi: n.ghi, gust: n.gust }; });
  return { ...w, data: { ...d, hourly, v: WEATHER_FIELDS } };
}
/**
 * Sunrise and sunset of a day whose times the service left empty or that name no time of that day: the first and the last hour of light of the forecast (noon
 * for a day without any). Every view reads these two as times; an empty one stopped the whole app (fmtTime of null).
 */
export function lichtAusStunden(hourly: Pick<WeatherHour, 'time' | 'isDay'>[], date: string): [string, string] {
  const hell = hourly.filter((h) => h.time.startsWith(date) && h.isDay); if (!hell.length) return [`${date}T12:00`, `${date}T12:01`];   // (a minute, not nothing: the day curves divide by its length)
  const ende = Number(hell[hell.length - 1].time.slice(11, 13)) + 1;
  return [hell[0].time, ende > 23 ? `${date}T23:59` : `${date}T${String(ende).padStart(2, '0')}:00`];
}
/** A date as the forecast writes its hours: local time, "2026-11-13T14:00". */
export const lokal = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}T${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
/**
 * A time of the service as the clock of this device shows it. Open-Meteo stamps a whole answer with ONE difference to world time (`offset`, its utc_offset_seconds),
 * also beyond a change of the clocks: in the week of 28 March every hour, sunrise and sunset after it came one hour early. An answer without the difference stays as it is.
 */
export function nachUhr(stamp: unknown, offset: unknown): string {
  const s = String(stamp); if (typeof offset !== 'number' || !Number.isFinite(offset) || !/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(s)) return s;
  return lokal(new Date(Date.parse(`${s}:00Z`) - offset * 1000));
}
/** After this long without an answer a request for the forecast ends with a sentence (src/App.tsx notes it like every failed try and waits three minutes). */
export const WETTER_FRIST_MS = 20_000;
/** `signal` ends the request from outside (an AbortError, which nobody is told); `fristMs`: its own deadline, up to the end of the answer's body. */
export async function fetchWeather(loc: Settings['location'], signal?: AbortSignal, fristMs = WETTER_FRIST_MS): Promise<WeatherData> {
  const p = new URLSearchParams({
    latitude: String(loc.lat), longitude: String(loc.lon), timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || loc.tz, forecast_days: '7', // Zeiten immer in der Zeitzone des Geräts, passend zur Uhr der App
    current: 'temperature_2m,relative_humidity_2m,apparent_temperature,is_day,precipitation,weather_code,cloud_cover,wind_speed_10m,wind_gusts_10m,wind_direction_10m,surface_pressure',
    hourly: 'temperature_2m,apparent_temperature,relative_humidity_2m,precipitation_probability,precipitation,weather_code,cloud_cover,shortwave_radiation,is_day,wind_speed_10m,wind_gusts_10m,wind_direction_10m,surface_pressure,uv_index',
    daily: 'weather_code,temperature_2m_max,temperature_2m_min,sunrise,sunset,daylight_duration,precipitation_sum,precipitation_probability_max,shortwave_radiation_sum,wind_speed_10m_max,wind_gusts_10m_max,wind_direction_10m_dominant,uv_index_max',
  });
  // the message ends up in the weather panel: say it in the user's language, never as a raw script error
  // (a connection that hangs was broken off quietly at the next minute and asked again at once: "Wetter wird geladen …" without end, the refresh button
  //  locked, never the pause after a failed try. Not AbortSignal.any: iPhones before iOS 17.4 do not know it.)
  const ac = new AbortController(), ende = () => ac.abort(), still = () => new Error('der Wetterdienst antwortet nicht'); let spaet = false;
  const frist = setTimeout(() => { spaet = true; ac.abort(); }, fristMs);
  if (signal?.aborted) ac.abort(); else signal?.addEventListener('abort', ende, { once: true });
  let res: Response, j;
  try {
    try { res = await fetch(`https://api.open-meteo.com/v1/forecast?${p}`, { signal: ac.signal }); } catch (e) { if (spaet) throw still(); if ((e as Error)?.name === 'AbortError') throw e; throw new Error('keine Verbindung zum Wetterdienst'); }
    if (!res.ok) throw new Error(res.status === 429 ? 'der Wetterdienst ist gerade überlastet' : `Open-Meteo ${res.status}`);
    j = await res.json().catch((e) => { if (spaet) throw still(); if (signal?.aborted) throw e; return null; });
  } finally { clearTimeout(frist); signal?.removeEventListener('abort', ende); }
  const lists = (o: unknown, keys: string) => !!o && keys.split(',').every((k) => Array.isArray((o as Record<string, unknown>)[k]));
  if (!j || !j.current || !lists(j.hourly, 'time,temperature_2m,weather_code,precipitation_probability,precipitation,cloud_cover,shortwave_radiation,is_day,wind_speed_10m')
    || !lists(j.daily, 'time,weather_code,temperature_2m_max,temperature_2m_min,sunrise,sunset,daylight_duration,precipitation_sum,shortwave_radiation_sum')) throw new Error('unerwartete Antwort des Wetterdienstes');
  // everything beyond the lists checked above is optional: a missing or empty value stays undefined and its diagram says so
  const opt = (list: unknown, i: number): number | undefined => { const x = Array.isArray(list) ? list[i] : undefined; return typeof x === 'number' && Number.isFinite(x) ? x : undefined; };
  const one = (x: unknown): number | undefined => (typeof x === 'number' && Number.isFinite(x) ? x : undefined);
  const uhr = (t: unknown) => nachUhr(t, j.utc_offset_seconds);
  // (when the clocks go back, one hour of the night comes twice: the second one is left out, so every stamp is there once)
  const hourly = readHourly({ ...j.hourly, time: j.hourly.time.map(uhr) }).filter((h, i, all) => !i || h.time !== all[i - 1].time);
  const auf = j.daily.sunrise.map(uhr) as string[], unter = j.daily.sunset.map(uhr) as string[];
  const daily: WeatherDay[] = j.daily.time.map((d: string, i: number) => ({
    date: d, code: j.daily.weather_code[i], tmax: j.daily.temperature_2m_max[i], tmin: j.daily.temperature_2m_min[i],
    sunrise: auf[i]?.startsWith(d) ? auf[i] : lichtAusStunden(hourly, d)[0], sunset: unter[i]?.startsWith(d) ? unter[i] : lichtAusStunden(hourly, d)[1], daylightSec: j.daily.daylight_duration[i], precipSum: j.daily.precipitation_sum[i] ?? 0,
    ghiSum: j.daily.shortwave_radiation_sum[i] ?? 0, gustMax: j.daily.wind_gusts_10m_max?.[i] ?? undefined, uvMax: j.daily.uv_index_max?.[i] ?? undefined,
    precipProbMax: opt(j.daily.precipitation_probability_max, i), windMax: opt(j.daily.wind_speed_10m_max, i), windDir: opt(j.daily.wind_direction_10m_dominant, i),
  }));
  return {
    current: {
      time: uhr(j.current.time), temp: j.current.temperature_2m, feels: j.current.apparent_temperature, humidity: j.current.relative_humidity_2m,
      precip: j.current.precipitation, code: j.current.weather_code, cloud: j.current.cloud_cover, wind: j.current.wind_speed_10m, isDay: j.current.is_day === 1, pressure: j.current.surface_pressure ?? undefined, uv: hourly.find((h) => h.time.slice(0, 13) === uhr(j.current.time).slice(0, 13))?.uv,
      gust: one(j.current.wind_gusts_10m), windDir: one(j.current.wind_direction_10m),
    },
    hourly, daily, v: WEATHER_FIELDS,
  };
}

export function todayDaily(data: WeatherData | undefined, now = new Date()): WeatherDay | undefined {
  if (!data) return undefined;
  const key = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  // only today's own entry: a stored forecast that no longer covers today (app opened offline after a week) must not lend another day's sunrise to this one
  return data.daily.find((d) => d.date === key);
}

/** A rounded number in words, never "-0". */
export const rund = (v: number, stellen = 0) => fmtNum(Number(v.toFixed(stellen)) || 0, stellen);
