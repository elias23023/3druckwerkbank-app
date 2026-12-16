// Local preview only. A simulated waiting worker lets the test choose when the controller changes.
import assert from 'node:assert/strict';
import { APP, pw } from './lib.mjs';
const origin = new URL(APP);
assert(['localhost', '127.0.0.1', '[::1]'].includes(origin.hostname));
const browser = await pw.chromium.launch();
try {
  for (const [width, height] of [[2000,993],[390,844]]) for (const trigger of ['controllerchange', 'timeout']) {
    const page = await browser.newPage({ viewport: { width, height }, reducedMotion: 'reduce', serviceWorkers:'block' });
    page.setDefaultTimeout(16000);
    await page.route('**/*', route => {
      const url = new URL(route.request().url());
      if (url.origin !== origin.origin) return route.abort();
      if (url.pathname.startsWith('/api/')) return route.fulfill({ json: {} });
      return route.continue();
    });
    await page.addInitScript(trigger => {
      localStorage.setItem('3druckwerkbank:willkommen','1');
      const api = new EventTarget();
      window.requested = 0;
      const worker = { postMessage(message, ports) {
        if (message === 'wb-info') ports[0].postMessage({ files:['/new.js'] });
        if (message !== 'wb-skip-waiting') return;
        // The first takeover is deliberately delayed until the form is open again.
        // On retry the worker either responds or leaves the app to its four-second fallback.
        if (++window.requested === 2) {
          const start = performance.now();
          window.addEventListener('pagehide', () => {
            sessionStorage.setItem('update-wait-ms', String(performance.now() - start));
          }, { once: true });
          if (trigger === 'controllerchange') queueMicrotask(() => api.dispatchEvent(new Event('controllerchange')));
        }
      }};
      api.controller = {};
      api.register = async () => Object.assign(new EventTarget(), { waiting: worker });
      Object.defineProperty(navigator,'serviceWorker',{value:api});
    }, trigger);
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
    assert.equal(await page.evaluate(() => window.requested), 0);
    await page.keyboard.press('Escape');
    await update.click();
    await page.waitForFunction(() => window.requested === 1);
    await create.click();
    await name.waitFor();
    assert.equal(await name.inputValue(), 'Offline-Entwurf');
    const changed = `Zweiter Entwurf · ${trigger}`;
    await name.fill(changed);
    await page.evaluate(() => navigator.serviceWorker.dispatchEvent(new Event('controllerchange')));
    await page.locator('.toast').getByText(/Update wartet/).waitFor();
    assert.equal(await name.inputValue(), changed);
    assert.equal(await page.evaluate(() => window.requested), 1);
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => !history.state?.wbBogen && !document.querySelector('.sheet'));
    // Let the application reload itself. A manual reload would mask a broken retry.
    await Promise.all([page.waitForEvent('domcontentloaded'), update.click()]);
    assert.equal(await page.evaluate(() => performance.getEntriesByType('navigation')[0].type), 'reload');
    const elapsed = await page.evaluate(() => sessionStorage.getItem('update-wait-ms'));
    assert.notEqual(elapsed, null, 'The second request must reach the waiting worker');
    assert.equal(Number(elapsed) >= 3900, trigger === 'timeout', `Unexpected reload delay for ${trigger}: ${elapsed} ms`);
    await create.click();
    assert.equal(await name.inputValue(), changed);
    await page.close();
    console.log('OK', width, trigger, 'Update blockiert bei offenem Projekt, geänderter Entwurf nach automatischem Neustart vorhanden');
  }
} finally { await browser.close(); }
