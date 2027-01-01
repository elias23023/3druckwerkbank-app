/**
 * A print the Bambu printer works on and this workshop does not know (started from Bambu Studio): when to ask for it, what the
 * printer says about it, which planned print it may be, and how it is known again when it ends in the cloud. Pure: only types and
 * other pure files, `node scripts/unbekannter-druck-test.mjs`. The line itself is src/ui/Druckfrage.tsx.
 *
 * Nothing is entered by itself and nothing is made up: what the printer does not say stays empty, and the line says so.
 *
 * The number of the job in the cloud stands in the notes of the print, one line each (src/lib/druckgrund.ts). It also makes the ID
 * of the print: two people who answer at the same moment on two devices write the same entry, not two.
 */
import type { Device, PrintJob, PrintPart, Spool } from '../types';
import type { BambuDevice, BambuJob, BambuTray } from './bambu';
import { auftraegeVon, mitAuftraegen } from './druckgrund.ts';
import { mitTeilen, teileAusAuftrag, teileVon } from './druckteile.ts';
import { trayOrt } from './bambuRollen.ts';
import { fmtGrams, fold, klarname, ohneEndung, tagUhr } from './format.ts';
import { kurzeDauer, laeufe } from './tagwerk.ts';
import { zuLang } from './zahl.ts';

const MIN = 60_000, STUNDE = 60 * MIN;
const ms = (iso?: string) => { const t = Date.parse(iso ?? ''); return Number.isFinite(t) ? t : undefined; };
const kurz = (s: string) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36); };

/** The name of a print without the path and the endings of a slicer; undefined where nothing is left. */
export function druckname(roh: string | undefined): string | undefined {
  const n = klarname(ohneEndung(klarname(roh ?? '').split(/[\\/]/).pop()!)); return n || undefined;
}
/** Two names that mean the same: "Kabelclip v2", "kabelclip_v2.gcode.3mf", "Kabelclip v2_plate_1". */
export const gleicherName = (a?: string, b?: string) => { const k = (s?: string) => fold(druckname(s) ?? '').replace(/[_ -]+plate[_ -]*\d+$/, '').replace(/[^a-z0-9]+/g, ''); return !!k(a) && k(a) === k(b); };

/** What a printer says about the print it works on. */
export interface Meldedruck {
  printerId: string; /** the printer as the workshop calls it */ drucker: string; name?: string;
  /** every number the cloud gives this job; empty for a print from the memory card */ nummern: string[];
  /** when it began (ms), only where printer or cloud say it */ start?: number; /** it stands still: its end moves with every minute, only the rest is known */ pause?: true; /** reckoned from the end and the planned time */ etwa?: true; /** the start word for word, for the id: every device reads the same one, whatever its own clock says */ gesagt?: number; ende: number; /** the whole time, or the rest while the start is unknown */ minuten: number;
  teile: PrintPart[]; /** the cloud named the grams */ gramm: boolean;
}

/** The spool of the workshop in a slot, given as the printer counts them (unit x 4 + slot, a unit of one slot from 128, outside 254/255). Only one that is sure. */
export function rolleImFach(fach: number | undefined, d: BambuDevice, printerId: string, w: { spools: readonly Spool[]; devices: readonly Device[] }): string | undefined {
  if (fach === undefined || !d.live) return undefined;
  const l = d.live, aussen = fach >= 254, unit = aussen ? 0 : fach >= 128 ? fach : Math.floor(fach / 4), slot = aussen ? 254 : fach >= 128 ? 0 : fach % 4;
  const t: BambuTray | undefined = aussen ? l.ext : l.ams?.find((u) => u.id === unit)?.trays.find((x) => x.slot === slot), da = w.spools.filter((s) => !s.emptiedAt);
  if (t?.empty) return undefined;
  if (t?.uid) { const s = da.find((x) => x.bambuUid === t.uid); if (s) return s.id; }
  // (two printers: the place carries the name of its printer, src/lib/bambuRollen.ts)
  const ort = trayOrt(unit, aussen ? 254 : slot), hier = da.filter((s) => s.tray === `${ort} · ${d.name}`), nurEiner = w.devices.filter((x) => x.kind === 'drucker').length === 1;
  const imFach = hier.length ? hier : nurEiner ? da.filter((s) => s.tray === ort) : []; if (imFach.length === 1) return imFach[0].id;
  if (!aussen) { const ams = w.devices.filter((x) => x.parentId === printerId && x.slots?.length); const id = ams.length === 1 && fach < 4 ? ams[0].slots?.find((x) => x.index === slot + 1)?.spoolId : undefined; if (da.some((s) => s.id === id)) return id; }
  const wie = t?.type && t.color ? da.filter((s) => fold(s.material) === fold(t.type!) && s.colorHex.toLowerCase() === t.color!.toLowerCase()) : [];
  return wie.length === 1 ? wie[0].id : undefined;
}

