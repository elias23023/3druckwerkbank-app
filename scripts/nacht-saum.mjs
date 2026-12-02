// Removes the white fringe a picture AI leaves on a night island cut out from white: grass tips, hairs and drips along
// the outline that still carry the white background (bright and grey, while the island at night is warm and dark).
//   node scripts/nacht-saum.mjs <name>...   (assets-src/insel-<name>-nacht.png in place, then the webps as island-nacht.mjs writes them)
// Only pixels near the outline (RADIUS px from a transparent pixel) are touched; there a bright, grey pixel is taken as a
// mix of island and white: its alpha drops with its share of white and its colour turns dark warm green. Real white
// objects at the edge (the weather hut and the wind sock of Wetter) are spared by the boxes in KEEP (fractions of the picture).
import sharp from 'sharp';
const RADIUS = 16, MIN = 100, SPAN = 75, GREY = 60;
const KEEP = { wetter: [[0.61, 0.26, 0.70, 0.42], [0.76, 0.20, 0.83, 0.30]], archiv: [[0.575, 0.275, 0.592, 0.32], [0.713, 0.278, 0.731, 0.327]] };   // Archiv: the two lanterns in the tree
// boxes where every bright, grey pixel counts as white background, not only near the outline: the sky between the
// branches of the Archiv tree (the AI painted it cream, and the day picture is closed there, so the cut-out kept it)
const FREI = { archiv: [[0.47, 0, 0.85, 0.33]] };
const DARK = [70, 62, 34];   // what a fringe pixel turns into as its white goes: the dark warm green of grass at night
const clamp = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
for (const k of process.argv.slice(2)) {
  const file = `assets-src/insel-${k}-nacht.png`;
  const { data, info } = await sharp(file).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const W = info.width, H = info.height, N = W * H;
  // distance band: max filter of the transparent mask, rows then columns
  const open = new Uint8Array(N); for (let i = 0; i < N; i++) open[i] = data[i * 4 + 3] < 16 ? 1 : 0;
  const t = new Uint8Array(N), near = new Uint8Array(N);
  for (let y = 0; y < H; y++) { let last = -1e9; for (let x = 0; x < W; x++) { if (open[y * W + x]) last = x; t[y * W + x] = x - last <= RADIUS ? 1 : 0; }
    last = 1e9; for (let x = W - 1; x >= 0; x--) { if (open[y * W + x]) last = x; if (last - x <= RADIUS) t[y * W + x] = 1; } }
  for (let x = 0; x < W; x++) { let last = -1e9; for (let y = 0; y < H; y++) { if (t[y * W + x]) last = y; near[y * W + x] = y - last <= RADIUS ? 1 : 0; }
    last = 1e9; for (let y = H - 1; y >= 0; y--) { if (t[y * W + x]) last = y; if (last - y <= RADIUS) near[y * W + x] = 1; } }
  const frei = (FREI[k] || []).map(([a, b, c, d]) => [a * W, b * H, c * W, d * H]);
  const keep = (KEEP[k] || []).map(([a, b, c, d]) => [a * W, b * H, c * W, d * H]);
  let changed = 0, cleared = 0;
  for (let i = 0; i < N; i++) {
    const a = data[i * 4 + 3]; if (!a) continue;
    const x = i % W, y = (i / W) | 0;
    if (!near[i] && !frei.some(([x0, y0, x1, y1]) => x >= x0 && x <= x1 && y >= y0 && y <= y1)) continue;
    if (keep.some(([x0, y0, x1, y1]) => x >= x0 && x <= x1 && y >= y0 && y <= y1)) continue;
    const r = data[i * 4], g = data[i * 4 + 1], b = data[i * 4 + 2];
    const lo = Math.min(r, g, b), hi = Math.max(r, g, b);
    const s = clamp((lo - MIN) / SPAN) * clamp((GREY - (hi - lo)) / 30);   // share of white
    if (s <= 0) continue;
    changed++;
    if (s >= 0.97) { data[i * 4 + 3] = 0; cleared++; continue; }
    for (let c = 0; c < 3; c++) data[i * 4 + c] = Math.round(data[i * 4 + c] + (DARK[c] - data[i * 4 + c]) * s);
    data[i * 4 + 3] = Math.round(a * (1 - s) ** 1.5);
  }
  const png = await sharp(data, { raw: { width: W, height: H, channels: 4 } }).png({ compressionLevel: 9 }).toBuffer();
  await sharp(png).toFile(file);
  for (const width of [1254, 640, 256]) await sharp(png).resize({ width, withoutEnlargement: true }).webp({ quality: 82, alphaQuality: 90 }).toFile(`public/img/insel-${k}-nacht-${width}.webp`);
  if (W >= 1700) await sharp(png).webp({ quality: 84, alphaQuality: 90 }).toFile(`public/img/insel-${k}-nacht-2048.webp`);
  console.log(k, `${changed} Saum-Pixel bereinigt, davon ${cleared} ganz durchsichtig`);
}
