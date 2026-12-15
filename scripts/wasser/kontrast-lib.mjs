import { sharp } from './lib.mjs';

const linear = v => v <= 10 ? v / 3294.6 : ((v / 255 + .055) / 1.055) ** 2.4;
const lum = ([r,g,b]) => .2126 * linear(r) + .7152 * linear(g) + .0722 * linear(b);

// Sample the rendered background below the glyphs. This is a label spot check,
// not a WCAG audit. Use a static scene, reduced motion and deviceScaleFactor 1.
export async function measure(page, selectors) {
  const { width, height } = page.viewportSize();
  const boxes = await page.evaluate(list => {
    const modal = document.querySelector('.sheet,.cmd');
    return list.flatMap(q => [...document.querySelectorAll(q)]
      .filter(el => el.offsetWidth && el.offsetHeight && (!modal || el.closest('.cmd,.sheet')))
      .map(el => {
        const { x, y, width: w, height: h } = el.getBoundingClientRect();
        const col = getComputedStyle(el).color.match(/[\d.]+/g).map(Number);
        return { q, x, y, w, h, col };
      }));
  }, selectors);
  const style = await page.addStyleTag({ content:
    ':root body * { -webkit-text-fill-color:var(--mask,transparent)!important; text-shadow:none!important; transition:none!important; }' });
  const snap = async () => sharp(await page.screenshot()).removeAlpha().raw().toBuffer();
  let bg, mask;
  try {
    bg = await snap();
    await page.evaluate(() => document.body.style.setProperty('--mask', '#f0f'));
    mask = await snap();
  } finally {
    await page.evaluate(() => document.body.style.removeProperty('--mask'));
    await style.evaluate(el => el.remove());
  }
  const result = [];
  for (const { q, x, y, w, h, col } of boxes) {
    let min = Infinity;
    for (let j = Math.max(0, Math.floor(y)); j < Math.min(height, y+h); j++) {
      for (let i = Math.max(0, Math.floor(x)); i < Math.min(width, x+w); i++) {
        const k = (j * width + i) * 3;
        if (mask[k] < 200 || mask[k+1] > 60 || mask[k+2] < 200) continue;
        const ground = bg.subarray(k, k+3), a = col[3] ?? 1;
        const l = lum(ground), ink = lum(col.slice(0,3).map((v,c) => v * a + (1-a) * ground[c]));
        min = Math.min(min, (Math.max(l,ink) + .05) / (Math.min(l,ink) + .05));
      }
    }
    if (Number.isFinite(min)) result.push([q, Math.floor(min * 100) / 100]);
  }
  return result.sort((a,b) => a[1] - b[1]);
}
