/**
 * The phone with a hard life: long names without spaces, forty finished projects, narrow screens, large type.
 *
 *   WASSER_APP=http://localhost:4173 node scripts/wasser/handy.mjs [--nur <word>] [--bilder <folder>]
 *
 * Against a build, about two minutes. For every width: no page and no sheet is wider than its window (what is hidden at the side
 * counts, `overflow: hidden` is only the net), nothing of the head leaves the screen. Once each: a hint covers no button of a sheet,
 * words typed in „Neu“ reach the form of a tile, a finger that lets go half way leaves the row usable for a keyboard.
 */
import fs from 'node:fs';
import { APP, pw, wetterRoute } from './lib.mjs';
const arg = (n) => { const i = process.argv.indexOf(n); return i < 0 ? undefined : process.argv[i + 1]; }, nur = arg('--nur'), bilder = arg('--bilder'); if (bilder) fs.mkdirSync(bilder, { recursive: true });
let bad = 0; const ok = (name, good, info = '') => { if (!good) bad++; console.log(`${good ? 'ok  ' : 'FAIL'} ${name}${good ? '' : `  ${typeof info === 'string' ? info : JSON.stringify(info)}`}`); };
const T = +new Date('2026-12-31T10:20:00+01:00'), LANG = 'Sensorhalter_Garten_v3_ASA_0.2mm_final.gcode.3mf';
const browser = await pw.chromium.launch();

/** The example workshop with long names and forty finished projects. */
const HART = (s, LANG) => {
  for (const p of s.prints) if (p.status === 'läuft' || p.status === 'wartend' || !p.projectId) p.name = LANG;
  s.tasks.slice(0, 2).forEach((t, i) => { t.title = i ? LANG : 'https://makerworld.com/de/models/1234567-sensorhalter-garten-v3'; });
  s.projects[1].name = 'Sensorhalter_Garten_v3_final'; s.spools[0].label = 'PLA_Bambu_Lab_Matte_Charcoal_Refill_1kg'; s.appointments.forEach((a) => { a.title = LANG; });
  const m = s.projects.find((p) => p.archivedAt) ?? s.projects[0]; for (let i = 0; i < 40; i++) s.projects.push({ ...m, id: `alt-${i}`, name: `Fertiges Stück ${i}`, archivedAt: `2026-0${1 + (i % 8)}-11T10:00:00.000Z`, versions: [], milestones: [], history: [], files: [] });
};
async function open({ w = 390, h = 844, gross = false, echt = false, hart = false, ohneDruck = false } = {}) {
  const c = await browser.newContext({ viewport: { width: w, height: h }, isMobile: true, hasTouch: true, timezoneId: 'Europe/Vienna', locale: 'de-AT', serviceWorkers: 'block', reducedMotion: 'reduce' });
  await c.addInitScript(([gross, echt]) => { localStorage.setItem('3druckwerkbank:willkommen', '1'); if (gross) localStorage.setItem('3druckwerkbank:schrift', 'gross'); if (echt) localStorage.setItem('3druckwerkbank:bereich', 'echt'); }, [gross, echt]);
  const p = await c.newPage(); p.setDefaultTimeout(15000); await wetterRoute(p, 'klar', T); await p.clock.setFixedTime(new Date(T));
  await p.goto(`${APP}/#/start`); await p.waitForSelector('.m-main'); await p.waitForTimeout(900);
  if (hart || ohneDruck) {
    await p.evaluate(([f, LANG, hart, ohne]) => { const k = '3druckwerkbank:v1', j = JSON.parse(localStorage.getItem(k)); if (hart) new Function(`return (${f})`)()(j.state, LANG); if (ohne) { for (const x of j.state.prints) if (x.status === 'läuft') x.status = 'wartend'; for (const d of j.state.devices) if (d.status === 'druckt') d.status = 'bereit'; } localStorage.setItem(k, JSON.stringify(j)); Storage.prototype.setItem = () => {}; }, [HART.toString(), LANG, hart, ohneDruck]);
    await p.reload(); await p.waitForSelector('.m-main'); await p.waitForTimeout(500);
  }
  return { c, p, go: async (hash) => { await p.goto(`${APP}/${hash}`); await p.waitForTimeout(550); } };
}
/** How much wider the content is than its window, and what sticks out. */
const breit = (p, sel) => p.evaluate((sel) => { const m = document.querySelector(sel); if (!m) return { mehr: 999, wer: [`${sel} is missing`] }; const r = m.getBoundingClientRect(); return { mehr: m.scrollWidth - m.clientWidth, wer: [...m.querySelectorAll('*')].filter((x) => { const q = x.getBoundingClientRect(); return q.width && q.right > r.right + 1 && !x.closest('.m-hours, .mr-roll, svg, .m-nur-sr'); }).slice(0, 3).map((x) => `${x.tagName}.${String(x.className).slice(0, 30)} „${x.textContent.trim().slice(0, 24)}“ +${Math.round(x.getBoundingClientRect().right - r.right)}`) }; }, sel);
const BOGEN = '.sheet:not(.wa-geht)';
const zu = async (p) => { for (let i = 0; i < 3 && await p.locator(BOGEN).count(); i++) { await p.keyboard.press('Escape'); await p.waitForTimeout(250); const v = p.locator('.sheet__frage .btn--danger'); if (await v.count()) { await v.click(); await p.waitForTimeout(250); } } };

