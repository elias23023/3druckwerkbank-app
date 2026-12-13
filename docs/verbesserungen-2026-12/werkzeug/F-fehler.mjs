// What does the user see when a part of the app fails? Request interception on the built page (preview :4173), one browser.
//  A  a late part cannot be fetched (desktop: world "Wetter"; phone: the phone shell itself)
//  B  a part throws while it renders (desktop: world "Wetter"; phone: weather page)
//  C  an error outside rendering (event handler, promise): is anything shown?
import fs from 'node:fs'; import path from 'node:path';
import { pw, wetterJson } from '/home/user/3druckwerkbank-app/scripts/wasser/lib.mjs';
const F = path.dirname(new URL(import.meta.url).pathname); const APP = 'http://localhost:4173';
const browser = await pw.chromium.launch(); const out = []; const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function open({ phone = false } = {}) {
  const ctx = await browser.newContext({ serviceWorkers: 'block', viewport: phone ? { width: 390, height: 844 } : { width: 1920, height: 1080 }, isMobile: phone, hasTouch: phone, timezoneId: 'Europe/Vienna', locale: 'de-AT' });
  const page = await ctx.newPage(); const errors = []; page.on('pageerror', (e) => errors.push('pageerror: ' + String(e).slice(0, 160))); page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text().slice(0, 160)); });
  await page.route('**/geocoding-api.open-meteo.com/**', (r) => r.abort());
  await page.route('**/api.open-meteo.com/v1/forecast**', (r) => r.fulfill({ contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(wetterJson(new Date(), 'klar')) }));
  return { ctx, page, errors };
}
const see = (page) => page.evaluate(() => { const vis = (e) => !!e && e.getClientRects().length > 0; const q = (s) => [...document.querySelectorAll(s)].filter(vis);
  return { hash: location.hash, crash: q('.crash').length, crashText: (document.querySelector('.crash')?.innerText || '').replace(/\s+/g, ' ').slice(0, 260), panels: q('.panel').length, islands: q('.island').length, dock: q('.dock button').length, topbar: q('.topbar').length, toast: (document.querySelector('.toast')?.innerText || ''), mShell: q('.m-shell').length, mMain: (document.querySelector('.m-main')?.innerText || '').replace(/\s+/g, ' ').slice(0, 120), mTabs: q('.m-tabs button, .m-nav button, .m-leiste button').length, bodyText: document.body.innerText.replace(/\s+/g, ' ').slice(0, 160), rootKids: document.getElementById('root')?.children.length ?? -1 }; });

// ---------- A desktop: the world's file cannot be fetched
{ const { ctx, page, errors } = await open(); let tries = 0; await page.route('**/assets/Wetter-*.js', (r) => { tries++; r.abort(); });
  await page.goto(`${APP}/#/start`, { waitUntil: 'load' }); await page.waitForSelector('.stage'); await sleep(2500);
  const t0 = Date.now(); await page.evaluate(() => { location.hash = '#/wetter'; }); await sleep(10500);
  const s = await see(page); await page.screenshot({ path: path.join(F, 'fehler-A-desktop-wetter-laedt-nicht.png') });
  out.push({ fall: 'A desktop: Wetter-*.js lässt sich nicht laden', sekunden: +((Date.now() - t0) / 1000).toFixed(1), versuche: tries, ...s, errors: errors.slice(0, 4), fehlerZahl: errors.length }); await ctx.close(); }
// ---------- A phone: the phone shell cannot be fetched
{ const { ctx, page, errors } = await open({ phone: true }); let tries = 0; await page.route('**/assets/Mobile-*.js', (r) => { tries++; r.abort(); });
  const t0 = Date.now(); await page.goto(`${APP}/#/start`, { waitUntil: 'load' }); await sleep(10500);
  const s = await see(page); await page.screenshot({ path: path.join(F, 'fehler-A-handy-huelle-laedt-nicht.png') });
  out.push({ fall: 'A Handy: Mobile-*.js lässt sich nicht laden', sekunden: +((Date.now() - t0) / 1000).toFixed(1), versuche: tries, ...s, errors: errors.slice(0, 4), fehlerZahl: errors.length }); await ctx.close(); }
// ---------- B desktop: the world throws while rendering
{ const { ctx, page, errors } = await open(); await page.route('**/assets/Wetter-*.js', (r) => r.fulfill({ contentType: 'text/javascript', body: "export function Wetter(){ throw new Error('Probe: die Wetter-Welt wirft beim Zeichnen'); }" }));
  await page.goto(`${APP}/#/start`, { waitUntil: 'load' }); await page.waitForSelector('.stage'); await sleep(2500);
  const vor = await see(page); await page.evaluate(() => { location.hash = '#/wetter'; }); await sleep(2500);
  const s = await see(page); await page.screenshot({ path: path.join(F, 'fehler-B-desktop-wetter-wirft.png') });
  // "Neu laden" on the crash page
  let nach = null; if (s.crash) { await page.locator('.crash button', { hasText: 'Neu laden' }).click(); await sleep(3500); nach = await see(page); }
  out.push({ fall: 'B desktop: Wetter wirft beim Zeichnen', vorher: { panels: vor.panels, islands: vor.islands, dock: vor.dock }, ...s, nachNeuLaden: nach && { hash: nach.hash, crash: nach.crash, islands: nach.islands, dock: nach.dock }, errors: errors.slice(0, 3), fehlerZahl: errors.length }); await ctx.close(); }
// ---------- B phone: the weather page throws
{ const { ctx, page, errors } = await open({ phone: true }); await page.route('**/assets/MWetter-*.js', (r) => r.fulfill({ contentType: 'text/javascript', body: "export function MWetter(){ throw new Error('Probe: die Wetterseite wirft beim Zeichnen'); }" }));
  await page.goto(`${APP}/#/start`, { waitUntil: 'load' }); await page.waitForSelector('.m-shell'); await sleep(2500);
  await page.evaluate(() => { location.hash = '#/wetter'; }); await sleep(2500);
  const s = await see(page); await page.screenshot({ path: path.join(F, 'fehler-B-handy-wetter-wirft.png') });
  out.push({ fall: 'B Handy: Wetterseite wirft beim Zeichnen', ...s, errors: errors.slice(0, 3), fehlerZahl: errors.length }); await ctx.close(); }
// ---------- C: errors outside rendering
{ const { ctx, page, errors } = await open(); await page.goto(`${APP}/#/start`, { waitUntil: 'load' }); await page.waitForSelector('.stage'); await sleep(2000);
  const handlers = await page.evaluate(() => ({ onerror: typeof window.onerror, onunhandledrejection: typeof window.onunhandledrejection }));
  await page.evaluate(() => { setTimeout(() => { throw new Error('Probe: Fehler in einem Zeitgeber'); }, 0); Promise.reject(new Error('Probe: abgelehntes Versprechen ohne Fänger')); }); await sleep(1500);
  const s = await see(page);
  out.push({ fall: 'C desktop: Fehler außerhalb des Zeichnens (Zeitgeber, Promise)', handlers, crash: s.crash, toast: s.toast, islands: s.islands, errors: errors.slice(0, 4), fehlerZahl: errors.length }); await ctx.close(); }
await browser.close(); fs.writeFileSync(path.join(F, 'fehler.json'), JSON.stringify(out, null, 1)); console.log(JSON.stringify(out, null, 1)); process.exit(0);
