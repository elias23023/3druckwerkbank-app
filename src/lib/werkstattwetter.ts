import type { WeatherDay, WeatherHour } from '../types';
import { fmtTime } from './format';
import { rund } from './weather';
import { DRAUSSEN, TAU, draussenGrund, drinnen, dryWindow, ganzHell, stundeWort, tagWort, taupunkt, type DraussenGrund } from './wetterrechnen';
import { solarProzent } from './solarplan';
import type { Jetzt } from './wetterlage';
import { nass, schneit, solarQuelle } from './wettersatz';

/**
 * The weather as three answers for the workshop, and the colours of the sky band under the hourly diagrams (pure, no
 * store, no React; scripts/werkstattwetter-test.mjs). The panel that shows the answers: src/ui/Werkstattfragen.tsx.
 *
 * All limits are rules of thumb of this app, not of a maker: every answer carries its rule in words (`regel`).
 */
const HOUR = 3600_000;
const gross = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const stundenwert = (iso: string) => new Date(iso).getHours();

export interface Antwort {
  id: 'sonne' | 'luft' | 'draussen';
  frage: string;
  /** the answer itself, a few words */
  antwort: string;
  /** one line of reasons */
  detail: string;
  /** the one number that carries the answer, and what it counts */
  zahl?: string; zahlWort?: string;
  stand: 'gut' | 'neutral' | 'achtung';
  /** the rule behind it, in words */
  regel: string;
  /** the hour the answer is about (its stamp): the diagrams can show it */
  at?: string;
}

/* ---- 1. print with the sun ---- */
/** "Heute 14:20–15:56", over midnight "Sa 22:10 bis So 03:00". */
export function zeitraum(start: number, ende: number, now: Date): string {
  const a = new Date(start), b = new Date(ende); const key = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const ta = gross(tagWort(key(a), now));
  return key(a) === key(b) ? `${ta} ${fmtTime(a)}–${fmtTime(b)}` : `${ta} ${fmtTime(a)} bis ${tagWort(key(b), now)} ${fmtTime(b)}`;
}
interface SonnePlan {
  best?: { start: number; end: number; usableWh: number; demandWh: number } | null; problem?: string;
  custom: boolean; preset: { name?: string; minutes: number } | null;
}
/** Which print, when, and how much of it the sun carries (the numbers come from src/lib/solarplan.ts). Null without a solar plant. */
export function sonneAntwort(p: SonnePlan, now: Date): Antwort | null {
  if (!p.preset) return null;
  const regel = 'Das früheste Fenster der nächsten 48 Stunden, in dem die Solaranlage den größten Teil des Drucks trägt. Dafür genügt oft auch Licht durch Wolken. Schätzung ohne Hausverbrauch und Akku.';
  const kopf = { id: 'sonne' as const, frage: 'Mit Sonne drucken', regel };
  if (!p.best) return { ...kopf, antwort: 'Kein Sonnenfenster', detail: p.problem ?? '', stand: 'neutral' };
  const prozent = solarProzent(p.best);
  return { ...kopf, antwort: zeitraum(p.best.start, p.best.end, now), detail: solarQuelle(p.custom, p.preset), zahl: prozent ? `${prozent} %` : 'unter 1 %', zahlWort: 'Solarstrom', stand: prozent >= 50 ? 'gut' : 'neutral' };
}

