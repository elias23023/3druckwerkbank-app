// node scripts/has-regeln-test.mjs
// Two kinds of :has() rules make every new or removed element restyle the WHOLE page (Chromium, measured on 30.12.: one <span>
// on Material restyled 1 448 elements, opening the settings 19 600; without these rules 0 and 4 400):
//   (a) ":not(" inside the argument of a :has(): the browser can no longer tell which elements matter, so every one does;
//   (b) a rule that goes on after a :has() to a child or descendant named by nothing (":has(…) > :not(.on)", ":has(…) *"):
//       then no element can be left out when the answer may have changed.
// Either kind alone is harmless; both together are not, and one of each is enough. So neither is allowed: name the state with a
// class or a data attribute, name the child by class or tag. Reads the template of the look and the app's stylesheets.
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const close = (s, i) => { let d = 0; for (; i < s.length; i++) { if (s[i] === '(') d++; else if (s[i] === ')' && !--d) return i; } return s.length; };   // i: at "(" -> its ")"
const split = (s, at) => { const out = []; let d = 0, from = 0; for (let i = 0; i < s.length; i++) { if ('(['.includes(s[i])) d++; else if (')]'.includes(s[i])) d--; else if (!d && at(s[i])) { out.push(s.slice(from, i)); from = i + 1; } } out.push(s.slice(from)); return out.map((x) => x.trim()).filter(Boolean); };
/** named by a class, id, tag or attribute (looked for inside :is() and :where() too: every branch needs one) */
export const named = (compound) => { let s = compound, inner = false; for (let m; (m = /:(is|where|not|has|nth-[\w-]+)\(/.exec(s));) { const e = close(s, m.index + m[0].length - 1); if ((m[1] === 'is' || m[1] === 'where') && split(s.slice(m.index + m[0].length, e), (c) => c === ',').every((x) => named(split(x, (c) => ' >+~'.includes(c)).pop() ?? ''))) inner = true; s = s.slice(0, m.index) + s.slice(e + 1); } return inner || /[.#[&]|^[a-z]/i.test(s.replace(/::?[\w-]+/g, '')); };
export function faults(css) {
  const out = []; const bare = css.replace(/\/\*[^]*?\*\//g, '').replace(/"[^"]*"/g, '""');
  for (const m of bare.matchAll(/([^{};]+)\{/g)) { const head = m[1].trim(); if (head.startsWith('@') || !head.includes(':has(')) continue;
    for (const sel of split(head, (c) => c === ',')) {
      for (const h of sel.matchAll(/:has\(/g)) if (sel.slice(h.index, close(sel, h.index + 4)).includes(':not(')) { out.push(`(a) :not() inside :has(): ${sel}`); break; }
      const parts = split(sel, (c) => ' >+~\n'.includes(c)); const last = parts.pop() ?? '';
      if (parts.some((p) => p.includes(':has(')) && !named(last)) out.push(`(b) after :has() a child named by nothing: ${sel}`);
    } }
  return out;
}
let bad = 0; const eq = (what, got, want) => { if (got !== want) { bad++; console.error(`!! ${what}: ${got}, expected ${want}`); } };
// the reader itself
eq('(a)', faults('.x:has(> .a:not(.b)) .y { color: red }').length, 1); eq('(b)', faults('.p:has(> b) > :not(.on, .off) { color: red }').length, 1); eq('(b) in :is()', faults('[data-x] :is(.s, .p:has(> b):not(.f)) > :not(.on) { color: red }').length, 1); eq('(b) star', faults('.p:has(b) * { color: red }').length, 1);
eq('allowed: subject', faults('.m:has(+ .m) { } .a:not(:has(.b)) { } .p:has(> b):not(.f) { }').length, 0); eq('allowed: named child', faults('.p:has(> b) > b, .p:has(> b) :is(.a, i), .p:has(> b) > .c:nth-child(2):not(.d) { }').length, 0); eq('(b) one branch unnamed', faults('.p:has(> b) > :is(.a, :first-child) { }').length, 1);
const files = ['docs/wasser-look/vorlage', 'src/styles', 'src/mobile'].flatMap((d) => fs.readdirSync(path.join(REPO, d), { recursive: true }).filter((f) => String(f).endsWith('.css')).map((f) => `${d}/${f}`));
for (const f of files) for (const x of faults(fs.readFileSync(path.join(REPO, f), 'utf8'))) { bad++; console.error(`!! ${f}: ${x.replace(/\s+/g, ' ').slice(0, 220)}`); }
if (bad) { console.error(`${bad} :has() rule(s) that make every new element restyle the whole page (see the head of this file)`); process.exit(1); }
console.log(`has-regeln: ${files.length} Stylesheets, keine Regel, die bei jedem neuen Element die ganze Seite neu rechnen lässt`);
