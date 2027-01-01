import type { Device, PrintJob } from '../types';
import { startknopf, WARTUNG_UEBER, type Druckfenster } from './druckplan';
import { ohneEndung, tagUhr } from './format';
import { kurzeDauer, laeufe, laufWort, type Meldung } from './tagwerk';

/**
 * The bench of printers (main panel of the 3D-Druck world, src/ui/Druckerbank.tsx): what each printer does in one line and the
 * ONE thing the person can do there. Pure reckoning, no store and no React: scripts/werkbank-test.mjs.
 * A printer keeps its place on the bench (the order of the devices), whatever happens; urgency decides which one is shown in
 * detail, and which ones stay when there are more printers than places. Nothing here books or starts anything.
 */
export type Tat = 'buchen' | 'start' | 'druck' | 'geraet' | 'planen';
export interface Platz {
  id: string; name: string;
  /** what lies on it: the running print, the next one waiting for it, or nothing */
  was: string;
  /** the print the button is about */
  printId?: string;
  /** one line about now: rest and end, the reason, "bereit" */
  stand: string;
  /** the line asks for something */
  warn: boolean;
  /** the numbers are the printer's own */
  live: boolean;
  /** percent, only while something runs or waits for its result */
  pct?: number;
  ton: 'lauf' | 'faellig' | 'fertig' | 'ruhe';
  /** the word on the dial instead of a percentage */
  wort?: string;
  tat: Tat; knopf: string;
  /** heavy glass: only "Ergebnis buchen" and a start without any objection */
  primary: boolean;
  /** smaller = more urgent */
  rang: number;
}

/** How many tiles stand beside each other; from the fourth on they are narrow and stacked. */
export const PLAETZE = 5;

const ENDE_WORT: Record<string, string> = { FINISH: 'fertig', FAILED: 'Fehler' };
const RUHE: Partial<Record<Device['status'], string>> = { offline: 'offline', wartung: 'Wartung' };

const bis = (at: number, now: number) => `bis ${tagUhr(at, now)}`;

