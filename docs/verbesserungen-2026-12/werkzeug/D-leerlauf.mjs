// Auditor D, part 3: what the app costs while nothing happens.
// One browser, one page per run. CDP Performance.getMetrics before and after each window; CPU seconds of the browser's
// processes (SystemInfo.getProcessInfo) next to it. Nothing is written outside this folder.
//
//   node leerlauf.mjs tabelle   <profil> <ansicht>          one view: awake 1x, resting 1x, resting 4x, awake 4x (one window each)
//   node leerlauf.mjs varianten <profil> [ansicht]          start view, live switches, 3 rounds: base / no tick / no film / no filters / hidden
//   node leerlauf.mjs einzel    <profil> <variante> [ans.]  own session: basis | ohneWebgl | reduziert | nacht ; 3 awake + 3 resting windows
// Options: --ms 20000 (window), --runden 3, --zeit tag|nacht, --out file.json
import fs from 'node:fs'; import path from 'node:path';
import { pw, BASE, HERE, ctxOpts, vorab, sleep, save, median } from './gemein.mjs';

const args = process.argv.slice(2); const opt = (n, d) => { const i = args.indexOf('--' + n); if (i < 0) return d; const v = args[i + 1]; args.splice(i, 2); return v; };
const MS = Number(opt('ms', 20000)), RUNDEN = Number(opt('runden', 3)), ZEITNAME = opt('zeit', 'tag'), OUT = opt('out', '');
const [mode, profil, a3, a4] = args;
const ROUTE = { start: '#/start', heute: '#/heute', projekte: '#/projekte', innen: '#/projekte/p-sensorhalter', druck: '#/druck', material: '#/material', wetter: '#/wetter', archiv: '#/archiv' };

const INIT = () => {
  const d = (window.__d = { takt: 0, raf: 0, taktAus: false, intervalle: {} });
  const si = window.setInterval;
  window.setInterval = function (fn, ms, ...rest) {
    d.intervalle[ms] = (d.intervalle[ms] || 0) + 1;
    if (ms === 1000 && typeof fn === 'function') { const f = fn; fn = function () { if (d.taktAus) return undefined; d.takt++; return f.apply(this, arguments); }; }
    return si.call(window, fn, ms, ...rest);
  };
  const raf = window.requestAnimationFrame;
  window.requestAnimationFrame = function (cb) { return raf.call(window, function (t) { d.raf++; return cb(t); }); };
};

