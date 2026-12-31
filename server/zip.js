/**
 * Writes a ZIP while it is sent: one entry after the other, nothing but the list of names stays in memory. Plain ZIP without
 * compression for files (pictures and 3MF are packed already), deflate for text that was packed beforehand. Every entry carries its
 * checksum and size in front of the data, so any program can open it, also one that reads from front to back. Below 4 GB and 65 535
 * entries only (a workshop holds 500 MB of files).
 */
import { once } from 'node:events';
import fs from 'node:fs';
import zlib from 'node:zlib';
import { setImmediate as turn } from 'node:timers/promises';

/** For long work made of many small steps: awaited at every step, it lets the other requests in once 20 ms have passed. */
export function breather() {
  let since = performance.now();
  return async () => { if (performance.now() - since > 20) { await turn(); since = performance.now(); } };
}

const dosTime = (d) => ({ time: (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1), date: ((Math.max(1980, d.getFullYear()) - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate() });

/** out: the stream to write to. Every call has to be awaited before the next one. */
export function zipWriter(out, at = new Date()) {
  const list = []; let offset = 0; const { time, date } = dosTime(at); const breathe = breather();
  /** Waits until the other side has taken what was written: a slow line must not make the server collect the whole archive. */
  async function put(buf) {
    if (out.destroyed) throw Object.assign(new Error('closed'), { code: 'ZIP_CLOSED' });
    offset += buf.length; if (out.write(buf)) return breathe(); // (thousands of small entries never fill the line, so nothing else would make this wait)
    const gone = new AbortController(); const closed = () => gone.abort(); out.once('close', closed);
    try { await once(out, 'drain', { signal: gone.signal }); } catch { throw Object.assign(new Error('closed'), { code: 'ZIP_CLOSED' }); } finally { out.off('close', closed); }
  }
  /** The 26 bytes that stand both in front of an entry and in the list at the end. */
  function fields(name, { crc, size, packed = size, method = 0 }) {
    const b = Buffer.alloc(26); b.writeUInt16LE(20, 0); b.writeUInt16LE(0x800, 2); /* names in UTF-8 */ b.writeUInt16LE(method, 4); b.writeUInt16LE(time, 6); b.writeUInt16LE(date, 8);
    b.writeUInt32LE(crc, 10); b.writeUInt32LE(packed, 14); b.writeUInt32LE(size, 18); b.writeUInt16LE(Buffer.byteLength(name), 22); return b;
  }
  async function head(name, about) { const f = fields(name, about); list.push({ name, f, offset }); await put(Buffer.concat([Buffer.from([0x50, 0x4b, 3, 4]), f, Buffer.from(name)])); }
  return {
    /** A few kB or a picture that is in memory already. */
    async buffer(name, data) { await head(name, { crc: zlib.crc32(data), size: data.length }); await put(data); },
    /** What `packer` below made. */
    async packed(name, p) { await head(name, { ...p, method: 8 }); for (const c of p.chunks) await put(c); },
    /** A file on the disk, read twice in small pieces: first for the checksum, then to send it. */
    async file(name, path) {
      let crc = 0, size = 0; for await (const c of fs.createReadStream(path)) { crc = zlib.crc32(c, crc); size += c.length; }
      await head(name, { crc, size }); let sent = 0; for await (const c of fs.createReadStream(path)) { sent += c.length; await put(c); }
      if (sent !== size) throw new Error('file changed'); // never happens to stored files; the archive would be broken
      return size;
    },
    async end() {
      const start = offset;
      for (const e of list) { const rest = Buffer.alloc(14); rest.writeUInt32LE(e.offset, 10); await put(Buffer.concat([Buffer.from([0x50, 0x4b, 1, 2, 20, 0]), e.f, rest, Buffer.from(e.name)])); }
      const end = Buffer.alloc(22); end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(list.length, 8); end.writeUInt16LE(list.length, 10); end.writeUInt32LE(offset - start, 12); end.writeUInt32LE(start, 16);
      await put(end); return offset;
    },
  };
}

/** Packs text that arrives piece by piece (the entries of a workshop, 40 MB at most, a tenth of it packed). */
export function packer() {
  const z = zlib.createDeflateRaw({ level: 6 }); const chunks = []; let crc = 0, size = 0; z.on('data', (c) => chunks.push(c));
  return {
    async add(text) { const b = Buffer.from(text); crc = zlib.crc32(b, crc); size += b.length; if (!z.write(b)) await once(z, 'drain'); },
    async done() { z.end(); await once(z, 'end'); return { chunks, crc, size, packed: chunks.reduce((a, c) => a + c.length, 0) }; },
  };
}