/* ---- 2. air the workshop, keep the spools closed ---- */
/** Hours of the day a person airs a workshop in; the running hour always counts, whoever asks is awake. */
export const LUEFTEN = { von: 7, bis: 22, boee: 50, gleich: 1 };
interface Luftstunde { at: string; tau: number; jetzt: boolean }
export interface Luft {
  tau: number; innen: number;
  /** the best hour, and how damp its air is once it has 20 °C */
  beste?: Luftstunde & { innen: number };
  feuchtAb?: { at: string; tau: number };
  /** the driest air of all hours to come, by night and in rain too (missing where the forecast names no humidity) */
  trockenste?: { at: string; tau: number; nass: boolean; schnee: boolean; sturm: boolean };
  /** without a best hour: it rains now, calmly, and the air has under 5 °C, ... */
  kurz: boolean;
  /** ... the next dry and calm hour, whose humidity is not known, ... */
  frei?: string;
  /** ... and what the hours a person airs in have in common */
  sperre?: 'regen' | 'sturm' | 'beides';
  /** what falls in this hour, and in the wet hours to come: snow is not called rain */
  faelltJetzt: Nass; faellt: Nass;
}
type Nass = 'Regen' | 'Schnee' | 'Regen und Schnee';
const faellt = (h: readonly { nass: boolean; schnee: boolean }[]): Nass => { const n = h.filter((x) => x.nass), s = n.filter((x) => x.schnee).length; return !s ? 'Regen' : s === n.length ? 'Schnee' : 'Regen und Schnee'; };
/**
 * The air outside right now and the best hour to air in the next 24 hours. Rule: the driest air (lowest dew point) of
 * the running hour and the hours from 7 to 22 o'clock without rain or gusts of 50 km/h. Differences that change nothing
 * count as none, then the earlier hour wins: up to 1 °C, and everything below 5 °C (such air dries the room anyway).
 * The running hour has the air of `cur`; an hour without humidity is an unknown one, never a wet one.
 * Null without a humidity value for now.
 */
