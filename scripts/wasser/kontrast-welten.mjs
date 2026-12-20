// Local-only spot check in the six worlds, search and account sheet at winter midday.
import assert from 'node:assert/strict';
import { APP, pw, setTheme, tonOf, wetterRoute } from './lib.mjs';
import { measure } from './kontrast-lib.mjs';
const origin = new URL(APP);
assert(['localhost','127.0.0.1','[::1]'].includes(origin.hostname));
const sel = ['.progress-dial b','.project-hero h2','.project-hero .desc','.project-hero .chip','.project-hero .btn','.project-hero .pill','.topbar__clock b','.topbar__clock span',
  '.panel__head h3','.panel__body .small.ellipsis','.panel__body .xs.muted','.panel__body .xs.faint','.panel .tbl td b','.panel .tbl th','.panel .pill','.panel .btn',
  '.m-card .m-row .muted','.m-row .ellipsis','.m-card h3','.m-card .btn','.m-back','.m-kachel b','.m-kachel span','.m-card .xs','header .workshop-name','header .workshop-area','header .brand__motto','header .hinweiszahl','header .topbar__initial',
  '.m-grid2 > .m-stat b','.m-grid2 > .m-stat > span','.material-fehlmenge','.tagesstand > span','.hours-mini b','.hour b','.wx-tabs button',
  '.feld-kopf h1','.feld-kopf__sub','.cmd__item .grow','.cmd__item small','.cmd__group','.sheet__head h2',
  '.sheet .field label','.sheet .seg button','.glasprobe__gruss','.glasprobe__zeit','.sheet .field > .xs.muted'];
const browser = await pw.chromium.launch();
const low = [];
try {
  for (const [width, height] of [[1920,1080], [2000,993], [390,844]]) {
    const page = await browser.newPage({ viewport:{ width, height }, reducedMotion:'reduce', timezoneId:'Europe/Vienna', serviceWorkers:'block' });
    const now = new Date('2026-12-17T12:40:00+01:00');
    await page.clock.setFixedTime(now);
    await page.route('**/*', route => {
      const url = new URL(route.request().url());
      if (url.origin !== origin.origin) return route.abort();
      if (url.pathname.startsWith('/api/')) return route.fulfill({ json:{} });
      return route.continue();
    });
    await wetterRoute(page, 'klar', +now);
    await page.goto(APP + '/#/start', { waitUntil:'networkidle' });
    await page.waitForSelector('.tk-day');
    await page.waitForFunction(() => !!localStorage.getItem('3druckwerkbank:v1'));
    for (const tone of ['klar','dunkel']) {
      await setTheme(page, tone);
      for (const world of ['projekte','material','heute','wetter','druck','archiv','suche','konto']) {
        if (world === 'suche') {
          await page.keyboard.press('Control+k');
          await page.waitForSelector('.cmd__item');
        } else if (world === 'konto') {
          await page.keyboard.press('Escape');
          await page.locator(width > 900 ? '[aria-label="Einstellungen"]' : '[aria-label="Konto und Einstellungen"]').first().click();
          if (width <= 900) await page.locator('.sheet .menue-row', {hasText:'Einstellungen'}).click();
          await page.waitForSelector('.glasprobe__fenster');
          await page.mouse.move(1,1);
        } else {
          await page.goto(APP + '/#/' + world);
          await page.waitForSelector(width > 900 ? `[data-world="${world}"] .feld-kopf h1` : `.m-main[data-seite="${world}"]`);
        }
        await page.evaluate(() => document.fonts.ready);
        await page.waitForTimeout(600);
        assert.equal(await tonOf(page), tone);
        const result = await measure(page, sel);
        assert(result.length, 'Keine Messwerte für ' + world);
        low.push(...result.filter(t => t[1] < 4.5).map(t => [width,tone,world,...t]));
        console.log(width, tone, world, result.length, JSON.stringify(result.slice(0,3)));
      }
      await page.keyboard.press('Escape');
      await page.waitForFunction(() => !history.state?.wbBogen && !document.querySelector('.sheet'));
    }
    await page.close();
  }
  assert.deepEqual(low, []);
} finally { await browser.close(); }
