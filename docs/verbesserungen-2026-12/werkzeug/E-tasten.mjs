// Keyboard, the rest: search dialog, tab row of the weather, carousel, slider, file inputs, focus under the render every second,
// single-key shortcuts, and the sheets the first scan did not open (names, click targets without keys).
// node tasten.mjs   (desktop 1920x1080, day)   -> tasten.json
import fs from 'fs';
import { openDesktop } from '/home/user/3druckwerkbank-app/scripts/wasser/desktop-lib.mjs';
const OUT = '/tmp/claude-0/s/990294732738/scratchpad/audit/E';
const d = await openDesktop({ format: '1920', ton: 'auto', zeit: 'tag', reduced: true }); const p = d.page; const R = {};
const act = () => p.evaluate(() => { const e = document.activeElement; if (!e) return null; const r = e.getBoundingClientRect(); return { tag: e.tagName, cls: String(e.className).slice(0, 50), role: e.getAttribute('role'), label: e.getAttribute('aria-label'), text: (e.innerText || e.value || '').replace(/\s+/g, ' ').slice(0, 40), inCmd: !!e.closest('.cmd'), inSheet: !!e.closest('.sheet'), x: Math.round(r.x), y: Math.round(r.y) }; });
const short = (a) => a ? `${a.tag}${a.cls ? '.' + a.cls.split(' ')[0] : ''}${a.label ? `[${a.label}]` : ''} "${a.text}"${a.inCmd ? ' (in search)' : ''}${a.inSheet ? ' (in sheet)' : ''}` : 'null';
const test = async (name, fn) => { try { R[name] = await fn(); } catch (e) { R[name] = { error: String(e).split('\n')[0].slice(0, 200) }; } console.log(`\n== ${name}\n${JSON.stringify(R[name], null, 1).slice(0, 2600)}`); };
const scan = () => p.evaluate(() => {
  const key = (e) => Object.keys(e).find((k) => k.startsWith('__reactProps$')); const native = (e) => /^(BUTTON|A|INPUT|SELECT|TEXTAREA|SUMMARY)$/.test(e.tagName);
  const txt = (e) => (e.getAttribute('aria-label') || (e.innerText || '').replace(/\s+/g, ' ').trim() || e.getAttribute('title') || '').slice(0, 60);
  const sel = (e) => `${e.tagName.toLowerCase()}${e.className && typeof e.className === 'string' ? '.' + e.className.trim().split(/\s+/).slice(0, 3).join('.') : ''}`;
  const root = document.querySelector('.sheet:not(.wa-geht)') || document.body; const out = [];
  for (const e of root.querySelectorAll('*')) { const k = key(e); if (!k) continue; const pr = e[k]; if (!pr || typeof pr.onClick !== 'function') continue; const r = e.getBoundingClientRect(); if (r.width < 1 || r.height < 1) continue; if (e.closest('.wa-geht')) continue;
    const focusable = native(e) || (e.hasAttribute('tabindex') && e.tabIndex >= 0); const inside = e.closest('button, a[href], [role="button"][tabindex], label');
    if (!focusable && !(inside && inside !== e) && !/sheet-back|cmd-back|scrim/.test(String(e.className)) && !e.querySelector('button, a[href], input, select, textarea, [tabindex="0"]')) out.push(`${sel(e)} "${txt(e)}"`);
    else if (!focusable && !(inside && inside !== e) && !/sheet-back|cmd-back|scrim|^sheet|sheet__/.test(String(e.className)) && e.className && /click/.test(String(e.className))) out.push(`${sel(e)} "${txt(e)}" (holds controls)`); }
  return out;
});
async function nameless() {
  const cdp = await p.context().newCDPSession(p); const { nodes } = await cdp.send('Accessibility.getFullAXTree'); const bad = [];
  for (const n of nodes) { if (n.ignored) continue; const role = n.role?.value; const name = (n.name?.value || '').trim(); if (!/^(button|link|textbox|combobox|checkbox|radio|slider|spinbutton|switch|tab|menuitem|listbox|searchbox|ColorWell|PopUpButton|ToggleButton)$/i.test(role || '') || name) continue;
    let html = ''; try { const r = await cdp.send('DOM.getOuterHTML', { backendNodeId: n.backendDOMNodeId }); html = r.outerHTML.replace(/\s+/g, ' ').slice(0, 150); } catch { }
    let inSheet = true, ctx = ''; try { const o = await cdp.send('DOM.resolveNode', { backendNodeId: n.backendDOMNodeId }); const r = await cdp.send('Runtime.callFunctionOn', { objectId: o.object.objectId, returnByValue: true, functionDeclaration: 'function(){ const f=this.closest(".field"); return { s: !!this.closest(".sheet:not(.wa-geht)"), c: f && f.querySelector("label") ? f.querySelector("label").innerText : (this.previousElementSibling ? this.previousElementSibling.innerText : "") }; }' }); inSheet = r.result.value.s; ctx = (r.result.value.c || '').slice(0, 50); } catch { }
    if (inSheet) bad.push(`${role}: [${ctx}] ${html}`); }
  await cdp.detach(); return bad;
}