export function luft(hourly: WeatherHour[], cur: Pick<Jetzt, 'temp' | 'humidity'>, now: Date): Luft | null {
  if (cur.humidity === undefined) return null;
  const t0 = Math.floor(now.getTime() / HOUR) * HOUR, tau = taupunkt(cur.temp, cur.humidity), innen = drinnen(cur.temp, cur.humidity);
  const alle = hourly.filter((x) => { const t = new Date(x.time).getTime(); return t >= t0 && t < t0 + 24 * HOUR; }).map((x) => {
    const jetzt = new Date(x.time).getTime() === t0, std = stundenwert(x.time), wach = jetzt || (std >= LUEFTEN.von && std < LUEFTEN.bis);
    const luftwert = jetzt ? { tau, innen } : x.humidity !== undefined ? { tau: taupunkt(x.temp, x.humidity), innen: drinnen(x.temp, x.humidity) } : undefined;
    return { at: x.time, jetzt, wach, nass: nass(x), schnee: schneit(x), sturm: (x.gust ?? 0) >= LUEFTEN.boee, luft: luftwert };
  });
  const h = alle.flatMap(({ luft: l, ...x }) => (l ? [{ ...x, ...l }] : [])), wach = alle.filter((x) => x.wach);
  const gut = h.filter((x) => x.wach && !x.nass && !x.sturm);
  const tief = Math.min(...gut.map((g) => g.tau)); const b = gut.find((g) => g.tau <= Math.max(tief + LUEFTEN.gleich, TAU.trocken));
  const nach = tau < TAU.feucht ? h.filter((g) => g.tau >= TAU.feucht) : [], kommt = h.filter((g) => !g.jetzt);
  const tiefst = Math.min(...kommt.map((g) => g.tau));
  return {
    tau, innen,
    beste: b && { at: b.at, tau: b.tau, jetzt: b.jetzt, innen: b.innen },
    feuchtAb: nach.length ? { at: nach[0].at, tau: Math.max(...nach.map((g) => g.tau)) } : undefined,
    trockenste: kommt.find((g) => g.tau <= tiefst + LUEFTEN.gleich),
    kurz: !b && tau < TAU.trocken && h.some((x) => x.jetzt && !x.sturm),
    frei: b ? undefined : wach.find((x) => !x.nass && !x.sturm)?.at,
    sperre: b || !wach.length ? undefined : wach.every((x) => x.sturm) ? 'sturm' : wach.some((x) => x.sturm) ? 'beides' : 'regen',
    faelltJetzt: faellt(wach.filter((x) => x.jetzt)), faellt: faellt(wach),
  };
}
/** Damp air now: when it gets drier, and what stands against airing then. Nothing where the hours to come are not known. */
function trockenerAb({ tau, beste: b, trockenste: t }: Luft, now: Date): string {
  if (b && !b.jetzt && b.tau <= tau - LUEFTEN.gleich) return b.tau < TAU.feucht ? `Lüften besser ${stundeWort(b.at, now)}.` : `Trockener ${stundeWort(b.at, now)} (Taupunkt ${rund(b.tau)} °C).`;
  if (!t) return '';
  if (t.tau > tau - LUEFTEN.gleich) return 'In 24 Stunden kaum trockener.';
  return `Trockener ${stundeWort(t.at, now)}${t.sturm ? ' bei Sturm' : t.nass ? ` bei ${t.schnee ? 'Schnee' : 'Regen'}` : ''} (Taupunkt ${rund(t.tau)} °C).`;
}
export function luftAntwort(hourly: WeatherHour[], cur: Pick<Jetzt, 'temp' | 'humidity'> | null, now: Date): Antwort | null {
  const l = cur && luft(hourly, cur, now); if (!l) return null;
  const b = l.beste, feucht = l.tau >= TAU.feucht;
  // the number belongs to the hour the answer speaks of
  const kopf = { id: 'luft' as const, frage: 'Lüften & Filament', zahl: `${rund(!feucht && b ? b.innen : l.innen)} %`, zahlWort: 'Feuchte bei 20\u00a0°C', at: b?.at,
    regel: `Der Taupunkt sagt, wie viel Wasser die Luft trägt: ab ${TAU.feucht} °C Rollen zu, unter ${TAU.trocken} °C trocknet Lüften. Die Zahl: so feucht ist die Luft von draußen zur genannten Stunde, sobald sie drinnen 20 °C hat. Beste Stunde: die trockenste Luft jetzt oder zwischen ${LUEFTEN.von} und ${LUEFTEN.bis} Uhr, trocken und ohne Sturm.` };
  const tau = `Taupunkt ${rund(l.tau)} °C`;
  if (feucht) return { ...kopf, antwort: 'Rollen zu', stand: 'achtung', detail: [`${tau}.`, trockenerAb(l, now), 'PETG, TPU und Nylon vorher trocknen.'].filter(Boolean).join(' ') };
  const spaeter = l.feuchtAb ? `Ab ${stundeWort(l.feuchtAb.at, now)} Rollen zu: Taupunkt bis ${rund(l.feuchtAb.tau)} °C` : '';
  if (!b) {
    // cold air dries the room in rain too, the window just must not let the rain in; only the storm says no
    if (l.kurz) return { ...kopf, antwort: 'Kurz lüften trocknet', stand: 'neutral', detail: spaeter || `${tau}, ${l.faelltJetzt}: Fenster nur kippen` };
    if (l.frei) return { ...kopf, antwort: `${gross(stundeWort(l.frei, now))} lüften`, stand: 'neutral', detail: `Jetzt ${tau}, dann trocken und ohne Sturm`, at: l.frei, zahl: undefined };   // (how damp that hour is, nobody knows)
    if (l.sperre === 'sturm') return { ...kopf, antwort: 'Zum Lüften zu stürmisch', stand: 'neutral', detail: spaeter || `${tau}. Tagsüber Böen ab ${LUEFTEN.boee} km/h` };
    return { ...kopf, antwort: l.sperre === 'beides' ? `Tagsüber nur ${l.faellt === 'Regen und Schnee' ? 'Regen, Schnee' : l.faellt} oder Sturm` : `Tagsüber nur ${l.faellt}`, stand: 'neutral', detail: spaeter || (l.sperre === 'beides' ? tau : `${tau}. Fenster höchstens kippen`) };
  }
  const wirkt = (t: number) => (t < TAU.trocken ? ', trocknet die Werkstatt' : '');
  return { ...kopf, antwort: b.jetzt ? 'Jetzt lüften' : `${gross(stundeWort(b.at, now))} lüften`, stand: b.tau < TAU.trocken ? 'gut' : 'neutral',
    detail: spaeter || (b.jetzt ? `${tau}${wirkt(l.tau)}` : b.tau < TAU.trocken ? `Taupunkt dann ${rund(b.tau)} °C${wirkt(b.tau)}` : `${tau}, dann ${rund(b.tau)} °C`) };
}