for (const { w, h, gross } of [{ w: 390, h: 844 }, { w: 360, h: 740 }, { w: 320, h: 568 }, { w: 390, h: 844, gross: true }, { w: 360, h: 740, gross: true }, { w: 320, h: 568, gross: true }]) {
  const wo = `${w}${gross ? ' groß' : ''}`; if (nur && !`breite ${wo}`.includes(nur)) continue;
  const { c, p, go } = await open({ w, h, gross, hart: true }), bild = (n) => (bilder ? p.screenshot({ path: `${bilder}/${wo.replace(' ', '-')}-${n}.png` }) : null);
  const ids = await p.evaluate(() => { const s = JSON.parse(localStorage.getItem('3druckwerkbank:v1')).state; return { a: s.projects[0].id, b: s.projects[1].id }; });
  const raus = [];
  for (const o of ['start', 'heute', 'projekte', `projekte/${ids.a}`, `projekte/${ids.b}`, 'druck', 'material', 'wetter', 'archiv', 'mehr']) { await go(`#/${o}`); const b = await breit(p, '.m-main'); if (b.mehr > 0) { raus.push([o, b]); } await bild(o.replace('/', '-')); }
  ok(`${wo}: no page is wider than the screen`, !raus.length, raus);
  const kopf = await p.evaluate(() => [...document.querySelectorAll('.m-head button')].map((x) => x.getBoundingClientRect()).filter((q) => q.width && (q.right > innerWidth + .5 || q.left < -.5)).length); ok(`${wo}: the head stands inside the screen (example)`, !kopf);
  const boegen = [], pruef = async (n) => { await p.waitForTimeout(450); const b = await breit(p, `${BOGEN} .sheet__body`), f = await p.evaluate((B) => [...document.querySelectorAll(`${B} .sheet__foot :is(button, span)`)].filter((x) => { const q = x.getBoundingClientRect(), z = parseFloat(getComputedStyle(x).lineHeight) || 18; return q.width && (q.right > innerWidth + 1 || (x.classList.contains('grund') && q.height > z * 3.5)); }).map((x) => x.textContent.trim().slice(0, 24)), BOGEN); if (b.mehr > 0 || f.length) boegen.push([n, b, f]); await bild(`bogen-${n}`); };
  await go('#/heute'); await p.locator('.m-neu-knopf').click(); await pruef('neu');
  for (const k of ['Projekt', 'Druck', 'Termin']) { await zu(p); await p.locator('.m-neu-knopf').click(); await p.waitForTimeout(300); await p.locator(`${BOGEN} .m-kachel`, { has: p.locator('b', { hasText: new RegExp(`^${k}$`) }) }).click(); await pruef(k); }
  await zu(p); await go(`#/projekte/${ids.a}`); await p.locator('.m-projekt__taten .btn', { hasText: 'Bearbeiten' }).click(); await p.waitForTimeout(300); await p.locator(`${BOGEN} summary`, { hasText: 'Weitere Details' }).click(); await pruef('bearbeiten');
  await zu(p); await p.locator('.m-card h3', { hasText: 'Aufgaben' }).locator('.m-kopf').click(); await p.waitForTimeout(300);
  for (const t of await p.locator(`${BOGEN} .tabs--raster button`).allTextContents()) { await p.locator(`${BOGEN} .tabs--raster button`, { hasText: t.trim() }).first().click(); await pruef(`projekt-${t.trim()}`); }
  await zu(p); ok(`${wo}: no sheet is wider than the screen, no reason in a foot stands letter under letter`, !boegen.length, boegen);
  await c.close();
  const e = await open({ w, h, gross, echt: true }); const k2 = await e.p.evaluate(() => [...document.querySelectorAll('.m-head button, .m-head .head-tools')].map((x) => Math.round(x.getBoundingClientRect().right - innerWidth)).filter((x) => x > 0)); ok(`${wo}: the head stands inside the screen („Meine Werkstatt“)`, !k2.length, k2); if (bilder) await e.p.screenshot({ path: `${bilder}/${wo.replace(' ', '-')}-eigene.png` }); await e.c.close();
}

