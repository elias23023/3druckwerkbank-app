// Only generated triangles in the local demo. The real file and upload controls stay untouched.
import assert from 'node:assert/strict';
import { APP, pw, setTheme, tonOf, wetterRoute } from './lib.mjs';

const origin = new URL(APP);
assert(['localhost', '127.0.0.1', '[::1]'].includes(origin.hostname));
const browser = await pw.chromium.launch();
const a = [0, 0, 0], b = [24, 0, 0], c = [4, 17, 0], d = [7, 5, 28];
const faces = [[a, c, b], [a, b, d], [b, c, d], [c, a, d]];
const ascii = Buffer.from(['solid sample', ...faces.flatMap(face => [
  'facet normal 0 0 0', 'outer loop', ...face.map(point => 'vertex ' + point.join(' ')), 'endloop', 'endfacet',
]), 'endsolid sample'].join('\n'));
const binary = Buffer.alloc(84 + faces.length * 50);
binary.write('solid binary');
binary.writeUInt32LE(faces.length, 80);
faces.forEach((face, i) => face.flat().forEach((value, k) => binary.writeFloatLE(value, 96 + 50 * i + k * 4)));
const localName = 'Testmodell_nur_lokal_' + '1234567890'.repeat(7) + '.STL';

async function probe(page, mobile, tone) {
  const errors = [];
  const at = new Date('2026-12-17T12:40:00+01:00');
  page.setDefaultTimeout(12000);
  page.on('pageerror', e => errors.push(e.message));
  await page.clock.setFixedTime(at);
  await page.context().route('**/*', route => {
    const request = route.request(), url = new URL(request.url());
    if (!['GET', 'HEAD'].includes(request.method())) {
      errors.push('Unerwarteter Schreibversuch an ' + url.pathname);
      return route.abort();
    }
    if (url.origin !== origin.origin) return route.abort();
    if (url.pathname.startsWith('/api/')) return route.fulfill({ json: {} });
    return route.continue();
  });
  await wetterRoute(page, 'klar', +at);
  await page.addInitScript(() => {
    localStorage.setItem('3druckwerkbank:willkommen', '1');
    // Count only frames actually painted on the model canvas, not unrelated water effects.
    const paint = CanvasRenderingContext2D.prototype.putImageData;
    CanvasRenderingContext2D.prototype.putImageData = function (...args) {
      const result = paint.apply(this, args);
      if (this.canvas.closest('.modell__raum')) {
        this.canvas.dataset.frames = String(Number(this.canvas.dataset.frames || 0) + 1);
      }
      return result;
    };
  });
  await page.goto(APP + '/#/start');
  await page.waitForFunction(() => !!localStorage.getItem('3druckwerkbank:v1'));
  await setTheme(page, tone);
  await page.waitForSelector('.tk-day');
  assert.equal(await tonOf(page), tone);
  await page.goto(APP + '/#/projekte');
  if (mobile) await page.locator('.m-main .m-row--click:has(.progress)').first().click();
  else await page.getByRole('button', { name: /Projekt öffnen/ }).first().click();
  if (!mobile) await page.getByRole('button', {name:'3D', exact:true}).click();
  await page.getByRole('button', { name: /Dateien & 3D-Ansicht/ }).first().click();
  const panel = page.locator('.sheet .modell');
  await panel.waitFor();
  await page.evaluate(() => document.fonts.ready);
  const projectFiles = () => page.evaluate(() =>
    JSON.parse(localStorage.getItem('3druckwerkbank:v1')).state.projects.map(p => p.files));
  const before = await projectFiles();
  const choose = (buffer, name = localName) => panel.locator('input[type="file"]').setInputFiles({
    name, mimeType: 'application/octet-stream', buffer,
  });
  const button = name => panel.getByRole('button', { name, exact: true });
  // The glass buttons also have their own canvas. Only the visible model is a preview.
  const canvas = panel.locator('.modell__raum > canvas[role="group"]');
  async function frame(previous = 0) {
    await page.waitForFunction(last => {
      const el = document.querySelector('.modell__raum canvas');
      return document.querySelector('.modell [role="alert"]') ||
        (el && Number(el.dataset.frames) > last && el.width > el.clientWidth);
    }, previous);
    const error = panel.getByRole('alert');
    if (await error.count()) assert.fail(await error.innerText());
    return canvas.evaluate(el => {
      const data = el.getContext('2d').getImageData(0, 0, el.width, el.height).data;
      let hash = 1, pixels = 0;
      for (let i = 3; i < data.length; i += 4) {
        if (data[i]) pixels++;
        hash = Math.imul(hash ^ data[i] ^ data[i - 1], 16777619);
      }
      return { hash, pixels, count: Number(el.dataset.frames) };
    });
  }
  await choose(ascii);
  const original = await frame();
  assert(original.pixels > 1000);
  const details = await panel.locator('.modell__daten').innerText();
  assert.match(details, /24 × 17 × 28/);
  assert.match(details, /ASCII · 4 Dreiecke/);
  assert(await panel.evaluate(el => el.scrollWidth <= el.clientWidth + 1));
  assert(await page.locator('.sheet__body').evaluate(el => el.scrollWidth <= el.clientWidth + 1));
  for (const control of await panel.locator('.btn').all()) {
    const box = await control.boundingBox();
    assert(box && box.width >= 44 && box.height >= 44, JSON.stringify(box));
  }

  await canvas.press('ArrowRight');
  let latest = await frame(original.count);
  assert.notEqual(latest.hash, original.hash);
  await canvas.press('+');
  const zoomed = await frame(latest.count);
  assert(zoomed.pixels > latest.pixels);
  await canvas.press('0');
  latest = await frame(zoomed.count);
  assert.equal(latest.hash, original.hash);
  await canvas.scrollIntoViewIfNeeded();
  const rect = await canvas.boundingBox();
  const x = Math.round(rect.x + rect.width / 2), y = Math.round(rect.y + rect.height / 2);
  if (mobile) {
    const cdp = await page.context().newCDPSession(page);
    const touch = (type, ...touchPoints) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints });
    await touch('touchStart', { x, y });
    await touch('touchMove', { x: x + 52, y: y + 20 });
    await touch('touchEnd');
    const moved = await frame(latest.count);
    assert.notEqual(moved.hash, original.hash);
    await touch('touchStart', { id: 1, x: x - 30, y }, { id: 2, x: x + 30, y });
    await touch('touchMove', { id: 1, x: x - 45, y }, { id: 2, x: x + 45, y });
    await touch('touchEnd');
    await cdp.detach();
    latest = await frame(moved.count);
    assert(latest.pixels > moved.pixels);
  } else {
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + 65, y + 24, { steps: 4 });
    await page.mouse.up();
    latest = await frame(latest.count);
    assert.notEqual(latest.hash, original.hash);
  }
  await button('Ansicht zurücksetzen').click();
  latest = await frame(latest.count);
  assert.equal(latest.hash, original.hash);
  await button('Vergrößern').click();
  latest = await frame(latest.count);
  assert(latest.pixels > original.pixels);
  await button('Verkleinern').click();
  latest = await frame(latest.count);
  assert.equal(latest.hash, original.hash);
  await page.waitForTimeout(500);
  assert.equal(Number(await canvas.getAttribute('data-frames')), latest.count, 'Ruhe ohne weitere Bilder');

  await choose(Buffer.from('solid kaputt\nfacet'), 'kaputt.stl');
  await panel.getByRole('alert').waitFor();
  assert.match(await panel.getByRole('alert').innerText(), /unvollständig|ungültig/);
  assert.equal(await canvas.count(), 0);
  await choose(binary);
  assert.equal((await frame()).hash, original.hash);
  assert.match(await panel.locator('.modell__daten').innerText(), /Binär · 4 Dreiecke/);
  await button('Vorschau schließen').click();
  assert.equal(await canvas.count(), 0);
  await choose(ascii);
  await frame();
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !document.querySelector('.sheet'));
  assert.deepEqual(await projectFiles(), before);
  assert(!await page.evaluate(name => JSON.stringify(localStorage).includes(name), localName));
  assert.deepEqual(errors, []);
  console.log('OK', page.viewportSize().width, tone, 'STL, Tiefenbild, Bedienung, Ruhe, Fehler und Datenschutz');
}

try {
  for (const [width, height] of [[2000, 993], [390, 844]]) {
    for (const tone of ['klar', 'dunkel']) {
      const mobile = width === 390;
      const page = await browser.newPage({ viewport: { width, height }, reducedMotion: 'reduce',
        isMobile: mobile, hasTouch: mobile, timezoneId: 'Europe/Vienna', serviceWorkers: 'block' });
      try { await probe(page, mobile, tone); }
      finally { await page.close(); }
    }
  }
} finally {
  await browser.close();
}