/** The entry of the cloud's list that is this very print. The list lags behind: the last run of the same file has the same title and is over. */
const laufenderAuftrag = (d: BambuDevice): BambuJob | undefined => { const j = d.job ?? undefined; return j && ((j.id && d.live?.nr?.includes(j.id)) || (j.status !== 2 && j.status !== 3)) ? j : undefined; };

/** What the printer says, read; undefined while it has not said yet how long it takes (without that the print would be over the moment it is entered). */
export function meldedruck(d: BambuDevice, printer: Pick<Device, 'id' | 'name'>, w: { spools: readonly Spool[]; devices: readonly Device[] }, now: number): Meldedruck | undefined {
  const l = d.live; if (!l) return undefined; const j = laufenderAuftrag(d);
  // (the clock of this computer is behind: a report from the future. Its times count back from the report, or the start were refused and the time too long)
  const vor = l.at > now + MIN ? l.at - now : 0;
  const gesagt = [l.start, ms(j?.start)].find((x): x is number => x !== undefined && x <= now + vor + MIN && x > now - 30 * 24 * STUNDE), los = gesagt === undefined ? undefined : gesagt - vor, rest = l.remainingMin !== undefined && l.remainingMin > 0 ? l.remainingMin : undefined;
  if (rest === undefined && !j?.minutes) return undefined;
  const ende = rest !== undefined ? Math.max(now, (l.state === 'PAUSE' ? now : l.at - vor) + rest * MIN) : Math.max(now, (los ?? now) + j!.minutes! * MIN), ab = los ?? (j?.minutes && j.minutes * MIN >= ende - now ? ende - j.minutes * MIN : undefined);
  const fil = (j?.filaments ?? []).filter((x) => x.type || x.color || x.grams), mit = fil.filter((x) => (x.grams ?? 0) > 0);
  const teil = (x: (typeof fil)[number], grams: number): PrintPart => { const id = rolleImFach(x.slot, d, printer.id, w); return id ? { spoolId: id, grams } : { grams, ...(x.type ? { material: x.type } : {}), ...(x.color ? { colorHex: x.color } : {}) }; };
  const jetzt = rolleImFach(l.state === 'RUNNING' || l.state === 'PAUSE' ? l.trayNow : undefined, d, printer.id, w), ganz = j?.grams ?? 0;
  const teile = mit.length ? mit.map((x) => teil(x, x.grams!)) : fil.length === 1 ? [teil(fil[0], ganz)] : [{ ...(jetzt && !fil.length ? { spoolId: jetzt } : {}), grams: ganz }];
  return { printerId: printer.id, drucker: printer.name, ...(l.state === 'PAUSE' ? { pause: true as const } : {}), name: druckname(j?.title) ?? druckname(l.file), nummern: [...new Set([...(l.nr ?? []), ...(j?.id ? [j.id] : [])])],
    ...(ab === undefined ? {} : { start: ab, ...(los === undefined ? { etwa: true as const } : { gesagt }) }), ende, minuten: Math.max(1, Math.round((ende - (ab ?? now)) / MIN)), teile, gramm: teile.some((x) => x.grams > 0) };
}

