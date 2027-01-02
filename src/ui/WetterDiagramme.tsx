import { memo, useId, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import type { WeatherDay, WeatherHour } from '../types';
import { fmtDayShort, fmtTime } from '../lib/format';
import { wmo } from '../lib/weather';
import { compass, pvKw, sunElevation } from '../lib/wetterrechnen';
import { mindestSpanne, nass, stundeUnter } from '../lib/wettersatz';
import { himmel, himmelFarbe, nasseStunden } from '../lib/werkstattwetter';
import { WeatherIcon } from './WeatherIcon';

/**
 * The diagrams of the weather page (phone: src/mobile/MWetter.tsx, desktop: src/worlds/Wetter.tsx). Inline SVG, no chart
 * library. Rules: block „Wetter-Diagramme“ at the end of src/styles/global.css (colours as --wx-* on .wx).
 *
 * How they are built (the same in every diagram):
 * - Drawn 1:1 in CSS pixels at the measured width of their place (useBreite), so lines stay 2 px and type keeps its size.
 * - One axis per field. Two measures of different kind (rain risk in % and amount in mm, pressure and humidity) are two
 *   fields under each other on one time axis, never two scales in one field.
 * - Colour by what is measured: warm amber for temperature, sun and power, light blue for water, a pale ink for air.
 *   Text keeps the text colours; a short stroke or square of the mark's colour stands beside a value.
 * - Reading a value: the line above each diagram shows the values of the running hour; a tap, a sideways drag or the
 *   mouse moves the reading line to another hour (arrow keys with the keyboard); a swipe up or down scrolls the page and
 *   chooses nothing (useWahl). While an hour is chosen, a button "jetzt" at the end of that line lets go of it.
 *   The diagrams of one view share the chosen hour.
 * - Time: an hour of the forecast begins at its stamp (readHourly, lib/weather.ts). Instant values (temperature, wind,
 *   pressure) are drawn at the stamp; sums and means of the hour (rain, risk, solar power: `stunde`) in its middle. The
 *   line between two days stands at the 00:00 point.
 *   In a diagram of such hour values alone (rain, solar power) the pointer reads the hour whose bar it is on, and the
 *   reading line of a chosen hour stands in the middle of that hour (stundeUnter, lib/wetterlage.ts).
 * - Under the fields of every hourly diagram lies the band of the sky (Himmel): the colour of each hour from sunrise,
 *   sunset and cloud cover, with rain or snow falling from it in the wet hours. The time axis and the hour tiles hang on it.
 * - Missing values (an older stored forecast, a field the service left out) leave their series or field away; a diagram
 *   with nothing to draw says so in words.
 * - Motion: lines draw in once, bars grow once. Nothing loops; nothing moves with reduced motion.
 */

type Ton = 'warm' | 'wasser' | 'luft';
/** the margin right of every hourly diagram (px); with `links` it puts something outside on the diagram's grid */
export const RECHTS = 8;
type P = [number, number];
interface Seg { a: P; c1: P; c2: P; b: P }

const clamp = (n: number, a: number, b: number) => Math.min(b, Math.max(a, n));
const r1 = (n: number) => Math.round(n * 10) / 10;
/** A number in the app's language, without grouping ("1013", "−2,5"; never "-0"). */
/** One hour as a sentence for a screen reader: the tile itself shows five bare values one under the other. */
export const stundeSatz = (h: { time: string; temp: number; code: number; precipProb: number }, jetzt: boolean) => `${jetzt ? 'Jetzt' : `${Number(h.time.slice(11, 13))} Uhr`}: ${zahl(h.temp)} Grad, ${wmo(h.code).label}, ${h.precipProb} % Regenrisiko`;
export const zahl = (v: number, stellen = 0) => { const r = Number(v.toFixed(stellen)); return new Intl.NumberFormat('de-AT', { minimumFractionDigits: stellen, maximumFractionDigits: stellen, useGrouping: false }).format(r === 0 ? 0 : r).replace('-', '−'); };
const da = (v: number | undefined): v is number => typeof v === 'number' && Number.isFinite(v);
const tagKurz = (iso: string) => fmtDayShort(iso).replace(/\.$/, '');

/** How wide the place of each kind of diagram was when it was last measured: whoever comes back to the page draws it once, not twice. */
const zuletzt = new Map<string, number>();
/** The width of a diagram's place in CSS pixels (0 until it is measured for the first time, before the first paint). `art` names the kind of place. */
function useBreite(art: string): [React.RefObject<HTMLDivElement | null>, number] {
  const ref = useRef<HTMLDivElement | null>(null); const [w, setW] = useState(() => zuletzt.get(art) ?? 0);
  useLayoutEffect(() => {
    const el = ref.current; if (!el) return;
    const read = () => { const n = Math.round(el.clientWidth); if (n) zuletzt.set(art, n); setW(n); }; read();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(read); ro.observe(el); return () => ro.disconnect();
  }, [art]);
  return [ref, w];
}

/**
 * Choosing a value in a diagram. Mouse: what it points at. Finger or pen: a TAP chooses (a second tap on or beside the
 * chosen value lets go), a drag SIDEWAYS of 8 px reads along; a swipe up or down scrolls the page and chooses nothing
 * (the diagrams keep touch-action: pan-y, so the browser ends such a gesture with pointercancel, which also takes back
 * what the gesture chose). `lies` is set by the diagram on every render: the value under a pointer.
 */
function useWahl(aktiv: number | null, setze: (i: number | null) => void, nah: (a: number, b: number) => boolean) {
  const lies = useRef<(e: PointerEvent<SVGSVGElement>) => number | null>(() => null);
  const geste = useRef<{ id: number; x: number; y: number; vor: number | null; zieht: boolean } | null>(null);
  const maus = (e: PointerEvent<SVGSVGElement>) => e.pointerType === 'mouse';
  const zeigen = (e: PointerEvent<SVGSVGElement>) => { const i = lies.current(e); if (i !== null) setze(i); };
  const props = {
    onPointerDown: (e: PointerEvent<SVGSVGElement>) => { if (maus(e)) zeigen(e); else geste.current = { id: e.pointerId, x: e.clientX, y: e.clientY, vor: aktiv, zieht: false }; },
    onPointerMove: (e: PointerEvent<SVGSVGElement>) => {
      if (maus(e)) { zeigen(e); return; }
      const g = geste.current; if (!g || g.id !== e.pointerId) return;
      const dx = Math.abs(e.clientX - g.x), dy = Math.abs(e.clientY - g.y);
      if (!g.zieht && dx >= 8 && dx > dy) { g.zieht = true; try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* an older browser: the drag ends at the diagram's edge */ } }
      if (g.zieht) zeigen(e);
    },
    onPointerUp: (e: PointerEvent<SVGSVGElement>) => {
      if (maus(e)) return; const g = geste.current; geste.current = null; if (!g || g.id !== e.pointerId || g.zieht) return;
      if (Math.hypot(e.clientX - g.x, e.clientY - g.y) >= 8) return;
      const i = lies.current(e); if (i === null) return;
      setze(g.vor !== null && nah(g.vor, i) ? null : i);
    },
    onPointerCancel: () => { const g = geste.current; geste.current = null; if (g?.zieht) setze(g.vor); },
    onPointerLeave: (e: PointerEvent<SVGSVGElement>) => { if (maus(e)) setze(null); },
  };
  return { lies, props };
}
/** Back to the running hour (or today): shown while a value is chosen; on the phone the only way that needs no aim. */
function Zurueck({ text, onClick }: { text: string; onClick: () => void }) {
  return <button type="button" className="wx-zurueck" onClick={onClick} aria-label={`Auswahl aufheben, zurück zu ${text}`}>{text}</button>;
}

/** The marks of an axis from lo to hi: the largest clean step (1, 2 or 5 times a power of ten) that puts at least two marks
 *  into the field; where they would stand closer than `eng` pixels, every second one. The field itself keeps lo and hi. */
function schritte(lo: number, hi: number, px: number, eng = 17): { step: number; ticks: number[] } {
  const span = Math.max(1e-9, hi - lo); let best: { step: number; ticks: number[] } | null = null;
  for (let mag = 10 ** Math.ceil(Math.log10(span)); mag > span / 1000 && !best; mag /= 10) for (const k of [5, 2, 1]) {
    const step = k * mag; const ticks: number[] = [];
    for (let v = Math.ceil(lo / step - 1e-9) * step; v <= hi + step * 1e-9; v += step) ticks.push(Number(v.toFixed(6)));
    if (ticks.length >= 2) { best = { step, ticks }; break; }
  }
  if (!best) return { step: span, ticks: [Number(lo.toFixed(6))] };
  while (best.ticks.length > 2 && (px * best.step) / span < eng) {
    const step: number = best.step * 2; const ticks: number[] = best.ticks.filter((v) => Math.abs(v / step - Math.round(v / step)) < 1e-6);
    if (ticks.length < 2) break; best = { step, ticks };
  }
  return best;
}

/** A smooth line through points that never swings past them (monotone cubic): one Bezier piece between two points. */
function stuecke(p: P[]): Seg[] {
  const n = p.length; if (n < 2) return [];
  const dx: number[] = [], m: number[] = [];
  for (let i = 0; i < n - 1; i++) { dx.push(p[i + 1][0] - p[i][0]); m.push((p[i + 1][1] - p[i][1]) / (dx[i] || 1)); }
  const t: number[] = [m[0]];
  for (let i = 1; i < n - 1; i++) t.push(m[i - 1] * m[i] <= 0 ? 0 : (2 * m[i - 1] * m[i]) / (m[i - 1] + m[i]));
  t.push(m[n - 2]);
  return dx.map((d, i) => ({ a: p[i], c1: [p[i][0] + d / 3, p[i][1] + (t[i] * d) / 3], c2: [p[i + 1][0] - d / 3, p[i + 1][1] - (t[i + 1] * d) / 3], b: p[i + 1] }));
}
const pt = (q: P) => `${r1(q[0])},${r1(q[1])}`;
const vor = (s: Seg[]) => (s.length ? `M${pt(s[0].a)}` + s.map((q) => `C${pt(q.c1)} ${pt(q.c2)} ${pt(q.b)}`).join('') : '');
const zurueck = (s: Seg[]) => [...s].reverse().map((q) => `C${pt(q.c2)} ${pt(q.c1)} ${pt(q.a)}`).join('');
/** y of a piece at the share s (0..1) of its width (the control points lie at thirds, so x runs evenly). */
const aufStueck = (q: Seg, s: number) => { const u = 1 - s; return u * u * u * q.a[1] + 3 * u * u * s * q.c1[1] + 3 * u * s * s * q.c2[1] + s * s * s * q.b[1]; };
/** A bar from the base line up: round at the data end, square at the base. */
const balken = (x: number, y: number, w: number, base: number) => { const r = Math.min(4, w / 2, Math.max(0, base - y)); return `M${r1(x)},${r1(base)}V${r1(y + r)}Q${r1(x)},${r1(y)} ${r1(x + r)},${r1(y)}H${r1(x + w - r)}Q${r1(x + w)},${r1(y)} ${r1(x + w)},${r1(y + r)}V${r1(base)}Z`; };

/* ================================================================== hours: one or more fields on one time axis */
export interface Reihe {
  name: string;
  werte: (number | undefined)[];
  /** linie: the main line (2 px); duenn: a second, quieter line; balken: bars from the base line */
  art: 'linie' | 'duenn' | 'balken';
  ton: Ton;
  /** a wash under the line down to the base of the field */
  flaeche?: boolean;
  /** (duenn) a wash between this line and the series with this index: the span between wind and gusts */
  bis?: number;
  einheit: string; stellen?: number;
  /** write the highest and the lowest value at their points */
  enden?: boolean;
  /** the value is the sum or mean of the hour that BEGINS at the stamp (rain, risk, radiation; readHourly in lib/weather.ts):
   *  drawn in the middle of that hour, half a step right of the stamp, where instant values (temperature, wind) stand */
  stunde?: boolean;
}
export interface Feld {
  /** what the field shows, with its unit ("Menge in mm"); written over the field */
  titel?: string;
  hoehe: number;
  reihen: Reihe[];
  /** the axis starts at 0 (amounts, speeds, power) */
  abNull?: boolean;
  /** a fixed axis (0 to 100 %) */
  fest?: [number, number];
  /** the axis spans at least this much, so a nearly flat line stays flat */
  minSpanne?: number;
  /** written behind each step of the axis ("°") */
  nach?: string;
  /** mark the line of 0 (frost) */
  frost?: boolean;
  /** said in the field when every value is 0 ("kein Niederschlag erwartet") */
  still?: string;
}
interface Marke { von: number; bis: number; text: string }
interface VerlaufProps {
  /** what the diagram is, for screen readers ("Temperatur") */
  titel: string;
  stunden: WeatherHour[];
  jetzt: Date;
  felder: Feld[];
  /** the chosen hour (index into `stunden`), null: the running hour */
  aktiv: number | null; onAktiv: (i: number | null) => void;
  /** the days of the forecast: their sunrise and sunset colour the band of the sky under the fields; left out: no band */
  tage?: WeatherDay[];
  /** no hours written under the band: something with its own hours stands right below it (the hour tiles of the desktop) */
  ohneAchse?: boolean;
  /** where the wind comes from, per hour in degrees: a row of arrows under the fields */
  pfeile?: (number | undefined)[];
  /** a span of hours to point out (the best window for solar power): a bracket over the first field, with its words */
  marke?: Marke | null;
  /** said instead of the diagram when there is nothing to draw */
  leer?: string;
  /** a fixed width of the axis margin on the left (px), where something outside must stand on the same grid (the hour tiles of the desktop) */
  links?: number;
}

/* ================================================================== the band of the sky under an hourly diagram */
const BAND = 8, TROPFEN = 9;   // its height, and the room of the rain that falls from it (px)
/**
 * The band of the sky from x0 to x1 at the height y: one gradient, no motion. `lage` gives the x of a time. Rain falls
 * from it as short slanted strokes in every wet hour (longer = more), snow as dots: slanted, so they never read as the ticks of an axis. `jetzt`: a bead at the running time.
 */
function Himmel({ stunden, tage, lage, x0, x1, y, jetzt }: { stunden: WeatherHour[]; tage: WeatherDay[]; lage: (ms: number) => number; x0: number; x1: number; y: number; jetzt?: number }) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const punkte = useMemo(() => himmel(stunden, tage), [stunden, tage]); const nasse = useMemo(() => nasseStunden(stunden), [stunden]);
  if (!punkte.length) return null;
  // the gradient runs over all points (some lie just outside the band), so a twilight cut by the edge keeps its slope
  const ga = Math.min(x0, lage(punkte[0].t)), gb = Math.max(x1, lage(punkte[punkte.length - 1].t));
  return (
    <g className="wx-himmel">
      <defs><linearGradient id={`${uid}-h`} gradientUnits="userSpaceOnUse" x1={r1(ga)} x2={r1(gb)} y1={0} y2={0}>{punkte.map((p) => <stop key={p.t} offset={((lage(p.t) - ga) / (gb - ga)).toFixed(4)} style={{ stopColor: himmelFarbe(p) }} />)}</linearGradient></defs>
      <rect className="wx-himmel__band" x={r1(x0)} y={y} width={r1(x1 - x0)} height={BAND} rx={BAND / 2} fill={`url(#${uid}-h)`} />
      {nasse.flatMap((h) => {
        const mitte = lage(h.t), je = Math.abs(lage(h.t + 3600_000) - mitte); const oben = y + BAND + 2, lang = clamp(2.5 + h.mm * 1.2, 2.5, TROPFEN - 3);
        return (je >= 18 ? [-je / 4, je / 4] : [0]).map((dx, k) => { const x = mitte + dx; if (x < x0 + 3 || x > x1 - 3) return null;
          return h.schnee ? <circle key={h.t + k} className="wx-schnee" cx={r1(x)} cy={oben + 2 + (k ? 2.5 : 0)} r={1.7} /> : <line key={h.t + k} className="wx-regen" x1={r1(x + lang * 0.3)} x2={r1(x - lang * 0.3)} y1={oben} y2={r1(oben + lang)} />; });
      })}
      {jetzt !== undefined ? <circle className="wx-himmel__jetzt" cx={r1(jetzt)} cy={y + BAND / 2} r={4.5} /> : null}
    </g>
  );
}
/** The same band on its own, `breite` px wide for a row of equal hour tiles (tile i in the middle of its share): the phone's „Stunde für Stunde“. */
export const HimmelStreifen = memo(function HimmelStreifen({ stunden, tage, breite }: { stunden: WeatherHour[]; tage: WeatherDay[]; breite: number }) {
  if (!stunden.length) return null;
  const t0 = new Date(stunden[0].time).getTime(); const je = breite / stunden.length;
  return <svg className="wx-himmelstreifen" width={breite} height={BAND + TROPFEN} viewBox={`0 0 ${breite} ${BAND + TROPFEN}`} aria-hidden><Himmel stunden={stunden} tage={tage} lage={(ms) => ((ms - t0) / 3600_000 + 0.5) * je} x0={0} x1={breite} y={0} /></svg>;
});

interface Lauf { von: number; pts: P[]; segs: Seg[] }
interface GReihe { r: Reihe; laeufe: Lauf[]; y: (v: number) => number }
interface GFeld { f: Feld; top: number; bottom: number; lo: number; hi: number; ticks: number[]; stellen: number; reihen: GReihe[]; ruhig: boolean }

function Verlauf_({ titel, stunden, jetzt, felder, aktiv, onAktiv, tage, ohneAchse, pfeile, marke, leer, links: linksFest }: VerlaufProps) {
  const [ref, W] = useBreite(`verlauf ${titel}`); const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const n = stunden.length;
  const wahl = useWahl(aktiv, onAktiv, (a, b) => Math.abs(a - b) * ((W || 320) / Math.max(1, n)) <= 14);   // (a tap within 14 px of the chosen hour lets go)
  const zeiten = useMemo(() => stunden.map((h) => new Date(h.time).getTime()), [stunden]);
  // fields that have something to draw, each with its axis
  const plan = useMemo(() => {
    const out: { f: Feld; lo: number; hi: number; ticks: number[]; stellen: number; ruhig: boolean }[] = [];
    for (const f0 of felder) {
      const reihen = f0.reihen.filter((r) => r.werte.some(da)); if (!reihen.length) continue;
      const f = { ...f0, reihen };
      const all = reihen.flatMap((r) => r.werte).filter(da);
      let lo = Math.min(...all), hi = Math.max(...all); const ruhig = !!f.still && hi <= 0;
      if (f.fest) { const [a, b] = f.fest; out.push({ f, lo: a, hi: b, ticks: [a, (a + b) / 2, b], stellen: 0, ruhig }); continue; }
      if (f.abNull) lo = Math.min(0, lo);
      const min = f.minSpanne ?? 1;
      if (hi - lo < min) { if (f.abNull) hi = lo + min; else { const m = (hi + lo) / 2; lo = m - min / 2; hi = m + min / 2; } }
      const pad = (hi - lo) * (reihen.some((r) => r.enden) ? 0.24 : 0.09); hi += pad; if (!f.abNull) lo -= pad;   // air over the line, and room for the two written values
      const s = schritte(lo, hi, f.hoehe);
      out.push({ f, lo, hi, ticks: s.ticks, stellen: s.step < 1 ? 1 : 0, ruhig });
    }
    return out;
  }, [felder]);

  if (n < 2 || !plan.length) return <div className="wx" ref={ref}><p className="wx-leer">{leer ?? 'Für dieses Diagramm liegen gerade keine Werte vor.'}</p></div>;

  // ---- geometry (CSS pixels)
  const marken = (g: { ticks: number[]; stellen: number; f: Feld }) => g.ticks.map((v) => zahl(v, g.stellen) + (g.f.nach ?? ''));
  const links = linksFest ?? Math.max(24, ...plan.flatMap((g) => marken(g).map((s) => s.length * 5.9 + 9)));
  const rechts = RECHTS; const pw = Math.max(40, W - links - rechts); const band = pw / n;
  const x = (i: number) => links + band * (i + 0.5);
  const xr = (r: Reihe, i: number) => x(i) + (r.stunde ? band / 2 : 0);   // where a value of this series stands
  let yy = 15;   // the row of the time marks ("jetzt", the chosen hour)
  const gf: GFeld[] = plan.map((g, k) => {
    if (g.f.titel) yy += 14; else if (k > 0) yy += 8;
    const top = yy, bottom = top + g.f.hoehe; yy = bottom + 6;
    const y = (v: number) => bottom - ((v - g.lo) / (g.hi - g.lo)) * (bottom - top);
    const reihen: GReihe[] = g.f.reihen.map((r) => {
      const laeufe: Lauf[] = []; let cur: Lauf | null = null;
      r.werte.slice(0, n).forEach((v, i) => { if (da(v)) { if (!cur) { cur = { von: i, pts: [], segs: [] }; laeufe.push(cur); } cur.pts.push([xr(r, i), y(v)]); } else cur = null; });
      for (const l of laeufe) l.segs = stuecke(l.pts);
      return { r, laeufe, y };
    });
    return { f: g.f, top, bottom, lo: g.lo, hi: g.hi, ticks: g.ticks, stellen: g.stellen, reihen, ruhig: g.ruhig };
  });
  const oben = gf[0].top, unten = gf[gf.length - 1].bottom;
  const bandY = tage ? unten + 5 : 0; const nassDa = !!tage && stunden.some(nass); const fuss = bandY ? bandY + BAND + (nassDa ? TROPFEN - 1 : 0) : unten;   // the sky, and the rain under it where it rains
  const pfeilY = pfeile && pfeile.some(da) ? fuss + 15 : 0;
  const achseY = (pfeilY || fuss) + 15; const H = ohneAchse ? fuss + 3 : achseY + 6; const strichEnde = bandY || unten;

  // ---- time: the running hour, the chosen hour
  const lage = (ms: number) => { if (ms <= zeiten[0]) return (ms - zeiten[0]) / 3600_000; for (let i = 0; i < n - 1; i++) if (ms < zeiten[i + 1]) return i + (ms - zeiten[i]) / (zeiten[i + 1] - zeiten[i]); return n - 1 + (ms - zeiten[n - 1]) / 3600_000; };
  const jl = lage(jetzt.getTime()); const jetztDa = jl >= -0.5 && jl <= n - 0.5;
  const jetztI = clamp(Math.floor(jl + 1e-6), 0, n - 1);
  const zeige = aktiv !== null && aktiv >= 0 && aktiv < n ? aktiv : jetztDa ? jetztI : null;
  const gewaehlt = aktiv !== null && aktiv >= 0 && aktiv < n;
  // values of an hour stand in the middle of their hour, half a step right of the stamp: when a diagram has only such
  // series, the pointer chooses the hour whose bar it is on, and the reading line of a chosen hour stands in its middle
  const versatz = gf.every((g) => g.reihen.every((gr) => gr.r.stunde)) ? 0.5 : 0;
  const kreuzL = gewaehlt ? aktiv! + versatz : jetztDa ? clamp(jl, 0, n - 1) : null;   // where the reading line stands (between two hours while it follows the clock)
  const kreuzX = kreuzL === null ? 0 : x(kreuzL);
  const punktY = (gr: GReihe, l: number): number | null => {
    for (const lauf of gr.laeufe) { let a = l - lauf.von - (gr.r.stunde ? 0.5 : 0); if (gr.r.stunde && a < 0 && a >= -0.5) a = 0; if (a < -1e-6 || a > lauf.pts.length - 1 + 1e-6) continue; if (lauf.pts.length === 1) return lauf.pts[0][1]; const i = clamp(Math.floor(a), 0, lauf.segs.length - 1); return aufStueck(lauf.segs[i], clamp(a - i, 0, 1)); }
    return null;
  };

  // ---- marks of the time axis: clean hours, as far apart as the type needs
  const step = [1, 2, 3, 6, 12, 24].find((s) => band * s >= 46) ?? 24;
  const zeitMarken = stunden.map((h, i) => ({ i, d: new Date(zeiten[i]), h })).filter(({ d }) => d.getMinutes() === 0 && d.getHours() % step === 0);
  const mitternacht = stunden.map((_, i) => i).filter((i) => i > 0 && new Date(zeiten[i]).getHours() === 0);

  // ---- touch, mouse, keys
  wahl.lies.current = (e) => { const b = e.currentTarget.getBoundingClientRect(); if (!b.width) return null; return stundeUnter(((e.clientX - b.left) / b.width) * W - links, band, n, versatz); };
  const taste = (e: KeyboardEvent<SVGSVGElement>) => {
    const von = gewaehlt ? aktiv! : jetztI;
    if (e.key === 'ArrowLeft') { onAktiv(clamp(von - 1, 0, n - 1)); e.preventDefault(); }
    else if (e.key === 'ArrowRight') { onAktiv(clamp(von + 1, 0, n - 1)); e.preventDefault(); }
    else if (e.key === 'Home') { onAktiv(0); e.preventDefault(); }
    else if (e.key === 'End') { onAktiv(n - 1); e.preventDefault(); }
    else if (e.key === 'Escape' && gewaehlt) { onAktiv(null); e.preventDefault(); e.stopPropagation(); }   // (only lets go of the hour: the app's own Escape, back to Start, is for the next press)
  };
  const zeitText = gewaehlt ? `${tagKurz(stunden[aktiv!].time)} ${fmtTime(stunden[aktiv!].time)}` : 'jetzt';
  const zeitW = zeitText.length * 6.1 + 4;
  const jetztX = x(clamp(jl, 0, n - 1));
  const jetztLabel = jetztDa && (!gewaehlt || Math.abs(jetztX - kreuzX) > (zeitW + 30) / 2 + 4);

  return (
    <div className="wx" ref={ref}>
      <div className="wx-lese">
        {gf.flatMap((g) => g.reihen).map(({ r }) => {
          const v = zeige === null ? undefined : r.werte[zeige];
          return <span key={r.name} className="wx-wert"><i className={`wx-key wx-key--${r.art} wx-t-${r.ton}`} /><b>{da(v) ? `${zahl(v, r.stellen ?? 0)} ${r.einheit}` : '–'}</b><span>{r.name}</span></span>;
        })}
        {gewaehlt && jetztDa ? <Zurueck text="jetzt" onClick={() => onAktiv(null)} /> : null}
      </div>
      {W > 0 ? (
        <svg className="wx-plot" width="100%" viewBox={`0 0 ${W} ${H}`} role="group" aria-roledescription="Diagramm" tabIndex={0}
          aria-label={`${titel}: Verlauf über ${n} Stunden. Mit den Pfeiltasten eine Stunde wählen.`}
          {...wahl.props} onKeyDown={taste}>
          {gf.map((g, k) => (
            <g key={k}>
              {g.f.titel ? <text className="wx-feldtitel" x={links} y={g.top - 5}>{g.f.titel}</text> : null}
              <defs>{[...new Set(g.f.reihen.filter((r) => r.flaeche).map((r) => r.ton))].map((ton) => <linearGradient key={ton} id={`${uid}-${k}-${ton}`} className={`wx-verlauf wx-t-${ton}`} gradientUnits="userSpaceOnUse" x1={0} x2={0} y1={g.top} y2={g.bottom}><stop offset="0" stopOpacity={0.3} /><stop offset="1" stopOpacity={0.03} /></linearGradient>)}</defs>
              {g.ticks.map((v, i) => { const y = Math.round(g.bottom - ((v - g.lo) / (g.hi - g.lo)) * (g.bottom - g.top)) + 0.5; const fuss = y > g.bottom - 1; return <g key={v}>{fuss ? null : <line className={`wx-gitter${g.f.frost && v === 0 ? ' wx-gitter--frost' : ''}`} x1={links} x2={links + pw} y1={y} y2={y} />}<text className="wx-achse" x={links - 6} y={y + 3.5} textAnchor="end">{marken(g)[i]}</text></g>; })}
              <line className="wx-gitter wx-gitter--fuss" x1={links} x2={links + pw} y1={g.bottom + 0.5} y2={g.bottom + 0.5} />
            </g>
          ))}
          {mitternacht.map((i) => <line key={i} className="wx-tag" x1={r1(x(i))} x2={r1(x(i))} y1={oben} y2={strichEnde} />)}
          {tage ? <Himmel stunden={stunden} tage={tage} lage={(ms) => links + band * (lage(ms) + 0.5)} x0={links} x1={links + pw} y={bandY} jetzt={jetztDa ? jetztX : undefined} /> : null}
          {gf.map((g, k) => (
            <g key={k}>
              {g.reihen.map((gr, ri) => {
                const { r } = gr; const ton = `wx-t-${r.ton}`;
                if (r.art === 'balken') { const bw = clamp(band - 2, 1.5, 24); return <g key={ri}>{r.werte.slice(0, n).map((v, i) => (da(v) && v > 0 ? <path key={i} className={`wx-balken ${ton}${zeige === i ? ' on' : ''}`} style={{ ['--i' as string]: i }} d={balken(xr(r, i) - bw / 2, Math.min(gr.y(v), g.bottom - 1.5), bw, g.bottom)} /> : null))}</g>; }
                const andere = r.bis !== undefined ? g.reihen[r.bis] : undefined;
                return (
                  <g key={ri}>
                    {r.flaeche ? gr.laeufe.map((l, li) => (l.segs.length ? <path key={li} className="wx-flaeche wx-flaeche--verlauf" style={{ fill: `url(#${uid}-${k}-${r.ton})` }} d={`${vor(l.segs)}L${pt([l.pts[l.pts.length - 1][0], g.bottom])}L${pt([l.pts[0][0], g.bottom])}Z`} /> : null)) : null}
                    {andere ? gr.laeufe.map((l, li) => {   // the span down to the other line, where both have values
                      const unter = andere.laeufe.find((o) => o.von <= l.von && o.von + o.pts.length >= l.von + l.pts.length); if (!unter || !l.segs.length) return null;
                      const us = stuecke(unter.pts.slice(l.von - unter.von, l.von - unter.von + l.pts.length));
                      return <path key={li} className={`wx-flaeche wx-flaeche--spanne ${ton}`} d={`${vor(l.segs)}L${pt(us[us.length - 1].b)}${zurueck(us)}Z`} />;
                    }) : null}
                    {gr.laeufe.map((l, li) => (l.segs.length ? <path key={li} className={`wx-linie${r.art === 'duenn' ? ' wx-linie--duenn' : ''} ${ton}`} pathLength={1} d={vor(l.segs)} /> : <circle key={li} className={`wx-punkt ${ton}`} cx={r1(l.pts[0][0])} cy={r1(l.pts[0][1])} r={2.5} />))}
                    {r.enden ? (() => {   // the highest and the lowest point, written at the line
                      let hi = -1, lo = -1; r.werte.slice(0, n).forEach((v, i) => { if (!da(v)) return; if (hi < 0 || v > (r.werte[hi] as number)) hi = i; if (lo < 0 || v < (r.werte[lo] as number)) lo = i; });
                      if (hi < 0 || hi === lo) return null;
                      const lab = (i: number, up0: boolean) => {
                        const v = r.werte[i] as number; const py = gr.y(v); const tx = clamp(xr(r, i), links + 14, links + pw - 14);
                        // on the side of the line where no other line of the field runs close by
                        const nah = (up: boolean) => g.reihen.some((o) => { if (o === gr) return false; const w = o.r.werte[i]; if (!da(w)) return false; const d = o.y(w) - py; return up ? d < -3 && d > -24 : d > 3 && d < 24; });
                        const up = up0 ? !(nah(true) && !nah(false)) : (nah(false) || py + 16 > g.bottom - 3) && !nah(true);   // (the lowest value close over the ground line stands above its point: below it the line went through its figures)
                        if (gewaehlt && aktiv === i) return null;   // the reading line stands here: the value is in the line above the diagram
                        return <g key={up0 ? 'h' : 't'} className="wx-spaet"><circle className={`wx-punkt ${ton}`} cx={r1(xr(r, i))} cy={r1(py)} r={3.5} /><text className="wx-marke" x={r1(tx)} y={r1(clamp(py + (up ? -8 : 16), jetztDa && Math.abs(tx - jetztX) < 34 ? g.top + 9 : g.top + 1, g.bottom - 3))} textAnchor="middle">{zahl(v, r.stellen ?? 0)}{g.f.nach ?? ''}</text></g>;
                      };
                      return <>{lab(hi, true)}{lab(lo, false)}</>;
                    })() : null}
                  </g>
                );
              })}
              {g.ruhig ? <text className="wx-ruhig" x={links + pw / 2} y={(g.top + g.bottom) / 2 + 4} textAnchor="middle">{g.f.still}</text> : null}
            </g>
          ))}
          {marke && marke.bis > marke.von ? (() => {   // a bracket over the first field: shape and words, not colour alone
            // (an hour begins at its stamp.) A short print on a long axis keeps its mark: the bracket is at least 6 px wide, so it stays a shape.
            const ka = clamp(x(marke.von), links, links + pw), kb = clamp(x(marke.bis), links, links + pw); if (kb <= ka) return null;   // (the window lies outside this diagram)
            const [xa, xb] = mindestSpanne(ka, kb, 6, links, links + pw);
            const y = gf[0].top - 3; const tw = marke.text.length * 6 + 8; const frei = gf[0].f.titel ? links + gf[0].f.titel.length * 6 + 10 : links;   // the words stand in the row over the field, beside its title
            const tx = clamp((xa + xb) / 2, Math.min(frei + tw / 2, links + pw - tw / 2), links + pw - tw / 2);
            return <g className="wx-spaet"><rect className="wx-fenster" x={r1(xa)} y={y} width={r1(xb - xa)} height={gf[0].bottom - y} /><path className="wx-klammer" d={`M${r1(xa)},${y + 4}V${y}H${r1(xb)}V${y + 4}`} /><text className="wx-marke" x={r1(tx)} y={y - 5} textAnchor="middle">{marke.text}</text></g>;
          })() : null}
          {pfeilY ? stunden.map((_, i) => { const d = pfeile![i]; const jede = Math.max(1, Math.ceil(22 / band)); return da(d) && (i % jede === 0) ? <path key={i} className={`wx-pfeil${zeige === i ? ' on' : ''}`} d="M0,-5.5L3.6,4.5L0,2.3L-3.6,4.5Z" transform={`translate(${r1(x(i))} ${pfeilY - 3}) rotate(${Math.round(d + 180)})`} /> : null; }) : null}
          {ohneAchse ? null : zeitMarken.map(({ i, d, h }) => { const tag = d.getHours() === 0; const tx = tag ? clamp(x(i) + 3, links, links + pw - 16) : clamp(x(i), links + 14, links + pw - 14); return <text key={i} className={`wx-achse${tag ? ' wx-achse--tag' : ''}`} x={r1(tx)} y={achseY} textAnchor={tag ? 'start' : 'middle'}>{tag ? tagKurz(h.time) : `${d.getHours()} Uhr`}</text>; })}
          {jetztDa ? <line className="wx-jetzt" x1={r1(jetztX)} x2={r1(jetztX)} y1={oben - 2} y2={strichEnde} /> : null}
          {jetztLabel ? <text className="wx-zeit wx-zeit--jetzt" x={r1(clamp(jetztX, links + 13, links + pw - 13))} y={10} textAnchor="middle">jetzt</text> : null}
          {kreuzL !== null ? (
            <g className="wx-kreuz">
              {gewaehlt ? <><line className="wx-kreuzlinie" x1={r1(kreuzX)} x2={r1(kreuzX)} y1={oben - 2} y2={fuss} /><text className="wx-zeit" x={r1(clamp(kreuzX, links + zeitW / 2, links + pw - zeitW / 2))} y={10} textAnchor="middle">{zeitText}</text></> : null}
              {gf.flatMap((g) => g.reihen).map((gr, k) => { if (gr.r.art === 'balken') return null; const y = punktY(gr, kreuzL); return y === null ? null : <circle key={k} className={`wx-kreuzpunkt wx-t-${gr.r.ton}`} cx={r1(kreuzX)} cy={r1(y)} r={gr.r.art === 'duenn' ? 4 : 4.5} />; })}
            </g>
          ) : null}
        </svg>
      ) : <div style={{ height: H }} />}
    </div>
  );
}
export const Verlauf = memo(Verlauf_);

interface Gemeinsam { stunden: WeatherHour[]; jetzt: Date; aktiv: number | null; onAktiv: (i: number | null) => void; tage?: WeatherDay[]; hoehe?: number }
const summe = (a: (number | undefined)[]) => a.reduce<number>((s, v) => s + (da(v) ? v : 0), 0);

/** Temperature with the felt temperature; the highest and the lowest value are written at the line, 0 °C is marked (frost). */
export function TemperaturVerlauf({ stunden, hoehe = 124, ...rest }: Gemeinsam & { links?: number; ohneAchse?: boolean }) {
  const felder = useMemo<Feld[]>(() => [{ hoehe, nach: '°', frost: true, minSpanne: 4, reihen: [
    { name: 'Temperatur', werte: stunden.map((h) => h.temp), art: 'linie', ton: 'warm', flaeche: true, einheit: '°C', stellen: 1, enden: true },
    { name: 'gefühlt', werte: stunden.map((h) => h.feels), art: 'duenn', ton: 'luft', einheit: '°C', stellen: 1 },
  ] }], [stunden, hoehe]);
  return <Verlauf titel="Temperatur" stunden={stunden} felder={felder} {...rest} />;
}

/** Rain risk (%) and amount (mm per hour): two fields on one time axis. */
export function NiederschlagVerlauf({ stunden, hoehe = 56, ...rest }: Gemeinsam) {
  const felder = useMemo<Feld[]>(() => [
    { titel: 'Wahrscheinlichkeit in %', hoehe: Math.round(hoehe * 0.8), fest: [0, 100], reihen: [{ name: 'Risiko', werte: stunden.map((h) => h.precipProb), art: 'linie', ton: 'wasser', flaeche: true, einheit: '%', stunde: true }] },
    { titel: 'Menge in mm je Stunde', hoehe, abNull: true, minSpanne: 1, still: 'kein Niederschlag erwartet', reihen: [{ name: 'Menge', werte: stunden.map((h) => h.precip), art: 'balken', ton: 'wasser', einheit: 'mm', stellen: 1, stunde: true }] },
  ], [stunden, hoehe]);
  return <Verlauf titel="Niederschlag" stunden={stunden} felder={felder} {...rest} />;
}
export const niederschlagSumme = (stunden: WeatherHour[]) => summe(stunden.map((h) => h.precip));

/** Wind and gusts in km/h, with the direction as a row of arrows (they point where the wind blows to). */
export function WindVerlauf({ stunden, hoehe = 96, ...rest }: Gemeinsam) {
  const felder = useMemo<Feld[]>(() => [{ titel: 'km/h', hoehe, abNull: true, minSpanne: 20, reihen: [
    { name: 'Wind', werte: stunden.map((h) => h.wind), art: 'linie', ton: 'luft', einheit: 'km/h' },
    { name: 'Böen', werte: stunden.map((h) => h.gust), art: 'duenn', ton: 'luft', bis: 0, einheit: 'km/h' },   // (the strongest gust of the hour; drawn at the stamp so the span down to the wind stays one shape)
  ] }], [stunden, hoehe]);
  const pfeile = useMemo(() => stunden.map((h) => h.windDir), [stunden]);
  return <Verlauf titel="Wind" stunden={stunden} felder={felder} pfeile={pfeile} {...rest} />;
}

/** Air pressure (hPa) and humidity (%): two fields on one time axis. */
export function LuftVerlauf({ stunden, hoehe = 56, ...rest }: Gemeinsam) {
  const felder = useMemo<Feld[]>(() => [
    { titel: 'Luftdruck in hPa', hoehe, minSpanne: 8, reihen: [{ name: 'Luftdruck', werte: stunden.map((h) => h.pressure), art: 'linie', ton: 'luft', einheit: 'hPa' }] },
    { titel: 'Luftfeuchte in %', hoehe, minSpanne: 30, reihen: [{ name: 'Luftfeuchte', werte: stunden.map((h) => h.humidity), art: 'linie', ton: 'wasser', flaeche: true, einheit: '%' }] },
  ], [stunden, hoehe]);
  return <Verlauf titel="Luftdruck und Luftfeuchte" stunden={stunden} felder={felder} leer="Luftdruck und Luftfeuchte fehlen in der gespeicherten Vorhersage. Sie kommen mit der nächsten Aktualisierung." {...rest} />;
}

/** The estimated solar power in kW per hour (pvKw); the area under the line is the energy. `fenster`: the best window, as hours of `stunden`. */
export function SolarVerlauf({ stunden, kwp, fenster, hoehe = 108, ...rest }: Gemeinsam & { kwp: number; fenster?: Marke | null }) {
  const felder = useMemo<Feld[]>(() => [{ titel: 'kW', hoehe, abNull: true, minSpanne: 1, still: 'keine Sonne in diesem Zeitraum', reihen: [{ name: 'Leistung', werte: stunden.map((h) => pvKw(h.ghi, kwp)), art: 'linie', ton: 'warm', flaeche: true, einheit: 'kW', stellen: 1, stunde: true }] }], [stunden, kwp, hoehe]);
  return <Verlauf titel="Solarstrom, Schätzung" stunden={stunden} felder={felder} marke={fenster} {...rest} />;
}

/** The UV index over the hours. */
export function UvVerlauf({ stunden, hoehe = 56, ...rest }: Gemeinsam) {
  const felder = useMemo<Feld[]>(() => [{ hoehe, abNull: true, minSpanne: 3, reihen: [{ name: 'UV-Index', werte: stunden.map((h) => h.uv), art: 'linie', ton: 'warm', flaeche: true, einheit: '', stellen: 1 }] }], [stunden, hoehe]);
  return <Verlauf titel="UV-Index" stunden={stunden} felder={felder} leer="Der UV-Index fehlt in der gespeicherten Vorhersage." {...rest} />;
}

/* ================================================================== days: columns */
interface SaeulenProps {
  titel: string;
  tage: WeatherDay[]; heute: string;   // heute: the date key of today ("2026-12-01")
  /** the column of a day; `auf`: a second, paler part stacked on it (gusts over wind) */
  werte: (number | undefined)[]; auf?: (number | undefined)[];
  ton: Ton; name: string; nameAuf?: string; einheit: string; stellen?: number;
  /** a line of words under each day (rain risk, wind direction) */
  zeile?: { name: string; texte: (string | undefined)[]; pfeile?: (number | undefined)[] };
  hoehe?: number; still?: string; leer?: string;
  aktiv: number | null; onAktiv: (i: number | null) => void;
}
function Saeulen_({ titel, tage, heute, werte, auf, ton, name, nameAuf, einheit, stellen = 0, zeile, hoehe = 96, still, leer, aktiv, onAktiv }: SaeulenProps) {
  const [ref, W] = useBreite('tage'); const n = tage.length;
  const wahl = useWahl(aktiv, onAktiv, (a, b) => a === b);
  const ganz = werte.map((v, i) => (da(v) ? v + (da(auf?.[i]) ? Math.max(0, (auf![i] as number) - v) : 0) : da(auf?.[i]) ? (auf![i] as number) : undefined));   // the top of each column
  const all = ganz.filter(da);
  if (!n || !all.length) return <div className="wx" ref={ref}><p className="wx-leer">{leer ?? 'Für dieses Diagramm liegen gerade keine Werte vor.'}</p></div>;
  const max = Math.max(...all); const hi = max > 0 ? max * 1.16 : 1; const s = schritte(0, hi, hoehe, 22); const marken = s.ticks.map((v) => zahl(v, s.step < 1 ? 1 : 0));
  const links = Math.max(24, ...marken.map((m) => m.length * 5.9 + 9)), rechts = 4; const pw = Math.max(40, W - links - rechts); const band = pw / n;
  const top = 20, bottom = top + hoehe; const y = (v: number) => bottom - (v / hi) * (bottom - top);
  const x = (i: number) => links + band * (i + 0.5); const bw = Math.min(24, band * 0.5);
  const zeilY = zeile ? bottom + 32 : 0; const H = (zeilY || bottom + 16) + 6;
  const heuteI = tage.findIndex((d) => d.date === heute);
  const zeige = aktiv !== null && aktiv >= 0 && aktiv < n ? aktiv : heuteI >= 0 ? heuteI : 0;
  const gewaehlt = aktiv !== null && aktiv >= 0 && aktiv < n;
  wahl.lies.current = (e) => { const b = e.currentTarget.getBoundingClientRect(); if (!b.width) return null; const fx = ((e.clientX - b.left) / b.width) * W; return clamp(Math.floor((fx - links) / band), 0, n - 1); };
  const taste = (e: KeyboardEvent<SVGSVGElement>) => { if (e.key === 'ArrowLeft') { onAktiv(clamp(zeige - 1, 0, n - 1)); e.preventDefault(); } else if (e.key === 'ArrowRight') { onAktiv(clamp(zeige + 1, 0, n - 1)); e.preventDefault(); } else if (e.key === 'Escape' && gewaehlt) { onAktiv(null); e.preventDefault(); e.stopPropagation(); } };
  const tagName = (i: number) => (tage[i].date === heute ? 'Heute' : tagKurz(tage[i].date + 'T12:00'));
  const v0 = werte[zeige], v1 = auf?.[zeige];
  return (
    <div className="wx" ref={ref}>
      {/* (no button back to today here: a day's column is wide enough to tap it again, and the line of values needs its full width) */}
      <div className="wx-lese wx-lese--tage">
        <span className="wx-wert wx-wert--zeit"><b>{tagName(zeige)}</b></span>
        {werte.some(da) ? <span className="wx-wert"><i className={`wx-key wx-key--balken wx-t-${ton}`} /><b>{da(v0) ? `${zahl(v0, stellen)} ${einheit}` : '–'}</b><span>{name}</span></span> : null}
        {auf && nameAuf ? <span className="wx-wert"><i className={`wx-key wx-key--balken wx-key--blass wx-t-${ton}`} /><b>{da(v1) ? `${zahl(v1, stellen)} ${einheit}` : '–'}</b><span>{nameAuf}</span></span> : null}
        {zeile && zeile.texte[zeige] ? <span className="wx-wert"><b>{zeile.texte[zeige]}</b><span>{zeile.name}</span></span> : null}
      </div>
      {W > 0 ? (
        <svg className="wx-plot" width="100%" viewBox={`0 0 ${W} ${H}`} role="group" aria-roledescription="Diagramm" tabIndex={0} aria-label={`${titel}: ${n} Tage. Mit den Pfeiltasten einen Tag wählen.`}
          {...wahl.props} onKeyDown={taste}>
          {s.ticks.map((v, i) => { const yy = Math.round(y(v)) + 0.5; return <g key={v}><line className={`wx-gitter${v === 0 ? ' wx-gitter--fuss' : ''}`} x1={links} x2={links + pw} y1={yy} y2={yy} /><text className="wx-achse" x={links - 6} y={yy + 3.5} textAnchor="end">{marken[i]}</text></g>; })}
          {gewaehlt ? <rect className="wx-spalte" x={r1(x(zeige) - band / 2 + 1)} y={top - 14} width={r1(band - 2)} height={H - top + 12} rx={8} /> : null}
          {tage.map((d, i) => {
            const v = werte[i], a = auf?.[i]; const unterY = da(v) && v > 0 ? Math.min(y(v), bottom - 1.5) : bottom; const obenV = ganz[i];
            return (
              <g key={d.date} className={gewaehlt && zeige !== i ? 'wx-leise' : undefined}>
                {da(v) && v > 0 ? <path className={`wx-balken wx-t-${ton}`} style={{ ['--i' as string]: i * 3 }} d={da(a) && a > v ? `M${r1(x(i) - bw / 2)},${r1(bottom)}V${r1(unterY)}H${r1(x(i) + bw / 2)}V${r1(bottom)}Z` : balken(x(i) - bw / 2, unterY, bw, bottom)} /> : null}
                {da(a) && a > (v ?? 0) && unterY - 2 - y(a) > 1 ? <path className={`wx-balken wx-balken--blass wx-t-${ton}`} style={{ ['--i' as string]: i * 3 + 2 }} d={balken(x(i) - bw / 2, y(a), bw, unterY - 2)} /> : null}
                {da(obenV) && obenV > 0 ? <text className="wx-marke wx-spaet" x={r1(x(i))} y={r1(y(obenV) - 5)} textAnchor="middle">{zahl(obenV, obenV < 100 ? stellen : 0)}</text> : null}
                <text className={`wx-achse${d.date === heute ? ' wx-achse--tag' : ''}`} x={r1(x(i))} y={bottom + 15} textAnchor="middle">{tagName(i)}</text>
                {zeile ? (da(zeile.pfeile?.[i])
                  ? <g><path className="wx-pfeil" d="M0,-5.5L3.6,4.5L0,2.3L-3.6,4.5Z" transform={`translate(${r1(x(i) - 9)} ${zeilY - 4}) rotate(${Math.round((zeile.pfeile![i] as number) + 180)})`} /><text className="wx-achse wx-achse--zeile" x={r1(x(i) - 2)} y={zeilY} textAnchor="start">{zeile.texte[i] ?? ''}</text></g>
                  : <text className="wx-achse wx-achse--zeile" x={r1(x(i))} y={zeilY} textAnchor="middle">{zeile.texte[i] ?? '–'}</text>) : null}
              </g>
            );
          })}
          {max <= 0 && still ? <text className="wx-ruhig" x={links + pw / 2} y={(top + bottom) / 2 + 4} textAnchor="middle">{still}</text> : null}
        </svg>
      ) : <div style={{ height: H }} />}
    </div>
  );
}
export const Saeulen = memo(Saeulen_);

/* ================================================================== days: lowest to highest temperature on one scale */
/** The share (0..1) of a temperature on the common scale of the week. */
const anteil = (v: number, lo: number, hi: number) => clamp((v - lo) / Math.max(0.1, hi - lo), 0, 1);
/**
 * One bar of a day: from its lowest to its highest temperature on the scale of the whole week (lo..hi), amber above
 * 0 °C and light blue below it. `jetzt`: the current temperature as a point (today's row only).
 */
export function Spanne({ tmin, tmax, lo, hi, jetzt }: { tmin: number; tmax: number; lo: number; hi: number; jetzt?: number }) {
  const a = anteil(tmin, lo, hi), b = anteil(tmax, lo, hi), z = anteil(0, lo, hi); const nullDa = lo < 0 && hi > 0;
  const pc = (v: number) => `${r1(v * 100)}%`;
  return (
    <div className="wx-spanne" role="img" aria-label={`${zahl(tmin)} bis ${zahl(tmax)} Grad`}>
      {nullDa ? <i className="wx-spanne__null" style={{ left: pc(z) }} /> : null}
      {tmin < 0 ? <i className={`wx-spanne__teil wx-spanne__teil--kalt${tmax > 0 ? ' wx-spanne__teil--innen-r' : ''}`} style={{ left: pc(a), width: pc(Math.max(0.03, (tmax > 0 ? z : b) - a)) }} /> : null}
      {tmax > 0 || tmin >= 0 ? <i className={`wx-spanne__teil wx-spanne__teil--warm${tmin < 0 ? ' wx-spanne__teil--innen-l' : ''}`} style={{ left: pc(tmin < 0 ? z : a), width: pc(Math.max(0.03, b - (tmin < 0 ? z : a))) }} /> : null}
      {da(jetzt) ? <i className="wx-spanne__jetzt" style={{ left: pc(anteil(jetzt, lo, hi)) }} /> : null}
    </div>
  );
}
/** The common scale of the days' bars: the lowest and the highest temperature of all of them. */
export const spanneBereich = (tage: WeatherDay[]): [number, number] => (tage.length ? [Math.min(...tage.map((d) => d.tmin)), Math.max(...tage.map((d) => d.tmax))] : [0, 1]);

/** The days as rows of the phone (.m-row): day and weather in words, sign, lowest value, bar, highest value. */
export const TageZeilen = memo(function TageZeilen({ tage, heute, jetztTemp }: { tage: WeatherDay[]; heute: string; jetztTemp?: number }) {
  const [lo, hi] = spanneBereich(tage);
  return <>{tage.map((d) => (
    <div key={d.date} className="m-row wx-tag-zeile">
      <div className="col grow" style={{ gap: 1 }}><b className="small">{d.date === heute ? 'Heute' : tagKurz(d.date + 'T12:00')}</b><span className="xs muted ellipsis">{wmo(d.code).label}</span></div>
      <WeatherIcon code={d.code} isDay size={22} />
      <span className="small muted wx-grad">{zahl(d.tmin)}°</span>
      <Spanne tmin={d.tmin} tmax={d.tmax} lo={lo} hi={hi} jetzt={d.date === heute ? jetztTemp : undefined} />
      <b className="small wx-grad">{zahl(d.tmax)}°</b>
    </div>
  ))}</>;
});

/** What the columns of the days show (rain, wind, solar energy), ready for `Saeulen`; made once per forecast so the diagrams rest while the clock ticks. */
export function tagesReihen(tage: WeatherDay[], kwh: Record<string, number>) {
  return {
    regen: tage.map((x) => x.precipSum),
    risiko: tage.some((x) => x.precipProbMax !== undefined) ? { name: 'Risiko', texte: tage.map((x) => (x.precipProbMax !== undefined ? `${zahl(x.precipProbMax)} %` : undefined)) } : undefined,
    wind: tage.map((x) => x.windMax), boeen: tage.map((x) => x.gustMax),
    richtung: tage.some((x) => x.windDir !== undefined) ? { name: 'Richtung', texte: tage.map((x) => (x.windDir !== undefined ? compass(x.windDir) : undefined)), pfeile: tage.map((x) => x.windDir) } : undefined,
    strom: tage.map((x) => kwh[x.date]),
  };
}

/* ================================================================== the sun's way over the day */
export interface SonnenWerte { auf: Date; unter: Date; mittag: Date; hoechst: number; hoehe: number; oben: boolean }
/** Sunrise, sunset, the highest point and the sun's height right now; null without the day's times. */
export function sonnenWerte(tag: WeatherDay | undefined, lat: number, jetzt: Date): SonnenWerte | null {
  if (!tag) return null; const auf = new Date(tag.sunrise), unter = new Date(tag.sunset);
  if (!Number.isFinite(auf.getTime()) || !Number.isFinite(unter.getTime()) || unter <= auf) return null;
  const mittag = new Date((auf.getTime() + unter.getTime()) / 2); const tagDatum = new Date(tag.date + 'T12:00');
  return { auf, unter, mittag, hoechst: sunElevation(lat, tagDatum, 0), hoehe: sunElevation(lat, tagDatum, (jetzt.getTime() - mittag.getTime()) / 3600_000), oben: jetzt >= auf && jetzt <= unter };
}

/** The sun's height over the horizon through the day: its arc, sunrise and sunset, the highest point, and where it stands now. */
function Sonnenbogen_({ tag, lat, jetzt, hoehe = 104, knapp }: { tag: WeatherDay | undefined; lat: number; jetzt: Date; hoehe?: number; /** the arc alone with its two times: the field says the rest (desktop, field "Jetzt"). A chosen minute is read at the point itself */ knapp?: boolean }) {
  const [ref, W] = useBreite('sonne'); const uid = useId().replace(/[^a-zA-Z0-9]/g, ''); const [wahl, setWahl] = useState<number | null>(null);   // chosen minute of the day
  const zeiger = useWahl(wahl, setWahl, (a, b) => Math.abs(a - b) <= 60);
  const s = sonnenWerte(tag, lat, jetzt);
  if (!s || !tag) return <div className="wx" ref={ref}><p className="wx-leer">Sonnenaufgang und Sonnenuntergang sind gerade nicht bekannt.</p></div>;
  const start = new Date(tag.date + 'T00:00').getTime(); const tagDatum = new Date(tag.date + 'T12:00');
  const mittagMin = (s.mittag.getTime() - start) / 60_000;
  const elev = (min: number) => sunElevation(lat, tagDatum, (min - mittagMin) / 60);
  const pl = 6, pr = 6, pw = Math.max(40, W - pl - pr); const top = knapp ? 12 : 30; const hoechst = Math.max(1, s.hoechst);
  // Over the horizon the field is to scale (its top is the day's highest point). The night has the shallow strip under it:
  // the whole depth of the night (down to the lowest point, twelve hours from the highest) is pressed into it, without an axis.
  const tiefst = Math.min(-1, sunElevation(lat, tagDatum, 12));
  const boden = top + hoehe; const horizont = top + hoehe * 0.8; const H = boden + (knapp ? 16 : 34);
  const x = (min: number) => pl + (min / 1440) * pw; const y = (e: number) => (e >= 0 ? horizont - (e / hoechst) * (horizont - top) : horizont + (e / tiefst) * (boden - horizont - 3));
  const aufMin = (s.auf.getTime() - start) / 60_000, unterMin = (s.unter.getTime() - start) / 60_000, jetztMin = (jetzt.getTime() - start) / 60_000;
  const weg: P[] = []; for (let m = 0; m <= 1440; m += 10) weg.push([x(m), y(elev(m))]);
  const linie = `M${weg.map(pt).join('L')}`;
  const tagPts: P[] = [[x(aufMin), horizont]]; for (let m = Math.ceil(aufMin / 10) * 10; m < unterMin; m += 10) if (m > aufMin) tagPts.push([x(m), Math.min(horizont, y(elev(m)))]);
  tagPts.push([x(unterMin), horizont]);
  const tagLinie = `M${tagPts.map(pt).join('L')}`;
  zeiger.lies.current = (e) => { const b = e.currentTarget.getBoundingClientRect(); if (!b.width) return null; const fx = ((e.clientX - b.left) / b.width) * W; return clamp(Math.round((((fx - pl) / pw) * 1440) / 10) * 10, 0, 1440); };
  const taste = (e: KeyboardEvent<SVGSVGElement>) => { const von = wahl ?? clamp(Math.round(jetztMin / 10) * 10, 0, 1440); if (e.key === 'ArrowLeft') { setWahl(clamp(von - 10, 0, 1440)); e.preventDefault(); } else if (e.key === 'ArrowRight') { setWahl(clamp(von + 10, 0, 1440)); e.preventDefault(); } else if (e.key === 'Escape' && wahl !== null) { setWahl(null); e.preventDefault(); e.stopPropagation(); } };
  const heuteDa = jetztMin >= 0 && jetztMin <= 1440;
  const zeigeMin = wahl ?? (heuteDa ? jetztMin : null);
  const zeigeE = zeigeMin === null ? null : elev(zeigeMin);
  const uhr = (min: number) => fmtTime(new Date(start + min * 60_000));
  const kx = (tx: number, w: number) => clamp(tx, pl + w / 2, pl + pw - w / 2);
  return (
    <div className="wx" ref={ref}>
      {knapp ? null : <div className="wx-lese">
        <span className="wx-wert wx-wert--zeit"><b>{wahl === null ? 'jetzt' : `${uhr(wahl)} Uhr`}</b></span>
        <span className="wx-wert"><i className="wx-key wx-key--linie wx-t-warm" /><b>{zeigeE === null ? '–' : `${zahl(zeigeE)}°`}</b><span>{zeigeE !== null && zeigeE < 0 ? 'unter dem Horizont' : 'Sonnenhöhe'}</span></span>
        {wahl !== null && heuteDa ? <Zurueck text="jetzt" onClick={() => setWahl(null)} /> : null}
      </div>}
      {W > 0 ? (
        <svg className="wx-plot" width="100%" viewBox={`0 0 ${W} ${H}`} role="group" aria-roledescription="Diagramm" tabIndex={0}
          aria-label={`Sonnenbogen: Aufgang ${fmtTime(s.auf)} Uhr, Untergang ${fmtTime(s.unter)} Uhr, Höchststand ${zahl(s.hoechst)} Grad um ${fmtTime(s.mittag)} Uhr. Mit den Pfeiltasten eine Uhrzeit wählen.`}
          {...zeiger.props} onKeyDown={taste}>
          <defs><linearGradient id={`${uid}-s`} className="wx-verlauf wx-t-warm" gradientUnits="userSpaceOnUse" x1={0} x2={0} y1={top} y2={horizont}><stop offset="0" stopOpacity={0.34} /><stop offset="1" stopOpacity={0.04} /></linearGradient></defs>
          <path className="wx-flaeche wx-flaeche--verlauf" style={{ fill: `url(#${uid}-s)` }} d={`${tagLinie}Z`} />
          <path className="wx-linie wx-linie--nacht" d={linie} />
          <line className="wx-gitter wx-gitter--horizont" x1={pl} x2={pl + pw} y1={Math.round(horizont) + 0.5} y2={Math.round(horizont) + 0.5} />
          <path className="wx-linie wx-t-warm" pathLength={1} d={tagLinie} />
          <g className="wx-spaet">
            <circle className="wx-punkt wx-t-warm" cx={r1(x(aufMin))} cy={r1(horizont)} r={3} /><circle className="wx-punkt wx-t-warm" cx={r1(x(unterMin))} cy={r1(horizont)} r={3} />
            {knapp ? <><text className="wx-marke" x={r1(x(aufMin) - 9)} y={horizont - 6} textAnchor="end">{fmtTime(s.auf)}</text><text className="wx-marke" x={r1(x(unterMin) + 9)} y={horizont - 6}>{fmtTime(s.unter)}</text></> : <>
            <text className="wx-achse" x={r1(kx(x(aufMin), 46))} y={boden + 14} textAnchor="middle">Aufgang</text><text className="wx-marke" x={r1(kx(x(aufMin), 36))} y={boden + 28} textAnchor="middle">{fmtTime(s.auf)}</text>
            <text className="wx-achse" x={r1(kx(x(unterMin), 58))} y={boden + 14} textAnchor="middle">Untergang</text><text className="wx-marke" x={r1(kx(x(unterMin), 36))} y={boden + 28} textAnchor="middle">{fmtTime(s.unter)}</text>
            <text className="wx-achse" x={r1(kx(x(mittagMin), 160))} y={top - 14} textAnchor="middle">Höchststand {zahl(s.hoechst)}° um {fmtTime(s.mittag)} Uhr</text>
            </>}
          </g>
          {wahl !== null ? <line className="wx-kreuzlinie" x1={r1(x(wahl))} x2={r1(x(wahl))} y1={top - 6} y2={boden} /> : null}
          {zeigeMin !== null && zeigeE !== null ? (zeigeE >= 0
            ? <circle className="wx-sonne" cx={r1(x(zeigeMin))} cy={r1(y(zeigeE))} r={6.5} />
            : <circle className="wx-sonne wx-sonne--unten" cx={r1(x(zeigeMin))} cy={r1(y(zeigeE))} r={4.5} />) : null}
          {knapp && wahl !== null && zeigeE !== null ? <text className="wx-marke" x={r1(kx(x(wahl), 96))} y={H - 2} textAnchor="middle">{uhr(wahl)}, {zahl(zeigeE)}°</text> : null}
        </svg>
      ) : <div style={{ height: H }} />}
    </div>
  );
}
export const Sonnenbogen = memo(Sonnenbogen_);

/* ================================================================== small parts the two pages share */
/** A wind arrow for a line of text: it points where the wind blows to. */
export function WindPfeil({ grad, size = 14 }: { grad: number; size?: number }) {
  return <svg className="wx-windpfeil" width={size} height={size} viewBox="-7 -7 14 14" aria-hidden><path d="M0,-5.5L3.6,4.5L0,2.3L-3.6,4.5Z" transform={`rotate(${Math.round(grad + 180)})`} /></svg>;
}
/** "aus SW": where the wind comes from, in words. */
export const windAus = (grad: number | undefined) => (da(grad) ? `aus ${compass(grad)}` : '');
