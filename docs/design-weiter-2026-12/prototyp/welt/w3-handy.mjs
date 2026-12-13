// welt-3 on the phone (390 x 844): the project list and an open project, before / after.   node w3-handy.mjs <zeit>
import { session } from '/home/user/3druckwerkbank-app/scripts/wasser/lib.mjs';
import { einspielen, B } from './gemein.mjs';
const [zeit = 'tag'] = process.argv.slice(2);
const STAND = { 'Sensorhalter Garten': [.68, '#f2f2f0'], 'Bewässerungsclip': [.80, '#1b1b1f'], 'Werkzeug-Organizer': [.30, '#2f4a8a'], 'ESP32-Wettergehäuse': [.20, '#f2f2f0'], 'Zahnrad Mixer': [.05, '#d9cdb0'] };
const s = await session(); const a = await s.app({ zeit, wetter: 'klar', scale: 2 });
await a.go('#/projekte', 1200); await a.shot(`${B}/w3-handy-liste-${zeit}-vorher.png`);
await einspielen(a.page);
let n = await a.page.evaluate((st) => window.Welt.schichtenMobil(st, { laeuft: ['Bewässerungsclip'] }), STAND); await a.page.waitForTimeout(400);
await a.shot(`${B}/w3-handy-liste-${zeit}-nachher.png`); console.log('rows', n);
await a.project(); await a.page.waitForTimeout(600); await a.shot(`${B}/w3-handy-projekt-${zeit}-vorher.png`);
n = await a.page.evaluate((st) => window.Welt.schichtenMobil(st, {}), STAND); await a.page.waitForTimeout(400);
await a.shot(`${B}/w3-handy-projekt-${zeit}-nachher.png`); console.log('open', n, 'errors', a.errors);
await a.close(); await s.close();
