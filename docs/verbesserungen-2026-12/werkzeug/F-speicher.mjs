// How often and how much does the store write to localStorage? Built page (preview :4173), desktop, demo workshop.
// Run 1: the demo state as it is. Run 2: the same with 30 embedded photos of about 100 kB in one project (a workshop without account).
import fs from 'node:fs'; import path from 'node:path'; import crypto from 'node:crypto';
import { pw, wetterJson } from '/home/user/3druckwerkbank-app/scripts/wasser/lib.mjs';
const F = path.dirname(new URL(import.meta.url).pathname); const APP = 'http://localhost:4173';
const browser = await pw.chromium.launch(); const sleep = (ms) => new Promise((r) => setTimeout(r, ms)); const out = [];
const INIT = () => {
  const set = Storage.prototype.setItem; const js = JSON.stringify; window.__w = { n: 0, bytes: 0, ms: 0, keys: {}, strN: 0, strMs: 0 };
  Storage.prototype.setItem = function (k, v) { const t = performance.now(); try { return set.call(this, k, v); } finally { const w = window.__w; w.n++; w.bytes += String(v).length; w.ms += performance.now() - t; w.keys[k] = (w.keys[k] || 0) + 1; } };
  JSON.stringify = function (...a) { const t = performance.now(); const r = js.apply(this, a); const d = performance.now() - t; if (typeof r === 'string' && r.length > 20000) { window.__w.strN++; window.__w.strMs += d; } return r; };
};
for (const fall of ['Beispiel-Werkstatt wie sie ist', 'mit 30 eingebetteten Fotos zu je rund 100 kB']) {
  const ctx = await browser.newContext({ serviceWorkers: 'block', viewport: { width: 1920, height: 1080 }, timezoneId: 'Europe/Vienna', locale: 'de-AT' });
  await ctx.addInitScript(INIT); const page = await ctx.newPage(); const errors = []; page.on('pageerror', (e) => errors.push(String(e).slice(0, 160)));
  await page.route('**/geocoding-api.open-meteo.com/**', (r) => r.abort());
  await page.route('**/api.open-meteo.com/v1/forecast**', (r) => r.fulfill({ contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(wetterJson(new Date(), 'klar')) }));
  await page.goto(`${APP}/#/start`, { waitUntil: 'load' }); await page.waitForSelector('.stage'); await sleep(3000);
  if (fall.startsWith('mit')) {
    const photo = 'data:image/jpeg;base64,' + crypto.randomBytes(75_000).toString('base64');
    await page.evaluate((photo) => { const k = '3druckwerkbank:v1'; const j = JSON.parse(localStorage.getItem(k)); const p = j.state.projects[0]; for (let i = 0; i < 30; i++) p.files.push({ id: `f-probe-${i}`, name: `Foto ${i}.jpg`, kind: 'foto', createdAt: new Date().toISOString(), dataUrl: photo, size: 75000 }); localStorage.setItem(k, JSON.stringify(j)); }, photo);
    await page.reload({ waitUntil: 'load' }); await page.waitForSelector('.stage'); await sleep(3000);
  }
  const size = await page.evaluate(() => (localStorage.getItem('3druckwerkbank:v1') || '').length);
  const reset = () => page.evaluate(() => { window.__w = { n: 0, bytes: 0, ms: 0, keys: {}, strN: 0, strMs: 0 }; });
  const take = async (name) => { const w = await page.evaluate(() => window.__w); out.push({ fall, zustandZeichen: size, schritt: name, schreiben: w.n, zeichen: w.bytes, msSetItem: +w.ms.toFixed(1), stringify: w.strN, msStringify: +w.strMs.toFixed(1), schluessel: w.keys }); };
  // 1 nothing: 10 s of rest
  await reset(); await sleep(10000); await take('10 s nichts tun');
  // 2 open and close the settings sheet five times
  await reset(); for (let i = 0; i < 5; i++) { await page.locator('.topbar [aria-label="Einstellungen"]').click(); await page.waitForSelector('.sheet'); await sleep(350); await page.keyboard.press('Escape'); await sleep(450); } await take('Einstellungen 5-mal öffnen und schließen');
  // 3 walk through five worlds (dock)
  await reset(); for (const w of ['heute', 'projekte', 'druck', 'material', 'start']) { await page.evaluate((w) => { location.hash = '#/' + w; }, w); await sleep(700); } await take('fünf Welten ansehen');
  // 4 search: open, type ten letters, close
  await reset(); await page.locator('.topbar [aria-label^="Suche öffnen"]').click(); await sleep(400); await page.keyboard.type('halterung1', { delay: 60 }); await sleep(300); await page.keyboard.press('Escape'); await sleep(400); await take('Suche öffnen, zehn Zeichen tippen, schließen');
  out.push({ fall, fehler: errors.slice(0, 3) }); await ctx.close();
}
await browser.close(); fs.writeFileSync(path.join(F, 'speicher.json'), JSON.stringify(out, null, 1)); for (const o of out) console.log(JSON.stringify(o)); process.exit(0);
