/**
 * What the workshop is doing now and what it did today (pure reckoning, no store and no React, so it can be checked without a
 * browser: scripts/tagwerk-test.mjs).
 *
 * `lebenszeichen`: which main islands carry a sign, a light or warm air (design direction A, owner's choice of 13 Dec 2026).
 *   A small wooden sign with ONE sentence hangs at an island only when something is going on, at most two at once, the most
 *   urgent first. The four events: a result is due, a print runs, maintenance is overdue, a spool is almost empty.
 *   A fifth stands last and so never takes a sign from those four (Runde 3): a dryer that runs ("Trockner läuft noch 7 h")
 *   or is done ("Rolle fertig getrocknet"), read from the open drying tasks (kind 'trocknung' with a spool; `due` is its end).
 *   Light: the Druck island while a print runs or waits for its result, the Material island while a dryer runs.
 *   Warm air: above the Druck island while a print really runs.
 * `tagwerk`: the back of the quote sheet in the evening: prints finished today with grams and print time, maintenance done
 *   today, and what still runs with its end time. It only says what was done, never what is missing.
 *
 * The two thresholds are the ones of the notes (src/ui/Hinweise.tsx): a spool is "fast leer" below 100 g that are free
 * (rest minus reserved), maintenance is "überfällig" when it is not done and its date has passed. Keep them the same there.
 */
import type { Device, MaintenanceItem, PrintJob, Project, Spool, Task } from '../types';
import { druckStunden, type Bilanz } from './buchung.ts';
import { fmtEur, ohneEndung } from './format.ts';

/** What a Bambu printer reports, as far as this file needs it (a `BambuDevice` of src/lib/bambu.ts fits). */
export interface Meldung { id: string; live?: { /** when the printer said it (ms) */ at?: number; state?: string; percent?: number; remainingMin?: number; /** the file it prints */ file?: string; ams?: { dryMin?: number }[] } | null }
export interface Werkstatt { prints: PrintJob[]; devices: Device[]; spools: Spool[]; /** the tasks that count (store: currentTasks): the dryings speak on the Material island, and once those of the day are done the hut has its lights on. */ tasks?: readonly Task[] }

export const FAST_LEER_G = 100;
export const fastLeer = (sp: Pick<Spool, 'remainingGrams' | 'reservedGrams' | 'emptiedAt'>) => !sp.emptiedAt && Math.max(0, sp.remainingGrams - sp.reservedGrams) < FAST_LEER_G;   // (Runde 3, Material) a spool put away as used up is no longer "fast leer"
/** Another spool of the same material and colour still holds enough: then the small rest is no news, it only keeps its own word on the shelf. */
export const hatErsatz = (sp: Pick<Spool, 'id' | 'material' | 'colorHex'>, alle: readonly Pick<Spool, 'id' | 'material' | 'colorHex' | 'remainingGrams' | 'reservedGrams' | 'emptiedAt'>[]): boolean => {
  const art = (x: Pick<Spool, 'material' | 'colorHex'>) => `${x.material ?? ''}|${x.colorHex ?? ''}`.toLowerCase().replace(/\s/g, ''), meine = art(sp);
  return !!sp.material && !!sp.colorHex && alle.some((x) => x.id !== sp.id && !x.emptiedAt && x.remainingGrams - x.reservedGrams > FAST_LEER_G && art(x) === meine);
};
/** The spools one should be told about: nearly empty, and nothing of the same kind stands in for them (sign of the island, hints, shopping, search). */
export const gehtAus = <S extends Pick<Spool, 'id' | 'material' | 'colorHex' | 'remainingGrams' | 'reservedGrams' | 'emptiedAt'>>(alle: readonly S[]): S[] => alle.filter((s) => fastLeer(s) && !hatErsatz(s, alle));
export const ueberfaellig = (m: Pick<MaintenanceItem, 'done' | 'due'>, now: number) => !m.done && new Date(m.due).getTime() < now;

