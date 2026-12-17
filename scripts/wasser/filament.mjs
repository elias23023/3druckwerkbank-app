// Isolated demo. Verify the roll, printable label and label route without a camera or network service.
import assert from 'node:assert/strict';
import { APP, pw, setTheme, wetterRoute } from './lib.mjs';
import { measure } from './kontrast-lib.mjs';
import { etikett } from '../../src/lib/etikett.ts';

const origin = new URL(APP);
assert(['localhost', '127.0.0.1', '[::1]'].includes(origin.hostname));
const browser = await pw.chromium.launch();

async function check(width, height) {
  const page = await browser.newPage({ viewport: { width, height }, hasTouch: width < 900, reducedMotion: 'reduce',
    timezoneId: 'Europe/Vienna', serviceWorkers: 'block' });
  try {
    page.setDefaultTimeout(12000);
    const errors = [];
    page.on('pageerror', err => errors.push(err.message));
    const time = new Date('2026-12-17T12:15:00+01:00');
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
    await page.goto(origin.origin + '/#/material');
    await page.waitForFunction(() => !!localStorage.getItem('3druckwerkbank:v1'));
    await page.evaluate(() => {
      const saved = JSON.parse(localStorage.getItem('3druckwerkbank:v1'));
      const spool = (id, label, colorHex, remainingGrams, reservedGrams) => ({
        ...saved.state.spools[0], id, label, material: 'PLA', initialGrams: 1000, colorHex, remainingGrams,
        reservedGrams, notes: 'Privater Text', bambuUid: 'Seriennummer', location: 'Regal 7',
      });
      saved.state.spools = [spool('demo-15', 'Abendrot', '#c43249', 420, 120),
        spool('demo-35', 'Eisblau', '#98c6de', 0, 0), spool('demo-91', 'Wiesengrün', '#568a43', 10, 70)];
      localStorage.setItem('3druckwerkbank:v1', JSON.stringify(saved));
      Storage.prototype.setItem = () => {};
    });
    await page.reload({ waitUntil: 'domcontentloaded' });
    const cards = page.locator('.rollenkarte');
    const red = cards.filter({ hasText: 'Abendrot' });
    const label = await etikett('demo-15', origin.origin);
    const url = origin.origin + '/#/material/' + label.code;
    for (const tone of ['klar', 'dunkel']) {
      await setTheme(page, tone);
      await red.waitFor();
      await page.evaluate(() => document.fonts.ready);
      await red.evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
      assert.equal(await cards.count(), 3);
      assert.equal(await red.locator('.filamentrolle__faden').getAttribute('fill'), '#c43249');
      assert.equal(await red.locator('.filamentrolle').getAttribute('data-fuellung'), '42');
      assert.match(await red.innerText(), /300 g frei/);
      const empty = cards.filter({ hasText: 'Eisblau' });
      assert.equal(await empty.locator('.filamentrolle__faden').count(), 0);
      assert.match(await empty.innerText(), /Leer/);
      assert.match(await cards.filter({ hasText: 'Wiesengrün' }).innerText(), /fehlen 60 g/);
      assert(await cards.evaluateAll(els => els.every(el => {
        const bounds = el.getBoundingClientRect();
        return bounds.left >= 0 && bounds.right <= innerWidth && bounds.height >= 44 && el.scrollWidth <= el.clientWidth + 1;
      })));
      const samples = await measure(page, ['.rollenkarte:has([data-fuellung="42"]) .rollentitel .ellipsis',
        '.rollenkarte:has([data-fuellung="42"]) .rollenwerte b']);
      assert(samples.length === 2 && samples[0][1] >= 4.5, JSON.stringify(samples));
    }

    await red.click();
    const sheet = page.locator('.sheet');
    await sheet.locator('.rollendetail').waitFor();
    assert.equal(await sheet.locator('.rollenetikett img').count(), 0);
    await sheet.locator('.rollenetikett summary').click();
    const image = sheet.getByRole('img', { name: 'QR-Etikett für diese Rolle' });
    await image.evaluate(img => img.decode());
    const link = sheet.getByRole('link', { name: 'Etikett als SVG' });
    const href = await link.getAttribute('href');
    assert.equal(href, await image.getAttribute('src'));
    assert.equal(decodeURIComponent(href.slice(href.indexOf(',') + 1)), label.svg);
    assert.equal(await link.getAttribute('download'), 'Rolle-' + label.code.slice(0, 8) + '.svg');
    if (width <= 390) {
      const actions = sheet.locator('.rollenetikett :is(summary, a), .rollenetikett ~ .row :is(button, select, input)');
      const small = await actions.evaluateAll(nodes => nodes.filter(el => {
        const bounds = el.getBoundingClientRect();
        return bounds.left < 0 || bounds.right > innerWidth || bounds.height < 44 || bounds.width < 44;
      }).map(el => el.placeholder || el.textContent));
      assert.deepEqual(small, []);
      assert((await sheet.getByPlaceholder('Wofür? (optional)').boundingBox()).width >= 180);
    }
    await link.scrollIntoViewIfNeeded();
    const samples = await measure(page, ['.rollenetikett__inhalt .btn', '.rollenetikett__inhalt p', '.rollenetikett summary']);
    assert(samples.some(([selector]) => selector.endsWith('.btn')) && samples[0][1] >= 4.5, JSON.stringify(samples));
    const [download] = await Promise.all([page.waitForEvent('download'), link.click()]);
    assert.equal(download.suggestedFilename(), 'Rolle-' + label.code.slice(0, 8) + '.svg');
    const chunks = [];
    for await (const chunk of await download.createReadStream()) chunks.push(chunk);
    assert.equal(Buffer.concat(chunks).toString('utf8'), label.svg);
    const scanned = await image.evaluate(async img => {
      if (!window.BarcodeDetector || !(await BarcodeDetector.getSupportedFormats()).includes('qr_code')) return null;
      const results = await new BarcodeDetector({ formats: ['qr_code'] }).detect(img);
      return results.map(r => r.rawValue);
    });
    if (scanned) assert.deepEqual(scanned, [url]);
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => !history.state?.wbBogen && !document.querySelector('.sheet'));
    await page.goto(url);
    await sheet.locator('.rollendetail').waitFor();
    await sheet.locator('.sheet__head').getByText('Abendrot', { exact: true }).waitFor();
    assert.equal(new URL(page.url()).hash, '#/material');
    assert.deepEqual(errors, []);
    console.log('OK', width, 'Rollen, Reserven, Kontrast, Etikett und Hash-Link', scanned ? 'mit BarcodeDetector' : 'ohne BarcodeDetector');
  } finally { await page.close(); }
}

try {
  for (const [width, height] of [[2000, 993], [390, 844], [320, 640]]) await check(width, height);
} finally { await browser.close(); }
