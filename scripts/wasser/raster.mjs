#!/usr/bin/env node
// One rule for a field: do all worlds stand on the same grid? (the numbers: src/ui/spalten.ts)
//   WASSER_APP=<build> node scripts/wasser/raster.mjs [--nur druck,wetter] [--format 1920]
// Per world, at 1920 x 1080 and 2000 x 993: edges of the side columns, middle and bottom line of the main field, the lowest line of each
// column, fields that roll, and how much of the text is small (under 13 px). "-" = measured, not held to the lines.
// Exit code 1 when a line is missed or a field rolls.
import { openDesktop, FORMATE } from './desktop-lib.mjs';
const arg = (n) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : ''; };
const welten = (arg('nur') || 'heute,innen,druck,material,wetter,archiv').split(','), formate = arg('format') ? [arg('format')] : Object.keys(FORMATE);
const RAND = 3.2, SPALTE = 22, MITTE = 50, TOLERANZ = 3;   // per cent of the width; px
// the lowest line of the fields of a world, per cent of the height from below. These worlds are held to the rule; the others (their fields are as long as their content, or the main field stands
// beside its island) are measured and named only.
const UNTEN = { innen: 10.5, druck: 10.5, wetter: 10.5 };
let schlecht = 0;
for (const format of formate) {
  const d = await openDesktop({ format, ton: 'klar', zeit: 'tag', reduced: true }), { w, h } = d.format;
  console.log(`\n${w} x ${h}   (px; "+" = further right or lower than the rule)`);
  for (const welt of welten) {
    await d.welt(welt); await d.page.waitForTimeout(1500);
    const m = await d.page.evaluate(() => {
      const box = (e) => { const r = e.getBoundingClientRect(); return { l: r.left, r: r.right, u: r.bottom, b: r.width }; }, sieht = (e) => e.getClientRects().length > 0;
      const spalte = (seite) => { const p = [...document.querySelectorAll(`.ui .panel-col--${seite} > .panel`)].filter(sieht).map(box); return p.length ? { l: Math.min(...p.map((x) => x.l)), r: Math.max(...p.map((x) => x.r)), u: Math.max(...p.map((x) => x.u)), n: p.length } : null; };
      const haupt = [...document.querySelectorAll('.ui .panel--haupt')].filter(sieht).map(box)[0] ?? null;
      const rollt = [...document.querySelectorAll('.ui .panel__body')].filter((e) => sieht(e) && e.scrollHeight - e.clientHeight > 2).map((e) => `${e.closest('.panel')?.querySelector('h2, h3')?.textContent ?? '?'} ${e.scrollHeight}/${e.clientHeight}`);
      let klein = 0, alles = 0; const lauf = document.createTreeWalker(document.querySelector('.ui'), NodeFilter.SHOW_TEXT);
      while (lauf.nextNode()) { const t = lauf.currentNode, e = t.parentElement, n = t.data.trim().length; if (!n || !e.closest('.panel') || !sieht(e)) continue; alles += n; if (parseFloat(getComputedStyle(e).fontSize) < 12.95) klein += n; }
      return { links: spalte('left'), rechts: spalte('right'), haupt, rollt, felder: document.querySelectorAll('.ui .panel').length, klein: alles ? Math.round(klein / alles * 100) : 0 };
    });
    const px = (p, von) => von * p / 100, fehler = [], zeig = (n, ist, soll, streng = UNTEN[welt] !== undefined) => { const a = Math.round(ist - soll); if (streng && Math.abs(a) > TOLERANZ) fehler.push(n); return `${n} ${a > 0 ? '+' : ''}${a}`; };
    const teile = [];
    if (m.links) teile.push(zeig('links', m.links.l, px(RAND, w)), zeig('Breite links', m.links.r - m.links.l, px(SPALTE, w)));
    if (m.rechts) teile.push(zeig('rechts', m.rechts.r, w - px(RAND, w)), zeig('Breite rechts', m.rechts.r - m.rechts.l, px(SPALTE, w)));
    if (m.haupt) teile.push(zeig('Mitte', (m.haupt.l + m.haupt.r) / 2, px(MITTE, w)));
    const soll = UNTEN[welt], linie = h - px(soll ?? 10.5, h);
    for (const [n, x] of [['unten links', m.links], ['unten Mitte', m.haupt], ['unten rechts', m.rechts]]) if (x) teile.push(zeig(n, x.u, linie));
    if (m.rollt.length) fehler.push('rollt');
    if (fehler.length) schlecht++;
    console.log(`${fehler.length ? 'FEHLT' : UNTEN[welt] === undefined ? '-    ' : 'ok   '} ${welt.padEnd(9)} ${m.felder} Felder, ${m.klein} % kleine Schrift | ${teile.join(', ')}${m.rollt.length ? ' | rollt: ' + m.rollt.join('; ') : ''}`);
  }
  await d.close();
}
process.exit(schlecht ? 1 : 0);
