/**
 * How many points a picture has, read from its head without unpacking it. A picture of one colour packs to almost nothing: 31 kB can
 * hold 16000 x 16000 points, and every browser that shows it needs a gigabyte for it. Its size in bytes says nothing about that.
 */
/** More than this is no picture to show (the app itself stores photos with at most 2000 points a side). Phones take up to 50 million, so a little above. */
export const MAX_POINTS = 52_000_000;

/** The points a browser would unpack for these bytes: 0 when they are no picture or their head cannot be read. */
export function picturePoints(b) {
  const word = (at, n) => b.toString('latin1', at, at + n), has = (n) => b.length >= n;
  try {
    if (has(24) && b[0] === 0x89 && word(1, 3) === 'PNG') return b.readUInt32BE(16) * b.readUInt32BE(20); // IHDR is always the first chunk
    if (has(10) && /^GIF8[79]a$/.test(word(0, 6))) return gif(b);
    if (has(4) && b[0] === 0xff && b[1] === 0xd8) return jpeg(b);
    if (has(30) && word(0, 4) === 'RIFF' && word(8, 4) === 'WEBP') {
      const kind = word(12, 4);
      if (kind === 'VP8X') return (b.readUIntLE(24, 3) + 1) * (b.readUIntLE(27, 3) + 1);
      if (kind === 'VP8L') { const v = b.readUInt32LE(21); return ((v & 0x3fff) + 1) * (((v >>> 14) & 0x3fff) + 1); }
      return (b.readUInt16LE(26) & 0x3fff) * (b.readUInt16LE(28) & 0x3fff);
    }
    if (has(12) && word(4, 4) === 'ftyp') return boxes(b);
    if (has(26) && word(0, 2) === 'BM') return Math.abs(b.readInt32LE(18)) * Math.abs(b.readInt32LE(22)); // (no type we take, but a browser shows it under any name)
  } catch { /* the head ends too early: no browser can show it either */ }
  return 0;
}
/** The frame of a JPEG: behind pieces of any length (Exif, colour profiles, a small preview with a frame of its own), so walk over them. */
function jpeg(b) {
  for (let at = 2; at < b.length - 8;) {
    if (b[at] !== 0xff || b[at + 1] === 0xff || b[at + 1] === 0) { at += 1; continue; } // filling between the pieces
    const m = b[at + 1];
    if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return b.readUInt16BE(at + 5) * b.readUInt16BE(at + 7);
    at += m === 0x01 || (m >= 0xd0 && m <= 0xd9) ? 2 : 2 + b.readUInt16BE(at + 2);
  }
  return 0;
}
/** A GIF names a canvas, and a browser widens it to the first frame if that is larger. */
function gif(b) {
  const w = b.readUInt16LE(6), h = b.readUInt16LE(8); let at = 13 + (b[10] & 0x80 ? 3 << ((b[10] & 7) + 1) : 0);
  while (b[at] === 0x21) { at += 2; while (b[at]) at += b[at] + 1; at += 1; }
  return b[at] === 0x2c && at + 9 <= b.length ? Math.max(w, b.readUInt16LE(at + 1) + b.readUInt16LE(at + 5)) * Math.max(h, b.readUInt16LE(at + 3) + b.readUInt16LE(at + 7)) : w * h;
}
/** AVIF: the box `ispe` names the size, once for the whole and once for each tile. The largest counts. */
function boxes(b) {
  let most = 0;
  for (let at = b.indexOf('ispe', 0, 'latin1'), n = 0; at >= 0 && at + 16 <= b.length && n < 10_000; at = b.indexOf('ispe', at + 4, 'latin1'), n += 1) most = Math.max(most, b.readUInt32BE(at + 8) * b.readUInt32BE(at + 12));
  return most;
}
/** An embedded picture (`data:image/…;base64,…`) or the bytes of a file. */
export const tooManyPoints = (x) => picturePoints(typeof x === 'string' ? Buffer.from(x.slice(x.indexOf(',') + 1), 'base64') : x) > MAX_POINTS;
