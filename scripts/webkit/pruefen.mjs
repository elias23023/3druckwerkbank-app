// node scripts/webkit/pruefen.mjs <build> [--mit webkit,firefox]
//   The app in the engine of Safari: does every page come up, without an error, without broken pictures, NaN or a sideways
//   scroll; does the glass show; do the search, a sheet, a form and the keyboard rules work. About a minute per engine.
//
// What it needs (Ubuntu/Debian packages, nothing from npm):
//   a build        npx vite build --outDir <build>            (it starts a small server of its own, server.mjs)
//   WebKit         apt-get install -y --no-install-recommends webkit2gtk-driver xvfb gstreamer1.0-libav     (the last one: films in H.264)
//   Firefox        only with --mit firefox: FIREFOX=<path to the program>; for pictures also imagemagick. Ubuntu has it only as
//                  a snap; the package firefox-esr of Debian runs from any folder (dpkg-deb -x), LD_LIBRARY_PATH for its libraries.
// WebKitGTK is not an iPhone. Same engine for layout, style and script, so an error here is an error there. Not shown here: safe areas,
// the real keyboard, touch, zoom into small fields (so their type size is measured), AVIF (Ubuntu's WebKit has none: it
// takes the WebP), native date fields, power saving. A list of those: docs/PWA.md, "iPhone und iPad".
import os from 'node:os'; import path from 'node:path';
import { browser, missing, sleep, ENTER, ESC } from './treiber.mjs'; import { serveBuild } from './server.mjs'; import { args, sharp } from '../wasser/lib.mjs';

const o = args({ mit: 'webkit' }); if (!o._[0]) { console.error('node scripts/webkit/pruefen.mjs <build> [--mit webkit,firefox]'); process.exit(2); }
const WELTEN = ['start', 'heute', 'projekte', 'druck', 'material', 'wetter', 'archiv'];
const PICTURE = path.join(os.tmpdir(), 'webkit-pruefen.png');
let bad = 0; const ok = (name, good, info = '') => { if (!good) bad++; console.log(`${good ? 'OK  ' : 'FAIL'} ${name}${good || !info ? '' : ': ' + (typeof info === 'string' ? info : JSON.stringify(info)).slice(0, 400)}`); };

/** Runs in the page: what a person would see at once as broken. */
const kaputt = () => {
  const out = [], main = document.querySelector('.m-main') || document.querySelector('.stage'); if (!main) return ['no shell'];
  const text = document.body.innerText; for (const w of ['NaN', 'Invalid Date', 'undefined', '[object']) if (text.includes(w)) out.push(`"${w}" on the page`);
  for (const i of document.images) if (i.complete && !i.naturalWidth && getComputedStyle(i).display !== 'none') out.push('picture ' + (i.currentSrc || i.src).split('/').pop());
  if (document.querySelector('.m-main') && main.scrollWidth > main.clientWidth + 1) out.push(`sideways scroll ${main.scrollWidth} > ${main.clientWidth}`);
  if (text.trim().length < 60) out.push('almost empty page');
  return out;
};
const geh = async (b, welt) => { await b.js((w) => { location.hash = '#/' + w; }, welt); await sleep(500); await b.wait(() => (document.querySelector('.m-main > *') || document.querySelectorAll('.stage .ui > *').length > 1) && [...document.images].every((i) => i.complete || i.loading === 'lazy')); };
const suche = async (b, text) => { await b.click('.m-head [aria-label*="uche"]'); await b.wait(() => document.activeElement?.closest('.cmd')); await sleep(300); await b.key(text); await b.wait((t) => document.querySelector('.cmd input').value === t, [text]); await sleep(200); await b.key(ENTER); await b.wait(() => document.querySelector('.sheet') && !document.querySelector('.cmd')); await sleep(400); };
/** Fields whose type is so small that an iPhone zooms into them. */
const zuKlein = () => [...document.querySelectorAll('.m-shell :is(select, textarea, input:not([type=checkbox], [type=radio], [type=range], [type=color], [type=file]))')].filter((e) => e.getClientRects().length && parseFloat(getComputedStyle(e).fontSize) < 16).map((e) => e.className + ' ' + (e.placeholder || e.name || e.getAttribute('aria-label') || ''));

