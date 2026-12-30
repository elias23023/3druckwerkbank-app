// One private browser context per case. Only the local demo project is ever edited.
import assert from 'node:assert/strict';
import { APP, pw, setTheme, tonOf, wetterRoute } from './lib.mjs';

const origin = new URL(APP);
assert(['localhost', '127.0.0.1', '[::1]'].includes(origin.hostname));
const kurz = 'Sensorhalter Garten';
const lang = kurz + ' – Bodenfeuchtesensorhalterung mit Schnellspannmechanismus für das Gewächshaus am Hochbeet';
const browser = await pw.chromium.launch();

// Inspect the rendered boxes, independent of how the action row and project details are grouped.
async function layout(feld, name, fall) {
  await feld.getByRole('heading', { name, exact: true }).waitFor();
  const fehler = await feld.evaluate(async (el, lang) => {
    await document.fonts.ready;
    el.scrollIntoView({ block: 'center', behavior: 'instant' });
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    const box = el.getBoundingClientRect(), fehler = [];
    const kurz = n => (n.getAttribute('aria-label') || n.textContent.trim() || n.className).slice(0, 27);
    const trifft = (a, b) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > 2 &&
      Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 2;
    if (box.left < -1 || box.right > innerWidth + 1 || el.scrollWidth > el.clientWidth + 2) fehler.push('Feld zu breit');
    const teile = [...el.querySelectorAll('h1,h2,h3,p,.desc,button,select,.progress,.chip,.pill,b,span.small')]
      .filter(n => n.getBoundingClientRect().width && !n.parentElement.closest('button,select'));
    for (const [i, n] of teile.entries()) {
      const r = n.getBoundingClientRect();
      if (r.left < box.left - 2 || r.right > box.right + 2 || r.top < box.top - 2 || r.bottom > box.bottom + 2)
        fehler.push('Außerhalb: ' + kurz(n));
      // Die Wasseroberfläche ist rundum 14 px größer als der Knopf. Nur seine Beschriftung prüfen.
      if (n.matches('button:has(> canvas.w3-drop)')) {
        const range = document.createRange();
        for (const child of n.childNodes) {
          if (child.nodeType !== Node.TEXT_NODE || !child.textContent.trim()) continue;
          range.selectNodeContents(child);
          const rect = range.getBoundingClientRect();
          if (rect.left < r.left - 1 || rect.right > r.right + 1) fehler.push('Beschriftung: ' + kurz(n));
        }
      } else if (n.clientWidth && n.scrollWidth > n.clientWidth + 2) fehler.push('Überbreite: ' + kurz(n));
      if (lang && n.matches('h1,h2,h3') && n.textContent.includes('Sensorhalter Garten') &&
          r.height < parseFloat(getComputedStyle(n).fontSize) * 1.7) fehler.push('Langer Name ohne Umbruch');
      for (const m of teile.slice(0, i)) {
        if (!m.contains(n) && trifft(r, m.getBoundingClientRect())) fehler.push(kurz(n) + ' überdeckt ' + kurz(m));
      }
    }
    for (const n of document.querySelectorAll('.side-panel-l,.side-panel-r,.topbar,.dock,.carousel-nav'))
      if (trifft(box, n.getBoundingClientRect())) fehler.push('Kollision: ' + n.className);
    // Can each button be reached? It is brought into view first: a card taller than the room between the bars has its last
    // button under the strip of the running print or the tabs until one scrolls (320 px, a name of a hundred letters).
    for (const n of teile.filter(n => n.matches('button,select'))) {
      let r = n.getBoundingClientRect();
      const frei = () => n.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
      if (!frei()) {
        n.scrollIntoView({ block: 'center', behavior: 'instant' });
        await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
        r = n.getBoundingClientRect();
        if (!frei()) fehler.push('Verdeckt: ' + kurz(n));
      }
    }
    return fehler;
  }, name === lang);
  assert.deepEqual(fehler, [], fall + ' · ' + name + ': ' + fehler.join(', '));
}

