/**
 * The album of finished pieces, the year in January and the end of a sheet, in a real browser (Runde 5: optik-02, optik-08, jahreswechsel-1, handy-11).
 *   WASSER_APP=<build> node scripts/wasser/album.mjs [--bilder <folder>]
 */
import fs from 'node:fs';
import { pw, openApp } from './lib.mjs';
import { openDesktop } from './desktop-lib.mjs';
const app = process.env.WASSER_APP || 'http://localhost:4173', i = process.argv.indexOf('--bilder'), ordner = i > 0 ? process.argv[i + 1] : '';
if (ordner) fs.mkdirSync(ordner, { recursive: true });
let bad = 0, n = 0; const sag = (ok, text, mehr = '') => { n++; if (!ok) bad++; console.log(`${ok ? 'OK  ' : 'FAIL'} ${text}${mehr === '' ? '' : ` · ${mehr}`}`); };
const b = await pw.chromium.launch(), JAN = '2027-01-08T12:40:00+01:00', basis = { look: 'auto', ton: 'klar', wetter: 'klar', reduced: true, app };
const hoehe = (p) => p.evaluate(() => Math.round(document.querySelector('.sheet').getBoundingClientRect().height));
const bild = async (p, name) => { if (ordner) await p.screenshot({ path: `${ordner}/${name}.png` }); };
const kante = (p) => p.evaluate(() => { const s = document.querySelector('.sheet__body'); return s.scrollWidth - s.clientWidth; });

