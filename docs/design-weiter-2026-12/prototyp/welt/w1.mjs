// welt-1 Lebenszeichen: before / after on the real app (desktop)
//   node w1.mjs <zeit> <format> <welt>     e.g.  node w1.mjs tag 2000 start
import { openDesktop } from '/home/user/3druckwerkbank-app/scripts/wasser/desktop-lib.mjs';
import { einspielen, ausschnitt, inselBox, B, R } from './gemein.mjs';
const [zeit = 'tag', format = '2000', welt = 'start', wetter = 'klar'] = process.argv.slice(2);
const d = await openDesktop({ format, zeit, wetter, uhr: 'steht' });
const tag = `w1-${welt}-${zeit}-${format}`;
await d.go(welt);
await d.shot(`${B}/${tag}-vorher.png`);
await einspielen(d.page);
const Z = { druck: { p: .46, farbe: '#1b1b1f', rest: 'noch 1 h 40' }, trockner: true, knapp: 'ABS Grau', wind: .55, steht: true };
await d.page.evaluate((z) => window.Welt.zeichen(z), Z);
if (welt !== 'start') await d.page.evaluate(() => { window.Welt.status('druck', 'druckt · 46 %'); window.Welt.status('material', 'ABS Grau fast leer', '#ffb547'); });
await d.page.waitForTimeout(400);
await d.shot(`${B}/${tag}-nachher.png`);
for (const n of ['druck', 'material']) { const b = await inselBox(d.page, n); if (b && b[2] > 200) { const pad = 30; const bx = [Math.max(0, b[0] - pad), Math.max(0, b[1] - pad - 60), b[2] + 2 * pad, b[3] + 2 * pad + 60]; await ausschnitt(`${B}/${tag}-nachher.png`, `${R}/${tag}-${n}-nah.png`, bx, 2); await ausschnitt(`${B}/${tag}-vorher.png`, `${R}/${tag}-${n}-nah-vorher.png`, bx, 2); } }
console.log('errors', d.errors);
await d.close();
