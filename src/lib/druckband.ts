import type { Device, PrintJob, Spool } from '../types';
import type { Druckfolge } from './druckplan';
import type { Lauf } from './tagwerk';
import { jetzigeRolle } from './druckteile.ts';

/**
 * The print plan as a band (src/ui/Druckband.tsx): one line per printer from now over 24 hours, every job a block in the
 * colour of its spool. Pure reckoning (scripts/druckband-test.mjs), it draws what druckplan() says and decides nothing itself.
 * Places are shares of the band (0 = its left end, 1 = its right end), reckoned from real milliseconds.
 */
const H = 3_600_000;
export const BAND_STUNDEN = 24;
/** So much of the past stands left of "now" at most, and only as far as a running print reaches back: there its block fills. */
const DAVOR = 3 * H;

export type Blockart = 'laeuft' | 'faellig' | 'geplant' | 'offen' | 'geraet';
export interface Block {
  /** the print; for work only the printer reports (`geraet`) the printer's id */
  id: string; name: string; art: Blockart; von: number; bis: number;
  /** colour of the spool, unknown: none */
  farbe?: string;
  /** it goes on beyond the right end */
  weiter?: boolean;
}
export interface Spur { id: string; name: string; bloecke: Block[] }
export interface Druckband { von: number; bis: number; jetzt: number; spuren: Spur[]; nacht: { von: number; bis: number }[]; stunden: { x: number; text: string; tag?: boolean }[] }

const ms = (iso?: string) => (iso ? Date.parse(iso) : NaN);
const wochentag = new Intl.DateTimeFormat('de-AT', { weekday: 'short' });

export function druckband(q: { plan: Druckfolge; devices: readonly Device[]; spools: readonly Spool[]; now: number; /** what runs now (laeufe, src/lib/tagwerk.ts): ends as the printer reports them */ laeufe?: readonly Lauf[]; sonne?: readonly { sunrise: string; sunset: string }[]; /** only this printer */ nur?: string }): Druckband | null {
  const { plan, now } = q; const bis = now + BAND_STUNDEN * H;
  const farbe = (p: PrintJob) => q.spools.find((s) => s.id === jetzigeRolle(p))?.colorHex;
  const starts = plan.running.filter((r) => !q.nur || r.job.printerId === q.nur).map((r) => ms(r.job.startedAt)).filter((t) => t < now);
  const von = starts.length ? Math.max(now - DAVOR, Math.min(...starts)) : now;
  const x = (t: number) => Math.min(1, Math.max(0, (t - von) / (bis - von)));
  const block = (id: string, name: string, art: Blockart, a: number, b: number, f?: string): Block => ({ id, name, art, von: x(a), bis: x(b), ...(f ? { farbe: f } : {}), ...(b > bis ? { weiter: true } : {}) });
  let spuren = q.devices.filter((d) => d.kind === 'drucker' && (!q.nur || d.id === q.nur)).map((d): Spur => {
    const bloecke: Block[] = []; let frei = now;
    const meldung = q.laeufe?.find((l) => l.printerId === d.id);
    for (const { job, window } of plan.running) {
      if (job.printerId !== d.id) continue; const start = ms(job.startedAt); const a = Number.isFinite(start) ? start : now;
      // the estimate is over and the printer still works on it: it runs to the end the printer reports, and what waits stands behind that
      if (job.resultDue && meldung?.printId === job.id && meldung.ende !== undefined && meldung.ende > now) { bloecke.push(block(job.id, job.name, 'laeuft', Math.min(a, now), meldung.ende, farbe(job))); frei = Math.max(frei, meldung.ende); continue; }
      // a print whose time is up still lies on the printer: its block reaches to now and waits there
      if (job.resultDue || (window && window.end <= now)) { bloecke.push(block(job.id, job.name, 'faellig', Math.min(a, now), now, farbe(job))); continue; }
      const ende = meldung?.ende ?? window?.end; if (!ende) continue;
      bloecke.push(block(job.id, job.name, 'laeuft', a, ende, farbe(job))); frei = Math.max(frei, ende);
    }
    for (const { job, window } of plan.queue) {
      if (job.printerId !== d.id) continue; const dauer = Math.max(0, job.estimatedMinutes || 0) * 60_000;
      // blocked: it has no time in the plan. It stands hatched behind the last block, as long as it would take.
      const a = window ? window.start : frei; const b = window ? window.end : a + dauer;
      if (a < bis && b > a) bloecke.push(block(job.id, job.name, window ? 'geplant' : 'offen', a, b, farbe(job))); frei = Math.max(frei, b);
    }
    // the printer works and the app knows no print for it; with a queue the first waiting one may be exactly this, so nothing is drawn over it
    if (!bloecke.length && meldung?.ende !== undefined && meldung.ende > now) bloecke.push(block(d.id, meldung.name, 'geraet', now, meldung.ende));
    return { id: d.id, name: d.name, bloecke };
  });
  if (!spuren.some((s) => s.bloecke.length)) return null;
  // up to three printers each keep their line, an empty one says that it is free; of more only those with work
  if (spuren.length > 3) spuren = spuren.filter((s) => s.bloecke.length);
  // the night: from every sunset to the next sunrise, as far as the forecast knows them
  const nacht: Druckband['nacht'] = [];
  const zeiten = (q.sonne ?? []).flatMap((d) => [{ at: ms(d.sunrise), auf: true }, { at: ms(d.sunset), auf: false }]).filter((s) => Number.isFinite(s.at)).sort((a, b) => a.at - b.at);
  if (zeiten.some((s) => s.at <= bis && s.at >= von - 24 * H)) {
    let ab: number | undefined = zeiten.find((s) => s.at > von)?.auf ? von : undefined;
    for (const s of zeiten) { if (s.at <= von) continue; if (!s.auf) { if (s.at < bis) ab = s.at; } else if (ab !== undefined) { nacht.push({ von: x(ab), bis: x(s.at) }); ab = undefined; } if (s.at >= bis) break; }
    if (ab !== undefined && zeiten[zeiten.length - 1].at >= ab) nacht.push({ von: x(ab), bis: 1 });
  }
  // every third full hour of the local clock; midnight carries the new day
  const stunden: Druckband['stunden'] = []; const d0 = new Date(von);
  for (let t = new Date(d0.getFullYear(), d0.getMonth(), d0.getDate(), d0.getHours() + 1).getTime(); t < bis; t += H) {
    const d = new Date(t), h = d.getHours(); if (h % 3) continue;
    stunden.push(h === 0 ? { x: x(t), text: wochentag.format(d).replace('.', ''), tag: true } : { x: x(t), text: String(h) });
  }
  return { von, bis, jetzt: x(now), spuren, nacht, stunden };
}

/** The band as one sentence for a screen reader. The rows below it say everything with their times. */
export const druckbandSatz = (b: Druckband): string => b.spuren.map((s) => { const n = s.bloecke.filter((x) => x.art !== 'faellig').length; return `${s.name}: ${s.bloecke.length === 0 ? 'nichts geplant' : n === 0 ? 'Ergebnis offen' : n === 1 ? 'ein Druck' : `${n} Drucke`}`; }).join(', ');
