// Contrast of every shown text against the pixels really behind it (same method as scripts/wasser/kontrast.mjs:
// picture B with all text transparent = the ground, picture C with all text magenta = where the glyphs are;
// WCAG ratio of the computed colour, blended with its alpha and the opacity of its ancestors, against B).
// Two pictures per state instead of two per element. Nothing is written outside this folder.
//   node kontrast-e.mjs desktop|handy [tag|nacht] [format]
import fs from 'fs';
import { session, sharp } from '/home/user/3druckwerkbank-app/scripts/wasser/lib.mjs';
import { openDesktop } from '/home/user/3druckwerkbank-app/scripts/wasser/desktop-lib.mjs';
const OUT = '/tmp/claude-0/s/990294732738/scratchpad/audit/E/kontrast'; fs.mkdirSync(OUT, { recursive: true });
const huelle = process.argv[2] || 'desktop', zeit = process.argv[3] || 'tag', format = process.argv[4] || '2000', scale = +(process.argv[5] || 1), nur = (process.argv[6] || '').split(',').filter(Boolean);
const lin = (c) => { c /= 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
const lum = (r, g, b) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
const parse = (col) => { const v = (col.match(/[\d.]+/g) || []).map(Number); const f = col.startsWith('color(srgb') ? 255 : 1; return [v[0] * f, v[1] * f, v[2] * f, v.length > 3 ? v[3] : 1]; };
const T = '*,*::before,*::after{color:transparent!important;-webkit-text-fill-color:transparent!important;text-shadow:none!important;caret-color:transparent!important} svg text,svg tspan{fill:transparent!important;stroke:transparent!important} ::placeholder{color:transparent!important;-webkit-text-fill-color:transparent!important}';
const M = '*,*::before,*::after{color:#ff00ff!important;-webkit-text-fill-color:#ff00ff!important;text-shadow:none!important;caret-color:transparent!important} svg text,svg tspan{fill:#ff00ff!important;stroke:transparent!important} ::placeholder{color:#ff00ff!important;-webkit-text-fill-color:#ff00ff!important;opacity:1!important}';

const collect = () => {
  const out = []; const vw = innerWidth, vh = innerHeight;
  const root = document.querySelector('.m-shell') || document.querySelector('.stage') || document.body;
  const sig = (e) => { const c = (x) => x ? x.tagName.toLowerCase() + (typeof x.className === 'string' && x.className.trim() ? '.' + x.className.trim().split(/\s+/).slice(0, 3).join('.') : '') : ''; return c(e) + ' < ' + c(e.parentElement); };
  const where = (e) => { const k = e.closest('.sheet,.cmd,.toast,.dock,.topbar,.m-tabs,.m-head,.tk,.island,.feld-kopf,.feld-spruch,.panel,.m-card,.project-hero'); return k ? (typeof k.className === 'string' ? k.className.trim().split(/\s+/).filter((x) => !/^glass/.test(x)).slice(0, 2).join('.') : k.tagName) : ''; };
  const opac = (e) => { let o = 1; for (let x = e; x && x !== document.documentElement; x = x.parentElement) o *= parseFloat(getComputedStyle(x).opacity); return o; };
  const zoom = (e) => typeof e.currentCSSZoom === 'number' ? e.currentCSSZoom : 1;
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT); let n;
  while ((n = w.nextNode())) {
    const t = n.nodeValue.replace(/\s+/g, ' ').trim(); if (!t) continue;
    const e = n.parentElement; if (!e || e.closest('.wa-geht') || e.closest('script,style,noscript')) continue;
    const cs = getComputedStyle(e); if (cs.visibility !== 'visible' || cs.display === 'none') continue;
    const r = document.createRange(); r.selectNodeContents(n);
    const rects = [...r.getClientRects()].filter((b) => b.width > 1 && b.height > 1 && b.right > 0 && b.bottom > 0 && b.left < vw && b.top < vh).map((b) => ({ x: b.left, y: b.top, w: b.width, h: b.height }));
    if (!rects.length) continue; const op = opac(e); if (op < 0.05) continue;
    const svg = !!e.closest('svg');
    out.push({ kind: svg ? 'svg' : 'text', text: t.slice(0, 48), sig: sig(e), wo: where(e), color: svg ? cs.fill : cs.color, op, size: parseFloat(cs.fontSize) * zoom(e), weight: +cs.fontWeight || 400, rects,
      aus: !!e.closest('button:disabled,[aria-disabled="true"],fieldset:disabled') });
  }
  for (const e of root.querySelectorAll('input,textarea,select')) {
    if (e.closest('.wa-geht')) continue; const ty = (e.getAttribute('type') || 'text').toLowerCase(); if (['checkbox', 'radio', 'range', 'file', 'color', 'hidden'].includes(ty)) continue;
    const cs = getComputedStyle(e); if (cs.visibility !== 'visible' || cs.display === 'none') continue; const b = e.getBoundingClientRect(); if (b.width < 4 || b.height < 4 || b.right < 0 || b.bottom < 0 || b.left > vw || b.top > vh) continue;
    const op = opac(e); if (op < 0.05) continue; const val = e.tagName === 'SELECT' ? (e.selectedOptions[0] ? e.selectedOptions[0].textContent : '') : e.value;
    const ph = !val && e.getAttribute('placeholder'); if (!val && !ph) continue;
    out.push({ kind: ph ? 'platzhalter' : 'wert', text: String(ph || val).slice(0, 48), sig: sig(e), wo: where(e), color: ph ? getComputedStyle(e, '::placeholder').color : cs.color, op, size: parseFloat(cs.fontSize) * zoom(e), weight: +cs.fontWeight || 400,
      rects: [{ x: b.left, y: b.top, w: b.width, h: b.height }], aus: e.disabled });
  }
  return out;
};

