// Isolated mobile carousel. No login, printer or live weather.
import assert from 'node:assert/strict';
import { APP, pw, wetterRoute } from './lib.mjs';
const origin = new URL(APP);
assert(['localhost', '127.0.0.1', '[::1]'].includes(origin.hostname));
const browser = await pw.chromium.launch();

async function check(density, night, mode = 'auto', missing = false, saveData = false) {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: density,
    locale: 'de-AT', timezoneId: 'Europe/Vienna', serviceWorkers: 'block', reducedMotion: 'reduce', hasTouch: true });
  page.setDefaultTimeout(12000);
  const now = new Date(night ? '2026-12-16T22:20:00+01:00' : '2026-12-16T12:20:00+01:00');
  await page.clock.setFixedTime(now);
  await page.addInitScript(({ mode, saveData }) => {
    localStorage.setItem('3druckwerkbank:willkommen', '1');
    localStorage.setItem('3druckwerkbank:inselbilder', mode);
    Object.defineProperty(navigator, 'connection', {value: {saveData}});
  }, { mode, saveData });
  const requests = [];
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== origin.origin) return route.abort();
    if (url.pathname.startsWith('/api/')) return route.fulfill({ json: {} });
    if (url.pathname.startsWith('/img/insel-')) {
      requests.push(url.pathname);
      if (missing && url.pathname.endsWith('-640.webp')) return route.abort();
    }
    return route.continue();
  });
  await wetterRoute(page, 'klar', +now);
  await page.goto(APP + '/#/start', {waitUntil:'domcontentloaded'});
  const pictures = page.locator('.m-islands img');
  await pictures.first().waitFor();
  await page.waitForFunction(() => {
    const imgs = [...document.querySelectorAll('.m-islands img')];
    return imgs.length === 6 && imgs.every(img => img.complete && img.naturalWidth);
  });
  const loaded = await pictures.evaluateAll(imgs => imgs.map(i => [new URL(i.currentSrc).pathname, i.naturalWidth]));
  const large = missing || mode === 'sparsam' || saveData ? 0 : mode === 'fein' || density === 3 ? 6 : density === 2 ? 1 : 0;
  for (const [i, [src, width]] of loaded.entries()) {
    assert.equal(src.includes('-nacht-'), night);
    assert.equal(width, i < large ? 640 : 256);
    assert.equal(requests.filter(path => path === src).length, 1);
  }
  assert(requests.length <= (missing ? 14 : 9), 'Unexpected additional downloads');   // (Runde 3) + the night picture of an island whose lamps are on by day (IslandNav.tsx: the dryer of the example runs)
  console.log('OK', night ? 'Nacht' : 'Tag', density, mode, 'große Inseln', large, missing ? 'Ersatzbild' : saveData ? 'Datensparen' : '');
  await page.close();
}

try {
  for (const night of [false, true]) {
    for (const density of [1, 2, 3]) await check(density, night);
    await check(3, night, 'fein', true);
  }
  await check(1, false, 'fein');
  await check(3, false, 'sparsam');
  await check(3, true, 'auto', false, true);
} finally { await browser.close(); }
