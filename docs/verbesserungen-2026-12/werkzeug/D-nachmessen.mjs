// Auditor D: small follow-up measurements at rest (water resting), start page, one browser.
//  (a) what the two proposed rules would bring (pause rule of the weather pictures repaired; the scene rests with the water; film paused)
//  (b) the film alone with and without backdrop filters
//  (c) an open sheet: does the scene behind it keep drawing?
//   node nachmessen.mjs <desktop|handy>
import { pw, BASE, ctxOpts, vorab, sleep, save, median } from './gemein.mjs';
const profil = process.argv[2] || 'desktop'; const handy = profil === 'handy';
const browser = await pw.chromium.launch(); const context = await browser.newContext(ctxOpts(profil)); await vorab(context, { zeit: 'tag', wetter: 'klar' });
const page = await context.newPage(); const cdp = await context.newCDPSession(page); await cdp.send('Performance.enable'); const bcdp = await browser.newBrowserCDPSession();
await page.goto(`${BASE}/#/start`, { waitUntil: 'load' }); await sleep(5000);
const ruhen = async () => { const t0 = Date.now(); while (Date.now() - t0 < 45000) { if (await page.evaluate(() => document.querySelector('[data-wasser]')?.hasAttribute('data-wa-ruht'))) { await sleep(1200); return true; } await sleep(500); } return false; };
const metrics = async () => Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map((m) => [m.name, m.value]));
const procs = async () => { const o = {}; for (const p of (await bcdp.send('SystemInfo.getProcessInfo')).processInfo) o[p.type] = (o[p.type] || 0) + p.cpuTime; return o; };
const NAMEN = ['BeginFrame', 'BeginMainThreadFrame', 'Layout', 'DrawFrame', 'Display::DrawAndSwap'];
async function messen(label, ms = 10000) {
  const m0 = await metrics(), p0 = await procs(); await sleep(ms); const m1 = await metrics(), p1 = await procs();
  await browser.startTracing(page, { categories: ['disabled-by-default-devtools.timeline.frame', 'devtools.timeline', 'viz', 'benchmark'] }); await sleep(4000);
  const ev = JSON.parse((await browser.stopTracing()).toString()).traceEvents; const n = Object.fromEntries(NAMEN.map((k) => [k, 0])); for (const e of ev) { if (e.ph === 'E' || e.ph === 'e') continue; if (e.name in n) n[e.name]++; }
  const st = await page.evaluate(() => ({ ruht: document.querySelector('[data-wasser]')?.hasAttribute('data-wa-ruht'), laufend: document.getAnimations().filter((a) => a.playState === 'running').length, film: [...document.querySelectorAll('video')].map((v) => !v.paused), sheet: !!document.querySelector('.sheet') }));
  const z = { label, taskMs: Math.round((m1.TaskDuration - m0.TaskDuration) * 1000), styles: m1.RecalcStyleCount - m0.RecalcStyleCount, layouts: m1.LayoutCount - m0.LayoutCount, gpuMs: Math.round(((p1.GPU || 0) - (p0.GPU || 0)) * 1000), rendererMs: Math.round(((p1.renderer || 0) - (p0.renderer || 0)) * 1000),
    angefragt: Math.round(n.BeginFrame / 4 * 10) / 10, gezeichnet: Math.round(n.DrawFrame / 4 * 10) / 10, anzeige: Math.round(n['Display::DrawAndSwap'] / 4 * 10) / 10, hauptthread: Math.round(n.BeginMainThreadFrame / 4 * 10) / 10, ...st };
  console.log(`${label.padEnd(46)} Task ${String(z.taskMs).padStart(5)} ms/10 s  Stil ${String(z.styles).padStart(3)}  Layout ${String(z.layouts).padStart(3)}  GPU ${String(z.gpuMs).padStart(5)} ms  | je s: angefragt ${z.angefragt} gezeichnet ${z.gezeichnet} Anzeige ${z.anzeige} Hauptthread ${z.hauptthread} | laufend ${z.laufend} Film ${JSON.stringify(z.film)} ruht ${z.ruht} Bogen ${z.sheet}`);
  return z;
}
const css = (id, text) => page.evaluate(({ id, text }) => { let st = document.getElementById(id); if (!text) { if (st) st.remove(); return; } if (!st) { st = document.createElement('style'); st.id = id; document.head.appendChild(st); } st.textContent = text; }, { id, text });
const film = (an) => page.evaluate((an) => document.querySelectorAll('video').forEach((v) => { if (an) v.play().catch(() => {}); else v.pause(); }), an);
const FIX1 = '.wb *, .tb * { animation-play-state: var(--wa-lauf, running) !important; }';
const FIX2 = '[data-wasser][data-wa-ruht] :is(.cloudbank, .island__body, .season-fx i, .scroll-hint, .scroll-hint .ico) { animation-play-state: paused !important; }';
const res = { profil, base: BASE, zeilen: [] }; const z = async (l) => { res.zeilen.push(await messen(l)); };
res.ruht = await ruhen();
// (a)
await z('a0 wie es ist (Wasser ruht)');
await css('d-fix1', FIX1); await sleep(800); await z('a1 Pausenregel der Wetterbilder repariert');
await css('d-fix2', FIX2); await sleep(800); await z('a2 dazu: Szene ruht mit dem Wasser');
await film(false); await sleep(500); await z('a3 dazu: Film pausiert');
await film(true); await css('d-fix1', ''); await css('d-fix2', ''); await sleep(500);
// (b) the film alone, with and without backdrop filters (three times each, alternating)
await css('d-anim', '*,*::before,*::after{animation-play-state:paused!important}'); await sleep(500);
for (let i = 1; i <= 3; i++) { await css('d-filter', ''); await sleep(400); await z(`b nur Film, mit Filtern #${i}`); await css('d-filter', '*,*::before,*::after{backdrop-filter:none!important;-webkit-backdrop-filter:none!important}'); await sleep(400); await z(`b nur Film, ohne Filter #${i}`); }
await css('d-filter', ''); await css('d-anim', ''); await sleep(500);
// (c) an open sheet
try {
  if (handy) await page.locator('.m-head [aria-label="Konto und Einstellungen"]').first().click({ timeout: 4000 }); else await page.locator('.topbar [aria-label="Einstellungen"]').first().click({ timeout: 4000 });
  await page.waitForSelector('.sheet', { timeout: 4000 }); await sleep(1500); await z('c0 Bogen offen, gleich danach (Wasser wach)');
  res.ruhtMitBogen = await ruhen(); await z('c1 Bogen offen, Wasser ruht');
  await css('d-anim', '*,*::before,*::after{animation-play-state:paused!important}'); await film(false); await sleep(600); await z('c2 Bogen offen, alles angehalten, Film aus');
} catch (e) { res.bogenFehler = String(e).split('\n')[0].slice(0, 160); console.log('Bogen:', res.bogenFehler); }
await browser.close(); save(`leerlauf/nachmessen-${profil}.json`, res);
