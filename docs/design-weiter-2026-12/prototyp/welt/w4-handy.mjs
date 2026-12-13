// welt-4 on the phone (390 x 844): the day card in the evening, the quote turned into the day's work.   node w4-handy.mjs
import { session } from '/home/user/3druckwerkbank-app/scripts/wasser/lib.mjs';
import { einspielen, B } from './gemein.mjs';
const ZEIT = '2026-11-13T17:12:00+01:00';
const T = { zeile: 'Ein Druck fertig, einer läuft noch bis 18:52.', zahlen: '9 g Filament · 22 min Druckzeit · 1 Aufgabe erledigt', fuss: 'Tagwerk' };
const s = await session(); const a = await s.app({ zeit: ZEIT, wetter: 'klar', scale: 2 });
await a.go('#/start', 1400); await a.shot(`${B}/w4-handy-start-abend-vorher.png`);
await einspielen(a.page);
const ok = await a.page.evaluate((t) => window.Welt.blatt(t), T); await a.page.waitForTimeout(500);
await a.shot(`${B}/w4-handy-start-abend-nachher.png`); console.log('sheet', ok, 'errors', a.errors);
await a.close(); await s.close();
