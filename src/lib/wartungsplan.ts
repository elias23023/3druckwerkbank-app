import { ueberfaellig } from './tagwerk';
import type { MaintenanceItem, PrintJob } from '../types';
import { fmtDuration, fmtGrams, fmtNum } from './format';
import { druckStunden } from './buchung';

export interface Ersatzteil { name: string; ort: string; anzahl: number; minimum: number }
export interface Begleitung { punkte: string[]; uebersprungen: string[] }
export interface Pflege { teile: Ersatzteil[]; gang?: Begleitung }

// Drafts are local UI state. Never write into a personal namespace without a confirmed account AND workshop.
export function pflegeOrt(demo: boolean, uid: number | undefined, wid: number | null, device: string) {
  const identity = JSON.stringify([demo, uid ?? null, wid, device]);
  const personal = !demo && uid !== undefined && Number.isSafeInteger(uid) && uid > 0 &&
    wid !== null && Number.isSafeInteger(wid) && wid > 0;
  const example = demo && uid === undefined;
  const key = personal || example ? 'pflege:1:' + identity : undefined;
  return { identity, key, personal };
}

const time = (m: MaintenanceItem) => Date.parse(m.due);
const due = (m: MaintenanceItem) => Number.isFinite(time(m)) ? time(m) : Infinity;
export function wartungsplan(items: readonly MaintenanceItem[], now: number) {
  const week = new Date(now);
  week.setDate(week.getDate() + 7);
  const offen = items.filter(m => !m.done).sort((a, b) => due(a) - due(b));
  const ueber = offen.filter(m => ueberfaellig(m, now)).length;
  const bald = offen.filter(m => time(m) >= now && time(m) <= week.getTime()).length;
  return { offen, ueber, bald };
}

// Freeze the IDs at the start. Recurring follow-ups must not immediately become new steps.
export function beginn(offen: readonly MaintenanceItem[]): Begleitung {
  return { punkte: [...new Set(offen.filter(m => !m.done).map(m => m.id))], uebersprungen: [] };
}

export function fortschritt(items: readonly MaintenanceItem[], gang: Begleitung) {
  const byId = new Map(items.map(m => [m.id, m]));
  const skipped = new Set(gang.uebersprungen);
  const punkte = gang.punkte.flatMap(id => byId.get(id) ?? []);
  const erledigt = punkte.filter(m => m.done).length;
  const offen = punkte.filter(m => !m.done);
  const uebersprungen = offen.filter(m => skipped.has(m.id));
  const aktuell = offen.find(m => !skipped.has(m.id));
  return { aktuell, erledigt, uebersprungen, gesamt: punkte.length };
}

export function skip(gang: Begleitung, id: string): Begleitung {
  if (!gang.punkte.includes(id) || gang.uebersprungen.includes(id)) return gang;
  return { ...gang, uebersprungen: [...gang.uebersprungen, id] };
}

// Validate local and imported data before rendering. Keep only the four inventory fields.
const menge = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= 99999;
export function teilEingabe(value: unknown): Ersatzteil | null {
  if (!value || typeof value !== 'object') return null;
  const v = value as Partial<Ersatzteil>;
  if (typeof v.name !== 'string' || !v.name.trim() || v.name.length > 80 ||
    typeof v.ort !== 'string' || v.ort.length > 80 || !menge(v.anzahl) || !menge(v.minimum)) return null;
  return { name: v.name.trim(), ort: v.ort.trim(), anzahl: v.anzahl, minimum: v.minimum };
}

export const teilekennung = (t: Ersatzteil) => JSON.stringify([t.name, t.ort]).toLocaleLowerCase('de-AT');
export function teileliste(value: unknown): Ersatzteil[] | null {
  if (!Array.isArray(value) || value.length > 200) return null;
  const parts: Ersatzteil[] = [];
  const ids = new Set<string>();
  for (const raw of value) {
    const part = teilEingabe(raw);
    if (!part || ids.has(teilekennung(part))) return null;
    ids.add(teilekennung(part));
    parts.push(part);
  }
  return parts;
}

const ids = (v: unknown): v is string[] => Array.isArray(v) && v.every(i => typeof i === 'string');
export function pflegeLesen(value: unknown): Pflege | null {
  if (value === undefined) return { teile: [] };
  if (!value || typeof value !== 'object') return null;
  const data = value as Partial<Pflege>;
  const teile = teileliste(data.teile);
  if (!teile) return null;
  const gang = data.gang;
  if (gang === undefined) return { teile };
  if (!gang || !ids(gang.punkte) || !ids(gang.uebersprungen)) return null;
  return { teile, gang: { punkte: [...new Set(gang.punkte)], uebersprungen: [...new Set(gang.uebersprungen)] } };
}

