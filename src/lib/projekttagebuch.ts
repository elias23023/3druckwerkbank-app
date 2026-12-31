import type { HistoryType, PrintJob, Project, Task } from '../types';
import { verlaufszeile } from './buchung';
import { grundWorte, notizVon } from './druckgrund';
import { fmtGrams, fold, resultLabel } from './format';

export type TagebuchFilter = 'alle' | 'notizen' | 'aufgaben' | 'drucke';
export interface Verlaufspunkt {
  key: string;
  at?: string;
  type: HistoryType | 'aufgabe' | 'bild';
  label: string;
  title: string;
  detail?: string;
  /** a picture of that day (the data or the address of a file) */ bild?: string;
  filter?: TagebuchFilter;
}

const label: Record<HistoryType, string> = {
  angelegt: 'Projektstart', meilenstein: 'Meilenstein', version: 'Version', druck: 'Druck',
  entscheidung: 'Entscheidung', fehler: 'Fehler', erfahrung: 'Erfahrung', material: 'Material',
  abgeschlossen: 'Abschluss', notiz: 'Notiz',
};
const text = (value: unknown) => typeof value === 'string' ? value : '';
const datum = (value?: string) => typeof value === 'string' && Number.isFinite(Date.parse(value)) ? value : undefined;
const zeit = (item: Verlaufspunkt) => item.at ? Date.parse(item.at) : -Infinity;

/** Project notes have no timestamp. A task records its creation and current state, never a completion time. */
export function projektverlauf(p: Project, tasks: readonly Task[], prints: readonly PrintJob[]): Verlaufspunkt[] {
  if (p.deletedAt) return [];
  const items: Verlaufspunkt[] = [];
  const byTitle = new Map<string, Verlaufspunkt[]>();
  for (const h of p.history) {
    const print = h.type === 'druck' || (h.type === 'fehler' && text(h.title).startsWith('Druck Fehldruck: '));
    const item: Verlaufspunkt = {
      key: 'h-' + h.id, at: datum(h.at), type: h.type, title: text(h.title), detail: text(h.detail),
      label: Object.hasOwn(label, h.type) ? label[h.type] : 'Projekt',
      filter: print ? 'drucke' : h.type === 'notiz' || h.type === 'erfahrung' ? 'notizen' : undefined,
    };
    items.push(item);
    if (print) {
      const group = byTitle.get(item.title) ?? [];
      group.push(item);
      byTitle.set(item.title, group);
    }
  }
  if (p.notes.trim()) items.push({
    key: 'notes', type: 'notiz', filter: 'notizen', label: 'Projektnotizen', title: p.notes,
  });
  for (const t of tasks) {
    if (t.projectId !== p.id) continue;
    items.push({
      key: 't-' + t.id, at: datum(t.createdAt), type: 'aufgabe', filter: 'aufgaben',
      label: 'Aufgabe angelegt', title: text(t.title),
      detail: t.skipped ? 'Inzwischen übersprungen' : t.done ? 'Inzwischen erledigt' : 'Noch offen',
    });
  }
  for (const pr of prints) {
    if (pr.projectId !== p.id || pr.ignored) continue;
    const end = datum(pr.finishedAt);
    const at = end ?? datum(pr.startedAt);
    if (!at) continue; // Planning without a start is already recorded in history.
    // finishPrint logs a second copy moments after booking. Keep the original text, and pair
    // at most one matching booking per event. Equally named prints days apart remain separate.
    if (end && ((pr.booked && pr.result) || pr.status === 'abgebrochen')) {
      const z = verlaufszeile(pr), candidates = byTitle.get(z.title);
      const index = candidates?.findIndex(h => h.detail === z.detail &&
        Math.abs(zeit(h) - Date.parse(end)) < 5000) ?? -1;
      if (candidates && index >= 0) {
        const [h] = candidates.splice(index, 1), warum = grundWorte(pr);
        // (what went wrong belongs to the headline: weeks later it is the only thing one looks for)
        if (warum) h.title += ` (${warum})`;
        if (notizVon(pr)) h.detail += ' · ' + notizVon(pr);
        continue;
      }
    }
    const grams = typeof pr.gramsUsed === 'number' && Number.isFinite(pr.gramsUsed) ? fmtGrams(pr.gramsUsed) : '';
    const kind = pr.kind === 'test' ? 'Testdruck' : 'Finaldruck';
    const status = pr.result ? resultLabel(pr.result) : end || pr.status !== 'läuft' ? text(pr.status) : '';
    items.push({
      key: 'p-' + pr.id, at, type: pr.result === 'fehldruck' || pr.status === 'fehlgeschlagen' ? 'fehler' : 'druck',
      label: kind + (end ? ' beendet' : ' gestartet'), filter: 'drucke', title: pr.name,
      detail: [status, grundWorte(pr), grams, notizVon(pr)].filter(Boolean).join(' · '),
    });
  }
  // "Druck Fehldruck: …" is how the line is stored and paired; read, it says it once
  for (const h of items) if (h.type === 'fehler' && h.title.startsWith('Druck Fehldruck: ')) h.title = h.title.slice(6);
  // the pictures stand on the day they were taken: with them the diary tells how the part came to be
  for (const f of p.files ?? []) if (f.dataUrl) items.push({ key: 'f-' + f.id, at: datum(f.createdAt), type: 'bild', label: f.kind === 'skizze' ? 'Skizze' : 'Foto', title: f.name, bild: f.dataUrl });
  return items.sort((a, b) => zeit(b) - zeit(a));
}

export function filtern(items: readonly Verlaufspunkt[], filter: TagebuchFilter, search: string) {
  const query = fold(search.trim());
  return items.filter(h => (filter === 'alle' || h.filter === filter) &&
    (!query || fold([h.label, h.title, h.detail].join(' ')).includes(query)));
}
