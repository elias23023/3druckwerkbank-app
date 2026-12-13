// welt-4: the sheet at four moments (same field, desktop Start, blue hour): the day's work, a finished project, the hundredth print, the first snow
import fs from 'fs';
import { openDesktop } from '/home/user/3druckwerkbank-app/scripts/wasser/desktop-lib.mjs';
import { strip } from '/home/user/3druckwerkbank-app/scripts/wasser/lib.mjs';
import { einspielen, ausschnitt, box, B, R } from './gemein.mjs';
const d = await openDesktop({ format: '2000', zeit: '2026-11-13T17:12:00+01:00', wetter: 'klar', uhr: 'steht' });
await d.go('start'); await d.page.waitForTimeout(1200); await einspielen(d.page); await d.park();
const S = [
  ['Jeden Abend: das Tagwerk', { marke: 'abend', zeile: 'Ein Druck fertig, einer läuft noch bis 18:52.', zahlen: '9 g Filament · 22 min Druckzeit · 1 Aufgabe erledigt', fuss: 'Tagwerk' }],
  ['Ein Projekt ist abgeschlossen', { marke: 'richtfest', zeile: 'Richtfest: Der Sensorhalter Garten ist fertig.', zahlen: '21 Tage · 3 Versionen · 4 Drucke · 105 g', fuss: 'Abgeschlossen' }],
  ['Der hundertste Druck (Beispielzahlen)', { marke: 'hundert', zeile: 'Das war dein hundertster Druck.', zahlen: '61 Stunden Druckzeit · 2,4 kg Filament · 7 Fehldrucke', fuss: 'Werkstatt' }],
  ['Der erste Schnee am Ort', { marke: 'schnee', zeile: 'Der erste Schnee in Weitra.', zahlen: 'Kalte Werkstatt: Druckbett vorheizen, erste Schicht langsamer.', fuss: 'Winter' }],
];
const cells = [];
for (const [i, [label, t]] of S.entries()) {
  await d.page.evaluate((t) => window.Welt.blatt({ ...t, marke: window.Welt.MARKEN[t.marke] }), t); await d.page.waitForTimeout(400);
  const b = await box(d.page, '.feld-spruch'); const f = `${R}/w4a-voll.png`; await d.page.screenshot({ path: f });
  const c = `${R}/w4a-${i}.png`; await ausschnitt(f, c, [b[0] - 22, b[1] - 16, b[2] + 44, 168], 1.7); cells.push({ file: c, label });
}
await strip(cells, `${B}/w4-augenblicke.png`, { scale: 1, cols: 4, captionSize: 17, title: 'Ein Blatt für jeden Augenblick: dieselbe Stelle, dieselbe Handschrift, kein Fenster, kein Konfetti' });
cells.forEach((c) => fs.rmSync(c.file)); fs.rmSync(`${R}/w4a-voll.png`);
console.log('errors', d.errors); await d.close();
