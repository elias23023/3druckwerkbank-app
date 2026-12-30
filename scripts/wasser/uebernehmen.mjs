// Holt die Vorlage des Wasser-Looks in die App: kopiert die Stylesheets und das Skript aus
// docs/wasser-look/vorlage nach src/wasser. Die Kopien nie von Hand ändern; die Quelle ist die Vorlage.
//
//   node scripts/wasser/uebernehmen.mjs
//
// Das Skript heißt in der App wasser-skript.js (nicht wasser.js: neben wasser.ts fände ein Import ohne Endung
// sonst die .js zuerst, siehe Kopf von wasser.js).
// Danach: npm run build (die Werkzeuge messen den eingebauten Look erst nach dem Build) und  git status --short src/wasser
import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';
import { STYLES, SCRIPT, strangers } from './dateien.mjs';
if (process.argv.length > 2) { console.error(`!! uebernehmen.mjs kennt keine Schalter und keine Wörter: ${process.argv.slice(2).join(' ')}`); process.exit(2); }
const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const FROM = path.join(REPO, 'docs/wasser-look/vorlage'), TO = path.join(REPO, 'src/wasser');
const HEAD = '/* Kopie – nicht von Hand ändern. Quelle: docs/wasser-look/vorlage. Neu holen: node scripts/wasser/uebernehmen.mjs */\n';
fs.mkdirSync(TO, { recursive: true });
// Which stylesheets belong to the look, and in which order: scripts/wasser/dateien.mjs (one list for all tools).
// Before anything is copied, every stylesheet is read: a rule that names neither the look's root ("[data-wasser") nor the
// tone ("data-wa-ton") is a rule of the APP. In the build it would follow the look and win over it, and the tools would
// stop ("the look does not come LAST"). Such a rule belongs into the app's stylesheets (src/styles/, loaded before the
// look); nothing is copied until it is gone from the template.
const fremd = STYLES.flatMap((name) => strangers(fs.readFileSync(path.join(FROM, name), 'utf8')).map((head) => `${name}: ${head}`));
if (fremd.length) { console.error(`!! ${fremd.length} Regel(n) in der Vorlage nennen weder [data-wasser noch data-wa-ton. Das sind Regeln der App (Aufbau, Größen): nach src/styles/ damit, sie werden vor dem Look geladen. Nichts kopiert.\n` + fremd.slice(0, 12).map((x) => '   ' + x).join('\n') + (fremd.length > 12 ? `\n   … und ${fremd.length - 12} weitere` : '')); process.exit(1); }
for (const [from, to] of [...STYLES.map(name => [name, name]), SCRIPT]) {
  fs.writeFileSync(path.join(TO, to), HEAD + fs.readFileSync(path.join(FROM, from), 'utf8'));
  console.log(`${from} -> src/wasser/${to}`);
}
// what else lies there: a stylesheet in the template or among the copies that the list does not know, and the order of the
// imports in src/wasser/wasser.ts (it IS the order of the build)
const rest = (dir) => fs.readdirSync(dir).filter((f) => f.endsWith('.css') && !STYLES.includes(f));
for (const f of rest(FROM)) console.error(`!! docs/wasser-look/vorlage/${f} steht nicht in scripts/wasser/dateien.mjs: Es wird nicht kopiert.`);
for (const f of rest(TO)) console.error(`!! src/wasser/${f} gehört nicht mehr zum Look (nicht in scripts/wasser/dateien.mjs): Datei und Import in src/wasser/wasser.ts entfernen.`);
const hook = path.join(TO, 'wasser.ts');
if (fs.existsSync(hook)) { const imports = [...fs.readFileSync(hook, 'utf8').matchAll(/^import '\.\/([\w-]+\.css)';/gm)].map((m) => m[1]); if (imports.join() !== STYLES.join()) console.error(`!! src/wasser/wasser.ts importiert die Stylesheets des Looks anders als scripts/wasser/dateien.mjs sie nennt:\n   wasser.ts:   ${imports.join(', ')}\n   dateien.mjs: ${STYLES.join(', ')}`); }
