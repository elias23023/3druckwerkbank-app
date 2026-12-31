// How much the RESTING app works, and in which order the phone asks for its pictures.
//
//   WASSER_APP=http://127.0.0.1:4173 node scripts/wasser/tempo.mjs [--nur ruhe,bilder] [--sekunden 10] [--drossel 1600] [--namen]
//
// Exit code 1 when a hidden tab still works every second (see "hidden" below); everything else is printed as a number.
//   --nur        only these parts (or --teile): ruhe (passes, shown and hidden), bilder (picture order on the phone),
//                tippen (work of the main thread per tap), stunde (what stays in memory after 200 changes of page)
//   --sekunden   how long each count runs (default 10)
//   --drossel    the picture order is measured twice: on the open line, and on a line of this many kbit/s with 150 ms delay
//                (default 1600; 0 = only the open line). A dev server sends hundreds of small files: there the slow run takes minutes.
//   --namen      also print which parts worked most often (names are short letters in a built app, real names on a dev server)
//
// WHAT IS COUNTED (nobody touches the page; demo workshop, the clock starts at 13.11.2026 12:40 and RUNS, made-up weather):
//   passes      render passes of React that reached the page: every call of onCommitFiberRoot, the hook React itself offers to
//               developer tools (window.__REACT_DEVTOOLS_GLOBAL_HOOK__, set by this script before the app starts; React calls
//               it in a built app as well). One pass = React rendered something and committed it, however small.
//   parts       function components that ran in those passes (the flag "PerformedWork" of their fibre, read the way the
//               developer tools read it: only below a fibre whose children changed). 10 passes with 20 parts are cheap,
//               10 passes with 2000 are not.
//   timers      callbacks of setTimeout/setInterval that ran (the app's, the look's, everybody's). Only said, never judged:
//               the look keeps short timers of its own.
//   A dev server (React in development mode, StrictMode) inflates the absolute numbers; compare a dev run with a dev run.
//
// HIDDEN: Playwright cannot put a tab into the background. The script tells the page it is hidden the way the browser
// would (document.visibilityState = "hidden", document.hidden = true, the event "visibilitychange") while timers and frames
// keep their full speed - harder than a real hidden tab, where the browser slows the timers itself. Counted for the same
// time as shown. FAIL (exit 1) when there is a pass at least every second second (passes * 2 >= seconds).
// Then, still hidden, the clock is moved on by five minutes and the page is shown again: the time on the page must be
// the new one within 1.5 s ("catches up at once"); the script says after how many ms the first pass came.
//
// PICTURES: phone 390x844, a new browser profile (cold cache), no service worker, CPU not slowed, the page #/start by day.
// Every request for a picture or a film, in the order they were sent: start and end in ms after the page was asked for.
// "store" = the backgrounds of the OTHER tabs (/img/seite-<other>-…), fetched ahead. Said, not judged (with --streng judged):
//   - how many pictures of the page itself were still loading when the first store picture was asked for (wanted: 0)
//   - how many store pictures were loading at the same time (wanted: 1, one after the other)
//   - none at all when the connection asks to save data or reports 2g (navigator.connection, replaced by the script)
//
// TIPPEN: what one tap costs the main thread, in THREAD time (Chromium's Performance domain, threadTicks). Each action runs six
// times, the smallest counts. Thread time leaves out waiting, but NOT the load of the machine: the same build gave 195 to 453 ms for
// one page in four runs on 31.12. The limits in GRENZE stand about 1.5 times above the largest of those runs, so a FAIL means
// something became several times dearer; to compare two builds, run both one after the other on a quiet machine and read the numbers.
// STUNDE: 25 rounds through all eight pages with a sheet in each, then the garbage is collected. FAIL when, against the state after
// three rounds, more than 4 MB, 250 nodes or 40 listeners have stayed: then something is never taken down.
import { pw, wetterRoute, APP, zeitOf, args } from './lib.mjs';

const o = args({ nur: '', teile: '', sekunden: '10', drossel: '1600' }, { flags: ['namen', 'streng'] });
const SEK = Math.max(2, Number(o.sekunden) || 10), DROSSEL = Math.max(0, Number(o.drossel) || 0);
const T0 = zeitOf('tag'), ORIGIN = new URL(APP).origin, DEMO = '3druckwerkbank:v1';
const SPRUNG = 5 * 60_000;                                       // how far the clock is moved while the tab is hidden
const pad = (s, n) => String(s).padEnd(n), num = (s, n) => String(s).padStart(n);