const zahl = new Intl.NumberFormat('de-AT', { maximumFractionDigits: 0 });
const zahl2 = new Intl.NumberFormat('de-AT', { maximumFractionDigits: 2, minimumFractionDigits: 2 });
const uhr = new Intl.DateTimeFormat('de-AT', { hour: '2-digit', minute: '2-digit' });
const datum = new Intl.DateTimeFormat('de-AT', { day: 'numeric', month: 'numeric' });
/** "1 h 40", "2 h", "25 min": the rest of a print on a small sign */
export const kurzeDauer = (min: number) => { const m = Math.max(0, Math.round(min)), h = Math.floor(m / 60), r = m % 60; return h === 0 ? `${r} min` : r === 0 ? `${h} h` : `${h} h ${String(r).padStart(2, '0')}`; };
const dauer = (min: number) => { const m = Math.max(0, Math.round(min)), h = Math.floor(m / 60), r = m % 60; return h === 0 ? `${r} min` : r === 0 ? `${h} h` : `${h} h ${String(r).padStart(2, '0')} min`; };
const gramm = (g: number) => (g >= 1000 ? `${zahl2.format(g / 1000)} kg` : `${zahl.format(g)} g`);
const WORT = ['Kein', 'Ein', 'Zwei', 'Drei', 'Vier', 'Fünf', 'Sechs', 'Sieben', 'Acht', 'Neun', 'Zehn', 'Elf', 'Zwölf'];
const wort = (n: number) => WORT[n] ?? zahl.format(n);
const klein = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);
/** a name on a small sign: at most `n` characters (the line on the wooden sign of a neighbour island cannot cut itself) */
const knapp = (s: string, n = 22) => { const t = s.trim(); return t.length <= n ? t : `${t.slice(0, n - 1).trimEnd()}…`; };
const ms = (iso?: string) => { const t = iso ? new Date(iso).getTime() : NaN; return Number.isFinite(t) ? t : undefined; };

/** Include overdue work. The look-ahead is elapsed time, the labels follow local calendar days. */
export function wartungsTermine(devices: readonly Device[], now: Date, hours: number) {
  const start = now.getTime();
  const end = start + hours * 3_600_000;
  const midnight = (offset: number) => new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset).getTime();
  const tomorrow = midnight(1), afterTomorrow = midnight(2);
  return devices.flatMap(d => d.maintenance.flatMap(m => {
    if (m.done) return [];
    const at = ms(m.due);
    if (at === undefined || at >= end) return [];
    const late = ueberfaellig(m, start);
    const tag = late ? 'Jetzt' : at < tomorrow ? 'Heute' : at < afterTomorrow ? 'Morgen' : datum.format(at);
    const wann = late ? 'überfällig' : `${tag} · ${uhr.format(at)} Uhr`;
    return [{ d, m, at, late, tag, wann }];
  })).sort((a, b) => a.at - b.at);
}

/** A print that is running now. `ende`: when it is done (ms), unknown while the printer pauses or prepares. */
export interface Lauf { name: string; /** the print of the workshop behind it (a print only the Bambu cloud knows has none) */ printId?: string; printerId?: string; /** the file, where only the printer knows the print */ datei?: string; anteil: number; restMin?: number; ende?: number; zustand: 'druckt' | 'pause' | 'beginnt' }

const BUSY = new Set(['RUNNING', 'PAUSE', 'PREPARE', 'SLICING']);
/** A printer that has said nothing for so long is switched off or out of reach: what it said last no longer counts as "now" (one that pauses may wait the whole night). */
const STUMM_MS = 15 * 60_000, STUMM_PAUSE_MS = 12 * 3600_000;
/**
 * The prints that run now: the started prints of the workshop whose time is not up (by their estimate), and the printers the
 * Bambu cloud reports at work. A printer that is known both ways counts once, with the numbers it reports itself. A print whose
 * estimate is over while its printer still works on it is one of them (the printer's word); a printer that only prepares has a new one.
 */