async function open({ reduced = false, zeit = ZEITNAME } = {}) {
  const browser = await pw.chromium.launch();
  const context = await browser.newContext(ctxOpts(profil, reduced ? { reducedMotion: 'reduce' } : {}));
  await vorab(context, { zeit, wetter: 'klar' }); await context.addInitScript(INIT);
  const page = await context.newPage(); const errors = [];
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 200))); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 200)); });
  const cdp = await context.newCDPSession(page); await cdp.send('Performance.enable');
  let bcdp = null; try { bcdp = await browser.newBrowserCDPSession(); await bcdp.send('SystemInfo.getProcessInfo'); } catch { bcdp = null; }
  return { browser, context, page, cdp, bcdp, errors };
}
async function goto(s, ansicht) {
  await s.page.goto(`${BASE}/${ROUTE[ansicht] ?? ansicht}`, { waitUntil: 'load' });
  await s.page.evaluate(() => document.fonts.ready.then(() => true)); await sleep(6000);   // idle preloading of the other parts and pictures is over by then
}
const metrics = async (cdp) => Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map((m) => [m.name, m.value]));
const procs = async (bcdp) => { if (!bcdp) return null; const o = {}; for (const p of (await bcdp.send('SystemInfo.getProcessInfo')).processInfo) o[p.type] = (o[p.type] || 0) + p.cpuTime; return o; };
const inPage = (page) => page.evaluate(() => {
  const v = document.querySelector('video'); const W = window.Wasser && window.Wasser.info || {};
  const root = document.querySelector('[data-wasser]');
  return { takt: window.__d.takt, raf: window.__d.raf, wframes: W.frames || 0, wstate: W.state, wlevel: W.level, wdrops: W.drops, ruht: !!root && root.hasAttribute('data-wa-ruht'),
    vframes: v && v.getVideoPlaybackQuality ? v.getVideoPlaybackQuality().totalVideoFrames : 0, vpaused: v ? v.paused : null, hidden: document.hidden };
});
const r1 = (x) => Math.round(x * 10) / 10;
async function fenster(s, label, ms = MS) {
  const [m0, p0, c0] = [await metrics(s.cdp), await procs(s.bcdp), await inPage(s.page)]; const t0 = Date.now();
  await sleep(ms);
  const [m1, p1, c1] = [await metrics(s.cdp), await procs(s.bcdp), await inPage(s.page)]; const sec = (Date.now() - t0) / 1000;
  const d = (k) => m1[k] - m0[k];
  const out = { label, sec: r1(sec),
    taskMs: r1(d('TaskDuration') * 1000), scriptMs: r1(d('ScriptDuration') * 1000), layoutMs: r1(d('LayoutDuration') * 1000), styleMs: r1(d('RecalcStyleDuration') * 1000),
    layouts: d('LayoutCount'), styles: d('RecalcStyleCount'), heapMB: r1(m1.JSHeapUsedSize / 1048576), nodes: m1.Nodes, listeners: m1.JSEventListeners,
    takt: c1.takt - c0.takt, raf: c1.raf - c0.raf, wasserBilder: c1.wframes - c0.wframes, filmBilder: c1.vframes - c0.vframes,
    ruhtVorher: c0.ruht, ruhtNachher: c1.ruht, filmPause: c1.vpaused, hidden: c1.hidden, wlevel: c1.wlevel,
    cpuRendererMs: p0 ? r1(((p1.renderer || 0) - (p0.renderer || 0)) * 1000) : null, cpuGpuMs: p0 ? r1(((p1.GPU || 0) - (p0.GPU || 0)) * 1000) : null, cpuBrowserMs: p0 ? r1(((p1.browser || 0) - (p0.browser || 0)) * 1000) : null,
    cpuAlle: p0 ? Object.fromEntries(Object.keys(p1).map((k) => [k, r1((p1[k] - (p0[k] || 0)) * 1000)])) : null };
  console.log(`  ${label.padEnd(26)} task ${String(out.taskMs).padStart(7)} ms  script ${String(out.scriptMs).padStart(7)}  style ${String(out.styleMs).padStart(6)} (${out.styles})  layout ${String(out.layoutMs).padStart(6)} (${out.layouts})  takt ${out.takt} raf ${out.raf} wasser ${out.wasserBilder} film ${out.filmBilder}  cpu r/g ${out.cpuRendererMs}/${out.cpuGpuMs} ms  ruht ${out.ruhtVorher}->${out.ruhtNachher}`);
  return out;
}
const wecken = async (s) => { await s.page.evaluate(() => { for (const n of ['pointerdown', 'pointerup']) document.body.dispatchEvent(new PointerEvent(n, { bubbles: true, pointerType: 'touch', clientX: 2, clientY: 2 })); }); await sleep(300); };
async function ruhen(s, max = 45000) { const t0 = Date.now(); while (Date.now() - t0 < max) { if (await s.page.evaluate(() => { const r = document.querySelector('[data-wasser]'); return !!r && r.hasAttribute('data-wa-ruht'); })) { await sleep(1200); return true; } await sleep(500); } return false; }
const umfeld = (page) => page.evaluate(() => {
  const vw = innerWidth * innerHeight; let n = 0, area = 0; const blur = new Set();
  for (const e of document.querySelectorAll('body *')) { const st = getComputedStyle(e); const f = st.backdropFilter && st.backdropFilter !== 'none' ? st.backdropFilter : st.webkitBackdropFilter && st.webkitBackdropFilter !== 'none' ? st.webkitBackdropFilter : ''; if (!f) continue; const r = e.getBoundingClientRect(); const w = Math.max(0, Math.min(r.right, innerWidth) - Math.max(r.left, 0)), h = Math.max(0, Math.min(r.bottom, innerHeight) - Math.max(r.top, 0)); if (w * h <= 0 || st.visibility === 'hidden') continue; n++; area += w * h; const m = f.match(/blur\(([\d.]+)px\)/); if (m) blur.add(Number(m[1])); }
  const anim = document.getAnimations ? document.getAnimations() : [];
  const run = anim.filter((a) => a.playState === 'running'); const names = {};
  for (const a of run) { const t = a.effect && a.effect.target; const k = (a.animationName || a.transitionProperty || 'waapi') + ' @ ' + (t ? (typeof t.className === 'string' && t.className ? '.' + t.className.split(' ')[0] : t.tagName.toLowerCase()) : '?') + (a.effect && a.effect.getComputedTiming().iterations === Infinity ? ' (endlos)' : ''); names[k] = (names[k] || 0) + 1; }
  return { filterFlaechen: n, filterAnteil: Math.round(area / vw * 100) / 100, blurPx: [...blur].sort((a, b) => a - b), canvases: document.querySelectorAll('canvas').length, videos: document.querySelectorAll('video').length, nodes: document.querySelectorAll('*').length, animLaufend: run.length, animAlle: anim.length, anim: names, intervalle: window.__d.intervalle, motion: document.documentElement.dataset.motion };
});
const mutationen = (page, ms = 5000) => page.evaluate((ms) => new Promise((done) => {
  const seen = new Map(); let n = 0;
  const mo = new MutationObserver((list) => { for (const m of list) { n++; const el = m.target.nodeType === 1 ? m.target : m.target.parentElement; const key = (m.type === 'attributes' ? 'attr ' + m.attributeName : m.type) + ' @ ' + (el ? (typeof el.className === 'string' && el.className ? '.' + el.className.split(' ').slice(0, 2).join('.') : el.tagName.toLowerCase()) : '?'); seen.set(key, (seen.get(key) || 0) + 1); } });
  mo.observe(document.documentElement, { subtree: true, childList: true, attributes: true, characterData: true });
  setTimeout(() => { mo.disconnect(); done({ sek: ms / 1000, n, top: [...seen].sort((a, b) => b[1] - a[1]).slice(0, 14) }); }, ms);
}), ms);

