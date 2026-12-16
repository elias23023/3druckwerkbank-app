// Isolated demo. The shortcut is reserved for a visible undo and must not steal undo from text fields.
import assert from 'node:assert/strict';
import { APP, pw, wetterRoute } from './lib.mjs';
const origin = new URL(APP);
assert(['localhost', '127.0.0.1', '[::1]'].includes(origin.hostname));
const browser = await pw.chromium.launch();

try {
  for (const [width, height] of [[2000,993], [390,844]]) {
    const page = await browser.newPage({ viewport: { width, height }, reducedMotion: 'reduce',
      timezoneId: 'Europe/Vienna', serviceWorkers: 'block' });
    page.setDefaultTimeout(7500);
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    const now = new Date('2026-12-17T12:40:00+01:00');
    await page.clock.install({ time: now });
    await page.route('**/*', route => {
      const url = new URL(route.request().url());
      if (url.origin !== origin.origin) return route.abort();
      if (url.pathname.startsWith('/api/')) return route.fulfill({ json: {} });
      return route.continue();
    });
    await wetterRoute(page, 'klar', +now);
    await page.addInitScript(() => localStorage.setItem('3druckwerkbank:willkommen','1'));
    await page.goto(APP + '/#/start');
    await page.waitForFunction(() => !!localStorage.getItem('3druckwerkbank:v1'));
    const reset = () => page.evaluate(() => {
      const key = '3druckwerkbank:v1';
      const data = JSON.parse(localStorage.getItem(key));
      const sample = JSON.parse(sessionStorage.getItem('test-spool') ?? 'null') ?? data.state.spools[0];
      sessionStorage.setItem('test-spool', JSON.stringify(sample));
      data.state.spools = [{ ...sample, label:'Probe zur Wiederherstellung' }];
      localStorage.setItem(key, JSON.stringify(data));
    });
    await reset();
    await page.reload({waitUntil:'networkidle'});
    const undo = page.getByRole('button', {name:'Rückgängig',exact:true});
    const spool = page.getByText('Probe zur Wiederherstellung', {exact:true}).first();
    async function remove() {
      await page.goto(APP + '/#/material');
      await spool.click();
      page.once('dialog', d => d.message().includes('Probe zur Wiederherstellung') ? d.accept() : d.dismiss());
      await page.getByRole('button', {name:'Rolle löschen',exact:true}).click();
      await page.waitForSelector('.sheet', { state:'detached' });
      await undo.waitFor();
      await page.mouse.move(1,1);
      assert.equal(await spool.count(), 0);
    }

    await remove();
    await undo.hover();
    await page.clock.fastForward(10_000);
    assert(await undo.isVisible());
    await undo.focus();
    await page.mouse.move(1,1);
    await page.clock.fastForward(10_000);
    assert(await undo.isVisible());
    await page.keyboard.press('Control+z');
    await spool.waitFor();

    await remove();
    await page.keyboard.press('Control+k');
    const search = page.getByRole('combobox',{name:'Werkstatt durchsuchen'});
    await search.pressSequentially('rolle');
    await search.press('Control+z');
    assert(await undo.isVisible());
    await search.press('Escape');
    await page.waitForSelector('.cmd',{state:'detached'});
    await page.keyboard.press('Control+Shift+z');
    assert(await undo.isVisible());
    await page.keyboard.press('Meta+z');
    await spool.waitFor();

    await remove();
    await page.goto(APP + '/#/heute');
    await page.locator('.check[aria-pressed=false]').first().click();
    await page.keyboard.press('Control+z');
    await page.locator('.toast').getByText(/Inzwischen geändert/).waitFor();
    assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('3druckwerkbank:v1')).state.spools.length), 0);
    await reset();
    await page.reload({waitUntil:'networkidle'});
    await remove();
    await page.clock.fastForward(4_000);
    await undo.hover();
    await page.clock.fastForward(10_000);
    assert(await undo.isVisible());
    await page.mouse.move(1,1);
    await page.clock.fastForward(5_000);
    await undo.waitFor({state:'detached'});
    await page.keyboard.press('Control+z');
    assert.equal(await spool.count(), 0);
    assert.deepEqual(errors, []);
    console.log('OK',width,'Frist bei Hover und Fokus, Strg+Z, ⌘Z, Textfeld und Sperre nach Änderung');
    await page.close();
  }
} finally { await browser.close(); }
