import type { Settings, WeatherData, WeatherDay, WeatherHour } from '../types';

// This file is also loaded by node itself (scripts/fachregeln-test.mjs), which resolves no import without its ending:
// it imports types only. The two formatters below are fmtNum and fmtDayShort of ./format.ts, word for word.
const fmtNum = (n: number, digits = 0) => new Intl.NumberFormat('de-AT', { maximumFractionDigits: digits, minimumFractionDigits: digits }).format(Math.abs(n) < 0.5 / 10 ** digits ? 0 : n).replace('-', '−');
const dayShort = new Intl.DateTimeFormat('de-AT', { weekday: 'short' });
const fmtDayShort = (iso: string) => dayShort.format(new Date(iso));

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

export interface Place { name: string; detail: string; lat: number; lon: number; tz: string }
/** Ortssuche über die Geocoding-Schnittstelle von Open-Meteo (Name oder Postleitzahl, kein Schlüssel nötig). */
export async function searchPlaces(query: string, signal?: AbortSignal): Promise<Place[]> {
  const p = new URLSearchParams({ name: query.trim(), count: '8', language: 'de', format: 'json' });
  const res = await fetch(`https://geocoding-api.open-meteo.com/v1/search?${p}`, { signal });
  if (!res.ok) throw new Error(`Ortssuche ${res.status}`);
  const j = await res.json();
  const list: { name?: string; admin1?: string; admin2?: string; country?: string; latitude?: number; longitude?: number; timezone?: string }[] = Array.isArray(j?.results) ? j.results : [];
  return list.filter((r) => typeof r.name === 'string' && typeof r.latitude === 'number' && typeof r.longitude === 'number')
    .map((r) => ({ name: r.name!, detail: [r.admin2 !== r.name ? r.admin2 : undefined, r.admin1, r.country].filter(Boolean).join(', '), lat: Math.round(r.latitude! * 10000) / 10000, lon: Math.round(r.longitude! * 10000) / 10000, tz: r.timezone || Intl.DateTimeFormat().resolvedOptions().timeZone }));
}

const MIT_NAMEN = 'Such deinen Ort mit Namen oder Postleitzahl.';
/**
 * What to say when the browser gives no position, each with the way on. `code`: the one of the browser's error (1 not allowed, 2 not to be
 * had, 3 took too long); none: this browser knows no position at all. Only 1 is a matter of permissions; the search by name always works.
 */
