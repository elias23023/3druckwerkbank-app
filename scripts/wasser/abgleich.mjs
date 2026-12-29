// A simulated workshop, no account, files, hardware or network outside the local preview.
// VITE_API=node npm run build, then WASSER_APP=http://127.0.0.1:4173 node scripts/wasser/abgleich.mjs
// (Any local server that hands out a Node build will do, e.g. the test variant of scripts/ws-lokal.sh: every call to /api is answered here.)
import assert from 'node:assert/strict';
import { APP, pw } from './lib.mjs';
const origin = new URL(APP);
assert(['localhost','127.0.0.1','[::1]'].includes(origin.hostname));
const browser = await pw.chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 }, reducedMotion: 'reduce', serviceWorkers: 'block' });
  page.setDefaultTimeout(15000);
  const errors = [], sent = [], saved = new Map();
  let rev = 0, logout = 0, connected = false, reject = true;
  page.on('pageerror', e => errors.push(e.message));
  await page.route('**/*', async route => {
    const req = route.request(), url = new URL(req.url());
    if (url.origin !== origin.origin) return route.abort();
    if (!url.pathname.startsWith('/api/')) return route.continue();
    const answer = (json, status = 200) => route.fulfill({ json: { ok: status === 200, ...json }, status });
    const path = url.pathname.slice(4);
    if (path === '/workshops/31/bambu') return answer({ devices: [], linked: false });
    if (path === '/health') return answer({ private: true, configured: true,
      user: connected ? { id: 12, email: 'probe@example.invalid', provider: 'email' } : null });
    if (path === '/workshops') return answer({ workshops: [{ id: 31, name: 'Probe', role: 'owner', personal: true, members: 1 }] });
    if (path === '/workshops/31/items') return answer({ role: 'owner', rev, items: [...saved.values()].filter(i => i.rev > Number(url.searchParams.get('since'))) });
    if (path === '/workshops/31/events') return route.abort();
    if (path === '/workshops/31/members') return answer({ role: 'owner', invites: [], members: [] });
    if (path === '/workshops/31/ops') {
      const { ops } = req.postDataJSON();
      sent.push(ops.map(o => o.coll + '/' + o.id));
      for (const { coll, id, value } of ops) {
        if (reject && Buffer.byteLength(JSON.stringify(value)) > 3 * 1024 * 1024)
          return answer({ error: 'Ein Eintrag ist zu groß (über 3 MB). Bitte Fotos verkleinern.', coll, id }, 413);
      }
      rev++;
      for (const op of ops) saved.set(op.coll + '/' + op.id, { ...op, rev });
      return answer({ rev });
    }
    if (path.startsWith('/auth/logout')) { logout++; connected = false; return answer({ private: true }); }
    return answer({});
  });
  await page.goto(APP + '/#/start', { waitUntil: 'networkidle' });
  await page.evaluate(() => {
    const copy = JSON.parse(localStorage.getItem('3druckwerkbank:v1'));
    const s = copy.state;
    const project = { ...s.projects[0], id:'large', name:'Gartenhaus', description:'x'.repeat(3200000) };
    for (const key of ['devices','prints','tasks','appointments','reports','shopping','energy']) s[key] = [];
    s.projects = [project];
    s.spools = [{ ...s.spools[0], id:'valid' }];
    localStorage.setItem('3druckwerkbank:echt:v1', JSON.stringify(copy));
    localStorage.setItem('3druckwerkbank:bereich','echt');
    localStorage.setItem('3druckwerkbank:willkommen','1');
  });
  connected = true;
  await page.reload({ waitUntil: 'networkidle' });
  await page.locator('.topbar__konto').click();
  await page.getByText('Noch einmal versuchen', { exact: true }).waitFor();
  console.log('Sendeversuche',sent);
  assert(saved.has('spools/valid') && !saved.has('projects/large'));
  const checkLocal = async () => {
    await page.locator('.sheet').getByText(/Gartenhaus.*zu groß/).waitFor(); // (the app's own sentence for an entry the server refused as too large, src/lib/syncBatch.ts; the server's "über 3 MB" is not shown any more)
    assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('3druckwerkbank:echt:v1')).state.projects[0].description.length), 3200000);
  };
  await checkLocal();
  await page.waitForTimeout(1000);
  assert.equal(sent.length, 2);
  // The account sheet asks inside itself (.konto-frage), no dialog of the browser: one that still opens is noted and fails below.
  const dialogs = []; page.on('dialog', d => { dialogs.push(d.message()); void d.dismiss(); });
  const frage = page.locator('.sheet .konto-frage');
  for (const name of ['Abmelden', 'Überall abmelden']) {
    await page.locator('.sheet').getByRole('button', { name, exact:true }).click();
    if (name === 'Überall abmelden') {
      // its own question first; a yes counts only half a second after the question stands on the page
      await frage.locator('p').filter({ hasText: 'Auf allen Geräten abmelden?' }).waitFor();
      assert.equal(logout,0);
      await page.waitForTimeout(700);
      await frage.getByRole('button', { name, exact:true }).click();
    }
    const warning = frage.locator('p').filter({ hasText: 'Trotzdem' });
    await warning.waitFor();
    assert.match(await warning.innerText(), /Gartenhaus.*gelöscht/);
    await frage.getByRole('button', { name:'Trotzdem abmelden', exact:true }).waitFor();
    await frage.getByRole('button', { name:'Abbrechen', exact:true }).click();
    await frage.waitFor({ state:'detached' });
    assert.equal(logout,0);
  }
  assert.deepEqual(dialogs,[]);
  await page.reload({ waitUntil: 'networkidle' });
  await page.locator('.topbar__konto').click();
  await checkLocal();
  assert.equal(sent.filter(batch => batch.includes('spools/valid')).length,2);
  reject = false;
  await page.getByText('Noch einmal versuchen', { exact: true }).click();
  // right after a sync asked for by hand the line says when it was done; opened anew, the sheet says since when everything is saved
  await page.locator('.sheet').getByText(/Abgeglichen um \d\d:\d\d\. Alles gespeichert\./).waitFor();
  assert(saved.has('projects/large'));
  await page.locator('.sheet__head').getByRole('button', { name:'Schließen', exact:true }).click();
  await page.locator('.sheet').first().waitFor({ state:'detached' });
  await page.locator('.topbar__konto').click();
  await page.locator('.sheet').getByText(/Gespeichert, zuletzt/).waitFor();
  await page.evaluate(() => {
    localStorage.setItem('3druckwerkbank:kartenglas', 'kontrast');
    localStorage.setItem('3druckwerkbank:inselbilder', 'sparsam');
    localStorage.setItem('3druckwerkbank:kartenglas:privat', 'nicht behalten');
  });
  await Promise.all([page.waitForResponse(r => r.url().endsWith('/auth/logout')), page.waitForEvent('load'),
    page.getByRole('button', {name:'Abmelden', exact:true}).click()]);
  assert.equal(logout,1);
  assert.deepEqual(await page.evaluate(() => [
    localStorage.getItem('3druckwerkbank:kartenglas'),
    localStorage.getItem('3druckwerkbank:inselbilder'),
    localStorage.getItem('3druckwerkbank:kartenglas:privat'),
    localStorage.getItem('3druckwerkbank:echt:v1')?.includes('Gartenhaus') ?? false,
  ]), ['kontrast', 'sparsam', null, false]);
  assert.deepEqual(errors,[]);
  console.log('OK Abgleich, Neustart und Abmeldeschutz. Private Daten entfernt, Glaswahl erhalten');
} finally { await browser.close(); }
