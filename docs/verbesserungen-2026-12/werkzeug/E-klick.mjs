// What can be clicked but not reached by keyboard, and which controls have no accessible name.
// Uses React's props on the DOM nodes (onClick ...) and Chromium's accessibility tree. Desktop and phone, worlds and sheets.
// node klick.mjs [desktop|handy]
import fs from 'fs';
import { openDesktop } from '/home/user/3druckwerkbank-app/scripts/wasser/desktop-lib.mjs';
import { session } from '/home/user/3druckwerkbank-app/scripts/wasser/lib.mjs';
const OUT = '/tmp/claude-0/s/990294732738/scratchpad/audit/E';
const what = process.argv[2] || 'desktop';
const res = {};

const scan = (page) => page.evaluate(() => {
  const key = (e) => Object.keys(e).find((k) => k.startsWith('__reactProps$'));
  const txt = (e) => (e.getAttribute('aria-label') || (e.innerText || '').replace(/\s+/g, ' ').trim() || e.getAttribute('title') || '').slice(0, 70);
  const sel = (e) => `${e.tagName.toLowerCase()}${e.className && typeof e.className === 'string' ? '.' + e.className.trim().split(/\s+/).slice(0, 3).join('.') : ''}`;
  const vis = (e) => { const r = e.getBoundingClientRect(); if (r.width < 1 || r.height < 1) return false; for (let x = e; x; x = x.parentElement) { const c = getComputedStyle(x); if (c.display === 'none' || c.visibility === 'hidden') return false; } return true; };
  const native = (e) => /^(BUTTON|A|INPUT|SELECT|TEXTAREA|SUMMARY)$/.test(e.tagName);
  const out = { clickNoKey: [], pointerOnly: [], scope: document.querySelector('.sheet') ? 'sheet' : 'page' };
  const root = document.querySelector('.sheet:not(.wa-geht)') || document.querySelector('.cmd') || document.body;
  for (const e of root.querySelectorAll('*')) {
    const k = key(e); if (!k) continue; const p = e[k]; if (!p || !vis(e)) continue;
    if (e.closest('.wa-geht') || e.closest('[aria-hidden="true"]')) continue;
    const handlers = Object.keys(p).filter((n) => /^on(Click|DoubleClick|PointerDown|PointerUp|PointerMove|MouseDown|MouseUp|MouseEnter|MouseMove|TouchStart|TouchMove|DragStart|Drop|DragOver|Wheel|ContextMenu)$/.test(n) && typeof p[n] === 'function');
    if (!handlers.length) continue;
    const focusable = native(e) || (e.hasAttribute('tabindex') && e.tabIndex >= 0);
    const keyH = typeof p.onKeyDown === 'function' || typeof p.onKeyUp === 'function';
    const inside = e.closest('button, a[href], [role="button"][tabindex], label');   // a click on a child bubbles to a focusable parent
    const backdrop = /sheet-back|cmd-back|scrim/.test(String(e.className));
    if (handlers.includes('onClick') && !focusable && !(inside && inside !== e) && !backdrop) {
      // a container that only stops propagation is not a control: tell by a control inside
      out.clickNoKey.push({ el: sel(e), text: txt(e), role: e.getAttribute('role') || '', hasInnerControl: !!e.querySelector('button, a[href], input, select, textarea, [tabindex="0"]'), handlers: handlers.join(',') });
    }
    if (handlers.includes('onClick') && focusable && !native(e) && !keyH) out.clickNoKey.push({ el: sel(e), text: txt(e), role: e.getAttribute('role') || '', note: 'focusable but no key handler', handlers: handlers.join(',') });
    const ptr = handlers.filter((h) => !/^onClick$/.test(h));
    if (ptr.length) out.pointerOnly.push({ el: sel(e), text: txt(e), handlers: ptr.join(','), focusable, keyH });
  }
  return out;
});

