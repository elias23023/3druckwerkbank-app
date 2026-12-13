// (5) The update path, observed with two copies of the build served one after the other on port 4403 (upd/v1, upd/v2; update-setup.mjs).
//   node update.mjs <laufend|start|langsam> [desktop|handy]
// laufend  the app is open with v1 while v2 is put on the server: when does the page learn of it, what does the person see, what does "Neu laden" do
// start    the app (v1 installed) was closed while v2 was put on the server: what does the next start show
// langsam  as start, but the server takes 5 s for the page (the worker waits 3.5 s): which build runs, and is a hint shown
import fs from 'node:fs'; import path from 'node:path';
import { pw, PROFIL, ZEIT, wetterJson, kb, save, sleep, HERE } from './gemein.mjs';
const [fall = 'laufend', profil = 'desktop'] = process.argv.slice(2);
const B = 'http://127.0.0.1:4403'; const V1 = path.join(HERE, 'upd/v1'), V2 = path.join(HERE, 'upd/v2');
const ctl = async (p) => (await fetch(B + p)).text(); const log = async (clear) => JSON.parse(await ctl('/__d/log' + (clear ? '?clear=1' : '')));
const dir = path.join(HERE, 'update'); fs.mkdirSync(dir, { recursive: true });
await ctl('/__d/root?dir=' + encodeURIComponent(V1)); await ctl('/__d/delay?ms=0'); await log(true);
const browser = await pw.chromium.launch();
const context = await browser.newContext({ ...PROFIL[profil], locale: 'de-AT', timezoneId: 'Europe/Vienna', serviceWorkers: 'allow' });
// the weather answered in the page (no clock override here: the test moves the page's clock with Playwright)
await context.addInitScript(({ body }) => { const real = window.fetch; window.fetch = function (i) { const u = typeof i === 'string' ? i : i && i.url ? i.url : String(i); if (/geocoding-api\.open-meteo\.com/.test(u)) return Promise.reject(new TypeError('Failed to fetch')); if (/api\.open-meteo\.com\/v1\/forecast/.test(u)) return Promise.resolve(new Response(body, { status: 200, headers: { 'content-type': 'application/json' } })); return real.apply(this, arguments); }; }, { body: JSON.stringify(wetterJson(new Date(ZEIT.tag), 'klar')) });
const out = { fall, profil, schritte: [] }; const note = (s, extra = {}) => { out.schritte.push({ t: Date.now(), s, ...extra }); console.log(`  ${s}${Object.keys(extra).length ? ' ' + JSON.stringify(extra).slice(0, 400) : ''}`); };
const state = (page) => page.evaluate(async () => { const reg = await navigator.serviceWorker.getRegistration(); const keys = await caches.keys(); return { stand: document.querySelector('meta[name="wb-stand"]')?.content, v2: document.documentElement.dataset.dV2 === '1', controller: !!navigator.serviceWorker.controller, active: reg?.active?.state || '', waiting: reg?.waiting?.state || '', installing: reg?.installing?.state || '', caches: keys, toast: document.querySelector('.toast')?.innerText?.replace(/\s+/g, ' ') || '' }; });
const sumLog = (l) => { const own = l.filter((e) => !e.url.startsWith('/__d/')); return { n: own.length, kB: +kb(own.reduce((a, e) => a + e.bytes, 0)), byWorker: own.filter((e) => e.ref === '/sw.js').length, urls: own.map((e) => `${e.status} ${e.url.replace('/assets/', '')} ${e.bytes}${e.ref === '/sw.js' ? ' (Worker)' : ''}`) }; };
const waitSw = (page) => page.evaluate(() => new Promise((ok) => { const t = setTimeout(() => ok('kein Worker nach 20 s'), 20000); navigator.serviceWorker.ready.then(() => { const done = () => { if (navigator.serviceWorker.controller) { clearTimeout(t); ok('aktiv'); } }; done(); navigator.serviceWorker.addEventListener('controllerchange', done); }); }));

let page = await context.newPage(); let navs = 0; page.on('framenavigated', (f) => { if (f === page.mainFrame()) navs += 1; });
if (fall === 'laufend') await page.clock.install({ time: new Date(ZEIT.tag) });
await page.goto(`${B}/`, { waitUntil: 'load' }); note('v1 geöffnet: Worker ' + await waitSw(page)); await sleep(4000);
note('Zustand mit v1', await state(page)); const first = sumLog(await log(true)); note(`erster Besuch: ${first.n} Anfragen, ${first.kB} kB`);