/** Is this really painted? The page answers "yes" for a bar that WebKit cuts away (elementFromPoint, sizes, all fine), so two
 *  pictures are compared: with the element and without it. Says which of them made no difference. */
const ungemalt = async (b, teile) => {
  const kasten = await b.js((t) => t.map((s) => { const r = document.querySelector(s)?.getBoundingClientRect(); return r ? [r.x, r.y, r.width, r.height].map(Math.round) : null; }), teile);
  const zeige = (an) => b.js((t, v) => t.forEach((s) => { const e = document.querySelector(s); if (e) e.style.visibility = v; }), teile, an ? '' : 'hidden');
  const mit = await b.shot(); await zeige(false); let fehlt = [];
  for (let i = 0; i < 6; i++) {   // (a large window without a graphics card needs more than a second for the next picture)
    await sleep(500); const ohne = await b.shot(); fehlt = [];
    for (const [i, k] of kasten.entries()) {
      if (!k) { fehlt.push(teile[i] + ' (not there)'); continue; }
      const cut = (png) => sharp(png).extract({ left: Math.max(0, k[0]), top: Math.max(0, k[1]), width: k[2], height: k[3] }).removeAlpha().raw().toBuffer(); const [x, y] = [await cut(mit), await cut(ohne)];
      let n = 0; for (let j = 0; j < x.length; j += 3) if (Math.abs(x[j] - y[j]) + Math.abs(x[j + 1] - y[j + 1]) + Math.abs(x[j + 2] - y[j + 2]) > 24) n++;
      if (n < x.length / 3 * .05) fehlt.push(`${teile[i]} (${n} of ${x.length / 3} pixels)`);
    }
    if (!fehlt.length) break;
  }
  await zeige(true); await sleep(300);
  return fehlt;
};

