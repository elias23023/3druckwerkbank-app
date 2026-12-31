// Start page regression check against a local preview. No account or real weather required.
// WASSER_APP=http://127.0.0.1:4173 node scripts/wasser/licht.mjs
import assert from 'node:assert/strict';
import { APP, pw, setTheme, tonOf, wetterRoute } from './lib.mjs';

const origin = new URL(APP);
assert(['localhost', '127.0.0.1', '[::1]'].includes(origin.hostname), 'Use a local preview');
const browser = await pw.chromium.launch();
const errors = [];
async function open(width, height, { night = false, empty = false, motion = false } = {}) {
  const page = await browser.newPage({
    viewport: { width, height }, hasTouch: width < 900, timezoneId: 'Europe/Vienna', locale: 'de-AT',
    reducedMotion: motion ? 'no-preference' : 'reduce', serviceWorkers: 'block',
  });
  page.setDefaultTimeout(12000);
  page.on('pageerror', e => errors.push(e.message));
  const now = new Date(night ? '2026-12-17T21:40:00+01:00' : '2026-12-17T12:40:00+01:00');
  await page.clock.setFixedTime(now);
  await page.addInitScript(empty => {
    localStorage.setItem('3druckwerkbank:willkommen', '1');
    if (empty) localStorage.setItem('3druckwerkbank:bereich', 'echt');
  }, empty);
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== origin.origin) return route.abort();
    if (url.pathname.startsWith('/api/')) return route.fulfill({ json: {} });
    return route.continue();
  });
  await wetterRoute(page, motion ? 'regen' : 'klar', +now);
  await page.goto(APP + '/#/start', { waitUntil: 'domcontentloaded' });
  await page.waitForSelector(empty ? '.tk .kein-ort' : '.tk-day__turn');
  await page.evaluate(() => document.fonts.ready);
  return page;
}

async function checkPage(page, mobile) {
  const text = page.locator(mobile ? '.tk__quote-text' : '.feld-spruch__text');
  const turn = page.locator('.blatt__wende');
  await turn.waitFor();
  const rim = page.locator('.tk > .lichtsaum');
  assert.equal(await rim.count(), 1);
  assert.equal(await page.locator('.lichtsaum').count(), 2);
  assert.equal(await rim.evaluate(el => getComputedStyle(el).pointerEvents), 'none');
  await page.locator('.tk__clock').hover();
  assert.equal(await rim.evaluate(el => el.style.getPropertyValue('--licht-x')), '');
  assert.match(await page.locator('.tk-day__event').innerText(), /^(Noch \d.* hell|Sonnenaufgang in \d.*)$/);
  assert.equal(await page.locator('.tk-day__event').evaluate(el => el.scrollWidth <= el.clientWidth + 1), true);
  assert.match(await page.locator('.tk-day__bild').evaluate(el => getComputedStyle(el, '::before').backgroundImage), /sonnenpfad-(fruehling|sommer|herbst|winter)-/);
  assert.match(await page.locator('.blatt-landschaft').evaluate(el => getComputedStyle(el, '::before').backgroundImage), /ideenfenster/);
  assert.equal(await turn.getAttribute('aria-label'), 'Tagwerk zeigen');
  assert.equal(await page.locator('.blatt-fenster').getAttribute('data-abend'), 'false');
  assert.equal(await page.locator('.tk-himmel video').count(), 0);
  assert.equal(await page.locator('.start-weekday:visible, .tk__date b:visible').count(), 1);
  assert.equal(await page.locator('.start-weekday:visible, .tk__date b:visible').innerText(), 'Donnerstag');
  if (!mobile) {
    assert.equal(await page.locator('.island__tafel b').count(), 6);
    const search = await page.locator('.topbar__search').boundingBox();
    const day = await page.locator('.start-weekday').boundingBox();
    const top = await page.locator('.island').evaluateAll(nodes => Math.min(...nodes.map(n => n.getBoundingClientRect().top)));
    assert(search.y + search.height < day.y && day.y + day.height < top, 'Weekday must fit between search and Heute');
  }
  const quote = await text.textContent();
  const activate = () => mobile ? turn.tap() : turn.press('Enter');
  await activate();
  await page.waitForSelector('[data-turn="tagwerk"]');
  assert.equal(await page.locator('.blatt-fenster').evaluate(el => getComputedStyle(el).opacity), '1');
  assert.notEqual(await text.textContent(), quote);
  assert.equal(await turn.getAttribute('aria-label'), 'Spruch des Tages zeigen');
  assert.equal(await turn.evaluate(b => getComputedStyle(b.parentElement).animationName), 'none');
  await activate();
  await page.waitForSelector('[data-turn="spruch"]');
  assert.equal(await text.textContent(), quote);
  assert(await page.locator('.feld-spruch, .tk__quote').evaluateAll(els =>
    els.every(e => e.scrollWidth <= e.clientWidth + 2 && e.scrollHeight <= e.clientHeight + 2)), 'Card overflow');
  // the picture of the card runs to its edges on purpose: here every word and button must be inside
  assert.deepEqual(await page.locator('.tk').evaluate(card => { const c = card.getBoundingClientRect(); const out = [];
    const w = document.createTreeWalker(card, NodeFilter.SHOW_TEXT); while (w.nextNode()) { if (!w.currentNode.data.trim()) continue; const r = document.createRange(); r.selectNodeContents(w.currentNode); const b = r.getBoundingClientRect(); if (b.width > 1 && (b.left < c.left + 8 || b.right > c.right - 8 || b.top < c.top || b.bottom > c.bottom - 4)) out.push(w.currentNode.data); }
    for (const e of card.querySelectorAll('button')) { const b = e.getBoundingClientRect(); if (b.width && b.bottom > c.bottom) out.push(e.className); } return out; }), [], 'Card overflow');
}

