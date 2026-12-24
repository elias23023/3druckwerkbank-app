import assert from 'node:assert/strict';
import { createServer } from 'vite';

const vite = await createServer({ configFile: false, server: { middlewareMode: true, hmr: false, watch: null },
  optimizeDeps: { noDiscovery: true } });
try {
  const { projektauswahl } = await vite.ssrLoadModule('/src/mobile/projektauswahl.ts');
  const rows = Object.freeze([
    { id: 1, name: 'X1C · Düsenhalter groß', favorite: true, blocked: true },
    { id: 2, name: 'Müller – Maße 3.5 mm', blocked: false },
    { id: 3, name: 'Turm (weiß)', favorite: true, blocked: false },
    { id: 4, name: 'Türgriff für Café', blocked: true },
    { id: 5, name: 'Quelle', blocked: false },
    { id: 6, name: 'Tu\u0308rgriff für Café', blocked: false },
  ].map(row => Object.freeze(row)));
  for (const [filter, query, expected] of [
    ['alle', '  ', [1,2,3,4,5,6]], ['blockiert', '', [1,4]], ['favoriten', '', [1,3]],
    ['alle', 'muller', [2]], ['alle', 'mueller', [2]], ['alle', 'masse', [2]],
    ['alle', 'Tür', [4,6]], ['alle', 'ü', [1,2,4,6]], ['alle', 'tuer', [4,6]],
    ['alle', '  cafe   TU\u0308r ', [4,6]], ['alle', '3.5', [2]], ['alle', '3x5', []],
    ['favoriten', '  GROSS   duese x1C ', [1]], ['blockiert', 'cafe', [4]],
    ['favoriten', '(weiss)', [3]], ['alle', '.*', []], ['alle', '[', []], ['alle', '\\', []],
    ['alle', 'a+'.repeat(50), []], ['blockiert', 'turm', []],
  ]) assert.deepEqual(projektauswahl(rows, filter, query).map(row => row.id), expected, filter + ' ' + query);
  assert.deepEqual(projektauswahl([], 'alle'), []);
  const partial = { blocked: true };
  assert.deepEqual(projektauswahl([partial, ...rows], 'alle', 'duese'), [rows[0]]);
  assert.equal(projektauswahl([partial], 'blockiert')[0], partial);
  assert.equal(projektauswahl(rows, 'blockiert')[0], rows[0]);
  console.log('OK Projektauswahl, deutsche Suche, Sonderzeichen und stabile Reihenfolge');
} finally { await vite.close(); }
