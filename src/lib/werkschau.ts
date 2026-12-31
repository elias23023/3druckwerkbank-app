/**
 * The Archiv as a shelf you walk along (src/ui/Werkschau.tsx): which finished pieces stand on it right now, and the line of
 * the year under them. Pure, no store and no React (scripts/werkschau-test.mjs).
 *
 * The pieces stand in the order they were finished, the oldest on the left, so that the shelf and the line of the year run the
 * same way. It opens at its right end: what was finished last. `ab` is the index of the first piece on the shelf, `platz` how
 * many stand side by side.
 */
import type { ArchiveReport, FileRef, Project } from '../types';

type Stueck = Pick<Project, 'id' | 'name' | 'archivedAt'>;
const tagVon = (iso?: string) => { const d = new Date(iso ?? ''); return Number.isFinite(d.getTime()) ? d : undefined; };

/** Oldest first; a piece without a readable date stands at the very left. */
export const alsReihe = <P extends Pick<Project, 'archivedAt'>>(list: readonly P[]): P[] => [...list].sort((a, b) => (tagVon(a.archivedAt)?.getTime() ?? 0) - (tagVon(b.archivedAt)?.getTime() ?? 0));

/** The first piece on the shelf, never past either end. `undefined`: the newest pieces. */
export const klemme = (ab: number | undefined, anzahl: number, platz: number) => { const ende = Math.max(0, anzahl - Math.max(1, platz)); return ab === undefined ? ende : Math.min(ende, Math.max(0, ab)); };

/** How many pieces stand side by side on a shelf of this width (px). A young archive gives each of its few pieces more room. */
export const plaetze = (breite: number, anzahl: number) => { const n = breite < 760 ? 2 : Math.min(5, Math.floor(breite / 400)); return Math.max(1, Math.min(n, anzahl)); };

export interface Punkt { id: string; name: string; /** index in the row */ i: number; /** place on the line, 0 to 100 */ x: number }
export interface Linienmonat { kurz: string; lang: string; n: number; /** the first piece of this month in the row */ erst?: number }
export interface Jahreslinie { jahr: number; monate: Linienmonat[]; punkte: Punkt[]; /** the turn of the year inside the line, 0 to 100 (only on the line of the last twelve months) */ wechsel?: number }

const kurz = new Intl.DateTimeFormat('de-AT', { month: 'short' }), lang = new Intl.DateTimeFormat('de-AT', { month: 'long', year: 'numeric' });

/** The years in which something was finished, oldest first, each with its first and last piece in the row. */
export function jahre(reihe: readonly Stueck[]): { jahr: number; erst: number; letzt: number; n: number }[] {
  const out: { jahr: number; erst: number; letzt: number; n: number }[] = [];
  reihe.forEach((p, i) => { const j = tagVon(p.archivedAt)?.getFullYear(); if (j === undefined) return; const da = out[out.length - 1]; if (da?.jahr === j) { da.letzt = i; da.n++; } else out.push({ jahr: j, erst: i, letzt: i, n: 1 }); });
  return out;
}

/** The years that get a button: at most `n` side by side, the newest ones; further back they walk along, with the year in sight and the one before it. */
export function jahresfenster<J extends { jahr: number }>(liste: readonly J[], jahr: number, n = 4): J[] {
  const i = liste.findIndex((x) => x.jahr === jahr), ab = Math.max(0, Math.min(liste.length - n, i < 0 ? Infinity : Math.max(0, i - 1)));
  return liste.slice(ab, ab + n);
}

/** Twelve equal months from this one on, each piece a dot at its day. `mitJahr`: the first month and every January carry their year. */
function zwoelf(reihe: readonly Stueck[], jahr: number, monat: number, mitJahr: boolean): Omit<Jahreslinie, 'jahr'> {
  const monate: Linienmonat[] = Array.from({ length: 12 }, (_, i) => { const d = new Date(jahr, monat + i, 1), j = mitJahr && (i === 0 || d.getMonth() === 0); return { kurz: kurz.format(d).replace('.', '') + (j ? ` ${String(d.getFullYear()).slice(-2)}` : ''), lang: lang.format(d), n: 0 }; });
  const punkte: Punkt[] = [];
  reihe.forEach((p, i) => {
    const d = tagVon(p.archivedAt); if (!d) return;
    const k = (d.getFullYear() - jahr) * 12 + d.getMonth() - monat; if (k < 0 || k > 11) return;
    const tage = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate(), im = monate[k];
    im.n++; im.erst ??= i;
    punkte.push({ id: p.id, name: p.name, i, x: ((k + (d.getDate() - .5) / tage) / 12) * 100 });
  });
  return { monate, punkte };
}

/** One calendar year as a line. */
export const jahreslinie = (reihe: readonly Stueck[], jahr: number): Jahreslinie => ({ jahr, ...zwoelf(reihe, jahr, 0, false) });

/**
 * The line at the newest end: the last twelve months up to today. On 2 January the calendar year is an empty line with one dot,
 * and the year of work beside it is gone. `undefined` where the calendar year says as much: in December, and while nothing of the
 * year before lies within these months.
 */
export function zuletzt(reihe: readonly Stueck[], jetzt: Date): Jahreslinie | undefined {
  const j = jetzt.getFullYear(), m = jetzt.getMonth(); if (m === 11) return undefined;
  const l = zwoelf(reihe, j - 1, m + 1, true), wechsel = ((11 - m) / 12) * 100;
  return l.punkte.some((p) => p.x < wechsel) ? { jahr: j, ...l, wechsel } : undefined;
}

/** What was learned with a piece: the lessons of its report, else the ones written down in the project. Never twice the same. */
export const lehren = (p: Pick<Project, 'experiences'>, r?: Pick<ArchiveReport, 'lessons'>): string[] => [...new Set([...(r?.lessons ?? []), ...(p.experiences ?? [])].map((x) => (typeof x === 'string' ? x.trim() : '')).filter(Boolean))];

/** The picture of the finished thing: its newest photo, else the photo on its island. None: the island itself stands on the shelf. */
export function foto(p: { files: readonly Pick<FileRef, 'kind' | 'dataUrl' | 'createdAt'>[]; island: Pick<Project['island'], 'kind' | 'photoDataUrl'> }): string | undefined {
  const bilder = p.files.filter((f) => f.kind === 'foto' && f.dataUrl).sort((a, b) => (b.createdAt ?? '').localeCompare(a.createdAt ?? ''));
  return bilder[0]?.dataUrl ?? (p.island.kind === 'eigenes' ? p.island.photoDataUrl : undefined);
}

/** The project that is closest to being finished: it has the next free place on a shelf that is not full yet. */
export const naechstes = <P extends Pick<Project, 'progress' | 'stage'>>(laufend: readonly P[]): P | undefined => [...laufend].filter((p) => p.stage !== 'Idee').sort((a, b) => b.progress - a.progress)[0];
