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
// Every rule is read, also one that holds nested rules (scripts/wasser/regeln.mjs), and every px number of a value counts:
// min() can fall to its smallest one, max() not below its largest, clamp() not below its first.
const BILD = /inseluhr|island__tafel|\.mi\b|\.mi-|tk-|photo|frame|kbd|\.wa-/;
const { regeln } = await import('./wasser/regeln.mjs');
const teile = (s) => { const out = []; let d = 0, from = 0; for (let i = 0; i < s.length; i++) { if (s[i] === '(') d++; else if (s[i] === ')') d--; else if (s[i] === ',' && !d) { out.push(s.slice(from, i)); from = i + 1; } } out.push(s.slice(from)); return out; };
/** how small a size can get, as far as its px numbers tell (undefined: it names none) */
const untergrenze = (wert) => {
  const v = wert.replace(/!important/, '').trim(), f = /^(min|max|clamp|var)\((.*)\)$/s.exec(v);
  if (f && [...f[2]].reduce((d, c) => (d < 0 ? d : c === '(' ? d + 1 : c === ')' ? d - 1 : d), 0) === 0) {   // one function around the whole value
    const arg = teile(f[2]), px = arg.map(untergrenze).filter((n) => n !== undefined);
    if (f[1] === 'var') return arg.length > 1 ? untergrenze(arg.slice(1).join(',')) : undefined;
    if (f[1] === 'clamp' && untergrenze(arg[0]) !== undefined) return untergrenze(arg[0]);
    return px.length ? (f[1] === 'max' ? Math.max(...px) : Math.min(...px)) : undefined;
  }
  const px = /(?:^|\s|\()(\d*\.?\d+)px/.exec(v); return px ? Number(px[1]) : undefined;
};
/** the sizes under 12 px that a stylesheet names */
const zuKlein = (css, f) => regeln(css).flatMap(({ sel, body }) => (BILD.test(sel) ? [] : [...body.matchAll(/(?:^|[;\s])(font(?:-size)?):\s*([^;]+)/g)].flatMap((g) => {
  const wert = g[1] === 'font' ? groesseAusKurzform(g[2].replace(/!important/, '')) : g[2], px = wert === undefined ? undefined : untergrenze(wert);
  return px !== undefined && px < 12 ? [`${f}: ${sel.slice(0, 60)} ${g[2].trim().slice(0, 40)}`] : [];
})));
ok('a size under 12 px is found', zuKlein('.a { font-size: 9px; }', 'x').length, 1);
ok('... in a rule that holds nested rules', zuKlein('.a { font-size: 9px; color: red; & button { font-size: 14px; } }', 'x').join(), 'x: .a 9px');
ok('... in a nested rule, in a rule inside @media', zuKlein('.a { & b { font-size: 11px; } } @media (min-width: 1px) { .c { font-size: 10px; } }', 'x').length, 2);
ok('... as the smaller number of min()', zuKlein('.a { font-size: min(14px, 9px); }', 'x').length, 1);
ok('... as the floor of clamp(), as the size of a shorthand', zuKlein('.a { font-size: clamp(9px, 1cqw, 22px); } .b { font: 600 11px/1.2 var(--font); }', 'x').length, 2);
ok('max() with 12 px, clamp() from 12 px, a token, a line height in px are no size under 12 px', zuKlein('.a { font-size: max(12px, 9px); } .b { font-size: clamp(12px, .9cqw, 15px); } .c { font: 570 var(--g-12)/1.2 var(--display); } .d { font: 600 13px/9px var(--font); } .e { font-size: min(16px, 4cqw); }', 'x').join(), '');
ok('letters of a picture are left out, also with their parent', zuKlein('.island__tafel { & b { font-size: 9px; } }', 'x').join(), '');
const klein = []; const walk = (d) => { for (const e of fs.readdirSync(path.join(root, d), { withFileTypes: true })) { const f = `${d}/${e.name}`; if (e.isDirectory()) walk(f); else if (e.name.endsWith('.css')) datei(f); } };
let gelesen = 0; const datei = (f) => { const css = fs.readFileSync(path.join(root, f), 'utf8'); gelesen += regeln(css).reduce((n, r) => n + [...r.body.matchAll(/(?:^|[;\s])font(?:-size)?:/g)].length, 0); klein.push(...zuKlein(css, f)); };
walk('src/styles'); walk('docs/wasser-look/vorlage'); datei('src/mobile/mobile.css');
ok('the sizes of the stylesheets were read', gelesen > 500, true);
ok('no font-size under 12 px (use var(--g-12))', klein.join(' | '), '');
if (bad) { console.error(`${bad} failed`); process.exit(1); }
console.log('schriftgroesse: all passed');