// Read the computed fill, since the generic panel rule used to override both cards.
async function checkGlass(page, mobile) {
  const cards = page.locator(mobile ? '.tk, .tk__quote' : '.tk, .feld-spruch');
  const opacity = () => cards.evaluateAll(els => els.map(el => {
    const color = getComputedStyle(el).backgroundColor;
    return color.startsWith('rgba(') ? parseFloat(color.split(',').pop()) : 1;
  }));
  const choose = async (name, label = 'Glas und Kontrast') => {
    if (mobile) {
      await page.getByRole('button', {name:'Konto und Einstellungen', exact:true}).tap();
      await page.locator('.sheet .menue-row', {hasText:'Einstellungen'}).tap();
    } else await page.getByRole('button', {name:'Einstellungen', exact:true}).click();
    const field = page.getByRole('group', {name:label, exact:true});
    const button = field.getByRole('button', { name, exact:true });
    if (mobile) await button.tap(); else await button.press('Enter');
    assert.equal(await button.getAttribute('aria-pressed'), 'true');
    const sample = page.locator('.glasprobe__fenster');
    await sample.waitFor();
    assert.match(await sample.locator('.glasprobe__zeit').innerText(), /\d{1,2}:\d{2}/);
    assert(await sample.evaluate(el => el.scrollWidth <= el.clientWidth + 1 && !el.querySelector('video, canvas')));
    const alpha = await sample.evaluate(el => {
      const color = getComputedStyle(el).backgroundColor;
      return color.startsWith('rgba(') ? parseFloat(color.split(',').pop()) : 1;
    });
    const more = name === 'Mehr Kontrast' || (name !== 'Flüssigglas' && reduced);
    assert(more ? alpha > .9 : alpha < .6, 'Vorschau nach ' + name);
    assert(await field.locator('button').evaluateAll(bs => bs.every(b => b.scrollWidth <= b.clientWidth + 1)));
    await page.locator('.sheet__head [aria-label="Schließen"]').click();
    await page.waitForSelector('.sheet', {state:'detached'});
  };
  const settings = () => page.evaluate(() => JSON.parse(localStorage.getItem('3druckwerkbank:v1')).state.settings);
  const before = await settings();
  const initial = await opacity();
  const reduced = await page.evaluate(() => matchMedia('(prefers-reduced-transparency: reduce)').matches);
  assert.equal(initial.length, 2);
  assert(initial.every(a => reduced ? a > .9 : a < .6));
  await choose('Mehr Kontrast');
  assert((await opacity()).every(a => a > .9));
  assert(await cards.evaluateAll(els => els.every(el => getComputedStyle(el).backdropFilter === 'none')));
  await page.reload({waitUntil:'domcontentloaded'});
  await page.waitForSelector('.tk-day');
  assert((await opacity()).every(a => a > .9));
  await choose('Flüssigglas');
  assert((await opacity()).every(a => a < .6));
  await choose('System');
  assert.deepEqual(await opacity(), initial);
  assert.equal(await page.evaluate(() => localStorage.getItem('3druckwerkbank:kartenglas')), null);
  const quality = 'Bildqualität der sechs Hauptinseln';
  const hero = page.locator(mobile ? '.m-islands img' : '.island__img[src*="insel-heute-"]').first();
  await choose('Fein', quality);
  await page.waitForFunction(selector => {
    const img = document.querySelector(selector);
    return img?.complete && img.naturalWidth && img.currentSrc.includes(selector.startsWith('.m-') ? '-640.webp' : '-1254.webp');
  }, mobile ? '.m-islands img' : '.island__img[src*="insel-heute-"]');
  await choose('Sparsam', quality);
  await page.reload({waitUntil:'domcontentloaded'});
  await hero.evaluate(img => img.decode());
  assert.match(await hero.evaluate(img => img.currentSrc), mobile ? /-256\.webp/ : /-640\.webp/);
  await choose('Automatisch', quality);
  assert.equal(await page.evaluate(() => localStorage.getItem('3druckwerkbank:inselbilder')), null);
  // (only what stood there before: the store writes a setting that had no value yet with its default, e.g. season "auto", on its next save)
  const after = await settings();
  assert.deepEqual(Object.fromEntries(Object.keys(before).map(k => [k, after[k]])), before);
  console.log('OK Startkarten, Gerätewahl und getrennte Werkstatteinstellungen');
}

