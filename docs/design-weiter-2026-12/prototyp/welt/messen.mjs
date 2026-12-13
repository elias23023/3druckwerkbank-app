// How much does the browser draw on the Start page (2000 x 993, day)? As built, with the scene asleep, with the signs of welt-1 alive.
// A trace of 6 s per state: BeginFrame = pictures asked for, DrawFrame = pictures drawn (software graphics here: about 10 a second at most),
// and the time of the main thread in that window (CDP Performance.getMetrics, TaskDuration).
import fs from 'fs';
import { openDesktop } from '/home/user/3druckwerkbank-app/scripts/wasser/desktop-lib.mjs';
import { einspielen, W } from './gemein.mjs';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const d = await openDesktop({ format: '2000', zeit: 'tag', wetter: 'klar', uhr: 'steht', start: { sleep: 4000 } });
await d.go('start'); const page = d.page; const cdp = await page.context().newCDPSession(page); await cdp.send('Performance.enable');
const task = async () => { const m = (await cdp.send('Performance.getMetrics')).metrics; return m.find((x) => x.name === 'TaskDuration').value * 1000; };
const ruht = () => page.evaluate(() => document.querySelector('[data-wasser]').hasAttribute('data-wa-ruht'));
const warteRuhe = async () => { const t = Date.now(); while (Date.now() - t < 45000) { if (await ruht()) return true; await sleep(300); } return false; };
const wecken = async () => { await page.mouse.move(900, 500); await page.mouse.move(905, 505); await sleep(200); };
async function zaehlen(label, { wach = false, ms = 6000 } = {}) {
  if (wach) { await wecken(); } else { await wecken(); await warteRuhe(); await sleep(700); }
  const vor = await ruht(); const t0 = await task();
  await d.browser.startTracing(page, { categories: ['disabled-by-default-devtools.timeline.frame', 'devtools.timeline', 'viz', 'benchmark'] });
  if (wach) { for (let i = 0; i < ms / 1000; i++) { await page.mouse.move(900 + i * 7, 500 + i * 3); await sleep(1000); } } else await sleep(ms);   // (awake: a small move of the pointer every second, as a person would)
  const ev = JSON.parse((await d.browser.stopTracing()).toString()).traceEvents; const t1 = await task();
  const n = { BeginFrame: 0, DrawFrame: 0, Paint: 0 }; for (const e of ev) { if (e.ph === 'E' || e.ph === 'e') continue; if (e.name in n) n[e.name]++; }
  const anim = await page.evaluate(() => document.getAnimations().filter((x) => x.playState === 'running' && x.effect && x.effect.target && getComputedStyle(x.effect.target).animationPlayState !== 'paused' && x.effect.getTiming().iterations === Infinity).length);
  const r = { label, wasserRuht: vor, angefragtJeS: +(n.BeginFrame / ms * 1000).toFixed(1), gezeichnetJeS: +(n.DrawFrame / ms * 1000).toFixed(1), paintJeS: +(n.Paint / ms * 1000).toFixed(1), hauptthreadMsJe10s: Math.round((t1 - t0) / ms * 10000), endlosLaufend: anim };
  console.log(JSON.stringify(r)); return r;
}
const out = [];
out.push(await zaehlen('wie gebaut, wach', { wach: true }));
out.push(await zaehlen('wie gebaut, Wasser ruht'));
await einspielen(page); await page.evaluate(() => window.Welt.schlaf());
out.push(await zaehlen('Szene schläft mit dem Wasser (Regel, Film hält an), Wasser ruht'));
await page.evaluate(() => { const W = window.Welt; W.zeichen({ druck: { p: .46, farbe: '#1b1b1f', rest: 'noch 1 h 40' }, trockner: true, knapp: 'ABS Grau', wind: .55 }); W.sack({ kmh: 11, boe: 26 }); W.boeBereit(); });
out.push(await zaehlen('dazu Lebenszeichen und Windsack, Wasser ruht'));
out.push(await zaehlen('dazu Lebenszeichen und Windsack, wach', { wach: true }));
fs.writeFileSync(`${W}/messung.json`, JSON.stringify({ wo: 'Start, Desktop 2000 x 993, Tag, Beispiel-Werkstatt; Chromium ohne Grafikkarte (Software)', fenster: '6 s je Zustand', zeilen: out }, null, 1));
console.log('errors', d.errors); await d.close();
