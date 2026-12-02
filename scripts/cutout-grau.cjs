// node scripts/cutout-grau.cjs <bild.png> <aus.png> [tol=14]   cut an object out of a plain grey backdrop that may carry a vignette.
// The backdrop is modelled as a smooth surface (quadratic in x and y, per colour channel), fitted in rounds: first on a
// border band, then on everything the flood fill found to be backdrop. Flood fill from the frame over pixels close to the
// model; enclosed backdrop patches (gaps in branches) are removed when they are close to the model and big enough.
const sharp = require('sharp');
function solve(A, b) { const n = b.length; for (let i = 0; i < n; i++) { let p = i; for (let r = i + 1; r < n; r++) if (Math.abs(A[r][i]) > Math.abs(A[p][i])) p = r; [A[i], A[p]] = [A[p], A[i]]; [b[i], b[p]] = [b[p], b[i]];
    for (let r = i + 1; r < n; r++) { const f = A[r][i] / A[i][i]; for (let c = i; c < n; c++) A[r][c] -= f * A[i][c]; b[r] -= f * b[i]; } }
  const x = new Array(n).fill(0); for (let i = n - 1; i >= 0; i--) { let s = b[i]; for (let c = i + 1; c < n; c++) s -= A[i][c] * x[c]; x[i] = s / A[i][i]; } return x; }
(async () => { const [src, out, tolS = '14'] = process.argv.slice(2); const TOL = +tolS;
  const { data: d, info } = await sharp(src).removeAlpha().raw().toBuffer({ resolveWithObject: true }); const W = info.width, H = info.height, N = W * H;
  const basis = (x, y) => { const u = x / W - 0.5, v = y / H - 0.5; return [1, u, v, u * u, v * v, u * v]; };
  const fit = (isBg) => { const coef = []; for (let ch = 0; ch < 3; ch++) { const A = Array.from({ length: 6 }, () => new Array(6).fill(0)), b = new Array(6).fill(0);
      for (let y = 0; y < H; y += 9) for (let x = 0; x < W; x += 9) { const i = y * W + x; if (!isBg(i, x, y)) continue; const f = basis(x, y), val = d[i * 3 + ch]; for (let r = 0; r < 6; r++) { b[r] += f[r] * val; for (let c = 0; c < 6; c++) A[r][c] += f[r] * f[c]; } }
      coef.push(solve(A, b)); } return coef; };
  const band = Math.round(Math.min(W, H) * 0.04);
  let coef = fit((i, x, y) => x < band || y < band || x >= W - band || y >= H - band);
  const dist = new Float32Array(N); const bg = new Uint8Array(N); const st = new Int32Array(N);
  const run = () => { for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = y * W + x, f = basis(x, y); let s = 0; for (let ch = 0; ch < 3; ch++) { let m = 0; for (let k = 0; k < 6; k++) m += coef[ch][k] * f[k]; const dd = d[i * 3 + ch] - m; s += dd * dd; } dist[i] = Math.sqrt(s); }
    bg.fill(0); let sp = 0; const push = (i) => { if (!bg[i] && dist[i] < TOL) { bg[i] = 1; st[sp++] = i; } };
    for (let x = 0; x < W; x++) { push(x); push((H - 1) * W + x); } for (let y = 0; y < H; y++) { push(y * W); push(y * W + W - 1); }
    while (sp) { const i = st[--sp]; const x = i % W; if (x > 0) push(i - 1); if (x < W - 1) push(i + 1); if (i >= W) push(i - W); if (i < N - W) push(i + W); } };
  for (let round = 0; round < 3; round++) { run(); coef = fit((i) => bg[i] === 1); }
  run();
  // enclosed patches
  const MIN = Math.round(N * 0.000004) + 12; const seen = new Uint8Array(N); let holes = 0, holePx = 0;
  for (let s = 0; s < N; s++) { if (bg[s] || seen[s] || dist[s] >= TOL * 0.6) continue; let sp = 0; st[sp++] = s; seen[s] = 1; const comp = [];
    while (sp) { const i = st[--sp]; comp.push(i); const x = i % W; for (const q of [x > 0 ? i - 1 : -1, x < W - 1 ? i + 1 : -1, i - W, i + W]) { if (q < 0 || q >= N || seen[q] || bg[q] || dist[q] >= TOL * 0.6) continue; seen[q] = 1; st[sp++] = q; } }
    if (comp.length >= MIN) { for (const i of comp) bg[i] = 2; holes++; holePx += comp.length; } }
  const o = Buffer.alloc(N * 4); for (let i = 0; i < N; i++) { let a = 255; if (bg[i]) a = 0; else { const x = i % W; const near = (x > 0 && bg[i - 1]) || (x < W - 1 && bg[i + 1]) || (i >= W && bg[i - W]) || (i < N - W && bg[i + W]); if (near) a = Math.max(60, Math.min(255, Math.round(255 * (dist[i] - TOL * 0.4) / 10))); }
    o[i * 4] = d[i * 3]; o[i * 4 + 1] = d[i * 3 + 1]; o[i * 4 + 2] = d[i * 3 + 2]; o[i * 4 + 3] = a; }
  await sharp(o, { raw: { width: W, height: H, channels: 4 } }).png({ compressionLevel: 6 }).toFile(out);
  let cnt = 0; for (let i = 0; i < N; i++) if (bg[i]) cnt++; console.log(out, 'removed', Math.round(100 * cnt / N) + ' %', 'patches', holes, holePx); })();
