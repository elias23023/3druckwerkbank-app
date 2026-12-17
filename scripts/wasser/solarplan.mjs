// Isolated forecast and demo consumption. No external, real printer or account requests.
import assert from 'node:assert/strict';
import { APP, pw, setTheme, tonOf, wetterRoute } from './lib.mjs';

const origin = new URL(APP);
assert(['localhost', '127.0.0.1', '[::1]'].includes(origin.hostname));
const browser = await pw.chromium.launch();

async function check(page, width, tone) {
  const at = new Date('2026-12-17T12:40:00+01:00');
  const errors = [];
  page.setDefaultTimeout(12000);
  page.on('pageerror', err => errors.push(err.message));
  await page.clock.setFixedTime(at);
  await page.route('**/*', route => {
    const request = route.request(), url = new URL(request.url());
    if (url.origin !== origin.origin) return route.abort();
    if (url.pathname.startsWith('/api/')) {
      if (request.method() !== 'GET') errors.push(request.method() + ' ' + url.pathname);
      return route.fulfill({ json: {} });
    }
    return route.continue();
  });
  await wetterRoute(page, 'klar', +at);
  await page.addInitScript(() => localStorage.setItem('3druckwerkbank:willkommen', '1'));
  await page.goto(APP + '/#/start');
  await page.waitForFunction(() => !!localStorage.getItem('3druckwerkbank:v1'));
  await setTheme(page, tone);
  await page.waitForSelector('.tk-day');
  assert.equal(await tonOf(page), tone);

  const seed = async kwp => {
    await page.evaluate(({ kwp, at }) => {
      const key = '3druckwerkbank:v1';
      const state = JSON.parse(localStorage.getItem(key));
      state.state.settings.pvKwp = kwp;
      state.state.energy = [
        { id: 'm', source: 'messung', at, wh: 123, pricePerKwh: .22 },
        { id: 's', source: 'schaetzung', at, wh: 78, pricePerKwh: .22 },
      ];
      localStorage.setItem(key, JSON.stringify(state));
      Storage.prototype.setItem = () => {};
    }, { kwp, at: at.toISOString() });
    await page.reload({ waitUntil: 'networkidle' });
  };
  await seed(5);
  const snapshot = () => page.evaluate(() => {
    const { prints, energy, settings } = JSON.parse(localStorage.getItem('3druckwerkbank:v1')).state;
    return { prints, energy, settings };
  });
  const original = await snapshot();
  await page.goto(APP + '/#/wetter');
  const tab = page.getByRole('tab', { name: 'Sonne & Strom', exact: true });
  await tab.waitFor();
  if (width > 900) await page.getByRole('button', { name: 'Solarfenster planen' }).click();
  else await tab.click();
  assert.equal(await tab.getAttribute('aria-selected'), 'true');
  const plan = page.locator('.solarplan');
  await plan.waitFor();
  await page.evaluate(() => document.fonts.ready);
  const minutes = plan.getByLabel('Dauer (min)');
  const watts = plan.getByLabel('Ø Leistung (W)');
  const prior = [await minutes.inputValue(), await watts.inputValue()];
  assert(Number(prior[0]) > 0 && Number(prior[1].replace(',', '.')) > 0);

  const summary = plan.getByRole('status');
  await minutes.fill('0');
  assert.match(await summary.innerText(), /Minuten/);
  assert.equal(await page.locator('.wx-fenster').count(), 0);
  await minutes.fill('150');
  await watts.fill('');
  assert.match(await summary.innerText(), /Leistung/);
  await watts.fill('240');
  assert.match(await summary.innerText(), /600 Wh/);
  await page.locator('.wx-fenster').waitFor();
  assert.match(await summary.innerText(), /bis zu \d+ %/);
  await watts.fill('120,5');
  assert.match(await summary.innerText(), /301 Wh/);
  await plan.locator('summary').click();
  const history = await plan.locator('.solarplan__details').innerText();
  assert.match(history, /Gemessen · 123 Wh \(1\)/);
  assert.match(history, /Geschätzt · 78 Wh \(1\)/);
  assert(await plan.evaluate(el => el.scrollWidth <= el.clientWidth + 1));
  const viewport = await plan.boundingBox();
  assert(viewport.x >= 0 && viewport.x + viewport.width <= width + 1);
  if (width === 390) {
    for (const el of await plan.locator('input,button,summary').all()) {
      const box = await el.boundingBox();
      assert(box.height >= 44, JSON.stringify(box));
    }
  }
  await plan.getByRole('button', { name: 'Vorgabe', exact: true }).click();
  assert.deepEqual([await minutes.inputValue(), await watts.inputValue()], prior);
  assert.deepEqual(await snapshot(), original);

  await seed(0);
  await page.getByRole('tab', { name: 'Sonne', exact: true }).click();
  assert.equal(await page.locator('.solarplan, .wx-fenster, .pvbar').count(), 0);
  assert.deepEqual(errors, []);
  console.log('OK', width, tone, 'Solarplanung, Eingabe, Diagramm, Werkstattbilanz und Betrieb ohne PV');
}

try {
  for (const [width, height] of [[2000, 993], [390, 844]]) {
    for (const tone of ['klar', 'dunkel']) {
      const page = await browser.newPage({ viewport: { width, height }, reducedMotion: 'reduce',
        timezoneId: 'Europe/Vienna', serviceWorkers: 'block' });
      try { await check(page, width, tone); }
      finally { await page.close(); }
    }
  }
} finally {
  await browser.close();
}
