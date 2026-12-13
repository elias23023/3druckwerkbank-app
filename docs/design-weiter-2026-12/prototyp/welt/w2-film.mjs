// welt-2 Böen: a short film of one gust on the real app, taken in slow motion (the work machine draws about 8 pictures a second)
// and played back at true speed.   node w2-film.mjs <zeit> <welt> <out-name> [von] [zeitlupe]
import fs from 'fs'; import { execFileSync } from 'child_process';
import { openDesktop } from '/home/user/3druckwerkbank-app/scripts/wasser/desktop-lib.mjs';
import { cast, encodeCast, frameAt, strip } from '/home/user/3druckwerkbank-app/scripts/wasser/lib.mjs';
import { einspielen, ausschnitt, inselBox, B, R } from './gemein.mjs';
const [zeit = 'tag', welt = 'start', name = 'w2-boe', von = 'west', zl = '4'] = process.argv.slice(2); const Z = Number(zl);
const d = await openDesktop({ format: '2000', zeit, wetter: 'klar', uhr: 'steht' });
await d.go(welt); await einspielen(d.page);
await d.page.evaluate(() => { const W = window.Welt; W.zeichen({ druck: { p: .46, farbe: '#1b1b1f', rest: 'noch 1 h 40' }, trockner: true }); W.sack({ kmh: 11, boe: 26 }); W.boeBereit(); W.schlaf(); });
await d.park(); await d.page.waitForTimeout(2500);
await d.page.evaluate((Z) => document.getAnimations().forEach((a) => { a.playbackRate = 1 / Z; }), Z);
const dir = `${R}/film-${name}`; fs.rmSync(dir, { recursive: true, force: true });
const c = await cast(d.page, dir, { quality: 80 });
await d.page.waitForTimeout(1100 * Z);
const t0 = await d.page.evaluate(([von, Z]) => { window.Welt.boe({ kraft: .8, von, zeitlupe: Z }); return Date.now() / 1000; }, [von, Z]);
await d.page.waitForTimeout(7400 * Z);
const raw = await c.stop(); const a = raw[0].t;
const frames = raw.map((f) => ({ file: f.file, t: a + (f.t - a) / Z })); const g = a + (t0 - a) / Z;   // true speed
console.log('frames', frames.length, 'seconds', (frames[frames.length - 1].t - a).toFixed(1));
await encodeCast([{ frames, from: a, to: frames[frames.length - 1].t }], `${R}/${name}-voll.mp4`, { fps: 30, crf: 20, preset: 'medium' });
// the film for the owner: 1600 px wide; and a close film of the Wetter island
execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', `${R}/${name}-voll.mp4`, '-vf', 'scale=1600:-2', '-c:v', 'libx264', '-crf', '23', '-preset', 'slow', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', '-an', `${B}/${name}.mp4`]);
const b = await inselBox(d.page, 'wetter');
if (b) { const gross = b[2] > 450; const x = Math.max(0, Math.round(b[0] - (gross ? 150 : 90))) & ~1, y = Math.max(0, Math.round(b[1] - (gross ? 60 : 70))) & ~1, w = Math.min(2000 - x, Math.round(b[2] + (gross ? 300 : 180))) & ~1, h = Math.round(b[3] * (gross ? .74 : .78) + (gross ? 60 : 0)) & ~1;
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', `${R}/${name}-voll.mp4`, '-vf', `crop=${w}:${h}:${x}:${y},scale=trunc(iw*${gross ? 1.25 : 1.6}/2)*2:-2:flags=lanczos`, '-c:v', 'libx264', '-crf', '21', '-preset', 'slow', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', '-an', `${B}/${name}-wetterinsel.mp4`]);
  const at = [g - .5, g + 1.25, g + 2.1, g + 3.3, g + 6.9]; const lab = ['Ruhe: 11 km/h', 'die Böe kommt an', 'auf der Höhe: 26 km/h', 'sie zieht ab', 'wieder Ruhe'];
  const cells = []; for (const [i, t] of at.entries()) { const f = `${R}/${name}-s${i}.png`; await ausschnitt(frameAt(frames, t).file, f, [x, y, w, h], 1); cells.push({ file: f, label: lab[i] }); }
  await strip(cells, `${B}/${name}-streifen.png`, { scale: gross ? .62 : .9, cols: 5, captionSize: 17 }); cells.forEach((c) => fs.rmSync(c.file)); }
fs.rmSync(dir, { recursive: true, force: true }); fs.rmSync(`${R}/${name}-voll.mp4`);
console.log('errors', d.errors); await d.close();