// frames the compositor really draws, from a short trace (independent of how fast this machine draws them)
const NAMEN = ['DrawFrame', 'BeginFrame', 'Display::DrawAndSwap', 'ActivateLayerTree', 'Commit', 'BeginMainThreadFrame', 'Paint', 'UpdateLayerTree', 'Layout', 'CompositeLayers', 'RasterTask', 'GPUTask', 'DecodeImage', 'TimerFire', 'FireAnimationFrame', 'FunctionCall', 'UpdateLayoutTree', 'PrePaint', 'Layerize'];
async function bilder(s, ms = 5000, alle = false) {
  await s.browser.startTracing(s.page, { categories: ['disabled-by-default-devtools.timeline.frame', 'devtools.timeline', 'disabled-by-default-devtools.timeline', 'viz', 'benchmark'] });
  await sleep(ms);
  const ev = JSON.parse((await s.browser.stopTracing()).toString()).traceEvents; const n = {}, all = {};
  for (const e of ev) { if (e.ph === 'E' || e.ph === 'e') continue; all[e.name] = (all[e.name] || 0) + 1; if (NAMEN.includes(e.name)) n[e.name] = (n[e.name] || 0) + 1; }
  const out = { sek: ms / 1000, ...n }; if (alle) out.alle = Object.entries(all).sort((a, b) => b[1] - a[1]).slice(0, 45);
  return out;
}
const SCHALTER = {
  basis: { an: () => {}, aus: () => {} },
  ohneTakt: { an: () => { window.__d.taktAus = true; }, aus: () => { window.__d.taktAus = false; } },
  ohneFilm: { an: () => { document.querySelectorAll('video').forEach((v) => v.pause()); }, aus: () => { document.querySelectorAll('video').forEach((v) => { v.play().catch(() => {}); }); } },
  ohneFilter: { an: () => { const st = document.createElement('style'); st.id = 'd-ohne-filter'; st.textContent = '*,*::before,*::after{backdrop-filter:none!important;-webkit-backdrop-filter:none!important}'; document.head.appendChild(st); }, aus: () => { const st = document.getElementById('d-ohne-filter'); if (st) st.remove(); } },
  ohneAnim: { an: () => { const st = document.createElement('style'); st.id = 'd-ohne-anim'; st.textContent = '*,*::before,*::after{animation-play-state:paused!important}'; document.head.appendChild(st); }, aus: () => { const st = document.getElementById('d-ohne-anim'); if (st) st.remove(); } },
  ohneAnimFilm: { an: () => { const st = document.createElement('style'); st.id = 'd-ohne-anim'; st.textContent = '*,*::before,*::after{animation-play-state:paused!important}'; document.head.appendChild(st); document.querySelectorAll('video').forEach((v) => v.pause()); }, aus: () => { const st = document.getElementById('d-ohne-anim'); if (st) st.remove(); document.querySelectorAll('video').forEach((v) => { v.play().catch(() => {}); }); } },
  ohneTaktFilm: { an: () => { window.__d.taktAus = true; document.querySelectorAll('video').forEach((v) => v.pause()); }, aus: () => { window.__d.taktAus = false; document.querySelectorAll('video').forEach((v) => { v.play().catch(() => {}); }); } },
  // the page is told it is hidden (headless Chromium cannot hide a page for real): this shows what the APP stops by itself, not what a browser stops
  versteckt: { an: () => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' }); document.dispatchEvent(new Event('visibilitychange')); }, aus: () => { delete document.hidden; delete document.visibilityState; document.dispatchEvent(new Event('visibilitychange')); } },
};

const outFile = OUT || `leerlauf/${mode}-${profil}-${(a3 || 'start').replace(/\W+/g, '_')}${mode === 'einzel' ? '-' + (a4 || 'start') : ''}${ZEITNAME === 'tag' ? '' : '-' + ZEITNAME}.json`;
if (fs.existsSync(path.join(HERE, outFile)) && !process.env.D_NEU) { console.log('schon da:', outFile); process.exit(0); }
const res = { mode, profil, base: BASE, ms: MS, zeit: ZEITNAME, wann: new Date().toISOString(), fenster: [] };
let s;
try {
  if (mode === 'tabelle') {
    const ansicht = a3; res.ansicht = ansicht; console.log(`tabelle ${profil} ${ansicht}`);
    s = await open(); await goto(s, ansicht); res.umfeldWach = await umfeld(s.page);
    await wecken(s); res.fenster.push(await fenster(s, 'wach 1x'));
    res.ruhtErreicht = await ruhen(s); res.fenster.push(await fenster(s, 'ruht 1x')); res.umfeldRuht = await umfeld(s.page); res.mutationenRuht = await mutationen(s.page); res.bilderRuht = await bilder(s); console.log('     Bilder in 5 s (ruht):', JSON.stringify(res.bilderRuht));
    await s.cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 }); await sleep(500);
    res.fenster.push(await fenster(s, 'ruht 4x'));
    await wecken(s); res.fenster.push(await fenster(s, 'wach 4x'));
    await s.cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  } else if (mode === 'varianten') {
    const ansicht = a3 || 'start'; res.ansicht = ansicht; console.log(`varianten ${profil} ${ansicht}`);
    s = await open(); await goto(s, ansicht); res.umfeldWach = await umfeld(s.page);
    res.ruhtErreicht = await ruhen(s);
    for (let r = 1; r <= RUNDEN; r++) for (const v of ['basis', 'ohneTakt', 'ohneFilm', 'ohneAnim', 'ohneFilter', 'ohneAnimFilm', 'versteckt']) {
      await s.page.evaluate(SCHALTER[v].an); await sleep(1500);
      const f = { runde: r, phase: 'ruht', variante: v, ...(await fenster(s, `ruht ${v} #${r}`)) };
      if (r === 1) { f.bilder = await bilder(s, 5000, v === 'basis'); console.log('     Bilder in 5 s:', JSON.stringify({ ...f.bilder, alle: undefined })); }
      res.fenster.push(f);
      await s.page.evaluate(SCHALTER[v].aus); await sleep(300);
      if (v === 'versteckt') await ruhen(s);   // (becoming visible wakes the water)
    }
    res.mutationenRuht = await mutationen(s.page);
    for (let r = 1; r <= RUNDEN; r++) for (const v of ['basis', 'ohneTakt', 'ohneFilm', 'ohneFilter']) {
      await s.page.evaluate(SCHALTER[v].an); await wecken(s);
      res.fenster.push({ runde: r, phase: 'wach', variante: v, ...(await fenster(s, `wach ${v} #${r}`)) });
      await s.page.evaluate(SCHALTER[v].aus); await sleep(300);
    }
  } else if (mode === 'einzel') {
    const variante = a3, ansicht = a4 || 'start'; res.variante = variante; res.ansicht = ansicht; console.log(`einzel ${profil} ${variante} ${ansicht}`);
    s = await open({ reduced: variante === 'reduziert', zeit: variante === 'nacht' ? 'nacht' : ZEITNAME }); await goto(s, ansicht);
    if (variante === 'ohneWebgl') { res.neuStart = await s.page.evaluate(() => { const W = window.Wasser; const o = document.querySelector('[data-wasser]').getAttribute('data-wasser') === 'desktop' ? W.DESKTOP : W.MOBIL; W.start({ ...(o || {}), webgl: false }); return { state: W.info.state, canvases: document.querySelectorAll('canvas').length }; }); await sleep(2500); }
    res.umfeldWach = await umfeld(s.page); res.film = await s.page.evaluate(() => { const v = document.querySelector('video'); return v ? { paused: v.paused, ready: v.readyState, display: getComputedStyle(v).display } : null; });
    for (let r = 1; r <= RUNDEN; r++) { await wecken(s); res.fenster.push({ runde: r, phase: 'wach', variante, ...(await fenster(s, `wach ${variante} #${r}`)) }); }
    res.ruhtErreicht = await ruhen(s);
    for (let r = 1; r <= RUNDEN; r++) res.fenster.push({ runde: r, phase: 'ruht', variante, ...(await fenster(s, `ruht ${variante} #${r}`)) });
    res.umfeldRuht = await umfeld(s.page); res.mutationenRuht = await mutationen(s.page); res.bilderRuht = await bilder(s); console.log('     Bilder in 5 s (ruht):', JSON.stringify(res.bilderRuht));
  } else throw new Error('mode?');
  res.wasser = await s.page.evaluate(() => { const W = window.Wasser.info; return { state: W.state, level: W.level, drops: W.drops, px: W.px, atlas: W.atlas, ms: W.ms && Math.round(W.ms * 100) / 100 }; });
  res.errors = s.errors;
} catch (e) { res.fehler = String(e && e.stack || e).slice(0, 600); console.log('FEHLER', res.fehler); }
finally { if (s) await s.browser.close(); }
save(outFile, res); console.log('->', outFile);
