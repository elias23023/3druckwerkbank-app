/**
 * The bookkeeping behind a print (pure reckoning: no store, no React, the clock is handed in; scripts/buchung-test.mjs).
 * The store (finishPrint, cancelPrint, importJson, resetDemo, archiveProject) and the sheets ask here, so the rules can be
 * checked without a browser.
 */
import type { Device, Milestone, PrintJob, Project, Settings, Spool } from '../types';

const ms = (iso?: string) => { const t = iso ? Date.parse(iso) : NaN; return Number.isFinite(t) ? t : undefined; };
const pos = (n: unknown) => (typeof n === 'number' && Number.isFinite(n) && n > 0 ? n : 0);

/**
 * When a print ended and how long the printer worked, at the moment its result is booked or it is cancelled.
 * The app knows no real end: a print whose estimated time is up ended when the estimate ran out (the result is often booked
 * hours later, the next morning), a print booked or cancelled before that ended now. The printer worked from the start to that
 * end, never longer than the estimate. A print without a start (never happens through the app) ends now and adds no hours.
 */
export function druckEnde(p: Pick<PrintJob, 'startedAt' | 'estimatedMinutes'>, now: number): { finishedAt: string; hours: number } {
  const start = ms(p.startedAt);
  if (start === undefined || start > now) return { finishedAt: new Date(now).toISOString(), hours: 0 };
  const est = Math.max(0, pos(p.estimatedMinutes)) * 60_000;
  const end = Math.min(now, start + est);
  return { finishedAt: new Date(end).toISOString(), hours: (end - start) / 3_600_000 };
}

export type Ausgang = 'erfolg' | 'nacharbeit' | 'fehldruck' | 'abgebrochen';
/**
 * The grams the result sheet proposes: a print that came out used its plan; one that failed or was cancelled used the share
 * of the plan that the elapsed time gives (what the panel of the print world shows as "55 / 120 g").
 */
export function verbrauchVorschlag(p: Pick<PrintJob, 'startedAt' | 'estimatedMinutes' | 'gramsPlanned'>, ausgang: Ausgang | null, now: number): number {
  const plan = pos(p.gramsPlanned);
  if (ausgang !== 'fehldruck' && ausgang !== 'abgebrochen') return plan;
  const start = ms(p.startedAt); if (start === undefined) return 0;
  const share = Math.min(1, Math.max(0, (now - start) / (Math.max(1, pos(p.estimatedMinutes)) * 60_000)));
  return Math.round(plan * share);
}

/** The sentence under the grams field when more is booked than the spool holds (undefined: it fits). */
export function rolleLeerSatz(used: number, sp: Pick<Spool, 'remainingGrams'> | undefined, g: (n: number) => string): string | undefined {
  if (!sp || !(used > pos(sp.remainingGrams))) return undefined;
  return `Auf der Rolle waren nur ${g(pos(sp.remainingGrams))}. Sie gilt danach als leer.`;
}

/**
 * Drafts that outlive an import or an emptied workshop: the spare parts and the guided maintenance of the devices
 * (keys "pflege:…", src/lib/wartungsplan.ts) are not part of the export and belong to this browser. Form drafts go.
 */
export function bleibendeEntwuerfe(drafts: Record<string, unknown> | undefined | null): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  if (drafts && typeof drafts === 'object') for (const [k, v] of Object.entries(drafts)) if (k.startsWith('pflege:')) out[k] = v;
  return out;
}
/** What "Rückgängig" puts back: the drafts the action removed and nobody has written again since. */
export function entwuerfeZurueck(before: Record<string, unknown>, after: Record<string, unknown>, now: Record<string, unknown>): Record<string, unknown> | undefined {
  let out: Record<string, unknown> | undefined;
  for (const k of Object.keys(before)) if (!(k in after) && !(k in now)) (out ??= { ...now })[k] = before[k];
  return out;
}

/** The word for the state of a print in its sheet: a running print whose time is up waits for its result (the print world says the same). */
export function druckStatusWort(p: Pick<PrintJob, 'status' | 'resultDue'>, ergebnis?: string): string {
  if (p.status === 'fertig') return ergebnis || 'fertig';
  if (p.status === 'läuft' && p.resultDue) return 'wartet auf Ergebnis';
  return p.status;
}

