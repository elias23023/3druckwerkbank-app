// welt-1: a short film of the Druck island alive (Start, 2000 x 993), taken in slow motion and played at true speed.
//   node w1-film.mjs <zeit> <welt> <name>
import fs from 'fs'; import { execFileSync } from 'child_process';
import { openDesktop } from '/home/user/3druckwerkbank-app/scripts/wasser/desktop-lib.mjs';
import { cast, encodeCast } from '/home/user/3druckwerkbank-app/scripts/wasser/lib.mjs';
import { einspielen, inselBox, B, R } from './gemein.mjs';
const [zeit = 'tag', welt = 'start', name = 'w1-lebenszeichen', zl = '4'] = process.argv.slice(2); const Z = Number(zl);
const d = await openDesktop({ format: '2000', zeit, wetter: 'klar', uhr: 'steht' });
await d.go(welt); await einspielen(d.page);
await d.page.evaluate(() => window.Welt.zeichen({ druck: { p: .46, farbe: '#1b1b1f', rest: 'noch 1 h 40' }, trockner: true, knapp: 'ABS Grau', wind: .55 }));
await d.park(); await d.page.waitForTimeout(2500);
await d.page.evaluate((Z) => document.getAnimations().forEach((a) => { a.playbackRate = 1 / Z; }), Z);
const dir = `${R}/film-${name}`; fs.rmSync(dir, { recursive: true, force: true });
const c = await cast(d.page, dir, { quality: 82 });
await d.page.waitForTimeout(7000 * Z);
const raw = await c.stop(); const a = raw[0].t; const frames = raw.map((f) => ({ file: f.file, t: a + (f.t - a) / Z }));
console.log('frames', frames.length, 'seconds', (frames[frames.length - 1].t - a).toFixed(1));
await encodeCast([{ frames, from: a, to: frames[frames.length - 1].t }], `${R}/${name}-voll.mp4`, { fps: 30, crf: 20, preset: 'medium' });
const b = await inselBox(d.page, 'druck');
const x = Math.max(0, Math.round(b[0] - 40)) & ~1, y = Math.max(0, Math.round(b[1] - 110)) & ~1, w = Math.min(2000 - x, Math.round(b[2] + 80)) & ~1, h = Math.round(b[3] + 150) & ~1;
execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', `${R}/${name}-voll.mp4`, '-vf', `crop=${w}:${h}:${x}:${y},scale=trunc(iw*1.5/2)*2:-2:flags=lanczos`, '-c:v', 'libx264', '-crf', '21', '-preset', 'slow', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', '-an', `${B}/${name}-${welt}-${zeit}.mp4`]);
fs.rmSync(dir, { recursive: true, force: true }); fs.rmSync(`${R}/${name}-voll.mp4`);
console.log('errors', d.errors); await d.close();
