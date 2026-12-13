// (5) Without network, with the REAL service worker.   node offline.mjs <desktop|handy> [tag|nacht] [--alle-vorher]
// First visit of the start page (cold), wait until the worker is active and everything is quiet, read the caches and the server's
// log (what the first visit downloads), go offline, reload, visit every world / page, note what is missing.
// --alle-vorher: every world is opened once ONLINE before going offline (what a person who has used the app would have).
import fs from 'node:fs'; import path from 'node:path';
import { pw, BASE, PROFIL, vorab, groessen, fileOf, kb, save, sleep, HERE } from './gemein.mjs';
const [profil = 'desktop', zeit = 'tag'] = process.argv.slice(2).filter((a) => !a.startsWith('--')); const alle = process.argv.includes('--alle-vorher');
const tag = `${profil}-${zeit}${alle ? '-alle' : ''}`; const dir = path.join(HERE, 'offline'); fs.mkdirSync(dir, { recursive: true });
const WELTEN = profil === 'desktop' ? ['start', 'heute', 'projekte', 'projekte/p-sensorhalter', 'druck', 'material', 'wetter', 'archiv'] : ['start', 'heute', 'projekte', 'projekte/p-sensorhalter', 'wetter', 'druck', 'material', 'archiv'];
const get = async (p) => (await fetch(BASE + p)).json();
const browser = await pw.chromium.launch();
const context = await browser.newContext({ ...PROFIL[profil], locale: 'de-AT', timezoneId: 'Europe/Vienna', serviceWorkers: 'allow' });
await vorab(context, { zeit, wetter: 'klar' });
const page = await context.newPage();
let fails = []; const errors = [];
page.on('requestfailed', (r) => fails.push({ url: r.url().replace(BASE, ''), err: r.failure()?.errorText || '', type: r.resourceType() }));
page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
const quiet = async (ms = 3000, max = 40000) => { const t0 = Date.now(); let n = -1, since = Date.now(); while (Date.now() - t0 < max) { const l = (await get('/__d/log')).length; if (l !== n) { n = l; since = Date.now(); } else if (Date.now() - since > ms) return; await sleep(300); } };
const survey = () => page.evaluate(async () => {
  const imgs = [...document.images].filter((i) => (i.currentSrc || i.src) && !(i.currentSrc || i.src).startsWith('data:')).map((i) => ({ src: (i.currentSrc || i.src).replace(location.origin, '').slice(0, 120), ok: i.complete && i.naturalWidth > 0, w: Math.round(i.getBoundingClientRect().width), cls: String(i.className).slice(0, 40) }));
  const videos = [...document.querySelectorAll('video')].map((v) => ({ src: v.currentSrc.replace(location.origin, ''), ready: v.readyState, err: v.error ? v.error.code : 0, display: getComputedStyle(v).display, paused: v.paused }));
  const fonts = [...document.fonts].map((f) => `${f.family} ${f.weight} ${f.status}`);
  return { hash: location.hash, shell: document.querySelector('.stage') ? 'desktop' : document.querySelector('.m-shell') ? 'handy' : 'KEINE', imgs, videos, fontsBad: fonts.filter((f) => /error/.test(f)), fontsLoaded: fonts.filter((f) => /loaded/.test(f)).length, text: document.body.innerText.length, sw: !!navigator.serviceWorker.controller };
});

// ---- first visit
await get('/__d/log?clear=1');
const t0 = Date.now(); await page.goto(`${BASE}/`, { waitUntil: 'load' });
const swState = await page.evaluate(() => new Promise((ok) => { const t = setTimeout(() => ok('kein Worker nach 20 s'), 20000); navigator.serviceWorker.ready.then((reg) => { const done = () => { if (navigator.serviceWorker.controller) { clearTimeout(t); ok(`aktiv (${reg.active?.state})`); } }; done(); navigator.serviceWorker.addEventListener('controllerchange', done); }); }));
const tSw = Date.now() - t0; await quiet();
const log1 = await get('/__d/log');
const caches1 = await page.evaluate(async () => { const out = {}; for (const k of await caches.keys()) { const c = await caches.open(k); const reqs = await c.keys(); let bytes = 0; const list = []; for (const r of reqs) { const res = await c.match(r); const b = (await res.blob()).size; bytes += b; list.push([new URL(r.url).pathname + new URL(r.url).search, b]); } out[k] = { n: reqs.length, bytes, list }; } const est = await navigator.storage.estimate(); return { caches: out, usage: est.usage, usageDetails: est.usageDetails }; });
const first = { n: 0, wire: 0, page: { n: 0, wire: 0 }, sw: { n: 0, wire: 0 }, twice: [] }; const seen = new Map();
for (const e of log1) { if (e.url.startsWith('/__d/')) continue; first.n += 1; first.wire += e.bytes; const who = e.ref === '/sw.js' || e.sw ? 'sw' : 'page'; first[who].n += 1; first[who].wire += e.bytes; const k = e.url; if (seen.has(k) && e.bytes > 0 && !e.range) first.twice.push({ url: k, bytes: e.bytes, by: who }); seen.set(k, 1); }
const onlineWorlds = [];
if (alle) for (const w of WELTEN) { await page.evaluate((h) => { location.hash = h; }, `#/${w}`); await sleep(2500); await quiet(1500, 15000); onlineWorlds.push(w); }
const cachesBefore = alle ? await page.evaluate(async () => { const out = {}; for (const k of await caches.keys()) { const c = await caches.open(k); const reqs = await c.keys(); let bytes = 0; for (const r of reqs) bytes += (await (await c.match(r)).blob()).size; out[k] = { n: reqs.length, bytes }; } return out; }) : null;

