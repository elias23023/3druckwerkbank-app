// welt-2 Böen: stills on the real app (desktop 2000 x 993): as built, calm, a gust at its height; and the sock as an instrument
//   node w2.mjs <zeit> <welt>
import fs from 'fs';
import { openDesktop } from '/home/user/3druckwerkbank-app/scripts/wasser/desktop-lib.mjs';
import { strip } from '/home/user/3druckwerkbank-app/scripts/wasser/lib.mjs';
import { einspielen, ausschnitt, inselBox, B, R } from './gemein.mjs';
const [zeit = 'tag', welt = 'wetter'] = process.argv.slice(2);
const d = await openDesktop({ format: '2000', zeit, wetter: 'klar', uhr: 'steht' });
const tag = `w2-${welt}-${zeit}`;
await d.go(welt); await d.shot(`${B}/${tag}-vorher.png`);
await einspielen(d.page);
await d.page.evaluate(() => { const W = window.Welt; W.zeichen({ druck: { p: .46, farbe: '#1b1b1f', rest: 'noch 1 h 40' }, trockner: true, schilder: false }); W.sack({ kmh: 11, boe: 26 }); W.boeBereit(); W.schlaf(); });
await d.page.waitForTimeout(2600);
await d.shot(`${B}/${tag}-ruhe.png`);
await d.park();
await d.page.evaluate(() => window.Welt.boe({ kraft: .8, zeitlupe: 3 }));
await d.page.waitForTimeout(2050 * 3); await d.page.screenshot({ path: `${B}/${tag}-boe.png` });
await d.page.waitForTimeout(6000 * 3);
// the sock as an instrument: four winds, the same crop
const b = await inselBox(d.page, 'wetter');
if (b && b[2] > 300) {
  const cells = [];
  for (const [i, [kmh, von, label]] of [[2, 'west', 'Windstille · 2 km/h'], [11, 'west', '11 km/h aus West'], [26, 'west', '26 km/h aus West'], [45, 'ost', 'Sturm · 45 km/h aus Ost']].entries()) {
    await d.page.evaluate(([kmh, von]) => window.Welt.sack({ kmh, von }), [kmh, von]); await d.page.waitForTimeout(500);
    const f = `${R}/${tag}-sack-voll.png`; await d.page.screenshot({ path: f });
    const c = `${R}/${tag}-sack${i}.png`; await ausschnitt(f, c, [b[0] + b[2] * .52, b[1] + b[3] * .12, b[2] * .42, b[3] * .36], 2.2); cells.push({ file: c, label });
  }
  await strip(cells, `${B}/${tag}-windsack.png`, { scale: 1, cols: 4, captionSize: 17, title: 'Der Windsack der Wetter-Insel zeigt den echten Wind' });
  cells.forEach((c) => fs.rmSync(c.file)); fs.rmSync(`${R}/${tag}-sack-voll.png`);
}
console.log('errors', d.errors);
await d.close();
