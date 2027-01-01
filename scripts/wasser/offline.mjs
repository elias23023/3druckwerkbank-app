// Disposable browser context with the built app's service worker. Never opens an actual account.
import assert from 'node:assert/strict';
import { APP, pw } from './lib.mjs';
const origin = new URL(APP);
assert(['localhost','127.0.0.1','[::1]'].includes(origin.hostname));
const browser = await pw.chromium.launch();
try {
  for (const [width,height] of [[2000,993],[390,844]]) {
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
    await page.locator('.sheet').getByText('Mehr Angaben',{exact:true}).click();
    await page.locator('.sheet').getByRole('textbox',{name:'Bezeichnung',exact:true}).fill('Offline-Testrolle');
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
    const next = () => page.locator('.sheet__foot').getByRole('button',{name:'Weiter',exact:true}).click();
    const type = page.getByRole('textbox',{name:'Eigene Projektart',exact:true});
    const area = page.getByRole('textbox',{name:'Eigener Bereich',exact:true});
    await next();
    await type.fill('Leuchtobjekt');
    await next();
    await area.fill('Balkon');
    // Close before the debounce and without confirming the second text. Both fields must survive.
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => !history.state?.wbBogen && !document.querySelector('.sheet'));
    await page.reload({waitUntil:'domcontentloaded'});
    await command('Neues Projekt anlegen');
    await next();
    await page.getByText('Eigene Art: Leuchtobjekt',{exact:true}).waitFor();
    await next();
    assert.equal(await area.inputValue(),'Balkon');
    await area.press('Enter');
    await area.fill('Balkon');
    await page.getByRole('button',{name:'Hinzufügen',exact:true}).click();
    await area.fill('Fenster');
    await next();
    await next();
    await page.waitForTimeout(600);   // (a tap within 0.4 s after the last step counts as the second half of a double tap: ProjektForm.tsx, create)
    await page.locator('.sheet__foot').getByRole('button',{name:'Projekt erstellen',exact:true}).click();
    await page.waitForSelector('.sheet',{state:'detached'});
    const state = await page.evaluate(() => JSON.parse(localStorage.getItem('3druckwerkbank:echt:v1')).state);
    const project = state.projects.find(p => p.name === 'Offline-Windlicht');
    assert.equal(project.type,'Leuchtobjekt');
    assert.deepEqual(project.areas,['Balkon','Fenster']);
    assert(!('customType' in project || 'customArea' in project));
    assert.equal(state.ui.drafts['projekt:neu'],undefined);
    assert.deepEqual(errors,[]);
    await context.close();
    console.log('OK',width,'Offline-Start, Rolle, Projektentwurf und eigene Bereiche bis zur Projekterstellung');
  }
} finally { await browser.close(); }