export const standortSatz = (code?: number): string => (code === undefined ? `Dieser Browser gibt keinen Standort frei. ${MIT_NAMEN}`
  : code === 1 ? 'Der Standort ist nicht freigegeben. Gib ihn im Browser frei oder such deinen Ort mit Namen oder Postleitzahl.'
  : `Der Standort ließ sich nicht bestimmen. ${MIT_NAMEN}`);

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
const lokal = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}T${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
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

/** Simplified PV power estimate in kW from global horizontal irradiance (W/m²). Clearly an estimate. */
export const pvKw = (ghi: number, kwp: number) => Math.max(0, (kwp * ghi) / 1000 * 0.82);
export interface Window { start: string; end: string; kwh: number; hours: number }

const HOUR = 3600_000;
const adjacent = (a: WeatherHour, b: WeatherHour) => Date.parse(b.time) - Date.parse(a.time) === HOUR;

/** What an hour needs for work outdoors (paint, glue, sanding): daylight, dry, mild, not damp, calm. `risk`: rain risk in %, `boee`: gusts in km/h, both "below". */
export const DRAUSSEN = { temp: 8, humidity: 85, wind: 15, risk: 25, boee: 35 };
export type DraussenGrund = 'nacht' | 'regen' | 'wind' | 'kalt' | 'feucht';
/** What speaks against work outdoors in this hour (empty: nothing). The one place with the rule: dryWindow and the words about it (werkstattwetter.ts) read it. */
export function draussenGrund(h: WeatherHour): DraussenGrund[] {
  const out: DraussenGrund[] = [];
  if (!h.isDay) out.push('nacht');
  if (!(h.precipProb < DRAUSSEN.risk && h.precip < 0.1)) out.push('regen');
  if (!(h.wind < DRAUSSEN.wind && (h.gust === undefined || h.gust < DRAUSSEN.boee))) out.push('wind');
  if (!(h.temp >= DRAUSSEN.temp)) out.push('kalt');
  if (h.humidity === undefined ? h.code === 45 || h.code === 48 : h.humidity > DRAUSSEN.humidity) out.push('feucht');   // (fog is damp also where the service names no humidity)
  return out;
}
/**
 * Does the sun stand over the whole hour? `isDay` is the value at the hour's stamp only: at 16:00 it is still day when the
 * sun goes down at 16:18. Where the sunset of the day is not known, the last hour of light is left out.
 */
export function ganzHell(hourly: WeatherHour[], i: number, tage: readonly Pick<WeatherDay, 'date' | 'sunset'>[]): boolean {
  const h = hourly[i], n = hourly[i + 1]; if (!h.isDay) return false;
  const unter = Date.parse(tage.find((d) => d.date === h.time.slice(0, 10))?.sunset ?? '');
  return Number.isFinite(unter) ? Date.parse(h.time) + HOUR <= unter : !n || !adjacent(h, n) || n.isDay;
}
/** First dry, mild and calm window of at least `minH` whole hours of daylight (for work outdoors). `tage`: the days of the forecast, for their sunset. */
export function dryWindow(hourly: WeatherHour[], minH = 3, from = new Date(), tage: readonly Pick<WeatherDay, 'date' | 'sunset'>[] = []): Window | null {
  if (!Number.isInteger(minH) || minH < 1) return null;
  let run: WeatherHour[] = [];
  for (const [i, h] of hourly.entries()) {
    const ok = Date.parse(h.time) >= from.getTime() && !draussenGrund(h).length && ganzHell(hourly, i, tage);
    if (!ok || (run.length && !adjacent(run[run.length - 1], h))) {
      if (run.length >= minH) break;
      run = [];
    }
    if (ok) run.push(h);
  }
  if (run.length < minH) return null;
  return { start: run[0].time, end: run[run.length - 1].time, kwh: 0, hours: run.length };
}

export function todayDaily(data: WeatherData | undefined, now = new Date()): WeatherDay | undefined {
  if (!data) return undefined;
  const key = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  // only today's own entry: a stored forecast that no longer covers today (app opened offline after a week) must not lend another day's sunrise to this one
  return data.daily.find((d) => d.date === key);
}

/* ---- air and water: what outdoor air means indoors (Magnus formula over water, -45 to 60 °C) ---- */
const saett = (t: number) => 6.112 * Math.exp((17.62 * t) / (243.12 + t));   // saturation vapour pressure in hPa
/** Dew point in °C of air with this temperature (°C) and relative humidity (%): how much water the air carries. */
export function taupunkt(temp: number, humidity: number): number {
  const g = Math.log(Math.min(100, Math.max(1, humidity)) / 100) + (17.62 * temp) / (243.12 + temp);
  return (243.12 * g) / (17.62 - g);
}
/** Relative humidity (%) the same air has once it is `innen` °C warm (aired into a room): at most 100. */
export const drinnen = (temp: number, humidity: number, innen = 20): number => Math.min(100, (humidity * saett(temp)) / saett(innen));

/** "heute", "morgen" or the short weekday ("Sa") of an ISO time or date key; `lang`: "am Samstag" (in a sentence, where "So" would read as a word). */
export function tagWort(iso: string, now: Date, lang = false): string {
  const key = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const day = iso.slice(0, 10);
  if (day === key(now)) return 'heute';
  if (day === key(new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1))) return 'morgen';
  return lang ? `am ${new Date(day + 'T12:00').toLocaleDateString('de-AT', { weekday: 'long' })}` : fmtDayShort(day + 'T12:00').replace(/\.$/, '');
}
/** "heute 13 Uhr", "Sa 9 Uhr": a full hour in words. */
export const stundeWort = (iso: string, now: Date) => `${tagWort(iso, now)} ${new Date(iso).getHours()} Uhr`;

/** A rounded number in words, never "-0". */
export const rund = (v: number, stellen = 0) => fmtNum(Number(v.toFixed(stellen)) || 0, stellen);
export interface WeatherAlert {
  level: 'warn' | 'info'; kind: 'regen' | 'sturm' | 'frost' | 'hitze' | 'uv' | 'feucht' | 'trocken'; title: string; detail: string;
  /** the hour the hint is about (its stamp), where it has one: the diagrams can show it */
  at?: string;
}
/** Dew point (°C) from which filament needs care, and below which airing dries a heated room. */
export const TAU = { feucht: 14, trocken: 5 };
/**
 * Simple rule-based hints from the forecast (not an official warning service). Every sentence follows from the numbers:
 * the strongest gust of the storm with its span, the first three hours with 5 mm (from their first wet hour, named by what
 * falls in them and in the wet piece they begin), frost, heat and UV with their day, and what the dew point of the next 24
 * hours means for filament and for airing the workshop. Today speaks only of the hours still to come: a frost of the morning is no hint in the evening.
 */
