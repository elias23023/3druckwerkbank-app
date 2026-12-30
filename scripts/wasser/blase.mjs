// The bubble of the chosen label, in motion: rows of tabs, options and filters of the REAL app, phone and desktop.
// Needs the built app:  npm run build && npm run preview   (or WASSER_APP=<address>)
//
//   node scripts/wasser/blase.mjs [--nur handy|desktop]
//
// What it checks (rules: docs/Wasser-Look.md, point 1; code: wasser.js Teil 3 and kern.css "Wahl"):
//   - quick taps: a second choice while the bubble is still on its way goes on from where the bubble IS;
//   - on one line the bubble flows; across the lines of a row that wraps the old one shrinks away (helper
//     .wa-wahl-geht, which removes itself) and the new one wells up; so does a loose label (.pills--frei) on and off;
//   - in a pool the labels that are not chosen lie above the bubble (it never crosses their text);
//   - rows of options in the settings stand on one line on the phone;
//   - a row stays where it is when its choice changes what lies around it (inner world, device form, project detail
//     sheet, roll filter).
// How it measures: the animations are paused and set to a time, so nothing depends on the speed of the machine. The app
// answers a click within microtasks: the script reads right after them, not after frames (a frame can take 150 ms).
// The desktop panels are zoomed: a transform is in local px and is multiplied by box width / offsetWidth.
import { session, args } from './lib.mjs';
import { openDesktop } from './desktop-lib.mjs';
const a = args({ nur: '' }, {});
let bad = 0, n = 0; const say = (ok, name, info) => { n++; if (!ok) bad++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${info ? '  ' + info : ''}`); };

// helpers inside the page
const HELP = () => {
  window.__on = (k) => /(^| )(on|pill--on)( |$)/.test(k.className);
  window.__box = (el) => { const r = el.getBoundingClientRect(); const t = getComputedStyle(el, '::before').transform; const m = new DOMMatrix(t === 'none' ? '' : t); const z = r.width / el.offsetWidth; return { cx: (r.left + r.right) / 2 + m.e * z, cy: (r.top + r.bottom) / 2 + m.f * z, w: r.width * m.a, h: r.height * m.d }; };
  window.__frame = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  window.__tick = async () => { for (let i = 0; i < 8; i++) await Promise.resolve(); await new Promise((r) => setTimeout(r, 0)); for (let i = 0; i < 4; i++) await Promise.resolve(); };
  window.__flows = (g) => document.getAnimations().filter((x) => x.effect && x.effect.pseudoElement === '::before' && g.contains(x.effect.target) && x.effect.getComputedTiming().iterations !== Infinity);
  window.__row = (sel, nth) => [...document.querySelectorAll(sel)].filter((e) => e.getClientRects().length)[nth || 0];
  // a row outside the window is brought into it first: the look moves nothing nobody sees (wasser.js, seen()), so a row further
  // down a long sheet (the settings have four sections since 29.12.) answered with neither a flow nor a helper
  window.__show = async (g) => { const r = g.getBoundingClientRect(); if (r.top >= 0 && r.bottom <= innerHeight) return; g.scrollIntoView({ block: 'center', behavior: 'instant' }); await __frame(); };
  window.__kids = (g) => [...g.children].filter((e) => e.getClientRects().length);
  window.__lines = (g) => new Set(__kids(g).map((k) => Math.round(k.getBoundingClientRect().top))).size;
};
// quick taps: tap label i, stop its flow at `at` ms, tap label j - the new flow has to start where the bubble was
const quick = (page, sel, nth, i, j, at) => page.evaluate(async ({ sel, nth, i, j, at }) => {
  const g = __row(sel, nth); if (!g) return { err: 'no row ' + sel }; await __show(g);
  const kids = __kids(g); if (!kids[i] || !kids[j]) return { err: 'only ' + kids.length + ' labels' };
  const rest = (k) => { const r = k.getBoundingClientRect(); return { cx: (r.left + r.right) / 2, w: r.width }; };
  // the row has to be at rest first: a flow still on its way from an earlier tap (slow machine) would pass label i and make the
  // measure at `at` ms read as "already there"
  for (let w = 0; w < 40 && __flows(g).length; w++) await new Promise((r) => setTimeout(r, 50));
  kids[i].click(); await __tick();
  let an = __flows(g); if (!an.length) return { err: 'no flow after the first tap' };
  an.forEach((x) => { x.pause(); x.currentTime = at; }); await __frame();
  const mid = __box(kids[i]), restI = rest(kids[i]);
  kids[j].click(); await __tick();
  an = __flows(g).filter((x) => x.effect.target === kids[j]); if (!an.length) return { err: 'no flow after the second tap' };
  an.forEach((x) => { x.pause(); x.currentTime = 0; }); await __frame();
  const start = __box(kids[j]), running = __flows(g).length;
  __flows(g).forEach((x) => { try { x.finish(); } catch (e) {} }); await __frame();
  return { labels: [kids[i].textContent.trim(), kids[j].textContent.trim()], mid, start, restI, end: __box(kids[j]), restJ: rest(kids[j]), running, chosen: __kids(g).filter(__on).length };
}, { sel, nth, i, j, at });
const judgeQuick = (name, r) => {
  if (!r || r.err) return say(false, name, r ? r.err : 'no answer');
  const d = Math.hypot(r.start.cx - r.mid.cx, r.start.cy - r.mid.cy), dw = Math.abs(r.start.w - r.mid.w);
  say(d < 2 && dw < 2 && Math.abs(r.mid.cx - r.restI.cx) > 6, name, `${r.labels.join(' -> ')}: the bubble was at x ${r.mid.cx.toFixed(1)}, the new flow starts at x ${r.start.cx.toFixed(1)}${dw < 2 ? '' : `, but ${dw.toFixed(1)} px wider or narrower`} (its label rests at ${r.restI.cx.toFixed(1)})`);
  say(Math.abs(r.end.cx - r.restJ.cx) < 1 && Math.abs(r.end.w - r.restJ.w) < 1.5 && r.running === 1 && r.chosen === 1, name + ': one bubble, at rest on the chosen label', '');
};
// one change inside a row: what answered (a flow, or a helper that shrinks and a bubble that wells up)
const change = (page, sel, nth, pick) => page.evaluate(async ({ sel, nth, pick }) => {
  const g = __row(sel, nth); if (!g) return { err: 'no row ' + sel }; await __show(g);
  const kids = __kids(g), on = kids.findIndex(__on), mid = (k) => { const r = k.getBoundingClientRect(); return [(r.left + r.right) / 2, Math.round(r.top), r.width]; };
  let to = pick;
  if (pick === 'andere-zeile') to = kids.findIndex((k) => on >= 0 && mid(k)[1] !== mid(kids[on])[1] && Math.abs(mid(k)[0] - mid(kids[on])[0]) > 0.6 * Math.min(mid(k)[2], mid(kids[on])[2]));
  if (pick === 'gleiche-zeile') to = kids.findIndex((k, i) => i !== on && on >= 0 && mid(k)[1] === mid(kids[on])[1]);
  if (to < 0 || !kids[to]) return { err: 'no label for ' + pick, lines: __lines(g) };
  await new Promise((r) => setTimeout(r, 700));
  const wasOn = __on(kids[to]); kids[to].click(); await __tick();
  const flows = __flows(g).map((x) => Math.round(x.effect.getComputedTiming().duration)), ghosts = g.querySelectorAll('.wa-wahl-geht').length;
  const z = kids.map((k) => getComputedStyle(k).zIndex), iso = getComputedStyle(g).isolation;
  await new Promise((r) => setTimeout(r, 900));
  return { lines: __lines(g), flows, ghosts, later: document.querySelectorAll('.wa-wahl-geht').length, z, iso, text: kids[to].textContent.trim(), wasOn };
}, { sel, nth, pick });
// a row whose choice changes what lies around it: tap every label, the row has to stay where it is
const stays = async (page, sel, nth = 0) => {
  const count = await page.evaluate(({ sel, nth }) => { const g = __row(sel, nth); return g ? g.children.length : 0; }, { sel, nth }); const ys = [];
  for (let i = 0; i < count; i++) { await page.evaluate(({ sel, nth, i }) => { const g = __row(sel, nth), k = g && g.children[i]; if (k) k.click(); }, { sel, nth, i }); await page.waitForTimeout(450); ys.push(await page.evaluate(({ sel, nth }) => { const g = __row(sel, nth); return g ? Math.round(g.getBoundingClientRect().top) : -1; }, { sel, nth })); }
  return ys;
};
const still = (ys) => ys.length > 1 && new Set(ys).size === 1 && ys[0] >= 0;

if (a.nur !== 'desktop') {
  const s = await session(); const d = await s.app({ look: 'auto', zeit: 'tag', wetter: 'klar', scale: 2 }); const p = d.page;
  console.log('--- phone');
  await d.go('#/material', 1300); await p.evaluate(HELP);
  judgeQuick('quick taps, filter of Material', await quick(p, '.m-main .pills', 0, 1, 4, 110));
  judgeQuick('quick taps back, filter of Material', await quick(p, '.m-main .pills', 0, 5, 0, 60));
  let c = await change(p, '.m-main .pills', 0, 'gleiche-zeile');
  say(!c.err && c.flows.length === 1 && c.ghosts === 0 && c.later === 0, 'one line: the bubble flows', c.err || `${c.flows[0]} ms`);
  say(!c.err && c.iso === 'isolate' && c.z.filter((x) => x === '1').length === c.z.length - 1, 'pool: the labels that are not chosen lie above the bubble', c.err || c.z.join(' '));
  await d.sheet('einstellungen'); await p.waitForTimeout(800); await p.evaluate(HELP);
  const rows = await p.evaluate(() => [...document.querySelectorAll('.sheet .seg')].map((g) => ({ lines: __lines(g), w: Math.round(g.getBoundingClientRect().width), labels: __kids(g).map((k) => k.textContent.trim()).join(' | ') })));
  for (const g of rows) say(g.lines === 1, `settings: one line for ${g.labels}`, `${g.lines} line(s), ${g.w} px`);
  // (the row is found by its labels, not by its place: since the settings have four sections (29.12.) the second .seg of the sheet is another one, with three labels)
  const jz = rows.findIndex((g) => /Herbst/.test(g.labels)); if (jz < 0) say(false, 'quick taps, Jahreszeit', 'the settings show no row with "Herbst"'); else judgeQuick('quick taps, Jahreszeit', await quick(p, '.sheet .seg', jz, 1, 4, 100));
  const frei = await p.evaluate(() => { const g = document.querySelector('.sheet .pills--frei'); return g ? __kids(g).map(__on) : null; });
  if (!frei) console.log('     (no loose labels in the settings: no rolls in this workspace)'); else {
    const i = Math.max(0, frei.findIndex((x) => !x));
    for (let k = 0; k < 2; k++) { const r = await change(p, '.sheet .pills--frei', 0, i); const off = !r.err && r.wasOn; say(!r.err && (off ? r.ghosts === 1 && r.flows.length === 0 : r.flows.length === 1 && r.ghosts === 0) && r.later === 0 && r.text.length > 0, `loose label ${off ? 'off: its bubble shrinks away, the helper is gone afterwards' : 'on: its bubble wells up'}`, r.err || r.text); }
  }
  await d.closeSheet();
  await d.sheet('geraet'); await p.waitForTimeout(800); await p.evaluate(HELP);
  let ys = await stays(p, '.sheet .seg'); say(still(ys), 'device form: the row "Art" stays where it is', ys.join(' '));
  await d.closeSheet(); await d.close(); await s.close();
}
if (a.nur !== 'handy') {
  const d = await openDesktop({ look: 'auto', zeit: 'tag', wetter: 'klar', scale: 1 }); const p = d.page;
  console.log('--- desktop');
  // the filters of Projekte are there from 8 projects on (FILTER_AB), the example has 5: copies fill it up (archived ones do not count)
  await p.evaluate(() => { const k = '3druckwerkbank:v1', j = JSON.parse(localStorage.getItem(k)), l = j.state.projects; for (let i = 0; l.length < 14; i++) l.push({ ...l[i], id: `kopie-${i}`, name: `${l[i].name} ${i + 2}` }); localStorage.setItem(k, JSON.stringify(j)); });
  await p.reload(); await p.waitForTimeout(1500);
  await d.welt('projekte'); await d.park(); await p.waitForTimeout(800); await p.evaluate(HELP);
  const glass = await p.evaluate(() => [...document.querySelectorAll('.pills')].filter((g) => g.getClientRects().length && g.querySelector(':scope > button') && !g.classList.contains('pills--frei')).map((g) => __kids(g).filter((k) => { const b = getComputedStyle(k).backdropFilter; return b && b !== 'none'; }).length));
  say(glass.length > 0 && glass.every((x) => x === 0), 'Projekte: no label of a filter pool is a blurring glass of its own (the bubble would be hidden behind it)', glass.join(' '));
  judgeQuick('quick taps, status of Projekte', await quick(p, '.pills', 0, 1, 2, 100));
  let c = await change(p, '.pills', 0, 'andere-zeile');
  if (c.err) console.log('     (status of Projekte stands on one line here: ' + c.err + ')'); else say(c.flows.length === 1 && c.ghosts === 1 && c.later === 0, 'another line: the old bubble shrinks away, the new one wells up, the helper is gone afterwards', `${c.lines} lines`);
  c = await change(p, '.pills', 0, 'gleiche-zeile'); say(!c.err && c.flows.length === 1 && c.ghosts === 0, 'one line: the bubble flows', c.err || `${c.flows[0]} ms`);
  await d.welt('wetter'); await d.park(); await p.waitForTimeout(900); await p.evaluate(HELP);
  let ys = await stays(p, '.wx-tabs'); say(still(ys), 'Wetter: the tabs of the diagrams stay where they are', ys.join(' '));
  judgeQuick('quick taps, tabs of Wetter', await quick(p, '.wx-tabs', 0, 1, 2, 90));
  await d.welt('material'); await d.park(); await p.waitForTimeout(900); await p.evaluate(HELP);
  await p.locator('.material-rat').click(); await p.waitForTimeout(900);   // (the shelf has filters from 11 spools on; the example has 9)
  ys = await stays(p, '.mr .pills'); say(still(ys), 'Welches Material wofür: the row of purposes stays where it is', ys.join(' '));
  await d.close();
}
console.log(bad ? `\n${bad} of ${n} checks FAILED` : `\nall ${n} checks passed`); process.exit(bad ? 1 : 0);