export function laeufe(w: Pick<Werkstatt, 'prints' | 'devices'>, now: number, meldungen: Meldung[] = []): Lauf[] {
  const out: Lauf[] = w.prints.filter((p) => p.status === 'läuft' && !p.resultDue).map((p) => {
    const start = ms(p.startedAt), est = Math.max(1, p.estimatedMinutes) * 60_000;
    const anteil = start === undefined ? 0 : Math.min(1, Math.max(0, (now - start) / est));
    return { name: p.name, printId: p.id, printerId: p.printerId, anteil, restMin: (est * (1 - anteil)) / 60_000, ende: (start ?? now) + est, zustand: 'druckt' as const };
  });
  for (const m of meldungen) {
    const l = m.live; if (!l || !l.state || !BUSY.has(l.state)) continue;
    const seit = l.at === undefined ? 0 : Math.max(0, now - l.at); if (seit > (l.state === 'RUNNING' ? STUMM_MS : STUMM_PAUSE_MS)) continue;
    const dev = w.devices.find((d) => d.kind === 'drucker' && (d.bambuId === m.id || `demo:${d.id}` === m.id));
    const zustand: Lauf['zustand'] = l.state === 'RUNNING' ? 'druckt' : l.state === 'PAUSE' ? 'pause' : 'beginnt';
    // The end is counted from when it was said, not from the caller's clock: pages that look every ten seconds and pages that
    // look at the full minute named two ends for one print, a minute apart. The rest follows from the end.
    const ende = zustand === 'druckt' && typeof l.remainingMin === 'number' && l.remainingMin >= 0 && l.remainingMin < 1e6 /* (two years: a number out of the calendar has no end to draw) */ ? Math.max(now, (l.at ?? now) + l.remainingMin * 60_000) : undefined, rest = ende === undefined ? undefined : (ende - now) / 60_000;
    const anteil = typeof l.percent === 'number' ? Math.min(1, Math.max(0, l.percent / 100)) : undefined;
    const i = dev ? out.findIndex((x) => x.printerId === dev.id) : -1; const alt = i >= 0 ? out[i] : undefined;
    const druck: Pick<Lauf, 'name' | 'printId'> | undefined = alt ?? (dev && zustand !== 'beginnt' ? w.prints.filter((p) => p.status === 'läuft' && p.resultDue && p.printerId === dev.id).map((p) => ({ name: p.name, printId: p.id }))[0] : undefined);
    // (a printer that reports no rest keeps the estimate of its print; one that pauses or prepares has no end)
    const neu: Lauf = { name: druck?.name ?? dev?.name ?? 'Drucker', ...(druck?.printId ? { printId: druck.printId } : l.file ? { datei: l.file } : {}), printerId: dev?.id, anteil: anteil ?? alt?.anteil ?? 0, zustand,
      restMin: zustand === 'druckt' ? rest ?? alt?.restMin : undefined, ende: zustand === 'druckt' ? ende ?? alt?.ende : undefined };
    if (i >= 0) out[i] = neu; else out.push(neu);
  }
  return out;
}

/** What a running print does right now, in words: "noch 3 h 20", "pausiert", "bereitet vor". */
export const laufWort = (l: Lauf): string => (l.zustand === 'pause' ? 'pausiert' : l.zustand === 'beginnt' ? 'bereitet vor' : l.restMin === undefined ? 'druckt' : `noch ${kurzeDauer(l.restMin)}`);

/** One row of "Aktive Drucke" on Heute (both shells). */
export interface Druckzeile { key: string; name: string; /** the print of the workshop, missing when only the printer knows it */ print?: PrintJob; printerId?: string; /** 0 to 100 */ pct: number; stand: string }
/**
 * Every print that runs or waits for its result, with the numbers of `laeufe`: so the rows say what the band of the day and the
 * signs of the islands say. What needs the person comes first: a result to book, a printer that pauses, then the one that is
 * done first. A print only the printer knows stands behind the ones of the workshop, under the name of its file.
 */
export function druckzeilen(w: Pick<Werkstatt, 'prints' | 'devices'>, now: number, meldungen: Meldung[] = []): Druckzeile[] {
  const lauf = laeufe(w, now, meldungen), zu = (p: PrintJob) => lauf.find((x) => x.printId === p.id);
  const rang = (p: PrintJob) => (p.resultDue ? 0 : zu(p)?.zustand === 'pause' ? 1 : 2), ende = (p: PrintJob) => zu(p)?.ende ?? Infinity;
  return [
    ...w.prints.filter((p) => p.status === 'läuft').sort((a, b) => rang(a) - rang(b) || (ende(a) === ende(b) ? 0 : ende(a) - ende(b))).map((p): Druckzeile => {
      const l = zu(p);
      return { key: p.id, name: p.name, print: p, printerId: p.printerId, pct: l ? l.anteil * 100 : 100, stand: !l ? 'Ergebnis buchen' : p.resultDue ? `${laufWort(l)} · Ergebnis offen` : laufWort(l) };
    }),
    ...lauf.filter((l) => !l.printId).map((l, i): Druckzeile => ({ key: `d:${l.printerId ?? i}`, name: ohneEndung(l.datei ?? '') || l.name, printerId: l.printerId, pct: l.anteil * 100, stand: laufWort(l) })),
  ];
}