// ---- offline
await context.setOffline(true); fails = [];
let reloadErr = ''; try { await page.reload({ waitUntil: 'load', timeout: 20000 }); } catch (e) { reloadErr = String(e).split('\n')[0]; }
await sleep(3500);
const steps = [];
for (const w of WELTEN) {
  fails = []; await page.evaluate((h) => { location.hash = h; }, `#/${w}`); await sleep(3200);
  const s = await survey(); const shot = path.join(dir, `${tag}-${w.replace('/', '_')}.png`); await page.screenshot({ path: shot });
  steps.push({ welt: w, shell: s.shell, sw: s.sw, bilder: s.imgs.length, bilderFehlen: s.imgs.filter((i) => !i.ok), videos: s.videos, fontsBad: s.fontsBad, fontsLoaded: s.fontsLoaded, fails: [...fails], shot });
}
// a sheet offline (the part SheetHost comes from the precache)
let sheet = ''; try { if (profil === 'desktop') { await page.locator('.topbar [aria-label="Einstellungen"]').click({ timeout: 4000 }); } else { await page.evaluate(() => { location.hash = '#/start'; }); await sleep(800); await page.locator('.m-top button[aria-label="Menü"], .m-top [aria-label*="Menü"]').first().click({ timeout: 4000 }); } await page.waitForSelector('.sheet', { timeout: 5000 }); sheet = 'Bogen öffnet offline'; } catch (e) { sheet = 'Bogen öffnet NICHT: ' + String(e).split('\n')[0]; }
await context.setOffline(false); await browser.close();
const out = { profil, zeit, alle, swState, tSw, first, caches: caches1, cachesBefore, reloadErr, steps, sheet, errors, log1: log1.filter((e) => !e.url.startsWith('/__d/')).map((e) => ({ url: e.url, status: e.status, bytes: e.bytes, by: e.ref === '/sw.js' ? 'sw' : 'page', dest: e.dest, range: e.range })) };
save(`offline/${tag}.json`, out);
console.log(`${tag}: Worker ${swState} nach ${tSw} ms. Erster Besuch: ${first.n} Anfragen, ${kb(first.wire)} kB über die Leitung (Seite ${first.page.n}/${kb(first.page.wire)} kB, Worker ${first.sw.n}/${kb(first.sw.wire)} kB), doppelt geholt: ${first.twice.length} (${kb(first.twice.reduce((a, t) => a + t.bytes, 0))} kB)`);
for (const [k, c] of Object.entries(caches1.caches)) console.log(`  Speicher ${k}: ${c.n} Einträge, ${kb(c.bytes)} kB`);
console.log(`  Speicher gesamt laut Browser: ${kb(caches1.usage)} kB ${JSON.stringify(caches1.usageDetails)}`);
if (cachesBefore) console.log('  nach allen Welten online: ' + Object.entries(cachesBefore).map(([k, c]) => `${k}: ${c.n}/${kb(c.bytes)} kB`).join(', '));
console.log(`  offline neu geladen: ${reloadErr || 'ok'}; ${sheet}`);
for (const s of steps) console.log(`  ${s.welt.padEnd(24)} Hülle ${s.shell}  Bilder ${s.bilder}, fehlen ${s.bilderFehlen.length}${s.bilderFehlen.length ? ' (' + s.bilderFehlen.map((b) => b.src.replace(/\?v=.*/, '').replace('/img/', '')).join(', ').slice(0, 300) + ')' : ''}; Filme ${s.videos.map((v) => `${v.src.replace(/\?v=.*/, '').replace('/img/wetter/', '')} ready ${v.ready} err ${v.err} ${v.display}`).join(' | ') || '-'}; Schriften Fehler ${s.fontsBad.length}; gescheiterte Anfragen ${s.fails.length}`);
