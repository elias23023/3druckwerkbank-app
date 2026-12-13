// samples colours of an island picture (1254 px) at given points: "x,y" ...
import { createRequire } from 'module';
const sharp = createRequire('/home/user/3druckwerkbank-app/package.json')('sharp');
const [name, ...pts] = process.argv.slice(2);
const { data, info } = await sharp(`/home/user/3druckwerkbank-app/public/img/insel-${name}-1254.webp`).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
for (const p of pts) { const [x, y] = p.split(',').map(Number); let r = 0, g = 0, b = 0, a = 0, n = 0; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const i = ((y + dy) * info.width + (x + dx)) * 4; r += data[i]; g += data[i + 1]; b += data[i + 2]; a += data[i + 3]; n++; } console.log(p, '#' + [r, g, b].map((v) => Math.round(v / n).toString(16).padStart(2, '0')).join(''), 'a', Math.round(a / n)); }
