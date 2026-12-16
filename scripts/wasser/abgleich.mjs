// A simulated workshop, no account, files, hardware or network outside the local preview.
// VITE_API=node npm run build, then WASSER_APP=http://127.0.0.1:4173 node scripts/wasser/abgleich.mjs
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
    await page.locator('.sheet').getByText(/Gartenhaus.*3 MB/).waitFor();
    assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('3druckwerkbank:echt:v1')).state.projects[0].description.length), 3200000);
  };
  await checkLocal();
  await page.waitForTimeout(1000);
  assert.equal(sent.length, 2);
  for (const name of ['Abmelden', 'Überall abmelden']) {
    if (name === 'Überall abmelden') page.once('dialog', d => d.accept());
    const warning = new Promise(resolve => {
      const detect = async d => {
        if (!d.message().includes('Trotzdem')) return;
        page.off('dialog', detect);
        resolve(d.message());
        await d.dismiss();
      };
      page.on('dialog', detect);
    });
    await page.getByRole('button', { name, exact:true }).click();
    assert.match(await warning, /Gartenhaus.*gelöscht/);
    assert.equal(logout,0);
  }
  await page.reload({ waitUntil: 'networkidle' });
  await page.locator('.topbar__konto').click();
  await checkLocal();
  assert.equal(sent.filter(batch => batch.includes('spools/valid')).length,2);
  reject = false;
  await page.getByText('Noch einmal versuchen', { exact: true }).click();
  await page.locator('.sheet').getByText(/Gespeichert, zuletzt/).waitFor();
  assert(saved.has('projects/large'));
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
