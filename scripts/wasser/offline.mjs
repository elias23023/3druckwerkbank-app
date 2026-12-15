// Disposable browser context with the built app's service worker. Never opens an actual account.
import assert from 'node:assert/strict';
import { APP, pw } from './lib.mjs';
const origin = new URL(APP);
assert(['localhost','127.0.0.1','[::1]'].includes(origin.hostname));
const browser = await pw.chromium.launch();
try {
  for (const [width,height] of [[1920,1080],[390,844]]) {
    const context = await browser.newContext({ viewport:{width,height}, reducedMotion:'reduce' });
    const page = await context.newPage();
    page.setDefaultTimeout(18000);
    await context.route('**/*', route => {
      const url = new URL(route.request().url());
      if (url.origin !== origin.origin || url.pathname.startsWith('/api/')) return route.abort();
      return route.continue();
    });
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.addInitScript(() => {
      localStorage.setItem('3druckwerkbank:willkommen','1');
      localStorage.setItem('3druckwerkbank:bereich','echt');
    });
    await page.goto(APP + '/#/start');
    await page.waitForFunction(() => !!navigator.serviceWorker.controller);
    await context.setOffline(true);
    await page.reload({ waitUntil:'domcontentloaded' });
    assert.equal(await page.evaluate(()=>navigator.onLine),false);
    const command = async query => {
      await page.locator(width > 900 ? '.topbar__search' : '.m-head [aria-label="Suche"]').click();
      const input = page.getByRole('combobox',{name:'Werkstatt durchsuchen'});
      await input.fill(query);
      await input.press('Enter');
    };
    await command('Neue Rolle anlegen');
    await page.getByPlaceholder('PETG Schwarz #3').fill('Offline-Testrolle');
    await page.locator('.sheet__foot').getByRole('button',{name:'Speichern',exact:true}).click();
    await page.waitForFunction(() => !history.state?.wbBogen && !document.querySelector('.sheet'));
    await command('Neues Projekt anlegen');
    const name = page.getByPlaceholder('z. B. Sensorhalter Garten');
    await name.fill('Offline-Windlicht');
    await page.waitForFunction(() => JSON.parse(localStorage.getItem('3druckwerkbank:echt:v1')).state.ui.drafts['projekt:neu']?.name === 'Offline-Windlicht');
    await page.reload({ waitUntil:'domcontentloaded' });
    await command('Neues Projekt anlegen');
    assert.equal(await name.inputValue(),'Offline-Windlicht');
    assert.deepEqual(await page.evaluate(() => JSON.parse(localStorage.getItem('3druckwerkbank:echt:v1')).state.spools.map(s => s.label)),['Offline-Testrolle']);
    assert.deepEqual(errors,[]);
    await context.close();
    console.log('OK',width,'Offline-Start, Rolle angelegt, Projektentwurf und Rolle nach Offline-Neustart vorhanden');
  }
} finally { await browser.close(); }
