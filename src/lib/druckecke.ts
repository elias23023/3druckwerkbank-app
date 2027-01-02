import type { Device, MaintenanceItem, PrintJob, Project, Spool, Task } from '../types';
import { WARTUNG_UEBER } from './druckplan';
import { fmtGrams, fmtNum, fmtTime, fold, mehr, relTime } from './format';
import { FAST_LEER_G, kurzeDauer, ueberfaellig, type Lauf } from './tagwerk';
import { freiGramm, restWort } from './rollensuche';
import type { Platz } from './werkbank';

/**
 * What the world 3D-Druck says beside its bench (src/worlds/Druck.tsx): the sentence in its title, the point of maintenance on the
 * tile of its printer, the dryer beside the printers, the inbox as one line. Pure reckoning, no store and no React:
 * scripts/druckecke-test.mjs. One rule stands behind all of it: every fact has ONE place in this world.
 */
const TAG = 86400_000;
const ZAHL = ['Keiner', 'Einer', 'Zwei', 'Drei', 'Vier', 'Fünf', 'Sechs', 'Sieben', 'Acht'];
const wort = (n: number) => ZAHL[n] ?? String(n);
const tagUhr = (at: number, now: number) => { const d = new Date(at); return `${d.toDateString() === new Date(now).toDateString() ? '' : `${d.toLocaleDateString('de-AT', { weekday: 'short' }).replace('.', '')} `}${fmtTime(d)}`; };

/** The line under the title: what the printers do right now. "Einer druckt bis 12:59, einer ist frei." A result that waits comes first. */
export function druckerSatz(devices: readonly Device[], prints: readonly PrintJob[], laeufe: readonly Lauf[], now: number): string {
  const drucker = devices.filter((d) => d.kind === 'drucker');
  if (!drucker.length) return laeufe.length ? 'Ein Drucker meldet sich aus der Cloud.' : 'Hier steht bald dein erster Drucker.';
  const wartet = new Set(prints.filter((p) => p.status === 'läuft' && p.resultDue && !laeufe.some((l) => l.printerId === p.printerId)).map((p) => p.printerId));
  const am = drucker.filter((d) => !wartet.has(d.id) && laeufe.some((l) => l.printerId === d.id)), ruht = drucker.filter((d) => !wartet.has(d.id) && !am.includes(d));
  const enden = laeufe.filter((l) => am.some((d) => d.id === l.printerId) && l.ende !== undefined).map((l) => l.ende as number);
  const bis = enden.length === am.length && enden.length ? ` bis ${tagUhr(Math.max(...enden), now)}` : '';
  const fehlt = ruht.filter((d) => d.status === 'offline' || d.status === 'wartung').length, frei = ruht.length - fehlt;
  if (drucker.length === 1) return wartet.size ? `${drucker[0].name} ist fertig, das Ergebnis fehlt noch.` : am.length ? `${drucker[0].name} druckt${bis}.` : fehlt ? `${drucker[0].name} ist gerade nicht bereit.` : `${drucker[0].name} ist frei.`;
  const teile = [
    wartet.size ? `${wort(wartet.size)} ${wartet.size === 1 ? 'wartet' : 'warten'} auf das Ergebnis` : '',
    am.length ? `${wort(am.length)} ${am.length === 1 ? 'druckt' : 'drucken'}${bis}` : '',
    frei ? `${wort(frei)} ${frei === 1 ? 'ist' : 'sind'} frei` : '',
    fehlt ? `${wort(fehlt)} ${fehlt === 1 ? 'ist' : 'sind'} nicht bereit` : '',
  ].filter(Boolean);
  if (frei === drucker.length) return frei === 2 ? 'Beide sind frei.' : `Alle ${frei} sind frei.`;
  return teile.map((t, i) => (i ? t[0].toLowerCase() + t.slice(1) : t)).join(', ') + '.';
}