// ---- what a project has cost so far ----
export interface Bilanz {
  /** booked prints (came out, needed rework or failed) */ prints: number; failed: number; /** cancelled prints that used filament or the printer's time */ cancelled: number;
  grams: number; /** of it lost to failed and cancelled prints */ gramsLost: number;
  hours: number; materialEur: number; kwh: number; energyEur: number; costEur: number;
}
type BPrint = Pick<PrintJob, 'projectId' | 'printerId' | 'spoolId' | 'status' | 'result' | 'estimatedMinutes' | 'startedAt' | 'finishedAt' | 'gramsUsed'> & Partial<Pick<PrintJob, 'eurPerKg' | 'watts'>>;
/** The hours a booked print took: from start to end where both are known (never more than the estimate), else the estimate. */
export function druckStunden(pr: Pick<PrintJob, 'estimatedMinutes' | 'startedAt' | 'finishedAt' | 'status'>): number {
  const est = pos(pr.estimatedMinutes) / 60, a = ms(pr.startedAt), b = ms(pr.finishedAt);
  if (a !== undefined && b !== undefined && b >= a) return Math.min(est, (b - a) / 3_600_000);
  return pr.status === 'abgebrochen' ? 0 : est;
}
/** Material cost of some grams from a spool (without a price: 25 € per spool, as the report always reckoned). */
export const materialEur = (g: number, sp?: Pick<Spool, 'initialGrams' | 'price'>) => (pos(g) / (pos(sp?.initialGrams) || 1000)) * (sp?.price ?? 25);
/** The same for a print: by its spool; the spool was deleted: by the price per kg the print kept of it (PrintJob.eurPerKg), else the estimate. */
export const druckMaterialEur = (g: number, pr: Pick<PrintJob, 'eurPerKg'>, sp?: Pick<Spool, 'initialGrams' | 'price'>) => (sp || pr.eurPerKg === undefined ? materialEur(g, sp) : (pos(g) / 1000) * pos(pr.eurPerKg));
/** The printer of a print for the energy; it was deleted: the wattage the print kept of it (PrintJob.watts), so that what a project cost does not change afterwards. */
export const druckerVon = (pr: Pick<PrintJob, 'printerId' | 'watts'>, devices: readonly Pick<Device, 'id' | 'wattage'>[]): Pick<Device, 'wattage'> | undefined => devices.find((x) => x.id === pr.printerId) ?? (pr.watts !== undefined ? { wattage: pr.watts } : undefined);
/** Energy of some hours at a printer: its own wattage, else the one of the settings. */
export const druckKwh = (hours: number, dev: Pick<Device, 'wattage'> | undefined, settings: Pick<Settings, 'printerWatts'>) => (pos(hours) * (pos(dev?.wattage) || pos(settings.printerWatts))) / 1000;

export function bilanz(prints: readonly BPrint[], spools: readonly Pick<Spool, 'id' | 'initialGrams' | 'price'>[], devices: readonly Pick<Device, 'id' | 'wattage'>[], settings: Pick<Settings, 'printerWatts' | 'pricePerKwh'>): Bilanz {
  const b: Bilanz = { prints: 0, failed: 0, cancelled: 0, grams: 0, gramsLost: 0, hours: 0, materialEur: 0, kwh: 0, energyEur: 0, costEur: 0 };
  for (const pr of prints) {
    const g = pos(pr.gramsUsed), h = druckStunden(pr);
    // (cancelled after two hours with „0 g“ typed in: the printer ran all the same, its hours and its power count; only a print that never started counts nothing)
    const done = pr.status === 'fertig', gone = pr.status === 'abgebrochen' && (g > 0 || h * 60 >= 1);
    if (!done && !gone) continue;
    if (done) { b.prints += 1; if (pr.result === 'fehldruck') b.failed += 1; } else b.cancelled += 1;
    b.grams += g; if (gone || pr.result === 'fehldruck') b.gramsLost += g;
    b.hours += h;
    b.materialEur += druckMaterialEur(g, pr, spools.find((x) => x.id === pr.spoolId));
    b.kwh += druckKwh(h, druckerVon(pr, devices), settings);
  }
  b.energyEur = b.kwh * pos(settings.pricePerKwh);
  b.costEur = Math.round((b.materialEur + b.energyEur) * 100) / 100;
  return b;
}
/** The reckoning of one project. */
export function projektbilanz(pid: string, prints: readonly BPrint[], spools: readonly Pick<Spool, 'id' | 'initialGrams' | 'price'>[], devices: readonly Pick<Device, 'id' | 'wattage'>[], settings: Pick<Settings, 'printerWatts' | 'pricePerKwh'>): Bilanz {
  return bilanz(prints.filter((pr) => pr.projectId === pid), spools, devices, settings);
}
/** "3 Drucke · 543 g · 12 h · ≈ 11,51 € · 1 Fehldruck (260 g)"; undefined while nothing is booked. The formatters are handed in (src/lib/format.ts). */
export function bilanzZeile(b: Bilanz, f: { grams: (n: number) => string; eur: (n: number) => string; hours: (n: number) => string }): string | undefined {
  if (b.prints + b.cancelled === 0) return undefined;
  const parts = [b.prints === 1 ? '1 Druck' : `${b.prints} Drucke`, f.grams(b.grams), f.hours(b.hours), `≈ ${f.eur(b.costEur)}`];
  const lost = [b.failed ? (b.failed === 1 ? '1 Fehldruck' : `${b.failed} Fehldrucke`) : '', b.cancelled ? (b.cancelled === 1 ? '1 Abbruch' : `${b.cancelled} Abbrüche`) : ''].filter(Boolean).join(', ');
  if (lost) parts.push(b.gramsLost > 0 ? `${lost} (${f.grams(b.gramsLost)})` : lost);
  return parts.join(' · ');
}

