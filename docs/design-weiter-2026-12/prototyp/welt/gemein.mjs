// shared by the prototype scripts: paths, injection of welt.css / welt.js, crops
import fs from 'fs'; import { createRequire } from 'module';
export const sharp = createRequire('/home/user/3druckwerkbank-app/package.json')('sharp');
export const W = '/tmp/claude-0/s/990294732738/scratchpad/design/welt';
export const B = `${W}/bilder`, R = `${W}/roh`;   // roh: scratch pictures of a run (emptied at the end)
export async function einspielen(page) { await page.addStyleTag({ content: fs.readFileSync(`${W}/skripte/welt.css`, 'utf8') }); await page.addScriptTag({ content: fs.readFileSync(`${W}/skripte/welt.js`, 'utf8') }); }
// a part of a screenshot, enlarged: box = [x, y, w, h] in px of the picture
export async function ausschnitt(file, out, [x, y, w, h], f = 1) { await sharp(file).extract({ left: Math.round(x), top: Math.round(y), width: Math.round(w), height: Math.round(h) }).resize(Math.round(w * f), Math.round(h * f), { kernel: 'lanczos3' }).png().toFile(out); return out; }
export const box = (page, sel) => page.evaluate((s) => { const e = typeof s === 'string' ? document.querySelector(s) : null; if (!e) return null; const r = e.getBoundingClientRect(); return [r.left, r.top, r.width, r.height]; }, sel);
export const inselBox = (page, name) => page.evaluate((n) => { const i = window.Welt.insel(n); if (!i) return null; const r = i.querySelector('.island__body').getBoundingClientRect(); return [r.left, r.top, r.width, r.height]; }, name);
