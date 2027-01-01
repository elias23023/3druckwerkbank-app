// At rest nothing draws (hard rule 13): every endless loop of a stylesheet hangs on the look's switch --wa-lauf.
//   node scripts/ruhe-test.mjs
// The look sets --wa-lauf to paused after about 30 s without input and behind an open sheet. A loop that does not read it
// goes on painting: the snowfall of the scene (.wfx--snow) did so for weeks, over the whole stage, in every frame.
// Read without a browser, so by NAME: a loop is held when its own rule says
//   animation-play-state: var(--wa-lauf, running) !important
// or when a rule that says so ends like it, from the last class on (".stage :is(.cloudbank, …)" holds ".cloudbank"), also
// without the "--modifier" of the loop (".season-fx i" holds ".season-fx--pollen i"), or names its block with a star
// (".wb *" holds ".wb__rays" and ".wb__rain line"). The switch is not inherited: ".a" holds neither ".a::before" nor
// ".a i", and ".wb *" holds neither ".wb" itself nor a pseudo-element.
// NOT read here: whether a loop stops with data-motion="reduziert", and a loop whose count comes out of a variable.
// What the page really does is measured in the browser: scripts/wasser/pruefen.mjs (no loop runs at rest).
import fs from 'node:fs'; import path from 'node:path';
import { regeln, split } from './wasser/regeln.mjs';
const root = path.resolve(import.meta.dirname, '..');
let bad = 0, n = 0; const ok = (good, name, info = '') => { n++; if (!good) bad++; console.log(`${good ? 'ok  ' : 'FAIL'} ${name}${!good && info ? `   ${info}` : ''}`); };

