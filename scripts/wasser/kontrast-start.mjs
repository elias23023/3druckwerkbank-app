// Check text over the rendered scene by taking one picture without text and one with a glyph mask.
// Only visible, sampled labels on Start. This does not certify every pixel, state or screen of the app.
// WASSER_APP=http://127.0.0.1:4173 node scripts/wasser/kontrast-start.mjs
import assert from 'node:assert/strict';
import { APP, pw, sharp, wetterRoute } from './lib.mjs';
const origin = new URL(APP);
assert(['localhost','127.0.0.1','[::1]'].includes(origin.hostname));
const b=await pw.chromium.launch()
const lum = ([r,g,b])=>[r,g,b].reduce((v,x,i)=>v+[.2126,.7152,.0722][i]*(x<=10?x/3294.6:((x/255+.055)/1.055)**2.4),0)
const sel=['.tk__hello','.tk__clock','.tk__date','.tk__date b','.tk__temp b','.tk__wx .small','.tk__wx .xs','.tk__motto','.tk-day__lbl','.tk-day__turn','.tk-day__sun','.tk-fact b','.tk-fact span','.feld-spruch__text','.tk__quote-text','.blatt__wende','.tw-fakten','.start-weekday span','.dock button','.m-tabs button','.topbar__search .muted','.erststart__satz','.erststart .btn']

const low = [];
const phases = { daemmerung:'06:10', morgen:'08:15', mittag:'12:00', golden:'16:00', blau:'17:28', nacht:'22:00', regen:'12:00' };
const months = { fruehling:'04', sommer:'07', herbst:'10', winter:'12' };
try {
  for (const [width,height] of [[390,844],[2000,993],[1920,1080]]) {
    const page = await b.newPage({viewport:{width,height}, reducedMotion:'reduce',timezoneId:'Europe/Vienna', serviceWorkers:'block'});
    await page.route('**/*', route => {
      const url = new URL(route.request().url());
      if (url.origin !== origin.origin) return route.abort();
      if (url.pathname.startsWith('/api/')) return route.fulfill({ json: {} });
      return route.continue();
    });
    for (const [season,month] of Object.entries(months)) {
      for (const [phase, hour] of Object.entries(phases)) {
        const offset = ['04','07','10'].includes(month) ? '02' : '01';
        const now = new Date(`2026-${month}-17T${hour}:00+${offset}:00`);
        await page.clock.setFixedTime(now);
        await page.unroute('**/api.open-meteo.com/v1/forecast**');
        await page.unroute('**/geocoding-api.open-meteo.com/**');
        await wetterRoute(page,phase === 'regen' ? 'regen' : 'klar',+now);
        for (const tone of ['klar','dunkel']) {
          if (page.url() === 'about:blank') {
            await page.goto(APP + '/#/start',{waitUntil:'domcontentloaded'});
            await page.waitForSelector('.tk-day');
          }
          await page.evaluate(tone => {
            const key = '3druckwerkbank:v1';
            const saved = JSON.parse(localStorage.getItem(key));
            saved.state.settings.theme = tone === 'klar' ? 'hell' : 'dunkel';
            delete saved.state.weather; // the test clock can jump backwards from night to rain
            localStorage.setItem(key,JSON.stringify(saved));
            Storage.prototype.setItem = () => {};
          },tone);
          await page.reload({waitUntil:'domcontentloaded'});
          await page.waitForSelector(`[data-look="${phase}"] .tk-day`, {timeout:8000});
          if (width > 900) await page.waitForSelector(`[data-scene-ready="true"][data-season="${season}"]`);
          await page.evaluate(()=>document.fonts.ready);
          await page.waitForTimeout(300);
          assert.equal(await page.evaluate(()=>document.documentElement.dataset.waTon || 'dunkel'),tone);
          const result = await measure(page,width,height);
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

async function measure(page,width,height) {
  const boxes=await page.evaluate(sel=>sel.flatMap(q=>[...document.querySelectorAll(q)].filter(e=>e.offsetWidth&&e.offsetHeight).map(e=>{
  const r=e.getBoundingClientRect()
  const cs=getComputedStyle(e)
  return {q,x:r.x,y:r.y,w:r.width,h:r.height,col:cs.color.match(/[\d.]+/g).map(Number)}
  })),sel)
  const style=await page.addStyleTag({content:':root body * { -webkit-text-fill-color:var(--mask,transparent)!important;text-shadow:none!important; transition:none!important; }'})
  const snap=async()=>sharp(await page.screenshot()).removeAlpha().raw().toBuffer()
  const bg=await snap()
  await page.evaluate(()=>document.body.style.setProperty('--mask','#f0f'))
  const mask=await snap()
  await page.evaluate(()=>document.body.style.removeProperty('--mask'))
  await style.evaluate(e=>e.remove())
  const result=[]
  for(const {q,x,y,w,h,col} of boxes){
  let min=Infinity
  for(let j=Math.max(0,Math.floor(y));j<Math.min(height,y+h);j++)for(let i=Math.max(0,Math.floor(x));i<Math.min(width,x+w);i++){
  const k=(j*width+i)*3
  if(mask[k]<200||mask[k+1]>60||mask[k+2]<200) continue
  const ground=bg.subarray(k,k+3),a=col[3]??1
  let l=lum(ground),ink=lum(col.slice(0,3).map((v,c)=>v*a+(1-a)*ground[c]))
  min=Math.min(min,(Math.max(l,ink)+.05)/(Math.min(l,ink)+.05))
  }
  if(isFinite(min))result.push([q,Number(min.toFixed(2))])
  }
  result.sort((a,b)=>a[1]-b[1])
  return result;
}