// ---- known already? ----
interface Strecke { printerId?: string; nummern: readonly string[]; name?: string; von?: number; bis?: number }
const strecke = (p: PrintJob): Strecke => { const bis = ms(p.finishedAt), von = ms(p.startedAt) ?? (bis === undefined ? undefined : bis - p.estimatedMinutes * MIN); return { printerId: p.printerId, nummern: auftraegeVon(p), name: p.name, von, bis: bis ?? (von === undefined ? undefined : von + p.estimatedMinutes * MIN) }; };
/**
 * Whether two are one print: by the number of the job; where only one of them has a number, by printer and time. A printer prints
 * one thing at a time, so most of the shorter one inside the longer one is enough, unless the longer one is another matter
 * altogether (a try of five minutes in the hours of the print that came of it); then the names decide.
 */
function derselbe(a: Strecke, b: Strecke): boolean {
  if (a.nummern.some((n) => b.nummern.includes(n))) return true;
  if ((a.nummern.length && b.nummern.length) || a.printerId !== b.printerId) return false;
  if (a.von === undefined || a.bis === undefined || b.von === undefined || b.bis === undefined) return false;
  const beide = Math.min(a.bis, b.bis) - Math.max(a.von, b.von), eins = Math.max(MIN, a.bis - a.von), zwei = Math.max(MIN, b.bis - b.von);
  return beide >= Math.min(eins, zwei) / 2 && (beide >= Math.max(eins, zwei) / 4 || gleicherName(a.name, b.name));
}
const gelaufen = (p: PrintJob) => p.status !== 'wartend' && p.status !== 'geplant' && (!!p.startedAt || !!p.finishedAt);
/** The print of the workshop a job of the cloud's list is (the finished ones in "Letzte Aufträge"): by its number, else by printer and time. */
export function druckZumAuftrag(j: BambuJob, printerId: string | undefined, prints: readonly PrintJob[]): PrintJob | undefined {
  const bis = ms(j.end), von = ms(j.start) ?? (bis !== undefined && j.minutes ? bis - j.minutes * MIN : undefined), a: Strecke = { printerId, nummern: j.id ? [j.id] : [], name: j.title, von, bis: bis ?? (von !== undefined && j.minutes ? von + j.minutes * MIN : undefined) };
  return prints.find((p) => !!j.id && auftraegeVon(p).includes(j.id)) ?? prints.find((p) => gelaufen(p) && derselbe(a, strecke(p)));
}
/** The print the printer works on stands in the workshop already though nothing runs there: its result was booked a little early. */
export function schonDa(g: Meldedruck, anteil: number, prints: readonly PrintJob[], now: number): PrintJob | undefined {
  // (the start reckoned from the percentage is a guess: good enough to compare, never entered and never shown)
  const von = g.start ?? (anteil > 0 && anteil < 1 ? now - ((g.ende - now) * anteil) / (1 - anteil) : undefined), a: Strecke = { printerId: g.printerId, nummern: g.nummern, name: g.name, von, bis: g.ende };
  // (what was done so far counts, not the hours to come: a print booked at half time is this one)
  return prints.find((p) => gelaufen(p) && (derselbe(a, strecke(p)) || derselbe({ ...a, bis: now }, strecke(p)) || (von === undefined && !(g.nummern.length && auftraegeVon(p).length) && p.printerId === g.printerId && gleicherName(p.name, g.name) && now - (ms(p.finishedAt) ?? 0) < STUNDE / 2)));
}

/** The planned prints this may be, the likeliest first: those of the same name (planned for this printer before those for another), else the only one that waits for this printer. */
export function passendePlaene(g: Pick<Meldedruck, 'name' | 'printerId'>, prints: readonly PrintJob[]): PrintJob[] {
  const wartend = prints.filter((p) => p.status === 'wartend').sort((a, b) => a.queueOrder - b.queueOrder), hier = wartend.filter((p) => p.printerId === g.printerId), heisst = (p: PrintJob) => gleicherName(p.name, g.name);
  const gleich = [...hier.filter(heisst), ...wartend.filter((p) => p.printerId !== g.printerId && heisst(p))]; return gleich.length || hier.length !== 1 ? gleich : hier;
}
/** What tells two planned prints apart for a person. „Nein“ to one is „Nein“ to its twins: the same question once more would look as if the tap had not counted. */
export const planwort = (p: Pick<PrintJob, 'name' | 'projectId'>): string => `${fold(p.name.trim())}|${p.projectId ?? ''}`;

