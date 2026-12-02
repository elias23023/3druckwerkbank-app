// node scripts/optimize-island.mjs [--quelle <px> [--webp]] <name>...
//   assets-src/insel-<name>.png (or .webp) -> public/img/insel-<name>-{1254,640,256}.webp (trimmed); prints ISLAND_META sizes.
//   A source of 2048 px and more also gives insel-<name>-2048.webp (for large and sharp screens); Island.tsx offers it
//   to the browser for every island whose ISLAND_META width is 1700 or more (since 2 Dec 2026 the file may be narrower than 2048:
//   it holds the source's own width, the main islands of 2 Dec are 1796 to 1996 px wide).
//   --quelle <px>: first shrinks the (trimmed) source itself to that width. For pictures of 3000 px and more, which would put
//   15 to 20 MB each into git: cut out at full size, then shrink once (the six photographic main islands: --quelle 2048).
//   --webp (with --quelle): keeps the shrunk source as assets-src/insel-<name>.webp (quality 95, about a fifth of the PNG)
//   and removes the PNG. For the 38 photographic library islands, which need no night picture (island-nacht.mjs reads PNG).
import sharp from 'sharp';
import { writeFileSync, existsSync, unlinkSync } from 'node:fs';
const args = process.argv.slice(2); let quelle = 0;
const qi = args.indexOf('--quelle'); if (qi >= 0) { quelle = +args[qi + 1]; args.splice(qi, 2); }
const wi = args.indexOf('--webp'); const alsWebp = wi >= 0; if (alsWebp) args.splice(wi, 1);
for (const name of args) {
  const png = `assets-src/insel-${name}.png`, webp = `assets-src/insel-${name}.webp`; const file = existsSync(png) ? png : webp;
  let meta = await sharp(file).ensureAlpha().trim({ threshold: 8 }).toBuffer({ resolveWithObject: true });
  if (quelle && (meta.info.width > quelle || (alsWebp && file === png))) {
    const small = sharp(meta.data).resize({ width: quelle, kernel: 'lanczos3', withoutEnlargement: true });
    if (alsWebp) { writeFileSync(webp, await small.clone().webp({ quality: 95, alphaQuality: 100, effort: 5 }).toBuffer()); if (existsSync(png)) unlinkSync(png); meta = await small.png().toBuffer({ resolveWithObject: true }); }
    else { meta = await small.png({ compressionLevel: 9 }).toBuffer({ resolveWithObject: true }); writeFileSync(png, meta.data); }
  }
  const widths = meta.info.width >= 1700 ? [2048, 1254, 640, 256] : [1254, 640, 256];   // from 1700 px: the large file holds the source's own width (never enlarged), see `gross` in Island.tsx
  for (const w of widths) await sharp(meta.data).resize({ width: w, withoutEnlargement: true }).webp({ quality: w === 2048 ? 84 : 82, alphaQuality: 90 }).toFile(`public/img/insel-${name}-${w}.webp`);
  console.log(`'${name}': { w: ${meta.info.width}, h: ${meta.info.height} },${widths.length === 4 ? '   // + 2048' : ''}`);
}