// controls without a name, from Chromium's accessibility tree
async function nameless(page) {
  const cdp = await page.context().newCDPSession(page);
  const { nodes } = await cdp.send('Accessibility.getFullAXTree');
  const bad = [];
  for (const n of nodes) {
    if (n.ignored) continue; const role = n.role?.value; const name = (n.name?.value || '').trim();
    if (!/^(button|link|textbox|combobox|checkbox|radio|slider|spinbutton|switch|tab|menuitem|listbox|searchbox|img|image|ColorWell|PopUpButton|ToggleButton)$/i.test(role || '')) continue;
    if (name) continue;
    let html = ''; try { const r = await cdp.send('DOM.getOuterHTML', { backendNodeId: n.backendDOMNodeId }); html = r.outerHTML.replace(/\s+/g, ' ').slice(0, 220); } catch { }
    // where it stands: the nearest text before it
    let ctx = ''; try { const o = await cdp.send('DOM.resolveNode', { backendNodeId: n.backendDOMNodeId }); const r = await cdp.send('Runtime.callFunctionOn', { objectId: o.object.objectId, functionDeclaration: 'function(){ const s=this.closest(".sheet,.cmd,.panel,.m-card,.m-main,.topbar,.m-head"); const f=this.closest(".field"); const vis=this.getClientRects().length>0; return (vis?"":"[unsichtbar] ")+(f?("Feld: "+(f.querySelector("label")?.textContent||"?")+" | "):"")+(s?(s.className.split(" ").slice(0,3).join(".")+": "+(s.querySelector("h1,h2,h3")?.textContent||"")):""); }', returnByValue: true }); ctx = r.result.value; } catch { }
    bad.push({ role, html, ctx });
  }
  await cdp.detach();
  return bad;
}

async function run(page, id) {
  const s = await scan(page); const n = await nameless(page);
  res[id] = { ...s, nameless: n };
  console.log(`\n== ${id}: click-no-key ${s.clickNoKey.length}, pointer ${s.pointerOnly.length}, nameless ${n.length}`);
  for (const x of s.clickNoKey) console.log('   CLICK ', x.el.padEnd(44).slice(0, 44), `"${x.text}"`.slice(0, 60), x.role ? `[${x.role}]` : '', x.note || (x.hasInnerControl ? '(has inner control)' : ''));
  for (const x of s.pointerOnly) console.log('   PTR   ', x.el.padEnd(44).slice(0, 44), x.handlers, x.focusable ? 'focusable' : '', x.keyH ? 'keys' : '', `"${x.text}"`.slice(0, 40));
  for (const x of n) console.log('   NONAME', x.role.padEnd(10), (x.ctx || '').padEnd(50).slice(0, 50), x.html.slice(0, 120));
}

if (what === 'desktop') {
  const d = await openDesktop({ format: '1920', zeit: 'tag', wetter: 'klar', uhr: 'steht', reduced: true });
  for (const w of ['start', 'heute', 'projekte', 'druck', 'material', 'wetter', 'archiv']) { await d.go(w); await run(d.page, `d-${w}`); }
  await d.project(); await run(d.page, 'd-innen');
  for (const s of ['einstellungen', 'konto', 'hinweise', 'bereich', 'projekt', 'projektBearbeiten', 'geraet', 'geraetForm', 'geraete', 'rolle', 'druck']) {
    try { await d.sheet(s); await run(d.page, `d-bogen-${s}`); } catch (e) { console.log('!!', s, String(e).split('\n')[0]); }
    await d.closeSheet(); await d.page.waitForTimeout(500);
  }
  await d.go('start'); await d.search('gar'); await run(d.page, 'd-suche'); await d.closeSearch();
  await d.close();
} else {
  const s = await session(); const a = await s.app({ zeit: 'tag', wetter: 'klar', reduced: true });
  for (const h of ['start', 'heute', 'projekte', 'druck', 'material', 'wetter', 'archiv']) { await a.go('#/' + h); await run(a.page, `h-${h}`); }
  await a.project(); await run(a.page, 'h-innen');
  for (const n of ['menue', 'konto', 'einstellungen', 'hinweise', 'suche', 'projekt', 'rolle', 'neuerolle', 'geraet']) {
    await a.go('#/start');
    try { await a.sheet(n); await run(a.page, `h-bogen-${n}`); } catch (e) { console.log('!!', n, String(e).split('\n')[0]); }
    if (n === 'suche') { await a.page.keyboard.press('Escape'); await a.page.waitForTimeout(400); }
    for (let i = 0; i < 2 && await a.page.locator('.sheet').count(); i++) { await a.closeSheet(); await a.page.waitForTimeout(450); }
  }
  await a.close(); await s.close();
}
fs.writeFileSync(`${OUT}/klick-${what}.json`, JSON.stringify(res, null, 1));
