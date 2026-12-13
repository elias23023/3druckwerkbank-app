// a crop of an island picture, enlarged, with a labelled grid (coordinates in px of the 1254 px picture): for measuring where things are
import { createRequire } from 'module';
const sharp = createRequire('/home/user/3druckwerkbank-app/package.json')('sharp');
const [name, x, y, w, h, f = 3, step = 20] = process.argv.slice(2).map((v, i) => (i ? Number(v) : v));
const src = `/home/user/3druckwerkbank-app/public/img/insel-${name}-1254.webp`;
const W = Math.round(w * f), H = Math.round(h * f);
const crop = await sharp(src).extract({ left: x, top: y, width: w, height: h }).resize(W, H, { kernel: 'lanczos3' }).png().toBuffer();
let g = '';
for (let gx = Math.ceil(x / step) * step; gx < x + w; gx += step) { const px = (gx - x) * f; g += `<line x1="${px}" y1="0" x2="${px}" y2="${H}" stroke="#fff" stroke-opacity="${gx % 100 === 0 ? .8 : .35}" stroke-width="1"/><text x="${px + 2}" y="11" font-size="11" fill="#ff0" stroke="#000" stroke-width=".4">${gx}</text>`; }
for (let gy = Math.ceil(y / step) * step; gy < y + h; gy += step) { const py = (gy - y) * f; g += `<line x1="0" y1="${py}" x2="${W}" y2="${py}" stroke="#fff" stroke-opacity="${gy % 100 === 0 ? .8 : .35}" stroke-width="1"/><text x="2" y="${py - 2}" font-size="11" fill="#0ff" stroke="#000" stroke-width=".4">${gy}</text>`; }
const svg = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" font-family="DejaVu Sans, Arial">${g}</svg>`);
const out = `/tmp/claude-0/s/990294732738/scratchpad/design/welt/roh/raster-${name}-${x}-${y}.jpg`;
await sharp({ create: { width: W, height: H, channels: 3, background: '#5b6b82' } }).composite([{ input: crop }, { input: svg }]).jpeg({ quality: 85 }).toFile(out);
console.log(out);
