/**
 * The row of project islands and the gallery of the archive, as far as they can be reckoned without store and React
 * (checked without a browser: scripts/projektreihe-test.mjs).
 *
 * - `passt` / `filterAn`: the filter of the Projekte world. The world, the layout of the islands (src/App.tsx) and the
 *   overview sheet all ask here, so that what is counted is what floats in the sky.
 * - `platz`: where the middle island stands in the row ("3 von 20", with a filter "2 von 5 Favoriten").
 * - `projektZustand`: ONE answer for the name sign of the middle island and the wooden sign of a neighbour:
 *   Ergebnis buchen > Wird gedruckt > Blockiert > station. With `lauf` (laeufe, src/lib/tagwerk.ts) what the printer reports counts before the estimate.
 * - `projekteStand`: the quiet sentence on the sign of the Projekte main island ("2 Ideen", "3 Projekte, 1 in Arbeit").
 * - `sortiere`: the orders of the overview sheet.
 * - `archivHeu`, `archivMonate`, `wiederentdeckt`: search, months and the daily find of the archive.
 */
import type { ArchiveReport, PrintJob, Project, Stage } from '../types';
import type { Lauf } from './tagwerk';

export type StatusF = 'alle' | 'aktiv' | 'geplant' | 'blockiert' | 'fav';
export interface ProjektFilter { status: StatusF; typ?: string; bereich?: string }
export const KEIN_FILTER: ProjektFilter = { status: 'alle' };
export const STATUS_WORT: Record<StatusF, string> = { alle: 'Alle', aktiv: 'Aktiv', geplant: 'Geplant', blockiert: 'Blockiert', fav: 'Favoriten' };

type Kurz = Pick<Project, 'stage' | 'favorite' | 'type' | 'areas'>;
export const geplant = (p: Pick<Project, 'stage'>) => p.stage === 'Idee' || p.stage === 'Planung';
export const filterAn = (f: ProjektFilter) => f.status !== 'alle' || !!f.typ || !!f.bereich;
/** From this many projects on the row has filters: fewer are all in the sky at once, there the filters only cost calm. */
export const FILTER_AB = 8;
/**
 * Are the filter controls there? From FILTER_AB projects on, and ALWAYS while a filter is on: the filter outlives the list
 * (a project is archived or deleted, another workshop is opened), and a filter nobody can take away hides projects for good.
 */
export const filterZeigen = (total: number, f: ProjektFilter) => total >= FILTER_AB || filterAn(f);
/** One select of the filter row: only with a choice (two values), but a chosen value always keeps its select. */
export const wahlZeigen = (werte: number, gewaehlt?: string) => werte > 1 || !!gewaehlt;
/** A filter chosen in one shared workshop does not narrow another one (both known and different; signed out counts as "the same"). */
export const andereWerkstatt = (gewaehltIn: number | null | undefined, offen: number | null | undefined) => gewaehltIn != null && offen != null && gewaehltIn !== offen;
export function passt<P extends Kurz>(p: P, f: ProjektFilter, blockiert: (p: P) => boolean) {
  const status = f.status === 'alle' ? true : f.status === 'fav' ? !!p.favorite : f.status === 'blockiert' ? blockiert(p) : f.status === 'geplant' ? geplant(p) : !geplant(p);
  return status && (!f.typ || p.type === f.typ) && (!f.bereich || p.areas.includes(f.bereich));
}

const zahl = new Intl.NumberFormat('de-AT', { maximumFractionDigits: 0 });
/** "3 von 20"; with a status filter "2 von 5 Favoriten"; with a select only "2 von 5 gefiltert". `index` < 0: the middle is none of them. */
export function platz(index: number, shown: number, total: number, f: ProjektFilter) {
  if (shown <= 0) return '';
  const wo = index >= 0 ? `${zahl.format(index + 1)} von ${zahl.format(shown)}` : `${zahl.format(shown)} von ${zahl.format(total)}`;
  if (!filterAn(f)) return wo;
  const wort = f.status === 'alle' ? 'gefiltert' : f.status === 'fav' ? (shown === 1 && index < 0 ? 'Favorit' : 'Favoriten') : STATUS_WORT[f.status].toLowerCase();
  return `${wo} ${wort}`;
}

/** "1 h 40", "2 h", "25 min" (the same short form as on the signs of the main islands) */
export const kurz = (min: number) => { const m = Math.max(0, Math.round(min)), h = Math.floor(m / 60), r = m % 60; return h === 0 ? `${r} min` : r === 0 ? `${h} h` : `${h} h ${String(r).padStart(2, '0')}`; };
const restMin = (p: PrintJob, now: number) => { const t = p.startedAt ? new Date(p.startedAt).getTime() : NaN; if (!Number.isFinite(t)) return p.estimatedMinutes; const frac = Math.min(1, Math.max(0, (now - t) / (Math.max(1, p.estimatedMinutes) * 60_000))); return Math.max(0, p.estimatedMinutes * (1 - frac)); };