if (fall === 'laufend') {
  await ctl('/__d/root?dir=' + encodeURIComponent(V2)); const tDeploy = Date.now(); note('v2 liegt auf dem Server; die App bleibt offen, niemand tut etwas');
  await sleep(15000); note('15 s später', { ...(await state(page)), anfragen: sumLog(await log(false)).n });
  // five minutes pass: the app's timer runs, but it only checks when the last check is 30 minutes old
  await page.clock.fastForward('05:01'); await sleep(4000); note('5 Minuten später (Uhr der Seite vorgestellt)', { ...(await state(page)), anfragen: sumLog(await log(false)).urls });
  // the person goes away and comes back (visibilitychange) after 10 minutes: also no check
  await page.evaluate(() => { document.dispatchEvent(new Event('visibilitychange')); }); await sleep(3000); note('Zurück in den Vordergrund nach 5 Minuten (visibilitychange)', { ...(await state(page)), anfragen: sumLog(await log(false)).n });
  // 31 minutes after the start: the next tick of the timer checks
  const t1 = Date.now(); await page.clock.fastForward('26:00');
  let seen = 0; for (let i = 0; i < 80; i++) { const s = await state(page); if (s.toast.includes('Neue Version')) { seen = Date.now() - t1; break; } await sleep(250); }
  note(`31 Minuten nach dem Start: Hinweis ${seen ? `nach ${seen} ms da` : 'NICHT erschienen'}`, await state(page)); const upd1 = sumLog(await log(true)); note(`bis zum Hinweis geladen: ${upd1.n} Anfragen, ${upd1.kB} kB`, { urls: upd1.urls });
  await page.screenshot({ path: path.join(dir, `${profil}-hinweis.png`) });
  const box = await page.evaluate(() => { const t = document.querySelector('.toast'); if (!t) return null; const r = t.getBoundingClientRect(); const b = t.querySelector('button').getBoundingClientRect(); return { toast: [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)], knopf: [Math.round(b.width), Math.round(b.height)], vh: innerHeight }; }); note('Lage des Hinweises', box || {});
  note('Seiten-Navigationen bis hier (1 = nur das erste Öffnen, nichts lädt von selbst neu)', { navs });
  // the hint stays? 20 s later
  await sleep(20000); note('20 s später steht der Hinweis noch', { toast: (await state(page)).toast });
  const t2 = Date.now(); await page.locator('.toast button').click(); await page.waitForLoadState('load'); await sleep(2500);
  note(`„Neu laden“ gedrückt: neu geladen nach ${Date.now() - t2 - 2500} ms`, await state(page)); const upd2 = sumLog(await log(true)); note(`nach „Neu laden“ geladen: ${upd2.n} Anfragen, ${upd2.kB} kB`, { urls: upd2.urls });
  out.update = { biszumHinweis: upd1, nachNeuLaden: upd2, hinweisNachMs: seen };
} else {
  await page.close(); await ctl('/__d/root?dir=' + encodeURIComponent(V2)); if (fall === 'langsam') await ctl('/__d/delay?ms=5000');
  note(fall === 'langsam' ? 'App geschlossen, v2 auf dem Server, die Seite braucht 5 s' : 'App geschlossen, v2 auf dem Server'); await log(true);
  page = await context.newPage(); const t = Date.now(); await page.goto(`${B}/`, { waitUntil: 'load' }); note(`neu gestartet: load nach ${Date.now() - t} ms`, await state(page));
  for (const w of [2000, 4000, 6000]) { await sleep(2000); note(`${w / 1000} s nach dem Start`, await state(page)); }
  await page.screenshot({ path: path.join(dir, `${profil}-${fall}.png`) });
  const upd = sumLog(await log(true)); note(`beim Start geladen: ${upd.n} Anfragen, ${upd.kB} kB`, { urls: upd.urls }); out.update = upd;
  if ((await state(page)).toast.includes('Neue Version')) { await page.locator('.toast button').click(); await page.waitForLoadState('load'); await sleep(2500); note('„Neu laden“ gedrückt', await state(page)); const u2 = sumLog(await log(true)); note(`danach geladen: ${u2.n} Anfragen, ${u2.kB} kB`); }
}
await ctl('/__d/delay?ms=0'); await ctl('/__d/root?dir=' + encodeURIComponent(V1));
await browser.close(); save(`update/${fall}-${profil}.json`, out);
