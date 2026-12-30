/**
 * The prints of one project as rows (pure: the store's lists and the rows of what runs now are handed in;
 * scripts/projektdrucke-test.mjs). For the field "Drucke & Material" of both shells and the tab "Drucke" of the sheet.
 *
 * Order: what runs or waits for its result, then what waits in the queue (its order), then what is over, the newest first.
 * A running print speaks with the printer's own numbers where there are any (`druckzeilen`, src/lib/tagwerk.ts), as everywhere.
 */
import type { PrintJob } from '../types';
import type { Druckzeile } from './tagwerk';

export type Druckart = 'laeuft' | 'faellig' | 'wartet' | 'gut' | 'nacharbeit' | 'fehl' | 'aus';
export interface Projektdruck { pr: PrintJob; art: Druckart; /** 0 to 100, while it runs */ pct?: number; /** what it does right now, while it runs */ stand?: string }

const zeit = (iso?: string) => { const t = iso ? Date.parse(iso) : NaN; return Number.isFinite(t) ? t : 0; };
const RANG: Record<Druckart, number> = { faellig: 0, laeuft: 1, wartet: 2, gut: 3, nacharbeit: 3, fehl: 3, aus: 3 };

export function druckart(pr: Pick<PrintJob, 'status' | 'result' | 'resultDue'>): Druckart {
  if (pr.status === 'läuft') return pr.resultDue ? 'faellig' : 'laeuft';
  if (pr.status === 'wartend' || pr.status === 'geplant') return 'wartet';
  if (pr.status === 'abgebrochen') return 'aus';
  if (pr.status === 'fehlgeschlagen' || pr.result === 'fehldruck') return 'fehl';
  return pr.result === 'nacharbeit' ? 'nacharbeit' : 'gut';
}

export function projektdrucke(pid: string, prints: readonly PrintJob[], zeilen: readonly Druckzeile[]): Projektdruck[] {
  return prints.filter((pr) => pr.projectId === pid && !pr.ignored).map((pr): Projektdruck => {
    const art = druckart(pr), z = art === 'laeuft' || art === 'faellig' ? zeilen.find((x) => x.print?.id === pr.id) : undefined;
    return z ? { pr, art, pct: Math.round(z.pct), stand: z.stand } : { pr, art };
  }).sort((a, b) => RANG[a.art] - RANG[b.art]
    || (a.art === 'wartet' ? a.pr.queueOrder - b.pr.queueOrder : zeit(b.pr.finishedAt ?? b.pr.startedAt) - zeit(a.pr.finishedAt ?? a.pr.startedAt)));
}