export type ZustandArt = 'ergebnis' | 'druckt' | 'blockiert' | 'station';
export interface Zustand { art: ZustandArt; /** the short word of the name sign: "Wird gedruckt" */ wort: string; /** the line of a small wooden sign: "druckt · noch 1 h 40" */ schild: string; restMin?: number }
/**
 * What a project is doing right now. A print whose time is up waits for its result: that comes first, the owner must act; only a
 * printer that reports the print as still running says otherwise (the time was an estimate). `lauf`: the running prints as the
 * printers report them; without it the rest is the estimate.
 */
export function projektZustand(p: Pick<Project, 'id' | 'stage'>, prints: readonly PrintJob[], blockiert: boolean, now: number, lauf: readonly Pick<Lauf, 'printId' | 'restMin' | 'zustand'>[] = []): Zustand {
  const laeuft = prints.filter((x) => x.projectId === p.id && x.status === 'läuft'), sagt = (x: PrintJob) => lauf.find((l) => l.printId === x.id);
  if (laeuft.some((x) => x.resultDue && !sagt(x))) return { art: 'ergebnis', wort: 'Ergebnis buchen', schild: 'Ergebnis buchen' };
  if (laeuft.length) {
    const alle = laeuft.map((x) => sagt(x) ?? { restMin: restMin(x, now), zustand: 'druckt' as const }), druckt = alle.filter((l) => l.zustand === 'druckt');
    if (!druckt.length) return alle[0].zustand === 'pause' ? { art: 'druckt', wort: 'Druck pausiert', schild: 'Druck pausiert' } : { art: 'druckt', wort: 'Bereitet den Druck vor', schild: 'bereitet Druck vor' };
    const reste = druckt.flatMap((l) => (l.restMin === undefined ? [] : [l.restMin])); if (!reste.length) return { art: 'druckt', wort: 'Wird gedruckt', schild: 'druckt' };
    const rest = Math.min(...reste); return { art: 'druckt', wort: 'Wird gedruckt', schild: `druckt · noch ${kurz(rest)}`, restMin: rest };
  }
  if (blockiert) return { art: 'blockiert', wort: 'Blockiert', schild: 'Blockiert' };
  return { art: 'station', wort: p.stage, schild: p.stage };
}

/** The sign of the Projekte main island says what the filter says: ideas are not "running". Nothing to say: undefined. */
export function projekteStand(active: readonly Pick<Project, 'stage'>[]) {
  const n = active.length; if (!n) return undefined;
  const ideen = active.filter((p) => p.stage === 'Idee').length, arbeit = active.filter((p) => !geplant(p)).length;
  if (ideen === n) return n === 1 ? '1 Idee' : `${zahl.format(n)} Ideen`;
  if (arbeit === n) return n === 1 ? '1 Projekt in Arbeit' : `${zahl.format(n)} Projekte in Arbeit`;
  if (arbeit === 0) return n === 1 ? '1 Projekt geplant' : `${zahl.format(n)} Projekte geplant`;
  return `${zahl.format(n)} Projekte, ${zahl.format(arbeit)} in Arbeit`;
}

export type Ordnung = 'reihe' | 'name' | 'neu' | 'station';
export const ORDNUNGEN: { v: Ordnung; l: string }[] = [{ v: 'reihe', l: 'Reihe' }, { v: 'neu', l: 'Zuletzt geändert' }, { v: 'name', l: 'Name' }, { v: 'station', l: 'Station' }];
/** The app's own order of the stations: a copy of STAGES (src/types.ts), because this file runs without a bundler and can only
 *  import types. scripts/projektreihe-test.mjs compares the two lists. (Konstruktion comes BEFORE Planung.) */
export const STATIONEN: readonly Stage[] = ['Idee', 'Konstruktion', 'Planung', 'Vorbereitung', 'Druck', 'Nacharbeit', 'Qualität', 'Abgeschlossen'];
const de = new Intl.Collator('de', { sensitivity: 'base', numeric: true });
/** A new list in the order asked for; 'reihe' is the order handed in (the row of the islands, or newest closing first in the archive). 'station': the app's own order of the stations, furthest first. */
export function sortiere<P extends Pick<Project, 'name' | 'updatedAt' | 'stage' | 'progress'>>(list: readonly P[], wie: Ordnung): P[] {
  const out = [...list];
  if (wie === 'name') out.sort((a, b) => de.compare(a.name, b.name));
  if (wie === 'neu') out.sort((a, b) => (b.updatedAt ?? '').localeCompare(a.updatedAt ?? ''));
  if (wie === 'station') out.sort((a, b) => (STATIONEN.indexOf(b.stage) - STATIONEN.indexOf(a.stage)) || (b.progress - a.progress) || de.compare(a.name, b.name));
  return out;
}