export type Anlass = 'ergebnis' | 'druck' | 'wartung' | 'rolle' | 'trockner';
export type Zeicheninsel = 'druck' | 'material';
/** One sentence on a small wooden sign. `color`: its dot (the state colours the app already uses). */
export interface Schild { insel: Zeicheninsel; anlass: Anlass; text: string; color: string }
export interface Lebenszeichen {
  /** the signs that hang now, the most urgent first, at most `HOECHSTENS` and one per island */
  schilder: Schild[];
  schild: Partial<Record<Zeicheninsel, Schild>>;
  /** the island has its lights on */
  licht: Record<Zeicheninsel | 'heute', boolean>;
  /** warm air rises above the workshop of the Druck island */
  luft: boolean;
}
export const HOECHSTENS = 2;
const BLAU = '#7cc6ff', BERNSTEIN = '#ffbd6b', GELB = '#ffb547';

/**
 * The tasks of the day are done: nothing overdue and nothing due today is open, and something was ticked TODAY that was due by
 * tonight (or everything there is is ticked, whatever its date). True until midnight; never on a day that had no task.
 */
export function tagGeschafft(tasks: readonly Pick<Task, 'done' | 'skipped' | 'due' | 'doneAt'>[], now: Date): boolean {
  const ab = tagBeginn(now).getTime(), ende = new Date(ab); ende.setDate(ende.getDate() + 1); const bis = ende.getTime();
  const faelligBis = (t: { due?: string }) => (ms(t.due) ?? Infinity) < bis; const offen = tasks.filter((t) => !t.done && !t.skipped);
  if (offen.some(faelligBis)) return false;
  return tasks.some((t) => { const at = ms(t.doneAt); return t.done && at !== undefined && at >= ab && at < bis && (faelligBis(t) || !offen.length); });
}

export function lebenszeichen(w: Werkstatt, now: number, meldungen: Meldung[] = []): Lebenszeichen {
  const lauf = laeufe(w, now, meldungen);
  const faellig = w.prints.filter((p) => p.status === 'läuft' && p.resultDue);
  const wartung = w.devices.flatMap((d) => d.maintenance.filter((m) => ueberfaellig(m, now)));
  const leer = gehtAus(w.spools);
  // in the order of urgency: what waits for you now, what happens now, what is overdue, what runs short
  const alle: Schild[] = [];
  if (faellig.length) alle.push({ insel: 'druck', anlass: 'ergebnis', color: BERNSTEIN, text: faellig.length === 1 ? 'Ergebnis buchen' : `${zahl.format(faellig.length)} Ergebnisse buchen` });
  if (lauf.length) {
    // the one that is done first speaks; a printer without a known end (pause, preparing) only when nothing else runs
    const erster = [...lauf].sort((a, b) => (a.ende ?? Infinity) - (b.ende ?? Infinity))[0];
    const pct = `${zahl.format(Math.round(erster.anteil * 100))} %`;
    const text = erster.zustand === 'pause' ? `Pause bei ${pct}` : erster.zustand === 'beginnt' ? 'Druck beginnt'
      : erster.restMin === undefined ? `Druckt, ${pct}` : lauf.length === 1 ? `${pct}, noch ${kurzeDauer(erster.restMin)}` : `${zahl.format(lauf.length)} Drucke, noch ${kurzeDauer(erster.restMin)}`;
    alle.push({ insel: 'druck', anlass: 'druck', color: BLAU, text });
  }
  if (wartung.length) alle.push({ insel: 'druck', anlass: 'wartung', color: GELB, text: wartung.length === 1 ? 'Wartung überfällig' : `${zahl.format(wartung.length)} Wartungen überfällig` });
  if (leer.length) alle.push({ insel: 'material', anlass: 'rolle', color: GELB, text: leer.length === 1 ? `${knapp(leer[0].label)} fast leer` : `${zahl.format(leer.length)} Rollen fast leer` });
  // last, so it only speaks where the Material island has nothing more pressing: the dryer (the one that is done first speaks)
  const trockner = (w.tasks ?? []).filter((t) => t.kind === 'trocknung' && !!t.spoolId && !t.done && !t.skipped).map((t) => ms(t.due)).filter((e): e is number => e !== undefined).sort((a, b) => a - b);
  const getrocknet = trockner.filter((e) => e <= now).length;
  if (trockner.length) alle.push({ insel: 'material', anlass: 'trockner', color: getrocknet ? BERNSTEIN : BLAU, text: getrocknet > 1 ? `${zahl.format(getrocknet)} Rollen fertig getrocknet` : getrocknet ? 'Rolle fertig getrocknet' : `Trockner läuft noch ${kurzeDauer((trockner[0] - now) / 60_000)}` });
  const schild: Lebenszeichen['schild'] = {}; const schilder: Schild[] = [];
  for (const s of alle) { if (schilder.length >= HOECHSTENS || schild[s.insel]) continue; schild[s.insel] = s; schilder.push(s); }
  const trocknet = w.devices.some((d) => d.kind === 'trockner' && d.status === 'trocknet') || meldungen.some((m) => !!m.live?.ams?.some((u) => (u.dryMin ?? 0) > 0)) || trockner.some((e) => e > now);
  return { schilder, schild, licht: { druck: lauf.length > 0 || faellig.length > 0, material: trocknet, heute: tagGeschafft(w.tasks ?? [], new Date(now)) }, luft: lauf.some((l) => l.zustand === 'druckt') };
}

