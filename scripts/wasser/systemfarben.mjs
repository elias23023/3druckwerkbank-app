// Nur lokale Beispieldaten. Systemfarben und Flüssigglas im selben Dokument prüfen.
import assert from 'node:assert/strict';
import { APP, pw, rgb, setTheme, tonOf, wetterRoute } from './lib.mjs';

const origin = new URL(APP);
assert(['localhost', '127.0.0.1', '[::1]'].includes(origin.hostname));
const browser = await pw.chromium.launch();
const failures = [];

async function probe(page, width, tone) {
  const mobile = width === 390;
  const bar = page.locator(mobile ? '.m-tabs' : '.dock');
  const check = (ok, label, actual) => {
    if (!ok) failures.push([width, tone, label, actual]);
  };
  page.on('pageerror', err => check(false, 'Seitenfehler', err.message));
  const at = new Date('2026-12-17T12:40:00+01:00');
  await page.clock.setFixedTime(at);
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== origin.origin) return route.abort();
    if (url.pathname.startsWith('/api/')) return route.fulfill({ json: {} });
    return route.continue();
  });
  await wetterRoute(page, 'klar', +at);
  await page.addInitScript(() => localStorage.setItem('3druckwerkbank:willkommen', '1'));
  await page.goto(APP + '/#/start');
  await page.waitForFunction(() => !!localStorage.getItem('3druckwerkbank:v1'));
  await setTheme(page, tone);
  await page.waitForSelector('.tk-day');
  await page.evaluate(() => document.fonts.ready);
  assert.equal(await tonOf(page), tone);
  assert(await page.evaluate(() => matchMedia('(forced-colors: active) and (prefers-reduced-motion: reduce)').matches));

  async function focus(control, label) {
    // Nach einer Mausaktion zunächst in den Tastaturmodus wechseln.
    await page.keyboard.press('Tab');
    await control.focus();
    const state = await control.evaluate(el => {
      const s = getComputedStyle(el);
      return { visible: el.matches(':focus-visible'), width: parseFloat(s.outlineWidth),
        style: s.outlineStyle, color: s.outlineColor };
    });
    check(state.visible && state.width >= 2 && state.style !== 'none' &&
      state.color !== 'rgba(0, 0, 0, 0)', 'Fokus ' + label, state);
  }

  async function marker(control, label, normal = false) {
    await control.waitFor();
    const state = await control.evaluate(el => {
      const s = getComputedStyle(el, '::before');
      const line = edge => parseFloat(s[edge + 'Width']) >= 1 &&
        !['none', 'hidden'].includes(s[edge + 'Style']) && s[edge + 'Color'] !== 'rgba(0, 0, 0, 0)';
      return { visible: !['none', 'normal'].includes(s.content) && s.display !== 'none' &&
        s.visibility === 'visible' && Number(s.opacity) > 0 && parseFloat(s.width) > 0 && parseFloat(s.height) > 0,
        line: line('outline') || line('borderTop'), gradient: s.backgroundImage.includes('gradient(') };
    });
    check(state.visible && (normal ? state.gradient : state.line), label, state);
  }

  const projects = bar.locator('button').filter({ hasText: 'Projekte' });
  await focus(projects, 'Navigation');
  await projects.press('Space');
  const progress = page.locator(mobile ? '.m-main .progress' : '.project-hero .progress').first();
  await page.waitForFunction(() => [...document.querySelectorAll('.dock button, .m-tabs button')].some(b => b.getAttribute('aria-current') === 'page' && b.textContent.includes('Projekte')));   // (the page before has a bar of progress as well)
  await progress.waitFor();
  assert.equal(await projects.getAttribute('aria-current'), 'page');
  await marker(bar, 'Markierung Projekte');
  const offset = await bar.evaluate(el => {
    const s = getComputedStyle(el, '::before');
    const b = el.querySelector('button[aria-current="page"]').getBoundingClientRect();
    const dx = s.transform === 'none' ? 0 : new DOMMatrixReadOnly(s.transform).m41;
    return el.getBoundingClientRect().left + parseFloat(s.left) + dx + parseFloat(s.width) / 2 - b.left - b.width / 2;
  });
  check(Math.abs(offset) <= 2, 'Markierung über Projekte in px', offset);

  // Systemfarben können zwei unterschiedliche CSS-Farben im Bild gleich aussehen lassen.
  const fraction = await progress.evaluate(el => el.querySelector('i').getBoundingClientRect().width / el.getBoundingClientRect().width);
  assert(fraction > 0 && fraction < 1, 'Beispielprojekt mit teilweise gefülltem Balken nötig');
  const { data, w, h } = await rgb(await progress.screenshot());
  const pixel = x => {
    const i = 3 * (Math.floor(h / 2) * w + Math.floor(x * w));
    return [...data.subarray(i, i + 3)];
  };
  const filled = pixel(fraction / 2), empty = pixel((1 + fraction) / 2);
  check(filled.some((v, i) => Math.abs(v - empty[i]) > 35), 'Fortschrittsbalken', { filled, empty });

  if (mobile) {
    await page.locator('.m-main .m-row--click:has(.progress)').first().click();
    await page.getByRole('button', { name: 'Meilensteine: alles anzeigen', exact: true }).click();
  } else {
    await marker(page.locator('.feld-kopf .pills > button.pill--on').first(), 'Projektfilter');
    await focus(page.locator('.feld-kopf select.filter-select').first(), 'Projektauswahl');
    await page.getByRole('button', { name: /Projekt öffnen/ }).first().click();
    await page.locator('.panel__head').filter({ hasText: 'Meilensteine' }).locator('[title="Alles anzeigen"]').click();
  }
  const tick = page.locator('.sheet .check').first();
  await focus(tick, 'Meilenstein');
  const before = await tick.getAttribute('aria-pressed');
  await tick.press('Space');
  assert.equal(await tick.getAttribute('aria-pressed'), String(before !== 'true'));
  if (before === 'true') await tick.press('Space');
  await marker(tick, 'Markierung erledigter Meilenstein');
  check(await tick.locator('svg path').isVisible(), 'Haken im Meilenstein', before);
  const tab = page.locator('.sheet .tabs > button').filter({ hasText: 'Aufgaben' });
  await focus(tab, 'Reiter');
  await tab.press('Space');
  assert.equal(await tab.getAttribute('aria-pressed'), 'true');
  await marker(page.locator('.sheet .tabs > button.on'), 'Reiter Aufgaben');
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !history.state?.wbBogen && !document.querySelector('.sheet'));

  if (mobile) {
    await page.goto(APP + '/#/material');
    await marker(page.locator('.m-main .pills > button.pill--on').first(), 'Materialfilter');
    await page.locator('.m-head [aria-label="Konto und Einstellungen"]').click();
    await page.locator('.sheet .menue-row').filter({ hasText: 'Einstellungen' }).click();
  } else {
    await page.locator('.topbar [aria-label="Einstellungen"]').click();
  }
  await focus(page.locator('.sheet .field input.input').first(), 'Textfeld');
  const glass = page.getByRole('group', { name: 'Glas für Tageskarte und Ideenfeld' })
    .getByRole('button', { name: 'Flüssigglas', exact: true });
  await focus(glass, 'Umschalter');
  await glass.press('Space');
  assert.equal(await glass.getAttribute('aria-pressed'), 'true');
  await marker(glass, 'Umschalter Flüssigglas');
  const range = page.locator('.sheet input.range').first();
  await focus(range, 'Regler');
  const appearance = await range.evaluate(el => getComputedStyle(el).appearance);
  check(appearance !== 'none' && await range.isVisible(), 'Nativer Regler', appearance);
  const value = await range.inputValue();
  await range.press('ArrowRight');
  assert.notEqual(await range.inputValue(), value);

  await page.emulateMedia({ forcedColors: 'none', reducedMotion: 'reduce' });
  assert(await page.evaluate(() => matchMedia('(forced-colors: none) and (prefers-reduced-motion: reduce)').matches));
  await marker(glass, 'Wasserblase am Umschalter nach Rückkehr', true);
  await page.locator('.sheet__head [aria-label="Schließen"]').click();
  await page.waitForFunction(() => !document.querySelector('.sheet'));
  await marker(bar, 'Wasserblase in der Navigation nach Rückkehr', true);
}

try {
  for (const [width, height] of [[2000, 993], [390, 844]]) {
    for (const tone of ['klar', 'dunkel']) {
      const page = await browser.newPage({ viewport: { width, height }, forcedColors: 'active',
        colorScheme: tone === 'klar' ? 'light' : 'dark', reducedMotion: 'reduce',
        timezoneId: 'Europe/Vienna', serviceWorkers: 'block' });
      page.setDefaultTimeout(12000);
      try {
        await probe(page, width, tone);
      } catch (error) {
        failures.push([width, tone, error.stack]);
      } finally {
        await page.close();
      }
    }
  }
  assert.equal(failures.length, 0, JSON.stringify(failures, null, 2));
  console.log('OK Systemfarben und Rückkehr zum Flüssigglas, Desktop und Handy, hell und dunkel');
} finally {
  await browser.close();
}
