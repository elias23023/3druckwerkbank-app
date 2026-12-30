/**
 * A small QR encoder for one purpose: the otpauth link of the second step, drawn in this browser, so the key never leaves it (an
 * online generator would get to see it). ISO/IEC 18004, byte mode, error correction M, versions 1 to 20 (up to 666 bytes); no
 * imports. Test against an independent encoder and decoder: `node scripts/qr-test.mjs`.
 */
const EC_PER_BLOCK = [0, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26, 30, 22, 22, 24, 24, 28, 28, 26, 26, 26];
const BLOCKS = [0, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5, 5, 8, 9, 9, 10, 10, 11, 13, 14, 16];

/** Modules that carry data and correction bits (everything but finders, timing, alignment, format and version). */
function rawModules(v: number): number {
  let n = (16 * v + 128) * v + 64;
  if (v >= 2) { const a = Math.floor(v / 7) + 2; n -= (25 * a - 10) * a - 55; if (v >= 7) n -= 36; }
  return n;
}
const dataBytes = (v: number) => Math.floor(rawModules(v) / 8) - EC_PER_BLOCK[v] * BLOCKS[v];

/** Product in GF(256) with the polynomial of the standard, 0x11D. */
function mul(a: number, b: number): number { let z = 0; for (let i = 7; i >= 0; i--) { z = (z << 1) ^ ((z >>> 7) * 0x11d); z ^= ((b >>> i) & 1) * a; } return z; }
function generator(n: number): number[] {
  const g = Array<number>(n).fill(0); g[n - 1] = 1; let root = 1;
  for (let i = 0; i < n; i++) { for (let j = 0; j < n; j++) { g[j] = mul(g[j], root); if (j + 1 < n) g[j] ^= g[j + 1]; } root = mul(root, 2); }
  return g;
}
function correction(data: number[], g: number[]): number[] {
  const r = g.map(() => 0);
  for (const b of data) { const f = b ^ (r.shift() as number); r.push(0); g.forEach((c, i) => { r[i] ^= mul(c, f); }); }
  return r;
}
function alignment(v: number): number[] {
  if (v === 1) return [];
  const n = Math.floor(v / 7) + 2; const step = Math.floor((v * 8 + n * 3 + 5) / (n * 4 - 4)) * 2; const out = [6];
  for (let p = v * 4 + 10; out.length < n; p -= step) out.splice(1, 0, p);
  return out;
}
const MASKS: ((x: number, y: number) => boolean)[] = [
  (x, y) => (x + y) % 2 === 0, (_x, y) => y % 2 === 0, (x) => x % 3 === 0, (x, y) => (x + y) % 3 === 0,
  (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0, (x, y) => ((x * y) % 2) + ((x * y) % 3) === 0,
  (x, y) => (((x * y) % 2) + ((x * y) % 3)) % 2 === 0, (x, y) => (((x + y) % 2) + ((x * y) % 3)) % 2 === 0,
];

/** How hard a mask is to read (the four rules of the standard); the smallest wins. */
function penalty(m: boolean[][]): number {
  const n = m.length; let p = 0; const FINDER = [true, false, true, true, true, false, true];
  for (const at of [(a: number, b: number) => m[a][b], (a: number, b: number) => m[b][a]]) {
    for (let a = 0; a < n; a++) {
      let run = 1;
      for (let b = 1; b <= n; b++) { if (b < n && at(a, b) === at(a, b - 1)) run += 1; else { if (run >= 5) p += run - 2; run = 1; } }
      for (let b = 0; b + 7 <= n; b++) {
        if (!FINDER.every((d, i) => at(a, b + i) === d)) continue;
        const light = (from: number) => { for (let i = from; i < from + 4; i++) if (i >= 0 && i < n && at(a, i)) return false; return true; }; // beyond the edge it is light
        if (light(b - 4)) p += 40; if (light(b + 7)) p += 40;
      }
    }
  }
  let dark = 0;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { if (m[y][x]) dark += 1; if (x + 1 < n && y + 1 < n && m[y][x] === m[y][x + 1] && m[y][x] === m[y + 1][x] && m[y][x] === m[y + 1][x + 1]) p += 3; }
  return p + Math.floor(Math.abs(dark * 20 - n * n * 10) / (n * n)) * 10;
}

/** The modules of the code, true = dark, `[row][column]`, without the quiet zone (four light modules all around are needed). `null`: the text is too long. */
export function qr(text: string, mask?: number): boolean[][] | null {
  const bytes = [...new TextEncoder().encode(text)];
  let v = 1; const head = () => 4 + (v < 10 ? 8 : 16);
  while (v <= 20 && head() + bytes.length * 8 > dataBytes(v) * 8) v += 1;
  if (v > 20) return null;
  // ---- the bits: mode, length, bytes, end, padding ----
  const bits: number[] = []; const put = (value: number, len: number) => { for (let i = len - 1; i >= 0; i--) bits.push((value >>> i) & 1); };
  put(4, 4); put(bytes.length, v < 10 ? 8 : 16); for (const b of bytes) put(b, 8);
  const room = dataBytes(v) * 8; put(0, Math.min(4, room - bits.length)); put(0, (8 - (bits.length % 8)) % 8);
  for (let pad = 0xec; bits.length < room; pad ^= 0xec ^ 0x11) put(pad, 8);
  const data = Array.from({ length: room / 8 }, (_, i) => bits.slice(i * 8, i * 8 + 8).reduce((a, b) => (a << 1) | b, 0));
  // ---- blocks with their correction bytes, interleaved ----
  const total = Math.floor(rawModules(v) / 8); const nb = BLOCKS[v]; const ec = EC_PER_BLOCK[v]; const short = nb - (total % nb); const len = Math.floor(total / nb) - ec;
  const g = generator(ec); const parts: { d: number[]; e: number[] }[] = []; let k = 0;
  for (let i = 0; i < nb; i++) { const d = data.slice(k, k + len + (i < short ? 0 : 1)); k += d.length; parts.push({ d, e: correction(d, g) }); }
  const stream: number[] = [];
  for (let i = 0; i <= len; i++) for (const p of parts) if (i < p.d.length) stream.push(p.d[i]);
  for (let i = 0; i < ec; i++) for (const p of parts) stream.push(p.e[i]);
  // ---- the fixed parts ----
  const n = v * 4 + 17; const m = Array.from({ length: n }, () => Array<boolean>(n).fill(false)); const fixed = Array.from({ length: n }, () => Array<boolean>(n).fill(false));
  const set = (x: number, y: number, dark: boolean) => { if (x < 0 || y < 0 || x >= n || y >= n) return; m[y][x] = dark; fixed[y][x] = true; };
  for (let i = 0; i < n; i++) { set(6, i, i % 2 === 0); set(i, 6, i % 2 === 0); }
  for (const [cx, cy] of [[3, 3], [n - 4, 3], [3, n - 4]]) for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) { const r = Math.max(Math.abs(dx), Math.abs(dy)); set(cx + dx, cy + dy, r !== 2 && r !== 4); }
  const al = alignment(v); const last = al.length - 1;
  al.forEach((ay, i) => al.forEach((ax, j) => { if ((i === 0 && j === 0) || (i === 0 && j === last) || (i === last && j === 0)) return; for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) set(ax + dx, ay + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1); }));
  const format = (which: number) => {
    let r = which; for (let i = 0; i < 10; i++) r = (r << 1) ^ ((r >>> 9) * 0x537); // level M is 00: the five data bits are the mask alone
    const f = ((which << 10) | r) ^ 0x5412; const bit = (i: number) => ((f >>> i) & 1) === 1;
    for (let i = 0; i <= 5; i++) set(8, i, bit(i)); set(8, 7, bit(6)); set(8, 8, bit(7)); set(7, 8, bit(8)); for (let i = 9; i < 15; i++) set(14 - i, 8, bit(i));
    for (let i = 0; i < 8; i++) set(n - 1 - i, 8, bit(i)); for (let i = 8; i < 15; i++) set(8, n - 15 + i, bit(i)); set(8, n - 8, true);
  };
  format(0);
  if (v >= 7) { let r = v; for (let i = 0; i < 12; i++) r = (r << 1) ^ ((r >>> 11) * 0x1f25); const w = (v << 12) | r; for (let i = 0; i < 18; i++) { const dark = ((w >>> i) & 1) === 1; const a = n - 11 + (i % 3); const b = Math.floor(i / 3); set(a, b, dark); set(b, a, dark); } }
  // ---- the bits, in columns of two from the right, up and down ----
  let i = 0;
  for (let right = n - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let vert = 0; vert < n; vert++) for (let j = 0; j < 2; j++) { const x = right - j; const y = ((right + 1) & 2) === 0 ? n - 1 - vert : vert; if (!fixed[y][x] && i < stream.length * 8) { m[y][x] = ((stream[i >>> 3] >>> (7 - (i & 7))) & 1) === 1; i += 1; } }
  }
  // ---- the mask ----
  const flip = (which: number) => { for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (!fixed[y][x] && MASKS[which](x, y)) m[y][x] = !m[y][x]; };
  let best = mask ?? 0; if (mask === undefined) { let least = Infinity; for (let w = 0; w < 8; w++) { flip(w); format(w); const p = penalty(m); if (p < least) { least = p; best = w; } flip(w); } }
  flip(best); format(best);
  return m;
}
/** The dark modules as one SVG path, one unit per module, the quiet zone included in `size`. */
export function qrPath(m: boolean[][], quiet = 4): { size: number; d: string } {
  let d = ''; m.forEach((row, y) => { for (let x = 0; x < row.length; x++) { if (!row[x]) continue; let w = 1; while (row[x + w]) w += 1; d += `M${x + quiet} ${y + quiet}h${w}v1h-${w}z`; x += w; } });
  return { size: m.length + quiet * 2, d };
}