async function checkIslands(page, mobile) {
  const worlds = ['heute', 'projekte', 'druck', 'material', 'wetter', 'archiv'];
  if (mobile) {
    const buttons = page.locator('.m-islands button');
    assert.equal(await buttons.count(), 6);
    await buttons.first().focus();
    for (let i = 1; i < 6; i++) await page.keyboard.press('ArrowRight');
    assert(await page.locator('.m-islands').evaluate(n => n.scrollWidth <= n.clientWidth + 1), 'alle sechs Inseln stehen ohne Wischen da');
    assert(await buttons.last().evaluate(b => b === document.activeElement));
    for (const [i, world] of worlds.entries()) {
      await buttons.nth(i).tap();
      await page.waitForURL('**/#/' + world);
      await page.locator('.m-tabs button').first().tap();
      await page.waitForURL('**/#/start');
    }
    await buttons.nth(2).tap();
  } else {
    const hero = page.locator('.island__img:not(.island__licht)[src*="insel-heute-"]').first();
    await hero.evaluate(img => img.decode());
    assert.match(await hero.evaluate(img => img.currentSrc), /-640\.webp/);
    await page.goto(APP + '/#/druck');
  }
  // (the trial with an invented print stands at the end of the printer's own sheet since round 5, in the example only)
  if (mobile) await page.locator('.m-drucker__zeile', { hasText: 'Wartung' }).first().tap(); else await page.locator('.druck-haupt .bank__oeffnen').click();
  await page.locator('.sheet .geraet-tabs button').first().click();
  const probe = page.locator('.druckprobe');
  await probe.locator('summary').click();
  const written = [];
  page.on('request', r => { if (r.method() !== 'GET' || /bambu/i.test(r.url())) written.push(r.url()); });
  for (const [i, title] of ['Windlicht · 64 %', 'Rolle leer', 'Druck unterbrochen', 'Wartung fällig', 'Windlicht fertig'].entries()) {
    const btn = probe.locator('.seg button').nth(i);
    if (mobile) await btn.tap(); else await btn.press('Enter');
    assert.equal(await probe.locator('strong').innerText(), title);
    assert.equal(await btn.getAttribute('aria-pressed'), 'true');
    assert(await btn.evaluate(b => b.scrollWidth <= b.clientWidth + 1));
  }
  assert.deepEqual(written, []);
  console.log('OK', mobile ? 'Karussell mit sechs Zielen und Pfeiltasten' : 'Heute in passender Bildgröße', 'und fünf lokale Druckproben');
}

