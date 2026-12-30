import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { APP, pw } from './lib.mjs';
const origin = new URL(APP);
assert(['localhost','127.0.0.1','[::1]'].includes(origin.hostname));
const browser = await pw.chromium.launch();
try {
  for (const width of [390,2000]) {
    const page = await browser.newPage({ viewport: {width,height:width===390?844:993},
      serviceWorkers:'block',reducedMotion:'reduce',acceptDownloads:true });
    page.setDefaultTimeout(9000);
    const files = [];
    await page.route('**/*', route => {
      const url = new URL(route.request().url());
      if (url.origin !== origin.origin) return route.abort();
      if (url.pathname.startsWith('/api/files/')) files.push(url.pathname);
      if (url.pathname.startsWith('/api/')) return route.fulfill({ json:{} });
      return route.continue();
    });
    await page.addInitScript(()=>localStorage.setItem('3druckwerkbank:willkommen','1'));
    await page.goto(APP+'/#/start');
    if(width===390) {
      await page.getByRole('button',{name:'Konto und Einstellungen',exact:true}).click();
      await page.locator('.sheet .menue-row',{hasText:'Einstellungen'}).click();
    } else await page.getByRole('button',{name:'Einstellungen',exact:true}).click();
    const [download] = await Promise.all([
      page.waitForEvent('download'), page.getByRole('button',{name:'ZIP mit Projektdateien'}).click()
    ]);
    const data = await readFile(await download.path());
    assert.match(download.suggestedFilename(),/^3druckwerkbank-(beispiel|meine-werkstatt)-\d{4}-\d{2}-\d{2}\.zip$/);   // (Runde 3) the name says which workshop
    assert(data.includes('werkstatt.json') && data.includes('zuordnung.json'));
    assert.equal(data.readUInt32LE(data.length-22),0x06054b50);
    assert.deepEqual(files,[]);
    await page.close();
    console.log('OK',width,'ZIP lokal mit JSON, ohne Zugriff auf private Dateien');
  }
} finally { await browser.close(); }