/** The next point of a device that is overdue or due within a week, and how many more wait like it. Later ones stay in the device's own list. */
export interface Pflegezeile { m: MaintenanceItem; ueber: boolean; wann: string; weitere: number }
export function pflegezeile(d: Pick<Device, 'maintenance'>, now: number): Pflegezeile | undefined {
  const da = d.maintenance.filter((m) => !m.done && Date.parse(m.due) < now + 7 * TAG).sort((a, b) => Date.parse(a.due) - Date.parse(b.due));
  const m = da[0]; if (!m) return undefined;
  const ueber = ueberfaellig(m, now);
  return { m, ueber, wann: ueber ? 'überfällig' : relTime(m.due, now), weitere: da.length - 1 };
}

/** The tile of a printer whose overdue point stands as a line of its own on it: the line about now does not say it a second time,
 *  it says how long the next print takes (or which printer this is). The start keeps its plain button. */
export function ohneWartung(p: Platz, pflege: Pflegezeile | undefined, d: Pick<Device, 'model' | 'nozzle'> | undefined, job: Pick<PrintJob, 'estimatedMinutes'> | undefined): Platz {
  if (p.stand !== WARTUNG_UEBER || !pflege) return p;
  return { ...p, warn: false, stand: job ? `dauert ${kurzeDauer(job.estimatedMinutes)}` : [d?.model, d?.nozzle].filter(Boolean).join(' · ') };
}

/** The dryer beside the printers: which spool, until when, how far. Several spools dry together: the one that is ready first speaks. */
export interface Trocknerplatz { id: string; name: string; was: string; stand: string; warn: boolean; pct?: number; wort?: string; ton: 'lauf' | 'faellig' | 'ruhe'; spoolId?: string }
export function trocknerplatz(d: Pick<Device, 'id' | 'name' | 'status'>, laeuft: Iterable<Pick<Task, 'deviceId' | 'spoolId' | 'due' | 'createdAt'>>, spools: readonly Pick<Spool, 'id' | 'label'>[], erster: boolean, now: number): Trocknerplatz {
  const ende = (t: Pick<Task, 'due'>) => (t.due ? Date.parse(t.due) : NaN);
  const hier = [...laeuft].filter((t) => (t.deviceId ? t.deviceId === d.id : erster)).sort((a, b) => (ende(a) || Infinity) - (ende(b) || Infinity));
  const t = hier[0], kopf = { id: d.id, name: d.name };
  if (!t) return { ...kopf, was: 'Nichts drin', stand: d.status === 'offline' ? 'offline' : 'bereit zum Trocknen', warn: false, ton: 'ruhe', wort: 'frei' };
  const rolle = spools.find((s) => s.id === t.spoolId)?.label ?? 'Rolle', was = hier.length > 1 ? `${rolle} + ${hier.length - 1}` : rolle;
  const e = ende(t), von = Date.parse(t.createdAt);
  if (!Number.isFinite(e)) return { ...kopf, was, stand: 'trocknet', warn: false, ton: 'ruhe', wort: 'läuft', spoolId: t.spoolId };
  if (e <= now) return { ...kopf, was, stand: 'trocken, herausnehmen', warn: true, ton: 'faellig', pct: 100, wort: 'fertig', spoolId: t.spoolId };
  // (a drying without a day it began, from a damaged backup: how far it is nobody knows, "NaN %" says nothing)
  return { ...kopf, was, stand: `trocknet bis ${tagUhr(e, now)}`, warn: false, ton: 'lauf', ...(Number.isFinite(von) ? {} : { wort: 'läuft' }), pct: !Number.isFinite(von) ? undefined : Math.round(Math.min(1, Math.max(0, (now - von) / Math.max(1, e - von))) * 100), spoolId: t.spoolId };
}

/** The open drying of a spool: the one „Herausgenommen“ ticks at its dryer, on both shells. No spool, none. */
export const offeneTrocknung = <T extends Pick<Task, 'kind' | 'spoolId' | 'done' | 'skipped'>>(tasks: readonly T[], spoolId: string | undefined): T | undefined =>
  (spoolId ? tasks.find((t) => t.kind === 'trocknung' && !t.done && !t.skipped && t.spoolId === spoolId) : undefined);

/** The filament of the print on the chosen printer: "612 g von 1,20 kg" while it runs (`anteil`: how far, 0 to 1), "120 g" while it
 *  waits. A print without planned grams says nothing: the app names no weight it does not know. */
