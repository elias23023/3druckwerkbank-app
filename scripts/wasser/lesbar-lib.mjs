// Every text a page shows: how large it stands on the glass and how well it stands off what is behind it.
// Used by lesbar.mjs. (kontrast.mjs and kontrast-lib.mjs measure labels somebody named; here nothing has to be named, so a
// new panel is measured the day it is built.)
//
//   const texte = await lesen(page)   ->  [{ text, px, fett, grund, wo, gesperrt, schild, x, y, w, h }]
//     px      the size in CSS px of the screen: the computed size times the zoom of the panel (--ui-scale), for a text in a
//             drawing times the scale of the drawing
//     grund   the contrast (WCAG) of its ink against the pixels really behind its letters: the 20th of a hundred of its letter
//             pixels, counted from the worst; null when it has too few whole pixels to say
//     wo      a short path of classes, to find it
//     gesperrt  a locked control (WCAG asks nothing of it); schild: a text on a picture (an island's sign), told apart
// The pictures are taken without the text and with the text as a mask; use reduced motion and a clock that stands still.
import { sharp } from './lib.mjs';
const linear = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
const lum = (r, g, b) => 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);

const sammeln = () => {
  const cv = document.createElement('canvas'); cv.width = cv.height = 1; const cx = cv.getContext('2d', { willReadFrequently: true }); const farben = new Map();
  const rgba = (s) => { if (!farben.has(s)) { cx.clearRect(0, 0, 1, 1); cx.fillStyle = s; cx.fillRect(0, 0, 1, 1); const d = cx.getImageData(0, 0, 1, 1).data; farben.set(s, [d[0], d[1], d[2], d[3] / 255]); } return farben.get(s); };
  const modal = [...document.querySelectorAll('.sheet:not(.wa-geht), .cmd:not(.wa-geht), dialog[open]')].pop();
  const pfad = (e) => { const t = []; for (let n = e; n && n !== document.body && t.length < 4; n = n.parentElement) { const c = String(n.getAttribute('class') ?? '').split(/\s+/).filter((x) => x && !/^(wa-|w3)/.test(x)).slice(0, 2); t.unshift(n.tagName.toLowerCase() + c.map((x) => '.' + x).join('')); } return t.join(' > '); };
  const deck = (e) => { let o = 1; for (let n = e; n; n = n.parentElement) o *= Number(getComputedStyle(n).opacity); return o; };
  const zoom = (e) => { if (e.currentCSSZoom) return e.currentCSSZoom; let z = 1; for (let n = e; n; n = n.parentElement) z *= Number(getComputedStyle(n).zoom) || 1; return z; };
  const svgMass = (e) => { const m = e.getScreenCTM?.(); return m ? Math.hypot(m.a, m.b) : 1; };
  // the box that is really shown: cut by every ancestor that clips
  const schnitt = (e, r) => { let l = Math.max(0, r.left), t = Math.max(0, r.top), re = Math.min(innerWidth, r.right), b = Math.min(innerHeight, r.bottom); for (let n = e; n && n !== document.body; n = n.parentElement) { const s = getComputedStyle(n); if (/(hidden|clip|auto|scroll)/.test(s.overflowX + s.overflowY)) { const q = n.getBoundingClientRect(); l = Math.max(l, q.left); t = Math.max(t, q.top); re = Math.min(re, q.right); b = Math.min(b, q.bottom); } if (s.position === 'fixed') break; } return re - l > 2 && b - t > 2 ? [l, t, re - l, b - t] : null; };
  const out = [];
  const nimm = (e, text, rects, stil, svg) => {
    const o = deck(e) * Number(stil.opacity && stil !== getComputedStyle(e) ? 1 : 1); if (o < 0.06 || stil.visibility !== 'visible') return;
    const kaesten = rects.map((r) => schnitt(e, r)).filter(Boolean); if (!kaesten.length) return;
    // is it the thing one sees there? (a sheet, a menu or the welcome may lie over it)
    const [x, y, w, h] = kaesten[0]; const oben = document.elementsFromPoint(x + w / 2, y + h / 2).find((n) => getComputedStyle(n).pointerEvents !== 'none' || n === e);
    if (modal && !modal.contains(e) && !e.closest('.toast')) return;
    if (oben && !oben.contains(e) && !e.contains(oben) && oben.closest('.panel, .sheet, .cmd, .m-tabs, .m-head, .dock, .m-jetzt, .toast') && !oben.closest('.panel, .sheet, .cmd, .m-tabs, .m-head, .dock, .m-jetzt, .toast').contains(e)) return;
    const farbe = svg ? (stil.fill === 'none' ? stil.color : stil.fill) : (stil.webkitTextFillColor || stil.color); const c = rgba(farbe);
    out.push({ text: text.trim().replace(/\s+/g, ' ').slice(0, 60), px: Math.round(parseFloat(stil.fontSize) * (svg ? svgMass(e) : zoom(e)) * 10) / 10, fett: Number(stil.fontWeight) >= 600, farbe: [c[0], c[1], c[2], c[3] * o], wo: pfad(e), kaesten,
      gesperrt: !!e.closest(':disabled, [aria-disabled="true"], [data-lesen-zu]'), schild: !!e.closest('.island'), x: Math.round(x), y: Math.round(y), w: Math.round(w), h: Math.round(h) });
  };
  const gang = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  const je = new Map(); for (let n = gang.nextNode(); n; n = gang.nextNode()) { if (!n.textContent.trim()) continue; const e = n.parentElement; if (!e || /^(SCRIPT|STYLE|NOSCRIPT|TITLE|OPTION|DESC)$/i.test(e.tagName)) continue; (je.get(e) ?? je.set(e, []).get(e)).push(n); }
  for (const [e, nn] of je) { if (!e.getClientRects().length || e.checkVisibility?.() === false) continue;   // (a closed <details> keeps boxes for what it hides)
    const rects = nn.flatMap((n) => { const r = document.createRange(); r.selectNodeContents(n); return [...r.getClientRects()]; }); nimm(e, nn.map((n) => n.textContent).join(' '), rects, getComputedStyle(e), e instanceof SVGElement); }
  for (const e of document.querySelectorAll('input:not([type=checkbox], [type=radio], [type=range], [type=file], [type=color]), textarea, select')) { if (!e.getClientRects().length) continue; const leer = !e.value && e.placeholder; if (!e.value && !leer) continue; nimm(e, e.tagName === 'SELECT' ? e.selectedOptions[0]?.text ?? '' : leer ? e.placeholder : e.value, [e.getBoundingClientRect()], leer ? getComputedStyle(e, '::placeholder') : getComputedStyle(e), false); if (leer && out.length) out[out.length - 1].platzhalter = true; }
  return out;
};
const MASKE = `:root body *, :root body *::placeholder { -webkit-text-fill-color: var(--lesbar-maske, transparent) !important; text-shadow: none !important; transition: none !important; caret-color: transparent !important; }
:root body svg text, :root body svg tspan { fill: var(--lesbar-maske, transparent) !important; stroke: none !important; }`;

