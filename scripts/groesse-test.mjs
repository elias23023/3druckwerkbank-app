// The zoom of the desktop panels and the border between the fixed stage and the flowing page (src/lib/groesse.ts). node scripts/groesse-test.mjs
import fs from 'node:fs'; import path from 'node:path';
const { szene, uiScale, SCALE_SOFT, WIDE_W, WIDE_H } = await import('../src/lib/groesse.ts');
let bad = 0; const ok = (name, got, want) => { const good = got === want; if (!good) bad++; console.log(`${good ? 'ok  ' : 'FAIL'} ${name}${good ? '' : `: ${got}, expected ${want}`}`); };
ok('1920x1080 is the measure', uiScale(1920, 1080), 1);
ok("the owner's 2000x993 keeps 0.95 (was 0.919)", uiScale(2000, 993), SCALE_SOFT);
ok('1920x950 (a browser with its bars on a 1080 screen)', uiScale(1920, 950), 0.941);
ok('1920x906, the lowest fixed stage: 0.897, it was 0.839', uiScale(1920, 906), 0.897);
let jump = 0; for (let h = 700; h < 1200; h++) jump = Math.max(jump, Math.abs(uiScale(3000, h + 1) - uiScale(3000, h)));
ok('one pixel of height never makes the panels jump', jump <= 0.0021, true);
ok('a column has room for 1010 px or more at every height', [906, 940, 960, 993, 1040].every((h) => h / uiScale(2000, h) >= 1009), true);
ok('a narrow window is ruled by its width', uiScale(1600, 1000), 0.894);
ok('1680x1050', uiScale(1680, 1050), 0.939);
ok('never under 0.78', uiScale(1100, 700), 0.78);
ok('never over 1.2', uiScale(3840, 2160), 1.2);
ok('2560x1440', uiScale(2560, 1440), 1.2);
ok('2000x1125 follows the width', uiScale(2000, 1125), 1.042);
ok('nonsense in, 1 out', uiScale(0, 0), 1);
// the border stands in many media queries (CSS cannot read a variable there): none may be left behind when it moves
const root = path.resolve(import.meta.dirname, '..'); const files = [];
const walk = (d) => { for (const e of fs.readdirSync(path.join(root, d), { withFileTypes: true })) { const f = `${d}/${e.name}`; if (e.isDirectory()) walk(f); else if (/\.(css|tsx?)$/.test(e.name)) files.push(f); } };
walk('src'); walk('docs/wasser-look/vorlage'); const strange = [];
for (const f of files) for (const m of fs.readFileSync(path.join(root, f), 'utf8').matchAll(/\((min|max)-(width|height): ?(\d+)px\)/g)) {
  if (f.endsWith('werkglas.css') && /900|1550/.test(m[0])) continue;   // (the compact head of a project: its own border)
  const [, side, what, n] = m; const v = +n, edge = (what === 'width' ? WIDE_W : WIDE_H) - (side === 'max' ? 1 : 0);
  if ((what === 'width' ? v >= 1400 && v <= 1700 : v >= 821 && v <= 1000) && v !== edge) strange.push(`${f}: ${m[0]}`);
}
ok(`every media query about the fixed stage names ${WIDE_W}x${WIDE_H}`, strange.join(' | '), '');
for (const [w, h] of [[1920, 1080], [2000, 993], [1920, 1200], [1600, 906]]) { const f = szene(w, h); ok(`the 16:9 scene in ${w}x${h}`, [(f.b * w).toFixed(2), (f.h * h).toFixed(2)].join(' '), [Math.min(w, h * 16 / 9).toFixed(2), Math.min(w * 9 / 16, h).toFixed(2)].join(' ')); }
if (bad) { console.error(`${bad} failed`); process.exit(1); }
console.log('groesse: all passed');
