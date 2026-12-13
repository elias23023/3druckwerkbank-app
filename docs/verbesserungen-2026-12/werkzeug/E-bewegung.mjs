// prefers-reduced-motion: what still moves? Desktop and phone, the clock runs.
// Counts: running CSS/Web animations (endless ones by name), playing films, frames asked per second (requestAnimationFrame),
// and the share of pixels that change between two pictures 1 s apart (whole page, and without the clock of the island).
import fs from 'fs';
import { pw, wetterRoute, zeitOf, sharp } from '/home/user/3druckwerkbank-app/scripts/wasser/lib.mjs';
const OUT = '/tmp/claude-0/s/990294732738/scratchpad/audit/E';
const b = await pw.chromium.launch(); const res = [];
const diffShare = async (A, B) => { const a = await sharp(A).removeAlpha().raw().toBuffer({ resolveWithObject: true }), c = await sharp(B).removeAlpha().raw().toBuffer(); let n = 0; const tot = a.info.width * a.info.height; let x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1; for (let i = 0; i < tot; i++) { const k = i * 3; if (Math.max(Math.abs(a.data[k] - c[k]), Math.abs(a.data[k + 1] - c[k + 1]), Math.abs(a.data[k + 2] - c[k + 2])) > 12) { n++; const x = i % a.info.width, y = (i - x) / a.info.width; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; } } return { share: +(100 * n / tot).toFixed(3), px: n, box: n ? [x0, y0, x1, y1] : null }; };
async function run(kind, reduced, pages) {
  const vp = kind === 'desktop' ? { width: 1920, height: 1080 } : { width: 390, height: 844 };
  const c = await b.newContext({ serviceWorkers: 'block', viewport: vp, deviceScaleFactor: 1, locale: 'de-AT', timezoneId: 'Europe/Vienna', reducedMotion: reduced ? 'reduce' : 'no-preference', ...(kind === 'handy' ? { isMobile: true, hasTouch: true } : {}) });
  const t0 = zeitOf('tag');
  await c.addInitScript((t) => { const R = Date, off = t - R.now(); class D extends R { constructor(...a) { if (a.length) super(...a); else super(R.now() + off); } static now() { return R.now() + off; } } window.Date = D; window.__raf = 0; const r = window.requestAnimationFrame.bind(window); window.requestAnimationFrame = (f) => { window.__raf++; return r(f); }; }, t0);
  const p = await c.newPage(); await wetterRoute(p, 'klar', t0);
  await p.goto('http://localhost:4173/#/start', { waitUntil: 'networkidle' }); await p.waitForTimeout(1500);
  for (const h of pages) {
    await p.evaluate((x) => { location.hash = '#/' + x; }, h); await p.waitForTimeout(2600);
    await p.mouse.move(5, vp.height - 5);
    const raf0 = await p.evaluate(() => window.__raf); const s1 = await p.screenshot(); await p.waitForTimeout(1000); const s2 = await p.screenshot(); const raf1 = await p.evaluate(() => window.__raf);
    const m = await p.evaluate(() => {
      const an = document.getAnimations().filter((a) => a.playState === 'running');
      const endless = an.filter((a) => a.effect?.getTiming().iterations === Infinity);
      const names = {}; for (const a of endless) { const t = a.effect.target; const vis = t && t.getClientRects && t.getClientRects().length > 0; const n = (a.animationName || 'waapi') + (vis ? '' : ' (unsichtbar)'); names[n] = (names[n] || 0) + 1; }
      const vids = [...document.querySelectorAll('video')].map((v) => ({ playing: !v.paused && !v.ended, shown: v.getClientRects().length > 0 && getComputedStyle(v).display !== 'none' && getComputedStyle(v).visibility !== 'hidden' && parseFloat(getComputedStyle(v).opacity) > 0, src: (v.currentSrc || '').split('/').pop().split('?')[0] }));
      return { motion: document.documentElement.dataset.motion, running: an.length, endless: endless.length, names, vids, canvases: document.querySelectorAll('canvas').length };
    });
    const d = await diffShare(s1, s2);
    const row = { kind, reduced, page: h, ...m, rafPerSec: raf1 - raf0, changedShare: d.share, changedPx: d.px, box: d.box };
    res.push(row);
    console.log(`${kind} ${reduced ? 'REDUCED' : 'normal '} ${h.padEnd(9)} data-motion=${m.motion} | animations running ${m.running}, endless ${m.endless} ${JSON.stringify(m.names)} | films ${JSON.stringify(m.vids)} | rAF/s ${row.rafPerSec} | pixels changed in 1 s: ${d.share} % (${d.px}) box ${JSON.stringify(d.box)}`);
    if (reduced && d.px > 0) { fs.writeFileSync(`${OUT}/bewegung-${kind}-${h}-a.png`, s1); fs.writeFileSync(`${OUT}/bewegung-${kind}-${h}-b.png`, s2); }
  }
  await c.close();
}
await run('desktop', true, ['start', 'heute', 'projekte', 'wetter']);
await run('desktop', false, ['start', 'heute']);
await run('handy', true, ['start', 'heute', 'druck', 'wetter']);
await run('handy', false, ['start']);
fs.writeFileSync(`${OUT}/bewegung.json`, JSON.stringify(res, null, 1));
await b.close();
