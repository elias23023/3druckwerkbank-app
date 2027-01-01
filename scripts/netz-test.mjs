#!/usr/bin/env node
// The last net under every part of the app (src/ui/Netz.tsx, src/lib/sicher.ts), without a browser: when it speaks, when it stays silent, when it tries again, and that every
// page, sheet and strip of both shells lies in one. In a browser: scripts/wasser/netz.mjs.   node scripts/netz-test.mjs
import assert from 'node:assert/strict'; import fs from 'node:fs'; import path from 'node:path'; import { createServer } from 'vite'; import { fileURLToPath } from 'node:url';
const store = new Map(); globalThis.localStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => void store.set(k, String(v)), removeItem: (k) => void store.delete(k) };
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), lies = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
const vite = await createServer({ root: ROOT, server: { middlewareMode: true, hmr: false, watch: null }, appType: 'custom', logLevel: 'error', optimizeDeps: { noDiscovery: true } });
let n = 0; const ok = (was) => { n++; console.log('OK  ' + was); };
try {
  const { Netz } = await vite.ssrLoadModule('/src/ui/Netz.tsx'), { sicher } = await vite.ssrLoadModule('/src/lib/sicher.ts');
  const netz = (props) => { const x = new Netz(props); x.setState = (s) => { x.state = { ...x.state, ...s }; x.mal = (x.mal ?? 0) + 1; }; return x; };
  const faellt = (x) => { x.state = { ...x.state, ...Netz.getDerivedStateFromError(new Error('x')) }; return x; };
  assert.equal(netz({ children: 'Seite' }).render(), 'Seite');
  assert.deepEqual([faellt(netz({ children: 1 })).render().props.text, faellt(netz({ children: 1, hier: true })).render().props.children, faellt(netz({ children: 1, text: '' })).render()], ['Dieser Bereich konnte nicht dargestellt werden.', 'Dieser Teil konnte nicht dargestellt werden.', null]);
  { let zu = 0; const x = faellt(netz({ children: 1, text: 'Der Bogen.', zu: () => zu++ })), f = x.render(); assert.equal(f.props.knopf, 'Schließen'); f.props.again(); assert.deepEqual([zu, x.state.error], [1, false]); }
  ok('a page says a sentence above the rest, a card in its place, a strip nothing; what lies over the page is closed');
  const nach = (props, vorher) => { const x = faellt(netz(props)); x.componentDidUpdate(vorher); return x.state.error; };
  assert.deepEqual([nach({ wo: 'b', children: 1 }, { wo: 'a', children: 1 }), nach({ wo: 'a', children: 1 }, { wo: 'a', children: 2 }), nach({ hier: true, children: 1 }, { hier: true, children: 2 }), nach({ text: '', children: 1 }, { text: '', children: 2 }), nach({ hier: true, children: 1 }, { hier: true, children: 1 })], [false, true, false, false, true]);
  ok('the next page is whole again, a card comes back with the next drawing of its page, and nothing runs in a circle');

  const laut = console.error; let gesagt = 0; console.error = () => { gesagt++; }; const wirft = () => { throw new RangeError('Invalid time value'); };
  try { assert.deepEqual([sicher('a', () => 5, 0), sicher('a', wirft, 0), sicher('a', wirft, 1), sicher('b', wirft, 2)], [5, 0, 1, 2]); } finally { console.error = laut; } assert.equal(gesagt, 2); ok('what the frame reckons itself has a fallback, the console names each place once');

  const handy = lies('src/mobile/Mobile.tsx'), tisch = lies('src/App.tsx'), zeilen = (q, wort) => q.split('\n').filter((z) => new RegExp(`<${wort}[ />]`).test(z));
  for (const [q, wo, worte] of [[handy, 'Mobile.tsx', ['MStart', 'MHeute', 'MProjekt', 'MMehr', 'HeaderTools', 'WorkshopMark', 'Seiteninsel', 'JetztStreifen', 'CommandBar', 'Toast', 'Dateiablage']], [tisch, 'App.tsx', ['TopBar', 'CommandBar', 'Toast', 'Dateiablage']]])
    for (const w of worte) { const z = zeilen(q, w); assert.ok(z.length && z.every((x) => x.includes('<Netz')), `${wo}: ${w} has no net`); }
  for (const f of ['laeufe', 'lebenszeichen', 'inselstand', 'tickPrints']) assert.ok(tisch.split('\n').filter((z) => new RegExp(`(=>|\\{) ${f}\\(|=> ${f}\\(`).test(z)).every((z) => z.includes('sicher(')), `App.tsx: ${f} without sicher()`);
  assert.match(lies('src/ui/Glass.tsx'), /panel__body"><Netz hier>/); assert.match(lies('src/mobile/Karte.tsx'), /<Netz hier>\{children\}/); assert.match(lies('src/ui/Lazy.tsx'), /return <Netz [^\n]*<C \{\.\.\.props\} \/><\/Netz>/);
  ok('every page, sheet, card and strip of both shells lies in a net');
  console.log(`${n} OK`);
} finally { await vite.close(); }
