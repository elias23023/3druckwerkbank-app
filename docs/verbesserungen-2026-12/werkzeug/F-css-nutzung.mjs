// Which CSS rules does the app ever use? CDP CSS.startRuleUsageTracking over all worlds and sheets, desktop and phone.
// Reads only; serves the audit's own unminified build (F/dist-map). Output: F/css-nutzung.json
import fs from 'node:fs'; import path from 'node:path';
import { openDesktop } from '/home/user/3druckwerkbank-app/scripts/wasser/desktop-lib.mjs';
import { session, serve } from '/home/user/3druckwerkbank-app/scripts/wasser/lib.mjs';
const F = path.dirname(new URL(import.meta.url).pathname); const DIST = path.join(F, 'dist-map');
const srv = await serve(DIST, { app: true }); const APP = srv.url; console.log('serving', APP);
const s = await session();
const used = new Map();   // key url|start|end -> Set(run names)
const all = new Map();    // key -> true (every rule the browser listed)
const texts = new Map();  // url -> stylesheet text
const log = []; const stripSeen = new Map();   // stripped selector -> seen (filled later)
const safe = async (name, fn) => { try { await fn(); } catch (e) { log.push(`${name}: ${String(e).split('\n')[0].slice(0, 220)}`); } };

async function track(page, run) {
  const cdp = await page.context().newCDPSession(page); const sheets = new Map();
  cdp.on('CSS.styleSheetAdded', ({ header }) => sheets.set(header.styleSheetId, header));
  await cdp.send('DOM.enable'); await cdp.send('CSS.enable'); await cdp.send('CSS.startRuleUsageTracking');
  const keyOf = async (r) => {
    const h = sheets.get(r.styleSheetId); let url = h?.sourceURL || '';
    if (!url) { url = `inline:${h?.ownerNode ?? ''}:${h?.length ?? ''}`; }
    if (!texts.has(url)) { try { texts.set(url, (await cdp.send('CSS.getStyleSheetText', { styleSheetId: r.styleSheetId })).text); } catch { texts.set(url, ''); } }
    return `${url.replace(APP, '')}|${r.startOffset}|${r.endOffset}`;
  };
  const take = async (step) => { const { coverage } = await cdp.send('CSS.takeCoverageDelta'); for (const r of coverage) { const k = await keyOf(r); all.set(k, true); if (r.used) { if (!used.has(k)) used.set(k, new Set()); used.get(k).add(`${run}/${step}`); } } };
  const stop = async () => { const { ruleUsage } = await cdp.send('CSS.stopRuleUsageTracking'); for (const r of ruleUsage) { const k = await keyOf(r); all.set(k, true); if (r.used) { if (!used.has(k)) used.set(k, new Set()); used.get(k).add(`${run}/ende`); } } await cdp.detach().catch(() => {}); };
  return { take, stop };
}
// base selectors (state pseudo-classes removed) that match an element right now: filled from the page at every step
let BASE = [];   // list of stripped selectors to probe, set after parsing the stylesheet
const probe = async (page) => { if (!BASE.length) return; const hit = await page.evaluate((list) => list.map((sel) => { try { return document.querySelector(sel) ? 1 : 0; } catch { return -1; } }), BASE); hit.forEach((h, i) => { const cur = stripSeen.get(BASE[i]); if (h === 1) stripSeen.set(BASE[i], 1); else if (h === -1 && cur === undefined) stripSeen.set(BASE[i], -1); else if (cur === undefined) stripSeen.set(BASE[i], 0); }); };

// --- the selectors to probe: every style rule of the built sheet, state pseudo-classes cut off
const cssFile = fs.readdirSync(path.join(DIST, 'assets')).find((f) => /^index-.*\.css$/.test(f));
{ const postcss = (await import(path.join(F, 'tools/node_modules/postcss/lib/postcss.mjs'))).default;
  const root = postcss.parse(fs.readFileSync(path.join(DIST, 'assets', cssFile), 'utf8')); const set = new Set();
  const strip = (sel) => sel.replace(/::?(before|after|placeholder|selection|marker|backdrop|first-line|first-letter|-webkit-[a-z-]+|-moz-[a-z-]+|file-selector-button)\b(\([^)]*\))?/g, '').replace(/:(hover|active|focus-visible|focus-within|focus|disabled|enabled|checked|invalid|valid|required|placeholder-shown|target|visited|link|any-link|indeterminate|read-only|autofill|-webkit-autofill|default|open|popover-open|user-invalid|user-valid)\b/g, '').replace(/:not\(\s*\)/g, '').replace(/:is\(\s*\)|:where\(\s*\)/g, '*').trim();
  root.walkRules((r) => { if (r.parent?.type === 'atrule' && /keyframes/.test(r.parent.name)) return; for (const sel of r.selectors) { const b = strip(sel); if (b) set.add(b); } });
  BASE = [...set]; console.log('selectors to probe', BASE.length); }

