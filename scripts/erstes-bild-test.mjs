// A world and the phone shell never import from a sheet: what stands before the first picture stays small.
//   node scripts/erstes-bild-test.mjs
// One constant or one small hook taken from a form brings the whole form, the sheet frame (src/ui/Sheet.tsx) and their tails
// into the part that is fetched before anything shows: the phone shell carried the device form for the sake of one colour
// table, the world Archiv the year book's sheet for the sake of one field. scripts/check-gewicht.mjs weighs that after a
// build; this test names the import before one, without a bundler.
// Read by NAME, with regular expressions: from the main script, the phone shell and every world only the FIXED imports are
// followed (`import type`, `import { type A }` and `import()` bring no code along). Whatever then reaches src/ui/Sheet.tsx
// fails, with the chain of files that leads there. The fix is to move the shared piece into a file without a surface
// (src/lib/…, or a small file beside the sheet) or to fetch it as a part (src/ui/Lazy.tsx).
// Stricter than the bundler: an import that is only used as a type without saying so counts as an import here.
// The same walk keeps the main script light: the files in SPAET must not be reached from src/main.tsx at all.
import fs from 'node:fs'; import path from 'node:path';
const root = path.resolve(import.meta.dirname, '..');
let bad = 0, n = 0; const ok = (good, name, info = '') => { n++; if (!good) bad++; console.log(`${good ? 'ok  ' : 'FAIL'} ${name}${!good && info ? `   ${info}` : ''}`); };

const ZIEL = 'src/ui/Sheet.tsx';
/** leaks that are known and still open: entry → the file of the chain that is to be cut. Empty is the goal; an entry that is no longer true fails too. */
const BEKANNT = {};
/**
 * Files the main script must not reach over fixed imports: reckoning that only a world, a sheet or a part fetched later needs.
 * Each one sat in the main script once for the sake of one small function and weighed there. What the start really needs of
 * them stands in a small file of its own (src/lib/druckkern.ts, rollenkern.ts, druckstart.ts, aufgabentat.ts); the big file
 * hands the names on, never the other way round. `node scripts/gewicht-wer.mjs` names the file that brings new weight, without a build.
 * Not in the list: src/lib/erstertag.ts (src/lib/workspace.ts still takes `werkstattLeer` from it).
 */
const SPAET = [
  'src/lib/druckplan.ts', 'src/lib/rollenform.ts', 'src/lib/rollensuche.ts', 'src/lib/zahl.ts',   // (their early pieces: druckkern.ts, rollenkern.ts)
  'src/lib/unbekannterDruck.ts', 'src/lib/bambuRollen.ts',   // (what a Bambu printer reports: the store takes druckstart.ts, bambu.ts is handed the spool reckoning by live.ts)
  'src/lib/heuteplan.ts', 'src/lib/tabellen.ts',   // (the plan of the day: the store takes aufgabentat.ts; the tables of the forms: never handed on by src/types.ts)
  'src/lib/live.ts', 'src/lib/search.ts', 'src/lib/sicherung.ts',   // (fetched as parts: src/ui/Lazy.tsx, src/lib/cloud.ts)
  'src/lib/wetterrechnen.ts', 'src/lib/wettersatz.ts',   // (the weather pages' reckoning and words; what the start needs stays in weather.ts and wetterlage.ts)
];

// `import a, { b } from './x'`, `import './x'`, `export * from './x'`, `export { a } from './x'`, also over several lines
const IMPORT = /(?:^|;)[ \t]*(?:import\s+(?!type\b)(?:([\w$*,{}\s]+?)\s*from\s*)?|export\s+(?!type\b)(\*(?:\s+as\s+[\w$]+)?|\{[^}]*\})\s*from\s*)['"](\.[^'"]+)['"]/gm;
/** `{ type A, type B }`: nothing of it is left after the build */
const nurTypen = (names) => { const t = names.trim(); return /^\{[^}]*\}$/.test(t) && t.slice(1, -1).split(',').map((x) => x.trim()).filter(Boolean).every((x) => x.startsWith('type ')); };
/** the fixed imports of a source text, as written (relative ones only) */
const importe = (text) => [...text.matchAll(IMPORT)].filter((m) => !nurTypen(m[1] ?? m[2] ?? '')).map((m) => m[3]);
const datei = (from, spec) => { const base = path.resolve(path.dirname(from), spec); return ['', '.ts', '.tsx', '.js'].map((e) => base + e).find((p) => /\.(tsx?|js)$/.test(p) && fs.existsSync(p) && fs.statSync(p).isFile()); };
const cache = new Map();
const deps = (f) => { if (!cache.has(f)) cache.set(f, importe(fs.readFileSync(f, 'utf8')).map((s) => datei(f, s)).filter(Boolean)); return cache.get(f); };
const rel = (f) => path.relative(root, f).split(path.sep).join('/');
/** everything `entry` brings along: file → the file that imports it */
function tail(entry) { const by = new Map([[path.resolve(root, entry), null]]); const q = [...by.keys()]; while (q.length) { const f = q.shift(); for (const d of deps(f)) if (!by.has(d)) { by.set(d, f); q.push(d); } } return by; }
/** the chain of files from the entry to `ziel`, or undefined */
function weg(entry, ziel) { const by = tail(entry), end = path.resolve(root, ziel); if (!by.has(end)) return undefined; const kette = []; for (let c = end; c; c = by.get(c)) kette.unshift(rel(c)); return kette; }

