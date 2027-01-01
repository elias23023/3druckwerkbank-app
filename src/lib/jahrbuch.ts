import type { ArchiveReport, PrintJob, Project } from '../types';

type Source = {
  projects: readonly Project[];
  prints: readonly PrintJob[];
  reports: readonly ArchiveReport[];
  /** hours of a print as the workshop reckons them (druckStunden, src/lib/buchung.ts); handed in, so this file runs without a bundler */
  stunden?: (print: PrintJob) => number;
};

/**
 * What counts as a print of a year, wherever a year is counted (the year book, the search): it has ended and was not called off, it is
 * not ignored, and its project does not lie in the bin.
 */
export const zaehltMit = (print: PrintJob, project: Pick<Project, 'deletedAt'> | undefined): boolean => !print.ignored && (print.status === 'fertig' || print.status === 'fehlgeschlagen') && !project?.deletedAt;

interface Moment {
  at: number;
  title: string;
  text: string;
  project?: Project;
  print?: PrintJob;
  report?: ArchiveReport;
}

function chapter(year: number) {
  return {
    year,
    started: 0,
    archived: 0,
    milestones: 0,
    prints: 0,
    successes: 0,
    failures: 0,
    rework: 0,
    grams: 0,
    hours: 0,
    weighed: 0,
    months: Array<number>(12).fill(0),
    /** when each print of the year ended (for „bis heute“ against the year before) */
    ends: [] as number[],
    moments: [] as Moment[],
  };
}
export type Chapter = ReturnType<typeof chapter>;

const text = (value?: string) => typeof value === 'string' ? value.trim() : '';

/** Match the local calendar used by the workshop, including near midnight on New Year's Eve. */
export function archiveYear(iso?: string) {
  if (!iso) return '';
  const year = new Date(iso).getFullYear();
  return Number.isFinite(year) ? String(year) : '';
}

/** A reopened project can leave an older report in imported data. Count the last closing once. */
export function archiveReports(source: Pick<Source, 'projects' | 'reports'>) {
  const archived = new Set(source.projects.filter(p => p.archivedAt && !p.deletedAt).map(p => p.id));
  const latest = new Map<string, ArchiveReport>();
  const date = (report: ArchiveReport) => {
    const at = Date.parse(report.completedAt);
    return Number.isFinite(at) ? at : -Infinity;
  };
  for (const report of source.reports) {
    if (!archived.has(report.projectId)) continue;
    const previous = latest.get(report.projectId);
    if (!previous || date(previous) < date(report)) latest.set(report.projectId, report);
  }
  return latest;
}

/**
 * One pass over recorded events, never an update to a project. Reports describe a
 * project's entire lifetime. Adding them to print history would count jobs twice
 * and move them into the year the project was archived.
 */
export function yearbook(source: Source, now: Date): Chapter[] {
  const chapters = new Map<number, Chapter>();
  const getChapter = (at: number) => {
    const year = new Date(at).getFullYear();
    const book = chapters.get(year) ?? chapter(year);
    chapters.set(year, book);
    return book;
  };
  const time = (iso?: string) => {
    const at = iso ? Date.parse(iso) : NaN;
    return Number.isFinite(at) && at <= now.getTime() ? at : undefined;
  };
  const projects = new Map(source.projects.map(p => [p.id, p]));
  const reports = archiveReports(source);
  const firstProjects = new Map<number, Moment>();
  for (const project of source.projects) {
    if (project.deletedAt) continue;
    const created = time(project.createdAt);
    if (created !== undefined) {
      const book = getChapter(created);
      book.started++;
      const first = firstProjects.get(book.year);
      if (!first || first.at > created) {
        firstProjects.set(book.year, {
          at: created, project, title: 'Deine erste Idee des Jahres',
          text: text(project.description) || 'Mit diesem Projekt begann dein Werkstattjahr.',
        });
      }
    }
    const archived = time(project.archivedAt);
    if (archived !== undefined) {
      const book = getChapter(archived);
      const report = reports.get(project.id);
      book.archived++;
      book.moments.push({
        at: archived, project, report,
        title: 'Projekt abgeschlossen',
        text: text(report?.result) || text(report?.lessons[0]) || text(project.description) || 'Dein Projekt hat seinen Platz im Archiv gefunden.',
      });
    }
    // Undated checkmarks cannot tell us when a milestone was reached.
    for (const event of project.history) {
      if (event.type !== 'meilenstein' && event.type !== 'erfahrung') continue;
      const at = time(event.at);
      if (at === undefined || !text(event.title)) continue;
      const book = getChapter(at);
      const milestone = event.type === 'meilenstein';
      if (milestone) book.milestones++;
      book.moments.push({
        at, project, title: milestone ? 'Meilenstein erreicht' : 'Was du gelernt hast',
        text: milestone ? event.title.replace(/^Meilenstein erreicht:\s*/, '') : event.title,
      });
    }
  }
  for (const [year, moment] of firstProjects) chapters.get(year)!.moments.push(moment);

  const finished = source.prints.flatMap(print => {
    const project = print.projectId ? projects.get(print.projectId) : undefined;
    if (!zaehltMit(print, project)) return [];
    const at = time(print.finishedAt);
    return at === undefined ? [] : [{ at, print, project }];
  }).sort((a, b) => a.at - b.at);
  let successfulTotal = 0;
  for (const { at, print, project } of finished) {
    const book = getChapter(at);
    book.prints++;
    book.hours += source.stunden?.(print) ?? 0;
    book.months[new Date(at).getMonth()]++;
    book.ends.push(at);
    if (typeof print.gramsUsed === 'number' && print.gramsUsed >= 0 && Number.isFinite(print.gramsUsed)) {
      book.weighed++;
      book.grams += print.gramsUsed;
    }
    if (print.status === 'fehlgeschlagen' || print.result === 'fehldruck') {
      book.failures++;
    } else if (print.result === 'nacharbeit') {
      book.rework++;
    } else if (print.result === 'erfolg') {
      book.successes++;
      successfulTotal++;
      const landmark = [10, 25, 50].includes(successfulTotal) || successfulTotal % 100 === 0;
      if (book.successes === 1 || landmark) {
        book.moments.push({
          at, print, project,
          title: landmark ? `Dein ${successfulTotal}. gelungener Druck` : 'Erster gelungener Druck des Jahres',
          text: print.name,
        });
      }
    }
  }
  for (const book of chapters.values()) {
    book.moments.sort((a, b) => b.at - a.at);
  }
  return [...chapters.values()].sort((a, b) => b.year - a.year);
}