export function sicherung(teile: Ersatzteil[]) {
  return JSON.stringify({ format: '3druckwerkbank-ersatzteile-1', teile: teileliste(teile) }, null, 2);
}
export function leseSicherung(text: string) {
  try {
    const data = JSON.parse(text);
    return data?.format === '3druckwerkbank-ersatzteile-1' ? teileliste(data.teile) : null;
  } catch { return null; }
}

/** What a printer did from a moment on (`seit` undefined: ever), from the booked prints: print hours and grams, also of a cancelled
 *  print (no print that came out, but the printer ran and filament went through it). `drucke`: the ones that came out, `gelungen`:
 *  those with the result "erfolg". The one place that adds this up: the points of the maintenance and the history of the device sheet. */
export function seitDem(prints: readonly PrintJob[], printerId: string, seit: number | undefined, now: number) {
  let minuten = 0, gramm = 0, drucke = 0, gelungen = 0;
  for (const p of prints) {
    const ab = p.status === 'abgebrochen';
    if (p.printerId !== printerId || (p.status !== 'fertig' && p.status !== 'fehlgeschlagen' && !ab)) continue;
    const at = Date.parse(p.finishedAt ?? '');
    if (!Number.isFinite(at) || at > now || (seit !== undefined && at < seit)) continue;
    if (!ab) drucke++;
    if (p.status === 'fertig' && p.result === 'erfolg') gelungen++;
    minuten += Math.round(druckStunden(p) * 60);
    const g = p.gramsUsed ?? (ab ? 0 : p.gramsPlanned);
    gramm += Number.isFinite(g) && g > 0 ? g : 0;
  }
  return { drucke, gelungen, minuten, gramm };
}
/** The words for it in the history of a printer: "3 h · 40 g · 1 von 2 gelungen"; a cancelled print alone has hours and grams, but nothing that came out. */
export function seitDemText(s: ReturnType<typeof seitDem>) {
  if (!s.drucke && !s.minuten && !s.gramm) return 'noch nichts gedruckt';
  return `${fmtDuration(s.minuten)} · ${fmtGrams(s.gramm)}${s.drucke ? ` · ${fmtNum(s.gelungen)} von ${fmtNum(s.drucke)} gelungen` : ''}`;
}

/** What a printer did since a maintenance point was last done: print hours, grams and prints, from the booked prints.
 *  "Since": the moment the point it came from was ticked; else the moment the point was created (the app's ids carry
 *  it); else every print the workshop knows. Nothing here decides when a point is due. */
const ROLLE_G = 1000;
export function seitWartung(m: MaintenanceItem, items: readonly MaintenanceItem[], prints: readonly PrintJob[], printerId: string, now: number) {
  const vor = m.from ? items.find(x => x.id === m.from) : undefined;
  const done = vor?.doneAt ? Date.parse(vor.doneAt) : NaN;
  const made = parseInt(m.id.replace(/^[a-z]+-/, '').slice(0, 8), 36);
  const seit = Number.isFinite(done) ? done : made > Date.UTC(2020, 0) && made <= now ? made : undefined;
  const { drucke, minuten, gramm } = seitDem(prints, printerId, seit, now);
  return { seit, bekannt: Number.isFinite(done), drucke, minuten, gramm, rollen: gramm / ROLLE_G };
}

/** The quiet line beside an open point: "seit dem letzten Mal: 10 h · 465 g (≈ 0,5 Rollen)". Nothing while nothing was printed. */
export function seitText(s: ReturnType<typeof seitWartung>) {
  if (!s.drucke) return undefined;
  const kopf = s.bekannt ? 'seit dem letzten Mal' : s.seit !== undefined ? 'seit dem Anlegen' : 'bisher gedruckt';
  const rollen = fmtNum(s.rollen, 1);   // (a share of a 1 kg spool: the makers' intervals count spools; below a twentieth it says nothing)
  return `${kopf}: ${fmtDuration(s.minuten)} · ${fmtGrams(s.gramm)}${s.rollen >= 0.05 ? ` (≈ ${rollen} ${rollen === '1,0' ? 'Rolle' : 'Rollen'})` : ''}`;
}

/** The tab the sheet of a device opens on: „Wartung“ when an open point is overdue or due today (up to 23:59), else „Stand“; a tool
 *  has no tabs. Asked ONCE when the sheet opens, never again while it is open: ticking the last due point must not move the person. */
export function geraetReiter(d: { kind: string; maintenance: readonly Pick<MaintenanceItem, 'done' | 'due'>[] } | undefined, now: number): 'stand' | 'wartung' {
  if (!d || d.kind === 'werkzeug') return 'stand';
  const end = new Date(now); end.setHours(23, 59, 59, 999);
  return d.maintenance.some((m) => !m.done && new Date(m.due).getTime() <= end.getTime()) ? 'wartung' : 'stand';
}
