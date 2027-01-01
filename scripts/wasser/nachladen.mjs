// node scripts/wasser/nachladen.mjs   what comes after the first file (src/ui/Lazy.tsx) must not be felt: the search opens at once and keeps every
// letter while its file is still on the way, says when it cannot be fetched and finds it again, the look's script comes after the first picture,
// and no late file brings a stylesheet. Address: WASSER_APP. Local builds only.
import assert from 'node:assert/strict';
import { APP, pw } from './lib.mjs';
assert(['localhost', '127.0.0.1'].includes(new URL(APP).hostname));
const browser = await pw.chromium.launch(); let bad = 0;
const ok = (name, good, info = '') => { console.log(`${good ? 'OK  ' : 'FAIL'} ${name} ${good ? '' : JSON.stringify(info)}`); if (!good) bad++; };
const page0 = async (o, late) => {
  const c = await browser.newContext({ timezoneId: 'Europe/Vienna', locale: 'de-AT', serviceWorkers: 'block', ...o });
  await c.addInitScript(() => { localStorage.setItem('3druckwerkbank:willkommen', '1'); });
  await c.route('**/*', (r) => { const u = new URL(r.request().url()); return u.origin !== new URL(APP).origin || u.pathname.startsWith('/api/') ? r.abort() : late?.(u, r) ?? r.continue(); });
  const p = await c.newPage(); p.fehler = []; p.on('pageerror', (e) => p.fehler.push(e.message)); await p.goto(APP + '/#/start'); await p.waitForSelector('.island, .m-main'); return p;
};
const feld = (p) => p.getByRole('combobox', { name: 'Werkstatt durchsuchen' });
for (const [was, o, auf] of [['Schreibtisch, Strg+K', { viewport: { width: 1920, height: 1080 } }, (p) => p.keyboard.press('Control+k')], ['Schreibtisch, Taste /', { viewport: { width: 2000, height: 993 } }, (p) => p.keyboard.press('/')],
  ['Handy, Lupe', { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }, (p) => p.locator('.m-head [aria-label="Suche"]').tap()]]) {
  let los; const frei = new Promise((r) => { los = r; });
  const p = await page0(o, (u, r) => (/\/assets\/search-/.test(u.pathname) ? frei.then(() => r.continue()) : null));
  await auf(p); await p.keyboard.type('wetter'); await p.keyboard.press('Enter');
  ok(`${was}: das Feld steht sofort und behält jeden Buchstaben`, await feld(p).inputValue() === 'wetter' && /Einen Moment/.test(await p.locator('.cmd__list').innerText()), await p.locator('.cmd').innerText().catch(() => 'kein Feld'));
  los(); await p.waitForFunction(() => location.hash === '#/wetter', null, { timeout: 5000 }).catch(() => {});
  ok(`${was}: Enter von vorhin gilt, sobald die Suche da ist`, await p.evaluate(() => location.hash) === '#/wetter' && await p.locator('.cmd:not(.wa-geht *)').count() === 0, await p.evaluate(() => location.hash));
  ok(`${was}: ohne Fehler`, !p.fehler.length, p.fehler); await p.context().close();
}
{ let weg = true; const p = await page0({ viewport: { width: 1920, height: 1080 } }, (u, r) => (weg && /\/assets\/search-/.test(u.pathname) ? r.abort() : null));
  await p.keyboard.press('Control+k'); await p.keyboard.type('mat'); const liste = p.locator('.cmd__list');
  await p.waitForFunction(() => /nicht geladen/.test(document.querySelector('.cmd__list')?.textContent ?? ''), null, { timeout: 4000 }).catch(() => {}); ok('ohne Verbindung sagt die Suche es', /nicht geladen/.test(await liste.innerText()), await liste.innerText());
  weg = false; await p.waitForSelector('.cmd__item', { timeout: 8000 }).catch(() => {}); ok('... und kommt von selbst wieder, mit dem Getippten', await feld(p).inputValue() === 'mat' && await p.locator('.cmd__item').count() > 0); await p.context().close(); }