export interface Tagwerk {
  /** nothing was done since `seit` and nothing runs: the quote stays */
  leer: boolean;
  /** "Ein Druck fertig, einer läuft noch bis 18:52." */
  satz: string;
  /** the small facts below: "9 g Filament", "22 min Druckzeit", "1 Wartung erledigt" */
  fakten: string[];
  fertig: number; laeuft: number; gramm: number; minuten: number; wartung: number;
  /** when the last running print is done (ms) */
  bis?: number;
}

/** The day a Tagwerk belongs to starts at midnight; in the hours before sunrise it is still the evening of the day before. */
export function tagBeginn(now: Date, vorAufgang = false): Date { const d = new Date(now); d.setHours(0, 0, 0, 0); if (vorAufgang) d.setDate(d.getDate() - 1); return d; }

/**
 * What was done since `seit` (default: midnight before `now`) and what still runs. Finished prints count unless they were a
 * misprint; their print time is the one of every other place (druckStunden, src/lib/buchung.ts). Tasks are left out: a task
 * carries no date of its completion (src/types.ts, Task).
 */
export function tagwerk(w: Pick<Werkstatt, 'prints' | 'devices'>, now: Date, o: { seit?: Date; meldungen?: Meldung[] } = {}): Tagwerk {
  const t = now.getTime(), ab = (o.seit ?? tagBeginn(now)).getTime();
  const heute = (iso?: string) => { const x = ms(iso); return x !== undefined && x >= ab && x <= t; };
  const fertig = w.prints.filter((p) => p.status === 'fertig' && p.result !== 'fehldruck' && heute(p.finishedAt));
  const g = fertig.reduce((n, p) => n + Math.max(0, p.gramsUsed ?? p.gramsPlanned ?? 0), 0);
  const min = fertig.reduce((n, p) => n + druckStunden(p) * 60, 0);
  const wartung = w.devices.reduce((n, d) => n + d.maintenance.filter((m) => m.done && heute(m.doneAt)).length, 0);
  const lauf = laeufe(w, t, o.meldungen);
  const enden = lauf.map((l) => l.ende).filter((x): x is number => x !== undefined); const bis = enden.length === lauf.length && enden.length ? Math.max(...enden) : undefined;
  const wann = (x: number) => { const d = new Date(x), tage = Math.round((tagBeginn(d).getTime() - tagBeginn(now).getTime()) / 86400_000); return `${tage <= 0 ? '' : tage === 1 ? 'morgen ' : `${datum.format(d)} `}${uhr.format(d)}`; };
  const n = fertig.length, m = lauf.length;
  const noch = m ? `${m === 1 ? 'läuft' : 'laufen'} noch${bis === undefined ? '' : ` bis ${wann(bis)}`}` : '';
  let satz = '';
  if (n && m) satz = `${wort(n)} ${n === 1 ? 'Druck' : 'Drucke'} fertig, ${m === 1 ? 'einer' : klein(wort(m))} ${noch}.`;
  else if (n) satz = `${wort(n)} ${n === 1 ? 'Druck' : 'Drucke'} fertig.`;
  else if (m) satz = `${wort(m)} ${m === 1 ? 'Druck' : 'Drucke'} ${noch}.`;
  else if (wartung) satz = wartung === 1 ? 'Eine Wartung erledigt.' : `${wort(wartung)} Wartungen erledigt.`;
  const fakten: string[] = [];
  if (n && g > 0) fakten.push(`${gramm(g)} Filament`);
  if (n && min >= 1) fakten.push(`${dauer(min)} Druckzeit`);
  if (wartung && (n || m)) fakten.push(`${zahl.format(wartung)} ${wartung === 1 ? 'Wartung' : 'Wartungen'} erledigt`);
  return { leer: !satz, satz, fakten, fertig: n, laeuft: m, gramm: g, minuten: Math.round(min), wartung, bis };
}