/* ---- 3. paint and glue outdoors ---- */
type Hindernis = Exclude<DraussenGrund, 'nacht'>;
const GRUND: Record<Hindernis, string> = { regen: 'zu nass', wind: 'zu windig', kalt: `zu kalt (unter ${DRAUSSEN.temp} °C)`, feucht: 'zu feucht' };
/** What most often keeps the daylight hours still to come from being fit for work outdoors, and whether that is more than half of them; undefined without such an hour. */
export function hindernis(hourly: WeatherHour[], now: Date, tage: readonly WeatherDay[] = []): { grund: Hindernis; meist: boolean } | undefined {
  const n: Partial<Record<DraussenGrund, number>> = {}; let hell = 0;
  hourly.forEach((h, i) => { if (new Date(h.time).getTime() < now.getTime() || !ganzHell(hourly, i, tage)) return; hell++; for (const g of draussenGrund(h)) n[g] = (n[g] ?? 0) + 1; });
  const grund = (Object.keys(GRUND) as Hindernis[]).filter((g) => n[g]).sort((a, b) => n[b]! - n[a]!)[0];
  return grund && { grund, meist: n[grund]! > hell / 2 };
}
/** The rule for work outdoors in words, every limit of DRAUSSEN in it: the one text behind the rule of the answer and the visible line "Faustregeln" (src/ui/Werkstattfragen.tsx). */
export const DRAUSSEN_REGEL = `kein Regen (Risiko unter ${DRAUSSEN.risk} %), ab ${DRAUSSEN.temp} °C, höchstens ${DRAUSSEN.humidity} % Luftfeuchte, Wind unter ${DRAUSSEN.wind} km/h, Böen unter ${DRAUSSEN.boee} km/h`;
export function draussenAntwort(hourly: WeatherHour[], now: Date, tage: readonly WeatherDay[] = []): Antwort {
  const kopf = { id: 'draussen' as const, frage: 'Draußen lackieren & kleben',
    regel: `Mindestens 3 Stunden bei Tageslicht: ${DRAUSSEN_REGEL}. Was dein Lack verlangt, steht auf der Dose.` };
  const w = dryWindow(hourly, 3, now, tage);
  if (!w) {
    const g = hindernis(hourly, now, tage); const ende = hourly[hourly.length - 1];
    return { ...kopf, antwort: 'Kein Fenster in Sicht', stand: 'neutral', detail: g && ende ? `Bis ${tagWort(ende.time, now)} ${g.meist ? 'meist' : 'keine 3 Stunden am Stück, immer wieder'} ${GRUND[g.grund]}` : 'Die Vorhersage reicht nicht weit genug' };
  }
  const drin = hourly.filter((h) => h.time >= w.start && h.time <= w.end); const t = drin.map((h) => h.temp), wind = Math.max(...drin.map((h) => h.wind));
  const lo = rund(Math.min(...t)), hi = rund(Math.max(...t));
  return { ...kopf, antwort: `${gross(tagWort(w.start, now))} ${stundenwert(w.start)}–${stundenwert(w.end) + 1} Uhr`, zahl: `${w.hours} h`, zahlWort: 'trocken und ruhig', stand: 'gut', at: w.start,
    detail: `${lo === hi ? lo : `${lo} bis ${hi}`} °C, Wind bis ${rund(wind)} km/h` };
}

