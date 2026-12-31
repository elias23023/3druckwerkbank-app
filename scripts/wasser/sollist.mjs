// SOLL GEGEN IST: two states of the APP, the same screens, pixel by pixel - phone and desktop, both tones, both workspaces.
// The question it answers: "did my change alter anything I did not mean to alter?" (vergleich.mjs compares two LOOKS in one
// app; this tool compares two APPS, each with the look it has built in.)
//
//   node scripts/wasser/sollist.mjs [handy|desktop|alles] --soll <state> [--ist <state>] [--toene dunkel,klar] [--formate 2000,1920]
//        [--zeiten nacht,tag] [--bereiche demo,echt] [--nur <name parts>] [--erwartet <name parts>] [--out <dir>] [--look eingebaut]
//        [--engine chromium|webkit] [--api node] [--wasser-egal] [--liste]
//
//   <state>   git:<revision>   that commit (git:HEAD, git:feinschliff-basis, git:9c4afa7): its src/ and public/ are exported to a
//                              scratch folder, built there with THIS tree's node_modules and served. Built once per commit
//                              (the folder is printed; delete it when the disk is tight).
//             baum             the working tree as it is NOW, built into a scratch folder (dist/ is not touched) - so an
//                              old dist/ or a preview that was not rebuilt cannot be measured by mistake.
//             an address       http://localhost:4175 - an app that is already served (a preview, the staging site)
//             a folder         a built app (it holds index.html), or a project folder with dist/ in it
//   --soll    what it should look like (required).   --ist  what it looks like (default: baum).
//   handy     390 x 844 @2x: Start, Heute, Projekte, a project, Material, Mehr, Wetter, Archiv (long screens also scrolled to their
//             end), nine sheets and forms, the search, a toast; the empty workspace: five screens. 28 screens per tone.
//   desktop   2000 x 993 and 1920 x 1080 (--formate): the eight worlds, twelve sheets and forms, the search, a toast; the empty
//             workspace: five worlds. 27 screens per tone and format.
//   alles     both (default).
//   --toene   both tones (default), each set through the app's own setting "Erscheinungsbild".
//   --zeiten  the app's clock (it stands still): default nacht for "dunkel" and tag for "klar"; --zeiten nacht,tag = every tone at both.
//   --nur     only screens whose name contains one of these parts (names as in the lines of the output: "handy klar start",
//             "desktop 2000 dunkel nacht wetter", "bogen", "leer" = the empty workspace)
//   --erwartet  screens that are MEANT to differ (name parts): listed apart, not counted as a failure. Everything else must be equal.
//   --look    what each side shows: eingebaut (default) = each app with the look it has built in, as it is; a folder or
//             vorlage = that copy of the template in BOTH apps (in place of their built-in look): then only the app differs.
//   --api node   build git: and baum states with VITE_API=node (the Node build) instead of the plain one
//   --liste   only print the names of the screens
//
// How two runs are made equal: reduced motion (the water is one still picture), the clock stands still, made-up weather, the
// pointer parked, the app's cloud banks held (they drift even with reduced motion), no blinking caret; every still is taken
// until the same picture comes twice in a row; a screen that differs is looked at a second and a third time (the page may not
// have settled; the desktop then gets its window nudged by one pixel, which makes the browser raster its layers again).
// THE WATER INSIDE A DROP IS COMPARED like everything else (since 22.11.). With reduced motion the picture of a drop is a pure
// function of its button (the seed of its water is made from the label: wasser.js, seedAll), the scene, the tone and the
// window - two loads of ONE build give the same drops, pixel for pixel (shown on all 164 screens, phone and desktop, several
// times). So a change of the water alone - the shader, a drop token, --wa-drop-veil - is a DIFF.
// --wasser-egal brings the old excuse back, for ONE case: a Soll from before 22.11. (there every drop took its water from a
// running number, so every drop differs from today's). Then a screen whose pixels differ only INSIDE the drop canvases is
// "ok*" (listed at the end, not a failure) - provided the drops themselves are the same: as many, at the same places, of the
// same size, with the same labels, AND what lies on the water is the same: such a screen is taken once more on both sides
// with the drop canvases hidden (only the label, icon and badge of each drop remain) and that pair is compared over the
// whole picture - a changed colour of a label or icon on a drop is a DIFF ("ON a drop"); only the water itself is excused.
// (--tropfen, which used to switch the excuse off, is still taken and does nothing: it is the rule now.)
// Every line: ok / DIFF (ok* only with --wasser-egal), the screen, how many pixels differ and by how much (inside the drop canvases counted apart),
// and the box around all of them in CSS px. For every DIFF a picture <out>/<name>-vergleich.png: Soll | Ist | where they differ (red;
// yellow inside drops). At the end the list of the screens that differ. Exit code 1 when a screen differs that is not named in
// --erwartet, when a step failed on one side, or when one side reported a page error the other did not.
// Needs Chromium (or --engine webkit) and, for git: and baum, a few seconds per build. The work machine draws WebGL in
// software: "equal" here means equal on THIS machine in ONE run - both sides are always drawn by the same browser.
import fs from 'fs'; import os from 'os'; import path from 'path'; import { execFileSync } from 'child_process';
import { session, serve, diff, strip, args, abs, mkdir, outDir, REPO, lookArg, sayLook, fail, TOENE, ENGINES, ZEITEN } from './lib.mjs';
import { openDesktop, WELTEN } from './desktop-lib.mjs';

