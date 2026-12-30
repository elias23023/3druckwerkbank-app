// The files of the look keep their order and their border (no browser, no build):  node scripts/look-dateien-test.mjs
//
// Why: between November and the end of December 217 rules without the look's root ("[data-wasser") stood in the look files.
// In the build they followed the app's stylesheets and won over them, and every tool that takes the look out or puts another
// one in (scripts/wasser/lib.mjs, lookStart) stopped: the desktop checks did not run for weeks. This test says so at once.
//   - every rule of a look file names the look's root or the tone (scripts/wasser/dateien.mjs, strangers);
//   - no stylesheet of the app names "[data-wasser" (the tools take the first mention for the beginning of the look);
//   - the copies in src/wasser are the template, none is missing, none is left over;
//   - src/wasser/wasser.ts imports the app's stylesheets first, then the look in the order of the list.
import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';
import { STYLES, SCRIPT, strangers } from './wasser/dateien.mjs';
const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), rd = (f) => fs.readFileSync(path.join(REPO, f), 'utf8');
let bad = 0, n = 0; const say = (ok, name, info = '') => { n++; if (!ok) bad++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${!ok && info ? '   ' + info : ''}`); };
const V = 'docs/wasser-look/vorlage', W = 'src/wasser', bare = (css) => css.replace(/\/\*[^]*?\*\//g, '');

// the tool that finds them sees what it must see
say(strangers('.a { color: red } @media (min-width: 1px) { .b { color: red } [data-wasser] .c { color: red } }').length === 2, 'strangers() finds a rule without the root, also inside @media');
say(strangers('[data-wasser="mobil"] .a { color: red } :root[data-wa-ton="klar"] .b { color: red } @keyframes x { from { top: 0 } } @property --y { syntax: "<number>"; inherits: false; initial-value: 0 }').length === 0, 'strangers() leaves rules of the look, @keyframes and @property alone');

for (const f of STYLES) { const s = strangers(rd(`${V}/${f}`)); say(!s.length, `${f}: every rule belongs to the look`, `${s.length} do not, first: "${s[0]}" (layout and sizes belong into src/styles)`); }
const walk = (d) => fs.readdirSync(path.join(REPO, d), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? (`${d}/${e.name}` === W ? [] : walk(`${d}/${e.name}`)) : e.name.endsWith('.css') ? [`${d}/${e.name}`] : []));
const named = walk('src').filter((f) => bare(rd(f)).includes('[data-wasser')); say(!named.length, 'no stylesheet of the app names [data-wasser', named.join(', '));

const off = [...STYLES.map((f) => [f, f]), SCRIPT].filter(([a, b]) => !fs.existsSync(path.join(REPO, W, b)) || rd(`${W}/${b}`).replace(/^\/\* Kopie[^\n]*\n/, '') !== rd(`${V}/${a}`)).map(([, b]) => b);
say(!off.length, 'the copies in src/wasser are the template', `${off.join(', ')}: node scripts/wasser/uebernehmen.mjs`);
for (const d of [V, W]) { const rest = fs.readdirSync(path.join(REPO, d)).filter((f) => f.endsWith('.css') && !STYLES.includes(f)); say(!rest.length, `${d}: no stylesheet that the list does not know`, rest.join(', ')); }

const imports = [...rd(`${W}/wasser.ts`).matchAll(/^import '([^']+\.css)';/gm)].map((m) => m[1]), first = imports.findIndex((f) => f.startsWith('./'));
say(imports.slice(first).join() === STYLES.map((f) => './' + f).join(), 'wasser.ts imports the look last, in the order of scripts/wasser/dateien.mjs', imports.slice(first).join(', '));
say(imports[first - 1] === '../styles/teile/index.css', 'the parts (src/styles/teile) are the app\'s last stylesheet, right before the look', String(imports[first - 1]));
console.log(bad ? `\n${bad} of ${n} FAILED` : `\nall ${n} passed`); process.exit(bad ? 1 : 0);