// ---- T1 search dialog
await test('suche', async () => {
  await d.go('heute'); const o = {};
  await p.locator('.topbar__search').focus(); await p.keyboard.press('Enter'); await p.waitForSelector('.cmd', { timeout: 4000 }); await p.waitForTimeout(400);
  o.nachOeffnen = short(await act());
  o.eingabe = await p.evaluate(() => { const i = document.querySelector('.cmd input'); const a = {}; for (const n of ['role', 'aria-label', 'aria-labelledby', 'aria-controls', 'aria-activedescendant', 'aria-expanded', 'aria-autocomplete', 'placeholder', 'type']) a[n] = i.getAttribute(n); const l = document.querySelector('.cmd__list'); return { input: a, liste: l ? { role: l.getAttribute('role'), id: l.id, tabindex: l.getAttribute('tabindex'), scrollbar: l.scrollHeight > l.clientHeight } : null, optionen: document.querySelectorAll('.cmd [role="option"]').length, live: document.querySelectorAll('.cmd [aria-live], .cmd [role="status"]').length, hinterDialogInert: [...document.querySelectorAll('.ui > *')].filter((x) => !x.contains(document.querySelector('.cmd')) && (x.inert || x.getAttribute('aria-hidden') === 'true')).length }; });
  const stops = []; for (let i = 0; i < 8; i++) { await p.keyboard.press('Tab'); stops.push(short(await act())); } o.tab = stops;
  o.offenNachTab = await p.locator('.cmd').count();
  if (!o.offenNachTab) { await p.locator('.topbar__search').focus(); await p.keyboard.press('Enter'); await p.waitForSelector('.cmd'); }
  await p.locator('.cmd input').focus(); await p.keyboard.type('pla', { delay: 40 }); await p.waitForTimeout(500);
  const selIdx = () => p.evaluate(() => { const os = [...document.querySelectorAll('.cmd [role="option"]')]; return { n: os.length, gewaehlt: os.findIndex((x) => x.getAttribute('aria-selected') === 'true'), ids: os.filter((x) => x.id).length, aktiv: document.querySelector('.cmd input').getAttribute('aria-activedescendant') }; });
  o.vorPfeil = await selIdx(); await p.keyboard.press('ArrowDown'); await p.keyboard.press('ArrowDown'); await p.waitForTimeout(150); o.nachPfeil = await selIdx(); o.fokusNachPfeil = short(await act());
  await p.keyboard.press('Escape'); await p.waitForTimeout(600); o.zuNachEscape = !(await p.locator('.cmd:not(.wa-geht)').count()); o.fokusNachEscape = short(await act());
  // opened by the shortcut while a dock button has the focus
  await p.locator('.dock button').nth(2).focus(); const vor = short(await act()); await p.keyboard.press('Control+k'); await p.waitForSelector('.cmd'); await p.waitForTimeout(300); await p.keyboard.press('Escape'); await p.waitForTimeout(600); o.kurzbefehl = { vor, nach: short(await act()) };
  return o;
});

