// Check text over the rendered scene by taking one picture without text and one with a glyph mask.
// Only visible, sampled labels on Start. This does not certify every pixel, state or screen of the app.
// WASSER_APP=http://127.0.0.1:4173 node scripts/wasser/kontrast-start.mjs
import assert from 'node:assert/strict';
import { measure } from './kontrast-lib.mjs';
import { APP, pw, wetterRoute } from './lib.mjs';
const origin = new URL(APP);
assert(['localhost','127.0.0.1','[::1]'].includes(origin.hostname));
const b=await pw.chromium.launch()
const sel = [
  'header .workshop-name', 'header .workshop-area', 'header .brand__motto', 'header .hinweiszahl', 'header .topbar__initial',
  '.tk__hello', '.tk__clock', '.tk__date', '.tk__date b', '.tk__temp b', '.tk__wx .small', '.tk__wx .xs', '.tk__motto',
  '.tk-day__lbl', '.tk-day__event', '.tk-day__event strong', '.tk-day__sun', '.tk-fact b', '.tk-fact span',
  '.feld-spruch__text', '.tk__quote-text', '.tk__quote-fuss', '.feld-spruch__fuss', '.blatt__wende', '.tw-fakten',
  '.start-weekday span', '.island__tafel b', '.idee-merken', '.dock button', '.m-tabs button', '.topbar__search .muted', '.erststart__satz', '.erststart .btn',
];

// Quick smoke test for changes to the common measurement helper. Default to the full 168 combinations.
const quick = process.argv.includes('--kurz');
const strong = process.argv.includes('--mehr-kontrast');
const low = [];
const phases = { daemmerung:'06:10', morgen:'08:15', mittag:'12:00', golden:'16:00', blau:'17:28', nacht:'22:00', regen:'12:00' };
const months = { fruehling:'04', sommer:'07', herbst:'10', winter:'12' };
try {
  for (const [width,height] of [[390,844],[2000,993],[1920,1080]]) {
    const page = await b.newPage({viewport:{width,height}, reducedMotion:'reduce',timezoneId:'Europe/Vienna', serviceWorkers:'block'});
    await page.addInitScript(mode => { localStorage.setItem('3druckwerkbank:kartenglas', mode); localStorage.setItem('3druckwerkbank:willkommen', '1'); }, strong ? 'kontrast' : 'fluss');   // (the welcome window of a first visit would veil the labels)
    await page.route('**/*', route => {
      const url = new URL(route.request().url());
      if (url.origin !== origin.origin) return route.abort();
      if (url.pathname.startsWith('/api/')) return route.fulfill({ json: {} });
      return route.continue();
    });
    for (const [season,month] of Object.entries(months)) {
      for (const [phase, hour] of Object.entries(phases)) {
        if (quick && (season !== 'winter' || !['mittag','nacht'].includes(phase))) continue;
        const offset = ['04','07','10'].includes(month) ? '02' : '01';
        const now = new Date(`2026-${month}-17T${hour}:00+${offset}:00`);
        await page.clock.setFixedTime(now);
        await page.unroute('**/api.open-meteo.com/v1/forecast**');
        await page.unroute('**/geocoding-api.open-meteo.com/**');
        await wetterRoute(page,phase === 'regen' ? 'regen' : 'klar',+now);
        for (const tone of (quick ? ['auto','klar','dunkel'] : ['klar','dunkel'])) {
          if (page.url() === 'about:blank') {
            await page.goto(APP + '/#/start',{waitUntil:'domcontentloaded'});
            await page.waitForSelector('.tk-day');
          }
          await page.evaluate(tone => {
            const key = '3druckwerkbank:v1';
            const saved = JSON.parse(localStorage.getItem(key));
            saved.state.settings.theme = tone === 'klar' ? 'hell' : tone;
            delete saved.state.weather; // the test clock can jump backwards from night to rain
            localStorage.setItem(key,JSON.stringify(saved));
            Storage.prototype.setItem = () => {};
          },tone);
          await page.reload({waitUntil:'domcontentloaded'});
          await page.waitForSelector(`[data-look="${phase}"] .tk-day`, {timeout:30000});
          if (width > 900) await page.waitForSelector(`[data-scene-ready="true"][data-season="${season}"]`);
          await page.evaluate(()=>document.fonts.ready);
          await page.waitForTimeout(300);
          const expected = tone === 'auto' ? (phase === 'mittag' ? 'klar' : 'dunkel') : tone;
          assert.equal(await page.evaluate(()=>document.documentElement.dataset.waTon || 'dunkel'),expected);
          assert.equal(await page.evaluate(()=>document.documentElement.hasAttribute('data-karten-kontrast')),strong);
          const result = await measure(page,sel);
          assert(result.length >= 10);
          console.log(width,season,phase,tone,result.length,JSON.stringify(result.slice(0,3)));
          low.push(...result.filter(t=>t[1]<4.5).map(t=>[width,season,phase,tone,...t]));
        }
      }
    }
    await page.close();
  }
  assert.deepEqual(low,[]);
} finally { await b.close(); }
