/**
 * The reports of the Archiv as an album that is turned page by page (src/forms/BerichtSheet.tsx): the order of the pages, the
 * pictures of a page and its few numbers. Pure, no store and no React (scripts/album-test.mjs).
 *
 * The pages lie in the order of the shelf behind the sheet (src/lib/werkschau.ts, alsReihe): the oldest first.
 */
import type { ArchiveReport, FileRef, Project } from '../types';

type Stueck = Pick<Project, 'id' | 'archivedAt'>;
export interface Seite { projectId: string; reportId: string }

/** One page for every finished piece that has a report. `berichte`: the last report of each project (archiveReports). */
export const seiten = (reihe: readonly Stueck[], berichte: ReadonlyMap<string, Pick<ArchiveReport, 'id'>>): Seite[] =>
  reihe.flatMap((p) => { const r = berichte.get(p.id); return r ? [{ projectId: p.id, reportId: r.id }] : []; });

/** Where the open report lies in the album, and its neighbours. A report outside (the project runs again) has none. */
export function blaettern(album: readonly Seite[], reportId: string): { nr: number; von: number; frueher?: Seite; spaeter?: Seite } {
  const i = album.findIndex((s) => s.reportId === reportId);
  return i < 0 ? { nr: 0, von: album.length } : { nr: i + 1, von: album.length, frueher: album[i - 1], spaeter: album[i + 1] };
}

export interface Bild { id: string; src: string; name: string }
/** The photos of a piece, the newest first (a photo in a file of the server or kept in the entry), then the photo on its island. */
export function bilder(p: { files: readonly Pick<FileRef, 'id' | 'kind' | 'name' | 'dataUrl' | 'createdAt'>[]; island: Pick<Project['island'], 'kind' | 'photoDataUrl'> }, hoechstens = 6): Bild[] {
  const fotos = p.files.filter((f) => f.kind === 'foto' && f.dataUrl).sort((a, b) => (b.createdAt ?? '').localeCompare(a.createdAt ?? ''))
    .map((f) => ({ id: f.id, src: f.dataUrl as string, name: f.name }));
  const eigen = p.island.kind === 'eigenes' && p.island.photoDataUrl && !fotos.some((f) => f.src === p.island.photoDataUrl) ? [{ id: 'insel', src: p.island.photoDataUrl, name: 'Bild der Insel' }] : [];
  return [...fotos, ...eigen].slice(0, hoechstens);
}

/** At most four numbers, only the ones that say something; the failed prints stand with the prints they belong to. */
export function vierZahlen(r: Pick<ArchiveReport, 'printsTotal' | 'printsFailed' | 'gramsUsed' | 'hours' | 'costEur'>, num: (n: number, digits?: number) => string): { wert: string; wort: string; klein?: string }[] {
  const out: { wert: string; wort: string; klein?: string }[] = [];
  if (r.printsTotal > 0) out.push({ wert: num(r.printsTotal), wort: r.printsTotal === 1 ? 'Druck' : 'Drucke', ...(r.printsFailed > 0 ? { klein: r.printsFailed === 1 ? 'einer misslang' : `${num(r.printsFailed)} misslangen` } : {}) });
  if (r.gramsUsed >= 1) out.push(r.gramsUsed >= 1000 ? { wert: num(r.gramsUsed / 1000, 2), wort: 'kg Material' } : { wert: num(Math.round(r.gramsUsed)), wort: 'g Material' });
  if (r.hours >= .1) out.push({ wert: num(r.hours, r.hours >= 10 ? 0 : 1), wort: r.hours === 1 ? 'Druckstunde' : 'Druckstunden' });
  if (r.costEur >= .01) out.push({ wert: num(r.costEur, 2), wort: '€ geschätzt' });
  return out.slice(0, 4);
}

const tag = new Intl.DateTimeFormat('de-AT', { day: 'numeric', month: 'long' }), tagJahr = new Intl.DateTimeFormat('de-AT', { day: 'numeric', month: 'long', year: 'numeric' });
/** "fertig am 1. Dezember", with the year once it is not this one. */
export function fertigAm(iso: string | undefined, now: Date): string { const d = new Date(iso ?? ''); return Number.isFinite(d.getTime()) ? `fertig am ${(d.getFullYear() === now.getFullYear() ? tag : tagJahr).format(d)}` : 'fertig'; }