export function verbrauchWort(plan: number, anteil?: number): string {
  if (!(plan > 0)) return '';
  return anteil === undefined ? fmtGrams(plan) : `${fmtGrams(plan * Math.min(1, Math.max(0, anteil || 0)))} von ${fmtGrams(plan)}`;
}
/** Estimated energy as words: "≈ 0,24 kWh". The number comes from `druckKwh` (src/lib/buchung.ts), never from a view. Nothing to name: ''. */
export const stromWort = (kwh: number, stellen = 2): string => (kwh >= 0.005 ? `≈ ${fmtNum(kwh, stellen)} kWh` : '');

/** The inbox: prints that came from outside (a file, the list of the Bambu cloud) and belong to no project yet. A print the person
 *  entered without a project is no question and does not stand here. */
export function eingang(prints: readonly PrintJob[]) {
  const da = prints.filter((p) => p.imported && !p.projectId);
  return { neu: da.filter((p) => !p.ignored), ignoriert: da.filter((p) => p.ignored), zugeordnet: prints.filter((p) => p.projectId && p.imported === false) };
}
/** "1 Druck ohne Projekt", or nothing when nobody is asked anything. */
export const eingangszeile = (prints: readonly PrintJob[]): string | undefined => { const n = eingang(prints).neu.length; return n ? `${mehr(n, 'Druck', 'Drucke')} ohne Projekt` : undefined; };

/** Projects a print without a project may belong to, by the words of its name; at most three, the likeliest first. */
export function passendeProjekte(p: Pick<PrintJob, 'name' | 'printerId'>, projects: readonly Project[], prints: readonly PrintJob[]): Project[] {
  const toks = fold(p.name).split(/[^a-z0-9]+/).filter((t) => t.length > 2);
  return projects.map((x) => { const hay = fold(`${x.name} ${x.tags.join(' ')} ${x.description}`), hits = toks.filter((t) => hay.includes(t)).length; return { x, score: hits + (prints.some((o) => o.projectId === x.id && o.printerId === p.printerId) ? .5 : 0) }; })
    .filter((r) => r.score > 0).sort((a, b) => b.score - a.score).slice(0, 3).map((r) => r.x);
}

/** One slot of an AMS as the field draws it (src/ui/AmsFeld.tsx): the spool that sits in it, with its colour and its fill. */
export interface Fachbild {
  key: string; /** "1" on the edge of the housing, "A1" where several units stand together, "außen" */ nr: string;
  leer: boolean; name: string; /** "640 g", "250 g frei" where prints hold some of it back, "64 %" where the weight is unknown */ rest: string; warm?: boolean;
  /** how the spool is drawn */ stand: { initialGrams: number; remainingGrams: number; colorHex: string };
  /** the running print takes its filament from here */ aktiv: boolean; spoolId?: string; index: number;
}
/** The slots of an AMS the person fills by hand (Device.slots). `druckt`: the spool (or the several ones) of the print that runs on its printer. */
export function faecherVonHand(ams: Pick<Device, 'id' | 'slots'>, spools: readonly Pick<Spool, 'id' | 'label' | 'initialGrams' | 'remainingGrams' | 'reservedGrams' | 'colorHex'>[], druckt?: string | readonly string[]): Fachbild[] {
  return (ams.slots ?? []).map((sl): Fachbild => {
    const sp = spools.find((x) => x.id === sl.spoolId), g = sp ? Math.max(0, sp.remainingGrams) : 0;
    return { key: `${ams.id}-${sl.index}`, nr: String(sl.index), index: sl.index, leer: !sp, name: sp?.label ?? 'leer', rest: sp ? restWort(sp, fmtGrams) : '', warm: !!sp && freiGramm(sp) < FAST_LEER_G, aktiv: !!sp && (typeof druckt === 'string' ? sp.id === druckt : !!druckt?.includes(sp.id)), spoolId: sp?.id,
      stand: { initialGrams: sp?.initialGrams ?? 1000, remainingGrams: g, colorHex: sp?.colorHex ?? '' } };
  });
}
