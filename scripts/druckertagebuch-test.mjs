// The pure reckoning of the Druckertagebuch. No application, account or network.
import assert from 'node:assert/strict';
import { createServer } from 'vite';

const vite = await createServer({ configFile: false, server: { middlewareMode: true, hmr: false, watch: null },
  optimizeDeps: { noDiscovery: true } });
try {
  const { druckertagebuch } = await vite.ssrLoadModule('/src/lib/druckertagebuch.ts');
  const now = +new Date(2026, 11, 17, 12);
  const DAY = 86400_000;
  const iso = days => new Date(now + days * DAY).toISOString();
  const job = (days, extra) => ({ id: 'p' + days, printerId: 'a', status: 'fertig', result: 'erfolg', finishedAt: iso(days), estimatedMinutes: 60, gramsPlanned: 40, ...extra });
  const prints = [job(-1), job(-2, { result: 'fehldruck', gramsUsed: 5 }), job(-3, { status: 'fehlgeschlagen', gramsUsed: 0 }), job(-8, { estimatedMinutes: 30 }),
    job(-55.9), job(-56.1), job(-4, { printerId: 'b' }), job(-5, { status: 'läuft' }), job(-6, { status: 'abgebrochen' }), job(1), job(-9, { finishedAt: 'unbekannt' }),
    job(-10, { estimatedMinutes: NaN, gramsPlanned: -3 })];
  const care = [{ id: 'm1', title: 'x', due: iso(-20), done: true, doneAt: iso(-15) }, { id: 'm2', title: 'y', due: iso(-1), done: false },
    { id: 'm3', title: 'z', due: iso(-100), done: true, doneAt: iso(-100) }, { id: 'm4', title: 'ohne Zeit', due: iso(-3), done: true }];
  const before = structuredClone([prints, care]);
  const t = druckertagebuch(prints, care, 'a', now);
  assert.equal(t.wochen.length, 8);
  assert.deepEqual(t.wochen.map(w => w.drucke), [1, 0, 0, 0, 0, 0, 2, 3]);
  assert.deepEqual(t.wochen.at(-1), { start: now - 7 * DAY, end: now, minuten: 180, gramm: 45, drucke: 3, fehl: 2, wartung: 0 });
  assert.deepEqual([t.wochen[6].minuten, t.wochen[6].gramm], [30, 40]);
  assert.deepEqual(t.wochen.map(w => w.wartung), [0, 0, 0, 0, 0, 1, 0, 0]);
  assert.deepEqual([t.maxMinuten, t.maxGramm, t.drucke, t.fehl, t.wartung, t.leer], [180, 45, 6, 2, 1, false]);
  assert.deepEqual([prints, care], before);
  const leer = druckertagebuch(prints, care, 'c', now);
  assert.deepEqual([leer.leer, leer.maxMinuten, leer.drucke], [false, 0, 0]);   // maintenance belongs to the device that is asked about
  assert.equal(druckertagebuch([], [], 'a', now).leer, true);
  assert.equal(druckertagebuch(prints, [], 'a', now, 1).wochen.length, 1);
  console.log('OK Druckertagebuch · acht Wochen, Druckzeit, Gramm, Fehldrucke, Wartung, anderer Drucker und leerer Zustand');
} finally {
  await vite.close();
}
