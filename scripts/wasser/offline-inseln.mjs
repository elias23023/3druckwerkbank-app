// Run against the local production preview. Each direction starts with an empty browser profile.
import assert from 'node:assert/strict';
import { APP, pw } from './lib.mjs';

const origin = new URL(APP);
assert(['localhost', '127.0.0.1', '[::1]'].includes(origin.hostname));
const islands = ['archiv', 'druck', 'heute', 'material', 'projekte', 'wetter'];
const browser = await pw.chromium.launch();

async function check(width, height, startNight) {
  const mobile = width === 390;
  const selector = mobile ? '.m-islands img' : '.island__img:not(.island__licht)';
  const context = await browser.newContext({
    viewport: { width, height }, hasTouch: mobile, timezoneId: 'Europe/Vienna', reducedMotion: 'reduce',
  });
  try {
    let offline = false;
    const downloads = new Set();
    await context.route('**/*', route => {
      const url = new URL(route.request().url());
      if (offline || url.origin !== origin.origin || url.pathname === '/api' || url.pathname.startsWith('/api/')) return route.abort();
      if (url.pathname.startsWith('/img/')) downloads.add(url.href);
      return route.continue();
    });
    const page = await context.newPage();
    page.setDefaultTimeout(16000);
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.addInitScript(() => {
      localStorage.setItem('3druckwerkbank:willkommen', '1');
      localStorage.setItem('3druckwerkbank:bereich', 'echt');
      if (!localStorage.getItem('3druckwerkbank:inselbilder')) localStorage.setItem('3druckwerkbank:inselbilder', 'sparsam');
    });

    // currentSrc gives the requested URL. A small canvas also identifies the picture actually displayed.
    async function reload(night, fine) {
      const label = [width, offline ? 'offline' : 'online', night ? 'Nacht' : 'Tag', fine ? 'Fein' : 'Sparsam'].join(' ');
      const response = await page.reload({ waitUntil: 'domcontentloaded' });
      assert(response.fromServiceWorker(), label + ' ohne Service Worker');
      assert.equal(await page.evaluate(() => navigator.onLine), !offline, label);
      await page.waitForFunction(sel => {
        const imgs = [...document.querySelectorAll(sel)];
        return imgs.length === 6 && imgs.every(img => img.complete && img.naturalWidth && img.checkVisibility({ opacityProperty: true }));
      }, selector);
      const pictures = await page.locator(selector).evaluateAll(imgs => imgs.map(img => {
        const canvas = document.createElement('canvas');
        canvas.width = canvas.height = 24;
        canvas.getContext('2d').drawImage(img, 0, 0, 24, 24);
        return { url: img.currentSrc, pixels: canvas.toDataURL() };
      }));
      const result = {};
      for (const pic of pictures) {
        const match = /^\/img\/insel-([a-z]+)(-nacht)?-(\d+)\.webp$/.exec(new URL(pic.url).pathname);
        assert(match, label + ' ' + pic.url);
        const [, id, light, size] = match;
        assert.equal(!!light, night, label + ' ' + id);
        if (mobile) assert.equal(+size, fine ? 640 : 256, label + ' ' + id);
        else assert(fine ? +size >= 640 : +size <= 640, label + ' ' + id);
        result[id] = pic;
      }
      assert.deepEqual(Object.keys(result).sort(), islands, label);
      // The worker writes to Cache Storage asynchronously after returning the response.
      if (!offline) await page.waitForFunction(async urls =>
        (await Promise.all(urls.map(url => caches.match(url)))).every(Boolean), pictures.map(pic => pic.url));
      return result;
    }

    async function background() {
      const selector = mobile ? '.m-bg img' : '.land img';
      await page.waitForFunction(sel => {
        const img = document.querySelector(sel);
        return img?.complete && img.naturalWidth;
      }, selector);
      return page.locator(selector).first().evaluate(async img => {
        const canvas = document.createElement('canvas');
        canvas.width = canvas.height = 24;
        canvas.getContext('2d').drawImage(img, 0, 0, 24, 24);
        return { url: img.currentSrc, pixels: canvas.toDataURL(), stored: !!(await caches.match(img.currentSrc)) };
      });
    }

    const cached = () => page.evaluate(async () => {
      const keys = await caches.keys();
      const entries = await Promise.all(keys.map(async key => (await caches.open(key)).keys()));
      return entries.flat().map(req => req.url).filter(url => new URL(url).pathname.startsWith('/img/insel-')).sort();
    });

    await page.clock.setFixedTime(new Date(startNight ? '2026-12-16T22:10:00+01:00' : '2026-12-16T12:10:00+01:00'));
    await page.goto(origin.origin + '/#/start');
    await page.waitForFunction(() => !!navigator.serviceWorker.controller);
    const warm = await reload(startNight, false);
    const sky = await background();
    await page.waitForFunction(url => caches.match(url).then(Boolean), sky.url);
    const originalKeys = await cached();
    // Every file on the page is kept, and nothing but these islands. (The small 256 file of the main island may lie there as well: Island.tsx
    // shows it until the large one is there, and the first look at the page may have fetched another width.)
    const kept = new Set(originalKeys);
    assert(islands.every(id => kept.has(warm[id].url)), JSON.stringify(originalKeys));
    assert(originalKeys.every(url => islands.some(id => new URL(url).pathname.startsWith(`/img/insel-${id}-`))), JSON.stringify(originalKeys));

    offline = true;
    await context.setOffline(true);
    await page.evaluate(() => localStorage.setItem('3druckwerkbank:inselbilder', 'fein'));
    const fine = await reload(startNight, true);
    assert(islands.some(id => fine[id].url !== warm[id].url), 'Fein muss eine größere Datei anfordern');
    await page.clock.setFixedTime(new Date(startNight ? '2026-12-17T12:10:00+01:00' : '2026-12-16T22:10:00+01:00'));
    const switched = await reload(!startNight, true);
    const spare = await background();
    assert.notEqual(spare.url, sky.url);
    assert.equal(spare.pixels, sky.pixels);
    assert.equal(spare.stored, false);
    for (const id of islands) {
      assert(fine[id].pixels === warm[id].pixels, id + ' falscher Ersatz bei Qualitätswechsel');
      assert(switched[id].pixels === warm[id].pixels, id + ' falscher Ersatz bei Tageswechsel');
    }
    assert.deepEqual(await cached(), originalKeys, 'Kein Ersatzbild unter einer fremden URL speichern');

    downloads.clear();
    offline = false;
    await context.setOffline(false);
    const online = await reload(!startNight, true);
    const original = await background();
    assert.equal(original.url, spare.url);
    assert(downloads.has(original.url), 'Originaler Himmel fehlt');
    assert.notEqual(original.pixels, spare.pixels);
    for (const id of islands) {
      assert.equal(online[id].url, switched[id].url);
      assert(downloads.has(online[id].url), id + ' Original wurde nicht geladen');
      assert(online[id].pixels !== switched[id].pixels, id + ' zeigt noch das Ersatzbild');
    }
    assert.deepEqual(errors, []);
    console.log('OK', width, startNight ? 'Nacht → Tag' : 'Tag → Nacht', 'Sparsam → Fein, Himmel und 6 Offline-Inseln, Originale nach Rückkehr');
  } finally { await context.close(); }
}

try {
  for (const [width, height] of [[2000, 993], [390, 844]]) {
    for (const startNight of [true, false]) await check(width, height, startNight);
  }
} finally { await browser.close(); }