// ---- T2 tab row of the weather
await test('wetterReiter', async () => {
  await d.go('wetter'); await p.waitForTimeout(600); const o = {};
  const st = () => p.evaluate(() => [...document.querySelectorAll('[role="tablist"] [role="tab"]')].map((t) => ({ text: t.innerText.trim(), sel: t.getAttribute('aria-selected'), tabindex: t.getAttribute('tabindex'), controls: t.getAttribute('aria-controls'), fokus: t === document.activeElement })));
  o.vor = await st(); o.liste = await p.evaluate(() => { const l = document.querySelector('[role="tablist"]'); return l ? { label: l.getAttribute('aria-label'), panels: document.querySelectorAll('[role="tabpanel"]').length } : null; });
  await p.locator('[role="tablist"] [role="tab"]').first().focus(); await p.keyboard.press('ArrowRight'); await p.waitForTimeout(200); o.nachPfeilRechts = await st();
  await p.keyboard.press('End'); await p.waitForTimeout(200); o.nachEnde = (await st()).map((x) => `${x.text}:${x.sel}${x.fokus ? '*' : ''}`).join(' ');
  await p.keyboard.press('Tab'); o.tabDanach = short(await act()); await p.keyboard.press('Space'); return o;
});

// ---- T3 carousel of the projects
await test('karussell', async () => {
  await d.go('projekte'); await p.waitForTimeout(500); const name = () => p.evaluate(() => (document.querySelector('.project-hero h2, .project-hero .hero__name, .project-hero b')?.innerText || '').slice(0, 40)); const o = { vor: await name() };
  await p.evaluate(() => document.activeElement && document.activeElement.blur()); await p.keyboard.press('ArrowRight'); await p.waitForTimeout(900); o.pfeilAufSeite = await name();
  await p.locator('.dock button').nth(1).focus(); await p.keyboard.press('ArrowRight'); await p.waitForTimeout(900); o.pfeilAufDockKnopf = await name();
  const pill = p.locator('.panel .pills button, .panel .tabs button, .panel .seg button').first(); if (await pill.count()) { await pill.focus(); const a = short(await act()); await p.keyboard.press('ArrowRight'); await p.waitForTimeout(900); o.pfeilAufReiter = { auf: a, name: await name(), fokus: short(await act()) }; }
  o.hinweis = await p.evaluate(() => { const e = [...document.querySelectorAll('.stage *')].find((x) => x.children.length === 0 && /blättern/.test(x.textContent || '')); return e ? e.textContent.trim() : null; });
  o.pfeile = await p.evaluate(() => [...document.querySelectorAll('button')].filter((b) => /Vorheriges|Nächstes|vorher|nächst/i.test(b.getAttribute('aria-label') || '')).map((b) => b.getAttribute('aria-label')));
  return o;
});

// ---- T4 slider in the settings
await test('regler', async () => {
  await d.sheet('einstellungen'); const r = p.locator('.sheet input[type="range"]').first(); await r.focus(); const v = () => r.evaluate((e) => ({ value: e.value, min: e.min, max: e.max, step: e.step, name: e.getAttribute('aria-label'), valuetext: e.getAttribute('aria-valuetext'), feld: e.closest('.field')?.querySelector('label')?.innerText }));
  const o = { vor: await v() }; await p.keyboard.press('ArrowRight'); await p.keyboard.press('ArrowRight'); await p.waitForTimeout(200); o.nach = await v(); o.fokusBleibt = short(await act()); await p.keyboard.press('ArrowLeft'); await p.keyboard.press('ArrowLeft'); await d.closeSheet(); return o;
});

// ---- T5 file inputs
await test('dateien', async () => {
  const o = {}; await d.project(); await p.waitForTimeout(500);
  const th = p.locator('label.thumb[role="button"]').first(); o.thumbDa = await th.count();
  if (o.thumbDa) { await th.focus(); await d.page.screenshot({ path: `${OUT}/tasten-thumb-fokus.png` }); for (const k of ['Enter', 'Space']) { const fc = p.waitForEvent('filechooser', { timeout: 1500 }).then(() => true).catch(() => false); await p.keyboard.press(k); o['thumb' + k] = await fc; } o.thumbBox = await th.evaluate((e) => { const r = e.getBoundingClientRect(); return [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)]; }); }
  await p.locator('.panel button[title="Alles anzeigen"]').first().click(); await p.waitForSelector('.sheet'); await p.waitForTimeout(500);
  await p.locator('.sheet .tabs button', { hasText: 'Dateien' }).click(); await p.waitForTimeout(500);
  o.eingaben = await p.evaluate(() => [...document.querySelectorAll('.sheet input[type="file"]')].map((i) => { const c = getComputedStyle(i), r = i.getBoundingClientRect(); return { cls: i.className, label: i.getAttribute('aria-label'), hidden: i.hidden, tabindex: i.tabIndex, w: Math.round(r.width), h: Math.round(r.height), opacity: c.opacity, pos: c.position }; }));
  const stops = []; await p.locator('.sheet').focus(); for (let i = 0; i < 40; i++) { await p.keyboard.press('Tab'); const a = await act(); const s = short(a); if (stops.includes(s) && a.cls.includes('datei-leise') === false && stops.length > 12) break; stops.push(s); if (a.cls.includes('datei-leise')) break; }
  o.erreicht = stops.filter((s) => /datei-leise/.test(s)); o.schritte = stops.length;
  if (o.erreicht.length) { const box = await p.evaluate(() => { const l = document.activeElement.closest('label'); const r = l.getBoundingClientRect(); const c = getComputedStyle(l); return { x: r.x, y: r.y, w: r.width, h: r.height, outline: c.outline, shadow: c.boxShadow.slice(0, 160) }; }); o.label = box;
    await p.screenshot({ path: `${OUT}/tasten-datei-fokus.png` });
    for (const k of ['Space', 'Enter']) { const fc = p.waitForEvent('filechooser', { timeout: 1500 }).then(() => true).catch(() => false); await p.keyboard.press(k); o['datei' + k] = await fc; } }
  await p.keyboard.press('Escape'); await p.waitForTimeout(500); return o;
});

