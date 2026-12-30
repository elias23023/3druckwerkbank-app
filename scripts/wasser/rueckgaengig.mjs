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
      await page.getByRole('button', {name:'Rolle löschen',exact:true}).click();
      // (a roll that prints name asks inside its sheet, since round 3: no browser dialog)
      const sure = page.locator('.sheet .rollenfrage').getByRole('button', {name:'Trotzdem löschen',exact:true});
      await page.waitForFunction(() => !document.querySelector('.sheet:not(.wa-geht)') || document.querySelector('.sheet .rollenfrage'));
      if (await sure.count()) await sure.click();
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
    // Two steps, one after the other (a stack since 30.12., src/lib/rueckgaengig.ts): the last one goes back first, then the one
    // before it. (A step whose entry was changed since stays where it is: scripts/rueckgaengig-test.mjs.)
    const rollen = () => page.evaluate(() => JSON.parse(localStorage.getItem('3druckwerkbank:v1')).state.spools.length);
    const offen = () => page.evaluate(() => JSON.parse(localStorage.getItem('3druckwerkbank:v1')).state.tasks.filter(t => !t.done).length);
    const vorher = await offen();
    await page.locator('.check[aria-pressed=false]').first().click();
    const warte = async (fn, soll) => { for (let i = 0; i < 60 && await fn() !== soll; i++) await page.waitForTimeout(100); return fn(); };
    assert.equal(await warte(offen, vorher - 1), vorher - 1);
    await page.keyboard.press('Control+z');
    assert.equal(await warte(offen, vorher), vorher, 'Der Haken geht zuerst zurück');
    assert.equal(await rollen(), 0, 'Die Rolle bleibt dabei gelöscht');
    await page.keyboard.press('Control+z');
    assert.equal(await warte(rollen, 1), 1, 'Dann kommt die Rolle zurück');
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
    console.log('OK',width,'Frist bei Hover und Fokus, Strg+Z, ⌘Z, Textfeld und zwei Schritte nacheinander zurück');
    await page.close();
  }
} finally { await browser.close(); }
