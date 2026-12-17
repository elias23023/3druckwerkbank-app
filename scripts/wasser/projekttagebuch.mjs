// Local demo only. All external connections, service workers and real API requests are blocked.
import assert from 'node:assert/strict';
import { APP, pw, setTheme, wetterRoute } from './lib.mjs';
import { measure } from './kontrast-lib.mjs';

const origin = new URL(APP);
assert(['localhost', '127.0.0.1', '[::1]'].includes(origin.hostname));
const browser = await pw.chromium.launch();

async function check(width, height) {
  const phone = width === 390;
  const page = await browser.newPage({ viewport: { width, height }, hasTouch: phone, reducedMotion: 'reduce',
    timezoneId: 'Europe/Vienna', serviceWorkers: 'block' });
  try {
    page.setDefaultTimeout(12000);
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    const now = new Date('2026-12-17T12:00:00+01:00');
    await page.clock.setFixedTime(now);
    await page.route('**/*', route => {
      const url = new URL(route.request().url());
      if (url.origin !== origin.origin) return route.abort();
      if (url.pathname === '/api' || url.pathname.startsWith('/api/')) return route.fulfill({ json: {} });
      return route.continue();
    });
    await wetterRoute(page, 'klar', +now);
    await page.addInitScript(() => {
      localStorage.setItem('3druckwerkbank:willkommen', '1');
      localStorage.setItem('3druckwerkbank:bereich', 'demo');
    });
    const state = () => page.evaluate(() => JSON.parse(localStorage.getItem('3druckwerkbank:v1')).state);
    await page.goto(origin.origin + '/#/start');
    await page.waitForFunction(() => !!localStorage.getItem('3druckwerkbank:v1'));
    const initial = await state();
    const [a, b] = initial.projects.filter(p => !p.deletedAt && !p.archivedAt);
    assert(a && b && initial.tasks.some(t => t.projectId === a.id));
    const diary = page.locator('.sheet .tagebuch');
    const field = diary.getByLabel('Neuer Tagebucheintrag');
    const search = diary.getByLabel('Projektverlauf durchsuchen');
    const button = name => diary.getByRole('button', { name, exact: true });
    const tab = name => page.locator('.sheet .tabs--raster').getByRole('button', { name, exact: true });
    const open = async project => {
      await page.goto(origin.origin + '/#/projekte/' + encodeURIComponent(project.id));
      await page.locator(phone ? '.m-hero h2' : '.feld-kopf--projekt h1').filter({ hasText: project.name }).waitFor();
      if (!phone) {
        const toggle = page.locator('.falt__kopf').filter({ hasText: 'Tagebuch' });
        if (await toggle.getAttribute('aria-expanded') === 'false') await toggle.click();
      }
      const launch = page.getByRole('button', { name: 'Tagebuch öffnen', exact: true });
      if (phone) assert((await launch.boundingBox()).height >= 44);
      await launch.click();
      await field.waitFor();
    };
    const close = async () => {
      await page.keyboard.press('Escape');
      await page.waitForFunction(() => !history.state?.wbBogen && !document.querySelector('.sheet'));
    };
    for (const tone of ['klar', 'dunkel']) {
      await setTheme(page, tone);
      await open(a);
      await page.evaluate(() => document.fonts.ready);
      const bounds = await diary.locator('textarea,input,button').evaluateAll(nodes => nodes.map(n => {
        const b = n.getBoundingClientRect();
        return [b.x, b.right, b.height];
      }));
      assert(bounds.length >= 7 && bounds.every(([x, right, h]) =>
        x >= 0 && right <= width && h >= (phone ? 44 : 24)), JSON.stringify(bounds));
      await diary.locator('article').first().scrollIntoViewIfNeeded();
      const samples = await measure(page, ['.tagebuch__verlauf article:first-of-type b',
        '.tagebuch__verlauf article:first-of-type .tagebuch__kopf span']);
      assert(samples.length === 2 && samples[0][1] >= 4.5, JSON.stringify(samples));
      await button('Aufgaben').click();
      assert.equal(await diary.locator('article').count(), initial.tasks.filter(t => t.projectId === a.id).length);
      await button('Drucke').click();
      assert(await diary.locator('article').count() > 0);
      await close();
    }

    await open(a);
    await field.fill('   ');
    assert(await button('Eintragen').isDisabled());
    const title = 'Passung am Gehäuse getestet';
    const detail = 'Öffnung um 0,3 mm vergrößern';
    const draft = title + '\n' + detail;
    await field.fill(draft);
    await tab('Notizen').click();
    await tab('Tagebuch').click();
    assert.equal(await field.inputValue(), draft);
    await close();
    await page.reload({ waitUntil: 'domcontentloaded' });
    await open(b);
    assert.equal(await field.inputValue(), '');
    await close();
    await open(a);
    assert.equal(await field.inputValue(), draft);
    await button('Aufgaben').click();
    await search.fill('KeinTreffer');
    await button('Eintragen').dblclick();
    assert.equal(await field.inputValue(), '');
    assert.equal(await search.inputValue(), '');
    assert.equal(await button('Alles').getAttribute('aria-pressed'), 'true');
    await button('Notizen').click();
    await search.fill('OEFFNUNG UM 0,3');
    assert.equal(await diary.locator('article').count(), 1);
    assert.equal(await diary.locator('article b').innerText(), title);
    const saved = await state();
    const project = saved.projects.find(p => p.id === a.id);
    assert.equal(project.notes, a.notes);
    assert.equal(project.history.length, a.history.length + 1);
    assert.equal(project.history[0].detail, detail);
    assert(!Object.keys(saved.ui.drafts).some(k => k.startsWith('tagebuch:')));
    assert.deepEqual(saved.projects.find(p => p.id === b.id).history, b.history);
    await close();
    await page.reload({ waitUntil: 'domcontentloaded' });
    await open(a);
    assert.equal(await field.inputValue(), '');
    assert.equal(await diary.locator('article b').first().innerText(), title);
    assert.deepEqual(errors, []);
    console.log('OK', width, 'Tagebuch · Glas, Entwurf, Projektwechsel, Neustart, Suche, Filter und genau ein Eintrag');
  } finally {
    await page.close();
  }
}

try {
  await check(2000, 993);
  await check(390, 844);
} finally {
  await browser.close();
}
