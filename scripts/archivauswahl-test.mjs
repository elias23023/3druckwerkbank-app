import assert from 'node:assert/strict';
import { createServer } from 'vite';
process.env.TZ = 'Europe/Vienna';
const vite = await createServer({ configFile: false, server: { middlewareMode: true, hmr: false, watch: null },
  optimizeDeps: { noDiscovery: true } });
try {
  const { archivauswahl, archivjahre } = await vite.ssrLoadModule('/src/lib/archivauswahl.ts');
  const { archiveReports } = await vite.ssrLoadModule('/src/lib/jahrbuch.ts');
  const projects = Object.freeze([
    Object.freeze({ id: 'a', name: 'Tür', areas: ['Terrasse'], type: 'Halterung', tags: ['Breite'],
      experiences: ['Klammer'], favorite: true, archivedAt: '2025-12-31T23:15:00Z' }),
    Object.freeze({ id: 'b', name: 'Turm', archivedAt: '2024-06-05', tags: null, areas: ['Wiese'] }),
    Object.freeze({ id: 'c', name: 'Fuß', archivedAt: 'ungültig', tags: [null, 23], experiences: null }),
  ]);
  const reports = archiveReports({ projects, reports: [
    { projectId: 'a', completedAt: '2026-01-01', result: 'Sehr schön', lessons: ['Größer drucken', '0.25 (mm)'] },
    { projectId: 'a', completedAt: '2025-11-12', result: 'Veraltet' },
    { projectId: 'x', completedAt: '2026-01-02', result: 'Fremd' },
  ] });
  const ids = (suche, wahl) => archivauswahl(projects, reports, { suche, ...wahl }).map(p => p.id).join('');
  assert.deepEqual(archivjahre(projects), ['2026', '2024']);
  assert.equal(ids(' '), 'abc');
  assert.equal(ids('tur'), 'ab');
  assert.equal(ids('TÜR'), 'a');
  assert.equal(ids('Tu\u0308r'), 'a');
  assert.equal(ids('tuer groesser klammer breite schoen terrasse halterung', { jahr: '2026', favoriten: true }), 'a');
  assert.equal(ids('Tuer', { jahr: '2025' }), '');
  assert.equal(ids('Tuer', { favoriten: true }), 'a');
  assert.equal(ids('Wiese', { favoriten: true }), '');
  assert.equal(ids('Wiese', { jahr: '2024' }), 'b');
  assert.equal(ids('fuss'), 'c');
  assert.equal(ids('0.25 (mm)'), 'a');
  for (const invalid of ['TürHalterung', 'veraltet', 'Fremd', 'null', 'undefined', '.*', 'schöngrößer'])
    assert.equal(ids(invalid), '', invalid);
  assert.equal(archivauswahl(projects, reports, { suche: 'tur' })[0], projects[0]);
  console.log('Archivsuche, Jahresgrenzen, Altbestände und Berichtszuordnung geprüft.');
} finally { await vite.close(); }
