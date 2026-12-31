// Local production preview, synthetic demo devices and blocked services. No hardware commands.
import assert from 'node:assert/strict';
import { APP, pw, setTheme, wetterRoute } from './lib.mjs';
import { measure } from './kontrast-lib.mjs';

const origin = new URL(APP);
assert(['localhost', '127.0.0.1', '[::1]'].includes(origin.hostname));
const browser = await pw.chromium.launch();

async function check(width, height) {
  const phone = width === 390;
  const page = await browser.newPage({ viewport: { width, height }, hasTouch: phone,
    reducedMotion: 'reduce', timezoneId: 'Europe/Vienna', serviceWorkers: 'block' });
  try {
    page.setDefaultTimeout(12000);
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    const now = new Date('2026-12-17T12:00:00+01:00');
    await page.clock.setFixedTime(now);
    await page.route('**/*', route => {
      const url = new URL(route.request().url());
      if (url.origin !== origin.origin) return route.abort();
      if (url.pathname === '/api' || url.pathname.startsWith('/api/')) return route.fulfill({ json: {} });
      return route.continue();
    });
    await wetterRoute(page, 'klar', +now);
    await page.addInitScript(() => {
      localStorage.setItem('3druckwerkbank:willkommen', '1');
      localStorage.setItem('3druckwerkbank:bereich', 'demo');
    });
    await page.goto(origin.origin + '/#/druck');
    await page.waitForFunction(() => !!localStorage.getItem('3druckwerkbank:v1'));
    await page.evaluate(() => {
      const saved = JSON.parse(localStorage.getItem('3druckwerkbank:v1'));
      const device = (name, maintenance) => ({
        id: name, name, model: 'Beispiel', kind: 'drucker', status: 'bereit', hoursTotal: 10, maintenance,
      });
      const at = days => new Date(Date.now() + days * 86400_000).toISOString();
      saved.state.devices = [device('Nord', [
        { id: 'later', title: 'Riemen', done: false, due: at(1), everyDays: 14 },
        { id: 'first', title: 'Lüfter', done: false, due: at(-1) },
      ]), device('Süd', [])];
      saved.state.prints = [];
      localStorage.setItem('3druckwerkbank:v1', JSON.stringify(saved));
      Storage.prototype.setItem = () => {};
    });
    await page.reload({ waitUntil: 'domcontentloaded' });
    const area = page.locator('.sheet .pflegeplan');
    const button = name => area.getByRole('button', { name, exact: true });
    const state = () => page.evaluate(() => JSON.parse(localStorage.getItem('3druckwerkbank:v1')).state);
    const open = async name => {
      // (through the search: the way to a printer in the print world changes with its design, this one does not)
      await page.locator(phone ? '.m-shell' : '.stage').waitFor(); await page.waitForTimeout(400); await page.keyboard.press('Control+k'); await page.locator('.cmd input').fill(name);
      await page.locator('.cmd [role=option], .cmd button').filter({ hasText: new RegExp(`^\\s*${name}`) }).first().click();
      await page.locator('.sheet .geraet-tabs button', { hasText: 'Wartung' }).click();   // (round 3) the device sheet has tabs; it opens on "Wartung" only when a point is due
      await area.waitFor();
      if (!await area.evaluate(el => el.open)) await area.locator(':scope > summary').click();   // (round 5) step by step and spare parts stand behind one line below the list
    };
    const close = async () => {
      await page.keyboard.press('Escape');
      await page.waitForFunction(() => !history.state?.wbBogen && !document.querySelector('.sheet'));
    };
    const sizes = async () => {
      const clipped = await area.evaluate(el => [...el.querySelectorAll('button, a, summary, input')].filter(e => {
        const r = e.getBoundingClientRect();
        return r.width > 0 && (r.left < 0 || r.right > innerWidth || (innerWidth === 390 && r.height < 44));
      }).map(e => e.textContent || e.ariaLabel));
      assert.deepEqual(clipped, []);
    };
    for (const tone of ['klar', 'dunkel']) {
      await setTheme(page, tone);
      await open('Nord');
      await area.scrollIntoViewIfNeeded();
      await page.evaluate(() => document.fonts.ready);
      // one list of the points, in the order of their dates, above everything else of the tab
      assert.deepEqual((await page.locator('.sheet .wartung__punkt').allInnerTexts()).map(t => t.trim().split(/\s/)[0]), ['Lüfter', 'Riemen']);
      assert(await page.evaluate(() => document.querySelector('.sheet .wartung__punkt').compareDocumentPosition(document.querySelector('.sheet .pflegeplan')) & Node.DOCUMENT_POSITION_FOLLOWING));
      const samples = await measure(page, ['.pflegeplan > summary', '.pflegeplan__innen > p']);
      assert(samples.length === 2 && samples[0][1] >= 4.5, JSON.stringify(samples));
      await sizes();
      await close();
    }

    await open('Nord');
    await button('Punkte durchgehen').click();
    await button('Überspringen').click();
    assert.equal((await state()).devices[0].maintenance[1].done, false);
    assert.equal(await area.locator('.pflegeplan__schritt strong').innerText(), 'Riemen');
    await button('Abhaken').click();
    const points = (await state()).devices[0].maintenance;
    assert.equal(points.find(m => m.id === 'later').done, true);
    assert.equal(points.filter(m => m.from === 'later').length, 1);
    await button('Übersprungene durchgehen').waitFor();
    await button('Ersatzteile').click();
    await button('Ersatzteil anlegen').click();
    await area.getByLabel('Bezeichnung', { exact: true }).fill('Ersatzdüse');
    await area.getByLabel('Lagerort', { exact: true }).fill('Fach Nord');
    await area.getByLabel('Stück', { exact: true }).fill('2');
    await area.getByLabel('Mindestbestand', { exact: true }).fill('2');
    await sizes();
    await button('Teil speichern').click();
    await button('Ersatzdüse · ein Stück entnehmen').click();
    await area.getByText('1 Stück nachlegen').waitFor();
    await area.locator('.pflegeplan__teile summary').click();
    await sizes();
    const backup = await area.getByRole('link', { name: 'Liste sichern' }).getAttribute('href');
    const text = decodeURIComponent(backup.slice(backup.indexOf(',') + 1));
    assert.deepEqual(JSON.parse(text).teile, [{ name: 'Ersatzdüse', ort: 'Fach Nord', anzahl: 1, minimum: 2 }]);
    await close();

    await open('Süd');
    await button('Ersatzteile').click();
    assert.equal(await area.locator('.pflegeplan__teil').count(), 0);
    await close();
    await page.reload({ waitUntil: 'domcontentloaded' });
    await open('Nord');
    await button('Übersprungene durchgehen').click();
    assert.equal(await area.locator('.pflegeplan__schritt strong').innerText(), 'Lüfter');
    await button('Durchgang beenden').click();
    await button('Ersatzteile').click();
    await button('Ersatzdüse · ein Stück hinzufügen').click();
    await area.locator('.pflegeplan__teile summary').click();
    const file = area.locator('input[type="file"]');
    await file.setInputFiles({ name: 'falsch.json', mimeType: 'application/json', buffer: Buffer.from('{}') });
    await area.getByText(/Keine gültige Ersatzteilliste/).waitFor();
    await file.setInputFiles({ name: 'Sicherung.json', mimeType: 'application/json', buffer: Buffer.from(text) });
    await button('Ersetzen').click();   // (round 3) the question stands in the sheet, no browser dialog
    await area.getByText('1 Stück nachlegen').waitFor();
    assert.deepEqual((await state()).devices[0].maintenance, points);
    assert.deepEqual((await state()).prints, []);
    assert.deepEqual(errors, []);
    console.log('OK', width, 'Wartungsplan, Auslassen, Folgetermin, Gerätetrennung, Ersatzteile, Sicherung und Wiederherstellung');
  } finally { await page.close(); }
}

try {
  for (const [width, height] of [[2000, 993], [390, 844]]) await check(width, height);
} finally { await browser.close(); }