export function werkbank(w: { devices: readonly Device[]; prints: readonly PrintJob[] }, queue: readonly Druckfenster[], now: number, meldungen: Meldung[] = []): Platz[] {
  const drucker = w.devices.filter((d) => d.kind === 'drucker');
  const lauf = laeufe({ devices: w.devices as Device[], prints: w.prints as PrintJob[] }, now, meldungen);
  const faellige = w.prints.filter((p) => p.status === 'läuft' && p.resultDue).length;
  const zu = (d: Device) => meldungen.find((m) => m.id === (d.bambuId ?? `demo:${d.id}`));
  return drucker.map((d): Platz => {
    const druck = w.prints.filter((p) => p.printerId === d.id && p.status === 'läuft').sort((a, b) => Number(!!b.resultDue) - Number(!!a.resultDue))[0];
    const l = lauf.find((x) => x.printerId === d.id); const m = zu(d); const state = m?.live?.state;
    const live = !!l && typeof m?.live?.percent === 'number' && !!state && !(state in ENDE_WORT) && state !== 'IDLE';
    const platz = { id: d.id, name: d.name, live };
    const rest = l ? `${laufWort(l)}${l.restMin === undefined || l.ende === undefined ? '' : ` · ${bis(l.ende, now)}`}` : '';
    const pct = l ? Math.round(l.anteil * 100) : undefined;
    // the result waits: the call follows the print, ring and rest follow the printer where it still reports work (as hauptstand)
    if (druck?.resultDue) return { ...platz, was: druck.name, printId: druck.id, stand: l ? rest : 'Zeit ist um', warn: !l, pct: pct ?? 100, ton: l ? 'lauf' : 'faellig', tat: 'buchen', knopf: 'Ergebnis buchen', primary: true, rang: 0 };
    if (druck) return { ...platz, was: druck.name, printId: druck.id, stand: rest, warn: l?.zustand === 'pause', pct: pct ?? 0, ton: 'lauf', tat: 'druck', knopf: 'Druck ansehen', primary: false, rang: l?.zustand === 'pause' ? 1 : 3 };
    const next = queue.find((q) => q.job.printerId === d.id);
    const datei = (m?.live as { file?: string } | null | undefined)?.file;
    // the printer is at work and the app has no print for it: the next waiting one may be exactly this, so its start stays on offer
    if (l) return { ...platz, was: ohneEndung(datei ?? '') || 'Druck am Gerät', printId: next?.job.id, stand: rest, warn: l.zustand === 'pause', pct, ton: 'lauf', ...(next?.ready ? { tat: 'start' as const, knopf: 'Start eintragen' } : { tat: 'geraet' as const, knopf: 'Drucker ansehen' }), primary: false, rang: l.zustand === 'pause' ? 1 : 3 };
    const wort = (state && ENDE_WORT[state]) ?? RUHE[d.status] ?? (m && !(m as { online?: boolean }).online ? 'offline' : 'bereit');
    const ruhe = { ...platz, ton: wort === 'fertig' ? 'fertig' as const : 'ruhe' as const, wort, pct: wort === 'fertig' ? 100 : undefined };
    if (next) {
      const grund = next.reason ?? (next.ready ? undefined : 'Noch nicht an der Reihe');
      if (!next.ready) return { ...ruhe, was: next.job.name, printId: next.job.id, stand: grund as string, warn: true, tat: 'druck', knopf: 'Druck ansehen', primary: false, rang: 4 };
      const k = startknopf(next, faellige);
      return { ...ruhe, was: next.job.name, printId: next.job.id, stand: grund ?? `dauert ${kurzeDauer(next.job.estimatedMinutes)}`, warn: !!grund, tat: 'start', knopf: k.text, primary: k.primary, rang: grund ? 3.5 : 2 };
    }
    return { ...ruhe, was: 'Nichts geplant', stand: d.maintenance.some((x) => !x.done && Date.parse(x.due) < now) ? WARTUNG_UEBER : [d.model, d.nozzle].filter(Boolean).join(' · ') || d.status, warn: false, tat: 'planen', knopf: 'Druck planen', primary: false, rang: wort === 'offline' ? 6 : 5 };
  });
}

/**
 * The tile of a printer for whose print a question stands (src/lib/unbekannterDruck.ts: it works on something nobody entered).
 * The question is answered in its own line, never by the tile: the head of the queue may be another print than the one the printer
 * works on, and the question may propose another one or none. So the tile offers no start then; its button leads to the printer.
 */
export const mitFrage = (p: Platz, fragt: boolean): Platz => (fragt && p.tat === 'start' ? { ...p, printId: undefined, tat: 'geraet', knopf: 'Drucker ansehen', primary: false } : p);

/** The tiles that stand on the bench: all of them, or the `max` most urgent ones in their usual order (the chosen one always). */
export function aufDerBank(alle: readonly Platz[], wahl?: string, max = PLAETZE): { zeigen: Platz[]; rest: number } {
  if (alle.length <= max) return { zeigen: [...alle], rest: 0 };
  const rang = (p: Platz) => (p.id === wahl ? -1 : p.rang);
  const vorne = new Set(alle.map((p, i) => ({ p, i })).sort((a, b) => rang(a.p) - rang(b.p) || a.i - b.i).slice(0, max).map((x) => x.p.id));
  return { zeigen: alle.filter((p) => vorne.has(p.id)), rest: alle.length - max };
}

/** Which printer is shown in detail when the person chose none (or the choice is older than a result that fell due since):
 *  the one whose print the world follows, else one that reports work, else the standard printer, else the first. */
export function gewaehlterPlatz(alle: readonly Platz[], standard?: string, pick?: string, /** printers with an open question: after a result that waits, before one that only runs */ fragt: readonly string[] = []): Platz | undefined {
  const st = (l: Platz[]) => l.find((p) => p.id === standard) ?? l[0];
  return alle.find((p) => p.id === pick) ?? st(alle.filter((p) => p.tat === 'buchen')) ?? st(alle.filter((p) => fragt.includes(p.id))) ?? st(alle.filter((p) => p.ton === 'lauf')) ?? st([...alle]);
}