try {
  for (const [w, h] of [[2000, 993], [1920, 1080], [390, 844]]) {
    const page = await open(w, h);
    for (const tone of ['klar', 'dunkel']) {
      await setTheme(page, tone);
      await page.waitForSelector('.tk-day__turn');
      assert.equal(await tonOf(page), tone);
      await checkPage(page, w < 900);
      console.log('OK', w, h, tone, 'Begrüßung, Datum, Sonne, Spruch und Tagwerk');
    }
    await checkIslands(page, w < 900);
    await page.close();
  }
  for (const [w, h] of [[2000, 993], [390, 844]]) {
    const glass = await open(w, h);
    await checkGlass(glass, w < 900);
    await glass.close();
    const empty = await open(w, h, { empty: true });
    assert.equal(await empty.locator('.tb__weg, .tk-himmel, .blatt__wende').count(), 0);
    assert.equal(await empty.locator('.tk-day--wartet .kein-ort button').count(), 1);   // (the room of the sun's way stands without a place too, with the way to one in it)
    assert.equal(await empty.locator('.tk-fact:not(.tk-satz)').count(), 0);
    await empty.close();
    const night = await open(w, h, { night: true });
    assert.equal(await tonOf(night), 'dunkel');
    assert.equal(await night.locator('.blatt-fenster').getAttribute('data-abend'), 'true');
    assert.equal(await night.locator('.blatt__wende').getAttribute('aria-label'), 'Spruch des Tages zeigen');
    if (w < 900) assert.equal(await night.locator('.m-islands img[src*="-nacht-256"]').count(), 6);
    await night.close();
    console.log('OK', w, 'leere Werkstatt ohne Ort und Solar, automatisches Tagwerk am Abend');
  }
  // Check real inactivity, including the silent video. Do not shorten the water's sleep timer.
  const page = await open(390, 844, { motion: true });
  await page.waitForSelector('.tk-rain');
  await page.locator('.tk__clock').tap();
  assert.match(await page.locator('.tk > .lichtsaum').evaluate(el => el.style.getPropertyValue('--licht-x')), /%$/);
  const video = page.locator('.tk-himmel video');
  await page.waitForFunction(() => {
    const v = document.querySelector('.tk-himmel video');
    return v && !v.paused && v.currentTime > 0;
  });
  await page.locator('.blatt__wende').tap();
  await page.waitForSelector('[data-turn="tagwerk"]');
  assert.match(await page.locator('.tk__quote').evaluate(el => getComputedStyle(el).animationName), /lake-turn/);
  await page.locator('[data-wasser][data-wa-ruht]').waitFor({ timeout: 39500 });
  assert(await video.evaluate(v => v.paused));
  assert.equal(await page.locator('.tk-rain i').first().evaluate(el => getComputedStyle(el).animationPlayState), 'paused');
  await page.locator('.blatt__wende').tap();
  await page.waitForFunction(() => !document.querySelector('.tk-himmel video')?.paused);
  await page.close();
  console.log('OK Regen, Kartenbewegung, Ruhe und Wiederanlauf des Wetterfilms');
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