const browser = await pw.chromium.launch();
async function fenster({ w, h, uhr = 'laeuft', netz = null, verbindung = null }) {
  const ctx = await browser.newContext({ serviceWorkers: 'block', viewport: { width: w, height: h }, deviceScaleFactor: 1, isMobile: w <= 500, hasTouch: w < 1200, timezoneId: 'Europe/Vienna', locale: 'de-AT' });
  const page = await ctx.newPage(); page.setDefaultTimeout(20000); page.setDefaultNavigationTimeout(240000);
  const errors = []; page.on('pageerror', (e) => errors.push(String(e).split('\n')[0].slice(0, 160)));
  await page.route('**/*', (r) => { const u = r.request().url(); return !/^https?:/.test(u) || new URL(u).origin === ORIGIN ? r.continue() : r.abort(); });
  // 'laeuft': the page's clock starts at T0 and runs on (Playwright's clock: timers and Date go together and can be moved);
  // 'steht': only Date stands at T0, timers are the browser's own (the picture order must not run on made-up timers)
  if (uhr === 'laeuft') await page.clock.install({ time: new Date(T0) }); else await page.clock.setFixedTime(new Date(T0));
  await wetterRoute(page, 'klar', T0);
  await page.addInitScript(zaehler); await page.addInitScript((v) => {
    try { localStorage.setItem('3druckwerkbank:willkommen', '1'); } catch { /* private mode */ }
    if (v) Object.defineProperty(Navigator.prototype, 'connection', { configurable: true, get: () => ({ saveData: !!v.saveData, effectiveType: v.effectiveType || '4g', addEventListener() {}, removeEventListener() {} }) });
  }, verbindung);
  if (netz) { const cdp = await ctx.newCDPSession(page); await cdp.send('Network.enable'); await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: netz.ms, downloadThroughput: (netz.kbit * 1000) / 8, uploadThroughput: (netz.kbit * 1000) / 8 }); }
  return { ctx, page, errors, close: async () => { if (errors.length) console.log(`NOTE the page threw ${errors.length} error${errors.length === 1 ? '' : 's'} in this window: ${[...new Set(errors)].slice(0, 3).join(' | ')}`); await ctx.close(); } };
}

