/** The light glass stays light (Runde 5, optik-01): no rule of the light tone darkens what lies behind a pane. Reads the template of the look, no browser. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
const dir = new URL('../docs/wasser-look/vorlage/', import.meta.url);
const rules = (css) => [...css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => ({ sel: m[1].trim(), body: m[2] }));
const css = Object.fromEntries(fs.readdirSync(dir).filter((f) => f.endsWith('.css')).map((f) => [f, rules(fs.readFileSync(new URL(f, dir), 'utf8'))]));
let klar = 0;
for (const [file, list] of Object.entries(css)) for (const { sel, body } of list) {
  if (!sel.includes('data-wa-ton="klar"') || /night="true"|data-nacht/.test(sel)) continue; klar++;
  const dunkel = /--gl-dunkel:\s*([\d.]+)/.exec(body); assert(!dunkel || Number(dunkel[1]) >= 1, `${file}: ${sel} darkens (--gl-dunkel ${dunkel?.[1]})`);
  for (const m of body.matchAll(/(?:--k-filter|--gl-filter|backdrop-filter):[^;]*brightness\(([\d.]+)\)/g)) assert(Number(m[1]) >= 1, `${file}: ${sel} darkens behind glass (${m[1]})`);
}
assert(klar > 5, 'the light tone was found');
const wert = (file, sel, name) => css[file].filter((r) => r.sel.includes(sel)).flatMap((r) => [...r.body.matchAll(new RegExp(`${name}:\\s*([^;]+)`, 'g'))].map((m) => m[1].trim()));
for (const [file, huelle] of [['desktop.css', 'desktop'], ['mobil.css', 'mobil']]) {
  assert.deepEqual(wert(file, `:root[data-wa-ton="klar"] [data-wasser="${huelle}"]`, '--gl-filter'), ['var(--k-filter)'], `${file}: every pane of the light tone takes the one light filter`);
  assert(css[file].some((r) => /(^|[^-])backdrop-filter:\s*var\(--gl-filter\)/.test(r.body)), `${file}: the fields take --gl-filter`);
}
const dunst = wert('kern.css', 'data-wa-ton="klar"', '--wa-abyss'); assert(dunst.length, 'kern.css: the light tone has its own mist');
for (const d of dunst) assert(d.split(',').every((n) => Number(n) > 200), `kern.css: the page under the bar of tabs sinks into light, not into ${d}`);
console.log('helles-glas ok');