// ---- "Nicht fragen", for one person and one print ----
export const STUMM_HOECHSTENS = 20;
/** The mark of a print that is not asked for any more: "number,number|file|when" (no name in it: it lies with the settings). */
export const stummMarke = (g: Meldedruck, now: number): string => [g.nummern.join(','), kurz(`${g.printerId}|${g.name ?? ''}`), now.toString(36)].join('|');
/** Foreign data: the marks that are marks, the newest ones. */
export function stummLesen(v: unknown): string[] | undefined { const l = Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string' && x.length <= 200 && /^[^|]*\|[a-z0-9]+\|[a-z0-9]+$/.test(x)).slice(-STUMM_HOECHSTENS) : []; return l.length ? l : undefined; }
export function istStumm(g: Meldedruck, marken: readonly string[] | undefined, now: number): boolean {
  return (marken ?? []).some((m) => {
    const [nr, datei, wann] = m.split('|'), n = nr ? nr.split(',') : [], at = parseInt(wann, 36);
    if (n.length && g.nummern.length) return n.some((x) => g.nummern.includes(x));
    // (without a number: the same file, and it did not begin after that; the same file tomorrow is a new print)
    return datei === kurz(`${g.printerId}|${g.name ?? ''}`) && now - at < 36 * STUNDE && (g.start === undefined || g.start <= at + (g.etwa ? 12 * STUNDE : MIN));   // (a reckoned start moves on with every minute of a pause)
  });
}

// ---- the question ----
export interface Frage { key: string; g: Meldedruck; /** the planned prints it may be, the likeliest first */ plaene: PrintJob[] }
export interface Lage { prints: readonly PrintJob[]; devices: readonly Device[]; spools: readonly Spool[]; stumm?: readonly string[] }
/** The prints to ask for, one per printer of the workshop. None while a print of the workshop still runs there or waits for its result: that comes first. */
export function fragen(w: Lage, meldungen: readonly BambuDevice[], now: number): Frage[] {
  const out: Frage[] = [];
  for (const l of laeufe({ prints: w.prints as PrintJob[], devices: w.devices as Device[] }, now, meldungen as BambuDevice[])) {
    const dev = l.printId ? undefined : w.devices.find((d) => d.id === l.printerId && d.kind === 'drucker'), d = dev && meldungen.find((m) => m.id === dev.bambuId);
    if (!dev || !d || d.live?.state === 'SLICING' || w.prints.some((p) => p.printerId === dev.id && p.status === 'läuft')) continue;
    const g = meldedruck(d, dev, w, now); if (!g || istStumm(g, w.stumm, now) || schonDa(g, l.anteil, w.prints, now)) continue;
    out.push({ key: `${dev.id}|${druckId(g, w.prints)}`, g, plaene: passendePlaene(g, w.prints) });
  }
  return out;
}

// ---- the answer ----
/** The id a job of the cloud has as a print of the workshop, whoever enters it and wherever. */
export const auftragId = (nummer: string): string => `pr-b${nummer.replace(/[^\w-]/g, '').slice(0, 40)}`;
/** The id of the print to be entered. Without a number: from printer, file and the start the printer says; without one the first one that is free. */
export function druckId(g: Meldedruck, prints: readonly PrintJob[]): string {
  if (g.nummern.length) return auftragId(g.nummern[0]);
  const fest = g.etwa ? undefined : g.gesagt ?? g.start;   // (a reckoned start moves with every report: it would be another print each minute)
  const h = `pr-d${kurz(`${g.printerId}|${g.name ?? ''}|${fest === undefined ? '' : Math.round(fest / MIN)}`)}`; if (fest !== undefined) return h;
  let n = 1; while (prints.some((p) => p.id === `${h}-${n}`)) n += 1; return `${h}-${n}`;
}
const ab = (g: Meldedruck, now: number) => new Date(Math.min(g.start ?? now, now)).toISOString();
/** The running print as it is entered: `planAndStart(eintrag.plan, eintrag.start, eintrag.id)`. */
export function eintrag(g: Meldedruck, prints: readonly PrintJob[], now: number, projekt?: { projectId: string; versionId?: string }): { id: string; start: string; plan: Omit<PrintJob, 'id' | 'status' | 'queueOrder'> } {
  return { id: druckId(g, prints), start: ab(g, now), plan: { ...(projekt ?? {}), printerId: g.printerId, name: g.name ?? 'Druck', kind: 'final', estimatedMinutes: g.minuten, ...mitTeilen(g.teile), notes: mitAuftraegen({}, g.nummern) } };
}
/** The planned print, started as the printer says. Its name, project and spools are what somebody planned and stay; grams only where the plan has none. */
export function geplantGestartet(p: PrintJob, g: Meldedruck, now: number): PrintJob {
  const leer = !teileVon(p).some((x) => x.grams > 0), rolle = leer && !g.teile.some((x) => x.spoolId) ? p.spoolId : undefined;
  return { ...p, ...(leer && g.gramm ? mitTeilen(rolle && g.teile.length === 1 ? [{ spoolId: rolle, grams: g.teile[0].grams }] : g.teile) : {}), status: 'läuft', printerId: g.printerId, startedAt: ab(g, now), estimatedMinutes: g.minuten, waitReason: undefined, notes: mitAuftraegen(p, g.nummern) };
}

/** "P1S druckt „Kabelclip v2“." */
export const satz = (g: Meldedruck): string => (g.name ? `${g.drucker} druckt „${g.name}“.` : `${g.drucker} druckt etwas, das hier nicht eingetragen ist.`);
/** What would be entered and what the printer does not say. */
export function angaben(g: Meldedruck, now: number): string[] {
  const n = g.teile.reduce((s, x) => s + x.grams, 0);
  return [g.start === undefined ? 'Start unbekannt, zählt ab jetzt' : `Start ${g.etwa ? 'etwa ' : ''}${tagUhr(g.start, now)}`, g.pause ? `pausiert, danach noch ${kurzeDauer((g.ende - now) / MIN)}` : `fertig ${tagUhr(g.ende, now)}`, g.gramm ? fmtGrams(n) : 'Gramm meldet der Drucker nicht'];
}

// ---- a job of the cloud's list that is over, for the inbox ----
/**
 * A job of "Letzte Aufträge" as the print that goes into the inbox (`importPrint`), or what the cloud does not say about it.
 * Nothing is made up: the end is the one the cloud names, the time is its own, else from its start to its end, and a result stands
 * only where the cloud's status is one the app knows (2 done, 3 not done). A print cannot hold "unknown" for its end or its time, so
 * a job without one of them is not taken over (`fehlt`). Neither is one without a number or one that still runs (nothing at all).
 */
export function druckAusAuftrag(j: BambuJob, printerId: string): { druck?: Omit<PrintJob, 'queueOrder'>; fehlt?: 'ende' | 'dauer' } {
  if (!j.id || j.status === 4) return {};
  const bis = ms(j.end), von = ms(j.start); if (bis === undefined) return { fehlt: 'ende' };
  const minuten = j.minutes !== undefined && j.minutes >= 1 ? Math.round(j.minutes) : von !== undefined && bis > von ? Math.max(1, Math.round((bis - von) / MIN)) : undefined;
  if (minuten === undefined || zuLang(minuten)) return { fehlt: 'dauer' };
  return { druck: { id: auftragId(j.id), printerId, name: j.title ?? 'Druck', kind: 'final', status: 'fertig', ...(j.status === 2 ? { result: 'erfolg' as const } : j.status === 3 ? { result: 'fehldruck' as const } : {}), estimatedMinutes: minuten, startedAt: j.start, finishedAt: j.end,
    gramsPlanned: Math.round(j.grams ?? 0), gramsUsed: j.grams !== undefined ? Math.round(j.grams) : undefined, ...teileAusAuftrag(j.filaments), imported: true, notes: mitAuftraegen({}, [j.id]) } };
}
