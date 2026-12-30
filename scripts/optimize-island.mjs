// node scripts/optimize-island.mjs [--quelle <px> [--webp]] <name>...
//   assets-src/insel-<name>.png (or .webp) -> public/img/insel-<name>-{1254,640,256}.webp (trimmed); prints ISLAND_META sizes.
//   A source of 2048 px and more also gives insel-<name>-2048.webp (for large and sharp screens); Island.tsx offers it
//   to the browser for every island whose ISLAND_META width is 1700 or more (since 2 Dec 2026 the file may be narrower than 2048:
//   it holds the source's own width, the main islands of 2 Dec are 1796 to 1996 px wide).
//   --quelle <px>: first shrinks the (trimmed) source itself to that width. For pictures of 3000 px and more, which would put
//   15 to 20 MB each into git: cut out at full size, then shrink once (the six photographic main islands: --quelle 2048).
//   --webp (with --quelle): keeps the shrunk source as assets-src/insel-<name>.webp (quality 95, about a fifth of the PNG)
//   and removes the PNG. For the 38 photographic library islands, which need no night picture (island-nacht.mjs reads PNG).
//   The six main islands and their night pictures (name ending in -nacht) also get 840 and 420 px (Runde 3, T7): on the
//   Start they stand 345 to 390 px wide and found no file between 256 and 640 (DPR 1) or between 640 and 1254 (DPR 2).
//   The list of widths per island lives in src/lib/inselbild.ts (BREITEN_HAUPT); scripts/inselbild-test.mjs checks the files.
//   --nur <w,w>: writes only these widths and leaves every other file as it is (a file that keeps its name must keep its
//   content, or ASSET_VERSION has to go up):  node scripts/optimize-island.mjs --nur 840,420 heute heute-nacht …
import sharp from 'sharp';
import { writeFileSync, existsSync, unlinkSync } from 'node:fs';
const args = process.argv.slice(2); let quelle = 0;
const qi = args.indexOf('--quelle'); if (qi >= 0) { quelle = +args[qi + 1]; args.splice(qi, 2); }
const wi = args.indexOf('--webp'); const alsWebp = wi >= 0; if (alsWebp) args.splice(wi, 1);
const ni = args.indexOf('--nur'); let nur = null; if (ni >= 0) { nur = args[ni + 1].split(',').map(Number); args.splice(ni, 2); }
const HAUPT = /^(heute|projekte|druck|material|wetter|archiv)(-nacht)?$/;
for (const name of args) {
  const png = `assets-src/insel-${name}.png`, webp = `assets-src/insel-${name}.webp`; const file = existsSync(png) ? png : webp;
  // a main island is NOT trimmed here: day and night picture were trimmed together on their shared mask (scripts/trim-insel.cjs),
  // and the name panel, the clock and ISLAND_META are measured on that frame. Trimming again cuts up to 11 px more (soft
  // edges below alpha 8) and every file made here would sit a little off the others.
  let meta = HAUPT.test(name) ? await sharp(file).ensureAlpha().toBuffer({ resolveWithObject: true }) : await sharp(file).ensureAlpha().trim({ threshold: 8 }).toBuffer({ resolveWithObject: true });
  if (quelle && (meta.info.width > quelle || (alsWebp && file === png))) {
    const small = sharp(meta.data).resize({ width: quelle, kernel: 'lanczos3', withoutEnlargement: true });
    if (alsWebp) { writeFileSync(webp, await small.clone().webp({ quality: 95, alphaQuality: 100, effort: 5 }).toBuffer()); if (existsSync(png)) unlinkSync(png); meta = await small.png().toBuffer({ resolveWithObject: true }); }
    else { meta = await small.png({ compressionLevel: 9 }).toBuffer({ resolveWithObject: true }); writeFileSync(png, meta.data); }
  }
  const widths = meta.info.width >= 1700 ? [2048, 1254, 640, 256] : [1254, 640, 256];   // from 1700 px: the large file holds the source's own width (never enlarged), see `gross` in Island.tsx
  if (HAUPT.test(name)) widths.splice(widths.indexOf(640), 0, 840), widths.splice(widths.indexOf(256), 0, 420);
  for (const w of widths.filter((x) => !nur || nur.includes(x))) await sharp(meta.data).resize({ width: w, withoutEnlargement: true }).webp({ quality: w === 2048 ? 84 : 82, alphaQuality: 90 }).toFile(`public/img/insel-${name}-${w}.webp`);
  console.log(`'${name}': { w: ${meta.info.width}, h: ${meta.info.height} },${widths.length === 4 ? '   // + 2048' : ''}`);
}
