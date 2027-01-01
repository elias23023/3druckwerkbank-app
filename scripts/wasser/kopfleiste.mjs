// Isolated demo. Exercise both workspace names in a fresh local browser only.
import assert from 'node:assert/strict';
import { APP, pw, wetterRoute } from './lib.mjs';

const origin = new URL(APP);
assert(['localhost', '127.0.0.1', '[::1]'].includes(origin.hostname));
const browser = await pw.chromium.launch();
const screens = [
  [320, 680], [360, 800], [375, 812], [376, 812], [390, 844], [900, 920],
  [901, 720], [971, 740], [1041, 745], [1191, 780], [1280, 720], [1366, 768], [1599, 905], [1600, 906], [2000, 993], [2554, 1262],
];
try {
  const page = await browser.newPage({ timezoneId: 'Europe/Vienna', serviceWorkers: 'block',
    viewport: { width: 390, height: 844 }, reducedMotion: 'reduce', hasTouch: true });
  const errors = [];
  page.on('pageerror', e => errors.push(e.stack ?? e.message));
  page.setDefaultTimeout(15000);
  const now = new Date('2026-12-17T20:37:00+01:00');
  await page.clock.setFixedTime(now);
  await page.addInitScript(() => localStorage.setItem('3druckwerkbank:willkommen', '1'));
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== origin.origin) return route.abort();
    if (url.pathname === '/api/health') {
      return route.fulfill({ json: { configured: true, user: { id: 8, name: 'Paul', email: 'p@example.test', provider: 'email' } } });
    }
    if (url.pathname === '/api/workshops') return route.fulfill({ json: { workshops: [] } });
    if (url.pathname.startsWith('/api/')) return route.fulfill({ json: {} });
    return route.continue();
  });
  await wetterRoute(page, 'nebel', +now);
  await page.goto(APP + '/#/start');
  const header = page.locator('.m-head, .topbar');
  const mark = header.locator('.workshop-mark');
  // (since 30.12. the number stands only where something needs the person, else a small dot: both are the place of the number 100)
  const badge = header.locator('.hinweiszahl, .hinweispunkt');
  const area = header.locator('.ws-chip');
  const close = async () => {
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => !document.querySelector('.sheet,.cmd') && !history.state?.wbBogen);
  };
  for (const workspace of ['Beispiel', 'Meine Werkstatt']) {
    await area.getByText(workspace, { exact: true }).waitFor();
    for (const world of ['start', 'heute']) {
      await page.goto(APP + '/#/' + world);
      for (const [width, height] of screens) {
        const mobile = width <= 900;
        await page.setViewportSize({ width, height });
        await page.locator(mobile ? '.m-main[data-seite="' + world + '"]' : '[data-world="' + world + '"] .topbar').waitFor();
        await mark.waitFor();
        await page.evaluate(() => document.fonts.ready);
        if (workspace === 'Beispiel') {
          await badge.waitFor();
          await badge.evaluate(el => { el.className = 'badge hinweiszahl'; el.textContent = '100'; });
        }
        const issues = await header.evaluate(el => {
          const problems = [];
          const controls = [...el.querySelectorAll('button, .topbar__clock')].filter(e => e.offsetWidth);
          let end = 0;
          for (const node of controls) {
            const box = node.getBoundingClientRect();
            const label = node.getAttribute('aria-label') || node.className;
            if (box.left < end - .5 || box.right > innerWidth || box.top < 0) problems.push(label + ' overlaps or clipped');
            if (node.closest('.head-tools,.workshop-mark') && Math.min(box.width, box.height) < 43.9) problems.push(label + ' <44');
            end = box.right;
          }
          const avatar = el.querySelector('.topbar__initial')?.getBoundingClientRect();
          if (!avatar || avatar.width !== avatar.height) problems.push('account not round');
          const start = el.querySelector('.topbar--start .topbar__search')?.getBoundingClientRect();
          if (start && Math.abs(start.left + start.width / 2 - innerWidth / 2) > 1) problems.push('search not centred');
          // (from 1280 px on in every world: the search on the axis, the buttons at the right edge. They once stood beside the name.)
          if (el.matches('.topbar') && innerWidth >= 1280) {
            const s = el.querySelector('.topbar__search').getBoundingClientRect(), last = Math.max(...controls.map(c => c.getBoundingClientRect().right));
            if (Math.abs(s.left + s.width / 2 - innerWidth / 2) > 1) problems.push('search off the axis');
            if (innerWidth - last > innerWidth * .04) problems.push('buttons not at the right edge');
          }
          return problems;
        });
        assert.deepEqual(issues, [], [workspace, world, width, ...issues].join(' '));
        if (world !== 'start' || workspace !== 'Beispiel' || ![390, 2000].includes(width)) continue;
        await area.focus();
        await page.keyboard.press('Enter');
        await page.getByRole('dialog', { name: 'Werkstatt wählen' }).waitFor();
        await close();
        for (const [selector, title] of [
          ['[aria-label^="Hinweise"]', 'Hinweise'],
          ['.topbar__konto', mobile ? 'Konto und Einstellungen' : 'Konto'],
          ...(mobile ? [] : [['[aria-label="Einstellungen"]', 'Einstellungen']]),
        ]) {
          const button = header.locator(selector);
          if (mobile) await button.tap(); else await button.click();
          await page.getByRole('dialog', { name: title, exact: true }).waitFor();
          await close();
        }
        await header.locator('[aria-label^="Suche"]').click();
        await page.getByRole('combobox', { name: 'Werkstatt durchsuchen' }).waitFor();
        await close();
      }
      console.log(workspace, world, screens.length, 'Formate geprüft');
    }
    await header.locator('.workshop-home').click();
    await page.waitForURL('**/#/start');
    if (workspace === 'Beispiel') {
      await page.setViewportSize({ width: 390, height: 844 });
      await page.locator('.m-head .ws-chip').tap();
      await page.getByRole('button', { name: 'Zu „Meine Werkstatt“ wechseln' }).tap();
    }
  }
  assert.deepEqual(errors, []);
  // The longest date of the year, with weather and without: the clock never reaches the search field.
  const lang = new Date('2026-09-24T20:37:00+02:00');
  for (const wetter of [true, false]) {
    const p = await browser.newPage({ timezoneId: 'Europe/Vienna', serviceWorkers: 'block', viewport: { width: 1600, height: 906 }, reducedMotion: 'reduce' });
    await p.clock.setFixedTime(lang); await p.addInitScript(() => localStorage.setItem('3druckwerkbank:willkommen', '1'));
    if (wetter) await wetterRoute(p, 'nebel', +lang); else await p.route(/open-meteo/, route => route.fulfill({ status: 502, body: '' }));
    await p.goto(APP + '/#/heute'); await p.locator('.topbar__clock .topbar__wx').waitFor({ timeout: 15000 }); await p.evaluate(() => document.fonts.ready);
    for (const [width, height] of [[1600, 906], [1680, 1050], [1720, 920], [1800, 1000], [1919, 1000], [1920, 1080], [2000, 993]]) {
      await p.setViewportSize({ width, height }); await p.waitForTimeout(150);
      const luft = await p.evaluate(() => Math.round(document.querySelector('.topbar__clock').getBoundingClientRect().left - document.querySelector('.topbar__search').getBoundingClientRect().right));
      assert(luft >= 8, `${width}x${height} ${wetter ? 'with' : 'without'} weather: ${luft} px between search and clock`);
    }
    await p.close();
  }
  console.log('Längstes Datum geprüft');
} finally { await browser.close(); }