export async function lesen(page) {
  const k = await page.evaluate(() => devicePixelRatio); const liste = await page.evaluate(sammeln);
  const bild = async () => sharp(await page.screenshot()).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const stil = await page.addStyleTag({ content: MASKE }); let leer, maske;
  try { leer = await bild(); await page.evaluate(() => document.body.style.setProperty('--lesbar-maske', '#f0f')); maske = await bild(); }
  finally { await page.evaluate(() => document.body.style.removeProperty('--lesbar-maske')); await stil.evaluate((e) => e.remove()); }
  const { width, height } = leer.info, A = leer.data, M = maske.data;
  for (const t of liste) {
    const werte = []; const [fr, fg, fb, a] = t.farbe;
    for (const [x, y, w, h] of t.kaesten) for (let j = Math.floor(y * k); j < Math.min(height, (y + h) * k); j++) for (let i = Math.floor(x * k); i < Math.min(width, (x + w) * k); i++) {
      const p = (j * width + i) * 3, r = A[p], g = A[p + 1], b = A[p + 2];
      const da = Math.abs(M[p] - r) + Math.abs(M[p + 1] - g) + Math.abs(M[p + 2] - b), voll = 255 - r + g + 255 - b; if (voll < 40 || da / voll < 0.6) continue;
      const l1 = lum(a * fr + (1 - a) * r, a * fg + (1 - a) * g, a * fb + (1 - a) * b), l2 = lum(r, g, b); werte.push((Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05));
    }
    werte.sort((x, y) => x - y); t.grund = werte.length >= 6 ? Math.round(werte[Math.floor(werte.length * 0.2)] * 100) / 100 : null; delete t.kaesten; delete t.farbe;
  }
  return liste;
}
