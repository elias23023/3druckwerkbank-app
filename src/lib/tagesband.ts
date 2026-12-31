/**
 * The band of the day on Heute: the hours from now into the night on one line, and on it everything that has an hour.
 * Pure reckoning, no store, no React, no clock of its own (scripts/tagesband-test.mjs); src/ui/Tagesband.tsx draws it.
 *
 * `tagesband`  what stands on the band and what does not: the ends of the running prints, tasks and appointments with an
 *              hour, maintenance with an hour, day and night, rain, the solar (or dry) window. What has no hour, is overdue
 *              or lies beyond the band goes to `ausserdem`, so nothing the old field "Was ansteht" said is lost.
 * `legeAus`    puts the words of the events on lanes above the line. A word hangs on a thin pole that stands on its minute;
 *              no word covers another and no pole runs through a word, whatever the times are.
 *
 * Places are shares of the band (0 = now, 1 = its end) and come from real milliseconds, so a day with 23 or 25 hours (the
 * change of summer time) is drawn as long as it is; only the names of the hours are read from the local clock.
 */
import type { Appointment, Task } from '../types';
import type { Anstehend } from './heuteplan';
import type { Lauf } from './tagwerk';

const H = 3600_000;
const uhr = new Intl.DateTimeFormat('de-AT', { hour: '2-digit', minute: '2-digit' });
const wochentag = new Intl.DateTimeFormat('de-AT', { weekday: 'long' });
const datum = new Intl.DateTimeFormat('de-AT', { day: 'numeric', month: 'numeric' });
const ms = (iso?: string) => { const t = iso ? new Date(iso).getTime() : NaN; return Number.isFinite(t) ? t : undefined; };
const mitternacht = (t: number, plus = 0) => { const d = new Date(t); return new Date(d.getFullYear(), d.getMonth(), d.getDate() + plus).getTime(); };
/** Where the band ends: the rest of the day with the first hour of the night, and never less than twelve hours (in the evening it
 *  reaches the morning, to the end of a print that runs through the night). The less of the day is left, the more room an hour gets. */
export const bandEnde = (now: number) => Math.max(now + 12 * H, mitternacht(now, 1) + H);
const tagVor = (at: number, now: number) => (at < mitternacht(now, 1) ? '' : at < mitternacht(now, 2) ? 'morgen ' : `${datum.format(at)} `);

export type Bandart = 'ergebnis' | 'druck' | 'aufgabe' | 'termin' | 'wartung';
export interface Bandpunkt {
  key: string; art: Bandart; /** when (ms) */ at: number; /** place on the band, 0 to 1 */ x: number;
  /** "14:20", "jetzt", "morgen 18:00" beyond the band: short, the axis says the day */ zeit: string;
  /** the same with its day where that is not today ("morgen 06:20"): for the title, a screen reader and where no axis helps */ voll: string; text: string;
  /** it lies beyond the end of the band (a print that runs longer) */ danach?: boolean;
  printId?: string; printerId?: string; projectId?: string; taskId?: string; deviceId?: string; spoolId?: string; terminId?: string;
}
/** A running print as a line from now to its end; `offen`: it runs on beyond the band, or its end is not known. */
export interface Bandlauf { key: string; name: string; bis: number; offen: boolean }
export interface Bandstunde { x: number; text: string; /** the first hour of a new day: its weekday */ tag?: boolean; temp?: number }
export interface Bandstueck { von: number; bis: number }
export interface Bandfenster extends Bandstueck { text: string; art: 'solar' | 'trocken'; titel: string }
export interface Bandregen extends Bandstueck { wort: 'Regen' | 'Schnee'; ab: string }

