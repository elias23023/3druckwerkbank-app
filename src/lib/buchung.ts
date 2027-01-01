/**
 * The bookkeeping behind a print (pure reckoning: no store, no React, the clock is handed in; scripts/buchung-test.mjs).
 * The store (finishPrint, cancelPrint, importJson, resetDemo, archiveProject) and the sheets ask here, so the rules can be
 * checked without a browser.
 */
import type { Device, Milestone, PrintJob, PrintPart, Project, Settings, Spool } from '../types';
import { jeTeil, teileVon } from './druckteile.ts';
import { anteil, type Ausgang } from './druckbuchung.ts';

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

export type { Ausgang } from './druckbuchung.ts';
/**
 * The grams the result sheet proposes, one number per part of the print (`teileVon`, src/lib/druckteile.ts; a print with one spool
 * has one): a print that came out used its plan; one that failed or was cancelled used the share of the plan that the elapsed time
 * gives (what the panel of the print world shows as "55 / 120 g"). A spool that was taken out keeps what was said then.
 */
export function verbrauchTeile(p: Pick<PrintJob, 'startedAt' | 'estimatedMinutes' | 'gramsPlanned'> & Partial<Pick<PrintJob, 'spoolId' | 'parts'>>, ausgang: Ausgang | null, now: number): number[] {
  return teileVon(p).map((x) => (x.until || (ausgang !== 'fehldruck' && ausgang !== 'abgebrochen') ? pos(x.grams) : Math.round(pos(x.grams) * anteil(p, x, now))));
}

/**
 * A good result long before the time is up: most likely the START was entered too late (or not at all until now), not the print
 * fast. Then the sheet asks "Druckzeit 2 h übernehmen?" and hands the answer to finishPrint as `minutes`. `minuten`: the plan;
 * undefined: nothing to ask. A failed print ends early by nature and is never asked about.
 */
