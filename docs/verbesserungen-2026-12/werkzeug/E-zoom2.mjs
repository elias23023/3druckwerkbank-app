// direct measure: box of a panel heading and of the left column in DEVICE pixels at several zoom steps (Heute), and the owner's screen
import { pw, wetterRoute, zeitOf } from '/home/user/3druckwerkbank-app/scripts/wasser/lib.mjs';
const b = await pw.chromium.launch();
const run = async (W, H, Z, label) => {
  const c = await b.newContext({ serviceWorkers: 'block', viewport: { width: W, height: H }, deviceScaleFactor: Z, locale: 'de-AT', timezoneId: 'Europe/Vienna', reducedMotion: 'reduce' });
  const p = await c.newPage(); const t0 = zeitOf('tag'); await p.clock.setFixedTime(new Date(t0)); await wetterRoute(p, 'klar', t0);
  await p.goto('http://localhost:4173/#/heute', { waitUntil: 'networkidle' }); await p.waitForTimeout(1500);
  const m = await p.evaluate((Z) => { const h3 = [...document.querySelectorAll('.panel h3')].find((e) => e.textContent === 'Aktive Drucke'); const r = h3.getBoundingClientRect(); const col = h3.closest('.panel').getBoundingClientRect(); const row = document.querySelector('.panel .item--click b, .panel .item b'); const rr = row?.getBoundingClientRect(); const dock = document.querySelector('.dock span').getBoundingClientRect(); const tb = document.querySelector('.topbar .brand b').getBoundingClientRect();
    return { ui: getComputedStyle(document.documentElement).getPropertyValue('--ui-scale'), h3_h: +(r.height * Z).toFixed(1), h3_w: +(r.width * Z).toFixed(1), panel_w: +(col.width * Z).toFixed(0), row_h: rr ? +(rr.height * Z).toFixed(1) : null, dock_h: +(dock.height * Z).toFixed(1), brand_h: +(tb.height * Z).toFixed(1) }; }, Z);
  console.log(`${label.padEnd(26)} ${W}x${H} @${Z}: ui-scale ${m.ui}  | heading "Aktive Drucke" ${m.h3_w} x ${m.h3_h} device px | panel width ${m.panel_w} | dock label height ${m.dock_h} | brand height ${m.brand_h}`);
  await c.close();
};
for (const Z of [1, 1.1, 1.25, 1.5, 1.75, 2]) await run(Math.round(1920 / Z), Math.round(1080 / Z), Z, `1920x1080 zoom ${Math.round(Z * 100)} %`);
await run(2000, 993, 1, 'owner 2000x993 100 %');
for (const Z of [1.1, 1.25, 1.5]) await run(Math.round(2000 / Z), Math.round(993 / Z), Z, `2000x993 zoom ${Math.round(Z * 100)} %`);
await b.close();
