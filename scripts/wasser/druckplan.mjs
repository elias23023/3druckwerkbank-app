// Real local preview, disposable demo storage. No live data, device control, server or service worker.
import assert from 'node:assert/strict';
import { APP, pw, setTheme, wetterRoute } from './lib.mjs';
import { measure } from './kontrast-lib.mjs';

const origin = new URL(APP);
assert(['localhost', '127.0.0.1', '[::1]'].includes(origin.hostname));
const browser = await pw.chromium.launch();

async function fixture(page, empty = false) {
  await page.evaluate(empty => {
    const key = '3druckwerkbank:v1';
    const saved = JSON.parse(localStorage.getItem(key));
    const state = saved.state;
    const before = minutes => new Date(Date.now() - minutes * 60_000).toISOString();
    const print = (name, id, fields) => ({
      id: 'test-' + id, name, queueOrder: id, kind: 'test', printerId: 'nord', spoolId: 'rot',
      status: 'wartend', estimatedMinutes: 30, gramsPlanned: 10, ...fields,
    });
    state.devices = empty ? [] : ['nord', 'sued'].map((id, i) => ({
      id, kind: 'drucker', status: i ? 'bereit' : 'druckt', name: i ? 'Süd' : 'Nord', maintenance: [],
    }));
    state.spools = empty ? [] : ['rot', 'blau'].map(id => ({
      id, label: id, material: 'PLA', initialGrams: 500, remainingGrams: 200, reservedGrams: id === 'rot' ? 20 : 10,
    }));
    state.prints = empty ? [] : [
      print('Sockel', 0, { status: 'läuft', startedAt: before(15), estimatedMinutes: 45, spoolId: 'blau' }),
      print('Leuchte', 1),
      print('Halter', 2, { printerId: 'sued', estimatedMinutes: 40 }),
      print('Deckel', 3, { status: 'fertig', result: 'erfolg', finishedAt: before(60), gramsUsed: 20 }),
      print('Ring', 4, { printerId: 'sued', status: 'fertig', result: 'fehldruck', finishedAt: before(9 * 1440), gramsUsed: 7 }),
    ];
    localStorage.setItem(key, JSON.stringify(saved));
    Storage.prototype.setItem = () => {}; // ignore the old instance's final write
  }, empty);
  await page.reload({ waitUntil: 'domcontentloaded' });
  await (empty ? page.getByRole('button', { name: 'Drucker anlegen' }) : page.locator('.druckplan')).first().waitFor();   // (without a printer there is nothing to plan: one field says what comes first)
}

async function check(width, height) {
  const page = await browser.newPage({ viewport: { width, height }, hasTouch: width === 390,
    reducedMotion: 'reduce', timezoneId: 'Europe/Vienna', serviceWorkers: 'block' });
  try {
    const errors = [];
    page.on('pageerror', err => errors.push(err.message));
    page.setDefaultTimeout(12000);
    const time = new Date('2026-12-17T12:00:00+01:00');
    await page.clock.setFixedTime(time);
    await page.route('**/*', route => {
      const url = new URL(route.request().url());
      if (url.origin !== origin.origin) return route.abort();
      if (url.pathname === '/api' || url.pathname.startsWith('/api/')) return route.fulfill({ json: {} });
      return route.continue();
    });
    await wetterRoute(page, 'klar', +time);
    await page.addInitScript(() => {
      localStorage.setItem('3druckwerkbank:willkommen', '1');
      localStorage.setItem('3druckwerkbank:bereich', 'demo');
    });
    await page.goto(origin.origin + '/#/druck');
    await page.waitForFunction(() => !!localStorage.getItem('3druckwerkbank:v1'));
    const root = page.locator(width === 390 ? '.druckplan' : '.dp-panel');   // (in the world the choice "Plan, Historie" stands in the head of the field)
    const button = name => root.getByRole('button', { name, exact: true });
    const select = name => root.getByRole('combobox', { name, exact: true });
    const row = name => root.locator('.dp-job').filter({ hasText: name });
    const history = root.locator('.dp-history');
    const size = async () => {
      const bad = await root.evaluate(el => [...el.querySelectorAll('button,select')].filter(e => {
        const r = e.getBoundingClientRect();
        return r.left < 0 || r.right > innerWidth || (innerWidth === 390 && r.height < 44);
      }).map(e => e.ariaLabel || e.textContent));
      assert.deepEqual(bad, []);
    };

    await fixture(page);
    for (const tone of ['klar', 'dunkel']) {
      await setTheme(page, tone);
      const klein = width === 390 ? '.dp-caption' : '.dp-panel .dp-job:first-of-type .muted', caption = page.locator(klein).first();
      await caption.scrollIntoViewIfNeeded();
      await page.evaluate(() => document.fonts.ready);
      const samples = await measure(page, [klein]);
      assert(samples.length === 1 && samples[0][1] >= 4.5, JSON.stringify(samples));
      await size();
    }

    assert.match(await row('Leuchte').innerText(), /12:30 – 13:00/);
    assert.match(await row('Halter').innerText(), /13:00 – 13:40/);
    assert.match(await row('Halter').innerText(), /Rolle/);
    await button('Reihenfolge und Wartegrund für Halter').click();
    await size();
    await button('Nach vorne').click();
    assert.match(await row('Halter').innerText(), /12:00 – 12:40/);
    assert.match(await row('Leuchte').innerText(), /12:40 – 13:10/);
    await select('Wartegrund').selectOption({ label: 'Material fehlt' });
    assert.match(await row('Halter').innerText(), /Zeit offen/);
    await page.reload({ waitUntil: 'domcontentloaded' });
    assert.match(await row('Halter').innerText(), /Material fehlt/);
    assert.match(await row('Leuchte').innerText(), /12:30 – 13:00/);
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('3druckwerkbank:v1')).state.prints);
    assert.deepEqual(saved.filter(p => p.status === 'wartend').sort((a, b) => a.queueOrder - b.queueOrder).map(p => p.name),
      ['Halter', 'Leuchte']);
    assert.deepEqual(saved.filter(p => p.status === 'läuft').map(p => p.name), ['Sockel']);

    await button('Historie').click();
    await size();
    assert.equal(await history.count(), 2);
    assert.match(await root.locator('.dp-summary').innerText(), /50 %/);
    await select('Druckergebnis').selectOption('fehldruck');
    assert.match(await history.innerText(), /Ring/);
    await select('Zeitraum').selectOption('7');
    assert.equal(await history.count(), 0);
    await select('Druckergebnis').selectOption('');
    assert.match(await history.innerText(), /Deckel/);
    await select('Drucker filtern').selectOption('sued');
    assert.equal(await history.count(), 0);
    await button('Plan').click();
    assert.equal(await root.locator('.dp-job').count(), width === 390 ? 1 : 3);   // (on the desktop the plan of up to three printers has no filter of its own: one chosen in the history must not hide its lines)
    await row('Halter').locator('.dp-details').click();
    await page.locator('.sheet').getByText('Halter', { exact: true }).waitFor();
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => !history.state?.wbBogen && !document.querySelector('.sheet'));

    await fixture(page, true);
    assert.equal(await page.locator('.druckplan, .dp-panel').count(), 0);
    assert.deepEqual(errors, []);
    console.log('OK', width, 'Druckplan, Kontrast, Rollenbelegung, manuelle Reihenfolge, Druckhistorie und leere Werkstatt');
  } finally { await page.close(); }
}

try {
  for (const [width, height] of [[2000, 993], [390, 844]]) await check(width, height);
} finally { await browser.close(); }