const SWITCH = /animation-play-state:\s*var\(--wa-lauf\b[^;]*!important/, LOOP = /(?:^|[;\s])animation(?:-iteration-count)?:[^;]*\binfinite\b/;
/** the rule holds its own loop: the switch with !important, or written after the shorthand `animation:` (which would set it back to running) */
const selbst = (body) => SWITCH.test(body) || /animation-play-state:\s*var\(--wa-lauf\b/.test(body.slice(body.lastIndexOf('animation:') + 1));
const named = (sel, cls) => new RegExp(`${cls.replace(/[.]/g, '\\.')}(?![\\w-])`).test(sel);
/** a selector with its :is() and :where() lists written out: ".s :is(.a, .b i)" reads ".s .a" and ".s .b i" */
function flach(sel) {
  const at = /:(?:is|where)\(/.exec(sel); if (!at) return [sel.replace(/\s+/g, ' ').trim()];
  let d = 1, k = at.index + at[0].length; for (; k < sel.length && d; k++) { if (sel[k] === '(') d++; else if (sel[k] === ')') d--; }
  return split(sel.slice(at.index + at[0].length, k - 1)).flatMap((one) => flach(sel.slice(0, at.index) + one + sel.slice(k)));
}
/** how a selector ends: from its last class on (".stage .season-fx i" ends ".season-fx i") */
const ende = (sel) => { const i = sel.lastIndexOf('.'); return i < 0 ? '' : sel.slice(i).replace(/\s*([>+~])\s*/g, ' $1 '); };
/** the endless loops among these rules that no switch holds: their selectors */
function offen(rules) {
  const switches = rules.filter((r) => SWITCH.test(r.body)).flatMap((r) => split(r.sel)).flatMap(flach);
  const ends = new Set(switches.map(ende).filter(Boolean)), stars = switches.map((s) => /(\.[\w-]+)\s+\*$/.exec(s)?.[1]).filter(Boolean);
  const held = (part) => flach(part).every((p) => {
    const e = ende(p); if (!e) return false;
    if (ends.has(e) || ends.has(e.replace(/--[\w-]+/g, ''))) return true;
    return !p.includes('::') && stars.some((b) => (p.match(/\.[\w-]+/g) ?? []).some((c) => c.startsWith(`${b}__`)) || new RegExp(`${b.replace(/[.]/g, '\\.')}(?![\\w-])[^ ]* +[^ ]`).test(p));
  });
  return rules.filter((r) => LOOP.test(r.body) && !selbst(r.body)).flatMap((r) => split(r.sel).filter((p) => !held(p)));
}

// the reader sees what it must see
const probe = (css) => offen(regeln(css)).join(' | ');
ok(probe('.a { animation: x 9s linear infinite; }') === '.a', 'a loop without the switch is found');
ok(probe('.a { animation: x 9s linear infinite; animation-play-state: var(--wa-lauf, running) !important; }') === '', 'a loop with the switch in its own rule is held');
ok(probe('.a { animation: x 9s linear infinite; animation-play-state: var(--wa-lauf); }') === '', 'the switch after the shorthand of the same rule holds it too');
ok(probe('.a { animation-play-state: var(--wa-lauf, running); animation: x 9s linear infinite; }') === '.a', 'the switch BEFORE the shorthand does not: the shorthand sets it back to running');
ok(probe('.s .a { animation-play-state: var(--wa-lauf, running); } .a { animation: x 9s linear infinite; }') === '.a', 'another rule holds a loop only with !important');
ok(probe('.s :is(.a, .b i) { animation-play-state: var(--wa-lauf, running) !important; } .a { animation: x 1s infinite; } .b--rot i { animation: y 1s infinite; } .c { animation: z 1s infinite; }') === '.c', 'a rule that names the class holds it, also with a modifier; another class stays open');
ok(probe('.w * { animation-play-state: var(--wa-lauf, running) !important; } .w__strahl { animation: x 1s infinite; } .w__regen line { animation: y 1s infinite; } .wx { animation: z 1s infinite; }') === '.wx', 'a block with a star holds its parts, not a neighbour with a longer name');
ok(probe('.p { & i { animation: x 1s infinite; } } @media (min-width: 1px) { .q { animation: y 1s infinite; } } @keyframes x { to { top: 0 } }') === '.p i | .q', 'nested rules and rules inside @media are read');
ok(probe('.a { animation: x 1s 3; transition: opacity 1s; }') === '', 'an animation that ends is no loop');
ok(probe('.a { animation: x 1s; animation-iteration-count: infinite; }') === '.a', 'a loop written with animation-iteration-count is found');
ok(probe('.s .a { animation-play-state: var(--wa-lauf, running) !important; } .a::before { animation: x 1s infinite; } .a i { animation: y 1s infinite; }') === '.a::before | .a i', 'the switch is not inherited: it holds neither the pseudo-element nor a child of its class');
ok(probe('.w * { animation-play-state: var(--wa-lauf, running) !important; } .w { animation: x 1s infinite; } .w__a::after { animation: y 1s infinite; } .w svg { animation: z 1s infinite; }') === '.w | .w__a::after', 'a star holds the children of its block, not the block itself and no pseudo-element');
ok(probe('.s .a--rot { animation-play-state: var(--wa-lauf, running) !important; } .a--blau { animation: x 1s infinite; } .a--rot { animation: y 1s infinite; }') === '.a--blau', 'a switch at one modifier does not hold another');

// the app's own stylesheets and the template of the look (the copies in src/wasser are the template: look-dateien-test)
const files = []; const walk = (d) => { for (const e of fs.readdirSync(path.join(root, d), { withFileTypes: true })) { const f = `${d}/${e.name}`; if (e.isDirectory()) { if (f !== 'src/wasser') walk(f); } else if (e.name.endsWith('.css')) files.push(f); } };
walk('src'); walk('docs/wasser-look/vorlage');
const rules = files.flatMap((f) => regeln(fs.readFileSync(path.join(root, f), 'utf8')));
const loops = rules.filter((r) => LOOP.test(r.body));
ok(loops.length >= 20, 'the loops of the app were found', `only ${loops.length}`);
ok(loops.some((r) => named(r.sel, '.wfx--snow')) && loops.some((r) => named(r.sel, '.cloudbank')), 'among them the snowfall and the clouds of the scene');
const open = offen(rules);
ok(!open.length, 'every endless loop rests with the water (--wa-lauf)', `${open.join(' | ')}: add "animation-play-state: var(--wa-lauf, running) !important"`);
console.log(bad ? `\n${bad} of ${n} FAILED` : `\nall ${n} passed`); process.exit(bad ? 1 : 0);