async function measure(page, name, vw) {
  await page.evaluate(() => document.querySelectorAll('video').forEach((v) => v.pause())); await page.waitForTimeout(250);
  const items = await page.evaluate(collect);
  const st = await page.addStyleTag({ content: T }); await page.waitForTimeout(250); const bufB = await page.screenshot();
  await st.evaluate((s, css) => { s.textContent = css; }, M); await page.waitForTimeout(250); const bufC = await page.screenshot();
  await st.evaluate((s) => s.remove()); await page.waitForTimeout(120); const bufA = await page.screenshot();
  const B = await sharp(bufB).removeAlpha().raw().toBuffer({ resolveWithObject: true }), C = await sharp(bufC).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const W = B.info.width, H = B.info.height, k = W / vw; const res = [], skipped = [];
  for (const it of items) {
    const [r, g, b, al0] = parse(it.color); const al = al0 * it.op; const cr = []; const thr = 0.85 * Math.max(0.2, it.op);
    for (const q of it.rects) {
      const x0 = Math.max(0, Math.floor(q.x * k)), y0 = Math.max(0, Math.floor(q.y * k)), x1 = Math.min(W, Math.ceil((q.x + q.w) * k)), y1 = Math.min(H, Math.ceil((q.y + q.h) * k));
      for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
        const i = (y * W + x) * 3; const d = Math.hypot(C.data[i] - B.data[i], C.data[i + 1] - B.data[i + 1], C.data[i + 2] - B.data[i + 2]), full = Math.hypot(255 - B.data[i], 0 - B.data[i + 1], 255 - B.data[i + 2]) + 1e-6;
        if (d / full <= thr) continue;
        const l1 = lum(al * r + (1 - al) * B.data[i], al * g + (1 - al) * B.data[i + 1], al * b + (1 - al) * B.data[i + 2]), l2 = lum(B.data[i], B.data[i + 1], B.data[i + 2]);
        cr.push((Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05));
      }
    }
    if (cr.length < 12) { skipped.push({ text: it.text, sig: it.sig, wo: it.wo, n: cr.length, size: it.size, op: it.op, rect: it.rects[0] }); continue; } cr.sort((x, y) => x - y);
    const gross = it.size >= 24 || (it.size >= 18.66 && it.weight >= 700); const floor = it.kind === 'platzhalter' ? 3 : gross ? 3 : 4.5;
    res.push({ ...it, n: cr.length, median: +cr[cr.length >> 1].toFixed(2), worst: +cr[Math.floor(cr.length * 0.05)].toFixed(2), floor, gross, rect: it.rects[0], rects: undefined });
  }
  fs.writeFileSync(`${OUT}/${name}.json`, JSON.stringify(res)); fs.writeFileSync(`${OUT}/${name}-ohne.json`, JSON.stringify(skipped));
  await sharp(bufA).png().toFile(`${OUT}/${name}.png`);
  const live = res.filter((x) => !x.aus), bad = live.filter((x) => x.median < x.floor), weak = live.filter((x) => x.median >= x.floor && x.worst < x.floor);
  console.log(`${name}: ${res.length} texts measured (${items.length} found), ${bad.length} below their floor in the median, ${weak.length} more with their worst 5 % below it; ${res.length - live.length} on disabled controls`);
  const g = {}; for (const x of bad) { const key = `${x.wo} | ${x.sig} | ${x.kind}`; (g[key] = g[key] || []).push(x); }
  for (const [key, v] of Object.entries(g).sort((a, b) => Math.min(...a[1].map((x) => x.median)) - Math.min(...b[1].map((x) => x.median))).slice(0, 40)) {
    const m = v.map((x) => x.median).sort((a, b) => a - b); console.log(`   ${String(v.length).padStart(3)}x  median ${m[0]}..${m[m.length - 1]}  ${v[0].size.toFixed(1)}px/${v[0].weight} ${v[0].color} op ${v[0].op.toFixed(2)}  ${key}  "${v[0].text}"`);
  }
  return { name, total: res.length, bad: bad.length, weak: weak.length };
}