const a = args({ soll: '', ist: 'baum', look: 'eingebaut', toene: 'dunkel,klar', formate: '2000,1920', zeiten: '', bereiche: 'demo,echt', nur: '', erwartet: '', out: '', engine: 'chromium', api: '' },
  { flags: ['liste', 'tropfen', 'wasser-egal'], choices: { toene: TOENE, engine: ENGINES, zeiten: Object.keys(ZEITEN), bereiche: ['demo', 'echt'], formate: ['2000', '1920', '<WxH>'], api: ['node'] } });
const WAS = ['handy', 'desktop', 'alles']; const was = a._[0] || 'alles'; if (!WAS.includes(was) || a._.length > 1) fail(`"${a._.join(' ')}": one of ${WAS.join(' | ')} (nothing = alles)`);
if (!a.soll && !a.liste) fail('--soll <state> is missing: git:<revision> | baum | an address | a folder with a built app   (see the head of this file)');
const look = lookArg(a.look); if (look === 'auto') fail('--look auto would give two apps two different looks without saying so: eingebaut (each as built), a folder, vorlage or ohne');
const od = a.liste ? { dir: '', own: false, keep: () => '' } : outDir(a.out, 'sollist'), out = od.dir; const parts = (v) => String(v || '').split(',').map((x) => x.trim()).filter(Boolean);
const nur = parts(a.nur), erwartet = parts(a.erwartet); const only = (n) => !nur.length || nur.some((w) => n.includes(w)); const expected = (n) => erwartet.some((w) => n.includes(w));
// held still for the pictures, on both sides: the cloud banks (they drift even with reduced motion); the caret; and the islands'
// own transition and layer hint - an island is a layer that the browser rasters at whatever scale it had while the world
// changed (600 ms, also with reduced motion), so one and the same page showed the day ring and the island labels in two ways
// a screen whose pixels differ only inside the drops is taken once more with the drop canvases hidden (a living drop lets its
// plain glass step aside, so the button's label, icon and badge stand alone): that pair must be equal over the whole picture
const HIDE_WATER = '.w3-drop { visibility: hidden !important; }';
const STILL = '.cloudbank { animation: none !important; } *, *::before, *::after { caret-color: transparent !important; } .island { transition: none !important; will-change: auto !important; }';

