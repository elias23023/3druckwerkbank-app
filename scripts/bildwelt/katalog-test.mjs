// Read-only audit of the proposed prompts, installed images and measured overlay positions.
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { LOOKS, LANDSCAPE_WIDTHS, landscapeKey } from '../../src/scene/looks.ts';
import { SEASONS } from '../../src/lib/season.ts';
import { motive } from './katalog.mjs';

const path = name => fileURLToPath(new URL('../../' + name, import.meta.url));
const sources = readdirSync(path('assets-src'));
const served = readdirSync(path('public/img'));
const variants = new Map();
for (const name of served) {
  const match = /^(insel-.+|landschaft-wolken-.+|seite-.+)-(\d+)\.(webp|avif)$/.exec(name);
  if (!match) continue;
  const [, id, width, ext] = match;
  if (!variants.has(id)) variants.set(id, new Map());
  variants.get(id).set(width + '.' + ext, { name, width: Number(width) });
}

const all = new Map(motive.map(item => [item.id, item]));
assert.equal(motive.length, 132);
assert.equal(all.size, motive.length, 'Doppelte Motiv-ID');
assert.equal(new Set(motive.map(m => m.prompt)).size, motive.length, 'Wortgleiche Bildaufträge');
assert.deepEqual([...all.keys()].sort(), [...variants.keys()].sort(), 'Abweichung zum ausgelieferten Bildbestand');
for (const [kind, count] of Object.entries({ haupt: 12, projekt: 76, himmel: 28, handy: 16 })) {
  assert.equal(motive.filter(m => m.kind === kind).length, count, kind);
}

assert.deepEqual(motive.slice(0, 9).map(m => m.id), [
  'insel-druck', 'insel-druck-nacht', 'insel-bereich-garten', 'insel-bereich-garten-nacht',
  'landschaft-wolken-herbst-mittag', 'landschaft-wolken-herbst-abend', 'landschaft-wolken-herbst-nacht',
  'seite-start', 'seite-start-nacht',
]);

