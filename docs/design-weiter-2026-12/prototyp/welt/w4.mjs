// welt-4 Tagwerk: the evening on the desktop Start (blue hour): before / after, the lanterns going on, the sheet.   node w4.mjs [format]
import fs from 'fs';
import { openDesktop } from '/home/user/3druckwerkbank-app/scripts/wasser/desktop-lib.mjs';
import { strip } from '/home/user/3druckwerkbank-app/scripts/wasser/lib.mjs';
import { einspielen, ausschnitt, box, B, R } from './gemein.mjs';
const [format = '2000'] = process.argv.slice(2);
const ZEIT = '2026-11-13T17:12:00+01:00';                       // sunset 16:18; the blue hour begins 50 minutes later
const T = { zeile: 'Ein Druck fertig, einer läuft noch bis 18:52.', zahlen: '9 g Filament · 22 min Druckzeit · 1 Aufgabe erledigt', fuss: 'Tagwerk' };
const d = await openDesktop({ format, zeit: ZEIT, wetter: 'klar', uhr: 'steht' });
const tag = `w4-start-abend-${format}`;
await d.go('start'); await d.page.waitForTimeout(1500);
await d.shot(`${B}/${tag}-vorher.png`);
await einspielen(d.page);
const cells = [];
for (const [i, [n, label]] of [[0, '17:08 · die blaue Stunde beginnt'], [1, 'Heute zuerst'], [3, 'eine nach der anderen'], [6, 'alle Laternen an, das Blatt wendet sich']].entries()) {
  await d.page.evaluate((n) => { document.documentElement.style.setProperty('--tw-zl', 0.01); window.Welt.laternen(n); }, n);
  if (n === 6) await d.page.evaluate((t) => window.Welt.blatt(t), T);
  await d.page.waitForTimeout(700); const f = `${R}/${tag}-l${i}.png`; await d.shot(f); cells.push({ file: f, label });
}
fs.copyFileSync(cells[3].file, `${B}/${tag}-nachher.png`);
await strip(cells, `${B}/${tag}-laternen.png`, { scale: .42, cols: 4, captionSize: 17, title: 'Der Abend: Die Laternen gehen nacheinander an, dann wird aus dem Spruch das Tagwerk' });
cells.forEach((c) => fs.rmSync(c.file));
const b = await box(d.page, '.feld-spruch');
if (b) { await ausschnitt(`${B}/${tag}-nachher.png`, `${R}/${tag}-blatt.png`, [b[0] - 30, b[1] - 20, b[2] + 60, b[3] + 40], 2.5); await ausschnitt(`${B}/${tag}-vorher.png`, `${R}/${tag}-blatt-vorher.png`, [b[0] - 30, b[1] - 20, b[2] + 60, b[3] + 40], 2.5); }
console.log('errors', d.errors); await d.close();