// ---- T6 does the render every second replace nodes or move the focus?
await test('sekundentakt', async () => {
  const o = {};
  for (const w of ['start', 'heute', 'projekte', 'druck', 'material', 'wetter', 'archiv']) {
    await d.go(w); await p.waitForTimeout(700);
    const n = await p.evaluate(() => { const els = [...document.querySelectorAll('button, a[href], input, select, textarea, [tabindex="0"]')].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0; }); window.__m = els; return els.length; });
    await p.waitForTimeout(3400);
    o[w] = await p.evaluate((n) => { const gone = window.__m.filter((e) => !e.isConnected); return { stops: n, ersetzt: gone.length, welche: gone.slice(0, 6).map((e) => (e.getAttribute('aria-label') || e.innerText || e.tagName).slice(0, 40)) }; }, n);
  }
  // a real focus, held for 3.4 s, on four kinds of control
  await d.go('heute'); await p.waitForTimeout(600); const held = [];
  for (const sel of ['.panel .check', '.island[role="button"]', '.dock button >> nth=3', '.topbar__search', '.panel .item--click']) { const l = p.locator(sel).first(); if (!(await l.count())) { held.push(`${sel}: not there`); continue; } await l.focus(); await p.evaluate(() => { window.__f = document.activeElement; }); await p.waitForTimeout(3400); held.push(`${sel}: ${await p.evaluate(() => document.activeElement === window.__f && window.__f.isConnected ? 'focus kept' : 'FOCUS LOST -> ' + (document.activeElement ? document.activeElement.tagName : 'null'))}`); }
  o.gehalten = held;
  // typing with pauses in a sheet
  await d.sheet('geraetForm'); const inp = p.locator('.sheet input[type="text"], .sheet input:not([type])').first(); await inp.focus(); for (const ch of ['a', 'b', 'c']) { await p.keyboard.type(ch); await p.waitForTimeout(1250); }
  o.tippen = await inp.evaluate((e) => ({ value: e.value, fokus: document.activeElement === e, caret: e.selectionStart })); await inp.fill(''); await d.closeSheet();
  o.liveRegionen = await p.evaluate(() => [...document.querySelectorAll('[aria-live], [role="status"], [role="alert"], [role="timer"], [role="log"]')].map((e) => `${e.tagName}.${String(e.className).slice(0, 30)} ${e.getAttribute('aria-live') || e.getAttribute('role')}`));
  return o;
});

// ---- T7 single-key shortcuts while a control has the focus
await test('ziffern', async () => {
  const o = {}; await d.go('heute'); await p.waitForTimeout(500);
  await p.locator('.panel .check').first().focus(); await p.keyboard.press('3'); await p.waitForTimeout(900); o.zifferAufHaken = await p.evaluate(() => location.hash);
  await d.go('heute'); await p.locator('.dock button').nth(1).focus(); await p.keyboard.press('5'); await p.waitForTimeout(900); o.zifferAufDock = await p.evaluate(() => location.hash);
  await d.go('druck'); await p.waitForTimeout(400); await p.evaluate(() => document.activeElement && document.activeElement.blur()); await p.keyboard.press('Escape'); await p.waitForTimeout(900); o.escapeInWelt = await p.evaluate(() => location.hash);
  await d.go('material'); await p.waitForTimeout(400); const sel = p.locator('.panel select').first(); if (await sel.count()) { await sel.focus(); await p.keyboard.press('4'); await p.waitForTimeout(700); o.zifferAufAuswahl = await p.evaluate(() => location.hash); }
  const cb = p.locator('.panel input[type="checkbox"]').first(); if (await cb.count()) { await cb.focus(); await p.keyboard.press('2'); await p.waitForTimeout(700); o.zifferAufKaestchen = await p.evaluate(() => location.hash); }
  return o;
});

