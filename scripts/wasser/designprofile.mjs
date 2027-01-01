// Isolated local demo only. All requests to real services are blocked.
import assert from 'node:assert/strict';
import { APP, pw, setTheme, tonOf, wetterRoute } from './lib.mjs';
import { measure } from './kontrast-lib.mjs';

const origin = new URL(APP);
assert(['localhost', '127.0.0.1', '[::1]'].includes(origin.hostname));
const browser = await pw.chromium.launch();

async function check(width, height, ton) {
  const mobil = width < 900;
  const page = await browser.newPage({ viewport: { width, height }, hasTouch: mobil,
    timezoneId: 'Europe/Vienna', locale: 'de-AT', reducedMotion: 'reduce', serviceWorkers: 'block' });
  try {
    page.setDefaultTimeout(12000);
    const fehler = [];
    page.on('pageerror', err => fehler.push(err.message));
    const zeit = new Date('2026-12-17T12:40:00+01:00');
    await page.clock.setFixedTime(zeit);
    await page.addInitScript(() => {
      localStorage.setItem('3druckwerkbank:willkommen', '1');
      localStorage.setItem('3druckwerkbank:bereich', 'demo');
    });
    await page.route('**/*', route => {
      const url = new URL(route.request().url());
      if (url.origin !== origin.origin) return route.abort();
      if (url.pathname === '/api' || url.pathname.startsWith('/api/')) return route.fulfill({ json: {} });
      return route.continue();
    });
    await wetterRoute(page, 'klar', +zeit);
    await page.goto(origin.origin + '/#/start');
    await page.waitForSelector('.tk-day');
    await page.waitForFunction(() => !!localStorage.getItem('3druckwerkbank:v1'));
    await setTheme(page, ton);
    await page.waitForSelector('.tk-day');
    assert.equal(await tonOf(page), ton);
    // (the demo starts without the key `season`; loaded again it is written out as 'auto': both say the same)
    const einstellungen = async () => ({ season: 'auto', ...await page.evaluate(() => JSON.parse(localStorage.getItem('3druckwerkbank:v1')).state.settings) });
    const profil = () => page.evaluate(() => localStorage.getItem('3druckwerkbank:designprofil:1'));
    const vorher = await einstellungen();
    const studio = page.locator('.designstudio');
    const taste = name => studio.getByRole('button', { name, exact: true });
    const klick = name => mobil ? taste(name).tap() : taste(name).press('Enter');
    const auswahl = studio.getByRole('combobox', { name: 'Lieblingsinsel' });
    const oeffnen = async () => {
      if (mobil) {
        await page.getByRole('button', { name: 'Konto und Einstellungen', exact: true }).tap();
        await page.locator('.sheet .menue-row', { hasText: 'Einstellungen' }).tap();
      } else await page.getByRole('button', { name: 'Einstellungen', exact: true }).click();
      await klick('Startseite & Designprofile');
      await auswahl.waitFor();
      await page.evaluate(() => document.fonts.ready);
    };
    const schliessen = async () => {
      await page.locator('.sheet__head [aria-label="Schließen"]').click();
      await page.waitForSelector('.sheet', { state: 'detached' });
    };
    const pruefen = async () => {
      await page.waitForSelector('.tk .lichtsaum[data-saum="rose"]');
      await page.waitForSelector((mobil ? '.tk__quote' : '.feld-spruch') + ' .lichtsaum[data-saum="rose"]');
      assert.equal(await page.locator('.idee-merken').count(), 1);
      assert.equal(await page.locator('.blatt__wende').getAttribute('aria-label'), 'Spruch des Tages zeigen');
      assert.equal(await page.locator(mobil ? '.m-islands button' : '.island__body').count(), 6);
      if (mobil) assert.equal((await page.locator('.m-islands button .island__name').first().textContent()).trim(), 'Archiv');
      else assert.match(await page.locator('.scroll-hint').textContent(), /Archiv/);
      assert.deepEqual(await einstellungen(), vorher);
    };
    await oeffnen();
    await auswahl.selectOption('archiv');
    await klick('Rosé');
    await klick('Tagwerk');
    await studio.locator('.glasprobe .lichtsaum[data-saum="rose"]').waitFor();
    await studio.locator('.designstudio__insel').evaluate(img => img.decode());
    assert.match(await studio.locator('.designstudio__legende').innerText(), /Archiv · Rosé · Tagwerk/);
    await klick('Als Profil 1 speichern');
    assert.equal(await profil(), 'system/auto/rose/tagwerk/archiv');
    await klick('Salbei');
    await klick('Spruch');
    await auswahl.selectOption('material');
    await klick('Ersetzen');
    await klick('Abbrechen');
    await klick('Profil 2');
    await klick('Als Profil 2 speichern');
    await klick('Profil 1');
    await klick('Anwenden');
    assert.equal(await auswahl.inputValue(), 'archiv');
    assert.equal(await taste('Rosé').getAttribute('aria-pressed'), 'true');
    assert.equal(await taste('Tagwerk').getAttribute('aria-pressed'), 'true');
    // (the block stands on the side space of the sheet; the picture of a drop reaches 13 px around its button, that must stay inside the sheet)
    assert(await studio.evaluate(el => { const body = el.closest('.sheet__body'); return body.scrollWidth <= body.clientWidth + 1; }), 'Designstudio zu breit');
    assert(await studio.evaluate(el => {
      const rahmen = el.getBoundingClientRect(), bogen = el.closest('.sheet').getBoundingClientRect();
      const drin = (box, rand) => box.left >= rand.left - 1 && box.right <= rand.right + 1;
      const knoepfe = [...el.querySelectorAll('button, select, canvas.w3-drop')];
      return knoepfe.every(k => {
        const box = k.getBoundingClientRect();
        if (box.width && !drin(box, k.matches('canvas') ? bogen : rahmen)) return false;
        if (!k.matches('button')) return true;
        return [...k.childNodes].filter(n => n.nodeType === Node.TEXT_NODE).every(n => {
          const text = document.createRange();
          text.selectNodeContents(n);
          return [...text.getClientRects()].every(r => drin(r, box));
        });
      });
    }), 'Abgeschnittene Wasserblase oder Beschriftung im Designstudio');
    if (mobil) assert(await studio.locator('button,select').evaluateAll(nodes =>
      nodes.every(el => el.getBoundingClientRect().height >= 44)), 'Zu kleine Tippfläche');
    await studio.locator('.glasprobe').evaluate(el => el.scrollIntoView({ block: 'center' }));
    await page.mouse.move(1, 1);
    await page.waitForTimeout(450);
    const kontrast = await measure(page, ['.glasprobe__gruss', '.glasprobe__zeit', '.designstudio__legende']);
    assert.equal(kontrast.length, 3, JSON.stringify(kontrast));
    assert(kontrast.every(([, wert]) => wert >= 4.5), JSON.stringify(kontrast));
    await schliessen();
    await pruefen();
    await page.reload();
    await pruefen();
    await oeffnen();
    // A double press on „Löschen“ is no answer: the keyboard stands on „Abbrechen“ then, and an answer counts only after half a
    // second. (The clock above stands still; the row measures with performance.now(), which runs on.)
    if (mobil) {
      // the second tap comes down where „Löschen“ stood: on „Abbrechen“, or on „Ja, löschen“, which does not count yet
      await taste('Löschen').scrollIntoViewIfNeeded();
      const box = await taste('Löschen').boundingBox();
      await taste('Löschen').tap();
      await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
      await page.waitForTimeout(150);
      assert.notEqual(await profil(), null, 'Ein Doppeltipp auf „Löschen“ hat das Profil gelöscht');
      if (!await taste('Ja, löschen').count()) await klick('Löschen');
    } else {
      await klick('Löschen');
      await page.keyboard.press('Enter');
      assert.notEqual(await profil(), null, 'Doppeltes Enter auf „Löschen“ hat das Profil gelöscht');
      await klick('Löschen');
    }
    await page.waitForTimeout(650);
    await klick('Ja, löschen');
    assert.equal(await profil(), null);
    await schliessen();
    await pruefen();
    if (mobil) await page.locator('.m-islands button').first().tap();
    else await page.locator('.scroll-hint').press('Enter');
    await page.waitForURL(/#\/archiv$/);
    assert.deepEqual(fehler, []);
    console.log('OK', width, height, ton, 'Vorschau, lokale Profile, Karten, sechs Inseln, Kontrast', kontrast);
  } finally { await page.close(); }
}

try {
  for (const [breite, hoehe] of [[2000, 993], [390, 844], [320, 740]]) {
    for (const ton of ['klar', 'dunkel']) await check(breite, hoehe, ton);
  }
} finally { await browser.close(); }
