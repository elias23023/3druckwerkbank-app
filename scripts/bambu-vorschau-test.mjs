#!/usr/bin/env node
// node scripts/bambu-vorschau-test.mjs   the preview picture of a Bambu print (server/bambu.js, GET …/bambu/cover/:task): it comes out of
// the printed file, which can be a model from anywhere, and goes to every member. A few kilobytes that unpack to a gigabyte are no preview.
// Without a printer, without a database, without a browser.
import fs from 'node:fs'; import zlib from 'node:zlib';
import { coverPicture, pictureType } from '../server/bambu.js'; import { MAX_POINTS } from '../server/bildmasse.js';
let bad = 0; const ok = (name, good, info = '') => { if (!good) bad += 1; console.log(`${good ? 'OK  ' : 'FAIL'} ${name} ${good ? '' : info}`); };

/** a real PNG of one colour, built by hand: its size in bytes says nothing about its points */
const chunk = (kind, data) => { const body = Buffer.concat([Buffer.from(kind, 'latin1'), data]), b = Buffer.alloc(body.length + 8); b.writeUInt32BE(data.length, 0); body.copy(b, 4); b.writeUInt32BE(zlib.crc32(body), body.length + 4); return b; };
const png = (w, h, rows = h) => { const head = Buffer.alloc(13); head.writeUInt32BE(w, 0); head.writeUInt32BE(h, 4); head.set([8, 0, 0, 0, 0], 8); // 8 bit grey
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', head), chunk('IDAT', zlib.deflateSync(Buffer.alloc(rows * (w + 1), 0x80))), chunk('IEND', Buffer.alloc(0))]); };
/** a JPEG by its frame alone (as in bildmasse-test.mjs) */
const jpeg = (w, h) => Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 4, 0, 0]), Buffer.from([0xff, 0xc0, 0, 11, 8, h >> 8, h & 255, w >> 8, w & 255, 1, 1, 0x11, 0]), Buffer.from([0xff, 0xd9])]);
/** a WebP by its extended head alone */
const webp = (w, h) => { const b = Buffer.alloc(30); b.write('RIFF', 0, 'latin1'); b.writeUInt32LE(22, 4); b.write('WEBPVP8X', 8, 'latin1'); b.writeUInt32LE(10, 16); b.writeUIntLE(w - 1, 24, 3); b.writeUIntLE(h - 1, 27, 3); return b; };

const real = png(512, 512), got = coverPicture(real);
ok('a real preview of 512 x 512 points goes through, with its kind and its own bytes', got?.type === 'image/png' && got.buf === real, JSON.stringify(got?.type));
ok('JPEG and WebP of a usual size too', coverPicture(jpeg(512, 512))?.type === 'image/jpeg' && coverPicture(webp(1024, 1024))?.type === 'image/webp');

const huge = png(30_000, 30_000, 1); // the head alone decides what a browser sets aside
ok(`a PNG of ${huge.length} bytes that names 30000 x 30000 points is no preview`, huge.length < 2000 && pictureType(huge) === 'image/png' && coverPicture(huge) === null);
ok('nor a JPEG or a WebP with such a frame', pictureType(jpeg(60_000, 60_000)) === 'image/jpeg' && coverPicture(jpeg(60_000, 60_000)) === null && pictureType(webp(16_000, 16_000)) === 'image/webp' && coverPicture(webp(16_000, 16_000)) === null);
const side = Math.floor(Math.sqrt(MAX_POINTS));
ok('the limit is the one of every other picture (server/bildmasse.js)', coverPicture(png(side, side, 1)) !== null && coverPicture(png(side + 1, side + 1, 1)) === null, String(side));
ok('nothing, an answer cut off and other bytes stay no picture', [Buffer.alloc(0), undefined, null, Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>'), Buffer.from('<html><script>1</script>'), Buffer.from('GIF89a' + '\0'.repeat(20), 'latin1')].every((b) => coverPicture(b) === null));

// the function is of no use if the way past it stays open: the route hands on only what coverPicture let through
const src = fs.readFileSync(new URL('../server/bambu.js', import.meta.url), 'utf8');
const at = src.indexOf("api.get('/workshops/:id/bambu/cover/:task'"), route = at < 0 ? '' : src.slice(at, src.indexOf('\n  }));', at));
ok('the route takes its picture from coverPicture alone', /pic = coverPicture\(await readUpTo\(r, 3_000_000\)\)/.test(route) && !/pictureType\(/.test(route) && (route.match(/\bpic = /g) ?? []).length === 2, route.slice(0, 200));
ok('and still answers as a picture that can do nothing', /'X-Content-Type-Options': 'nosniff'/.test(route) && /default-src 'none'; sandbox/.test(route) && /fail\(404, 'Kein Vorschaubild\.'\)/.test(route));

console.log(bad ? `\n${bad} check(s) failed` : '\nall checks passed'); process.exit(bad ? 1 : 0);
