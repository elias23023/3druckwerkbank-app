// The strip behind the sun's way in the card of the day (src/ui/Tageskarte.tsx): the peaks and the first clouds of the same
// sea of clouds that lies behind the whole app, so the card and the scene show one place.
// assets-src/landschaft-wolken-<season>-<phase>.jpg -> public/img/sonnenpfad-<season>-<phase>.webp (960 px wide, about 20 kB)
// The strip runs from 28 % to 80 % of the picture; the edge of the clouds lies at 49 % of the strip, which is where the
// stylesheet (src/styles/runde/tageskarte.css) puts the ground line of the curve. Other numbers here: change them there too.
// usage: node scripts/optimize-sonnenpfad.mjs
import sharp from 'sharp';
import { readdirSync } from 'node:fs';
const VON = .28, BIS = .80;
for (const f of readdirSync('assets-src').filter((x) => /^landschaft-wolken-[a-z]+-[a-z]+\.jpg$/.test(x))) {
  const src = `assets-src/${f}`, { width, height } = await sharp(src).metadata();
  const r = await sharp(src).extract({ left: 0, top: Math.round(height * VON), width, height: Math.round(height * (BIS - VON)) }).resize({ width: 960 }).webp({ quality: 80, effort: 6 }).toFile(`public/img/${f.replace('landschaft-wolken', 'sonnenpfad').replace('.jpg', '.webp')}`);
  console.log(f, `${r.width}x${r.height}`, `${(r.size / 1000).toFixed(0)} kB`);
}
