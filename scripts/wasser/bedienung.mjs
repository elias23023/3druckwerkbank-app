// Local preview only. CSS viewport sizes corresponding to 150% and 200% zoom on the two acceptance screens.
import assert from 'node:assert/strict';
import { APP, pw, wetterRoute } from './lib.mjs';
const origin = new URL(APP);
assert(['localhost','127.0.0.1','[::1]'].includes(origin.hostname));
const browser = await pw.chromium.launch();
try {
  const page = await browser.newPage({ viewport:{width:1280,height:720}, timezoneId:'Europe/Vienna', reducedMotion:'reduce', serviceWorkers:'block' });
  page.setDefaultTimeout(15000);
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  const now = new Date('2026-12-17T12:40:00+01:00');
  await page.clock.setFixedTime(now);
  await page.addInitScript(() => localStorage.setItem('3druckwerkbank:willkommen','1'));
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== origin.origin) return route.abort();
    if (url.pathname.startsWith('/api/')) return route.fulfill({ json: {} });
    return route.continue();
  });
  await wetterRoute(page, 'klar', +now);
  await page.goto(APP + '/#/start');
  for (const [width,height] of [[1280,720],[960,540],[1333,662],[1000,497]]) {
    await page.setViewportSize({width,height});
    await page.locator('.dock button').first().click();
    await page.waitForSelector('.tk-day');
    await page.evaluate(() => document.fonts.ready);
    assert.equal(await page.locator('.island__tafel').count(),6);
    assert.equal(await page.locator('.tk__date b:visible, .start-weekday:visible').count(),1);
    const fits = await page.locator('.tk--desk > .panel__body').evaluate(body => {
      const area = body.getBoundingClientRect();
      return [...body.querySelectorAll('.tk-fact')].every(f => f.getBoundingClientRect().bottom <= area.bottom + 1);
    });
    assert(fits, 'Kein abgeschnittener Wetter- oder Solarhinweis bei '+width);
    const card = page.locator('.blatt__wende');
    await card.click();
    await page.waitForSelector('[data-turn="tagwerk"]');
    await card.click();
    await page.mouse.move(10,height/2);
    await page.mouse.wheel(0,500);
    await page.waitForFunction(() => document.querySelector('.stage')?.scrollTop > 0);
    assert(page.url().endsWith('#/start'));
    for (const [i, world] of ['heute','projekte','druck','material','wetter','archiv'].entries()) {
      await page.locator('.dock button').nth(i+1).click();
      await page.waitForSelector(`[data-world="${world}"] .panel`);
      const result = await page.evaluate(() => {
        const stage = document.querySelector('.stage');
        const rect = stage.getBoundingClientRect();
        const dock = document.querySelector('.dock').getBoundingClientRect();
        stage.scrollTop = stage.scrollHeight;
        const panels = [...stage.querySelectorAll('.panel')].map(e => e.getBoundingClientRect()).filter(r => r.width);
        return { separate:rect.bottom <= dock.top, accessible:panels.every(p => p.bottom <= rect.bottom + 2 && p.left >= 0 && p.right <= innerWidth + 1), count:panels.length };
      });
      assert(result.separate && result.accessible && result.count, JSON.stringify({width,world,...result}));
    }
    console.log('OK',width,height,'Wenden, Scrollen, sechs Bereiche und erreichbare Karten');
  }
  for (const [width,height] of [[1920,1080],[390,844]]) {
    await page.setViewportSize({width,height});
    const opener = page.locator(width > 900 ? '.topbar__search' : '.m-head [aria-label="Suche"]');
    await opener.focus();
    await page.keyboard.press('Enter');
    const box = page.getByRole('combobox', { name:'Werkstatt durchsuchen' });
    await box.waitFor();
    const items = page.locator('.cmd__item');
    const close = page.getByRole('button', { name:'Suche schließen' });
    if (width <= 900) {
      const area = await close.boundingBox();
      assert(area && area.width >= 44 && area.height >= 44);
      await close.click();
      await page.waitForSelector('.cmd',{state:'detached'});
      assert(await opener.evaluate(e=>document.activeElement===e));
      await page.keyboard.press('Enter');
      await box.waitFor();
    }
    await items.nth(4).hover();
    assert.equal(await items.nth(4).getAttribute('aria-selected'), 'true');
    await page.keyboard.press('Escape');
    await page.waitForSelector('.cmd',{state:'detached'});
    assert(await opener.evaluate(e=>document.activeElement===e));
    // Reopen at the same pointer position. After layout, keyboard selection should still begin at row one.
    await page.keyboard.press('Enter');
    await box.waitFor();
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    for (const [key,index] of [['Tab',0],['Shift+Tab',0],['ArrowDown',1],['ArrowDown',2],['ArrowUp',1]]) {
      await page.keyboard.press(key);
      const focused = width <= 900 && key === 'Tab' ? close : box;
      assert(await focused.evaluate(e=>document.activeElement===e));
      assert.equal(await items.nth(index).getAttribute('aria-selected'), 'true');
      assert.equal(await box.getAttribute('aria-activedescendant'), await page.locator('.cmd__item.on').getAttribute('id'));
    }
    await box.fill('zzzz-kein-treffer');
    assert.equal(await box.getAttribute('aria-activedescendant'),null);
    await page.keyboard.press('Escape');
    assert(await opener.evaluate(e=>document.activeElement===e));
    await page.keyboard.press('Control+k');
    await box.fill('Gehe zu Wetter');
    await page.keyboard.press('Enter');
    await page.waitForURL('**/#/wetter');
    await page.goto(APP + '/#/start');
    console.log('OK',width,'Suche, Pfeiltasten, Fokus, Escape, leere Trefferliste und Navigation');
  }
  // A new search over a dirty form cannot discard the typed name.
  await page.waitForSelector('.cmd',{state:'detached'});   // the key opens AND closes: under load the search of the step before was still there
  await page.keyboard.press('Control+k');
  const box = page.getByRole('combobox', { name:'Werkstatt durchsuchen' });
  await box.fill('Neue Rolle anlegen');
  await box.press('Enter');
  const field = page.locator('.sheet input[placeholder*="Eisblau"]');
  await field.fill('Probe im Formular');
  await page.keyboard.press('Control+k');
  await box.fill('Gehe zu Wetter');
  await box.press('Enter');
  await page.getByRole('button', { name:'Weiter bearbeiten' }).click();
  assert.equal(await field.inputValue(), 'Probe im Formular');
  assert(page.url().endsWith('#/start'));
  console.log('OK Suchaktion schützt offenes Formular');
  assert.deepEqual(errors,[]);
} finally { await browser.close(); }
