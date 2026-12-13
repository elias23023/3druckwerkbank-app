// What does the app do while nobody touches it? One browser, own unminified build with source maps (F/dist-map).
// Per case: live intervals, CPU sampling profile (15 s) by original source file, exact call counts (10 s), DOM changes, storage writes.
import fs from 'node:fs'; import path from 'node:path';
import { pw, serve, wetterJson } from '/home/user/3druckwerkbank-app/scripts/wasser/lib.mjs';
const F = path.dirname(new URL(import.meta.url).pathname); const DIST = path.join(F, 'dist-map');
const { TraceMap, originalPositionFor } = await import(path.join(F, 'tools/node_modules/@jridgewell/trace-mapping/dist/trace-mapping.mjs'));
const srv = await serve(DIST, { app: true }); const APP = srv.url;
const maps = new Map(); const mapOf = (url) => { const f = url.split('/assets/')[1]; if (!f) return null; if (!maps.has(f)) { const p = path.join(DIST, 'assets', f + '.map'); maps.set(f, fs.existsSync(p) ? new TraceMap(fs.readFileSync(p, 'utf8')) : null); } return maps.get(f); };
const origin = (cf) => { if (!cf.url) return cf.functionName || '(?)'; const m = mapOf(cf.url); if (!m) return path.basename(cf.url); const o = originalPositionFor(m, { line: cf.lineNumber + 1, column: cf.columnNumber }); return o.source ? o.source.replace(/^(\.\.\/)+/, '') : path.basename(cf.url); };
const cat = (src) => /node_modules\/react-dom|node_modules\/scheduler|node_modules\/react\//.test(src) ? 'react' : /node_modules\/zustand/.test(src) ? 'zustand' : /wasser-skript/.test(src) ? 'wasser-skript.js' : /^src\//.test(src) ? src : /^\(/.test(src) ? src : 'sonst: ' + src;
const INIT = () => {
  const live = new Map(); const si = window.setInterval, ci = window.clearInterval;
  window.setInterval = function (fn, ms, ...a) { const id = si.call(window, fn, ms, ...a); live.set(id, ms); return id; };
  window.clearInterval = function (id) { live.delete(id); return ci.call(window, id); };
  window.__iv = () => { const by = {}; for (const ms of live.values()) by[ms] = (by[ms] || 0) + 1; return by; };
  const set = Storage.prototype.setItem; window.__ls = { n: 0, bytes: 0, keys: {} };
  Storage.prototype.setItem = function (k, v) { window.__ls.n++; window.__ls.bytes += String(v).length; window.__ls.keys[k] = (window.__ls.keys[k] || 0) + 1; return set.call(this, k, v); };
};
const PHONE = { width: 390, height: 844 };
const CASES = [
  { name: 'desktop-start', hash: '#/start' }, { name: 'desktop-heute', hash: '#/heute' }, { name: 'desktop-druck', hash: '#/druck' },
  { name: 'handy-start', hash: '#/start', phone: true }, { name: 'handy-heute', hash: '#/heute', phone: true },
];
const only = (process.argv[2] || '').split(',').filter(Boolean); const RUNS = +(process.argv[3] || 3);
const browser = await pw.chromium.launch(); const out = [];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
for (const c of CASES) { if (only.length && !only.includes(c.name)) continue;
  for (let run = 1; run <= RUNS; run++) {
    const ctx = await browser.newContext({ serviceWorkers: 'block', viewport: c.phone ? PHONE : { width: 1920, height: 1080 }, deviceScaleFactor: 1, isMobile: !!c.phone, hasTouch: !!c.phone, timezoneId: 'Europe/Vienna', locale: 'de-AT' });
    await ctx.addInitScript(INIT); const page = await ctx.newPage(); const errors = []; page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
    await page.route('**/geocoding-api.open-meteo.com/**', (r) => r.abort());
    await page.route('**/api.open-meteo.com/v1/forecast**', (r) => r.fulfill({ contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(wetterJson(new Date(), 'klar')) }));
    await page.goto(`${APP}/${c.hash}`, { waitUntil: 'load' }); await page.waitForSelector(c.phone ? '.m-shell' : '.stage', { timeout: 20000 }); await sleep(+(process.env.RUHE || 9000));
    const cdp = await ctx.newCDPSession(page); await cdp.send('Performance.enable'); await cdp.send('Profiler.enable');
    const metrics = async () => Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map((m) => [m.name, m.value]));
    await page.evaluate(() => { window.__mut = { n: 0, by: {} }; new MutationObserver((recs) => { for (const r of recs) { window.__mut.n++; const el = r.target.nodeType === 1 ? r.target : r.target.parentElement; const k = `${r.type}${r.attributeName ? ':' + r.attributeName : ''} ${(el?.className?.baseVal ?? el?.className ?? el?.tagName ?? '').toString().split(' ').slice(0, 2).join('.')}`; window.__mut.by[k] = (window.__mut.by[k] || 0) + 1; } }).observe(document.documentElement, { subtree: true, childList: true, attributes: true, characterData: true }); window.__ls = { n: 0, bytes: 0, keys: {} }; });
    // --- 15 s sampling profile
    const SEC = 15; await cdp.send('Profiler.setSamplingInterval', { interval: 250 }); const m0 = await metrics(); await cdp.send('Profiler.start'); await sleep(SEC * 1000);
    const { profile } = await cdp.send('Profiler.stop'); const m1 = await metrics();
    const self = new Map(); const byId = new Map(profile.nodes.map((n) => [n.id, n])); profile.samples.forEach((id, i) => { self.set(id, (self.get(id) || 0) + (profile.timeDeltas[i] || 0)); });
    const byCat = {}; const byFn = {}; let total = 0;
    for (const [id, us] of self) { const n = byId.get(id); const src = origin(n.callFrame); const k = cat(src); byCat[k] = (byCat[k] || 0) + us; total += us; if (!/^\((idle|program)\)$/.test(k)) { const f = `${n.callFrame.functionName || '(anonym)'} @ ${k}`; byFn[f] = (byFn[f] || 0) + us; } }
    // who calls the expensive natives (drawImage ...): parent frames by self time of the child
    const parent = new Map(); for (const n of profile.nodes) for (const ch of n.children || []) parent.set(ch, n.id);
    const callers = {}; for (const [id, us] of self) { const n = byId.get(id); if (!/^(drawImage|getBoundingClientRect|querySelector|querySelectorAll|getComputedStyle)$/.test(n.callFrame.functionName)) continue; const chain = []; let cur = parent.get(id); while (cur && chain.length < 3) { const pn = byId.get(cur); chain.push(`${pn.callFrame.functionName || '(anonym)'}@${cat(origin(pn.callFrame)).replace('sonst: ', '')}:${pn.callFrame.lineNumber + 1}`); cur = parent.get(cur); } const k = `${n.callFrame.functionName} <- ${chain.join(' <- ')}`; callers[k] = (callers[k] || 0) + us; }
    const mut = await page.evaluate(() => window.__mut); const ls = await page.evaluate(() => window.__ls); const iv = await page.evaluate(() => window.__iv());
    // --- 10 s exact call counts
    const SEC2 = 10; await cdp.send('Profiler.startPreciseCoverage', { callCount: true, detailed: false }); await cdp.send('Profiler.takePreciseCoverage'); await sleep(SEC2 * 1000);
    const cov = await cdp.send('Profiler.takePreciseCoverage'); await cdp.send('Profiler.stopPreciseCoverage');
    const calls = {}; let allCalls = 0; for (const s of cov.result) { if (!/\/assets\//.test(s.url)) continue; for (const fn of s.functions) { const n = fn.ranges[0]?.count || 0; if (!n || !fn.functionName) continue; allCalls += n; if (/^[A-Z]/.test(fn.functionName) || /^use[A-Z]/.test(fn.functionName)) { const k = `${fn.functionName} (${path.basename(s.url).replace(/-[^-.]+\.js$/, '')})`; calls[k] = (calls[k] || 0) + n; } } }
    const ms = (us) => +(us / 1000).toFixed(1);
    const r = { case: c.name, run, errors, intervals: iv, secProfile: SEC,
      taskMs: +((m1.TaskDuration - m0.TaskDuration) * 1000).toFixed(0), scriptMs: +((m1.ScriptDuration - m0.ScriptDuration) * 1000).toFixed(0), layoutMs: +((m1.LayoutDuration - m0.LayoutDuration) * 1000).toFixed(0), recalcMs: +((m1.RecalcStyleDuration - m0.RecalcStyleDuration) * 1000).toFixed(0), layouts: m1.LayoutCount - m0.LayoutCount, recalcs: m1.RecalcStyleCount - m0.RecalcStyleCount, heapMB: +(m1.JSHeapUsedSize / 1e6).toFixed(1), nodes: m1.Nodes,
      profileMs: ms(total), byCat: Object.fromEntries(Object.entries(byCat).sort((a, b) => b[1] - a[1]).slice(0, 14).map(([k, v]) => [k, ms(v)])), topFn: Object.entries(byFn).sort((a, b) => b[1] - a[1]).slice(0, 12).map(([k, v]) => `${ms(v)} ms ${k}`),
      callers: Object.entries(callers).sort((x, y) => y[1] - x[1]).slice(0, 8).map(([k, v]) => `${ms(v)} ms ${k}`), mutations: mut.n, mutTop: Object.entries(mut.by).sort((a, b) => b[1] - a[1]).slice(0, 8), storageWrites: ls,
      secCalls: SEC2, allCalls, components: Object.entries(calls).sort((a, b) => b[1] - a[1]).slice(0, 45) };
    out.push(r); console.log(JSON.stringify({ case: r.case, run, iv, taskMs: r.taskMs, scriptMs: r.scriptMs, recalcs: r.recalcs, layouts: r.layouts, mutations: r.mutations, ls: ls.n, allCalls, errors: errors.length }));
    await ctx.close();
  }
}
await browser.close(); await srv.close();
fs.writeFileSync(path.join(F, `takt${process.env.RUHE ? '-ruhe' : ''}${only.length ? '-' + only.join('_') : ''}.json`), JSON.stringify(out, null, 1)); process.exit(0);