async function pruefe(width, height, ton) {
  const mobil = width < 900, fall = width + ' ' + ton;
  const page = await browser.newPage({ viewport: { width, height }, hasTouch: mobil, reducedMotion: 'reduce',
    timezoneId: 'Europe/Vienna', locale: 'de-AT', serviceWorkers: 'block' });
  try {
    page.setDefaultTimeout(12000);
    const fehler = [];
    page.on('pageerror', e => fehler.push(e.message));
    const now = new Date('2026-12-17T12:40:00+01:00');
    await page.clock.setFixedTime(now);
    await page.addInitScript(() => {
      localStorage.setItem('3druckwerkbank:bereich', 'demo');
      localStorage.setItem('3druckwerkbank:willkommen', '1');
    });
    await page.route('**/*', route => {
      const url = new URL(route.request().url());
      if (url.origin !== origin.origin) return route.abort();
      if (url.pathname === '/api' || url.pathname.startsWith('/api/')) return route.fulfill({ json: {} });
      return route.continue();
    });
    await wetterRoute(page, 'klar', +now);
    const liste = origin.origin + '/#/projekte';
    await page.goto(liste, { waitUntil: 'networkidle' });
    await page.waitForFunction(() => !!localStorage.getItem('3druckwerkbank:v1'));
    await setTheme(page, ton);
    assert.equal(await tonOf(page), ton);
    const taste = (ort, name) => ort.getByRole('button', { name });
    const klick = ziel => mobil ? ziel.tap() : ziel.click();
    const ende = () => page.waitForFunction(() => !history.state?.wbBogen && !document.querySelector('.sheet'));
    const feld = mobil ? page.locator('.m-card').filter({ has: taste(page, /Bearbeiten/i) }).first() : page.locator('.project-hero');
    const eingabe = page.getByPlaceholder('z. B. Sensorhalter Garten');
    const neu = taste(mobil ? page.locator('.m-main') : feld, /^(Neu|Neues Projekt)$/i);
    await klick(neu);
    await page.locator('.sheet__head h2', { hasText: 'Neues Projekt' }).waitFor();
    assert.equal(await eingabe.inputValue(), '');
    await klick(taste(page.locator('.sheet__foot'), /^Abbrechen$/));
    await ende();
    if (!mobil) {
      await layout(feld, kurz, fall);
      const stern = taste(feld, /Favorit/i);
      assert.equal(await stern.getAttribute('aria-pressed'), 'true');
      for (const an of ['false', 'true']) {
        await klick(stern);
        assert.equal(await stern.getAttribute('aria-pressed'), an);
      }
    }
    await klick(mobil ? page.locator('.m-main').getByText(kurz, { exact: true }) : taste(feld, /öffnen/i));
    await page.waitForURL(liste + '/p-sensorhalter');
    if (mobil) await layout(feld, kurz, fall);
    else {
      await page.locator('.feld-kopf h1', { hasText: kurz }).waitFor();
      await page.goto(liste);
    }
    await klick(taste(feld, /Bearbeiten/i));
    await page.locator('.sheet__head h2', { hasText: 'Projekt bearbeiten' }).waitFor();
    assert.equal(await eingabe.inputValue(), kurz);
    await eingabe.fill(lang);
    await klick(taste(page.locator('.sheet__foot'), /^Speichern$/));
    await ende();
    // Measure the persisted project without the temporary "Projekt gespeichert" toast over its actions.
    await page.reload({ waitUntil: 'networkidle' });
    await layout(feld, lang, fall);
    if (!mobil) {
      await klick(taste(feld, /kopieren|duplizieren/i));
      await feld.getByRole('heading', { name: lang + ' (Kopie)', exact: true }).waitFor();
      assert.equal(await taste(feld, /Favorit/i).getAttribute('aria-pressed'), 'false');
    }
    assert.deepEqual(fehler, [], fall);
    console.log('OK · Projektglas', fall);
  } finally { await page.close(); }
}

try {
  // (1680 x 1050: a common laptop on the fixed stage, which begins at 1600 x 906. Right at that border a name of a hundred letters pushes the row of
  // chips under the edge of the sign, where it is cut off: known, not an overlap one can see)
  for (const [w, h] of [[2000, 993], [1680, 1050], [1280, 800], [390, 844], [320, 740]])
    for (const ton of ['klar', 'dunkel']) await pruefe(w, h, ton);
} finally { await browser.close(); }
