// WASSER_APP=<address of a build> node scripts/wasser/ungesehen.mjs
// A drop nobody sees costs nothing (docs/wasser-look/vorlage/wasser.js, "A drop nobody sees"). The other check tools ask for ALL
// drops (window.WASSER_ALLE); this one looks at the page as a visitor has it:
//   desktop  every button that is a drop carries its mark (data-w3, the rules of the glass select on it), none shows a picture,
//            and WebGL is never asked for anything, not even a context
//   phone    the same (31.12.); "Rückgängig" in the toast and the x of the search are the same clear glass as all others
import { pw, APP, wetterRoute, zeitOf } from './lib.mjs';
let bad = 0; const ok = (good, name, info = '') => { if (!good) bad++; console.log(`${good ? 'ok  ' : 'FAIL'} ${name}   ${typeof info === 'string' ? info : JSON.stringify(info)}`); };
const t0 = zeitOf('tag'); const browser = await pw.chromium.launch();
try { for (const phone of [false, true]) {
  const ctx = await browser.newContext({ serviceWorkers: 'block', viewport: phone ? { width: 390, height: 844 } : { width: 1920, height: 1080 }, isMobile: phone, hasTouch: phone, timezoneId: 'Europe/Vienna', locale: 'de-AT' });
  await ctx.addInitScript(() => { try { localStorage.setItem('3druckwerkbank:willkommen', '1'); } catch { /* private mode */ }
    window.__gl = { contexts: 0, draws: 0 }; const g = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (t, ...a) { const c = g.call(this, t, ...a); if (/webgl/.test(t) && c) window.__gl.contexts++; return c; };
    const d = WebGLRenderingContext.prototype.drawArrays; WebGLRenderingContext.prototype.drawArrays = function (...a) { window.__gl.draws++; return d.apply(this, a); }; });
  const page = await ctx.newPage(); const errors = []; page.on('pageerror', (e) => errors.push(String(e).slice(0, 200))); await wetterRoute(page, 'klar', t0); await page.clock.setFixedTime(new Date(t0));
  await page.goto(`${APP}/#/start`, { waitUntil: 'networkidle' }); await page.waitForSelector('.m-shell, .stage'); await page.waitForTimeout(1500);
  const look = () => page.evaluate(() => { const l = [...document.querySelectorAll('.w3-drop')]; return { drops: l.length, marked: l.filter((c) => c.parentElement.dataset.w3 === 'on').length, shown: l.filter((c) => +getComputedStyle(c).opacity > 0 && getComputedStyle(c).visibility !== 'hidden').map((c) => c.parentElement.className) }; });
  const name = phone ? 'phone' : 'desktop'; let sum = 0, off = 0; const shown = [];
  for (const w of ['start', 'heute', 'projekte', 'druck', 'material', 'wetter', 'archiv', 'heute']) { await page.evaluate((x) => { location.hash = `#/${x}`; }, w); await page.waitForTimeout(900); const r = await look(); sum += r.drops; off += r.drops - r.marked; shown.push(...r.shown); }
  await page.locator(phone ? '.m-head [aria-label="Konto und Einstellungen"]' : '.topbar [aria-label="Einstellungen"]').first().click(); await page.waitForSelector('.sheet'); await page.waitForTimeout(900);
  { const r = await look(); sum += r.drops; off += r.drops - r.marked; shown.push(...r.shown); ok(await page.evaluate(() => document.querySelector('[data-wasser]').hasAttribute('data-wa-hinten')), `${name}: the root is marked while a sheet is open`); }
  // the mark must not wait for a frame: a sheet that comes in while no frame is given (a busy machine) has it at once
  { const r = await page.evaluate(async () => { const root = document.querySelector('[data-wasser]'), old = window.requestAnimationFrame, s = document.querySelector('.sheet'), p = s.parentNode, n = s.nextSibling, held = []; window.requestAnimationFrame = (f) => held.push(f);
      const turn = () => new Promise((f) => { setTimeout(f, 0); }); const has = () => root.hasAttribute('data-wa-hinten'); s.remove(); await turn(); const gone = has(); p.insertBefore(s, n); await turn(); const back = has(); window.requestAnimationFrame = old; held.forEach((f) => old(f)); return { gone, back }; });
    ok(!r.gone && r.back, `${name}: the mark comes and goes with the sheet, without waiting for a frame`, r); }
  await page.keyboard.press('Escape'); ok(await page.waitForFunction(() => !document.querySelector('.sheet') && !document.querySelector('[data-wasser]').hasAttribute('data-wa-hinten'), null, { timeout: 6000 }).then(() => true, () => false), `${name}: and no longer when it has gone`);
  ok(sum > 20 && off === 0 && !shown.length, `${name}: every drop has its mark, none shows a picture`, { sum, off, shown });
  const gl = await page.evaluate(() => ({ ...window.__gl })); ok(gl.draws === 0 && gl.contexts === 0, `${name}: nothing was drawn for them`, gl);
  if (phone) {
    const glas = (q) => page.evaluate((x) => { const e = document.querySelector(x), c = getComputedStyle(e); return { mark: e.dataset.w3, picture: +getComputedStyle(e.querySelector('.w3-drop')).opacity, fill: c.backgroundImage.includes('gradient'), rim: c.boxShadow !== 'none' }; }, q);
    const gut = (r) => r.mark === 'on' && r.picture === 0 && r.fill && r.rim;
    await page.evaluate(() => { location.hash = '#/heute'; }); await page.waitForTimeout(600);
    await page.locator('.m-main .check').first().click(); await page.waitForSelector('.toast__undo'); await page.waitForTimeout(500); { const r = await glas('.toast__undo'); ok(gut(r), 'phone: „Rückgängig“ in the toast is clear glass', r); }
    await page.locator('.m-head [aria-label="Suche"]').click(); await page.waitForSelector('.cmd__close'); await page.waitForTimeout(700); { const r = await glas('.cmd__close'); ok(gut(r), 'phone: the x of the search is clear glass', r); }
    const g2 = await page.evaluate(() => ({ ...window.__gl })); ok(g2.contexts === 0 && g2.draws === 0, 'phone: no WebGL for them either', g2);
  }
  ok(!errors.length, `${name}: no page error`, errors.join(' | ')); await ctx.close();
} } finally { await browser.close(); }
console.log(bad ? `${bad} FAILED` : 'all checks passed'); process.exit(bad ? 1 : 0);
