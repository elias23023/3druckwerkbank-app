// node scripts/trim-insel.cjs <in.png> <out.png>   remove stray specks (visible components far smaller than the island), blank transparent colour, crop to the island
const sharp = require('sharp');
(async () => { const [src, out] = process.argv.slice(2); const { data: d, info } = await sharp(src).ensureAlpha().raw().toBuffer({ resolveWithObject: true }); const W = info.width, H = info.height, N = W * H;
  const lab = new Int32Array(N).fill(-1); const st = new Int32Array(N); const sizes = [];
  for (let s = 0; s < N; s++) { if (lab[s] >= 0 || d[s * 4 + 3] <= 8) continue; const id = sizes.length; let n = 0, sp = 0; st[sp++] = s; lab[s] = id;
    while (sp) { const p = st[--sp]; n++; const x = p % W; for (const q of [x > 0 ? p - 1 : -1, x < W - 1 ? p + 1 : -1, p - W, p + W, x > 0 ? p - W - 1 : -1, x < W - 1 ? p - W + 1 : -1, x > 0 ? p + W - 1 : -1, x < W - 1 ? p + W + 1 : -1]) { if (q < 0 || q >= N || lab[q] >= 0 || d[q * 4 + 3] <= 8) continue; lab[q] = id; st[sp++] = q; } }
    sizes.push(n); }
  const big = Math.max(...sizes); const keep = sizes.map((n) => n >= big * 0.0004); let removed = 0;
  let x0 = W, x1 = -1, y0 = H, y1 = -1; for (let i = 0; i < N; i++) { const l = lab[i]; if (l >= 0 && keep[l]) { const x = i % W, y = (i - x) / W; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; } else { if (l >= 0) removed++; d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = d[i * 4 + 3] = 0; } }
  const m = 4; x0 = Math.max(0, x0 - m); y0 = Math.max(0, y0 - m); x1 = Math.min(W - 1, x1 + m); y1 = Math.min(H - 1, y1 + m);
  await sharp(d, { raw: { width: W, height: H, channels: 4 } }).extract({ left: x0, top: y0, width: x1 - x0 + 1, height: y1 - y0 + 1 }).png().toFile(out);
  console.log(out, (x1 - x0 + 1) + 'x' + (y1 - y0 + 1), 'offset', x0, y0, 'components', sizes.length, 'kept', keep.filter(Boolean).length, 'removed px', removed); })();
