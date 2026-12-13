// welt-1: the Druck island in five states of the workshop (world "druck", 2000 x 993, day): the whole island and the window close up
import fs from 'fs';
import { openDesktop } from '/home/user/3druckwerkbank-app/scripts/wasser/desktop-lib.mjs';
import { strip } from '/home/user/3druckwerkbank-app/scripts/wasser/lib.mjs';
import { einspielen, ausschnitt, inselBox, B, R } from './gemein.mjs';
const [zeit = 'tag'] = process.argv.slice(2);
const d = await openDesktop({ format: '2000', zeit, wetter: 'klar', uhr: 'steht' });
await d.go('druck'); await einspielen(d.page); await d.park();
const b = await inselBox(d.page, 'druck');
const Z = [
  ['Ruhe: kein Druck läuft', null],
  ['12 % · PLA Mat Indigo', { p: .12, farbe: '#2f4a8a', rest: 'noch 2 h 05' }],
  ['46 % · PETG Schwarz', { p: .46, farbe: '#1b1b1f', rest: 'noch 1 h 40' }],
  ['90 % · ASA Weiß', { p: .9, farbe: '#f2f2f0', rest: 'noch 9 min' }],
  ['fertig: wartet auf dich', { p: 1, farbe: '#f2f2f0', fertig: true }],
];
const ganz = [], nah = [];
for (const [i, [label, druck]] of Z.entries()) {
  await d.page.evaluate((z) => window.Welt.zeichen(z), { druck, ruhe: true, wind: .55, steht: true }); await d.page.waitForTimeout(450);
  const f = `${R}/w1z-voll.png`; await d.page.screenshot({ path: f });
  const g = `${R}/w1z-g${i}.png`, n = `${R}/w1z-n${i}.png`;
  await ausschnitt(f, g, [b[0] + b[2] * .04, b[1] - 92, b[2] * .92, b[3] * .82 + 92], 1); ganz.push({ file: g, label });
  await ausschnitt(f, n, [b[0] + b[2] * .305, b[1] + b[3] * .04, b[2] * .215, b[3] * .3], 4.2); nah.push({ file: n, label });
}
await strip(ganz, `${B}/w1-zustaende-${zeit}.png`, { scale: .9, cols: 5, captionSize: 17, title: 'Die Druck-Insel zeigt den Drucker: Licht und warme Luft, solange er läuft; der Pegel im Namensglas; ein Hängeschild, wenn es etwas zu sagen gibt' });
await strip(nah, `${B}/w1-werkstueck-${zeit}.png`, { scale: 1, cols: 5, captionSize: 17, title: 'Im Fenster wächst das Werkstück in der Farbe der Rolle. Das Bett fährt nach unten, wie beim X1C. Die Spule am Haken trägt dieselbe Farbe.' });
[...ganz, ...nah].forEach((c) => fs.rmSync(c.file)); fs.rmSync(`${R}/w1z-voll.png`);
console.log('errors', d.errors); await d.close();