/** One hour of the forecast as the band needs it (`at`: its stamp in ms). */
export interface Wetterstunde { at: number; temp: number; nass: boolean; schnee: boolean }
export interface Bandwetter {
  stunden: readonly Wetterstunde[];
  /** the sun of today and the next days, as the forecast gives it */
  sonne: readonly { sunrise: string; sunset: string }[];
  /** the window in which the next print gets its sun (sonnenfenster, src/lib/solarplan.ts; `prozent`: how much of it the plant carries), or without a plant the next dry, mild hours. `ende`: ms */
  fenster?: { art: 'solar' | 'trocken'; start: number; ende: number; prozent?: number };
}
export interface Bandquelle {
  /** the prints that run (`laeufe`, src/lib/tagwerk.ts: the printer's own word where there is one) */
  laeufe: readonly Lauf[];
  /** prints whose time is up and whose result waits */
  faellig: readonly { id: string; name: string }[];
  tasks: readonly Task[]; appointments: readonly Appointment[];
  /** what comes up without the tasks (`ansteht`, src/lib/heuteplan.ts) */
  kommt: readonly Anstehend[];
  /** only with a place and a forecast that reaches now */
  wetter?: Bandwetter;
}
export interface Tagesband {
  von: number; bis: number; punkte: Bandpunkt[]; laeufe: Bandlauf[]; stunden: Bandstunde[];
  /** undefined: nobody knows (no place, or the forecast does not reach now) */
  nacht?: Bandstueck[]; sonne: { x: number; art: 'auf' | 'unter'; zeit: string }[];
  regen: Bandregen[]; fenster?: Bandfenster;
  /** the window lies beyond the band: one sentence for the head of the field ("Gutes Druckfenster morgen ab 10:00, 100 % Solarstrom") */
  spaeter?: string;
  ausserdem: Anstehend[];
  /** no event and no weather: there is nothing to draw */
  leer: boolean;
}


