// Offline reference checks, including the actual pixels of the SVG handed to the user.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { jsx } from 'react/jsx-runtime';
import { renderToStaticMarkup } from 'react-dom/server';
import sharp from 'sharp';
import { createServer } from 'vite';
import { etikett, findeRollenId, qrMatrix, rollencode } from '../src/lib/etikett.ts';

// Source: qrcode-terminal 0.12.0, vendor/QRCode. Reproduce in a separate reference installation:
// new QRCode(6, 0), addData(origin + '/#/material/' + code), makeImpl(false, mask).
// SHA-256 over 41 rows of 41 bytes (white 0, black 1). The app and its tests need no QR dependency.
const vectors = [
  [253, 'a'.repeat(38), '250d871df44f95f1af4f1cd1', '50ec68624c295f0edf23db45100537d572932c976ac6953943840f873df8330f'],
  [1, 'aa', '6ea39c858cac93fd3924813f', 'ec344db9f80588fb6a44755fe28255a090ba3597c0c37d3f85b6d3fcbdba4485'],
  [0, 'werkstatt', '88e78481cb8d61f4c5dda006', '3a5eb67aa71278dc281ae5fe3b2a708305a49279e57450f61fed0055ff6e4d12'],
  [29, 'werkstatt', 'd2ab9a7a73500d0d9b470636', 'c97a64c1a4f367d399a5b82032912b8c32aafc4930bf053d2a29b795952dff62'],
  [15, 'werkstatt', 'f6ea6cde29f67134874a19f1', 'db3a0f4aa4bb31f49b0095d8786bed918bd44ca9276d54cc43961267f08acf4f'],
  [91, 'werkstatt', '07fd47b50605c99ea7fed7fb', '3836fe0b550971744ec417d2ce73d3ca820e38b2649d2b1ed2a4064932feeba5'],
  [35, 'werkstatt', '28d2dcdaa8d6aea8cb28dba3', 'd0de5d86e8c9680365fd79471418f27ebf6a477db18fe7f3523335ec56d70eeb'],
  [31, 'a'.repeat(32), '4b1ea4ff6b070b4321912405', 'e5d78ea2fce7a2cf3a0e0de6aa4036c2b4514fb0a25249d65f9b92cb7921127e'],
];
const hash = bytes => createHash('sha256').update(Uint8Array.from(bytes)).digest('hex');
for (const [mask, [index, hostname, code, digest]] of vectors.entries()) {
  const id = 'demo-' + index;
  const origin = 'https://' + hostname + '.example';
  const url = origin + '/#/material/' + code;
  assert.equal(await rollencode(id), code);
  const matrix = qrMatrix(url);
  assert.equal(matrix.mask, mask);
  assert.equal(hash(matrix.cells.flatMap(row => [...row])), digest);
  const label = await etikett(id, origin);
  assert.equal(label.code, code);
  assert(!label.svg.includes(id));
  const raster = await sharp(Buffer.from(label.svg), { density: 131 }).greyscale().raw().toBuffer({ resolveWithObject: true });
  const { width, channels } = raster.info;
  const center = i => Math.floor((i + 0.5) * width / 49);
  const pixels = [];
  for (let y = 0; y < 49; y++) for (let x = 0; x < 49; x++) {
    const value = raster.data[(center(y) * width + center(x)) * channels];
    if (x < 4 || x >= 45 || y < 4 || y >= 45) assert.equal(value, 255, 'Vier freie Module rund um den Code');
    else pixels.push(Number(value < 128));
  }
  assert.equal(hash(pixels), digest, 'Gedrucktes SVG, Maske ' + mask);
}
assert.equal(hash(qrMatrix('z'.repeat(106)).cells.flatMap(row => [...row])),
  'cb5e7550bbc9b554814ae120eb7f826a42aad9a7ff046010bf24ec9eafcbe07b');
assert.throws(() => qrMatrix('z'.repeat(107)), RangeError);
assert.throws(() => qrMatrix('ä'), RangeError);
await assert.rejects(etikett('id', 'file:///local'));
const privateId = 'Müller/001?uid=privat';
const code = await rollencode(privateId);
const spools = [{ id: 'andere' }, { id: privateId, notes: 'Privat', grams: 123 }];
assert.equal(await findeRollenId(spools, code), privateId);
assert.equal(await findeRollenId([], code), undefined);
assert.equal(await findeRollenId(spools.concat(spools), code), undefined);
assert.equal(await findeRollenId(spools, privateId), undefined);
assert.deepEqual(await etikett(privateId, 'https://eigene.example'),
  await etikett(privateId, 'https://name:pass@eigene.example/privat?token=beispiel#/konto'));
console.log('OK QR-Etiketten · 8 Referenzmatrizen, SVG-Pixel und Ruherand, Größenlimit, Kennung und Datenschutz');

const vite = await createServer({ configFile: false, server: { middlewareMode: true, hmr: false, watch: null },
  optimizeDeps: { noDiscovery: true } });
try {
  const { Filamentrolle, Rollenkarte, Rollendetail } = await vite.ssrLoadModule('/src/ui/Filamentrolle.tsx');
  const render = (component, spool) => renderToStaticMarkup(jsx(component, { spool }));
  const base = { initialGrams: 1000, remainingGrams: 350, reservedGrams: 150, colorHex: '#932eca', label: 'Violett' };
  const filled = render(Filamentrolle, base);
  assert.equal(filled, render(Filamentrolle, { ...base, reservedGrams: 350 }));
  assert.match(filled, /data-fuellung="35"/);
  assert.match(filled, /class="filamentrolle__faden" fill="#932eca"/);
  assert.doesNotMatch(render(Filamentrolle, { ...base, remainingGrams: 0 }), /__faden/);
  assert.doesNotMatch(render(Filamentrolle, { ...base, colorHex: 'url(https:\/\/example.invalid)' }), /example\.invalid/);
  const card = render(Rollenkarte, base);
  assert.match(card, /200 g frei/);
  assert.match(card, /150 g reserviert/);
  const shortage = render(Rollendetail, { ...base, reservedGrams: 410 });
  assert.match(shortage, /0 g frei/);
  assert.match(shortage, /fehlen 60 g/);
  assert.doesNotMatch(shortage, /data:image/); // private details do not render a label on first paint
  for (const remainingGrams of [0, 1, 150, 500, 1000]) {
    const svg = render(Filamentrolle, { ...base, remainingGrams }).replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" ');
    const { info } = await sharp(Buffer.from(svg)).png().toBuffer({ resolveWithObject: true });
    assert.equal(info.width, 160);
  }
  console.log('OK Rollen · Füllmenge, Farbton, leere Rolle, freie und überbuchte Reserven, lokales SVG-Rendering');
} finally {
  await vite.close();
}