export function weatherAlerts(data: WeatherData, from = new Date()): WeatherAlert[] {
  const out: WeatherAlert[] = [];
  const t0 = Math.floor(from.getTime() / HOUR) * HOUR;   // the running hour counts: its rain and gusts are still to come
  const h = data.hourly.filter((x) => new Date(x.time).getTime() >= t0);
  const heute = `${from.getFullYear()}-${String(from.getMonth() + 1).padStart(2, '0')}-${String(from.getDate()).padStart(2, '0')}`;
  // today from its hours still to come (the values of the day also cover the hours that are over); without such an hour today says nothing
  const rest = h.filter((x) => x.time.startsWith(heute));
  const tage = data.daily.filter((d) => d.date >= heute).flatMap((d) => {
    if (d.date !== heute) return [d];
    if (!rest.length) return [];
    const t = rest.map((x) => x.temp).filter(Number.isFinite), uv = rest.flatMap((x) => (x.uv === undefined ? [] : [x.uv]));
    // (hours that name no UV: the value of the day stays while the sun is up)
    return [{ ...d, tmin: Math.min(...t), tmax: Math.max(...t), uvMax: uv.length ? Math.max(...uv) : from.getTime() < Date.parse(d.sunset) ? d.uvMax : undefined }];
  });
  // the storm: from the first hour with gusts of 50 km/h until they stay below it for three hours; named by its strongest gust
  const a = h.findIndex((x) => (x.gust ?? 0) >= 50);
  if (a >= 0) {
    let b = a, top = a;
    for (let i = a + 1; i < h.length && i - b <= 3; i++) if ((h[i].gust ?? 0) >= 50) { b = i; if (h[i].gust! > h[top].gust!) top = i; }
    const ende = new Date(new Date(h[b].time).getTime() + HOUR); const bis = lokal(ende);   // the storm's last hour ends an hour after its stamp
    const span = a === 0 ? `jetzt bis ${stundeWort(bis, from)}` : b === a ? stundeWort(h[a].time, from)
      : tagWort(h[a].time, from) === tagWort(bis, from) ? `${tagWort(bis, from)} ${new Date(h[a].time).getHours()} bis ${ende.getHours()} Uhr` : `${stundeWort(h[a].time, from)} bis ${stundeWort(bis, from)}`;
    out.push({ level: 'warn', kind: 'sturm', title: 'Sturmböen', detail: `bis ${Math.round(h[top].gust!)} km/h, ${span}`, at: h[top].time });
  }
  for (let i = 0; i + 3 <= h.length; i++) {
    if (!(h[i].precip + h[i + 1].precip + h[i + 2].precip >= 5)) continue;
    let a = i; while (h[a].precip < 0.1) a++;   // the window begins with its first wet hour, not with a dry one before it
    const wet = h.slice(a, a + 3).filter((x) => x.precip >= 0.1), sum = wet.reduce((s, x) => s + x.precip, 0), flocken = wet.filter(schneit).length;
    let b = a; while (b < h.length && h[b].precip >= 0.1) b++;   // the wet piece that begins here, as far as it stays wet: what the sentence and the small field call by one word
    // (snow is not called rain; both in the window, or snow later in its piece: neither word)
    const title = flocken === wet.length ? 'Starker Schneefall möglich' : flocken || h.slice(a, b).some(schneit) ? 'Starker Niederschlag möglich' : 'Starkregen möglich';
    out.push({ level: 'warn', kind: 'regen', title, detail: `etwa ${fmtNum(sum, 1)} mm in 3 Stunden ab ${a === 0 ? 'jetzt' : stundeWort(h[a].time, from)}`, at: h[a].time });
    break;
  }
  const frost = tage.find((d) => d.tmin <= 0); if (frost) out.push({ level: 'info', kind: 'frost', title: 'Frost', detail: `${tagWort(frost.date, from, true)} ${Math.round(frost.tmin) === 0 ? 'um 0' : `bis ${rund(frost.tmin)}`} °C` });
  const hitze = tage.find((d) => d.tmax >= 30); if (hitze) out.push({ level: 'info', kind: 'hitze', title: 'Hitze', detail: `${tagWort(hitze.date, from, true)} bis ${fmtNum(hitze.tmax)} °C: Drucker nicht in die Sonne stellen, PLA-Teile nicht im Auto lassen` });
  const uv = tage.find((d) => (d.uvMax ?? 0) >= 6); if (uv) out.push({ level: 'info', kind: 'uv', title: 'Hoher UV-Index', detail: `${tagWort(uv.date, from, true)} bis UV ${fmtNum(uv.uvMax!)} (${uvLabel(uv.uvMax!)})` });
  // the water in the air of the next 24 hours, as dew point
  const tau = h.slice(0, 24).filter((x) => x.humidity !== undefined).map((x) => ({ at: x.time, td: taupunkt(x.temp, x.humidity!), in20: drinnen(x.temp, x.humidity!) }));
  if (tau.length) {
    const hoch = tau.reduce((m, x) => (x.td > m.td ? x : m)), tief = tau.reduce((m, x) => (x.td < m.td ? x : m));
    if (hoch.td >= TAU.feucht) out.push({ level: 'info', kind: 'feucht', title: 'Feuchte Luft', detail: `Taupunkt bis ${rund(hoch.td)} °C: Rollen geschlossen halten, PETG, TPU und Nylon vor dem Druck trocknen`, at: hoch.at });
    else if (hoch.td < TAU.trocken) out.push({ level: 'info', kind: 'trocken', title: 'Trockene Luft', detail: `Taupunkt ${Math.round(tief.td) === Math.round(hoch.td) ? '' : `${rund(tief.td)} bis `}${rund(hoch.td)} °C: Lüften trocknet die Werkstatt (bei 20 °C drinnen höchstens ${rund(hoch.in20)} %)` });
  }
  return out;
}

