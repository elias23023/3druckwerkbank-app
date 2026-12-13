// welt-3 Schicht für Schicht: the project islands of the desktop carousel, before / after.   node w3.mjs <zeit> <format>
import { openDesktop } from '/home/user/3druckwerkbank-app/scripts/wasser/desktop-lib.mjs';
import { einspielen, ausschnitt, B, R } from './gemein.mjs';
const [zeit = 'tag', format = '2000', welt = 'projekte'] = process.argv.slice(2);
// progress and the colour of the roll the project needs (demo data: ASA Weiß, PETG Schwarz, PLA Mat Indigo, ASA Weiß, none)
const STAND = { 'Sensorhalter Garten': [.68, '#f2f2f0'], 'Bewässerungsclip': [.80, '#1b1b1f'], 'Werkzeug-Organizer': [.30, '#2f4a8a'], 'ESP32-Wettergehäuse': [.20, '#f2f2f0'], 'Zahnrad Mixer': [.05, '#d9cdb0'] };
const d = await openDesktop({ format, zeit, wetter: 'klar', uhr: 'steht' });
const tag = `w3-${welt}-${zeit}-${format}`;
if (welt === 'innen') await d.project(); else await d.go(welt);
await d.shot(`${B}/${tag}-vorher.png`);
await einspielen(d.page);
const n = await d.page.evaluate((s) => window.Welt.schichten(s, { laeuft: ['Bewässerungsclip'] }), STAND);
await d.page.waitForTimeout(500);
await d.shot(`${B}/${tag}-nachher.png`);
console.log('islands', n, 'errors', d.errors);
await ausschnitt(`${B}/${tag}-nachher.png`, `${R}/${tag}-mitte.png`, [format === '2000' ? 640 : 600, 180, 720, 480], 1.6);
await ausschnitt(`${B}/${tag}-nachher.png`, `${R}/${tag}-links.png`, [100, 280, 560, 400], 2);
await ausschnitt(`${B}/${tag}-nachher.png`, `${R}/${tag}-rechts.png`, [1340, 280, 560, 400], 2);
// one island growing: the open project at four states of its progress (same crop)
if (welt === 'innen') {
  const { strip } = await import('/home/user/3druckwerkbank-app/scripts/wasser/lib.mjs'); const fs = await import('fs');
  const b = await d.page.evaluate(() => { const i = [...document.querySelectorAll('.island')].find((x) => x.getAttribute('aria-label') === 'Sensorhalter Garten'); const r = i.querySelector('.island__body').getBoundingClientRect(); return [r.left, r.top, r.width, r.height]; });
  const cells = [];
  for (const [i, [p, label]] of [[.05, 'Idee · 5 %'], [.30, 'Konstruktion · 30 %'], [.68, 'Druck · 68 %'], [1, 'Abgeschlossen · 100 %']].entries()) {
    await d.page.evaluate((p) => window.Welt.schichten({ 'Sensorhalter Garten': [p, '#f2f2f0'] }), p); await d.page.waitForTimeout(450);
    const f = `${R}/${tag}-w-voll.png`; await d.page.screenshot({ path: f }); const c = `${R}/${tag}-w${i}.png`; await ausschnitt(f, c, [b[0] - 24, b[1] - 24, b[2] + 48, b[3] + 40], 1); cells.push({ file: c, label }); }
  await strip(cells, `${B}/w3-wachsen-${zeit}.png`, { scale: 1, cols: 4, captionSize: 18, title: 'Eine Projekt-Insel wächst mit dem Projekt: unten fertig, oben noch Rohdruck in der Farbe der Rolle (hier ASA Weiß)' });
  cells.forEach((c) => fs.rmSync(c.file)); fs.rmSync(`${R}/${tag}-w-voll.png`);
}
await d.close();