export interface Woche {
  /** "Drei Drucke, 543 g, 12 h." */
  satz: string;
  /** "Ein Fehldruck · etwa € 11,50" */
  fakten: string[];
  /** what was closed: "Fertig: Regal", "Fertig: Regal und 2 weitere" */
  abgeschlossen?: string;
}
/** The week that is told right now: from Sunday 18:00 the one that ends, on Monday until noon the one that ended; else none. Monday to Sunday, local days. */
export function erzaehlteWoche(now: Date): { von: number; bis: number } | undefined {
  const tag = now.getDay(), h = now.getHours(); if (!(tag === 0 && h >= 18) && !(tag === 1 && h < 12)) return undefined;
  const montag = tagBeginn(now); montag.setDate(montag.getDate() - (tag === 0 ? 6 : 7)); const ende = new Date(montag); ende.setDate(ende.getDate() + 7);
  return { von: montag.getTime(), bis: ende.getTime() };
}
/**
 * The week in one sentence, from Sunday evening to Monday noon, reckoned like everywhere (`rechne`: bilanz() of
 * src/lib/buchung.ts with the spools, devices and prices of the workshop). A week in which no print ended has none: the
 * sheet stays as on any other evening.
 */
export function wochenblatt(w: { prints: readonly PrintJob[]; projects: readonly Pick<Project, 'name' | 'archivedAt' | 'deletedAt'>[] }, now: Date, rechne: (prints: PrintJob[]) => Pick<Bilanz, 'prints' | 'failed' | 'cancelled' | 'grams' | 'hours' | 'costEur'> & Partial<Pick<Bilanz, 'ohnePreis'>>): Woche | undefined {
  const z = erzaehlteWoche(now); if (!z) return undefined;
  const darin = (iso?: string) => { const x = ms(iso); return x !== undefined && x >= z.von && x < z.bis && x <= now.getTime(); };
  const b = rechne(w.prints.filter((p) => darin(p.finishedAt))); if (!b.prints) return undefined;
  const h = b.hours >= 10 ? `${zahl.format(b.hours)} h` : dauer(b.hours * 60);
  const satz = [`${wort(b.prints)} ${b.prints === 1 ? 'Druck' : 'Drucke'}`, b.grams > 0 ? gramm(b.grams) : '', b.hours * 60 >= 1 ? h : ''].filter(Boolean).join(', ');
  const fakten = [b.failed ? `${b.failed === 1 ? 'ein Fehldruck' : `${klein(wort(b.failed))} Fehldrucke`}` : '', b.cancelled ? `${b.cancelled === 1 ? 'ein abgebrochener Druck' : `${klein(wort(b.cancelled))} abgebrochene Drucke`}` : ''].filter(Boolean);
  // ("etwa": the sum rests on prices per spool and on the wattage; ten cents are as exact as it gets)
  // (a spool without a price is not in the sum: then it is the least it was)
  if (b.costEur >= 0.1) fakten.push(`${(b.ohnePreis ?? 0) >= 0.5 ? 'mindestens' : 'etwa'} ${fmtEur(Math.round(b.costEur * 10) / 10)}`);
  const zu = w.projects.filter((p) => !p.deletedAt && darin(p.archivedAt)).sort((x, y) => (ms(y.archivedAt) ?? 0) - (ms(x.archivedAt) ?? 0));
  return { satz: `${satz}.`, fakten: fakten.map((x, i) => (i ? x : x.charAt(0).toUpperCase() + x.slice(1))), abgeschlossen: zu.length ? `Fertig: ${zu[0].name}${zu.length > 1 ? ` und ${zahl.format(zu.length - 1)} ${zu.length === 2 ? 'weiteres' : 'weitere'}` : ''}` : undefined };
}
