// The toast with "Rückgängig", keyboard only (desktop): where is the focus after deleting, how many Tab presses to the button,
// how long does the toast stay, does it stay while focused?
import fs from 'fs';
import { openDesktop } from '/home/user/3druckwerkbank-app/scripts/wasser/desktop-lib.mjs';
const OUT = '/tmp/claude-0/s/990294732738/scratchpad/audit/E';
const d = await openDesktop({ format: '1920', zeit: 'tag', wetter: 'klar', uhr: 'laeuft', reduced: false });
const p = d.page; const out = {};
const act = () => p.evaluate(() => { const e = document.activeElement; if (!e || e === document.body) return 'BODY'; return `${e.tagName.toLowerCase()}.${String(e.className).split(' ').slice(0, 2).join('.')} "${(e.getAttribute('aria-label') || e.innerText || '').replace(/\s+/g, ' ').slice(0, 40)}"`; });

// --- 1: remove a shopping entry in Material with the keyboard
await d.go('material'); await p.waitForTimeout(500);
const sel = '.panel button[aria-label$="von der Liste entfernen"]';
await p.evaluate((s) => document.querySelector(s).focus(), sel);
out.before = await act();
const t0 = Date.now();
p.once('dialog', (dl) => dl.accept());
await p.keyboard.press('Enter');
await p.waitForSelector('.toast', { timeout: 4000 });
const tToast = Date.now() - t0;
out.toast = await p.evaluate(() => { const t = document.querySelector('.toast'); const r = t.getBoundingClientRect(); return { text: t.innerText.replace(/\s+/g, ' '), role: t.getAttribute('role'), ariaLive: t.getAttribute('aria-live'), x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height), domLast: t === t.parentElement.lastElementChild, parent: t.parentElement.className }; });
out.focus_after_delete = await act();
await p.screenshot({ path: `${OUT}/toast-1.png` });
// Tab forward until the undo button has the focus (or the toast is gone)
let n = 0, reached = false, gone = false; const path = [];
for (; n < 80; n++) { await p.keyboard.press('Tab'); const a = await act(); path.push(a); if (/toast__undo/.test(a)) { reached = true; n++; break; } if (!(await p.locator('.toast:not(.wa-geht)').count())) { gone = true; break; } }
out.tab_forward = { presses: n, reached, toast_gone_first: gone, ms: Date.now() - t0 - tToast, first5: path.slice(0, 5) };
// how long does the toast stay? (with focus on its button, if reached)
const life = await p.evaluate(() => new Promise((ok) => { const t0 = performance.now(); const i = setInterval(() => { if (!document.querySelector('.toast:not(.wa-geht)')) { clearInterval(i); ok(Math.round(performance.now() - t0)); } }, 50); setTimeout(() => { clearInterval(i); ok(-1); }, 15000); }));
out.toast_gone_after_ms_total = Date.now() - t0 - tToast; out.wait_after_tabs = life;
out.focus_when_toast_gone = await act();

// --- 2: the same again, but Shift+Tab from where the focus is after deleting
await p.waitForTimeout(600);
await p.evaluate((s) => document.querySelector(s)?.focus(), sel);
const have = await p.evaluate((s) => !!document.querySelector(s), sel);
if (have) {
  p.once('dialog', (dl) => dl.accept());
  await p.keyboard.press('Enter'); await p.waitForSelector('.toast', { timeout: 4000 });
  out.focus_after_delete_2 = await act();
  let m = 0, r2 = false; const path2 = [];
  for (; m < 60; m++) { await p.keyboard.press('Shift+Tab'); const a = await act(); path2.push(a); if (/toast__undo/.test(a)) { r2 = true; m++; break; } if (!(await p.locator('.toast:not(.wa-geht)').count())) break; }
  out.shift_tab = { presses: m, reached: r2, first3: path2.slice(0, 3) };
  if (r2) { await p.screenshot({ path: `${OUT}/toast-2-fokus.png` }); await p.keyboard.press('Enter'); await p.waitForTimeout(500); out.after_undo = { focus: await act(), toast: await p.locator('.toast').first().innerText().catch(() => '') }; }
}
console.log(JSON.stringify(out, null, 1));
fs.writeFileSync(`${OUT}/toast.json`, JSON.stringify(out, null, 1));
await d.close();