for (const format of ['1920', '2000']) {
  const h = await openDesktop({ ...basis, browser: b, format, zeit: JAN, uhr: 'steht' }), p = h.page, feld = p.locator('.jahresfeld-panel');
  await h.go('archiv'); await p.waitForTimeout(600);
  sag(/Dein Jahr 2026/.test(await feld.innerText()), `${format}: in January the field still speaks of the finished year`);
  sag(/2027 beginnt mit/.test(await feld.innerText()), `${format}: the new year stands below it with the project closest to being done`);
  sag(await p.evaluate(() => { const f = document.querySelector('.jahresfeld-panel').getBoundingClientRect(), w = document.querySelector('.panel--werkschau').getBoundingClientRect(); return f.bottom <= w.top; }), `${format}: the field ends above the shelf`);
  sag(await p.evaluate(() => [...document.querySelectorAll('.panel__body')].every((e) => e.scrollHeight - e.clientHeight <= 1)), `${format}: nothing rolls inside a field`);
  sag(await p.locator('.jahrgang__punkt, .jahrgang [data-i], .jahrgang i').count() > 0, `${format}: the pieces in sight have their dots in January too`);
  await bild(p, `archiv-januar-${format}`);
  await feld.locator('.jahresfeld__zeile').first().click(); await p.waitForSelector('.sheet'); await p.waitForTimeout(500);
  sag(/2026/.test(await p.locator('.sheet').innerText()), `${format}: it opens the book of that year`);
  // (8 January: the days of looking back ended on the 6th, the start page announces nothing, so the book notes nothing: merktBild, src/lib/startsatz.ts)
  sag(await p.evaluate(() => localStorage.getItem('3druckwerkbank:jahresbild')) === null, `${format}: after the days of looking back the book notes no seen picture`);
  await p.locator('.sheet').getByRole('button', { name: 'Statistik' }).click(); await p.waitForTimeout(300); await bild(p, `statistik-${format}`);
  await h.closeSheet(); await feld.locator('.jahresfeld__leise').click(); await p.waitForSelector('.sheet'); await p.waitForTimeout(400);
  await p.locator('.sheet').getByRole('button', { name: 'Statistik' }).click(); await p.waitForTimeout(300);
  sag(/letztes Jahr um diese Zeit/.test(await p.locator('.sheet').innerText()) && await p.locator('.jahrbuch__damals').count() > 12, `${format}: the running year stands against the last one`);
  await bild(p, `statistik-neu-${format}`); await h.closeSheet();

  await p.locator('.panel--werkschau .werk').first().click(); await p.waitForSelector('.album'); await p.waitForTimeout(500);
  const eins = await p.locator('.album h2, .album__name').first().innerText(), hoch = await hoehe(p), offen = () => p.evaluate(() => document.querySelector('.werk--offen')?.textContent ?? '');
  sag((await offen()).includes(eins), `${format}: the shelf shows whose page is open`, eins);
  const weiter = p.locator('.album__pfeil:not(:disabled)').first(); await weiter.click(); await p.waitForTimeout(500);
  const zwei = await p.locator('.album h2, .album__name').first().innerText();
  sag(zwei !== eins && (await offen()).includes(zwei), `${format}: the arrow turns the page and the shelf walks along`, zwei);
  sag(await hoehe(p) >= hoch, `${format}: the sheet does not get lower while it is turned`, `${hoch} -> ${await hoehe(p)}`);
  await p.keyboard.press('ArrowLeft'); await p.waitForTimeout(400); await p.keyboard.press('ArrowRight'); await p.waitForTimeout(400);
  sag(await p.locator('.album').count() === 1 && await kante(p) <= 0, `${format}: the arrow keys turn it too, nothing is wider than the sheet`);
  await bild(p, `album-${format}`);
  // the keyboard: Enter on the arrow keeps the focus in the album, and closing gives it to the piece on the shelf whose page was open
  const imBogen = () => p.evaluate(() => !!document.activeElement?.closest('.sheet')); await p.locator('.album__pfeil:not(:disabled)').first().press('Enter'); await p.waitForTimeout(400); const nach1 = await imBogen(); await p.keyboard.press('ArrowRight'); await p.waitForTimeout(400);
  const zuletzt = await p.locator('.album h2, .album__name').first().innerText(); sag(nach1 && await imBogen(), `${format}: turning with the keyboard keeps the focus in the album`); await p.keyboard.press('Escape'); await p.waitForTimeout(700);
  const dort = await p.evaluate(() => (document.activeElement?.classList.contains('werk') ? document.activeElement.textContent : document.activeElement?.tagName)); sag(!!dort?.includes(zuletzt), `${format}: Escape gives the focus to the last piece on the shelf`, dort); await h.closeSheet();
  sag(h.errors.length === 0, `${format}: no error in the page`, h.errors.slice(0, 2).join(' | ')); await h.close();
}
{ // the end of a sheet: short things are short, a sheet with tabs keeps one height
  const h = await openDesktop({ ...basis, browser: b, format: '1920', zeit: 'tag', uhr: 'steht' }), p = h.page;
  await h.go('start'); await p.keyboard.press('Control+,').catch(() => {});
  await h.go('projekte'); await p.keyboard.press('a'); await p.waitForSelector('.sheet'); await p.waitForTimeout(400);
  const m = await p.evaluate(() => { const s = document.querySelector('.sheet'), b = s.querySelector('.sheet__body'), k = [...s.querySelectorAll('.inseln--wenige > *')].map((e) => e.getBoundingClientRect().width); return { h: s.getBoundingClientRect().height, leer: b.getBoundingClientRect().bottom - Math.max(...[...b.querySelectorAll('.inseln--wenige > *')].map((e) => e.getBoundingClientRect().bottom)), k: Math.min(...k) }; });
  sag(m.h < 900 && m.leer < 60, 'Alle Inseln ends with its last row', `${Math.round(m.h)} px, ${Math.round(m.leer)} px left`); sag(m.k >= 236, 'five projects have large tiles', `${Math.round(m.k)} px`);
  await h.close();
}
for (const format of [undefined, '360']) {
  const h = await openApp(b, 'chromium', { ...basis, scale: 1, ...(format ? { format, breite: 360, hoehe: 740 } : {}) }), p = h.page, name = format ?? '390';
  if (format) { await p.setViewportSize({ width: 360, height: 740 }); }
  await h.go('#/archiv'); await p.waitForTimeout(500); await p.locator('.m-shell .werk').first().click(); await p.waitForSelector('.album'); await p.waitForTimeout(500);
  const f = await p.evaluate(() => { const foot = document.querySelector('.sheet__foot'), k = [...foot.querySelectorAll('button')].map((e) => ({ t: e.textContent.trim(), r: e.getBoundingClientRect() })), l = k.at(-1); return { letzter: l.t, rechts: Math.round(foot.getBoundingClientRect().right - l.r.right), klein: Math.min(...k.map((x) => x.r.height)) }; });
  sag(f.letzter === 'Fertig' && f.rechts < 30, `${name}: "Fertig" stands at the right end of the foot`, `${f.rechts} px`); sag(f.klein >= 40, `${name}: buttons of the foot are 40 px`, f.klein); sag(await kante(p) <= 0, `${name}: nothing is wider than the page`);
  await bild(p, `album-${name}`); await h.close();
}
await b.close(); console.log(`\n${n - bad} of ${n} passed`); process.exit(bad ? 1 : 0);
