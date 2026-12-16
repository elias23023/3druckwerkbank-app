// Only the local preview and a fresh demo workshop. No real user files or network requests to other sites.
import assert from 'node:assert/strict';
import { APP, pw } from './lib.mjs';

const origin = new URL(APP);
assert(['localhost', '127.0.0.1', '[::1]'].includes(origin.hostname));

function holdPhoto() {
  localStorage.setItem('3druckwerkbank:willkommen', '1');
  localStorage.setItem('3druckwerkbank:bereich', 'demo');
  const read = FileReader.prototype.readAsDataURL;
  FileReader.prototype.readAsDataURL = function (file) {
    if (file.name !== 'probe.png') return read.call(this, file);
    window.releasePhoto = async () => {
      delete window.releasePhoto;
      // Wait for the app's own image decoder, even when the expected result is *no* preview.
      // A discarded read may also return early, before the app constructs an Image.
      const Original = window.Image;
      let decoded;
      window.Image = new Proxy(Original, {
        construct(target, args) {
          const image = Reflect.construct(target, args);
          decoded = new Promise((resolve, reject) => {
            image.addEventListener('load', resolve, { once: true });
            image.addEventListener('error', () => reject(new Error('Testbild nicht lesbar')), { once: true });
          });
          return image;
        },
      });
      try {
        await new Promise((resolve, reject) => {
          this.addEventListener('loadend', resolve, { once: true });
          this.addEventListener('error', () => reject(this.error), { once: true });
          read.call(this, file);
        });
        await decoded;
      } finally {
        window.Image = Original;
      }
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    };
  };
}

const browser = await pw.chromium.launch();
try {
  for (const [width, height] of [[2000, 993], [390, 844]]) {
    const page = await browser.newPage({ viewport: { width, height }, reducedMotion: 'reduce', serviceWorkers: 'block' });
    page.setDefaultTimeout(16000);
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.route('**/*', route => {
      const url = new URL(route.request().url());
      if (url.origin !== origin.origin) return route.abort();
      if (url.pathname.startsWith('/api/')) return route.fulfill({ json: {} });
      return route.continue();
    });
    await page.addInitScript(holdPhoto);
    await page.goto(APP + '/#/projekte');
    const png = await page.evaluate(() => {
      const c = document.createElement('canvas');
      c.width = 12; c.height = 8;
      c.getContext('2d').fillRect(0, 0, 8, 8);
      return c.toDataURL('image/png').split(',')[1];
    });
    const create = page.getByRole('button', { name: width < 900 ? /Neues Projekt/ : /Neu$/ }).first();
    const name = page.getByPlaceholder('z. B. Sensorhalter Garten');
    const description = page.getByPlaceholder('Was soll entstehen, wofür, welche Anforderungen?');
    const preview = page.locator('.sheet img[src^="data:image/"]');
    const choosePhoto = async () => {
      await page.getByLabel('Bild wählen', { exact: true }).setInputFiles({
        name: 'probe.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64'),
      });
      await page.waitForFunction(() => typeof window.releasePhoto === 'function');
      assert.equal(await preview.count(), 0);
    };
    const draft = () => page.evaluate(() => {
      window.dispatchEvent(new Event('pagehide'));
      return JSON.parse(localStorage.getItem('3druckwerkbank:v1')).state.ui.drafts['projekt:neu'];
    });

    await create.click();
    await name.fill('Erster Name');
    await description.fill('Erster Text');
    await choosePhoto();
    await name.fill('Windlicht');
    await description.fill('Mit Griff und Sternen');
    await page.evaluate(() => window.releasePhoto());
    await preview.waitFor();
    assert.equal(await name.inputValue(), 'Windlicht');
    assert.equal(await description.inputValue(), 'Mit Griff und Sternen');
    const saved = await draft();
    assert.equal(saved.name, 'Windlicht');
    assert.equal(saved.description, 'Mit Griff und Sternen');
    assert.equal(saved.pictureDropped, true);
    assert.equal(saved.photoDataUrl, undefined);
    assert.equal(saved.island.photoDataUrl, undefined);
    assert.doesNotMatch(JSON.stringify(saved), /data:image\//);

    await page.reload();
    await create.click();
    await page.getByText(/Das Bild bitte neu wählen/).waitFor();
    assert.equal(await name.inputValue(), 'Windlicht');
    assert.equal(await description.inputValue(), 'Mit Griff und Sternen');
    await choosePhoto();
    await page.getByRole('button', { name: 'Neu beginnen', exact: true }).click();
    await page.evaluate(() => window.releasePhoto());
    assert.equal(await preview.count(), 0);
    assert.equal(await name.inputValue(), '');
    assert.equal(await description.inputValue(), '');
    assert.equal(await draft(), undefined);
    assert.deepEqual(errors, []);
    await page.close();
    console.log('OK', width, 'verspätetes Projektfoto, Eingaben, fotofreier Entwurf und Neu beginnen');
  }
} finally { await browser.close(); }