if (!nur || 'hinweis'.includes(nur)) for (const [w, h] of [[390, 844], [360, 740], [320, 568], [844, 390]]) {
  const { c, p, go } = await open({ w, h, ohneDruck: true });
  const deckt = () => p.evaluate((B) => { const t = document.querySelector('.toast:not(.wa-geht)'); if (!t) return ['no hint']; const r = t.getBoundingClientRect(), out = r.top < 0 ? ['above the screen'] : []; for (const x of document.querySelectorAll(`${B} .sheet__foot button, ${B} .sheet__head button`)) { const q = x.getBoundingClientRect(); if (q.width && Math.min(r.right, q.right) - Math.max(r.left, q.left) > 2 && Math.min(r.bottom, q.bottom) - Math.max(r.top, q.top) > 2) out.push(x.getAttribute('aria-label') || x.textContent.trim()); } return out; }, BOGEN);
  await go('#/heute'); await p.locator('.m-wisch .check').first().click(); await p.waitForTimeout(250); await p.locator('.m-neu-knopf').click(); await p.waitForTimeout(500); let d = await deckt(); if (bilder) await p.screenshot({ path: `${bilder}/hinweis-${w}-neu.png` });
  ok(`hint over „Neu“ at ${w}: its buttons are free`, !d.length, d);
  await p.locator(`${BOGEN} .m-kachel`, { hasText: 'Druck' }).first().click(); await p.waitForTimeout(500); d = await deckt(); if (bilder) await p.screenshot({ path: `${bilder}/hinweis-${w}-druck.png` }); ok(`hint over „Druck planen“ at ${w}: its buttons are free`, !d.length, d);
  await zu(p); await go('#/heute');
  if (w < 500) { const frei = await p.evaluate(() => { const m = document.querySelector('.m-main'), t = document.querySelector('.toast:not(.wa-geht)'); m.scrollTop = m.scrollHeight; const l = [...m.children].filter((x) => x.getBoundingClientRect().height).pop().getBoundingClientRect(); return t ? Math.round(t.getBoundingClientRect().top - l.bottom) : null; }); ok(`hint over Heute at ${w}: the end of the page can be rolled out from under it`, frei === null || frei >= 0, `${frei} px`); }
  await c.close();
}

if (!nur || 'neu'.includes(nur)) {
  const { c, p, go } = await open(); await go('#/heute');
  const feld = p.locator(`${BOGEN} .heute-neu .input`), kachel = (k) => p.locator(`${BOGEN} .m-kachel`, { has: p.locator('b', { hasText: new RegExp(`^${k}$`) }) });
  for (const k of ['Termin', 'Druck', 'Projekt']) { await p.locator('.m-neu-knopf').click(); await p.waitForTimeout(300); await feld.fill('Paket abholen'); await kachel(k).click(); await p.waitForTimeout(450); const da = await p.evaluate((B) => [...document.querySelectorAll(`${B} input`)].map((x) => x.value), BOGEN); ok(`words typed in „Neu“ are the name in the form of „${k}“`, da.includes('Paket abholen'), da); await zu(p); }
  await p.locator('.m-neu-knopf').click(); await p.waitForTimeout(300); await feld.fill('Paket abholen'); await kachel('Verbrauch').click(); await p.waitForTimeout(300); await p.locator(`${BOGEN} .m-fach`).first().click(); await p.waitForTimeout(400); await zu(p); await p.locator('.m-neu-knopf').click(); await p.waitForTimeout(300); ok('... and wait in „Neu“ when a spool has no name to give them to', await feld.inputValue() === 'Paket abholen', await feld.inputValue()); await feld.fill(''); await zu(p);
  // a pull that is let go half way, then the button by keyboard
  const reihe = p.locator('.m-wisch', { has: p.locator('.btn--icon') }).first(), q = await reihe.boundingBox(), cdp = await c.newCDPSession(p), tipp = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
  await tipp('touchStart', q.x + 90, q.y + 26); for (let i = 1; i <= 8; i++) { await tipp('touchMove', q.x + 90 + i * 5, q.y + 26); await p.waitForTimeout(30); } await p.waitForTimeout(150); await tipp('touchEnd'); await p.waitForTimeout(500);
  const vorher = await p.locator('.m-wisch').count(), name = await reihe.locator('.btn--icon').getAttribute('aria-label'); await reihe.locator('.btn--icon').focus(); await p.keyboard.press('Enter'); await p.waitForTimeout(500); ok('after a pull that came to nothing the first key press counts', await p.locator(`.m-wisch .btn--icon[aria-label="${name}"]`).count() === 0 || await p.locator('.m-wisch').count() < vorher, { name });
  await c.close();
}
await browser.close(); console.log(bad ? `${bad} FAILED` : 'all fine'); process.exit(bad ? 1 : 0);