// ---- T8 the sheets the first scan did not open
await test('boegen', async () => {
  const o = {}; const take = async (name) => { await p.waitForTimeout(450); o[name] = { ohneName: await nameless(), klickOhneTaste: await scan(), titel: await p.evaluate(() => document.querySelector('.sheet:not(.wa-geht)')?.getAttribute('aria-label')) }; };
  await d.project(); await p.waitForTimeout(500);
  await p.locator('.panel button[title="Alles anzeigen"]').first().click(); await p.waitForSelector('.sheet');
  for (const t of await p.locator('.sheet .tabs button').allInnerTexts()) { await p.locator('.sheet .tabs button', { hasText: t }).first().click(); await take('detail-' + t.trim()); }
  await p.locator('.sheet .tabs button', { hasText: 'Versionen' }).first().click(); await p.waitForTimeout(300);
  const va = p.locator('.sheet button', { hasText: 'Version anlegen' }); if (await va.count()) { await va.click(); await take('version'); }
  await p.keyboard.press('Escape'); await p.waitForTimeout(500); if (await p.locator('.sheet:not(.wa-geht)').count()) { await p.keyboard.press('Escape'); await p.waitForTimeout(500); }
  const nd = p.locator('.panel button', { hasText: 'Neuen Druck planen' }).first(); if (await nd.count()) { await nd.click(); await p.waitForSelector('.sheet'); await take('neuerDruck'); await p.keyboard.press('Escape'); await p.waitForTimeout(500); }
  const ab = p.locator('button', { hasText: 'Abschließen' }).first(); if (await ab.count()) { await ab.click(); await p.waitForSelector('.sheet'); await take('abschliessen'); await p.keyboard.press('Escape'); await p.waitForTimeout(500); }
  await d.go('material'); await p.locator('.panel button', { hasText: 'Neue Rolle' }).first().click(); await p.waitForSelector('.sheet'); await take('neueRolle'); await p.keyboard.press('Escape'); await p.waitForTimeout(500);
  await d.sheet('geraete'); await take('geraete'); const wz = p.locator('.sheet .tabs button', { hasText: 'Werkzeug' }).first(); if (await wz.count()) { await wz.click(); await take('geraete-werkzeuge'); } await p.keyboard.press('Escape'); await p.waitForTimeout(500);
  await d.sheet('einstellungen'); await p.locator('.sheet button', { hasText: 'Über diesen Entwurf' }).click(); await take('ueber'); await p.keyboard.press('Escape'); await p.waitForTimeout(500);
  await d.go('archiv'); await p.waitForTimeout(500); const gc = p.locator('.gcard').first(); if (await gc.count()) { await gc.click(); await p.waitForTimeout(700); if (await p.locator('.sheet:not(.wa-geht)').count()) { await take('bericht'); await p.keyboard.press('Escape'); await p.waitForTimeout(500); } }
  await d.sheet('projekt'); await take('projekt-1'); for (let i = 2; i <= 3; i++) { const w = p.locator('.sheet button', { hasText: /^Weiter/ }).first(); if (!(await w.count())) break; if (await w.isDisabled()) { await p.locator('.sheet input').first().fill('Probe'); await p.waitForTimeout(200); } await w.click(); await take('projekt-' + i); }
  await p.locator('.sheet input').first().fill('').catch(() => {}); await p.keyboard.press('Escape'); await p.waitForTimeout(500);
  await d.sheet('konto'); await take('konto'); await p.keyboard.press('Escape'); await p.waitForTimeout(400);
  return o;
});
fs.writeFileSync(`${OUT}/tasten.json`, JSON.stringify(R, null, 1)); console.log('\nerrors on the page:', d.errors.length); await d.close(); console.log('done');
