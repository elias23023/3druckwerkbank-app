// Auditor D: what moves on the phone start page while it loads? layout-shift entries with their sources, caught at once
// (Lighthouse only says "element removed"). Phone profile, CPU x4, slow network (150 ms, 1.6 Mbit/s), three runs.
import { pw, BASE, ctxOpts, vorab, sleep, save } from './gemein.mjs';
const out = [];
for (let n = 1; n <= 3; n++) {
  const browser = await pw.chromium.launch(); const context = await browser.newContext(ctxOpts('handy')); await vorab(context, { zeit: 'tag', wetter: 'klar' });
  await context.addInitScript(() => {
    window.__ls = []; const name = (el) => !el ? '(weg)' : el.nodeType !== 1 ? '#text in ' + name(el.parentElement) : el.tagName.toLowerCase() + (typeof el.className === 'string' && el.className ? '.' + el.className.trim().split(/\s+/).slice(0, 3).join('.') : '');
    try { new PerformanceObserver((l) => { for (const e of l.getEntries()) { if (e.hadRecentInput) continue; window.__ls.push({ t: Math.round(e.startTime), wert: +e.value.toFixed(4), quellen: (e.sources || []).slice(0, 4).map((s) => ({ el: name(s.node), eltern: s.node && s.node.parentElement ? name(s.node.parentElement) : '', von: [Math.round(s.previousRect.x), Math.round(s.previousRect.y), Math.round(s.previousRect.width), Math.round(s.previousRect.height)], nach: [Math.round(s.currentRect.x), Math.round(s.currentRect.y), Math.round(s.currentRect.width), Math.round(s.currentRect.height)] })), schriften: document.fonts ? [...document.fonts].filter((f) => f.status === 'loaded').length : -1, karte: !!document.querySelector('.tk--himmel'), wetter: !!document.querySelector('.tk__temp') }); } }).observe({ type: 'layout-shift', buffered: true }); } catch {}
  });
  const page = await context.newPage(); const cdp = await context.newCDPSession(page);
  await cdp.send('Network.enable'); await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 150, downloadThroughput: 1638400 / 8, uploadThroughput: 675000 / 8 });
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  await page.goto(`${BASE}/`, { waitUntil: 'load' }); await sleep(9000);
  const ls = await page.evaluate(() => window.__ls); await browser.close();
  const cls = ls.reduce((a, b) => a + b.wert, 0); out.push({ lauf: n, summe: +cls.toFixed(3), verschiebungen: ls });
  console.log(`Lauf ${n}: Summe ${cls.toFixed(3)} aus ${ls.length} Verschiebungen`);
  for (const e of ls.filter((x) => x.wert >= 0.005)) console.log(`   t=${e.t} ms wert=${e.wert} Schriften geladen=${e.schriften} Wetter da=${e.wetter} |`, e.quellen.map((q) => `${q.el} [in ${q.eltern}] ${q.von.join(',')} -> ${q.nach.join(',')}`).join(' || ').slice(0, 520));
}
save('laden/cls-handy-start.json', out);
