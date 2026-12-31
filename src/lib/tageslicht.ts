import type { WeatherDay, WeatherHour } from '../types';

/** The light of one day for the card of the day (src/ui/Tageskarte.tsx). Pure and without imports that node cannot load: scripts/tageslicht-test.mjs. */
export interface Tageslicht {
  /** colours along the way from sunrise (0) to sunset (1) */
  marks: { pos: number; color: string }[];
  /** hours of real sun, to the half hour */
  stunden: number;
}
const anteil = (iso: string) => { const d = new Date(iso); return (d.getHours() * 60 + d.getMinutes()) / 1440; };
const mix = (a: number[], b: number[], t: number) => a.map((v, i) => Math.round(v + (b[i] - v) * t));

/**
 * How much sun really comes through, hour by hour between sunrise and sunset, from the cloud cover of the forecast. The curve is
 * painted with it: full sun a strong gold (orange near sunrise and sunset), half sun a pale straw yellow, clouds a cool grey-blue,
 * rain and snow a deeper grey-blue (a saturated blue looked like the clearest sky), so the day can be read at a glance. Null when the forecast has fewer than two hours of that day's light.
 */
export function tageslicht(hourly: WeatherHour[], tag: WeatherDay | undefined): Tageslicht | null {
  if (!tag) return null;
  const auf = anteil(tag.sunrise), unter = anteil(tag.sunset); if (!(unter > auf)) return null;
  const halb = .5 / 24, marks: Tageslicht['marks'] = []; let stunden = 0;
  for (const h of hourly) {
    if (h.time.slice(0, 10) !== tag.date) continue;
    const f = (new Date(h.time).getHours() + .5) / 24; if (f < auf - halb || f > unter + halb) continue;
    const sonne = Math.max(0, Math.min(1, 1 - (h.cloud ?? 0) / 100)), pos = Math.max(0, Math.min(1, (f - auf) / (unter - auf)));
    const hoch = Math.min(1, Math.min(pos, 1 - pos) / .16);   // near sunrise and sunset the light is warmer and lower
    const gold = mix([255, 138, 60], [255, 204, 51], hoch), stroh = mix([232, 196, 150], [233, 222, 170], hoch);
    const trocken = sonne >= .5 ? mix(stroh, gold, (sonne - .5) * 2) : mix([118, 134, 160], stroh, sonne * 2);
    marks.push({ pos, color: `rgb(${(h.precip > .05 ? mix([84, 118, 158], [120, 152, 188], sonne) : trocken).join(' ')})` });
    if (f >= auf && f <= unter) stunden += sonne;
  }
  return marks.length > 1 ? { marks, stunden: Math.round(stunden * 2) / 2 } : null;
}
/** The sun of a day in words, the right end of the line under the curve: "7,5 h Sonne", "kaum Sonne" (under an hour). After sunset that
 *  of tomorrow, as short as the line needs it on a phone (the sign of a sun stands before it): "morgen 3 h", "morgen trüb". */
export const sonnenWort = (l: Tageslicht | null, morgen = false): string => {
  if (!l) return '';
  const h = `${String(l.stunden).replace('.', ',')} h`;
  return morgen ? `morgen ${l.stunden < 1 ? 'trüb' : h}` : l.stunden < 1 ? 'kaum Sonne' : `${h} Sonne`;
};