/* ================================================================== the band of the sky */
export type Licht = 'nacht' | 'daemmer' | 'tag' | 'ohne';
export interface HimmelPunkt { t: number; licht: Licht; wolken: number }
export interface HimmelNass { t: number; mm: number; schnee: boolean }
const MIN = 60_000;
/** How far the twilight reaches from sunrise or sunset into the night and into the day (minutes). */
const DAEMMER = { nacht: 40, tag: 50 };
/**
 * The sky over the hours of a diagram, half an hour more on both sides, as points of pure colour in the order of time:
 * night, the low sun at sunrise and sunset, day, each with the cloud cover (0 to 1). A day whose sunrise or sunset is
 * unknown is 'ohne' (a plain band).
 */
export function himmel(stunden: WeatherHour[], tage: WeatherDay[]): HimmelPunkt[] {
  if (!stunden.length) return [];
  const zeiten = stunden.map((h) => new Date(h.time).getTime()); const von = zeiten[0] - 30 * MIN, bis = zeiten[zeiten.length - 1] + 30 * MIN;
  const sonne = new Map<string, [number, number]>();
  for (const d of tage) { const a = new Date(d.sunrise).getTime(), b = new Date(d.sunset).getTime(); if (Number.isFinite(a) && Number.isFinite(b) && b > a) sonne.set(d.date, [a, b]); }
  const key = (t: number) => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  const wolken = (t: number) => { const i = Math.min(zeiten.length - 1, Math.max(0, Math.round((t - zeiten[0]) / HOUR))); const c = stunden[i].cloud; return Number.isFinite(c) ? Math.min(1, Math.max(0, c / 100)) : 0; };
  const punkte = new Map<number, Licht>();
  // the turns of the light first: the hours that lie inside a twilight are left to the blend between its points
  const zonen: [number, number][] = [];
  for (const [a, b] of sonne.values()) {
    const halb = Math.min(DAEMMER.tag * MIN, (b - a) / 2);
    for (const [t, l] of [[a - DAEMMER.nacht * MIN, 'nacht'], [a, 'daemmer'], [a + halb, 'tag'], [b - halb, 'tag'], [b, 'daemmer'], [b + DAEMMER.nacht * MIN, 'nacht']] as [number, Licht][]) punkte.set(t, l);
    zonen.push([a - DAEMMER.nacht * MIN, a + halb], [b - halb, b + DAEMMER.nacht * MIN]);
  }
  for (const t of [von, ...zeiten, bis]) {
    if (zonen.some(([a, b]) => t > a && t < b)) continue;
    const s = sonne.get(key(t)); punkte.set(t, !s ? 'ohne' : t >= s[0] && t <= s[1] ? 'tag' : 'nacht');
  }
  // (points just outside the band stay: an SVG or CSS gradient blends towards them)
  return [...punkte].sort((a, b) => a[0] - b[0]).filter(([t]) => t >= von - 2 * HOUR && t <= bis + 2 * HOUR).map(([t, licht]) => ({ t, licht, wolken: wolken(t) }));
}
/** The wet hours (the same rule as everywhere: from 0,1 mm at a risk of 30 %), each at the middle of its hour. */
export const nasseStunden = (stunden: WeatherHour[]): HimmelNass[] => stunden.filter(nass).map((h) => ({ t: new Date(h.time).getTime() + 30 * MIN, mm: h.precip, schnee: schneit(h) }));
/** The colour of a point: the look's sky colours (--hb-*, bogenglas.css), dimmed towards the grey of a cloudy day or night. */
export function himmelFarbe({ licht, wolken }: Pick<HimmelPunkt, 'licht' | 'wolken'>): string {
  if (licht === 'ohne') return 'var(--hb-ohne, #8296a8)';
  const [rein, grau, stark] = licht === 'nacht' ? ['var(--hb-nacht, #2b3f7a)', 'var(--hb-nacht-grau, #3c475c)', 0.7] : licht === 'daemmer' ? ['var(--hb-daemmer, #ee9a5f)', 'var(--hb-tag-grau, #a3b0bd)', 0.6] : ['var(--hb-tag, #7cc4f5)', 'var(--hb-tag-grau, #a3b0bd)', 0.92];
  return `color-mix(in srgb, ${grau} ${Math.round(wolken * (stark as number) * 100)}%, ${rein})`;
}
