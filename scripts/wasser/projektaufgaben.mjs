// Local demo only. A task draft belongs to its project, across cards, detail sheets and reloads.
import assert from 'node:assert/strict';
import { APP, pw, wetterRoute } from './lib.mjs';
import { measure } from './kontrast-lib.mjs';

const origin = new URL(APP);
assert(['localhost', '127.0.0.1', '[::1]'].includes(origin.hostname));
const browser = await pw.chromium.launch();

function editor(scope) {
  const row = scope.locator('.projektaufgabe');
  return {
    input: row.getByRole('textbox', { name: 'Neue Projektaufgabe', exact: true }),
    add: row.getByRole('button', { name: 'Aufgabe hinzufügen', exact: true }),
  };
}

async function checkSize(page, { input, add }) {
  const { width } = page.viewportSize();
  await input.scrollIntoViewIfNeeded();
  await page.evaluate(() => document.fonts.ready);
  for (const element of [input, add]) {
    const box = await element.boundingBox();
    assert(box && box.width > 0 && box.x >= 0 && box.x + box.width <= width, JSON.stringify(box));
    if (width === 390) assert(box.height >= 44, JSON.stringify(box));
  }
}

async function check(width, height) {
  const mobile = width === 390;
  const page = await browser.newPage({ viewport: { width, height }, hasTouch: mobile, reducedMotion: 'reduce',
    timezoneId: 'Europe/Vienna', serviceWorkers: 'block' });
  try {
    page.setDefaultTimeout(12000);
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    const at = new Date('2026-12-17T12:40:00+01:00');
    await page.clock.setFixedTime(at);
    await page.route('**/*', route => {
      const url = new URL(route.request().url());
      if (url.origin !== origin.origin) return route.abort();
      if (url.pathname === '/api' || url.pathname.startsWith('/api/')) return route.fulfill({ json: {} });
      return route.continue();
    });
    await wetterRoute(page, 'klar', +at);
    await page.addInitScript(() => {
      localStorage.setItem('3druckwerkbank:willkommen', '1');
      localStorage.setItem('3druckwerkbank:bereich', 'demo');
    });
    await page.goto(origin.origin + '/#/start');
    await page.waitForFunction(() => !!localStorage.getItem('3druckwerkbank:v1'));
    const initial = await page.evaluate(() => {
      const { projects, tasks, ui } = JSON.parse(localStorage.getItem('3druckwerkbank:v1')).state;
      return { projects: projects.filter(p => !p.deletedAt && !p.archivedAt).slice(0, 2).map(p => ({ id: p.id, name: p.name })),
        taskIds: tasks.map(t => t.id), drafts: ui.drafts };
    });
    const [a, b] = initial.projects;
    assert(a && b && a.id !== b.id, 'Zwei aktive Demoprojekte nötig');
    const section = page.locator(mobile ? '.m-card' : '.panel').filter({ has: page.locator('.projektaufgabe') });
    const card = editor(section);
    const sheet = editor(page.locator('.sheet'));
    const more = mobile ? section.getByRole('button', { name: 'Aufgaben: alles anzeigen' }) : section.getByTitle('Alles anzeigen');
    const open = async project => {
      await page.goto(origin.origin + '/#/projekte/' + encodeURIComponent(project.id));
      await page.locator(mobile ? '.m-hero h2' : '.feld-kopf--projekt h1').filter({ hasText: project.name }).waitFor();
      await card.input.waitFor();
    };
    const restart = async expected => {
      await page.reload({ waitUntil: 'domcontentloaded' });
      assert.equal(await card.input.inputValue(), expected);
    };
    const drafts = () => page.evaluate(() => JSON.parse(localStorage.getItem('3druckwerkbank:v1')).state.ui.drafts);
    const expected = [];
    const checkTasks = async () => {
      const added = await page.evaluate(ids => JSON.parse(localStorage.getItem('3druckwerkbank:v1')).state.tasks
        .filter(t => !ids.includes(t.id)).map(t => [t.projectId, t.title, t.kind, t.done]), initial.taskIds);
      assert.deepEqual(added, expected);
    };
    const submit = async ({ input, add }, project, title, enter = false) => {
      assert(await add.isEnabled());
      if (enter) {
        await input.press('Enter');
        await input.press('Enter');
      } else await add.dblclick();
      assert.equal(await input.inputValue(), '');
      assert(await add.isDisabled());
      assert.equal((await drafts())['aufgabe:' + project.id], undefined, 'Aufgabenentwurf nach Anlegen noch gespeichert');
      expected.push([project.id, title, 'allgemein', false]);
      await checkTasks();
    };

    await open(a);
    await checkSize(page, card);
    await card.input.fill('   ');
    assert(await card.add.isDisabled());
    await card.input.press('Enter');
    await checkTasks();

    const first = 'Passung am Demogehäuse prüfen';
    const second = 'Demohalter in PETG testen';
    await card.input.fill(first);
    await open(b);
    assert.equal(await card.input.inputValue(), '');
    await card.input.fill(second);
    await restart(second);
    assert.deepEqual(await drafts(), { ...initial.drafts, ['aufgabe:' + a.id]: first, ['aufgabe:' + b.id]: second });
    await open(a);
    assert.equal(await card.input.inputValue(), first);
    await submit(card, a, first);
    await restart('');
    await open(b);
    assert.equal(await card.input.inputValue(), second);
    await submit(card, b, second, true);
    await restart('');

    const third = 'Demohalter nachmessen';
    await card.input.fill('Demohalter');
    await more.click();
    await checkSize(page, sheet);
    const done = '.sheet .list .item .check--on + span';
    await page.locator(done).first().waitFor();
    assert(await page.locator(done).evaluateAll(els => els.every(el => getComputedStyle(el).opacity === '1')));
    const values = await measure(page, [done]);
    assert(values.length && values[0][1] >= 4.5, JSON.stringify(values));
    console.log(width, 'Erledigte Aufgabe', values[0][1]);
    assert.equal(await sheet.input.inputValue(), 'Demohalter');
    await sheet.input.fill('Messung wieder aufnehmen');
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => !history.state?.wbBogen && !document.querySelector('.sheet'));
    assert.equal(await card.input.inputValue(), 'Messung wieder aufnehmen');
    await more.click();
    assert.equal(await sheet.input.inputValue(), 'Messung wieder aufnehmen');
    await sheet.input.fill('  ' + third + '  ');
    await submit(sheet, b, third);
    await page.locator('.sheet').getByText(third, { exact: true }).waitFor();
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => !history.state?.wbBogen && !document.querySelector('.sheet'));
    assert.equal(await card.input.inputValue(), '');
    await restart('');
    await checkTasks();
    assert.deepEqual(await drafts(), initial.drafts, 'Angelegte Aufgaben dürfen keinen Entwurf zurücklassen');
    assert.deepEqual(errors, []);
    console.log('OK', width, 'Projektaufgaben, getrennte Entwürfe, Neustart, Plus, Enter und Detailansicht');
  } finally { await page.close(); }
}

try {
  for (const [width, height] of [[2000, 993], [390, 844]]) await check(width, height);
} finally { await browser.close(); }
