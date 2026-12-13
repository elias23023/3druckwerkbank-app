// welt-3: what do the layers cost? World "projekte" (2000 x 993, day), five project islands. Same method as messen.mjs.
import fs from 'fs';
import { openDesktop } from '/home/user/3druckwerkbank-app/scripts/wasser/desktop-lib.mjs';
import { einspielen, W } from './gemein.mjs';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const STAND = { 'Sensorhalter Garten': [.68, '#f2f2f0'], 'Bewässerungsclip': [.80, '#1b1b1f'], 'Werkzeug-Organizer': [.30, '#2f4a8a'], 'ESP32-Wettergehäuse': [.20, '#f2f2f0'], 'Zahnrad Mixer': [.05, '#d9cdb0'] };
const d = await openDesktop({ format: '2000', zeit: 'tag', wetter: 'klar', uhr: 'steht', start: { sleep: 4000 } });
await d.go('projekte'); const page = d.page; const cdp = await page.context().newCDPSession(page); await cdp.send('Performance.enable');
const task = async () => (await cdp.send('Performance.getMetrics')).metrics.find((x) => x.name === 'TaskDuration').value * 1000;
const ruht = () => page.evaluate(() => document.querySelector('[data-wasser]').hasAttribute('data-wa-ruht'));
const warteRuhe = async () => { const t = Date.now(); while (Date.now() - t < 45000) { if (await ruht()) return true; await sleep(300); } return false; };
const wecken = async () => { await page.mouse.move(900, 300); await page.mouse.move(905, 305); await sleep(200); };
async function zaehlen(label, { wach = false, ms = 6000 } = {}) {
  await wecken(); if (!wach) { await warteRuhe(); await sleep(700); }
  const vor = await ruht(); const t0 = await task();
  await d.browser.startTracing(page, { categories: ['disabled-by-default-devtools.timeline.frame', 'devtools.timeline', 'viz', 'benchmark'] });
  if (wach) { for (let i = 0; i < ms / 1000; i++) { await page.mouse.move(900 + i * 7, 300 + i * 3); await sleep(1000); } } else await sleep(ms);
  const ev = JSON.parse((await d.browser.stopTracing()).toString()).traceEvents; const t1 = await task();
  const n = { BeginFrame: 0, DrawFrame: 0, Paint: 0 }; for (const e of ev) { if (e.ph === 'E' || e.ph === 'e') continue; if (e.name in n) n[e.name]++; }
  const r = { label, wasserRuht: vor, angefragtJeS: +(n.BeginFrame / ms * 1000).toFixed(1), gezeichnetJeS: +(n.DrawFrame / ms * 1000).toFixed(1), paintJeS: +(n.Paint / ms * 1000).toFixed(1), hauptthreadMsJe10s: Math.round((t1 - t0) / ms * 10000) };
  console.log(JSON.stringify(r)); return r;
}
const out = [];
out.push(await zaehlen('wie gebaut, wach', { wach: true }));
await einspielen(page); await page.evaluate(() => window.Welt.schlaf());
out.push(await zaehlen('Szene schläft mit dem Wasser, Wasser ruht'));
const n = await page.evaluate((s) => window.Welt.schichten(s, { laeuft: ['Bewässerungsclip'], steht: false }), STAND);
out.push(await zaehlen(`dazu Schichten auf ${n} Inseln, Wasser ruht`));
out.push(await zaehlen(`dazu Schichten auf ${n} Inseln, wach`, { wach: true }));
const j = JSON.parse(fs.readFileSync(`${W}/messung.json`, 'utf8')); j.schichten = { wo: 'Welt Projekte, Desktop 2000 x 993, Tag, fünf Projekt-Inseln', zeilen: out }; fs.writeFileSync(`${W}/messung.json`, JSON.stringify(j, null, 1));
console.log('errors', d.errors); await d.close();