/* ---- for the diagrams (src/ui/WetterDiagramme.tsx) ---- */
/** The hours of a diagram: `count` hours from the running one, with `back` hours before it (so the mark for "now" has a past). Fewer when the forecast ends. */
export function hoursFrom(hourly: WeatherHour[], from: Date, count: number, back = 1): WeatherHour[] {
  const t0 = Math.floor(from.getTime() / 3600_000) * 3600_000 - back * 3600_000;
  const i = hourly.findIndex((h) => new Date(h.time).getTime() >= t0);
  return i < 0 ? [] : hourly.slice(i, i + count);
}
/** Where the wind comes from, in the eight directions people say ("SW"). */
export const compass = (deg: number) => ['N', 'NO', 'O', 'SO', 'S', 'SW', 'W', 'NW'][Math.round((((deg % 360) + 360) % 360) / 45) % 8];
/** The words of the UV index (WHO). */
export const uvLabel = (uv: number) => (uv < 3 ? 'niedrig' : uv < 6 ? 'mäßig' : uv < 8 ? 'hoch' : uv < 11 ? 'sehr hoch' : 'extrem');
/** Estimated solar energy of each day in kWh: the hours' pvKw added up (one hour of x kW = x kWh). */
export function dailyPvKwh(hourly: WeatherHour[], kwp: number): Record<string, number> {
  const out: Record<string, number> = {};
  for (const h of hourly) { const k = h.time.slice(0, 10); out[k] = (out[k] ?? 0) + pvKw(h.ghi, kwp); }
  return out;
}
/** Height of the sun over the horizon in degrees, `hours` after its highest point of the day (negative: before). */
export function sunElevation(lat: number, date: Date, hours: number): number {
  const rad = Math.PI / 180;
  const n = Math.floor((Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) - Date.UTC(date.getFullYear(), 0, 0)) / 86400_000);
  const decl = -23.44 * Math.cos((2 * Math.PI * (n + 10)) / 365) * rad;
  return Math.asin(Math.sin(lat * rad) * Math.sin(decl) + Math.cos(lat * rad) * Math.cos(decl) * Math.cos(hours * 15 * rad)) / rad;
}
/** Where the air pressure goes within the next `span` hours (from the forecast): the change in hPa and its word; null without the values. */
export function pressureTrend(hourly: WeatherHour[], from: Date, span = 3): { delta: number; label: 'steigt' | 'fällt' | 'gleichbleibend' } | null {
  const h = hoursFrom(hourly, from, span + 1, 0); const a = h[0]?.pressure, b = h[span]?.pressure;
  if (a === undefined || b === undefined) return null;
  const delta = b - a; return { delta, label: delta >= 1 ? 'steigt' : delta <= -1 ? 'fällt' : 'gleichbleibend' };
}