/* ------------------------------------------------------------------ the two states */
const CACHE = path.join(os.tmpdir(), 'wasser-sollist-staende'); const closers = [];
const vite = (cwd, outDir) => { try { execFileSync(process.execPath, [abs('node_modules/vite/bin/vite.js'), 'build', '--logLevel', 'error', '--outDir', outDir, '--emptyOutDir'], { cwd, env: { ...process.env, ...(a.api ? { VITE_API: a.api } : {}) }, stdio: ['ignore', 'pipe', 'pipe'] }); } catch (e) { fail(`the build failed in ${cwd}:\n${String(e.stderr || e.stdout || e).slice(0, 1500)}`, 1); } };
async function stand(spec, label) {
  const served = async (dist, text) => { const s = await serve(dist, { app: true }); closers.push(s.close); return { url: s.url, text }; };
  if (/^https?:\/\//.test(spec)) return { url: spec.replace(/\/$/, ''), text: spec };
  if (spec === 'baum') { const dist = path.join(CACHE, `baum-${process.pid}${a.api ? '-' + a.api : ''}`); vite(REPO, dist); closers.push(() => fs.rmSync(dist, { recursive: true, force: true })); return served(dist, `the working tree, built just now${a.api ? ' (VITE_API=' + a.api + ')' : ''}`); }
  if (/^git:/.test(spec)) {
    let hash; try { hash = execFileSync('git', ['rev-parse', '--verify', `${spec.slice(4)}^{commit}`], { cwd: REPO, stdio: ['ignore', 'pipe', 'pipe'] }).toString().trim(); } catch (e) { fail(`--${label} ${spec}: git does not know this revision`); }
    const dir = path.join(CACHE, hash.slice(0, 12) + (a.api ? '-' + a.api : ''));
    if (!fs.existsSync(`${dir}/dist/index.html`)) {                // built in a folder of this run's own, then moved into place: two runs at the same time never see half a build
      const tmp = `${dir}.${process.pid}`; fs.rmSync(tmp, { recursive: true, force: true }); mkdir(tmp);
      const files = execFileSync('git', ['ls-tree', '--name-only', hash], { cwd: REPO }).toString().split('\n').filter((f) => /^(src|public|index\.html|package\.json|vite\.config\.[jt]s|tsconfig.*\.json)$/.test(f));
      execFileSync('sh', ['-c', `git archive ${hash} ${files.join(' ')} | tar -x -C "${tmp}"`], { cwd: REPO }); fs.symlinkSync(abs('node_modules'), `${tmp}/node_modules`); vite(tmp, `${tmp}/dist`);
      try { if (fs.existsSync(`${dir}/dist/index.html`)) fs.rmSync(tmp, { recursive: true, force: true }); else { fs.rmSync(dir, { recursive: true, force: true }); fs.renameSync(tmp, dir); } } catch (e) { fs.rmSync(tmp, { recursive: true, force: true }); if (!fs.existsSync(`${dir}/dist/index.html`)) throw e; }
    }
    return served(`${dir}/dist`, `${spec} = ${hash.slice(0, 7)}, built in ${dir}`);
  }
  const dir = abs(spec), dist = fs.existsSync(`${dir}/index.html`) && fs.existsSync(`${dir}/assets`) ? dir : fs.existsSync(`${dir}/dist/index.html`) ? `${dir}/dist` : '';
  if (!dist) fail(`--${label} ${spec}: neither git:<revision>, baum, an address, nor a folder with a built app (${dir})`);
  return served(dist, `the built app in ${dist}`);
}

/* ------------------------------------------------------------------ the screens */
const esc = async (h) => { for (let i = 0; i < 2; i++) if (await h.page.locator('.sheet, .cmd').count()) { await h.page.keyboard.press('Escape'); await h.page.waitForTimeout(350); } };
const unten = async (h) => { await h.page.locator('.m-main').evaluate((e) => { e.scrollTop = 99999; }); await h.page.waitForTimeout(500); };
const HANDY = [
  ['start', (h) => h.go('#/start')], ['heute', (h) => h.go('#/heute')], ['heute-unten', async (h) => { await h.go('#/heute'); await unten(h); }], ['projekte', (h) => h.go('#/projekte')],
  ['projekt', (h) => h.project()], ['projekt-unten', async (h) => { await h.project(); await unten(h); }], ['material', (h) => h.go('#/material')], ['material-unten', async (h) => { await h.go('#/material'); await unten(h); }],
  ['mehr', (h) => h.go('#/mehr')], ['druck', (h) => h.go('#/druck')], ['druck-unten', async (h) => { await h.go('#/druck'); await unten(h); }], ['wetter', (h) => h.go('#/wetter')], ['archiv', (h) => h.go('#/archiv')],
  ['bogen-projekt', (h) => h.sheet('projekt')], ['bogen-rolle', (h) => h.sheet('rolle')], ['bogen-neuerolle', (h) => h.sheet('neuerolle')], ['bogen-geraet', (h) => h.sheet('geraet')],
  ['bogen-geraete', async (h) => { await h.go('#/mehr'); await h.page.locator('.m-kachel', { hasText: 'Geräte' }).click(); await h.page.waitForTimeout(900); }],
  ['bogen-werkzeuge', async (h) => { await h.go('#/mehr'); await h.page.locator('.m-kachel', { hasText: 'Werkzeuge' }).click(); await h.page.waitForTimeout(900); }],
  ['bogen-einstellungen', async (h) => { await h.go('#/start'); await h.sheet('einstellungen'); }], ['bogen-konto', async (h) => { await h.go('#/start'); await h.sheet('konto'); }], ['bogen-hinweise', async (h) => { await h.go('#/start'); await h.sheet('hinweise'); }],
  ['suche', async (h) => { await h.go('#/start'); await h.sheet('suche'); await h.page.keyboard.type('sens'); await h.page.waitForTimeout(600); }], ['hinweis', (h) => h.sheet('toast')],
];
const HANDY_LEER = [['leer-start', (h) => h.go('#/start')], ['leer-heute', (h) => h.go('#/heute')], ['leer-projekte', (h) => h.go('#/projekte')], ['leer-material', (h) => h.go('#/material')], ['leer-mehr', (h) => h.go('#/mehr')], ['leer-druck', (h) => h.go('#/druck')]];
const DESKTOP = [
  ...WELTEN.map((w) => [w, (d) => d.welt(w)]),
  ['bogen-einstellungen', async (d) => { await d.go('heute'); await d.sheet('einstellungen'); }], ['bogen-konto', async (d) => { await d.go('heute'); await d.sheet('konto'); }], ['bogen-hinweise', async (d) => { await d.go('heute'); await d.sheet('hinweise'); }],
  ['bogen-projekt', (d) => d.sheet('projekt')], ['bogen-bearbeiten', (d) => d.sheet('projektBearbeiten')], ['bogen-rolle', (d) => d.sheet('rolle')], ['bogen-geraet', (d) => d.sheet('geraet')], ['bogen-geraete', (d) => d.sheet('geraete')],
  ['bogen-geraetform', (d) => d.sheet('geraetForm')], ['bogen-druck', (d) => d.sheet('druck')], ['bogen-bereich', async (d) => { await d.go('heute'); await d.sheet('bereich'); }],
  ['bogen-versionen', async (d) => { await d.project(); await d.click(d.page.locator('.mappe__zeile[data-fach="versionen"]')); await d.page.waitForSelector('.sheet', { timeout: 4000 }); }],
  ['suche', async (d) => { await d.go('heute'); await d.search('sens'); }], ['hinweis', (d) => d.toast()],
];
const DESKTOP_LEER = ['start', 'heute', 'projekte', 'druck', 'material'].map((w) => ['leer-' + w, (d) => d.go(w)]);

/* ------------------------------------------------------------------ one pair of pages, screen by screen */
const lines = [], differ = [], water = []; let count = 0, failed = 0; const say = (t) => { console.log(t); lines.push(t); };
// a still that stands: the same picture twice in a row (at most five looks)
async function fest(h, file, desk) {
  if (desk) await h.park(); let last = null;
  for (let i = 0; i < 5; i++) { const buf = await h.page.screenshot(); if (last && buf.equals(last)) break; last = buf; await h.page.waitForTimeout(i ? 400 : 250); }
  fs.writeFileSync(file, last);
}
async function pair(group, hs, screens, desk) {
  const scale = desk ? 1 : 2;
  for (const [name, fn] of screens) {
    const full = `${group} ${name}`; if (!only(full)) continue; count++;
    const id = full.replace(/[^\w]+/g, '-'), files = [`${out}/${id}-soll.png`, `${out}/${id}-ist.png`]; let broke = '';
    for (let i = 0; i < 2; i++) { try { await esc(hs[i]); await fn(hs[i]); if (desk) await hs[i].page.waitForTimeout(600); } catch (e) { broke += ` ${i ? 'ist' : 'soll'}: ${String(e).split('\n')[0].slice(0, 110)}`; } }
    const look = async (nudge) => { for (let i = 0; i < 2; i++) { if (nudge && desk) { const v = hs[i].page.viewportSize(); await hs[i].page.setViewportSize({ width: v.width, height: v.height + 1 }); await hs[i].page.waitForTimeout(150); await hs[i].page.setViewportSize(v); await hs[i].page.waitForTimeout(500); } await fest(hs[i], files[i], desk); }
      const dr = [await drops(hs[0], scale), await drops(hs[1], scale)]; const d = await diff(files[0], files[1], [...dr[0], ...dr[1]].map((x) => x.slice(0, 4)), `${out}/${id}-diff.png`); d.sameDrops = JSON.stringify(dr[0]) === JSON.stringify(dr[1]); d.drops = dr[1].length; return d; };
    let d = await look(false), looks = 1;
    while ((d.outside || !d.sameDrops || (d.inside && looks < 2)) && looks < 3) { await hs[0].page.waitForTimeout(1500); d = await look(looks === 2); looks++; }   // (other water in a drop does not go away by looking again: one more look, not two)
    let n = d.outside + d.inside, onlyWater = !broke && a['wasser-egal'] && !a.tropfen && d.outside === 0 && d.inside > 0 && d.sameDrops;
    if (onlyWater) {                                               // the water is excused, what lies ON it is not: the same screen once more with the drop canvases hidden
      const dry = [`${out}/${id}-soll-ohne-wasser.png`, `${out}/${id}-ist-ohne-wasser.png`];
      for (let i = 0; i < 2; i++) { const tag = await hs[i].page.addStyleTag({ content: HIDE_WATER }); await fest(hs[i], dry[i], desk); await tag.evaluate((e) => e.remove()); }
      const e = await diff(dry[0], dry[1], [], `${out}/${id}-diff.png`);
      if (e.outside) { onlyWater = false; n = e.outside; d.onTop = e; files.splice(0, 2, ...dry); } else for (const f of dry) fs.rmSync(f, { force: true });
    }
    const same = (n === 0 || onlyWater) && !broke && d.sameDrops !== false;
    if (onlyWater) water.push(`${full} (${d.inside} px in ${d.drops} drops)`);
    const where = d.box ? `  x ${Math.floor(d.box[0] / scale)}..${Math.ceil(d.box[2] / scale)}, y ${Math.floor(d.box[1] / scale)}..${Math.ceil(d.box[3] / scale)}` : '';
    if (same) { for (const f of [...files, `${out}/${id}-diff.png`]) fs.rmSync(f, { force: true }); }
    else { if (!broke && d.size === undefined) await strip([{ file: files[0], label: 'Soll' }, { file: files[1], label: 'Ist' }, { file: `${out}/${id}-diff.png`, label: 'Unterschied (rot; gelb = in einem Tropfen)' }], `${out}/${id}-vergleich.png`, { title: full, scale: desk ? 0.5 : 0.5 }); differ.push({ full, n, expected: expected(full) && !broke, text: broke ? `STEP FAILED:${broke}` : d.onTop ? `${n} px differ ON a drop: its label, icon or badge (the water hidden on both sides; largest ${d.onTop.maxOutside})${d.onTop.box ? `  x ${Math.floor(d.onTop.box[0] / scale)}..${Math.ceil(d.onTop.box[2] / scale)}, y ${Math.floor(d.onTop.box[1] / scale)}..${Math.ceil(d.onTop.box[3] / scale)}` : ''}` : `${n} px differ (largest ${Math.max(d.maxOutside, d.maxInside)}; ${d.inside} of them inside drops)${d.sameDrops ? '' : '; THE DROPS THEMSELVES DIFFER (number, place, size or label)'}${where}`, pic: broke ? '' : `${out}/${id}-vergleich.png` }); if (broke) failed++; }
    say(`${same ? (onlyWater ? 'ok* ' : 'ok  ') : expected(full) && !broke ? 'diff' : 'DIFF'} ${full.padEnd(44)} ${same ? (onlyWater ? `equal outside the drops; other water in a drop (${d.inside} px inside ${d.drops} drops)` : `equal${looks > 1 ? ` (at the ${looks}. look)` : ''}`) : differ[differ.length - 1].text}`);
  }
  // page errors: the same on both sides, or it is a difference
  const errs = hs.map((h) => [...new Set(h.errors.splice(0).filter((e) => !/open-meteo|Failed to load resource|ERR_|net::|favicon/i.test(e)))]);
  if (errs[0].join('|') !== errs[1].join('|')) { failed++; say(`!!   ${group}: page errors differ   soll: ${errs[0].slice(0, 2).join(' | ') || 'none'}   ist: ${errs[1].slice(0, 2).join(' | ') || 'none'}`); }
  else if (errs[0].length) say(`     ${group}: both sides report: ${errs[0].slice(0, 2).join(' | ')}`);
}
// the drop canvases of a page: [left, top, right, bottom] in px of the picture, and the label of the button each lies in
const drops = (h, scale) => h.page.evaluate((s) => [...document.querySelectorAll('.w3-drop')].filter((e) => e.getClientRects().length).map((e) => { const r = e.getBoundingClientRect(), b = e.parentElement; return [Math.floor(r.left * s), Math.floor(r.top * s), Math.ceil(r.right * s), Math.ceil(r.bottom * s), ((b && (b.textContent || b.getAttribute('aria-label'))) || '').trim().slice(0, 40)]; }), scale);
const zeitenOf = (ton) => (a.zeiten ? parts(a.zeiten) : [ton === 'klar' ? 'tag' : 'nacht']);

if (a.liste) {
  const names = []; for (const ton of parts(a.toene)) for (const zeit of zeitenOf(ton)) {
    if (was !== 'desktop') { if (a.bereiche.includes('demo')) names.push(...HANDY.map(([n]) => `handy ${ton} ${zeit} ${n}`)); if (a.bereiche.includes('echt')) names.push(...HANDY_LEER.map(([n]) => `handy ${ton} ${zeit} ${n}`)); }
    if (was !== 'handy') for (const f of parts(a.formate)) { if (a.bereiche.includes('demo')) names.push(...DESKTOP.map(([n]) => `desktop ${f} ${ton} ${zeit} ${n}`)); if (a.bereiche.includes('echt')) names.push(...DESKTOP_LEER.map(([n]) => `desktop ${f} ${ton} ${zeit} ${n}`)); }
  }
  console.log(names.filter(only).join('\n')); process.exit(0);
}

const soll = await stand(a.soll, 'soll'), ist = await stand(a.ist, 'ist');
say(`Soll: ${soll.text}\nIst:  ${ist.text}\nreduced motion, the clock stands still, made-up weather; pictures of what differs: ${out}${od.own ? ' (removed when every screen is equal; --out <dir> keeps a folder of your choice)' : ''}`);
const s = await session({ engine: a.engine }); const t0 = Date.now();
try {
  for (const ton of parts(a.toene)) for (const zeit of zeitenOf(ton)) {
    if (was !== 'desktop') {
      const group = `handy ${ton} ${zeit}`;
      if ([...HANDY, ...HANDY_LEER].some(([n]) => only(`${group} ${n}`))) {
        const hs = []; for (const st of [soll, ist]) { const h = await s.app({ app: st.url, look, ton, reduced: true, zeit, wetter: 'klar' }); await h.page.addStyleTag({ content: STILL }); hs.push(h); }
        if (hs[0].look.text === hs[1].look.text) sayLook(hs[0]); else say(`Look (handy)   soll: ${hs[0].look.text}\n               ist:  ${hs[1].look.text}`);
        if (a.bereiche.includes('demo')) await pair(group, hs, HANDY, false);
        if (a.bereiche.includes('echt') && HANDY_LEER.some(([n]) => only(`${group} ${n}`))) { for (const h of hs) { await h.bereich('echt'); await h.page.addStyleTag({ content: STILL }); } await pair(group, hs, HANDY_LEER, false); }
        for (const h of hs) await h.close();
      }
    }
    if (was !== 'handy') for (const format of parts(a.formate)) {
      const group = `desktop ${format} ${ton} ${zeit}`;
      if (![...DESKTOP, ...DESKTOP_LEER].some(([n]) => only(`${group} ${n}`))) continue;
      const hs = []; for (const st of [soll, ist]) { const d = await openDesktop({ app: st.url, look, format, ton, zeit, uhr: 'steht', reduced: true, engine: a.engine, browser: s.browser }); await d.page.addStyleTag({ content: STILL }); hs.push(d); }
      if (hs[0].look.text === hs[1].look.text) sayLook(hs[0]); else say(`Look (desktop) soll: ${hs[0].look.text}\n               ist:  ${hs[1].look.text}`);
      if (a.bereiche.includes('demo')) await pair(group, hs, DESKTOP, true);
      if (a.bereiche.includes('echt') && DESKTOP_LEER.some(([n]) => only(`${group} ${n}`))) { for (const d of hs) { await d.bereich('echt'); await d.page.addStyleTag({ content: STILL }); } await pair(group, hs, DESKTOP_LEER, true); }
      for (const d of hs) await d.close();
    }
  }
} finally { await s.close(); for (const c of closers) await c(); }

const real = differ.filter((d) => !d.expected), exp = differ.filter((d) => d.expected);
say(`\n== Soll gegen Ist: ${count} screens, ${count - differ.length} equal${water.length ? ` (${water.length} of them with other water inside a drop)` : ''}, ${differ.length} differ${exp.length ? ` (${exp.length} of them named in --erwartet)` : ''}; ${((Date.now() - t0) / 60000).toFixed(1)} min ==`);
if (water.length) { say('equal outside the drops, other water in a drop (excused by --wasser-egal):'); for (const w of water) say(`  ${w}`); }
if (real.length) { say('DIFFER, and were not expected to:'); for (const d of real) say(`  ${d.full.padEnd(44)} ${d.text}${d.pic ? '\n      ' + d.pic : ''}`); }
if (exp.length) { say('differ as expected (--erwartet):'); for (const d of exp) say(`  ${d.full.padEnd(44)} ${d.text}${d.pic ? '\n      ' + d.pic : ''}`); }
if (!count) say('!! no screen matched --nur: --liste prints the names');
if (od.own && !differ.length) od.keep(false); else fs.writeFileSync(`${out}/sollist.txt`, lines.join('\n') + '\n');   // (a scratch folder of its own is removed when every screen is equal)
process.exit(real.length || failed || !count ? 1 : 0);
