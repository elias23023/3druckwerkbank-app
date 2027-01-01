#!/usr/bin/env node
// Pictures of a few kilobytes that unpack to gigabytes (server/bildmasse.js): one of them in a shared workshop could end the tab of every
// member with a small phone.   node scripts/bildmasse-test.mjs
import assert from 'node:assert/strict'; import sharp from 'sharp';
import { MAX_POINTS, picturePoints, tooManyPoints } from '../server/bildmasse.js'; import { checkItem } from '../server/workshops.js';
let n = 0; const ok = (was) => { n++; console.log('OK  ' + was); };
const leer = (width, height) => sharp({ create: { width, height, channels: 3, background: '#804020' }, limitInputPixels: false });
for (const [art, mach] of Object.entries({ png: (s) => s.png(), jpeg: (s) => s.jpeg(), progressiv: (s) => s.jpeg({ progressive: true }), gif: (s) => s.gif(), webp: (s) => s.webp(), webpVerlustfrei: (s) => s.webp({ lossless: true }), webpProfil: (s) => s.webp().withMetadata(), jpegProfil: (s) => s.jpeg().withMetadata({ exif: { IFD0: { Copyright: 'x'.repeat(30_000) } } }), avif: (s) => s.avif({ effort: 0 }) })) { const b = await mach(leer(321, 123)).toBuffer(); assert.equal(picturePoints(b), 321 * 123, art); assert.equal(tooManyPoints(b), false); }
ok('the points of PNG, JPEG, GIF, WebP and AVIF are read from the head');

const gross = await leer(16_000, 16_000).png({ compressionLevel: 9, palette: true }).toBuffer(); assert.ok(gross.length < 300_000, `${gross.length}`); assert.equal(tooManyPoints(gross), true);
const foto = await leer(8064, 6048).jpeg({ quality: 30 }).toBuffer(); assert.equal(tooManyPoints(foto), false); ok(`${Math.round(gross.length / 1024)} kB with 16000 x 16000 points is too much, a photo of a phone with 48 million is not`);

// a small preview before the real frame, filling bytes, a canvas smaller than its first frame, a bitmap under another name
const sof = (w, h) => Buffer.from([0xff, 0xc2, 0, 11, 8, h >> 8, h & 255, w >> 8, w & 255, 1, 1, 0x11, 0]), klein = Buffer.concat([Buffer.from([0xff, 0xd8]), sof(10, 10), Buffer.from([0xff, 0xd9])]);
const app = Buffer.concat([Buffer.from([0xff, 0xe1, (klein.length + 2) >> 8, (klein.length + 2) & 255]), klein]);
assert.equal(picturePoints(Buffer.concat([Buffer.from([0xff, 0xd8]), app, Buffer.from([0, 7, 0xff, 0xff]), sof(60_000, 60_000), Buffer.alloc(9)])), 3.6e9);
const gif = Buffer.from('474946383961' + '0100' + '0100' + '000000' + '21f9040000000000' + '2c' + '00000000' + 'c05d' + 'c05d' + '00', 'hex'); assert.equal(picturePoints(gif), 24_000 ** 2);
const bmp = Buffer.alloc(54); bmp.write('BM'); bmp.writeInt32LE(20_000, 18); bmp.writeInt32LE(-20_000, 22); assert.equal(picturePoints(bmp), 4e8);
for (const b of [Buffer.alloc(0), Buffer.from('BM'), Buffer.from('GIF89a'), Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0]), Buffer.from('solid vase\nfacet'), gross.subarray(0, 20), Buffer.concat([Buffer.from([0xff, 0xd8]), Buffer.alloc(3e6, 0xff)])]) assert.equal(picturePoints(b), 0);
ok('a preview inside, filling bytes and a false canvas do not hide the real size; broken heads are no picture');

const nein = (why) => { throw new Error(why); }, daten = (b, art = 'png') => `data:image/${art};base64,${b.toString('base64')}`, insel = (photoDataUrl) => checkItem('projects', 'p', { id: 'p', island: { photoDataUrl } }, (s, t) => nein(t)), datei = (dataUrl) => checkItem('projects', 'p', { id: 'p', files: [{ id: 'f', dataUrl }] }, (s, t) => nein(t));
for (const setze of [insel, datei]) { assert.throws(() => setze(daten(gross)), /Bildpunkten/); assert.throws(() => setze(daten(bmp)), /Bildpunkten/); assert.doesNotThrow(() => setze(daten(foto, 'jpeg'))); assert.doesNotThrow(() => setze(daten(Buffer.from('kein Bild')))); assert.doesNotThrow(() => setze(`/api/files/${'a'.repeat(32)}`)); assert.throws(() => setze('https://example.com/x.png'), /Bild/); }
assert.ok(MAX_POINTS > 50e6 && MAX_POINTS < 64e6); ok('an entry with such a picture inside is refused by name, every other stays allowed');
console.log(`${n} OK`);