// ---- the project moves with its prints: only offered, never done by itself ----
const STATIONEN: Project['stage'][] = ['Idee', 'Konstruktion', 'Planung', 'Vorbereitung', 'Druck', 'Nacharbeit', 'Qualität', 'Abgeschlossen'];
export type Fortschritt = { art: 'meilenstein'; milestoneId: string; titel: string; satz: string; knopf: string } | { art: 'station'; stage: Project['stage']; satz: string; knopf: string };
/** After a booked result that came out: the first open milestone that names this kind of print. */
export function meilensteinNachDruck(p: Pick<Project, 'milestones' | 'archivedAt'>, kind: PrintJob['kind'], result: PrintJob['result']): Fortschritt | undefined {
  if (p.archivedAt || (result !== 'erfolg' && result !== 'nacharbeit')) return undefined;
  const open = [...p.milestones].sort((a, b) => a.order - b.order).filter((m: Milestone) => !m.done && !m.skipped);
  // (a milestone from a damaged backup may come without a title: it fits nothing, the booking must not throw)
  const fits = (m: Milestone) => { const t = (typeof m.title === 'string' ? m.title : '').toLowerCase(); return kind === 'test' ? /test|probe|prototyp/.test(t) : !/test|probe|prototyp/.test(t) && /final|druck|serie/.test(t); };
  const m = open.find(fits); if (!m) return undefined;
  return { art: 'meilenstein', milestoneId: m.id, titel: m.title, satz: `Meilenstein „${m.title}“ erreicht?`, knopf: 'Abhaken' };
}
/** At the start of a print of a project that stands before "Druck": offer the station. */
export function stationBeimStart(p: Pick<Project, 'stage' | 'archivedAt'>): Fortschritt | undefined {
  if (p.archivedAt) return undefined;
  const i = STATIONEN.indexOf(p.stage); if (i < 0 || i >= STATIONEN.indexOf('Druck')) return undefined;
  return { art: 'station', stage: 'Druck', satz: `Das Projekt steht noch auf „${p.stage}“.`, knopf: 'Station auf Druck stellen' };
}

// ---- a print planned again ----
type VPrint = Pick<PrintJob, 'name' | 'kind' | 'printerId' | 'versionId' | 'spoolId' | 'estimatedMinutes' | 'gramsPlanned'>;
/**
 * The fields of a print that is planned again after a failed or cancelled one: everything as it was; if its spool no longer
 * holds the grams, another spool of the same material that does (free = remaining − reserved): of the same colour if there is one.
 */
export function nochmal(v: VPrint, spools: readonly (Pick<Spool, 'id' | 'material' | 'remainingGrams' | 'reservedGrams'> & Partial<Pick<Spool, 'emptiedAt' | 'colorHex'>>)[], printerIds: readonly string[]): { name: string; kind: PrintJob['kind']; printerId?: string; versionId?: string; spoolId?: string; minutes: number; grams: number } {
  const frei = (s: Pick<Spool, 'remainingGrams' | 'reservedGrams'>) => Math.max(0, pos(s.remainingGrams) - pos(s.reservedGrams));
  const g = pos(v.gramsPlanned), old = spools.find((s) => s.id === v.spoolId);
  // (a spool put away as used up is never picked: neither the old one while another holds the grams, nor another one in its place)
  const andere = old ? spools.filter((s) => s.id !== old.id && !s.emptiedAt && s.material === old.material && frei(s) >= g) : [], farbe = (s?: { colorHex?: string }) => (s?.colorHex ?? '').trim().toLowerCase();
  const sp = old && !old.emptiedAt && frei(old) >= g ? old : andere.find((s) => farbe(s) === farbe(old)) ?? andere[0] ?? old;
  return { name: v.name, kind: v.kind, printerId: printerIds.includes(v.printerId) ? v.printerId : undefined, versionId: v.versionId, spoolId: sp?.id, minutes: Math.max(1, Math.round(pos(v.estimatedMinutes)) || 1), grams: Math.round(g) };
}
