#!/usr/bin/env node
// The brass instruments (src/ui/Messing.tsx) say what they are given: hand, ring, target, words. No browser: the components are
// rendered to text through vite.  node scripts/messing-test.mjs
import assert from 'node:assert/strict'; import { createServer } from 'vite'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const vite = await createServer({ root: path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), server: { middlewareMode: true, hmr: false, watch: null }, appType: 'custom', logLevel: 'error', optimizeDeps: { noDiscovery: true } });
let n = 0; const ok = (was) => { n++; console.log('OK  ' + was); };
try {
  const { createElement: h } = await import('react'); const { renderToStaticMarkup: r } = await import('react-dom/server');
  const { Druckuhr, Zeigerblatt, AmsKlima, SKALA, feuchteWort } = await vite.ssrLoadModule('/src/ui/Messing.tsx');
  const zeiger = (t) => Number(/rotate\((-?[\d.]+)deg\)/.exec(t)[1]);
  const U = 2 * Math.PI * 43.2; const rest = (t) => Number(/stroke-dashoffset="([\d.]+)"/.exec(t)[1]);
  assert.ok(Math.abs(rest(r(h(Druckuhr, { pct: 46 }))) - U * .54) < .02); assert.match(r(h(Druckuhr, { pct: 46 })), />46<tspan/); ok('the ring is lit as far as the print is');
  assert.equal(rest(r(h(Druckuhr, { pct: 100 }))), 0); assert.match(r(h(Druckuhr, { pct: 140 })), />100<tspan/); assert.match(r(h(Druckuhr, { pct: -5 })), />0<tspan/); ok('never more than 100 and never less than 0 percent');
  assert.match(r(h(Druckuhr, { pct: 0, ton: 'ruhe', wort: 'bereit' })), /opacity="0"/); assert.ok(!/<tspan/.test(r(h(Druckuhr, { pct: 0, ton: 'ruhe', wort: 'bereit' })))); ok('a resting printer shows its word and no light');
  assert.ok(!/<text/.test(r(h(Druckuhr, { pct: 46, bild: true })))); ok('no text under the picture of the job');
  assert.match(r(h(Druckuhr, { pct: 5, label: 'fünf' })), /role="img" aria-label="fünf"/); assert.match(r(h(Druckuhr, { pct: 5 })), /aria-hidden="true"/); ok('named, or hidden from a screen reader when the text beside it says the same');
  const d = SKALA.duese; assert.equal(zeiger(r(h(Zeigerblatt, { wert: 0, ...d }))), -135); assert.equal(zeiger(r(h(Zeigerblatt, { wert: d.max, ...d }))), 135); assert.equal(zeiger(r(h(Zeigerblatt, { wert: d.max / 2, ...d }))), 0); ok('the hand stands at the start, the middle and the end of the scale');
  assert.equal(zeiger(r(h(Zeigerblatt, { wert: 900, ...d }))), 135); assert.equal(zeiger(r(h(Zeigerblatt, { wert: -20, ...d }))), -135); ok('a value outside the scale stays at its end');
  assert.ok(!/ef8f4e/.test(r(h(Zeigerblatt, { wert: 25, ziel: undefined, ...d })))); assert.match(r(h(Zeigerblatt, { wert: 25, ziel: 60, ...SKALA.bett })), /ef8f4e/); ok('a copper mark only where there is a target');
  assert.ok(!/NaN|undefined/.test([0, 1, 319, 320].map((w) => r(h(Zeigerblatt, { wert: w, ziel: 220, ...d }))).join(''))); ok('no broken number in the drawing');
  assert.deepEqual([0, 20, 21, 40, 41, 100].map((v) => feuchteWort(v).wort), ['trocken', 'trocken', 'geht noch', 'geht noch', 'feucht', 'feucht']); ok('the words for the air in the AMS change at 20 and 40 percent');
  const k = r(h(AmsKlima, { feuchte: 35, temp: 26, trocknet: '3 h' })); assert.match(k, /trocknet noch 3 h/); assert.ok(!/geht noch/.test(k)); assert.match(k, /35 %/); assert.match(k, /26 °C/); ok('a drying unit says how long, not how damp');
  const a = r(h('div', null, h(Druckuhr, { pct: 1 }), h(Druckuhr, { pct: 2 }))); const ids = [...a.matchAll(/ id="([^"]+)"/g)].map((m) => m[1]); assert.equal(new Set(ids).size, ids.length); ok('two instruments on one page share no id');
  console.log(`${n} OK`);
} finally { await vite.close(); }
