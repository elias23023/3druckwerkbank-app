// The weight of the app as it is sent (gzip), after every build (package.json "build"). Above a limit the build stops: what comes before the first picture grew
// unnoticed from round to round, because every new import of an early file brings its whole tail along.
// usage: node scripts/check-gewicht.mjs [dist]
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { gzipSync } from 'node:zlib';

const dir = process.argv[2] ?? 'dist';
// kB gzip, about 5 % above what the build of 1 January 2027 weighed (in brackets)
const GRENZEN = { haupt: 200, stil: 96, handy: 315, tisch: 228, alle: 540 };

const read = (f) => { const p = path.join(dir, f); if (!existsSync(p)) { console.error(`check-gewicht: ${p} fehlt. Zuerst bauen: npx vite build`); process.exit(1); } return readFileSync(p); };
const kb = (files) => [...files].reduce((sum, f) => sum + gzipSync(read(f), { level: 9 }).length, 0) / 1000;
const html = String(read('index.html'));
const attr = (tag, name) => new RegExp(`${name}="([^"]*)"`).exec(tag)?.[1] ?? '';
const file = (tag, name) => attr(tag, name).replace(/^\//, '');
const main = [...html.matchAll(/<script[^>]*type="module"[^>]*>/g)].map((m) => file(m[0], 'src')).filter(Boolean);
const css = [...html.matchAll(/<link[^>]*rel="stylesheet"[^>]*>/g)].map((m) => file(m[0], 'href'));
const pre = [...html.matchAll(/<link[^>]*rel="modulepreload"[^>]*>/g)].map((m) => ({ f: file(m[0], 'href'), media: attr(m[0], 'media') }));
if (!main.length || !css.length) { console.error('check-gewicht: in index.html steht kein Skript oder kein Stylesheet.'); process.exit(1); }
// everything every page needs: the script itself, what it imports at once, and a preload without a condition. So moving code into a second early file wins nothing here.
const early = new Set();
const add = (f) => { if (early.has(f)) return; early.add(f); for (const m of String(read(f)).matchAll(/(?:^|[;}\s])(?:import|export)\s*(?:[\w$*{][^"'();]*?\bfrom\s*)?["']\.\/([^"']+\.js)["']/g)) add(path.posix.join(path.posix.dirname(f), m[1])); };
main.forEach(add); pre.filter((p) => !p.media).forEach((p) => add(p.f));
const desk = pre.filter((p) => p.media.startsWith('not')), phone = pre.filter((p) => p.media && !p.media.startsWith('not'));
if (!desk.length || !phone.length) { console.error('check-gewicht: index.html lädt Handy-Hülle und Startwelt nicht mehr vor (shellPreload in vite.config.ts).'); process.exit(1); }

const rows = [
  ['haupt', 'Hauptskript, auf jeder Seite', kb(early)],
  ['stil', 'Stylesheet', kb(css)],
  ['handy', 'Skripte vor dem ersten Bild, Handy', kb(new Set([...early, ...phone.map((p) => p.f)]))],
  ['tisch', 'Skripte vor dem ersten Bild, Schreibtisch', kb(new Set([...early, ...desk.map((p) => p.f)]))],
  ['alle', 'alle Skripte zusammen', kb(readdirSync(path.join(dir, 'assets')).filter((f) => f.endsWith('.js')).map((f) => `assets/${f}`))],
];
const de = (n) => n.toFixed(1).replace('.', ',');
const over = rows.filter(([k, , n]) => n > GRENZEN[k]);
console.log(`check-gewicht (kB gzip, Grenze): ${rows.map(([k, name, n]) => `${name} ${de(n)} (${GRENZEN[k]})`).join(' · ')}`);
if (over.length) {
  for (const [k, name, n] of over) console.error(`check-gewicht: ${name} wiegt ${de(n)} kB, erlaubt sind ${GRENZEN[k]}.`);
  console.error(over.some(([k]) => k === 'stil')
    ? 'Was tun: im Stylesheet Regeln löschen, deren Klasse in src niemand mehr nennt (eine zweite Datei hilft nicht, docs/regeln/look.md).'
    : 'Was tun: nachsehen, welcher neue Import in einer frühen Datei (App, Hülle, Startwelt, Store) das Gewicht bringt, und ihn als Teil nach src/ui/Lazy.tsx verlegen. Für das Hauptskript nennt `node scripts/gewicht-wer.mjs` die Dateien, von denen der Start nur ein Stück braucht, und wer sie holt. Die Grenze in scripts/check-gewicht.mjs nur heben, wenn es beim Start wirklich gebraucht wird.');
  process.exit(1);
}
