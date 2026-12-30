// node scripts/inselbild-test.mjs   which file an island fetches (src/lib/inselbild.ts), without a browser; also checks that
// every width the app may ask for exists under public/img and that the service worker knows the widths of the main islands.
import { existsSync, readFileSync, readdirSync } from 'node:fs';
const { inselbreite, inselbreiten, BREITEN, BREITEN_HAUPT, HAUPTINSELN, MIT_2048 } = await import('../src/lib/inselbild.ts');
let bad = 0; const ok = (name, good, info = '') => { if (!good) bad += 1; console.log(`${good ? 'OK  ' : 'FAIL'} ${name} ${good ? '' : info}`); };
const H = BREITEN_HAUPT, L = BREITEN;

// ---- the cases of the survey (T6, T7): island width in CSS px times the density of the screen ----
ok('Start, a small main island, plain screen (345 to 390 px): 420', [345, 365, 389].every((px) => inselbreite(px, H) === 420), [345, 365, 389].map((px) => inselbreite(px, H)).join());
ok('Start, a small main island, sharp screen (750 to 780 px): 840, not 1254', [750, 765, 778].every((px) => inselbreite(px, H, { scharf: true }) === 840));
ok('Heute on the Start, plain screen (706 px): 840, not 1254', inselbreite(706, H) === 840);
ok('Heute on the Start, sharp screen (1 412 px): 1254, as the browser chose before', inselbreite(1412, H, { scharf: true }) === 1254);
ok('featured project, plain screen (530 to 576 px): 640', inselbreite(530, [...L, 2048]) === 640 && inselbreite(576, [...L, 2048]) === 640);
ok('featured project, sharp screen (1 152 px): 1254, not 2048', inselbreite(1152, [...L, 2048], { scharf: true }) === 1254);
ok('a neighbour in the row (258 px, 281 px at 1920 x 1080): 256', inselbreite(258, L) === 256 && inselbreite(281, L) === 256);
ok('an opened main island on a sharp screen (2 300 px): the largest', inselbreite(2300, H, { scharf: true }) === 2048);
// ---- the rule ----
ok('never more than 9 % too small on a plain screen', [100, 300, 457, 700, 913, 1300, 1363].every((px) => inselbreite(px, H) >= px * 0.91));
ok('sharp screen: the smaller file up to the geometric mean of two, never under 78 %', [300, 327, 329, 525, 733, 734, 800, 1026, 1027, 1602, 1603].every((px) => inselbreite(px, H, { scharf: true }) >= px * 0.78) && inselbreite(733, H, { scharf: true }) === 640 && inselbreite(734, H, { scharf: true }) === 840 && inselbreite(1602, H, { scharf: true }) === 1254 && inselbreite(1603, H, { scharf: true }) === 2048);
ok('the smallest that fills it', inselbreite(256, H) === 256 && inselbreite(282, H) === 420 && inselbreite(640, H) === 640 && inselbreite(710, H) === 840);
ok('wider than every file: the largest', inselbreite(5000, L) === 1254 && inselbreite(5000, H) === 2048);
ok('nothing to see (0, NaN, negative): the smallest', inselbreite(0, H) === 256 && inselbreite(NaN, H) === 256 && inselbreite(-5, H) === 256);
ok('„sparsam“ ends at 640', inselbreite(2000, H, { max: 640 }) === 640 && inselbreite(300, H, { max: 640 }) === 420);
ok('„fein“ starts at 640 or 1254', inselbreite(100, H, { min: 640 }) === 640 && inselbreite(100, H, { min: 1254 }) === 1254 && inselbreite(1500, H, { min: 640 }) === 2048);
ok('bounds that leave nothing: the nearest width', inselbreite(500, L, { max: 100 }) === 256 && inselbreite(500, L, { min: 5000 }) === 1254);
ok('widths per island', inselbreiten('heute', false) === H && inselbreiten('archiv', true) === H && inselbreiten('werkstatt', false).join() === '256,640,1254' && inselbreiten('pavillon', false).join() === '256,640,1254,2048' && inselbreiten('pavillon', true).join() === '256,640,1254');

// ---- the files ----
const img = new Set(readdirSync(new URL('../public/img/', import.meta.url)));
const meta = /export const ISLAND_META[^=]*= \{([\s\S]*?)\n\};/.exec(readFileSync(new URL('../src/scene/Island.tsx', import.meta.url), 'utf8'))[1];
const ids = [...meta.matchAll(/(?:^|[\s,{])'?([a-z][a-z-]*)'?: \{ w:/g)].map((m) => m[1]);
ok('ISLAND_META read (44 islands)', ids.length === 44 && ids.includes('heute') && ids.includes('bereich-werkstatt'), `${ids.length}`);
const fehlt = [];
for (const id of ids) for (const nacht of [false, true]) for (const w of inselbreiten(id, nacht)) { const f = `insel-${id}${nacht ? '-nacht' : ''}-${w}.webp`; if (!img.has(f)) fehlt.push(f); }
ok('every width the app may ask for is a file under public/img', fehlt.length === 0, fehlt.join(' '));
const zuviel = [...img].map((f) => /^insel-(.+?)(-nacht)?-2048\.webp$/.exec(f)).filter((m) => m && !m[2] && !HAUPTINSELN.has(m[1]) && !MIT_2048.has(m[1])).map((m) => m[1]);
ok('every -2048 day file of a library island is named in MIT_2048', zuviel.length === 0, zuviel.join(' '));
const sw = readFileSync(new URL('../public/sw.js', import.meta.url), 'utf8');
const muster = /const MAIN_ISLAND = \/(.+)\/;/.exec(sw)?.[1] ?? '';
ok('the service worker knows every width of the main islands (public/sw.js, MAIN_ISLAND)', H.every((w) => new RegExp(muster).test(`/img/insel-heute-nacht-${w}.webp`)), muster);
ok('… and its list of spare sizes names them', H.every((w) => new RegExp(`\\[[^\\]]*\\b${w}\\b[^\\]]*\\]\\)\\.sort`).test(sw)));
ok('the optimizer writes the same widths for a main island', /widths\.indexOf\(640\), 0, 840\)/.test(readFileSync(new URL('./optimize-island.mjs', import.meta.url), 'utf8')) && existsSync(new URL('../public/img/insel-heute-420.webp', import.meta.url)));

console.log(bad ? `\n${bad} FAILED` : '\nall passed');
process.exit(bad ? 1 : 0);
