import { ueberfaellig } from './tagwerk';
import type { MaintenanceItem } from '../types';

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