export function tagesband(q: Bandquelle, now: Date, ende = bandEnde(now.getTime())): Tagesband {
  const von = now.getTime(), bis = ende; const x = (t: number) => Math.min(1, Math.max(0, (t - von) / (bis - von)));
  const drauf = (at?: number): at is number => at !== undefined && at > von && at <= bis;
  const wann = (t: number) => `${tagVor(t, von)}${uhr.format(t)}`;
  const punkte: Bandpunkt[] = [], laeufe: Bandlauf[] = [];
  // a result that waits stands at the very beginning: it is due now
  // (its printer still works on it: one event, the end the printer reports)
  const amWerk = new Set(q.laeufe.filter((l) => l.ende !== undefined).map((l) => l.printId));
  for (const p of q.faellig) if (!amWerk.has(p.id)) punkte.push({ key: `e:${p.id}`, art: 'ergebnis', at: von, x: 0, zeit: 'jetzt', voll: 'jetzt', text: `${p.name}: Ergebnis buchen`, printId: p.id });
  q.laeufe.forEach((l, i) => {
    const key = `d:${l.printId ?? l.printerId ?? i}`, wer = { printId: l.printId, printerId: l.printerId };
    if (l.ende === undefined) { laeufe.push({ key, name: l.name, bis: 1, offen: true }); return; }   // (it pauses or prepares: no end, so no hour)
    const at = Math.max(l.ende, von), danach = at > bis, voll = at === von ? 'jetzt' : wann(at);
    laeufe.push({ key, name: l.name, bis: danach ? 1 : x(at), offen: danach });
    punkte.push({ key, art: 'druck', at, x: x(at), zeit: at === von || danach ? voll : uhr.format(at), voll, text: `${l.name} fertig`, danach: danach || undefined, ...wer });
  });
  for (const t of q.tasks) { const at = ms(t.due); if (!t.done && !t.skipped && drauf(at)) punkte.push({ key: `t:${t.id}`, art: 'aufgabe', at, x: x(at), zeit: uhr.format(at), voll: wann(at), text: t.title, taskId: t.id, projectId: t.projectId, deviceId: t.deviceId, spoolId: t.spoolId }); }
  for (const a of q.appointments) { const at = a.allDay || a.doneAt ? undefined : ms(a.at); if (drauf(at)) punkte.push({ key: `a:${a.id}`, art: 'termin', at, x: x(at), zeit: uhr.format(at), voll: wann(at), text: a.title, terminId: a.id }); }
  for (const k of q.kommt) if (k.art === 'wartung' && !k.late && drauf(k.at)) punkte.push({ key: k.key, art: 'wartung', at: k.at, x: x(k.at), zeit: uhr.format(k.at), voll: wann(k.at), text: k.text, deviceId: k.deviceId });
  punkte.sort((a, b) => a.at - b.at || RANG[a.art] - RANG[b.art]);
  const da = new Set(punkte.map((p) => p.key));
  const ausserdem = q.kommt.filter((k) => !da.has(k.key));

  // the hours: every second one, read from the local clock; a new day carries its name instead of "00:00"
  const w = q.wetter; const temp = (t: number) => w?.stunden.find((h) => t >= h.at && t < h.at + H)?.temp;
  const std: Bandstunde[] = []; let letzte = '';
  const erste = (() => { const d = new Date(von); d.setMinutes(0, 0, 0); return d.getTime() + H; })();
  for (let t = erste; t <= bis; t += H) {
    const h = new Date(t).getHours(); if (h % 2) continue;
    const text = h === 0 ? wochentag.format(t) : `${String(h).padStart(2, '0')}:00`; if (text === letzte) continue;   // (the clock is set back: the same hour comes twice)
    letzte = text; std.push({ x: x(t), text, tag: h === 0 || undefined, temp: temp(t) });
  }

  // day and night: only where the forecast knows the sun
  const zeiten = (w?.sonne ?? []).flatMap((d) => [{ at: ms(d.sunrise), art: 'auf' as const }, { at: ms(d.sunset), art: 'unter' as const }]).filter((s): s is { at: number; art: 'auf' | 'unter' } => s.at !== undefined).sort((a, b) => a.at - b.at);
  let nacht: Bandstueck[] | undefined;
  if (zeiten.length) {
    nacht = []; const vor = [...zeiten].reverse().find((s) => s.at <= von), nach = zeiten.find((s) => s.at > von);
    let ab: number | undefined = (vor ? vor.art === 'unter' : nach?.art === 'auf') ? von : undefined;
    for (const s of zeiten) { if (s.at <= von || s.at > bis) continue; if (s.art === 'unter') ab = s.at; else if (ab !== undefined) { nacht.push({ von: x(ab), bis: x(s.at) }); ab = undefined; } }
    if (ab !== undefined) nacht.push({ von: x(ab), bis: 1 });
  }
  const regen: Bandregen[] = [];
  for (const h of w?.stunden ?? []) {
    if (!h.nass || h.at + H <= von || h.at >= bis) continue; const a = x(h.at), e = x(h.at + H), l = regen[regen.length - 1];
    if (l && Math.abs(l.bis - a) < 1e-6) { l.bis = e; if (h.schnee) l.wort = 'Schnee'; } else regen.push({ von: a, bis: e, wort: h.schnee ? 'Schnee' : 'Regen', ab: h.at <= von ? 'jetzt' : `ab ${uhr.format(h.at)}` });
  }
  let fenster: Bandfenster | undefined, spaeter: string | undefined; const f = w?.fenster;
  if (f && f.ende > von) {
    // (under half of the print it is still the best window there is, but no good one)
    const anteil = f.prozent ? `${f.prozent} %` : 'unter 1 %', wort = (f.prozent ?? 0) >= 50 ? 'Gutes Druckfenster' : 'Druckfenster';
    const spanne = `${f.start <= von ? 'jetzt' : `${tagVor(f.start, von)}${uhr.format(f.start)}`} bis ${uhr.format(f.ende)}`;
    // (most of it must stand on the band: an hour that peeps in at the end says less than the sentence)
    if (f.start < bis && (Math.min(bis, f.ende) - Math.max(von, f.start)) >= (f.ende - f.start) / 2 || f.start <= von) fenster = { von: x(f.start), bis: x(f.ende), art: f.art, text: f.art === 'solar' ? `${anteil} Solar` : 'trocken', titel: f.art === 'solar' ? `${wort} ${spanne}, ${anteil} Solarstrom (Schätzung)` : `Trocken, mild und ruhig ${spanne}` };
    else spaeter = f.art === 'solar' ? `${wort} ${tagVor(f.start, von)}ab ${uhr.format(f.start)}, ${anteil} Solarstrom` : f.start < mitternacht(von, 2) ? `${tagVor(f.start, von) ? 'Morgen' : 'Heute'} ab ${uhr.format(f.start)} trocken und mild` : undefined;
  }
  return { von, bis, punkte, laeufe, stunden: std, nacht, sonne: zeiten.filter((s) => s.at > von && s.at < bis).map((s) => ({ x: x(s.at), art: s.art, zeit: uhr.format(s.at) })), regen, fenster, spaeter, ausserdem, leer: !punkte.length && !laeufe.length && !w };
}
/** The moment a place on the band stands for, on the quarter hour (a click there writes an appointment); never one that is over. */
export function bandzeit(b: Pick<Tagesband, 'von' | 'bis'>, x: number): number {
  const V = 15 * 60_000, t = Math.round((b.von + Math.min(1, Math.max(0, x)) * (b.bis - b.von)) / V) * V;
  return t <= b.von ? t + V : t;
}
const RANG: Record<Bandart, number> = { ergebnis: 0, druck: 1, aufgabe: 2, termin: 3, wartung: 4 };