const sum = [];
if (huelle === 'desktop') {
  const d = await openDesktop({ format, ton: 'auto', zeit, reduced: true, scale }); const p = d.page; const vw = d.format.w; const tag = `d${format}-${zeit}${scale > 1 ? '-x' + scale : ''}`;
  console.log('tone shown:', await p.evaluate(() => document.documentElement.getAttribute('data-wa-ton') || 'dunkel'), 'viewport', vw, d.format.h);
  const step = async (name, fn) => { try { await fn(); await d.park(); await p.waitForTimeout(900); sum.push(await measure(p, `${tag}-${name}`, vw)); } catch (e) { console.log('!!', name, String(e).split('\n')[0].slice(0, 160)); } };
  const on = (x) => !nur.length || nur.includes(x);
  for (const w of ['start', 'heute', 'projekte', 'druck', 'material', 'wetter', 'archiv']) if (on(w)) await step(w, () => d.go(w));
  if (on('innen')) await step('innen', () => d.project());
  for (const b of ['einstellungen', 'hinweise', 'rolle', 'geraetForm', 'projekt', 'druck', 'geraet']) if (on('bogen-' + b)) { await step('bogen-' + b, () => d.sheet(b)); await d.closeSheet(); }
  if (on('suche')) { await step('suche', () => d.search('pla')); await d.closeSearch(); }
  if (on('toast')) await step('toast', () => d.toast());
  await d.close();
} else {
  const s = await session(); const a = await s.app({ ton: 'auto', zeit, reduced: true }); const p = a.page; const tag = `h-${zeit}`;
  console.log('tone shown:', await p.evaluate(() => document.documentElement.getAttribute('data-wa-ton') || 'dunkel'));
  const step = async (name, fn) => { try { await fn(); await p.waitForTimeout(1100); sum.push(await measure(p, `${tag}-${name}`, 390)); } catch (e) { console.log('!!', name, String(e).split('\n')[0].slice(0, 160)); } };
  for (const w of ['start', 'heute', 'projekte', 'druck', 'material', 'wetter', 'archiv']) await step(w, () => a.go('#/' + w));
  await step('innen', () => a.project());
  for (const b of ['menue', 'einstellungen', 'rolle', 'hinweise', 'suche']) { await step('bogen-' + b, () => a.sheet(b)); try { await a.closeSheet?.(); } catch {} await p.keyboard.press('Escape'); await p.waitForTimeout(500); }
  await a.close(); await s.close?.();
}
fs.writeFileSync(`${OUT}/summe-${huelle}-${zeit}-${format}.json`, JSON.stringify(sum, null, 1));
console.log('done');