/* ------------------------------------------------------------------ in the page: the counter */
// Runs before the app. React finds the hook when it starts and calls onCommitFiberRoot after every pass it commits.
function zaehler() {
  const Z = (window.__tempo = { an: false, passes: 0, parts: 0, timers: 0, namen: {}, gezeigt: 0, ersterPass: -1 });
  const TEILE = new Set([0, 1, 11, 14, 15]);                     // function, class, forwardRef, memo, simple memo
  const name = (f) => { const t = f.type; return (t && (t.displayName || t.name || (t.type && (t.type.displayName || t.type.name)) || (t.render && t.render.name))) || '?'; };
  const zahl = (f) => { Z.parts++; const n = name(f); Z.namen[n] = (Z.namen[n] || 0) + 1; };
  const neu = (f) => { if (TEILE.has(f.tag)) zahl(f); for (let c = f.child; c; c = c.sibling) neu(c); };
  const alt = (f) => {
    if (TEILE.has(f.tag) && f.flags & 1) zahl(f);                // PerformedWork: this component ran in this pass
    if (f.child !== f.alternate.child) for (let c = f.child; c; c = c.sibling) (c.alternate ? alt : neu)(c);   // (an untouched subtree keeps its old fibres and old flags: never walk it)
  };
  const hook = {
    renderers: new Map(), supportsFiber: true, checkDCE() {}, onCommitFiberUnmount() {}, onPostCommitFiberRoot() {},
    inject(r) { const id = this.renderers.size + 1; this.renderers.set(id, r); return id; },
    onCommitFiberRoot(_id, root) {
      if (Z.gezeigt && Z.ersterPass < 0) Z.ersterPass = performance.now() - Z.gezeigt;
      if (!Z.an) return; Z.passes++;
      try { const f = root.current; if (f.alternate) alt(f); else neu(f); } catch { /* an unknown fibre shape: the passes still count */ }
    },
  };
  window.__REACT_DEVTOOLS_GLOBAL_HOOK__ = hook;
  for (const k of ['setTimeout', 'setInterval']) { const own = window[k]; window[k] = function (f, ...a) { return own.call(window, typeof f === 'function' ? function () { if (Z.an) Z.timers++; return f.apply(this, arguments); } : f, ...a); }; }
}
async function zaehle(page) {
  await page.evaluate(() => { const Z = window.__tempo; Z.passes = Z.parts = Z.timers = 0; Z.namen = {}; Z.an = true; });
  await page.waitForTimeout(SEK * 1000);
  return page.evaluate(() => { const Z = window.__tempo; Z.an = false; return { passes: Z.passes, parts: Z.parts, timers: Z.timers, namen: Object.entries(Z.namen).sort((a, b) => b[1] - a[1]).slice(0, 8) }; });
}
const verstecke = (page, h) => page.evaluate((h) => {
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => (h ? 'hidden' : 'visible') });
  Object.defineProperty(document, 'hidden', { configurable: true, get: () => h });
  const Z = window.__tempo; Z.ersterPass = -1; Z.gezeigt = h ? 0 : performance.now();
  document.dispatchEvent(new Event('visibilitychange'));
}, h);
// the time the page shows: the clock of the Heute island, the chip in the top bar, the card of the day (whatever is there)
const zeigtZeit = (page) => page.evaluate(() => {
  const d = new Date(), hhmm = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  const uhr = document.querySelector('.inseluhr')?.getAttribute('aria-label') ?? ''; const text = `${uhr} ${document.querySelector('.topbar__clock')?.textContent ?? ''} ${document.querySelector('.m-main')?.innerText ?? ''} ${document.querySelector('.stage .ui')?.innerText ?? ''}`;
  return { hhmm, da: text.includes(hhmm), gefunden: (text.match(/\b\d\d:\d\d\b/g) || []).slice(0, 4) };
});

/* ------------------------------------------------------------------ ruhe: passes while resting, shown and hidden */
let bad = 0;
const zeile = (mark, was, info) => console.log(`${pad(mark, 4)} ${pad(was, 34)} ${info}`);
const werte = (m) => `${num(m.passes, 3)} passes · ${num(m.parts, 5)} parts · ${num(m.timers, 4)} timers`;
async function ruhe() {
  const SEITEN = [
    { name: 'desktop Start', w: 2000, h: 993, hash: '#/start' }, { name: 'desktop Heute', w: 2000, h: 993, hash: '#/heute' },
    { name: 'desktop opened project', w: 2000, h: 993, projekt: true }, { name: 'phone Start', w: 390, h: 844, hash: '#/start' },
  ];
  console.log(`\nruhe: nobody touches the page, counted for ${SEK} s each`);
  for (const s of SEITEN) {
    const f = await fenster({ w: s.w, h: s.h }); const { page } = f;
    try {
      await page.goto(`${APP}/#/start`, { waitUntil: 'networkidle' }).catch((e) => { throw new Error(`the app is not reachable at ${APP}: ${String(e).split('\n')[0]}`); });
      await page.waitForSelector('.m-shell, .stage');
      let hash = s.hash;
      if (s.projekt) {
        await page.waitForFunction((k) => !!localStorage.getItem(k), DEMO);
        const pid = await page.evaluate((k) => JSON.parse(localStorage.getItem(k)).state.projects.find((p) => !p.archivedAt && !p.deletedAt && !p.isTemplate)?.id ?? '', DEMO);
        if (!pid) throw new Error('the demo workshop has no open project'); hash = '#/projekte/' + encodeURIComponent(pid);
      }
      await page.evaluate((x) => { location.hash = x; }, hash);
      await page.waitForSelector('.stage .ui .panel, .m-main > *'); await page.waitForLoadState('networkidle').catch(() => {});
      await page.waitForTimeout(4000);                           // (panels have come in, the first forecast is there, the hint of the start has gone)
      const sicht = await zaehle(page);
      zeile('', `shown   ${s.name}`, werte(sicht));
      if (o.namen) zeile('', '', `most often: ${sicht.namen.map(([n, c]) => `${n} ${c}`).join(', ') || 'nothing'}`);
      await verstecke(page, true); await page.waitForTimeout(1500);
      const weg = await zaehle(page); const arbeitet = weg.passes * 2 >= SEK; if (arbeitet) bad += 1;
      zeile(arbeitet ? 'FAIL' : 'OK', `hidden  ${s.name}`, `${werte(weg)}${arbeitet ? '   <- still works in a hidden tab' : ''}`);
      if (o.namen && weg.passes) zeile('', '', `most often: ${weg.namen.map(([n, c]) => `${n} ${c}`).join(', ')}`);
      await page.clock.fastForward(SPRUNG); const vor = await zeigtZeit(page);
      await verstecke(page, false); await page.waitForTimeout(1500);
      const nach = await zeigtZeit(page); const erster = await page.evaluate(() => Math.round(window.__tempo.ersterPass));
      zeile(nach.da ? 'OK' : 'NOTE', `shown again  ${s.name}`, `clock moved on 5 min while hidden (page showed ${vor.da ? 'the new time already' : 'the old time: ' + (vor.gefunden[0] ?? 'none')}); 1.5 s after showing: ${nach.da ? `"${nach.hhmm}" is on the page` : `"${nach.hhmm}" is NOT on the page (found ${nach.gefunden.join(', ') || 'no time'})`}; first pass after ${erster < 0 ? 'none' : erster + ' ms'}`);
    } catch (e) { bad += 1; zeile('FAIL', s.name, String(e.message ?? e).split('\n')[0]); } finally { await f.close(); }
  }
}

