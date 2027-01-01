// Only the isolated demo. No real API, printer, account or weather requests.
import assert from 'node:assert/strict';
import { APP, pw, setTheme, tonOf, wetterRoute } from './lib.mjs';

const origin = new URL(APP);
assert(['localhost', '127.0.0.1', '[::1]'].includes(origin.hostname));
const browser = await pw.chromium.launch();

async function check(width, height, ton) {
  const mobil = width < 900;
  const page = await browser.newPage({ viewport: { width, height }, hasTouch: mobil,
    timezoneId: 'Europe/Vienna', locale: 'de-AT', reducedMotion: 'reduce', serviceWorkers: 'block' });
  try {
    page.setDefaultTimeout(12000);
    const fehler = [];
    page.on('pageerror', err => fehler.push(err.message));
    const zeit = new Date('2026-12-17T12:40:00+01:00');
    await page.clock.setFixedTime(zeit);
    await page.addInitScript(() => {
      localStorage.setItem('3druckwerkbank:willkommen', '1');
      localStorage.setItem('3druckwerkbank:bereich', 'demo');
    });
    await page.route('**/*', route => {
      const url = new URL(route.request().url());
      if (url.origin !== origin.origin) return route.abort();
      if (url.pathname === '/api' || url.pathname.startsWith('/api/')) return route.fulfill({ json: {} });
      return route.continue();
    });
    await wetterRoute(page, 'klar', +zeit);
    await page.goto(origin.origin + '/#/start');
    await page.waitForSelector('.tk-day');
    await page.waitForFunction(() => !!localStorage.getItem('3druckwerkbank:v1'));
    await setTheme(page, ton);
    await page.waitForSelector('.tk-day');
    assert.equal(await tonOf(page), ton);

    const blitz = page.locator((mobil ? '.m-head' : '.topbar') + ' [aria-label^="Hinweise"]');
    // Since 30.12. the number on the button says what is NEW since the sheet was last open, and a small dot that something stands
    // there anyway. How many there are in all is in the button's name: "Hinweise (6, davon 2 neu)", "Hinweise (6, nichts Neues)".
    const zahl = blitz.locator('.hinweiszahl, .hinweispunkt');
    const alleZahl = async () => Number(/^Hinweise \((\d+)/.exec(await blitz.getAttribute('aria-label') ?? '')?.[1] ?? NaN);
    const eintraege = page.locator('.sheet .hinweis');
    const ruhe = page.getByRole('group', { name: 'Leise Zeiten', exact: true });
    const einstellung = page.getByRole('group', { name: 'Hinweise', exact: true });
    const klick = ziel => mobil ? ziel.tap() : ziel.click();
    const taste = (gruppe, name) => klick(gruppe.getByRole('button', { name, exact: true }));
    const warten = () => page.waitForFunction(() => !history.state?.wbBogen && !document.querySelector('.sheet'));
    const schliessen = async () => {
      await klick(page.locator('.sheet__head [aria-label="Schließen"]'));
      await warten();
    };
    const oeffnen = async () => {
      if (mobil) {
        await taste(page, 'Konto und Einstellungen');
        await klick(page.locator('.sheet .menue-row', { hasText: 'Einstellungen' }));
      } else await taste(page, 'Einstellungen');
      await ruhe.waitFor();
    };
    const gespeichert = () => page.evaluate(() => JSON.parse(localStorage.getItem('3druckwerkbank:ruhezeit:v1')));

    await zahl.waitFor();
    const alle = await alleZahl();
    assert.equal(Number(await zahl.textContent()), alle, 'Vor dem ersten Öffnen ist alles neu');
    await klick(blitz);
    await eintraege.first().waitFor();
    const wichtig = await page.locator('.sheet .hinweis:is([data-stufe="warn"],[data-stufe="bad"])').count();
    assert(wichtig > 0 && wichtig < alle, 'Beispieldaten brauchen wichtige und einfache Hinweise');
    assert.equal(await eintraege.count(), alle);
    assert(await page.locator('.sheet__body').evaluate(el => el.scrollWidth <= el.clientWidth + 1));
    const satz = await page.locator('.hinweis-tagwerk .col > span.small').textContent();
    assert(satz.length > 0);
    await taste(page, 'Tagwerk auf der Startseite anzeigen');
    await warten();
    await page.locator('.blatt__wende[aria-label="Spruch des Tages zeigen"]').waitFor();
    assert((await page.locator(mobil ? '.tk__quote-text' : '.feld-spruch__text').textContent()).includes(satz));

    for (const [wahl, anzahl] of [['Nur wichtige', wichtig], ['Aus', 0]]) {
      await oeffnen();
      await taste(einstellung, wahl);
      await schliessen();
      if (anzahl) assert.equal(await alleZahl(), anzahl);
      else assert.equal(await zahl.count(), 0);
      await klick(blitz);
      await eintraege.first().waitFor();
      assert.equal(await eintraege.count(), alle);
      assert.match(await page.locator('.sheet .hinweisinfo').textContent(), /alle Hinweise/);
      await schliessen();
    }

    await oeffnen();
    await taste(einstellung, 'Alle');
    await taste(ruhe, 'Ein');
    const von = ruhe.getByLabel('Von', { exact: true });
    const bis = ruhe.getByLabel('Bis', { exact: true });
    await von.fill('12:40');
    await bis.fill('12:40');
    assert.equal(await bis.getAttribute('aria-invalid'), 'true');
    assert.equal((await gespeichert()).bis, '07:00');
    await bis.fill('13:00');
    assert.equal(await bis.getAttribute('aria-invalid'), 'false');
    assert.deepEqual(await gespeichert(), { aktiv: true, von: '12:40', bis: '13:00' });
    assert(await ruhe.evaluate(el => el.scrollWidth <= el.clientWidth + 1));
    if (mobil) assert(await ruhe.locator('input').evaluateAll(nodes =>
      nodes.length === 2 && nodes.every(n => n.getBoundingClientRect().height >= 44)));
    await schliessen();
    assert.equal(await zahl.count(), 0);
    await page.reload();
    await blitz.waitFor();
    assert.equal(await zahl.count(), 0);
    assert.match(await blitz.getAttribute('aria-label'), /Leise Zeit bis 13:00 Uhr/);
    await klick(blitz);
    await eintraege.first().waitFor();
    assert.equal(await eintraege.count(), alle);
    assert.match(await page.locator('.sheet .hinweisinfo').textContent(), /Leise Zeit bis 13:00 Uhr/);
    await schliessen();
    assert(await page.evaluate(() => !localStorage.getItem('3druckwerkbank:v1').includes('ruhezeit')));
    await page.clock.setFixedTime(new Date('2026-12-17T13:00:00+01:00'));
    await zahl.waitFor();
    await klick(blitz);
    await eintraege.first().waitFor();
    assert.equal(await alleZahl(), await eintraege.count());
    assert.equal(await page.locator('.sheet .hinweisinfo').count(), 0);
    assert.deepEqual(fehler, []);
    console.log('OK · Hinweise, Tagwerk, leise Zeiten', width, height, ton, { alle, wichtig });
  } finally { await page.close(); }
}

try {
  for (const [w, h] of [[2000, 993], [390, 844]]) {
    for (const ton of ['klar', 'dunkel']) await check(w, h, ton);
  }
} finally { await browser.close(); }
