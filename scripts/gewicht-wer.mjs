#!/usr/bin/env node
// Which file brings the weight of the main script, without a build.
//   node scripts/gewicht-wer.mjs [rows]        (25 rows; about a second; writes nothing)
// scripts/check-gewicht.mjs stops the build when the main script is too heavy, but the build keeps no map of what is in it. This
// helper bundles src/main.tsx twice in memory with the bundler the build uses (rolldown, it comes with Vite 8): once as it is,
// and once with every `import()` left out, which is what the start's own fixed imports use. A file that is needed by the start
// AND by a part fetched later sits in the main script as a whole; the difference of the two runs is what only the later parts
// use of it. Per file of the main script it prints both numbers and the early files that import it: the line to change.
// The cure is in scripts/erstes-bild-test.mjs (SPAET): the piece the start needs goes into a small file of its own, the big
// file hands the names on, or the file is fetched as a part (src/ui/Lazy.tsx).
// An estimate: stylesheets, fonts and large pictures are left out (small pictures are inlined, as the build does), the build adds
// a few helpers. The weight that counts is the one check-gewicht prints after `npm run build`. Not a test: it stops nothing.
import fs from 'node:fs'; import path from 'node:path'; import { gzipSync } from 'node:zlib';

const root = path.resolve(import.meta.dirname, '..'), rel = (id) => path.relative(root, id).split(path.sep).join('/');
const rows = Math.max(1, Number(process.argv[2]) || 25);
const { rolldown } = await import('rolldown').catch(() => { console.error('gewicht-wer: Das Paket rolldown fehlt in node_modules (es kommt mit Vite 8). Ohne es bleibt nur der Build: npm run build nennt das Gewicht, scripts/erstes-bild-test.mjs die festen Importe.'); process.exit(2); });

const BILD = /\.(webp|png|jpe?g|gif|svg|avif)(\?.*)?$/, FREMD = /\.(css|woff2?|ttf|mp4|webm)(\?.*)?$/, INLINE = 4096;   // (Vite inlines a picture below 4 kB into the script)
const MIME = { webp: 'image/webp', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', svg: 'image/svg+xml', avif: 'image/avif' };
/** one bundle in memory; `ohneSpaet`: every import() stays outside, so only what the fixed imports of the start use is left */
async function bundle(ohneSpaet) {
  const holt = new Map();   // file → the files that import it with a fixed import
  const stub = { name: 'gewicht-wer',
    resolveId(id, importer) {
      // (the made-up names end in .js: the bundler takes the kind of a file from its ending)
      if (FREMD.test(id)) return { id: `\0leer:${id.replace(/[^a-z0-9]/gi, '_')}.js` };
      if (BILD.test(id) && importer) { const [datei, frage = ''] = id.split('?'); return { id: `\0bild:${/no-inline|url/.test(frage) ? '-' : '+'}${path.resolve(path.dirname(importer), datei)}.js` }; }   // (`?no-inline`: a file of its own, whatever its size)
      return null; },
    resolveDynamicImport(spec) { return ohneSpaet && typeof spec === 'string' ? { id: `spaet:${spec}`, external: true } : null; },
    load(id) {
      if (id.startsWith('\0leer:')) return 'export default "";';
      if (!id.startsWith('\0bild:')) return null;
      const f = id.slice(7, -3), klein = id[6] === '+' && fs.existsSync(f) && fs.statSync(f).size < INLINE;
      return `export default ${JSON.stringify(klein ? `data:${MIME[path.extname(f).slice(1)] ?? 'application/octet-stream'};base64,${fs.readFileSync(f).toString('base64')}` : `/assets/${path.basename(f)}`)};`; },
    generateBundle() { for (const id of this.getModuleIds()) holt.set(id, this.getModuleInfo(id)?.importers ?? []); } };
  const b = await rolldown({ input: path.join(root, 'src/main.tsx'), cwd: root, plugins: [stub], logLevel: 'silent',
    transform: { define: { 'import.meta.env.DEV': 'false', 'import.meta.env.PROD': 'true', 'import.meta.env.MODE': '"production"', 'import.meta.env.BASE_URL': '"/"', 'process.env.NODE_ENV': '"production"' }, jsx: { runtime: 'automatic' } } });
  const out = await b.generate({ format: 'es', minify: true, dir: path.join(root, 'dist'), entryFileNames: '[name].js', chunkFileNames: '[name]-[hash].js' });   // (generate, never write: `dir` only names the chunks)
  await b.close?.();
  const chunks = out.output.filter((c) => c.type === 'chunk'), by = new Map(chunks.map((c) => [c.fileName, c]));
  // the main script: the entry and every chunk it imports at once, as check-gewicht counts it
  const frueh = new Set(); const add = (n) => { const c = by.get(n); if (!c || frueh.has(n)) return; frueh.add(n); c.imports.forEach(add); }; add(chunks.find((c) => c.isEntry).fileName);
  const dateien = new Map(); for (const n of frueh) for (const [id, m] of Object.entries(by.get(n).modules)) dateien.set(id, (dateien.get(id) ?? 0) + m.renderedLength);
  return { gzip: [...frueh].reduce((s, n) => s + gzipSync(by.get(n).code, { level: 9 }).length, 0), dateien, holt };
}

const t0 = Date.now(), ganz = await bundle(false), start = await bundle(true);
const kb = (n) => (n / 1000).toFixed(1).replace('.', ',');
const zeilen = [...ganz.dateien].filter(([id]) => !id.startsWith('\0') && !id.includes('/node_modules/')).map(([id, n]) => ({ id, n, start: start.dateien.get(id) ?? 0 })).map((z) => ({ ...z, spaet: z.n - z.start })).sort((a, b) => b.spaet - a.spaet);
const summe = zeilen.reduce((s, z) => s + z.spaet, 0);
console.log(`gewicht-wer (Schätzung ohne Build): Hauptskript ${kb(ganz.gzip)} kB gzip, davon brauchen die festen Importe des Starts ${kb(start.gzip)} kB. ${zeilen.length} eigene Dateien, ${((Date.now() - t0) / 1000).toFixed(1)} s.`);
console.log(`Dateien im Hauptskript, nach dem Teil geordnet, den nur später geholte Teile brauchen (Bytes vor dem Verkleinern und Packen, zusammen ${kb(summe)} kB):\n`);
console.log(`${'gesamt'.padStart(8)}${'Start'.padStart(8)}${'später'.padStart(8)}  Datei  (fest geholt von)`);
for (const z of zeilen.slice(0, rows)) {
  if (z.spaet <= 0) break;
  const von = (ganz.holt.get(z.id) ?? []).filter((i) => ganz.dateien.has(i)).map(rel);
  console.log(`${String(z.n).padStart(8)}${String(z.start).padStart(8)}${String(z.spaet).padStart(8)}  ${rel(z.id)}  (${von.slice(0, 4).join(', ')}${von.length > 4 ? `, und ${von.length - 4} mehr` : ''})`);
}
console.log('\nWas tun: Steht oben eine Datei mit viel „später“, holt eine frühe Datei nur ein kleines Stück aus ihr. Das Stück in eine kleine eigene Datei legen, die selbst nichts Spätes holt, und es dort holen; die große Datei reicht den Namen weiter (so src/lib/druckkern.ts). Dann die große Datei in SPAET eintragen (scripts/erstes-bild-test.mjs).');
