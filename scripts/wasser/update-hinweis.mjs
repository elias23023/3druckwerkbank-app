// Local test data only. Check both actions sharing the glass notification.
import assert from 'node:assert/strict';
import { APP, pw, setTheme, wetterRoute } from './lib.mjs';
import { measure } from './kontrast-lib.mjs';

const origin = new URL(APP);
assert(['localhost', '127.0.0.1', '[::1]'].includes(origin.hostname));
const browser = await pw.chromium.launch();

async function checkAction(page, name) {
  const action = page.getByRole('button', { name, exact: true });
  await action.waitFor();
  await page.evaluate(() => document.fonts.ready);
  const rect = await action.boundingBox();
  assert(rect.height >= 44 && rect.x >= 0 && rect.x + rect.width <= page.viewportSize().width);
  // Measure only the actual labels. Rounded corners may reveal unrelated text behind the glass.
  const samples = await measure(page, ['.toast > span', '.toast button span']);
  assert.equal(samples.length, 2);
  assert(samples[0][1] >= 4.5, JSON.stringify(samples));
  console.log('OK', page.viewportSize().width, name, rect.height, 'px', JSON.stringify(samples));
  return action;
}

try {
  for (const [width, height] of [[2000,993], [390,844], [320,640]]) {
    const page = await browser.newPage({ viewport: { width, height }, reducedMotion: 'reduce',
      timezoneId: 'Europe/Vienna', serviceWorkers: 'block' });
    page.setDefaultTimeout(12000);
    const at = new Date('2026-12-17T12:40:00+01:00');
    await page.clock.setFixedTime(at);
    await page.route('**/*', route => {
      const url = new URL(route.request().url());
      if (url.origin !== origin.origin) return route.abort();
      if (url.pathname.startsWith('/api/')) return route.fulfill({ json: {} });
      return route.continue();
    });
    await wetterRoute(page, 'klar', +at);
    await page.addInitScript(() => {
      localStorage.setItem('3druckwerkbank:willkommen', '1');
      const api = new EventTarget();
      api.controller = {};
      api.register = async () => Object.assign(new EventTarget(), {
        waiting: { postMessage(msg, ports) {
          if (msg === 'wb-info') ports[0].postMessage({ files: ['/new.js'] });
        } }
      });
      Object.defineProperty(navigator, 'serviceWorker', { value: api });
    });
    await page.goto(APP + '/#/start');
    await page.waitForFunction(() => !!localStorage.getItem('3druckwerkbank:v1'));
    await page.evaluate(() => {
      const key = '3druckwerkbank:v1';
      const data = JSON.parse(localStorage.getItem(key));
      data.state.spools = [{ ...data.state.spools[0], label: 'Testrolle Glas' }];
      localStorage.setItem(key, JSON.stringify(data));
    });
    await page.reload({waitUntil:'networkidle'});
    for (const tone of ['klar','dunkel']) {
      await setTheme(page, tone);
      await checkAction(page, 'Neu laden');
      await page.goto(APP + '/#/material');
      const spool = page.getByText('Testrolle Glas', {exact:true}).first();
      await spool.click();
      await page.getByRole('button', {name:'Rolle löschen',exact:true}).click();
      // (a roll that prints name asks inside its sheet, since round 3: no browser dialog)
      const sure = page.locator('.sheet .rollenfrage').getByRole('button', {name:'Trotzdem löschen',exact:true});
      await page.waitForFunction(() => !document.querySelector('.sheet:not(.wa-geht)') || document.querySelector('.sheet .rollenfrage'));
      if (await sure.count()) await sure.click();
      await page.waitForSelector('.sheet', {state:'detached'});
      assert.equal(await spool.count(), 0);
      await page.mouse.move(1,1);
      const undo = await checkAction(page, 'Rückgängig');
      await undo.click();
      await spool.waitFor();
      await page.goto(APP + '/#/start');
    }
    await page.close();
  }
} finally { await browser.close(); }
