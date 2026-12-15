// Local preview only. A simulated waiting worker lets the test choose when the controller changes.
import assert from 'node:assert/strict';
import { APP, pw } from './lib.mjs';
const origin = new URL(APP);
assert(['localhost', '127.0.0.1', '[::1]'].includes(origin.hostname));
const browser = await pw.chromium.launch();
try {
  for (const [width, height] of [[1920,1080],[390,844]]) {
    const page = await browser.newPage({ viewport: { width, height }, reducedMotion: 'reduce', serviceWorkers:'block' });
    page.setDefaultTimeout(16000);
    await page.route('**/*', route => {
      const url = new URL(route.request().url());
      if (url.origin !== origin.origin) return route.abort();
      if (url.pathname.startsWith('/api/')) return route.fulfill({ json: {} });
      return route.continue();
    });
    await page.addInitScript(() => {
      localStorage.setItem('3druckwerkbank:willkommen','1');
      const api = new EventTarget();
      const worker = { postMessage(message, ports) {
        if (message === 'wb-info') ports[0].postMessage({ files:['/new.js'] });
        if (message === 'wb-skip-waiting') window.requested = true;
      }};
      api.controller = {};
      api.register = async () => Object.assign(new EventTarget(), { waiting: worker });
      Object.defineProperty(navigator,'serviceWorker',{value:api});
    });
    await page.goto(APP + '/#/projekte');
    const update = page.getByRole('button', { name:'Neu laden', exact:true });
    const create = page.getByRole('button', { name:width < 900 ? /Neues Projekt/ : /Neu$/ }).first();
    await update.waitFor();
    await create.click();
    const name = page.getByPlaceholder('z. B. Sensorhalter Garten');
    await name.fill('Offline-Entwurf');
    // Simulate leaving immediately, before the 500 ms debounce expires.
    const draft = await page.evaluate(() => {
      window.dispatchEvent(new Event('pagehide'));
      return JSON.parse(localStorage.getItem('3druckwerkbank:v1')).state.ui.drafts['projekt:neu'];
    });
    assert.equal(draft.name, 'Offline-Entwurf');
    assert.equal(draft.photoDataUrl, undefined);
    await update.dispatchEvent('click');
    await page.locator('.toast').getByText(/Update wartet/).waitFor();
    assert.equal(await page.evaluate(() => !!window.requested), false);
    await page.keyboard.press('Escape');
    await update.click();
    await page.waitForFunction(() => window.requested === true);
    await create.click();
    await name.waitFor();
    assert.equal(await name.inputValue(), 'Offline-Entwurf');
    await page.evaluate(() => navigator.serviceWorker.dispatchEvent(new Event('controllerchange')));
    await page.locator('.toast').getByText(/Update wartet/).waitFor();
    assert.equal(await name.inputValue(), 'Offline-Entwurf');
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => !history.state?.wbBogen && !document.querySelector('.sheet'));
    await page.reload();
    await create.click();
    assert.equal(await name.inputValue(), 'Offline-Entwurf');
    await page.close();
    console.log('OK',width,'Projektentwurf, Update bei offenem Formular, verspäteter Versionswechsel und Neustart');
  }
} finally { await browser.close(); }
