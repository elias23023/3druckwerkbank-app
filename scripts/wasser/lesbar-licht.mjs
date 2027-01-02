/**
 * Can the light tone be read in every light? lesbar.mjs measures one noon in autumn; the glass of the light tone is thin, so what
 * lies behind a pane decides. This goes through ten lights and weathers (dawn, sunrise, morning, noon, golden hour, sunset,
 * overcast, rain, fog, snow) in four seasons and measures every text of four pages.
 *
 *   WASSER_APP=http://localhost:4173 node scripts/wasser/lesbar-licht.mjs <desktop|handy> <winter,fruehling,sommer,herbst> [out.json]
 *   NUR=daemmerung,golden   only these lights        BILDER=<folder>   a picture of every page        TON=dunkel   the dark tone
 *
 * Against a build. All forty lights of one shell take about eight minutes; two runs with two seasons each may run side by side.
 * Exit 1 when a text falls below what lesbar.mjs asks for (4.5 to 1; large letters 3 to 1).
 */
import { pw, openApp } from './lib.mjs';
import { openDesktop } from './desktop-lib.mjs';
import { lesen } from './lesbar-lib.mjs';
import fs from 'node:fs';
const [huelle, jz, out] = process.argv.slice(2); const handy = huelle === 'handy'; const TON = process.env.TON || 'klar';
const TAG = { winter: '2026-01-15', fruehling: '2026-04-15', sommer: '2026-07-15', herbst: '2026-11-13' }; const OFF = { winter: '+01:00', fruehling: '+02:00', sommer: '+02:00', herbst: '+01:00' };
// (the made-up weather always has sunrise 06:57 and sunset 16:18 local: the hours below name the looks)
const LICHT = [['daemmerung', '06:20', 'klar'], ['sonnenaufgang', '07:10', 'klar'], ['morgen', '08:40', 'klar'], ['mittag', '12:40', 'klar'], ['golden', '15:50', 'klar'], ['sonnenuntergang', '16:35', 'klar'], ['bedeckt', '12:40', 'bedeckt'], ['regen', '12:40', 'regen'], ['nebel', '12:40', 'nebel'], ['schnee', '12:40', 'schnee']];
const ORTE = process.env.ORTE ? process.env.ORTE.split(',') : handy ? ['start', 'heute', 'wetter', 'druck', 'mehr'] : ['start', 'heute', 'wetter', 'druck', 'innen', 'material'];
const IM_BILD = /inseluhr|island__tafel|\bmi\b|mi-(einheit|wort|zahl|strich)|tk-day/;
const b = await pw.chromium.launch(); const res = [];
for (const s of jz.split(',')) for (const [name, uhr, wetter] of LICHT.filter((l) => !process.env.NUR || process.env.NUR.split(',').includes(l[0]))) {
  const zeit = `${TAG[s]}T${uhr}:00${OFF[s]}`; let h;
  try {
    h = handy ? await openApp(b, 'chromium', { ton: TON, zeit, wetter, reduced: true, scale: 1 }) : await openDesktop({ browser: b, format: '2000', ton: TON, zeit, wetter, uhr: 'steht', reduced: true });
    const { page } = h; const look = await page.evaluate(() => { const e = document.querySelector('.stage, .m-shell'); return [e?.dataset.look, e?.dataset.season, e?.dataset.night, document.documentElement.dataset.waTon].join('/'); });
    let schwach = 99; const mangel = [];
    for (const ort of ORTE) {
      await h.closeSheet(); if (ort === 'innen') await h.project(); else await h.go(handy ? `#/${ort}` : ort, 900); if (!handy) await h.park(); await page.waitForTimeout(400);
      for (const t of await lesen(page)) { if (t.grund === null || t.gesperrt || IM_BILD.test(t.wo)) continue; const soll = t.px >= 24 || (t.fett && t.px >= 18.6) || !/[\p{L}\p{N}]/u.test(t.text) ? 3 : 4.5; schwach = Math.min(schwach, t.grund); if (t.grund < soll - 0.03) mangel.push([ort, t.grund, soll, t.text.slice(0, 40), t.wo.slice(-90)]); }
      if (process.env.BILDER) await page.screenshot({ path: `${process.env.BILDER}/${huelle}-${s}-${name}-${ort}.png` });
    }
    res.push({ s, name, look, schwach, mangel }); console.log(`${mangel.length ? 'FAIL' : 'ok  '} ${huelle} ${s} ${name} [${look}] weakest ${schwach}${mangel.length ? '  ' + mangel.length + ' below' : ''}`);
    for (const m of mangel.slice(0, 6)) console.log('       ' + m.join(' · '));
  } catch (e) { console.log(`ERR  ${huelle} ${s} ${name}: ${String(e).split('\n')[0].slice(0, 200)}`); res.push({ s, name, err: String(e).slice(0, 200) }); }
  finally { await h?.close().catch(() => {}); }
}
await b.close(); if (out) fs.writeFileSync(out, JSON.stringify(res));
process.exit(res.some((r) => r.err || r.mangel?.length) ? 1 : 0);
