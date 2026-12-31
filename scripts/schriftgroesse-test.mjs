// „Schrift: Groß“ (src/lib/schriftgroesse.ts) and the floor of all sizes. node scripts/schriftgroesse-test.mjs
import fs from 'node:fs'; import path from 'node:path';
const root = path.resolve(import.meta.dirname, '..');
const { groesser, groesseAusKurzform, fliessend, ohneFeste, ZUGABE, DECKEL, WIDE_W, WIDE_H } = await import('../src/lib/schriftgroesse.ts');
let bad = 0; const ok = (name, got, want) => { const good = got === want; if (!good) bad++; console.log(`${good ? 'ok  ' : 'FAIL'} ${name}${good ? '' : `: ${got}, expected ${want}`}`); };
const plus = (v) => `calc(${v} + min(${v}, ${DECKEL}px) * var(--g-zugabe, ${ZUGABE}))`;
const g = await import('../src/lib/groesse.ts'); ok('the threshold of the fixed stage is the one of groesse.ts', `${WIDE_W}x${WIDE_H}`, `${g.WIDE_W}x${g.WIDE_H}`);
ok('px grows', groesser('13px'), plus('13px'));
ok('a token grows', groesser('var(--g-12)'), plus('var(--g-12)'));
ok('clamp grows as a whole', groesser('clamp(14px, 1.3cqw, 22px)'), plus('clamp(14px, 1.3cqw, 22px)'));
for (const v of ['.9em', '90%', 'inherit', '0', 'smaller', '']) ok(`„${v}“ follows its parent`, groesser(v), undefined);
ok('the size in a font shorthand', groesseAusKurzform('600 max(12px, calc(var(--u) * 2.9)) / 1.15 var(--font)'), 'max(12px, calc(var(--u) * 2.9))');
ok('the token in a font shorthand', groesseAusKurzform('570 var(--g-12)/1.2 var(--display)'), 'var(--g-12)');
ok('no size in „inherit“', groesseAusKurzform('inherit'), undefined);
ok('a list without letters of a picture grows as it is', ohneFeste('.xs, .m-shell :is(.a, .b)'), undefined);
ok('a joined list: the letters of a picture stay behind', ohneFeste('.m-main .xs, .stage .tk__wx > .xs, :is(.a, .b) i')?.join(' | '), '.m-main .xs | :is(.a, .b) i');
const weg = fliessend('(min-width: 1600px) and (min-height: 906px)');
ok('the fixed stage steps back', /1600|906/.test(weg ?? '1600'), false);
ok('the flowing page is on at every size', fliessend('(min-width: 901px) and ((max-width: 1599px) or (max-height: 905px))'), '(min-width: 901px) and ((max-width: 99999px) or (max-height: 99999px))');
ok('range syntax of a build', fliessend('(width >= 1600px) and (height >= 906px)'), '(width >= 99999px) and (height >= 99999px)');
ok('other queries stay', fliessend('(max-width: 900px)'), undefined);

// There and back on a page of three rules. A rule of the shorthand with var() beside other words must keep them: the browser's
// cssText does not show them any more, so written back as a text it lost the weight and the family (every heading fell to Inter 400).
{
  class CSSStyleRule { constructor(sel, words) { this.selectorText = sel; const m = new Map(Object.entries(words)); this.m = m; this.style = { getPropertyValue: (n) => m.get(n) ?? '', getPropertyPriority: () => '', setProperty: (n, v) => { m.set(n, v); if (n === 'font') for (const k of ['font-size', 'font-weight', 'font-variant-numeric']) m.delete(k); }, removeProperty: (n) => { const v = m.get(n) ?? ''; m.delete(n); return v; }, get cssText() { return 'half of it'; }, set cssText(v) { m.clear(); m.set('lost', v); } }; } }
  class CSSMediaRule { constructor(q) { this.media = { mediaText: q }; this.cssRules = []; } }
  const rules = [new CSSStyleRule('h2', { 'font-size': '18px', 'font-weight': '600' }), new CSSStyleRule('h3', { font: '570 var(--g-12)/1.2 var(--display)', 'font-variant-numeric': 'tabular-nums' }), new CSSMediaRule('(min-width: 1600px)')];
  const wie = () => JSON.stringify(rules.map((r) => (r.m ? [...r.m].filter(([, v]) => v).sort() : r.media.mediaText)));
  Object.assign(globalThis, { CSSStyleRule, CSSMediaRule, document: { documentElement: { toggleAttribute() {} }, styleSheets: [{ cssRules: rules }] } });
  const { schriftGross } = await import('../src/lib/schriftgroesse.ts'); const vorher = wie();
  schriftGross(true); ok('Groß changes the rules in place', wie() !== vorher && rules[0].m.get('font-size') === plus('18px') && rules[1].m.get('font-size') === plus('var(--g-12)'), true);
  schriftGross(false); ok('Normal puts back exactly what stood there', wie(), vorher);
}

// The floor: no stylesheet names a size under 12 px. (Letters inside a drawing or a picture are listed; em and % follow their parent.)
const BILD = /inseluhr|island__tafel|\.mi\b|\.mi-|tk-|photo|frame|kbd|\.wa-/;
const klein = []; const walk = (d) => { for (const e of fs.readdirSync(path.join(root, d), { withFileTypes: true })) { const f = `${d}/${e.name}`; if (e.isDirectory()) walk(f); else if (e.name.endsWith('.css')) datei(f); } };
const datei = (f) => { const css = fs.readFileSync(path.join(root, f), 'utf8').replace(/\/\*[\s\S]*?\*\//g, ''); for (const m of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) for (const g of m[2].matchAll(/font(?:-size)?:\s*([^;]+)/g)) { const px = /(?:^|\s|\()(\d*\.?\d+)px/.exec(g[1]); if (px && Number(px[1]) < 12 && !BILD.test(m[1])) klein.push(`${f}: ${m[1].trim().slice(0, 60)} ${g[1].trim().slice(0, 40)}`); } };
walk('src/styles'); walk('docs/wasser-look/vorlage'); datei('src/mobile/mobile.css');
ok('no font-size under 12 px (use var(--g-12))', klein.join(' | '), '');
if (bad) { console.error(`${bad} failed`); process.exit(1); }
console.log('schriftgroesse: all passed');