/* ------------------------------------------------------------------ bilder: the order of the phone's picture requests */
const kurz = (u) => { const p = new URL(u); return p.pathname.replace(/^\/(img|assets)\//, '').replace(/^.*\/node_modules\//, '') ; };
async function ordnung(titel, opt) {
  const f = await fenster({ w: 390, h: 844, uhr: 'steht', ...opt }); const { page } = f; const reqs = []; let offen = 0, zuletzt = Date.now();
  // every request keeps the measurement going (scripts that come late hold the store back too); listed are pictures and films
  const andere = { n: 0, bis: 0 };
  page.on('request', (r) => { if (r.url().startsWith('data:')) return; offen++; zuletzt = Date.now(); if (['image', 'media'].includes(r.resourceType())) reqs.push({ url: r.url(), r, art: r.resourceType(), t0: Date.now(), kb: 0 }); });
  const fertig = async (r, okay) => { if (r.url().startsWith('data:')) return; offen--; zuletzt = Date.now(); const e = reqs.find((x) => x.r === r); if (!e) { andere.n++; andere.bis = Date.now(); return; } e.t1 = Date.now(); e.okay = okay; if (okay) { const s = await r.sizes().catch(() => null); e.kb = s ? Math.round(s.responseBodySize / 1024) : 0; } };
  page.on('requestfinished', (r) => fertig(r, true)); page.on('requestfailed', (r) => fertig(r, false));
  try {
    const start = Date.now();
    await page.goto(`${APP}/#/start`, { waitUntil: 'load' }).catch((e) => { throw new Error(`the app is not reachable at ${APP}: ${String(e).split('\n')[0]}`); });
    await page.waitForSelector('.m-shell', { timeout: 240000 }); const huelle = Date.now() - start;
    // done when nothing has been asked for or has arrived for 8 s (the store may begin some seconds after the page's last picture)
    const bis = Date.now() + 300000; while (Date.now() < bis && (offen > 0 || Date.now() - zuletzt < 8000)) await page.waitForTimeout(250);
    const eff = await page.evaluate(() => { const c = navigator.connection; return c ? `${c.effectiveType}${c.saveData ? ', saveData' : ''}` : 'unknown'; });
    const rows = reqs.map((e) => ({ ...e, start: e.t0 - start, end: (e.t1 ?? Date.now()) - start, vorrat: /\/img\/seite-(?!start[-.])/.test(e.url) }));
    const vorrat = rows.filter((x) => x.vorrat), eigen = rows.filter((x) => !x.vorrat);
    console.log(`\nbilder: ${titel}  (connection as the page sees it: ${eff}; shell on the page after ${huelle} ms; ${andere.n} other files - scripts, styles, fonts, data - the last one arrived at ${andere.bis - start} ms)`);
    console.log(`     ${num('#', 2)}  ${num('start', 6)}  ${num('end', 6)}  ${num('kB', 5)}  what`);
    rows.forEach((x, i) => console.log(`     ${num(i + 1, 2)}  ${num(x.start, 6)}  ${num(x.end, 6)}  ${num(x.kb, 5)}  ${x.vorrat ? 'store  ' : x.art === 'media' ? 'film   ' : 'page   '}${kurz(x.url)}${x.okay === false ? '  (failed)' : ''}`));
    if (opt.verbindung) { const gut = vorrat.length === 0; zeile(gut ? 'OK' : 'NOTE', 'store on a saving connection', `${vorrat.length} store picture${vorrat.length === 1 ? '' : 's'} asked for (wanted: 0)`); if (!gut && o.streng) bad += 1; return; }
    if (!vorrat.length) { zeile('NOTE', 'store', 'no store picture was asked for: nothing to order'); if (o.streng) bad += 1; return; }
    const erst = vorrat[0].start; const unterwegs = eigen.filter((x) => x.start < erst && x.end > erst); const letztes = Math.max(0, ...eigen.filter((x) => x.start < erst).map((x) => x.end));
    const zugleich = Math.max(...vorrat.map((x) => vorrat.filter((y) => y.start <= x.start && y.end > x.start).length));
    const g1 = unterwegs.length === 0, g2 = zugleich === 1; if (o.streng) bad += (g1 ? 0 : 1) + (g2 ? 0 : 1);
    zeile(g1 ? 'OK' : 'NOTE', 'store waits for the page', `first store picture asked for at ${erst} ms; the page's last picture before it ended at ${letztes} ms; still loading then: ${unterwegs.length}${unterwegs.length ? ' (' + unterwegs.slice(0, 4).map((x) => kurz(x.url)).join(', ') + ')' : ''}`);
    zeile(g2 ? 'OK' : 'NOTE', 'store one after the other', `${vorrat.length} store pictures, at most ${zugleich} loading at the same time; from ${erst} to ${Math.max(...vorrat.map((x) => x.end))} ms`);
  } catch (e) { bad += 1; zeile('FAIL', `bilder: ${titel}`, String(e.message ?? e).split('\n')[0]); } finally { await f.close(); }
}
async function bilder() {
  await ordnung('open line', {});
  if (DROSSEL) await ordnung(`slow line (${DROSSEL} kbit/s, 150 ms)`, { netz: { kbit: DROSSEL, ms: 150 } });
  await ordnung('connection asks to save data', { verbindung: { saveData: true } });
  await ordnung('connection reports 2g', { verbindung: { effectiveType: '2g' } });
}

/* ------------------------------------------------------------------ tippen, stunde: work per tap, memory after many */
const HUELLEN = [{ name: 'phone', w: 390, h: 844 }, { name: 'desktop', w: 1920, h: 1080 }];
const WEG = ['heute', 'projekte', 'druck', 'material', 'wetter', 'archiv', 'start'];
const GRENZE = {   // ms of thread time in software graphics (how they were set: the head of this file)
  phone: { heute: 400, projekte: 320, druck: 680, material: 500, wetter: 750, archiv: 450, start: 580, settings: 350, close: 160, search: 110 },
  desktop: { heute: 300, projekte: 350, druck: 650, material: 700, wetter: 1000, archiv: 320, start: 550, settings: 750, close: 220, search: 200 },
};
async function offen(h) {
  const f = await fenster({ w: h.w, h: h.h, uhr: 'steht' }); const { page, ctx } = f; const cdp = await ctx.newCDPSession(page);
  await cdp.send('Performance.setTimeDomain', { timeDomain: 'threadTicks' }).catch(() => {}); await cdp.send('Performance.enable');
  await page.goto(`${APP}/#/start`, { waitUntil: 'networkidle' }); await page.waitForSelector('.m-shell, .stage'); await page.waitForTimeout(3000);
  const stand = async () => Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map((m) => [m.name, m.value]));
  const zu = h.name === 'phone' ? { settings: '.m-head [aria-label="Konto und Einstellungen"]', search: '.m-head [aria-label="Suche"]' } : { settings: '.topbar [aria-label="Einstellungen"]', search: '.topbar__search' };
  return { ...f, cdp, stand, seite: (w) => page.evaluate((x) => { location.hash = `#/${x}`; }, w), oeffne: (was) => page.evaluate((q) => document.querySelector(q).click(), zu[was]), schliesse: () => page.keyboard.press('Escape') };
}
async function tippen() {
  console.log('\ntippen: work of the main thread per tap in ms of thread time (smallest of six; limit)');
  for (const h of HUELLEN) {
    const f = await offen(h); const R = {};
    const mess = async (name, tu, ms = 900) => { const a = await f.stand(); await tu(); await f.page.waitForTimeout(ms); const b = await f.stand(); (R[name] ??= []).push((b.TaskDuration - a.TaskDuration) * 1000); };
    try {
      for (let i = 0; i < 6; i++) {
        for (const w of WEG) await mess(`page ${w}`, () => f.seite(w));
        for (const was of ['settings', 'search']) { await mess(was, () => f.oeffne(was)); await mess('close', f.schliesse); }
        await mess('rest', async () => {});
      }
      const ruhe = Math.min(...R.rest);                          // (what the page does by itself in the same time)
      for (const [name, v] of Object.entries(R)) {
        if (name === 'rest') continue; const ms = Math.max(0, Math.min(...v) - ruhe), g = GRENZE[h.name][name.split(' ').pop()], gut = ms <= g; if (!gut) bad += 1;
        zeile(gut ? 'OK' : 'FAIL', `${h.name}: ${name}`, `${num(ms.toFixed(0), 4)}   (limit ${g})`);
      }
    } catch (e) { bad += 1; zeile('FAIL', `tippen ${h.name}`, String(e.message ?? e).split('\n')[0]); } finally { await f.close(); }
  }
}
async function stunde() {
  console.log('\nstunde: what stays after 200 changes of page (after the garbage is collected)');
  for (const h of HUELLEN) {
    const f = await offen(h);
    const rest = async () => { for (let i = 0; i < 3; i++) { await f.cdp.send('HeapProfiler.collectGarbage'); await f.page.waitForTimeout(150); } const m = await f.stand(); return { mb: m.JSHeapUsedSize / 1048576, nodes: m.Nodes, listeners: m.JSEventListeners }; };
    try {
      let a = null;
      for (let i = 1; i <= 25; i++) {
        for (const [k, w] of WEG.entries()) { await f.seite(w); await f.page.waitForTimeout(170); if (k % 3 === 1) { await f.oeffne(k > 2 ? 'search' : 'settings'); await f.page.waitForTimeout(170); await f.schliesse(); await f.page.waitForTimeout(170); } }
        if (i === 3) { await f.page.waitForTimeout(1200); a = await rest(); }
      }
      await f.page.waitForTimeout(1200); const b = await rest(), d = { mb: b.mb - a.mb, nodes: b.nodes - a.nodes, listeners: b.listeners - a.listeners };
      const gut = d.mb <= 4 && d.nodes <= 250 && d.listeners <= 40; if (!gut) bad += 1;
      zeile(gut ? 'OK' : 'FAIL', `${h.name}: stays`, `${d.mb.toFixed(1)} MB (${a.mb.toFixed(1)} -> ${b.mb.toFixed(1)}), ${d.nodes} nodes, ${d.listeners} listeners   (limits 4, 250, 40)`);
    } catch (e) { bad += 1; zeile('FAIL', `stunde ${h.name}`, String(e.message ?? e).split('\n')[0]); } finally { await f.close(); }
  }
}

/* ------------------------------------------------------------------ the run */
const TEILE = { ruhe, bilder, tippen, stunde };
const nur = String(o.nur || o.teile || '').split(',').map((x) => x.trim()).filter(Boolean);
for (const n of nur) if (!(n in TEILE)) { console.error(`!! --nur ${n}: not one of ${Object.keys(TEILE).join(' | ')}`); await browser.close(); process.exit(2); }
console.log(`tempo against ${APP}  (passes = commits of React; parts = function components that ran; see the head of scripts/wasser/tempo.mjs)`);
for (const [n, teil] of Object.entries(TEILE)) if (!nur.length || nur.includes(n)) await teil();
await browser.close();
console.log(bad ? `\n${bad} FAIL` : '\nall within the limits');
process.exit(bad ? 1 : 0);