const WELTEN = ['start', 'heute', 'projekte', 'druck', 'material', 'wetter', 'archiv'];
async function desk(tag, opts, { sheets = [], bereich = '', extra = true } = {}) {
  const d = await openDesktop({ ...opts, browser: s.browser, app: APP });
  if (bereich) await d.bereich(bereich);
  const t = await track(d.page, tag); const step = async (n) => { await t.take(n); await probe(d.page); };
  for (const w of WELTEN) await safe(`${tag}-${w}`, async () => { await d.go(w); await step(w);
    // every tab row of the panels of this world once
    const tabs = await d.page.locator('.panel .tabs button, .panel .seg button, .panel .pills button').count();
    for (let i = 0; i < Math.min(tabs, 24); i++) { await d.page.locator('.panel .tabs button, .panel .seg button, .panel .pills button').nth(i).click({ timeout: 1500 }).catch(() => {}); await d.page.waitForTimeout(250); await step(`${w}-tab${i}`); }
  });
  if (!bereich) await safe(`${tag}-innen`, async () => { await d.project(); await step('innen'); const n = await d.page.locator('.panel .tabs button, .panel .seg button').count(); for (let i = 0; i < Math.min(n, 16); i++) { await d.page.locator('.panel .tabs button, .panel .seg button').nth(i).click({ timeout: 1500 }).catch(() => {}); await d.page.waitForTimeout(250); await step(`innen-tab${i}`); } });
  for (const sh of sheets) await safe(`${tag}-bogen-${sh}`, async () => { await d.go('start', 600); await d.sheet(sh); await step(`bogen-${sh}`);
    const n = await d.page.locator('.sheet .tabs button, .sheet .seg button').count(); for (let i = 0; i < Math.min(n, 14); i++) { await d.page.locator('.sheet .tabs button, .sheet .seg button').nth(i).click({ timeout: 1500 }).catch(() => {}); await d.page.waitForTimeout(250); await step(`bogen-${sh}-tab${i}`); }
    await d.closeSheet(); });
  if (extra) {
    await safe(`${tag}-suche`, async () => { await d.go('start', 500); await d.search('halter'); await step('suche'); await d.closeSearch(); });
    await safe(`${tag}-toast`, async () => { await d.toast(); await step('toast'); });
    // pointer over and focus on a few controls: state rules
    await safe(`${tag}-zeiger`, async () => { await d.go('heute'); for (const sel of ['.dock button', '.panel .btn', '.panel .item--click', '.topbar button', '.island', '.panel input', '.panel select']) { const l = d.page.locator(sel).first(); if (await l.count()) { await l.hover({ timeout: 1500 }).catch(() => {}); await d.page.waitForTimeout(150); await step(`zeiger-${sel}`); } } for (let i = 0; i < 14; i++) { await d.page.keyboard.press('Tab'); await d.page.waitForTimeout(60); } await step('tastatur'); });
  }
  await t.stop(); if (d.errors.length) log.push(`${tag} errors: ${d.errors.slice(0, 3).join(' | ')}`);
  await d.close();
}
async function handy(tag, opts, { sheets = [], bereich = '', extra = true } = {}) {
  const a = await s.app({ scale: 1, ...opts, app: APP });
  if (bereich) await a.bereich(bereich);
  const t = await track(a.page, tag); const step = async (n) => { await t.take(n); await probe(a.page); };
  for (const w of ['start', 'heute', 'projekte', 'wetter', 'druck', 'material', 'archiv']) await safe(`${tag}-${w}`, async () => { await a.go('#/' + w, 900); await step(w);
    const n = await a.page.locator('.m-main .tabs button, .m-main .seg button, .m-main .pills button').count(); for (let i = 0; i < Math.min(n, 16); i++) { await a.page.locator('.m-main .tabs button, .m-main .seg button, .m-main .pills button').nth(i).click({ timeout: 1500 }).catch(() => {}); await a.page.waitForTimeout(250); await step(`${w}-tab${i}`); }
    await a.page.evaluate(() => { const m = document.querySelector('.m-main'); if (m) m.scrollTop = m.scrollHeight; }); await a.page.waitForTimeout(300); await step(`${w}-unten`); });
  if (!bereich) await safe(`${tag}-innen`, async () => { await a.project(); await step('innen'); const n = await a.page.locator('.m-main .tabs button, .m-main .seg button').count(); for (let i = 0; i < Math.min(n, 12); i++) { await a.page.locator('.m-main .tabs button, .m-main .seg button').nth(i).click({ timeout: 1500 }).catch(() => {}); await a.page.waitForTimeout(250); await step(`innen-tab${i}`); } });
  for (const sh of sheets) await safe(`${tag}-bogen-${sh}`, async () => { await a.go('#/start', 500); await a.sheet(sh); await step(`bogen-${sh}`);
    const n = await a.page.locator('.sheet .tabs button, .sheet .seg button').count(); for (let i = 0; i < Math.min(n, 12); i++) { await a.page.locator('.sheet .tabs button, .sheet .seg button').nth(i).click({ timeout: 1500 }).catch(() => {}); await a.page.waitForTimeout(250); await step(`bogen-${sh}-tab${i}`); }
    await a.closeSheet(); await a.closeSheet(); });
  if (extra) { await safe(`${tag}-haken`, async () => { await a.sheet('haken'); await step('haken'); }); await safe(`${tag}-toast`, async () => { await a.sheet('toast'); await step('toast'); }); }
  await t.stop(); if (a.errors.length) log.push(`${tag} errors: ${a.errors.slice(0, 3).join(' | ')}`);
  await a.close();
}
const DS = ['einstellungen', 'konto', 'hinweise', 'bereich', 'projekt', 'projektBearbeiten', 'geraet', 'geraetForm', 'geraete', 'rolle', 'druck'];
const HS = ['menue', 'einstellungen', 'konto', 'hinweise', 'suche', 'projekt', 'rolle', 'neuerolle', 'geraet'];
const jobs = {
  d1: () => desk('d1920-tag', { format: '1920', zeit: 'tag', wetter: 'klar', uhr: 'steht' }, { sheets: DS }),
  d2: () => desk('d2000-nacht-regen', { format: '2000', zeit: 'nacht', wetter: 'regen', uhr: 'steht' }, { sheets: ['einstellungen', 'geraete'] }),
  d3: () => desk('d2000-leer', { format: '2000', zeit: 'tag', wetter: 'klar', uhr: 'steht' }, { bereich: 'echt', sheets: ['einstellungen', 'konto', 'hinweise', 'bereich'], extra: false }),
  d4: () => desk('d1920-hell-schnee', { format: '1920', zeit: 'tag', wetter: 'schnee', uhr: 'steht', ton: 'klar' }, { sheets: DS }),
  d5: () => desk('d2000-abend-nebel', { format: '2000', zeit: 'abend', wetter: 'nebel', uhr: 'steht' }, { extra: false }),
  d6: () => desk('d1920-morgen-ruhig', { format: '1920', zeit: 'morgen', wetter: 'bedeckt', uhr: 'steht', reduced: true }, { sheets: ['einstellungen', 'projekt'] }),
  h1: () => handy('h-tag', { zeit: 'tag', wetter: 'klar' }, { sheets: HS }),
  h2: () => handy('h-nacht-regen', { zeit: 'nacht', wetter: 'regen' }, { sheets: ['menue', 'einstellungen'] }),
  h3: () => handy('h-leer', { zeit: 'tag', wetter: 'klar' }, { bereich: 'echt', sheets: ['menue', 'einstellungen', 'konto', 'hinweise'], extra: false }),
  h4: () => handy('h-hell-schnee', { zeit: 'tag', wetter: 'schnee', ton: 'klar' }, { sheets: HS }),
  h5: () => handy('h-abend-ruhig', { zeit: 'abend', wetter: 'nebel', reduced: true }, { sheets: ['projekt'], extra: false }),
};
const only = process.argv[2] || '';
for (const [k, fn] of Object.entries(jobs)) { if (only && !only.split(',').includes(k)) continue; const t0 = Date.now(); await safe(k, fn); console.log('fertig', k, Math.round((Date.now() - t0) / 1000) + ' s', 'used so far', used.size, 'of', all.size); }
await s.close(); await srv.close();
const out = { css: cssFile, runs: Object.keys(jobs).filter((k) => !only || only.split(',').includes(k)), log, texts: Object.fromEntries([...texts].map(([u, t]) => [u.replace(APP, ''), t.length])), all: [...all.keys()], used: Object.fromEntries([...used].map(([k, v]) => [k, v.size])), usedFirst: Object.fromEntries([...used].map(([k, v]) => [k, [...v][0]])), base: Object.fromEntries(stripSeen) };
fs.writeFileSync(path.join(F, `css-nutzung${only ? '-' + only.replace(/,/g, '_') : ''}.json`), JSON.stringify(out));
for (const [u, t] of texts) if (u.startsWith('inline:')) fs.writeFileSync(path.join(F, `css-inline-${[...texts.keys()].indexOf(u)}.css`), t);
console.log(log.join('\n') || 'keine Fehler'); process.exit(0);
