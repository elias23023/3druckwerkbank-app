import assert from 'node:assert/strict';
import { archiveReports, archiveYear, yearbook } from '../src/lib/jahrbuch.ts';

const now = new Date(2026, 11, 17, 15);
const empty = { projects: [], prints: [], reports: [] };
assert.deepEqual(yearbook(empty, now), []);
const old = new Date(2025, 11, 31, 23, 59, 59).toISOString();
const jan = new Date(2026, 0, 1, 0, 0, 1).toISOString();
const feb = new Date(2026, 1, 8, 8, 9).toISOString();
const future = new Date(2027, 0, 1).toISOString();
assert.equal(archiveYear(old), '2025');
assert.equal(archiveYear(jan), '2026');
assert.equal(archiveYear('unbekannt'), '');
const finished = { status: 'fertig', result: 'erfolg', finishedAt: jan, gramsUsed: 7, name: 'Stern' };
const archived = {
  id: 'a', createdAt: old, archivedAt: feb, description: 'Eine Halterung.',
  history: [
    { type: 'meilenstein', title: 'Meilenstein erreicht: Montage', at: jan },
    { type: 'erfahrung', title: 'Das Scharnier braucht Spiel.', at: old },
    { type: 'meilenstein', title: 'Ohne Datum' },
    { type: 'meilenstein', title: 'Nicht heute', at: future },
    { type: 'abgeschlossen', title: 'Bericht', at: feb },
  ],
};
const data = {
  projects: [
    archived,
    { id: 'b', createdAt: jan, history: [{ type: 'abgeschlossen', title: 'Wieder offen', at: jan }] },
    { ...archived, id: 'weg', deletedAt: feb },
  ],
  reports: [
    { id: 'neu', projectId: 'a', completedAt: feb, result: 'Hält.', lessons: [], printsTotal: 7, gramsUsed: 999 },
    { id: 'alt', projectId: 'a', completedAt: old, result: 'Veraltet', lessons: [] },
    { id: 'weg', projectId: 'weg', completedAt: feb, result: 'Gelöscht', lessons: [] },
  ],
  prints: [
    { ...finished, projectId: 'a', finishedAt: old },
    { ...finished, projectId: 'a' },
    { ...finished, finishedAt: feb, result: 'fehldruck', gramsUsed: 4 },
    { ...finished, finishedAt: feb, result: 'nacharbeit', gramsUsed: 5.5 },
    { ...finished, finishedAt: feb, result: undefined, gramsUsed: undefined, gramsPlanned: 998 },
    { ...finished, status: 'fehlgeschlagen', result: undefined, gramsUsed: -1 },
    { ...finished, finishedAt: future },
    { ...finished, finishedAt: 'unbekannt' },
    { ...finished, status: 'abgebrochen' },
    { ...finished, status: 'läuft' },
    { ...finished, projectId: 'weg' },
    { ...finished, ignored: true },
  ],
};
const snapshot = structuredClone(data);
assert.deepEqual([...archiveReports(data).values()].map(r => r.id), ['neu']);
const chapters = yearbook(data, now);
assert.deepEqual(data, snapshot);
assert.deepEqual(chapters.map(b => b.year), [2026, 2025]);
const [current, prior] = chapters;
assert.equal(prior.grams, 7);
assert.equal(prior.months[11], 1);
assert.equal(prior.started, 1);
assert.equal(prior.archived, 0);
assert(prior.moments.some(m => m.text === 'Das Scharnier braucht Spiel.'));
assert.equal(current.started, 1);
assert.equal(current.archived, 1);
assert.equal(current.milestones, 1);
assert.equal(current.prints, 5);
assert.equal(current.failures, 2);
assert.equal(current.rework, 1);
assert.equal(current.successes, 1);
assert.equal(current.weighed, 3);
assert.equal(current.grams, 16.5);
assert.deepEqual(current.months, [2,3,0,0,0,0,0,0,0,0,0,0]);
assert.equal(current.moments[0].report.id, 'neu');
assert.equal(current.moments[0].text, 'Hält.');
assert(current.moments.some(m => m.text === 'Montage'));
assert(current.moments.every(m => m.project?.id !== 'weg'));
const many = Array.from({ length: 10 }, (_, i) => ({ ...finished, id: String(i), finishedAt: i === 9 ? feb : old }));
const [tenth] = yearbook({ ...empty, prints: many.reverse() }, now);
assert.equal(tenth.moments.length, 1);
assert.equal(tenth.moments[0].title, 'Dein 10. gelungener Druck');
assert.equal(tenth.moments[0].print.id, '9');
console.log('OK Jahrbuch, lokale Jahresgrenze, Berichte, Erinnerungen, Meilensteine, Drucke und Filament');