const skyKeys = new Set(SEASONS.flatMap(season => LOOKS.map(look => 'landschaft-' + landscapeKey(look, season))));
assert.deepEqual(new Set(motive.filter(m => m.kind === 'himmel').map(m => m.id)), skyKeys);
const islands = readFileSync(path('src/scene/Island.tsx'), 'utf8');
const dimensionsUi = new Map([...islands.matchAll(/['"]?([\w-]+)['"]?:\s*\{\s*w:\s*(\d+),\s*h:\s*(\d+)/g)]
  .map(([, id, w, h]) => ['insel-' + id, [Number(w), Number(h)]]));
assert.equal(dimensionsUi.size, 44);
const signs = new Map([...islands.matchAll(/\b(\w+): schild\(([\d., ]+)\)/g)].map(([, id, coords]) =>
  ['insel-' + id, coords.split(', ').map(Number)]));
assert.equal(signs.size, 6);
// Check the actual inner edge of the frame on both images. Sample across the edge at seven
// points per side. The median ignores an occasional blade of grass or a shadow in the corner.
async function checkSign(src, box) {
  const { data, info } = await sharp(path('assets-src/' + src)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const [left, top, w, h] = box.map((p, i) => p * (i % 2 ? info.height : info.width) / 100);
  const pixel = (x, y) => (Math.round(y) * info.width + Math.round(x)) * 4;
  const delta = (a, b) => Math.hypot(data[a] - data[b], data[a + 1] - data[b + 1], data[a + 2] - data[b + 2]);
  for (const [x, y, dx, dy] of [[left, top, 5, 0], [left + w, top, 5, 0], [left, top, 0, 5], [left, top + h, 0, 5]]) {
    const samples = [];
    for (let i = 2; i <= 8; i++) {
      const a = x + (dy ? w * i / 10 : 0), b = y + (dx ? h * i / 10 : 0);
      samples.push(delta(pixel(a - dx, b - dy), pixel(a + dx, b + dy)));
    }
    assert(samples.sort((a, b) => a - b)[3] > 35, src + ' · Schildkante bei ' + Math.round(x) + '/' + Math.round(y));
  }
}
const library = readFileSync(path('src/types.ts'), 'utf8').match(/export type LibraryIsland\s*=([^;]+);/)?.[1] ?? '';
assert.deepEqual(new Set([...library.matchAll(/'([^']+)'/g)].map(([, name]) => 'insel-' + name)),
  new Set(motive.filter(m => ['haupt', 'projekt'].includes(m.kind) && m.phase === 'tag').map(m => m.id)));

const done = new Set();
const dimensions = new Map();
const nightPhone = [];
let matched = 0;
for (const item of motive) {
  const { id, kind, phase, reference, ratio, prompt } = item;
  assert.deepEqual(Object.keys(item).sort(), ['id', 'kind', 'phase', 'prompt', 'ratio', 'reference']);
  assert(['3:2', '1:1', '16:9', '9:16'].includes(ratio), id);
  assert(prompt.includes(ratio), id);
  assert(!/undefined|null|\$\{/.test(prompt), id);
  assert(prompt.length > 300, id);
  if (reference !== null) {
    assert(done.has(reference), id + ' benötigt eine frühere Vorlage');
    assert.equal(ratio, all.get(reference).ratio, id);
    assert.equal(kind, all.get(reference).kind, id);
  }
  if (phase === 'nacht') assert.match(prompt, /^Relight only/, id);
  const files = variants.get(id);
  const sizes = [];
  if (kind === 'himmel') {
    assert.equal(phase, id.split('-').at(-1));
    const base = 'landschaft-wolken-herbst-mittag';
    const midday = phase === 'mittag' ? base : id.replace(/-[^-]+$/, '-mittag');
    assert.equal(reference, id === base ? null : midday, id);
    assert.equal(ratio, '16:9');
    for (const width of LANDSCAPE_WIDTHS) sizes.push(width + '.avif', width + '.webp');
  } else {
    const night = id.endsWith('-nacht');
    assert.equal(phase, night ? 'nacht' : 'tag', id);
    assert.equal(reference, night ? id.slice(0, -6) : null, id);
    if (kind === 'handy') {
      assert(id.startsWith('seite-'));
      assert.equal(ratio, '9:16');
      assert(prompt.includes('390 × 844'));
      sizes.push('540.webp', '830.webp', '1290.webp');
    } else {
      assert(id.startsWith('insel-'));
      assert(prompt.includes('No crosses, summit markers or crucifixes on any peaks, buildings, roofs or in the background.'), id);
      assert.equal(signs.has(reference ?? id), kind === 'haupt');
      assert.match(prompt, /alpha/i, id);
      sizes.push('256.webp', '640.webp', '1254.webp');
      if (kind === 'haupt') {
        sizes.push('2048.webp');
        if (!night) {
          const [x, y, w, h] = signs.get(id);
          assert(prompt.includes('left ' + x + '%, top ' + y + '%, width ' + w + '%, height ' + h + '%'), id);
        }
      } else if (!night) assert.match(prompt, /No name panel/, id);
    }
  }
  for (const key of sizes) assert(files.has(key), id + ' fehlt in ' + key);

  const src = ['handy', 'himmel'].includes(kind)
    ? (kind === 'handy' ? 'szenen/' : '') + id + '.jpg'
    : sources.find(s => s === id + '.png' || s === id + '.webp');
  assert(src, 'Kein Quellbild für ' + id);
  const { width, height, hasAlpha } = await sharp(path('assets-src/' + src)).metadata();
  dimensions.set(id, [width, height]);
  if (kind === 'haupt' || kind === 'projekt') {
    assert(hasAlpha, id + ' hat keine Alphamaske');
    assert.deepEqual([width, height], dimensionsUi.get(reference ?? id), id + ' · Maße in ISLAND_META');
    if (kind === 'haupt') await checkSign(src, signs.get(reference ?? id));
    if (!reference) {
      assert(prompt.includes(width + ' × ' + height), id);
      assert.equal(ratio, width / height > 1.2 ? '3:2' : '1:1');
    }
  }
  if (reference && kind !== 'handy') {
    const [w, h] = dimensions.get(reference);
    if (width !== w || height !== h) {
      console.warn('Bestand prüfen ·', id, width + '×' + height, '· Vorlage', w + '×' + h);
    }
  }
  for (const file of files.values()) {
    const meta = await sharp(path('public/img/' + file.name)).metadata();
    if (kind === 'handy' && phase === 'nacht' && meta.width !== file.width) {
      nightPhone.push(file.name + ' (' + meta.width + ' px)');
    } else assert.equal(meta.width, file.width, file.name);
    if (kind === 'haupt' || kind === 'projekt') {
      assert(meta.hasAlpha, file.name);
      assert(Math.abs(meta.height - height * meta.width / width) <= 1, file.name + ' · Bildverhältnis');
    }
    matched++;
  }
  done.add(id);
}
const clock = islands.match(/UHR_BOX = zifferblatt\(([\d., ]+)\)/)[1].split(', ').map(Number);
const clockPercent = clock.map((px, i) => +(100 * px / dimensionsUi.get('insel-heute')[i % 2]).toFixed(2));
const air = readFileSync(path('src/scene/Lebenszeichen.tsx'), 'utf8');
const ventPercent = air.match(/druck: \{ left: '([\d.]+)%', top: '([\d.]+)%'/).slice(1).map(Number);
const anchors = new Map([['insel-heute', clockPercent], ['insel-druck', ventPercent]]);
for (const [, id, l, r, t, b] of islands.matchAll(/(rahmen|staffelei): \{ left: '([\d.]+)%', right: '([\d.]+)%', top: '([\d.]+)%', bottom: '([\d.]+)%'/g)) {
  anchors.set('insel-' + id, [+l, +(100 - r).toFixed(2), +t, +(100 - b).toFixed(2)]);
}
assert.equal(anchors.size, 4);
for (const [id, values] of anchors) {
  for (const suffix of ['', '-nacht']) {
    const prompt = all.get(id + suffix).prompt;
    for (const value of values) assert(prompt.includes(value + '%'), id + suffix + ' · Anker bei ' + value + '%');
  }
}
// Verify paired masks in the files browsers actually decode, including the 4K-source main islands.
let pairs = 0;
for (const { id, kind, phase } of motive) {
  if (!['haupt','projekt'].includes(kind) || phase !== 'tag') continue;
  const sizes = kind === 'haupt' ? [256,640,1254,2048] : [256,640,1254];
  for (const width of sizes) {
    const mask = suffix => sharp(path('public/img/' + id + suffix + '-' + width + '.webp'))
      .extractChannel('alpha').raw().toBuffer();
    const [day, night] = await Promise.all([mask(''), mask('-nacht')]);
    assert(day.equals(night), 'Unterschiedliche Konturen bei ' + id + ' mit Breite ' + width);
    pairs++;
  }
}
assert.equal(pairs, 138);
for (const name of ['ideenfenster', 'sonnenpfad', 'ideenfenster-nacht', 'sonnenpfad-nacht']) {
  const { width, height } = await sharp(path('public/img/' + name + '.webp')).metadata();
  assert.deepEqual([width,height], [1152,648]);
}
if (nightPhone.length) {
  console.warn('Bestand prüfen ·', nightPhone.length, 'abweichende Handybreiten bei Nacht, z. B.', nightPhone[0]);
}
console.log('OK ·', motive.length, 'Motive und Quellen ·', matched, 'Bilddateien · Reihenfolge, Anker und Referenzen geprüft');
