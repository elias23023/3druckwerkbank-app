// welt-1 on the phone (390 x 844): Start with the card "Läuft gerade", before / after.   node w1-handy.mjs <zeit>
import { session } from '/home/user/3druckwerkbank-app/scripts/wasser/lib.mjs';
import { einspielen, B } from './gemein.mjs';
const [zeit = 'tag'] = process.argv.slice(2);
const s = await session(); const a = await s.app({ zeit, wetter: 'klar', scale: 2 });
await a.go('#/start', 1200);
const roll = () => a.page.evaluate(() => { const m = document.querySelector('.m-main'); const k = [...document.querySelectorAll('.m-card')].find((c) => /Läuft gerade/.test(c.textContent)); if (m && k) m.scrollTop = Math.max(0, k.offsetTop - 250); });
await roll(); await a.page.waitForTimeout(500); await a.shot(`${B}/w1-handy-start-${zeit}-vorher.png`);
await einspielen(a.page);
const ok = await a.page.evaluate((n) => window.Welt.zeichenMobil({ nacht: n }), zeit === 'nacht'); await roll(); await a.page.waitForTimeout(600);
await a.shot(`${B}/w1-handy-start-${zeit}-nachher.png`); console.log('row', ok, 'errors', a.errors);
await a.close(); await s.close();