/** Where the words of an event stand: `spur` 0 is the uppermost lane; `links` and `breite` in px. `rechts`: the pole is at the right edge of the words (near the end of the band). */
export interface Platz { key: string; spur: number; links: number; breite: number; rechts: boolean }
export interface Auslage { spuren: number; plaetze: Platz[]; /** events without room for words: only their point stands on the line */ ohne: string[] }

/**
 * The words on their lanes, for a band `w` px wide. `weite`: how wide the words of an event are (px). As few lanes as are
 * needed, at most `spuren`. From the upper lane down to the lower ones and then up again: so the pole of a later event never
 * crosses the words of an earlier one. A word may be cut (never under `knapp` px, unless it is shorter than that) before
 * an event loses its words; that happens only when more things crowd into one hour than there are lanes.
 */
export function legeAus(punkte: readonly Pick<Bandpunkt, 'key' | 'x'>[], w: number, weite: (i: number) => number, o: { spuren?: number; knapp?: number; luft?: number } = {}): Auslage {
  const max = o.spuren ?? 4, luft = o.luft ?? 10;
  if (!punkte.length || w <= 0) return { spuren: 0, plaetze: [], ohne: [] };
  let best: Auslage | undefined; let guete = Infinity;
  for (let n = 1; n <= max; n++) for (const knapp of [Infinity, o.knapp ?? 100]) {
    const a = versuch(punkte, w, weite, n, knapp, luft); const steht = new Map(a.plaetze.map((p) => [p.key, p.breite]));
    const gekuerzt = punkte.reduce((sum, p, i) => { const b = steht.get(p.key); return b === undefined ? sum : sum + Math.max(0, Math.min(Math.ceil(weite(i)), w) - b); }, 0);
    // (an event without words is worst; one lane more must give back at least 25 px of cut words)
    const g = a.ohne.length * 100_000 + gekuerzt + n * 25;
    if (g < guete) { best = a; guete = g; }
  }
  return best as Auslage;
}
function versuch(punkte: readonly Pick<Bandpunkt, 'key' | 'x'>[], w: number, weite: (i: number) => number, n: number, knapp: number, luft: number): Auslage {
  const spur: Platz[][] = Array.from({ length: n }, () => []); const pfahl: { x: number; spur: number }[] = []; const ohne: string[] = [];
  const letzter = (k: number): Platz | undefined => spur[k][spur[k].length - 1];
  const mindest = (p: Platz) => Math.min(p.breite, knapp);
  punkte.forEach((p, i) => {
    const px = Math.round(p.x * w), voll = Math.min(Math.ceil(weite(i)), w), klein = Math.min(voll, knapp);
    // can the words that stand in lane k end before `x`? how much do they lose? (words whose pole is at the right end keep their place)
    const verlust = (k: number, x: number) => { const l = letzter(k); if (!l) return 0; const zuviel = l.links + l.breite + luft - x; return zuviel <= 0 ? 0 : l.rechts || l.breite - zuviel < mindest(l) ? Infinity : zuviel; };
    let wahl: { k: number; kosten: number; links: number; breite: number; rechts: boolean } | undefined;
    for (let k = 0; k < n; k++) {
      if (px + klein <= w) {   // the words stand to the right of the pole
        let kosten = 0; for (let j = k; j < n; j++) kosten += verlust(j, j > k ? px + 4 : px);
        if (kosten < Infinity && (!wahl || kosten < wahl.kosten)) wahl = { k, kosten, links: px, breite: Math.min(voll, w - px), rechts: false };
      } else {   // near the end: to the left of it, where no pole of an upper lane comes down
        const links = Math.max(0, px - voll); let kosten = verlust(k, links);
        for (let j = k + 1; j < n; j++) kosten += verlust(j, px + 4);
        if (pfahl.some((q) => q.spur < k && q.x > links - 4 && q.x < px + 4)) kosten = Infinity;
        if (kosten < Infinity && (!wahl || kosten < wahl.kosten)) wahl = { k, kosten, links, breite: px - links, rechts: true };
      }
    }
    if (!wahl) { ohne.push(p.key); return; }
    const kuerze = (k: number, x: number) => { const l = letzter(k); if (l && l.links + l.breite + luft > x) l.breite = x - luft - l.links; };
    kuerze(wahl.k, wahl.rechts ? wahl.links : px); for (let j = wahl.k + 1; j < n; j++) kuerze(j, px + 4);
    spur[wahl.k].push({ key: p.key, spur: wahl.k, links: wahl.links, breite: wahl.breite, rechts: wahl.rechts }); pfahl.push({ x: px, spur: wahl.k });
  });
  return { spuren: n, plaetze: spur.flat(), ohne };
}