export function druckzeitFrage(p: Pick<PrintJob, 'startedAt' | 'estimatedMinutes' | 'status'>, ausgang: Ausgang | null, now: number): { minuten: number; vergangen: number } | undefined {
  const start = ms(p.startedAt), plan = Math.round(pos(p.estimatedMinutes)); if (p.status !== 'läuft' || (ausgang !== 'erfolg' && ausgang !== 'nacharbeit') || start === undefined || plan < 10) return undefined;
  const vergangen = Math.max(0, (now - start) / 60_000); return vergangen < plan / 4 ? { minuten: plan, vergangen: Math.round(vergangen) } : undefined;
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

// ---- what a project has cost so far ----
export interface Bilanz {
  /** booked prints (came out, needed rework or failed) */ prints: number; failed: number; /** cancelled prints that used filament or the printer's time */ cancelled: number;
  grams: number; /** of it lost to failed and cancelled prints */ gramsLost: number;
  hours: number; materialEur: number; kwh: number; energyEur: number; costEur: number;
  /** grams of spools without a price: they are in `grams` and not in the money */ ohnePreis: number;
}
type BPrint = Pick<PrintJob, 'projectId' | 'printerId' | 'spoolId' | 'status' | 'result' | 'estimatedMinutes' | 'startedAt' | 'finishedAt' | 'gramsUsed'> & Partial<Pick<PrintJob, 'eurPerKg' | 'watts' | 'gramsPlanned' | 'parts'>>;
/** The hours a booked print took: from start to end where both are known (never more than the estimate), else the estimate. */
export function druckStunden(pr: Pick<PrintJob, 'estimatedMinutes' | 'startedAt' | 'finishedAt' | 'status'>): number {
  const est = pos(pr.estimatedMinutes) / 60, a = ms(pr.startedAt), b = ms(pr.finishedAt);
  if (a !== undefined && b !== undefined && b >= a) return Math.min(est, (b - a) / 3_600_000);
  return pr.status === 'abgebrochen' ? 0 : est;
}
/** Material cost of some grams from a spool. Without a price there is none: the app names no sum it does not know (`ohnePreis` says how much is missing). */
export const materialEur = (g: number, sp?: Pick<Spool, 'initialGrams' | 'price'>) => (pos(g) / (pos(sp?.initialGrams) || 1000)) * pos(sp?.price);
/** Is there a price for this filament: at its spool, or (the spool was deleted) kept by the print? */
export const hatPreis = (pr: Pick<PrintJob, 'eurPerKg'>, sp?: Pick<Spool, 'price'>): boolean => (sp ? sp.price : pr.eurPerKg) !== undefined;
/** The same for a print: by its spool; the spool was deleted: by the price per kg the print kept of it (PrintJob.eurPerKg). */
export const druckMaterialEur = (g: number, pr: Pick<PrintJob, 'eurPerKg'>, sp?: Pick<Spool, 'initialGrams' | 'price'>) => (sp || pr.eurPerKg === undefined ? materialEur(g, sp) : (pos(g) / 1000) * pos(pr.eurPerKg));
/** What the filament of a whole print cost, every spool by its own price. */
export const materialVonDruck = (pr: Partial<Pick<PrintJob, 'gramsUsed' | 'gramsPlanned' | 'spoolId' | 'parts' | 'material' | 'eurPerKg'>>, spools: readonly Pick<Spool, 'id' | 'initialGrams' | 'price'>[]): number => jeTeil(pr).reduce((n, x) => n + druckMaterialEur(pos(x.gramsUsed), x, spools.find((s) => s.id === x.spoolId)), 0);
/** The printer of a print for the energy; it was deleted: the wattage the print kept of it (PrintJob.watts), so that what a project cost does not change afterwards. */
export const druckerVon = (pr: Pick<PrintJob, 'printerId' | 'watts'>, devices: readonly Pick<Device, 'id' | 'wattage'>[]): Pick<Device, 'wattage'> | undefined => devices.find((x) => x.id === pr.printerId) ?? (pr.watts !== undefined ? { wattage: pr.watts } : undefined);
/** Energy of some hours at a printer: its own wattage, else the one of the settings. */
export const druckKwh = (hours: number, dev: Pick<Device, 'wattage'> | undefined, settings: Pick<Settings, 'printerWatts'>) => (pos(hours) * (pos(dev?.wattage) || pos(settings.printerWatts))) / 1000;

export function bilanz(prints: readonly BPrint[], spools: readonly Pick<Spool, 'id' | 'initialGrams' | 'price'>[], devices: readonly Pick<Device, 'id' | 'wattage'>[], settings: Pick<Settings, 'printerWatts' | 'pricePerKwh'>): Bilanz {
  const b: Bilanz = { prints: 0, failed: 0, cancelled: 0, grams: 0, gramsLost: 0, hours: 0, materialEur: 0, kwh: 0, energyEur: 0, costEur: 0, ohnePreis: 0 };
  for (const pr of prints) {
    const g = pos(pr.gramsUsed), h = druckStunden(pr);
    // (cancelled after two hours with „0 g“ typed in: the printer ran all the same, its hours and its power count; only a print that never started counts nothing)
    const done = pr.status === 'fertig', gone = pr.status === 'abgebrochen' && (g > 0 || h * 60 >= 1);
    if (!done && !gone) continue;
    if (done) { b.prints += 1; if (pr.result === 'fehldruck') b.failed += 1; } else b.cancelled += 1;
    b.grams += g; if (gone || pr.result === 'fehldruck') b.gramsLost += g;
    b.hours += h;
    b.materialEur += materialVonDruck(pr, spools); b.ohnePreis += jeTeil(pr).reduce((n, x) => n + (hatPreis(x, spools.find((s) => s.id === x.spoolId)) ? 0 : pos(x.gramsUsed)), 0);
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
/** "≈ € 11,51", and what is not in it: "≈ € 11,51, dazu 50 g ohne Preis". Says what the sum leaves out instead of guessing a price. */
export const kostenWort = (b: Pick<Bilanz, 'costEur' | 'ohnePreis'>, f: { grams: (n: number) => string; eur: (n: number) => string }): string => `≈ ${f.eur(b.costEur)}${b.ohnePreis >= 0.5 ? `, dazu ${f.grams(b.ohnePreis)} ohne Preis` : ''}`;
/** "3 Drucke · 543 g · 12 h · ≈ 11,51 € · 1 Fehldruck (260 g)"; undefined while nothing is booked. The formatters are handed in (src/lib/format.ts). */
export function bilanzZeile(b: Bilanz, f: { grams: (n: number) => string; eur: (n: number) => string; hours: (n: number) => string }): string | undefined {
  if (b.prints + b.cancelled === 0) return undefined;
  const parts = [b.prints === 1 ? '1 Druck' : `${b.prints} Drucke`, f.grams(b.grams), f.hours(b.hours), kostenWort(b, f)];
  const lost = [b.failed ? (b.failed === 1 ? '1 Fehldruck' : `${b.failed} Fehldrucke`) : '', b.cancelled ? `${b.cancelled} abgebrochen` : ''].filter(Boolean).join(', ');
  if (lost) parts.push(b.gramsLost > 0 ? `${lost} (${f.grams(b.gramsLost)})` : lost);
  return parts.join(' · ');
}

// ---- the project moves with its prints: inside the start or the booking itself, so one "Rückgängig" takes both back ----
const STATIONEN: Project['stage'][] = ['Idee', 'Konstruktion', 'Planung', 'Vorbereitung', 'Druck', 'Nacharbeit', 'Qualität', 'Abgeschlossen'];
const steht = (p: Pick<Project, 'archivedAt'> & Partial<Pick<Project, 'deletedAt'>>) => !!p.archivedAt || !!p.deletedAt;
type Schrittfolge = Pick<Project, 'milestones' | 'archivedAt'> & Partial<Pick<Project, 'deletedAt'>>;
/** After a booked result that came out: the first open milestone that names this kind of print. */
export function meilensteinNachDruck(p: Schrittfolge, kind: PrintJob['kind'], result: PrintJob['result']): Milestone | undefined {
  if (steht(p) || (result !== 'erfolg' && result !== 'nacharbeit')) return undefined;
  const open = [...p.milestones].sort((a, b) => a.order - b.order).filter((m: Milestone) => !m.done && !m.skipped);
  // (a milestone from a damaged backup may come without a title: it fits nothing, the booking must not throw)
  const fits = (m: Milestone) => { const t = (typeof m.title === 'string' ? m.title : '').toLowerCase(); return kind === 'test' ? /test|probe|prototyp/.test(t) : !/test|probe|prototyp/.test(t) && /final|druck|serie/.test(t); };
  return open.find(fits);
}
/** What a print moves in its project: a station (only ever forward) and the milestones that are reached with it. */
export interface Bewegung { stage?: Project['stage']; meilensteine: Milestone[] }
/** At the start of a print: a project that stands before "Druck" stands on "Druck". */
export function bewegungBeimStart(p: Pick<Project, 'stage' | 'archivedAt'> & Partial<Pick<Project, 'deletedAt'>>): Bewegung {
  const i = STATIONEN.indexOf(p.stage); return { stage: !steht(p) && i >= 0 && i < STATIONEN.indexOf('Druck') ? 'Druck' : undefined, meilensteine: [] };
}
/**
 * At a booked result: the milestone of this print is reached, and so are the open ones before it (nobody prints a part that was
 * not drawn). A good FINAL print with nothing else of the project in the queue leads on to "Qualität", one with rework to
 * "Nacharbeit"; a test print stays on "Druck". A failed or cancelled print moves nothing but was printed: "Druck". `prints`: all of them.
 */
export function bewegungNachDruck(p: Pick<Project, 'id' | 'stage'> & Schrittfolge, pr: Pick<PrintJob, 'id' | 'kind' | 'result'>, prints: readonly Pick<PrintJob, 'id' | 'projectId' | 'status'>[]): Bewegung {
  const start = bewegungBeimStart(p), m = meilensteinNachDruck(p, pr.kind, pr.result); if (steht(p)) return start;
  const meilensteine = m ? [...p.milestones].sort((a, b) => a.order - b.order).filter((x, i, l) => !x.done && !x.skipped && i <= l.indexOf(m)) : [];
  const offen = prints.some((x) => x.id !== pr.id && x.projectId === p.id && (x.status === 'wartend' || x.status === 'läuft' || x.status === 'geplant'));
  const zu: Project['stage'] | undefined = pr.kind === 'final' && !offen ? (pr.result === 'erfolg' ? 'Qualität' : pr.result === 'nacharbeit' ? 'Nacharbeit' : undefined) : undefined;
  return { stage: zu && STATIONEN.indexOf(p.stage) >= 0 && STATIONEN.indexOf(zu) > STATIONEN.indexOf(p.stage) ? zu : start.stage, meilensteine };
}

/**
 * What goes back in the project when a booked print is removed or turns out to have failed: what it alone moved (PrintJob.moved).
 * Another good print of the same kind has reached the same milestones, and the station that goes with a good final print; any other
 * print that began keeps the project on "Druck". What stays belongs to that other print from now on (`erbe`).
 */
export function zurueckNach(pr: PrintJob, prints: readonly PrintJob[]): { zurueck?: NonNullable<PrintJob['moved']>; erbe?: PrintJob } | undefined {
  const m = pr.moved; if (!pr.projectId || !m) return undefined;
  const andere = prints.filter((x) => x.id !== pr.id && x.projectId === pr.projectId), wert = (s?: Project['stage']) => (s ? STATIONEN.indexOf(s) : -1), DRUCK = STATIONEN.indexOf('Druck');
  const gut = andere.find((x) => x.status === 'fertig' && (x.result === 'erfolg' || x.result === 'nacharbeit') && x.kind === pr.kind), begann = andere.find((x) => x.status === 'läuft' || (x.status !== 'wartend' && x.status !== 'geplant' && !!x.startedAt));
  const bleibt = m.to !== undefined && (wert(m.to) > DRUCK ? !!gut : !!begann), auf = !bleibt && begann && wert(m.to) > DRUCK && wert(m.from) < DRUCK ? 'Druck' as const : m.from;
  const erbt: PrintJob['moved'] = { ...(bleibt ? { from: m.from, to: m.to } : auf !== m.from ? { from: m.from, to: auf } : {}), ...(gut && m.milestones?.length ? { milestones: m.milestones } : {}) }, an = gut ?? begann;
  const zurueck = { ...(bleibt || !m.from ? {} : { from: auf, to: m.to }), ...(!gut && m.milestones?.length ? { milestones: m.milestones } : {}) };
  // (the other one went on from there: its own first step then begins where this print found the project)
  const am = an?.moved, erbe = an && (erbt.from || erbt.milestones) ? { ...an, moved: { ...am, ...(erbt.from ? { from: erbt.from, to: am?.to ?? erbt.to } : {}), ...(erbt.milestones ? { milestones: [...new Set([...(am?.milestones ?? []), ...erbt.milestones])] } : {}) } } : undefined;
  return { ...(zurueck.from || zurueck.milestones ? { zurueck } : {}), ...(erbe ? { erbe } : {}) };
}

// ---- the line of a print in the history of its project ----
/** `finishPrint`, `cancelPrint` and the correction write it, the diary (src/lib/projekttagebuch.ts) finds the print by it: title, grams and the end of the print. */
/** Lines stored until 12/2026 say "Druck Fehldruck: …": read and compared, they are the line of today. */
export const zeilentitel = (title: string): string => (title.startsWith('Druck Fehldruck: ') ? title.slice(6) : title);
export function verlaufszeile(p: Pick<PrintJob, 'name' | 'status' | 'result' | 'gramsUsed'>): { type: 'druck' | 'fehler'; title: string; detail: string } {
  if (p.status === 'abgebrochen') return { type: 'druck', title: `Druck abgebrochen: ${p.name}`, detail: pos(p.gramsUsed) ? `${p.gramsUsed} g verbraucht` : 'kein Material gebucht' };
  return { type: p.result === 'fehldruck' ? 'fehler' : 'druck', title: `${p.result === 'fehldruck' ? 'Fehldruck' : p.result === 'nacharbeit' ? 'Druck mit Nacharbeit' : 'Druck erfolgreich'}: ${p.name}`, detail: `${p.gramsUsed} g verbraucht` };
}
/** The task a result leaves behind; undefined: none. A failed print whose reason was named needs no "Ursache prüfen". */
export function aufgabeNachDruck(p: Pick<PrintJob, 'name' | 'status' | 'result'> & Partial<Pick<PrintJob, 'reasons'>>): { title: string; kind: 'nacharbeit' | 'allgemein' } | undefined {
  return p.status === 'abgebrochen' ? undefined : p.result === 'nacharbeit' ? { title: `Nacharbeit: ${p.name}`, kind: 'nacharbeit' } : p.result === 'fehldruck' && !p.reasons?.length ? { title: `Ursache prüfen: ${p.name}`, kind: 'allgemein' } : undefined;
}

// ---- a print planned again ----
type VPrint = Pick<PrintJob, 'name' | 'kind' | 'printerId' | 'versionId' | 'spoolId' | 'estimatedMinutes' | 'gramsPlanned'> & Partial<Pick<PrintJob, 'parts' | 'material'>>;
type NSpool = Pick<Spool, 'id' | 'material' | 'remainingGrams' | 'reservedGrams'> & Partial<Pick<Spool, 'emptiedAt' | 'colorHex' | 'label'>>;
/** The start of a print form. `parts`: only for a print with several spools. `hinweis`: why the spool is not as it was, or that it does not hold enough (one sentence per spool); it has to be shown. */
export interface Druckvorlage { name: string; kind: PrintJob['kind']; printerId?: string; versionId?: string; spoolId?: string; minutes: number; grams: number; parts?: { spoolId?: string; grams: number }[]; hinweis?: string }
/** The parts of a print as one would plan them today: a spool that was changed under way is no second colour, its grams go to the one that followed. */
function geplanteTeile(v: VPrint): PrintPart[] {
  const l = teileVon(v).map((x) => ({ ...x })); for (let i = 0; i < l.length - 1; i += 1) if (l[i].until && l[i + 1].since === l[i].until) { l[i + 1].grams = pos(l[i + 1].grams) + pos(l[i].grams); l[i].grams = 0; }
  const out: PrintPart[] = []; for (const x of l) { if (!pos(x.grams) && l.length > 1) continue; const da = x.spoolId ? out.find((y) => y.spoolId === x.spoolId) : undefined; if (da) da.grams += pos(x.grams); else out.push({ spoolId: x.spoolId, grams: pos(x.grams), material: x.material }); }
  return out.length ? out : [{ spoolId: v.spoolId, grams: 0 }];
}
/**
 * The fields of a print that is planned again after a failed or cancelled one: everything as it was, above all the COLOUR. Where a
 * spool no longer holds the grams (free = remaining − reserved), another one of the same material and colour that does takes its
 * place, and `hinweis` says so. Another colour is never put in: the part would come out wrong for anybody who trusts the form. Then
 * the old spool stays and `hinweis` says what is missing.
 */
export function nochmal(v: VPrint, spools: readonly NSpool[], printerIds: readonly string[]): Druckvorlage {
  const frei = (s: NSpool) => Math.max(0, pos(s.remainingGrams) - pos(s.reservedGrams)), farbe = (s?: NSpool) => (s?.colorHex ?? '').trim().toLowerCase(), name = (s: NSpool) => (s.label ? `„${s.label}“` : 'Die Rolle'), g = (n: number) => `${Math.round(n)} g`;
  const satz: string[] = [], weg = new Set<string>();
  const parts = geplanteTeile(v).map((x) => {
    const need = pos(x.grams), old = spools.find((s) => s.id === x.spoolId);
    if (!old) { if (x.spoolId || x.material) satz.push(`Die Rolle von damals${x.material ? ` (${x.material})` : ''} gibt es nicht mehr. Wähle eine andere.`); return { spoolId: undefined, grams: Math.round(need) }; }
    if (!old.emptiedAt && frei(old) >= need) { weg.add(old.id); return { spoolId: old.id, grams: Math.round(need) }; }
    // (a spool put away as used up is never picked: neither the old one while another holds the grams, nor another one in its place)
    const neu = spools.find((s) => s.id !== old.id && !s.emptiedAt && !weg.has(s.id) && s.material === old.material && farbe(s) === farbe(old) && frei(s) >= need);
    const warum = old.emptiedAt ? 'ist aufgebraucht' : `hat nur noch ${g(frei(old))} frei`;
    satz.push(neu ? `${name(old)} ${warum}. Vorgeschlagen ist ${neu.label ? `„${neu.label}“` : 'eine andere Rolle'} in derselben Farbe.` : `${name(old)} ${warum}, gebraucht werden ${g(need)}.`);
    weg.add((neu ?? old).id); return { spoolId: (neu ?? old).id, grams: Math.round(need) };
  });
  return { name: v.name, kind: v.kind, printerId: printerIds.includes(v.printerId) ? v.printerId : undefined, versionId: v.versionId, spoolId: parts[0].spoolId, minutes: Math.max(1, Math.round(pos(v.estimatedMinutes)) || 1), grams: parts.reduce((n, x) => n + x.grams, 0), ...(parts.length > 1 ? { parts } : {}), ...(satz.length ? { hinweis: satz.join(' ') } : {}) };
}
/**
 * What a new print of a project most likely is like: its last one ("wie zuletzt"), instead of numbers nobody measured. Without a
 * project: the last print without one. undefined: there is none, the form then starts empty. The name is not taken over.
 */
/** A print that failed and was entered afterwards says what it USED, not what was planned: 8 g after 20 minutes is no proposal for the next one. */
export const ohnePlan = (p: PrintJob): boolean => !!p.takenAt && p.takenAt === p.finishedAt && (p.result === 'fehldruck' || p.status === 'abgebrochen') && pos(p.gramsPlanned) === pos(p.gramsUsed);
/** … then the last one that worked, of the same project and kind or with the same name, knows grams and duration. */
export function gutesVorbild(p: PrintJob, prints: readonly PrintJob[]): PrintJob | undefined {
  const name = (x: PrintJob) => x.name.trim().toLowerCase(), t = (x: PrintJob) => ms(x.finishedAt) ?? 0;
  const gut = prints.filter((x) => x.id !== p.id && x.status === 'fertig' && (x.result === 'erfolg' || x.result === 'nacharbeit') && pos(x.gramsPlanned)).sort((a, b) => t(b) - t(a));
  return gut.find((x) => name(x) === name(p)) ?? (p.projectId ? gut.find((x) => x.projectId === p.projectId && x.kind === p.kind) : undefined);
}
export function wieZuletzt(projectId: string | undefined, prints: readonly PrintJob[], spools: readonly NSpool[], printerIds: readonly string[]): Druckvorlage | undefined {
  const t = (p: PrintJob) => ms(p.finishedAt) ?? ms(p.startedAt) ?? 0; let last: PrintJob | undefined;
  for (const p of prints) if ((p.projectId ?? undefined) === projectId && !p.imported && !p.ignored && !ohnePlan(p) && pos(p.gramsPlanned) && (!last || p.status === 'wartend' || t(p) >= t(last)) && !(last?.status === 'wartend' && p.status !== 'wartend')) last = p;
  return last && nochmal(last, spools, printerIds);
}