/** lower case, umlauts unfolded: what the haystacks and the question are compared in */
export const falte = (s: string) => s.toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss');
/** Every word of the question must be found (so "kabel 2026" works). */
export const findet = (heu: string, frage: string) => { const w = falte(frage).split(/\s+/).filter(Boolean); return w.every((x) => heu.includes(x)); };
/** What the archive search reads: name, kind, tags, areas, description, notes, experiences, the report's result and lessons, materials, printers, the year. */
export function archivHeu(p: Pick<Project, 'name' | 'type' | 'tags' | 'areas' | 'description' | 'archivedAt'> & Partial<Pick<Project, 'experiences'>>, report: Pick<ArchiveReport, 'result' | 'lessons'> | undefined, materials: readonly string[], printers: readonly string[]) {
  const jahr = p.archivedAt ? new Date(p.archivedAt).getFullYear() : NaN;
  return falte([p.name, p.type, ...p.tags.map((t) => `#${t}`), ...p.areas, p.description ?? '', ...(p.experiences ?? []), report?.result ?? '', ...(report?.lessons ?? []), ...materials, ...printers, Number.isFinite(jahr) ? String(jahr) : ''].join(' '));
}

export interface Monat { key: string; kurz: string; lang: string; n: number }
const mKurz = new Intl.DateTimeFormat('de-AT', { month: 'short' }), mLang = new Intl.DateTimeFormat('de-AT', { month: 'long', year: 'numeric' });
export const monatKey = (iso?: string) => { const d = iso ? new Date(iso) : undefined; return d && Number.isFinite(d.getTime()) ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}` : ''; };
/** The last twelve months up to `now` (local calendar), oldest first, with the number of projects closed in each. */
export function archivMonate(archived: readonly Pick<Project, 'archivedAt'>[], now: Date): Monat[] {
  const zahlen = new Map<string, number>(); for (const p of archived) { const k = monatKey(p.archivedAt); if (k) zahlen.set(k, (zahlen.get(k) ?? 0) + 1); }
  return Array.from({ length: 12 }, (_, i) => { const d = new Date(now.getFullYear(), now.getMonth() - (11 - i), 1); const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; return { key, kurz: mKurz.format(d).replace('.', ''), lang: mLang.format(d), n: zahlen.get(key) ?? 0 }; });
}

/**
 * One project of the archive to meet again today. First choice: closed on this day in an earlier year ("Heute vor einem
 * Jahr"). Otherwise one picked by the date, the same all day and another one tomorrow. Nothing moves, nothing is random.
 */
export function wiederentdeckt<P extends Pick<Project, 'id' | 'archivedAt'>>(archived: readonly P[], now: Date): { project: P; anlass: string } | undefined {
  const list = archived.filter((p) => p.archivedAt && Number.isFinite(new Date(p.archivedAt).getTime())).sort((a, b) => (a.archivedAt ?? '').localeCompare(b.archivedAt ?? '') || a.id.localeCompare(b.id));
  if (!list.length) return undefined;
  for (const p of list) { const d = new Date(p.archivedAt as string); const jahre = now.getFullYear() - d.getFullYear(); if (jahre >= 1 && d.getMonth() === now.getMonth() && d.getDate() === now.getDate()) return { project: p, anlass: jahre === 1 ? 'Heute vor einem Jahr' : `Heute vor ${zahl.format(jahre)} Jahren` }; }
  const tag = Math.floor(new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime() / 86_400_000 + 0.5);
  return { project: list[((tag % list.length) + list.length) % list.length], anlass: 'Wiederentdecken' };
}

export interface Endmarke { text: string; late: boolean }
/**
 * The end date a person gave a project, as a flat mark in the head of the opened project: "bis 18.11." (with the year when
 * it is not this one), "bis heute", "bis morgen", and once the day has passed "seit gestern überfällig" / "seit 3 Tagen
 * überfällig". The date is a whole day: the form stores the UTC midnight of the day typed, so the day is read from the text
 * and never through the browser's zone. No date, or a closed project: undefined.
 */
export function endMarke(p: Pick<Project, 'plannedEnd' | 'archivedAt' | 'stage'>, now: Date): Endmarke | undefined {
  if (p.archivedAt || p.stage === 'Abgeschlossen') return undefined;
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(p.plannedEnd ?? ''); if (!m) return undefined;
  const tag = new Date(+m[1], +m[2] - 1, +m[3]); if (!Number.isFinite(tag.getTime())) return undefined;
  const n = Math.round((tag.getTime() - new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()) / 86_400_000);
  if (n < 0) return { late: true, text: n === -1 ? 'seit gestern überfällig' : `seit ${zahl.format(-n)} Tagen überfällig` };
  if (n === 0) return { late: false, text: 'bis heute' };
  if (n === 1) return { late: false, text: 'bis morgen' };
  return { late: false, text: `bis ${tag.getDate()}.${tag.getMonth() + 1}.${tag.getFullYear() === now.getFullYear() ? '' : tag.getFullYear()}` };
}