// the reader itself: what it takes for an import and what not
const lies = (t) => importe(t).join(' ');
ok(lies("import { a } from './a';\nimport b, { c } from \"../b\";\nimport './c.css';\nexport * from './d';\nexport { e } from './e';") === './a ../b ./c.css ./d ./e', 'fixed imports and re-exports are read', lies("import { a } from './a';\nimport b, { c } from \"../b\";\nimport './c.css';\nexport * from './d';\nexport { e } from './e';"));
ok(lies("import {\n  a, type B,\n  c,\n} from './viele';") === './viele', 'an import over several lines is read');
ok(lies("import type { A } from './t';\nimport { type B, type C } from './u';\nexport type { D } from './v';\nconst m = () => import('./w');\ntype T = typeof import('./x');\nimport React from 'react';\n// import { z } from './y' in a comment after text") === '', 'types, import() and packages bring nothing along', lies("import type { A } from './t';\nimport { type B, type C } from './u';\nexport type { D } from './v';\nconst m = () => import('./w');\ntype T = typeof import('./x');\nimport React from 'react';\n// import { z } from './y' in a comment after text"));
ok(lies("import { type A, b } from './halb';") === './halb', 'one value among types keeps the import');

const entries = ['src/main.tsx', 'src/mobile/Mobile.tsx', ...fs.readdirSync(path.join(root, 'src/worlds')).filter((f) => f.endsWith('.tsx')).sort().map((f) => `src/worlds/${f}`)];
ok(entries.length >= 9 && entries.every((e) => fs.existsSync(path.join(root, e))), 'the main script, the phone shell and the worlds are there', entries.join(' '));
// the walk really walks: the main script reaches the store and the app, the shell its first page, and the host of the sheets reaches the frame
{ const haupt = tail('src/main.tsx'), has = (by, f) => by.has(path.resolve(root, f));
  ok(has(haupt, 'src/App.tsx') && has(haupt, 'src/store.ts') && haupt.size > 40, 'the walk from the main script reaches App and the store', `${haupt.size} files`);
  ok(has(tail('src/mobile/Mobile.tsx'), 'src/mobile/MHeute.tsx'), 'the walk from the phone shell reaches its first page');
  ok(!!weg('src/ui/SheetHost.tsx', ZIEL), 'the host of the sheets reaches the sheet frame (so a leak would be seen)');
  ok(!has(haupt, 'src/ui/SheetHost.tsx') && !has(haupt, 'src/mobile/Mobile.tsx'), 'what Lazy.tsx fetches as a part is not followed'); }

// what must stay late stays late: the main script reaches none of these files, and the check would see it if it did
ok(SPAET.length > 0 && SPAET.every((f) => fs.existsSync(path.join(root, f))), 'every file that must stay late is there', SPAET.filter((f) => !fs.existsSync(path.join(root, f))).join(' '));
{ const KLEIN = { 'src/lib/druckkern.ts': ['src/lib/druckplan.ts', 'src/lib/erstertag.ts', 'src/lib/zahl.ts'], 'src/lib/rollenkern.ts': ['src/lib/rollenform.ts', 'src/lib/rollensuche.ts'], 'src/lib/druckstart.ts': ['src/lib/unbekannterDruck.ts'], 'src/lib/aufgabentat.ts': ['src/lib/heuteplan.ts'] };
  const fehlt = Object.entries(KLEIN).flatMap(([klein, gross]) => [...(weg('src/main.tsx', klein) ? [] : [`src/main.tsx > ${klein}`]), ...gross.filter((g) => !weg(g, klein)).map((g) => `${g} > ${klein}`)]);
  ok(!fehlt.length, 'the big files hand on the names of the small ones, and the main script takes the small ones', fehlt.join(', '));
  ok(!/from\s*['"][^'"]*tabellen(\.ts)?['"]/.test(fs.readFileSync(path.join(root, 'src/types.ts'), 'utf8')), 'src/types.ts does not hand on the tables of the forms'); }
// (src/lib/bambu.ts stands in the main script and cannot import the reckoning of the spools: the part that loads the printers brings it and hands it over before it loads one)
{ const live = fs.readFileSync(path.join(root, 'src/lib/live.ts'), 'utf8'), bambu = fs.readFileSync(path.join(root, 'src/lib/bambu.ts'), 'utf8');
  ok(!!weg('src/lib/live.ts', 'src/lib/bambuRollen.ts') && /^setRollenwerk\(\{ rollenAbgleich, bibliothekAbgleich \}\);/m.test(live) && /export const setRollenwerk = /.test(bambu) && /\|\| !rollen\) return \{ neu: 0, geaendert: 0, ohneRest: 0 \};/.test(bambu), 'the part that loads the printers hands the spool reckoning to bambu.ts as it loads, and without it nothing is taken over'); }
for (const f of SPAET) { const kette = weg('src/main.tsx', f); ok(!kette, `the main script does not reach ${f}`, kette ? `${kette.join(' > ')}: take the piece the start needs from a small file of its own, or fetch the file as a part` : ''); }

for (const e of entries) {
  const kette = weg(e, ZIEL), bekannt = BEKANNT[e];
  if (bekannt) ok(!!kette && kette.includes(bekannt), `${e}: the known leak over ${bekannt} is still the one written down`, kette ? `it goes another way now: ${kette.join(' > ')}` : 'it is closed: take the entry out of BEKANNT');
  else ok(!kette, `${e} does not bring the sheet frame along`, kette ? `${kette.join(' > ')}: move the shared piece out of the sheet's file, or fetch it as a part (src/ui/Lazy.tsx)` : '');
}
console.log(bad ? `\n${bad} of ${n} FAILED` : `\nall ${n} passed`); process.exit(bad ? 1 : 0);
