// Pictures of the buttons and tab bars (3.12., the owner: "mehr Glas bei den Knöpfen ... bei den Reitern als Blase"):
// the same spots on the phone and on the desktop, by day and by night, for one look.
//   node scripts/wasser/glas-bilder.mjs <out-folder> [--look auto|<folder>] [--nur handy|desktop] [--zeiten tag,nacht]
// Needs the app (WASSER_APP or :4173). Writes <out>/<handy|desktop>-<zeit>-<spot>.png
import path from 'path';
import { session, args, abs, mkdir, lookArg, sayLook, fail } from './lib.mjs';
import { openDesktop } from './desktop-lib.mjs';
const a = args({ look: 'auto', nur: '', zeiten: 'tag,nacht' }, {});
if (a._.length !== 1) fail('usage: node scripts/wasser/glas-bilder.mjs <out-folder> [--look auto|<folder>] [--nur handy|desktop]', 1);
const out = mkdir(abs(a._[0])); const look = lookArg(a.look);
const zeiten = a.zeiten.split(',');
if (a.nur !== 'desktop') {
  const s = await session();
  for (const zeit of zeiten) {
    const d = await s.app({ look, zeit, wetter: 'klar' }); sayLook(d); const p = d.page;
    const snap = async (name) => { await p.waitForTimeout(900); await d.shot(path.join(out, `handy-${zeit}-${name}.png`)); };
    await d.go('#/start', 1200); await snap('start');
    await d.project(); await p.locator('.m-main').evaluate((e) => { e.scrollTop = 0; }); await snap('projekt');
    await d.go('#/wetter', 1500); await p.locator('.m-main').evaluate((e) => { const t = e.querySelector('.tabs'); if (t) e.scrollTop = Math.max(0, t.offsetTop - 300); }); await snap('wetter');
    // the tab bar of the weather: tap the second tab, picture during the flow and after
    const t2 = p.locator('.m-main .tabs > button').nth(1);
    if (await t2.count()) { await t2.click(); await p.waitForTimeout(120); await d.shot(path.join(out, `handy-${zeit}-wetter-fluss.png`)); await snap('wetter-2'); }
    await d.go('#/material', 1200); await snap('material');
    await d.sheet('einstellungen'); await snap('einstellungen'); await d.closeSheet();
    await d.close();
  }
  await s.close();
}
if (a.nur !== 'handy') {
  for (const zeit of zeiten) {
    const d = await openDesktop({ look, zeit, wetter: 'klar' }); sayLook(d); const p = d.page;
    for (const w of ['heute', 'innen', 'druck', 'material', 'wetter']) { await d.welt(w); await d.shot(path.join(out, `desktop-${zeit}-${w}.png`)); }
    // a tab bar in a panel: the second tab, during the flow and after
    const t2 = p.locator('.panel .tabs > button').nth(1);
    if (await t2.count()) { await t2.click(); await p.waitForTimeout(120); await p.screenshot({ path: path.join(out, `desktop-${zeit}-wetter-fluss.png`) }); await p.waitForTimeout(900); await p.screenshot({ path: path.join(out, `desktop-${zeit}-wetter-2.png`) }); }
    await d.close();
  }
}
console.log('Bilder in ' + out);