const server = await serveBuild(o._[0]);
for (const engine of o.mit.split(',')) {
  const no = missing(engine); if (no) { console.log(`FAIL ${engine}: ${no}`); bad++; continue; }
  const t = Date.now(); const b = await browser(engine, { ruhe: true });
  try {
    console.log(`== ${b.version}, phone 390 x 844`); server.set({ zeit: 'tag', sw: true });
    await b.open(`${server.base}/#/start`, [390, 844]); await b.wait(() => document.querySelector('.m-shell') && localStorage.getItem('3druckwerkbank:v1'), [], 30000);
    let klein = [];
    for (const w of WELTEN) { await geh(b, w); const k = await b.js(kaputt); ok(`${w}: whole`, !k.length, k); klein.push(...await b.js(zuKlein)); }
    ok('the glass blurs what lies behind it', await b.js(() => { const c = getComputedStyle(document.querySelector('.m-main .m-card, .m-main .glass')); return /blur/.test(c.backdropFilter || c.webkitBackdropFilter || ''); }));
    ok('own fonts are there', await b.js(async () => { await document.fonts.ready; return ['Inter', 'Fraunces'].every((f) => document.fonts.check(`16px "${f}"`)); }));

    await suche(b, 'Neue Rolle anlegen'); ok('the search opens a sheet', await b.js(() => /Neue Rolle/.test(document.querySelector('.sheet')?.innerText ?? ''))); klein.push(...await b.js(zuKlein));
    await b.js(() => { document.querySelector('.sheet .farbkachel')?.click(); const f = document.querySelector('.sheet input[placeholder*="Eisblau"]'); f.focus(); f.select(); }); await b.key('PETG Test'); ok('a field takes what is typed', await b.js(() => document.querySelector('.sheet input[placeholder*="Eisblau"]').value === 'PETG Test'));   // (a new spool begins with its colour, which also names it: typed over)
    await b.click('.sheet__foot button', 'Speichern'); await b.wait(() => !document.querySelector('.sheet:not(.wa-geht)')); ok('the new roll is in the workshop', await b.wait(() => (localStorage.getItem('3druckwerkbank:v1') ?? '').includes('PETG Test'), [], 6000).catch(() => false));
    for (const s of ['Einstellungen öffnen', 'Drucker anlegen']) { await suche(b, s); klein.push(...await b.js(zuKlein)); await b.js(() => history.back()); await b.wait(() => !document.querySelector('.sheet:not(.wa-geht)')); }
    ok('"back" closes a sheet', true); klein = [...new Set(klein)]; ok('no field with type under 16 px (an iPhone would zoom in)', !klein.length, klein);

    // a keyboard of 336 px, played: the visible part of the page gets shorter, the page does not
    await b.click('.m-head [aria-label*="uche"]'); await b.wait(() => document.querySelector('.cmd'));
    const unten = await b.js(async () => { Object.defineProperty(visualViewport, 'height', { configurable: true, get: () => innerHeight - 336 }); visualViewport.dispatchEvent(new Event('resize')); await new Promise((r) => setTimeout(r, 300)); const c = document.querySelector('.cmd'); c.getAnimations().forEach((a) => a.finish()); const r = c.getBoundingClientRect(); delete visualViewport.height; visualViewport.dispatchEvent(new Event('resize')); return Math.round(innerHeight - 336 - r.bottom); });
    ok('the search ends above the keyboard', unten >= 0, `${-unten} px of it are covered`); await b.key(ESC); await b.wait(() => !document.querySelector('.cmd'));
    ok('service worker', await b.wait(async () => 'serviceWorker' in navigator && !!(await navigator.serviceWorker.getRegistration())?.active, [], 12000).catch(() => false));

    console.log(`== ${b.version}, laptop 1366 x 768, dark, night`); server.set({ zeit: 'nacht', ton: 'dunkel' });
    for (let i = 0; i < 2; i++) { await b.open(`${server.base}/?${i}#/start`, [1366, 768]); await b.wait(() => document.querySelector('.stage') && localStorage.getItem('3druckwerkbank:v1'), [], 30000); }
    for (const w of ['start', 'heute', 'druck', 'wetter']) { await geh(b, w); const k = await b.js(kaputt); ok(`${w}: whole`, !k.length, k); }
    // the page that scrolls between the bars: a small window, a tablet in landscape, a large screen with „Schrift: Groß“
    for (const [name, format, gross] of [['1366 x 768', [1366, 768]], ['tablet 1180 x 820', [1180, 820]], ['1920 x 1080 with large type', [1920, 1080], true]]) {
      await b.js((g) => { if (g) localStorage.setItem('3druckwerkbank:schrift', 'gross'); else localStorage.removeItem('3druckwerkbank:schrift'); }, !!gross); await b.open(`${server.base}/?${format[0]}#/start`, format); await b.wait(() => document.querySelector('.stage .dock'), [], 30000);
      const fehlt = []; for (const w of ['druck', 'material']) { await geh(b, w); await b.js(() => { document.querySelector('.stage').scrollTop = 150; }); await sleep(1200); fehlt.push(...(await ungemalt(b, ['.topbar', '.dock'])).map((x) => `${w}: ${x}`)); }
      ok(`${name}: head and bar are painted while the page is scrolled`, !fehlt.length, fehlt);
    }
    await b.js(() => localStorage.removeItem('3druckwerkbank:schrift'));
    const log = await b.js(() => window.__fehler); ok('nothing in the console', !log.length, log);
  } catch (e) { ok('ran to the end', false, e.message); await b.shot(PICTURE).catch(() => {}); console.log(`     (picture: ${PICTURE})`, await b.js(() => window.__fehler).catch(() => '')); }
  await b.close(); console.log(`   ${Math.round((Date.now() - t) / 1000)} s`);
}
await server.close(); console.log(bad ? `${bad} FAILED` : 'all fine'); process.exit(bad ? 1 : 0);