// A deployment while the page stands open and no service worker keeps its files: a part that is fetched only now is gone for good (404), the page of the server names
// other scripts. The app says so and offers to load it again; with a plain loss of the connection it goes on speaking of that.
for (const [was, o] of [['Schreibtisch', { viewport: { width: 1920, height: 1080 } }], ['Handy', { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }]]) {
  let neu = true; const weg = (u, r) => (neu && /\/assets\/(search|SheetHost|Archiv|druckdateiform)-/.test(u.pathname) ? r.fulfill({ status: 404, contentType: 'text/plain', body: 'Nicht gefunden' }) : neu && u.pathname === '/index.html' ? r.fulfill({ contentType: 'text/html', body: '<!doctype html><script type="module" src="/assets/index-NEU.js"></script>' }) : null);
  const teil = (p) => p.locator('.teil-fehler'), suche = async (p) => (o.isMobile ? p.locator('.m-head [aria-label="Suche"]').tap() : p.keyboard.press('Control+k'));
  const p = await page0(o, weg); await suche(p); await p.keyboard.type('mat'); const knopf = p.locator('.cmd__list').getByRole('button', { name: 'Neu laden' }); await knopf.waitFor({ timeout: 6000 }).catch(() => {});
  ok(`${was}, neuer Stand: die Suche sagt es, statt von der Verbindung zu reden`, await knopf.count() === 1 && !/Verbindung/.test(await p.locator('.cmd__list').innerText()), await p.locator('.cmd__list').innerText()); await p.keyboard.press('Escape'); await p.waitForTimeout(400);
  await p.evaluate(() => { location.hash = '#/archiv'; }); if (!o.isMobile) { await teil(p).waitFor({ timeout: 9000 }).catch(() => {}); ok(`${was}, neuer Stand: auch eine Welt`, /erneuert/.test((await teil(p).allInnerTexts()).join()), await teil(p).allInnerTexts()); }
  await p.evaluate(() => { location.hash = '#/start'; }); await p.waitForFunction(() => !document.querySelector('.teil-fehler'), null, { timeout: 4000 }).catch(() => {}); await p.getByRole('button', { name: o.isMobile ? 'Neu anlegen' : /Einstellungen/ }).first().click();
  await teil(p).waitFor({ timeout: 9000 }).catch(() => {});
  if (await teil(p).count()) { neu = false; await p.evaluate(() => { window.ALT = 1; }); await teil(p).getByRole('button', { name: 'Neu laden' }).click(); await p.waitForFunction(() => !window.ALT, null, { timeout: 9000 }).catch(() => {}); await p.waitForSelector('.island, .m-main').catch(() => {}); ok(`${was}, neuer Stand: „Neu laden“ lädt, auch wenn der fehlende Teil ein Bogen ist`, await p.evaluate(() => !window.ALT)); } else ok(`${was}, neuer Stand: der fehlende Bogen sagt es`, false, p.url());
  ok(`${was}, neuer Stand: ohne Fehler`, !p.fehler.length, p.fehler); await p.context().close();
}
for (const [was, o] of [['Schreibtisch', { viewport: { width: 1920, height: 1080 } }], ['Handy', { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }]]) {
  const p = await page0(o); await p.waitForFunction(() => window.Wasser?.info?.state !== undefined || window.Wasser, null, { timeout: 8000 }).catch(() => {}); await p.waitForTimeout(6000);
  const r = await p.evaluate(() => ({ stile: document.styleSheets.length, wasser: !!window.Wasser, teile: performance.getEntriesByType('resource').filter((e) => /assets\/.*\.js/.test(e.name)).map((e) => e.name.split('/').pop()) }));
  ok(`${was}: alle Teile sind da, ein einziges Stylesheet`, r.stile === 1 && r.wasser && r.teile.some((t) => t.startsWith('search-')) && r.teile.some((t) => t.startsWith('SheetHost-')), { stile: r.stile, n: r.teile.length });
  ok(`${was}: ohne Fehler`, !p.fehler.length, p.fehler); await p.context().close();
}
await browser.close(); console.log(bad ? `${bad} FAILED` : 'alles bestanden'); process.exit(bad ? 1 : 0);
