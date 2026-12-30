// Local demo, no external services and no printer access.
import assert from 'node:assert/strict';
import { APP, pw, setTheme, tonOf, wetterRoute } from './lib.mjs';
import { measure } from './kontrast-lib.mjs';

const origin = new URL(APP);
assert(['localhost', '127.0.0.1', '[::1]'].includes(origin.hostname));
const browser = await pw.chromium.launch();

async function check(width, height, ton) {
  const mobil = width < 900;
  const page = await browser.newPage({ viewport: { width, height }, hasTouch: mobil, locale: 'de-AT',
    timezoneId: 'Europe/Vienna', reducedMotion: 'reduce', serviceWorkers: 'block' });
  try {
    page.setDefaultTimeout(12000);
    const errors = [];
    page.on('pageerror', err => errors.push(err.message));
    const zeit = new Date('2026-12-17T12:40:00+01:00');
    await page.clock.setFixedTime(zeit);
    await page.route('**/*', route => {
      const url = new URL(route.request().url());
      if (url.origin !== origin.origin) return route.abort();
      if (url.pathname === '/api' || url.pathname.startsWith('/api/')) return route.fulfill({ json: {} });
      return route.continue();
    });
    await wetterRoute(page, 'klar', +zeit);
    await page.goto(origin.origin + '/#/start');
    await page.waitForSelector('.erststart');
    await page.waitForFunction(() => !!localStorage.getItem('3druckwerkbank:v1'));
    await setTheme(page, ton);
    await page.waitForSelector('.erststart');
    await page.evaluate(() => document.fonts.ready);
    assert.equal(await tonOf(page), ton);
    const settings = () => page.evaluate(() => JSON.parse(localStorage.getItem('3druckwerkbank:v1')).state.settings);
    const vorher = await settings();
    const reise = page.locator('.reise');
    const station = reise.locator('select');
    const klick = async (parent, name) => {
      const button = parent.getByRole('button', { name, exact: true });
      if (mobil) await button.tap(); else await button.press('Enter');
    };
    const platz = async selector => {
      const status = await page.locator(selector).evaluate(el => {
        const k = el.getBoundingClientRect();
        const schnitt = [...document.querySelectorAll('.tk, .feld-spruch, .tk__quote, [data-insel]')].filter(knoten => {
          const b = knoten.getBoundingClientRect();
          return b.width && b.height && k.left < b.right - 1 && k.right > b.left + 1 &&
            k.top < b.bottom - 1 && k.bottom > b.top + 1;
        });
        const tabs = document.querySelector('.m-tabs')?.getBoundingClientRect();
        return { verdeckt: schnitt.map(e => e.dataset.insel || e.className), breite: el.scrollWidth - el.clientWidth,
          hoehe: el.scrollHeight - el.clientHeight, unterReitern: tabs ? k.bottom - tabs.top : 0 };
      });
      assert.deepEqual(status.verdeckt, [], JSON.stringify([selector, width, status]));
      assert(status.breite <= 1, JSON.stringify([selector, width, status]));
      assert(status.hoehe <= 1, JSON.stringify([selector, width, status]));
      assert(status.unterReitern <= 1, JSON.stringify([selector, width, status]));
    };
    assert.equal(await reise.count(), 0);
    assert.equal(await page.locator('[data-insel]').count(), 6);
    assert.equal(await page.locator('.tk, .feld-spruch, .tk__quote').count(), 2);
    await page.waitForTimeout(500);
    if (mobil) await platz('.erststart');   // (on the wide desktop the welcome is a window over the scene, not a card in a column)
    await klick(page.locator('.erststart'), 'Tour starten');
    await reise.waitFor();
    await page.waitForTimeout(500);
    await platz('.reise');
    assert.equal(await page.locator('.tk[data-reise-licht]').count(), 1);
    assert.equal(await station.inputValue(), '0');
    assert.equal(await station.locator('option').count(), 9);
    const text = reise.locator('.reise__text p');
    assert.equal(await text.evaluate(el => getComputedStyle(el).animationName), 'none');
    const kontrast = await measure(page, ['.reise__text p', '.reise__kopf > span', '.reise__kopf button']);
    assert.equal(kontrast.length, 3, JSON.stringify(kontrast));
    assert(kontrast.every(([, wert]) => wert >= 4.5), JSON.stringify(kontrast));
    await klick(reise, 'Weiter');
    assert.equal(await page.locator('[data-reise-licht]:is(.feld-spruch,.tk__quote)').count(), 1);
    const vorherigerText = await text.textContent();
    await klick(reise, 'Tipp');
    assert.notEqual(await text.textContent(), vorherigerText);
    await klick(reise, 'Zurück');
    assert.equal(await station.inputValue(), '0');
    await station.selectOption('7');
    assert.equal(await page.locator('[data-insel="archiv"][data-reise-licht]').count(), 1);
    await klick(reise, 'Tour überspringen');
    await reise.waitFor({ state: 'detached' });
    assert.equal(await page.locator('[data-reise-licht]').count(), 0);
    await klick(page.locator('.erststart'), 'Umsehen');
    if (mobil) {
      await klick(page, 'Konto und Einstellungen');
      await page.locator('.sheet .menue-row', { hasText: 'Einstellungen' }).tap();
    } else await klick(page, 'Einstellungen');
    await klick(page.locator('.sheet'), 'Entdeckungsreise starten');
    await reise.waitFor();
    assert.equal(await station.inputValue(), '0');
    for (const [i, ziel] of ['tag', 'ideen', 'heute', 'projekte', 'druck', 'material', 'wetter', 'archiv', 'studio'].entries()) {
      assert.equal(await reise.getAttribute('data-ziel'), ziel);
      if (i > 1 && i < 8) {
        const insel = page.locator('[data-insel="' + ziel + '"][data-reise-licht]');
        await insel.waitFor();
        if (mobil) {
          const rand = await insel.evaluate(el => {
            const b = el.getBoundingClientRect(), k = el.parentElement.getBoundingClientRect();
            return { links: b.left - k.left, rechts: k.right - b.right, scroll: el.parentElement.scrollLeft };
          });
          assert(rand.links >= -1 && rand.rechts >= -1, ziel + ' außerhalb des Karussells ' + JSON.stringify(rand));
        }
      }
      await platz('.reise');
      await klick(reise, 'Tipp');
      await platz('.reise');
      await klick(reise, i === 8 ? 'Fertig' : 'Weiter');
    }
    await reise.waitFor({ state: 'detached' });
    assert.equal(await page.locator('[data-reise-licht],.erststart').count(), 0);
    // (only what stood there before: the store writes a setting that had no value yet with its default, e.g. season "auto", on its next save)
    const nachher = await settings();
    assert.deepEqual(Object.fromEntries(Object.keys(vorher).map(k => [k, nachher[k]])), vorher);
    assert.deepEqual(errors, []);
    console.log('OK Entdeckungsreise', width, height, ton, 'freie Sicht, Überspringen, Neustart und Kontrast', kontrast);
  } finally { await page.close(); }
}

try {
  for (const [breite, hoehe] of [[2000, 993], [390, 844], [320, 740]]) {
    for (const ton of ['klar', 'dunkel']) await check(breite, hoehe, ton);
  }
} finally { await browser.close(); }
