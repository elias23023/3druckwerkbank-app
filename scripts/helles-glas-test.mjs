/** The light glass stays light (Runde 5, optik-01): no rule of the light tone darkens what lies behind a pane. Reads the template of the look, no browser.
 *  Every rule of the light tone counts, nested ones too (scripts/wasser/regeln.mjs), except the rules of the night: a selector that
 *  names the night OUTSIDE of :not(). `:not([data-night="true"])` is the rule of the DAY - the one that holds on the desktop,
 *  and the one this test once skipped. The same for the tone: `:not([data-wa-ton="klar"])` is a rule of the DARK tone. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { regeln, split } from './wasser/regeln.mjs';
const dir = new URL('../docs/wasser-look/vorlage/', import.meta.url);
const css = Object.fromEntries(fs.readdirSync(dir).filter((f) => f.endsWith('.css')).map((f) => [f, regeln(fs.readFileSync(new URL(f, dir), 'utf8'))]));
const KLAR = 'data-wa-ton="klar"';
/** a selector without what it denies: every :not(...) taken out, brackets inside it too */
const ohneNot = (sel) => { for (let i; (i = sel.indexOf(':not(')) >= 0;) { let d = 1, k = i + 5; for (; k < sel.length && d; k++) { if (sel[k] === '(') d++; else if (sel[k] === ')') d--; } sel = sel.slice(0, i) + sel.slice(k); } return sel; };
/** a selector with its :is() and :where() lists written out (a nested rule under "night, day" reads ":is(night, day) .a": the day counts) */
const flach = (sel) => { const at = /:(?:is|where)\(/.exec(sel); if (!at) return [sel]; let d = 1, k = at.index + at[0].length; for (; k < sel.length && d; k++) { if (sel[k] === '(') d++; else if (sel[k] === ')') d--; } return split(sel.slice(at.index + at[0].length, k - 1)).flatMap((one) => flach(sel.slice(0, at.index) + one + sel.slice(k))); };
/** the selector holds in the light tone: one of its parts names the tone outside of :not() */
const hell = (sel) => split(sel).flatMap((p) => flach(ohneNot(p))).some((p) => p.includes(KLAR));
/** a rule of the light tone by day: one part of its selector list names the tone and does not name the night (what stands in :not() is the opposite) */
const amTag = (sel) => split(sel).flatMap((p) => flach(ohneNot(p))).some((p) => p.includes(KLAR) && !/night="true"|data-nacht/.test(p));
/** a brightness as a number: .7 and 70% are the same */
const zahl = (n, prozent) => Number(n) / (prozent ? 100 : 1);
/** what darkens behind a pane in these rules: one line each */
const dunkler = (rules) => rules.filter((r) => amTag(r.sel)).flatMap(({ sel, body }) => {
  const out = []; const dunkel = /--gl-dunkel:\s*([\d.]+)(%?)/.exec(body); if (dunkel && zahl(dunkel[1], dunkel[2]) < 1) out.push(`${sel} darkens (--gl-dunkel ${dunkel[1]}${dunkel[2]})`);
  for (const f of body.matchAll(/(?:--k-filter|--gl-filter|--gk-blur|backdrop-filter):([^;]*)/g)) for (const m of f[1].matchAll(/brightness\(\s*([\d.]+)(%?)\s*\)/g)) if (zahl(m[1], m[2]) < 1) out.push(`${sel} darkens behind glass (${m[1]}${m[2]})`);
  return out;
});

// the reader sees what it must see
const TAG = ':root[data-wa-ton="klar"] [data-wasser="desktop"]:not([data-night="true"])', NACHT = ':root[data-wa-ton="klar"] [data-wasser="desktop"][data-night="true"]';
assert(amTag(TAG), 'a rule with :not([data-night="true"]) is a rule of the day');
assert(!amTag(NACHT) && !amTag(':root[data-wa-ton="klar"][data-nacht] .a'), 'a rule of the night is left out');
assert(amTag(`${NACHT} .a, ${TAG} .a`), 'a list with one part for the day counts');
assert(!amTag('[data-wasser="desktop"] .a'), 'a rule of the dark tone does not count');
assert(!amTag(':root:not([data-wa-ton="klar"]) [data-wasser] .a') && !hell(':root:not([data-wa-ton="klar"]) [data-wasser]'), 'a rule that denies the light tone is a rule of the dark tone');
assert(!amTag(':root[data-wa-ton="klar"] [data-wasser]:not(:where(.x, .y))[data-night="true"]'), 'brackets inside :not() do not hide the night behind it');
assert.equal(dunkler(regeln(`${NACHT}, ${TAG} { color: red; & .a { backdrop-filter: blur(2px) brightness(.9); } }`)).length, 1, 'a nested rule under a list of night and day is read: it holds by day');
assert.equal(dunkler(regeln(`${TAG} { --k-filter: blur(11px) brightness(70%); }`)).length, 1, 'a brightness in percent is read');
assert.equal(dunkler(regeln(`${TAG} { --k-filter: brightness(.9) blur(2px) brightness(1.4); }`)).length, 1, 'every brightness of a filter is read, not only the last');
assert.equal(dunkler(regeln(`${TAG} { --k-filter: blur(11px) brightness(148%); --gl-dunkel: 100%; }`)).length, 0, 'a light filter in percent passes');
assert.equal(dunkler(regeln(`${TAG} { --k-filter: blur(11px) brightness(.5); }`)).length, 1, 'the rule of the day is read');
assert.equal(dunkler(regeln(`${TAG} { --gk-blur: blur(14px) saturate(1.45) brightness(.84); }`)).length, 1, 'the filter of a button free over the scene is read as well');
// a button free over the scene takes --gk-blur; its value for both tones darkens (kern.css), so the light tone must name its own
assert(Object.values(css).flat().some((r) => hell(r.sel) && /--gk-blur:\s*var\(--k-filter\)/.test(r.body)), 'the light tone gives free buttons the one light filter (--gk-blur: var(--k-filter))');
assert.equal(dunkler(regeln(`:root[data-wa-ton="klar"] [data-wasser] { color: red; & .a { backdrop-filter: blur(2px) brightness(.9); } }`)).length, 1, 'a nested rule is read');
assert.equal(dunkler(regeln(`${NACHT} { --k-filter: brightness(.5); } ${TAG} { --k-filter: brightness(1.2); --gl-dunkel: 1; }`)).length, 0, 'the night and a light filter pass');

let klar = 0;
for (const [file, list] of Object.entries(css)) { klar += list.filter((r) => amTag(r.sel)).length; const d = dunkler(list); assert(!d.length, `${file}: ${d.join(' | ')}`); }
assert(klar > 5, 'the light tone was found');
// the filter of the desktop by day is among the rules that were read, and a darkening there is seen
const tag = css['bogenglas.css'].filter((r) => r.sel.includes('[data-wasser="desktop"]:not([data-night="true"])') && /--k-filter:/.test(r.body));
assert(tag.length && tag.every((r) => amTag(r.sel)), 'bogenglas.css: the filter of the desktop by day is a rule of the light tone');
assert(dunkler(tag.map((r) => ({ ...r, body: r.body.replace(/brightness\([\d.]+\)/, 'brightness(.5)') }))).length, 'bogenglas.css: a darker filter on the desktop by day would be seen');

const wert = (file, sel, name) => css[file].filter((r) => r.sel.includes(sel)).flatMap((r) => [...r.body.matchAll(new RegExp(`${name}:\\s*([^;]+)`, 'g'))].map((m) => m[1].trim()));
for (const [file, huelle] of [['desktop.css', 'desktop'], ['mobil.css', 'mobil']]) {
  assert.deepEqual(wert(file, `:root[data-wa-ton="klar"] [data-wasser="${huelle}"]`, '--gl-filter'), ['var(--k-filter)'], `${file}: every pane of the light tone takes the one light filter`);
  assert(css[file].some((r) => /(^|[^-])backdrop-filter:\s*var\(--gl-filter\)/.test(r.body)), `${file}: the fields take --gl-filter`);
}
const dunst = wert('kern.css', 'data-wa-ton="klar"', '--wa-abyss'); assert(dunst.length, 'kern.css: the light tone has its own mist');
for (const d of dunst) assert(d.split(',').every((n) => Number(n) > 200), `kern.css: the page under the bar of tabs sinks into light, not into ${d}`);

// A name made of a symbol colour (--rl-gut: var(--sym-ok)) is resolved where it is set. Set at the root of the look only, it keeps
// the pale colour of the dark tone on light glass: the light tone sets it again, where it makes the symbol colours dark.
const alle = Object.values(css).flat(), name = /(--[\w-]+):\s*[^;]*var\(--(?:sym|wx)-/g;
const ausZeichen = [...new Set(alle.filter((r) => !r.sel.includes(KLAR)).flatMap((r) => [...r.body.matchAll(name)].map((m) => m[1])))];
assert(ausZeichen.includes('--rl-gut') && ausZeichen.includes('--rl-fehl'), 'the marks of a spool\'s life line are made of symbol colours');
for (const n of ausZeichen) assert(alle.some((r) => hell(r.sel) && new RegExp(`(^|[;\\s])${n}:`).test(r.body)), `${n} is made of a symbol colour at the root of the look: the light tone must set it again (it kept the pale colour of the dark tone)`);
console.log('helles-glas ok');
