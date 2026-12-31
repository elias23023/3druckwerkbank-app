// Isolated demo data only, no server or printer connection.
import assert from 'node:assert/strict';
import { APP, pw, tonOf, wetterRoute } from './lib.mjs';
import { measure } from './kontrast-lib.mjs';

const origin = new URL(APP);
assert(['localhost', '127.0.0.1', '[::1]'].includes(origin.hostname));
const browser = await pw.chromium.launch();

async function check(width, height, theme) {
  const mobile = width <= 390;
  const page = await browser.newPage({ viewport: { width, height }, hasTouch: mobile, timezoneId: 'Europe/Vienna',
    reducedMotion: 'reduce', serviceWorkers: 'block' });
  try {
    page.setDefaultTimeout(12000);
    const errors = [];
    page.on('pageerror', err => errors.push(err.message));
    const at = new Date('2026-12-17T12:40:00+01:00');
    await page.clock.setFixedTime(at);
    await page.route('**/*', route => {
      const url = new URL(route.request().url());
      if (url.origin !== origin.origin) return route.abort();
      if (url.pathname === '/api' || url.pathname.startsWith('/api/')) return route.fulfill({ json: {} });
      return route.continue();
    });
    await wetterRoute(page, 'klar', +at);
    await page.addInitScript(() => {
      localStorage.setItem('3druckwerkbank:willkommen', '1');
      localStorage.setItem('3druckwerkbank:bereich', 'demo');
    });
    await page.goto(origin.origin + '/#/archiv');
    const book = page.locator('.jahrbuch');
    const open = async () => { await page.locator('.jahresfeld__auf').click(); await book.waitFor(); };   // (30.12.: the book is a sheet, it opens at the picture of the year)
    await open();
    await page.locator('.jahresbild canvas[data-fertig]').waitFor({ timeout: 20_000 });
    await page.waitForFunction(() => !!localStorage.getItem('3druckwerkbank:v1'));
    const project = await page.evaluate(theme => {
      const key = '3druckwerkbank:v1';
      const data = JSON.parse(localStorage.getItem(key));
      const { projects, reports, settings } = data.state;
      settings.theme = theme;
      const selected = projects.find(p => p.archivedAt && reports.some(r => r.projectId === p.id));
      selected.createdAt = '2025-12-31T22:30:00Z';
      selected.archivedAt = '2026-12-17T11:00:00Z';
      selected.history.unshift({ id: 'm-test', type: 'meilenstein', title: 'Meilenstein erreicht: Jahreswechsel', at: '2025-12-31T23:01:00Z' });
      localStorage.setItem(key, JSON.stringify(data));
      Storage.prototype.setItem = function () {};
      return { id: selected.id, name: selected.name, result: reports.find(r => r.projectId === selected.id).result };
    }, theme);
    await page.reload();
    const select = book.getByRole('combobox', { name: 'Jahr im Werkstattjahrbuch' });
    const button = name => book.getByRole('button', { name, exact: true });
    const click = name => mobile ? button(name).tap() : button(name).press('Enter');
    const moment = book.locator('.jahrbuch__seite');
    if (!(await page.locator('.sheet').count())) await open();
    await button('Momente').click();
    await moment.waitFor();
    await page.evaluate(() => document.fonts.ready);
    assert.equal(await tonOf(page), theme === 'hell' ? 'klar' : 'dunkel');
    assert.equal(await select.inputValue(), '2026');
    assert((await moment.innerText()).includes(project.name));
    assert((await moment.innerText()).includes(project.result));
    const fit = async () => {
      assert(await book.evaluate(el => el.scrollWidth <= el.clientWidth + 1), 'Jahrbuch ist zu breit');
      assert(await book.evaluate(el => {
        const bounds = el.getBoundingClientRect();
        return [...el.querySelectorAll('button, select, canvas.w3-drop')].every(node => {
          const box = node.getBoundingClientRect();
          return box.width === 0 || (box.left >= bounds.left - 1 && box.right <= bounds.right + 1);
        });
      }), 'Seitlich abgeschnittener Glasknopf oder Tropfen');
      if (mobile) {
        const sizes = await book.locator('button, select').evaluateAll(nodes => nodes.map(n => n.getBoundingClientRect().height));
        assert(sizes.every(h => h >= 44), JSON.stringify(sizes));
      }
    };
    await fit();
    const samples = await measure(page, ['.jahrbuch__inhalt b', '.jahrbuch__inhalt time', '.jahrbuch__seite p', '.jahrbuch__nummer']);
    await click('Nächste Erinnerung');
    assert(!(await moment.innerText()).includes(project.result));
    await click('Vorige Erinnerung');
    await click('Bericht');
    await page.locator('.album__name').filter({ hasText: project.name }).waitFor();
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => !history.state?.wbBogen && !document.querySelector('.sheet'));
    await open();
    await click('Statistik');
    await book.locator('.jahrbuch__statistik').waitFor();
    assert.equal(await book.locator('.jahrbuch__monate > div').count(), 12);
    await fit();
    samples.push(...await measure(page, ['.jahrbuch__statistik .stat span', '.jahrbuch__monate span', '.jahrbuch__statistik p']));
    assert(samples.length && samples.every(([, ratio]) => ratio >= 4.5), JSON.stringify(samples));
    await select.selectOption('2025');
    assert((await book.innerText()).includes('keine datierten Druckergebnisse'));
    await click('Momente');
    assert((await moment.innerText()).includes('Deine erste Idee des Jahres'));
    assert.equal(await button('Nächste Erinnerung').count(), 0);
    await select.selectOption('2026');
    await click('Zum Projekt');
    await page.waitForURL('**/#/projekte/' + project.id);
    await page.evaluate(() => {
      const key = '3druckwerkbank:v1';
      const data = JSON.parse(localStorage.getItem(key));
      Object.assign(data.state, { projects: [], reports: [], prints: [] });
      localStorage.setItem(key, JSON.stringify(data));
      Storage.prototype.setItem = function () {};
    });
    await page.reload();
    await page.goto(origin.origin + '/#/archiv');
    await page.locator(mobile ? '.m-regal' : '.archiv-leer').waitFor();
    assert.equal(await page.locator('.jahresfeld').count(), 0);
    assert.deepEqual(errors, []);
    console.log('OK', width, theme, 'Jahrbuch, Berichte, Wechsel, Leerdaten, Kontrast ab', Math.min(...samples.map(s => s[1])));
  } finally { await page.close(); }
}

try {
  for (const [width, height] of [[2000, 993], [390, 844], [320, 640]]) {
    for (const theme of ['hell', 'dunkel']) await check(width, height, theme);
  }
} finally { await browser.close(); }
