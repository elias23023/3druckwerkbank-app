// Prototyp "Lebendige Welt": läuft IN der Seite der echten App (page.addScriptTag). Baut die Entwürfe aus DOM, SVG und CSS
// auf die Inseln der laufenden App. Nur für Bilder. Im Bau wären das React-Teile in src/scene/ (siehe konzepte.json).
(() => {
  // the pictures of the six main islands (px of the 1254 px file); every inlay below is measured in these px
  const BILD = { heute: [1254, 865], projekte: [1254, 974], druck: [1254, 817], material: [1254, 873], wetter: [1254, 969], archiv: [1254, 870] };
  // SCHILD_BOX of src/scene/Island.tsx: the glass of the name plate, percent of the picture [left, top, width, height]
  const SCHILD = { heute: [40.04, 61.9, 19.14, 7.58], projekte: [40.53, 61.45, 21.09, 7.55], druck: [39.6, 57.75, 21.14, 9.06], material: [39.6, 60.21, 21.29, 6.81], wetter: [38.09, 62.22, 21.14, 8.28], archiv: [39.79, 64.11, 21.09, 7.32] };
  const NS = 'http://www.w3.org/2000/svg';
  const el = (tag, cls, style) => { const e = document.createElement(tag); if (cls) e.className = cls; if (style) Object.assign(e.style, style); return e; };
  const insel = (name) => { const img = document.querySelector(`.island img[src*="insel-${name}-"]`); return img ? img.closest('.island') : null; };
  const nacht = () => document.querySelector('.stage')?.dataset.night === 'true';
  // the layer of an island (made once). It creates NO stacking context, so blend modes inside it reach the photo.
  function layer(name) {
    const isl = insel(name); if (!isl) return null; const body = isl.querySelector('.island__body');
    let l = body.querySelector(':scope > .lz'); if (!l) { l = el('div', 'lz'); body.insertBefore(l, body.querySelector('.island__tafel')); }
    l.style.setProperty('--u', (body.getBoundingClientRect().width / 100).toFixed(3) + 'px');   // 1 % of the island's width
    return l;
  }
  const pct = (name, x, y) => ({ left: (x / BILD[name][0] * 100).toFixed(3) + '%', top: (y / BILD[name][1] * 100).toFixed(3) + '%' });
  // an svg over the whole picture, in picture px; one blend mode per svg (an outer svg is a group of its own)
  function bild(l, name, inner, mode) { const s = document.createElementNS(NS, 'svg'); s.setAttribute('class', 'lz-bild'); s.setAttribute('viewBox', `0 0 ${BILD[name][0]} ${BILD[name][1]}`); s.setAttribute('preserveAspectRatio', 'none'); if (mode) s.style.mixBlendMode = mode; s.innerHTML = inner; l.appendChild(s); return s; }
  const hex = (h) => { const n = parseInt(h.replace('#', ''), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; };
  const lum = (h) => { const [r, g, b] = hex(h).map((v) => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }); return .2126 * r + .7152 * g + .0722 * b; };
  const mix = (a, b, t) => '#' + hex(a).map((v, i) => Math.round(v + (hex(b)[i] - v) * t).toString(16).padStart(2, '0')).join('');

  /* ---------------------------------------------------------------- Wärme: light and warm air */
  function licht(l, name, x, y, d, weit) { const e = el('div', 'lz-licht' + (weit ? ' lz-licht--weit' : ''), { ...pct(name, x, y), width: `calc(var(--u) * ${d})`, height: `calc(var(--u) * ${d})` }); l.appendChild(e); return e; }
  // wind: -1 .. 1, how far the warm air leans (to the right for a wind from the west); kraft: 0.6 .. 1.4 how high it rises
  function dampf(l, name, x, y, { wind = .55, kraft = 1, n = 7 } = {}) {
    const e = el('div', 'lz-dampf', pct(name, x, y)); e.style.setProperty('--d', `calc(var(--u) * ${(3.6 * kraft).toFixed(2)})`); e.style.setProperty('--h', `calc(var(--u) * ${(13 * kraft).toFixed(2)})`); e.style.setProperty('--wx', `calc(var(--u) * ${(8 * wind).toFixed(2)})`);
    for (let i = 0; i < n; i++) { const p = el('i'); p.style.setProperty('--k', i); e.appendChild(p); } l.appendChild(e); return e;
  }
  /* ---------------------------------------------------------------- Pegel im Namensglas, Hängeschild */
  function pegel(l, name, stand) { const [x, y, w, h] = SCHILD[name]; const e = el('div', 'lz-pegel' + (stand >= 1 ? ' lz-pegel--voll' : ''), { left: (x + w * .07) + '%', top: (y + h * .76) + '%', width: (w * .86) + '%', height: `max(3px, ${(h * .13).toFixed(2)}%)` }); e.style.setProperty('--stand', (stand * 100).toFixed(1) + '%'); e.appendChild(el('i')); l.appendChild(e); return e; }
  function schild(l, name, html, { farbe = '#7cc6ff', dreh = .8, ab = 1.5 } = {}) {
    const [x, y, w, h] = SCHILD[name]; const e = el('div', 'lz-schild', { left: (x + w / 2) + '%', top: `calc(${(y + h).toFixed(2)}% + var(--u) * ${ab})` });
    e.style.fontSize = 'max(10.5px, calc(var(--u) * 2.7))'; e.style.setProperty('--dreh', dreh + 'deg'); e.style.setProperty('--schnur', `calc(var(--u) * ${ab} - 1px)`);
    e.innerHTML = `<i class="dot" style="background:${farbe};color:${farbe}"></i>${html}`; l.appendChild(e); return e;
  }

  /* ---------------------------------------------------------------- Druck: the workpiece in the window */
  // the vase of the photo, outline in picture px (base 178, rim 129.5): printed part from the base up to `p`.
  // A Bambu printer keeps its head at the top and lowers the bed: the cut edge always sits right under the head.
  const VASE = 'M461 129.5 L487.5 129.5 C487 134 483 138 482.7 142 C483 148 490 151 490 158 C490 166 488 172 487.3 178 L462.3 178 C461.5 172 459.3 166 459.3 158 C459.3 151 466 148 466 142 C466 138 462 134 461 129.5 Z';
  function werkstueck(l, { p = .46, farbe = '#ff9417', fertig = false, leer = false } = {}) {
    const N = nacht(), H = 48.5, up = fertig || leer ? 0 : (1 - p) * H, cut = 178 - p * H;          // the full vase is lifted by `up`, so its cut edge meets the head
    if (leer) {   // no print: the chamber is dark and empty, the bed is down, the head is parked (the photo has a vase in it)
      bild(l, 'druck', `<defs><linearGradient id="lz-raum0" x1="0" x2="1"><stop offset="0" stop-color="${N ? '#8a6a4c' : '#66493e'}"/><stop offset="1" stop-color="${N ? '#5a4030' : '#45322a'}"/></linearGradient><filter id="lz-weich0" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="1.1"/></filter></defs>
        <rect x="454.5" y="124" width="65" height="64" rx="2" fill="url(#lz-raum0)" filter="url(#lz-weich0)"/><path d="M455 178.2 L512 176.6 L514 184 L456 186.4 Z" fill="${N ? '#a58a6c' : '#8a7c70'}"/>
        <rect x="455" y="119.4" width="64" height="2.6" fill="#2a2422"/><rect x="456.5" y="113.5" width="14" height="13.6" rx="1.6" fill="#1d1b1b"/>`);
      return;
    }
    const hell = lum(farbe) > .5, kante = hell ? mix(farbe, '#3a2a1a', .28) : mix(farbe, '#ffffff', .22), schatten = mix(farbe, '#120a04', hell ? .32 : .5), glanz = mix(farbe, '#ffffff', hell ? .5 : .28);
    const raum = N ? ['#ffe9b4', '#c98a44'] : ['#ffeec2', '#c08a52'];                          // the inside of the chamber with its light on (by night the photo has it lit already)
    let linien = ''; for (let y = 177; y > cut; y -= 1.7) linien += `<line x1="458" x2="491" y1="${y.toFixed(1)}" y2="${y.toFixed(1)}"/>`;
    bild(l, 'druck', `
      <defs>
        <linearGradient id="lz-raum" x1="0" x2="1"><stop offset="0" stop-color="${raum[0]}"/><stop offset="1" stop-color="${raum[1]}"/></linearGradient>
        <linearGradient id="lz-vase" x1="0" x2="1"><stop offset="0" stop-color="${glanz}"/><stop offset=".3" stop-color="${farbe}"/><stop offset="1" stop-color="${schatten}"/></linearGradient>
        <linearGradient id="lz-bett" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="${N ? '#fff2d2' : '#b9aea2'}"/><stop offset="1" stop-color="${N ? '#b98a54' : '#6f6257'}"/></linearGradient>
        <linearGradient id="lz-oben" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#2a1a0c" stop-opacity=".42"/><stop offset="1" stop-color="#2a1a0c" stop-opacity="0"/></linearGradient>
        <linearGradient id="lz-seite" x1="0" x2="1"><stop offset="0" stop-color="#2a1a0c" stop-opacity="0"/><stop offset="1" stop-color="#2a1a0c" stop-opacity=".3"/></linearGradient>
        <clipPath id="lz-teil"><rect x="450" y="${cut.toFixed(2)}" width="50" height="${(178.2 - cut).toFixed(2)}"/></clipPath>
        <filter id="lz-weich" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="1.1"/></filter>
      </defs>
      <rect x="454.5" y="124" width="65" height="64" rx="2" fill="url(#lz-raum)" filter="url(#lz-weich)"/>
      <rect x="454.5" y="122" width="65" height="16" fill="url(#lz-oben)"/><rect x="505" y="124" width="14.5" height="64" fill="url(#lz-seite)"/>
      <g transform="translate(0 ${(-up).toFixed(2)})">
        <path d="M455 178.2 L512 176.6 L514 184 L456 186.4 Z" fill="url(#lz-bett)"/>
        <ellipse cx="476" cy="179.6" rx="17" ry="2.6" fill="#000" opacity="${N ? .22 : .38}"/>
        <g clip-path="url(#lz-teil)"><path d="${VASE}" fill="url(#lz-vase)"/><g stroke="${kante}" stroke-width=".55" opacity=".5">${linien}</g></g>
        ${fertig ? '' : `<ellipse cx="474.6" cy="${cut.toFixed(2)}" rx="${(p > .86 ? 13 : p > .62 ? 14.5 : p > .42 ? 10 : 13.5).toFixed(1)}" ry="1.5" fill="${glanz}" opacity=".9"/>`}
      </g>
      ${fertig ? '' : `<rect x="455" y="119.4" width="64" height="2.6" fill="${N ? '#7a6a58' : '#2a2422'}"/><rect x="467.5" y="113.5" width="14" height="13.6" rx="1.6" fill="${N ? '#4c4037' : '#1d1b1b'}"/><rect x="472.6" y="126.6" width="3.8" height="2.6" fill="#caa56a"/>`}
    `);
  }
  // the spool on the peg beside the printer takes the colour of the roll that is printing (the photo's filament is orange, lum about .2)
  function spuleAmHaken(l, farbe) {
    const form = '<path d="M566.5 78.5 C577 78 584 86 584 96 C584 106 577 113.5 566.5 113 C570 108 571.5 102 571.5 95.5 C571.5 89 570 83 566.5 78.5 Z"/>';
    const L = lum(farbe), grau = (v) => { const c = Math.round(Math.max(0, Math.min(1, v)) * 255).toString(16).padStart(2, '0'); return '#' + c + c + c; };
    bild(l, 'druck', `<g fill="${farbe}">${form}</g>`, 'color');
    if (L < .16) bild(l, 'druck', `<g fill="${grau(.25 + L * 3)}">${form}</g>`, 'multiply');
    if (L > .5) bild(l, 'druck', `<g fill="${grau((L - .3) * .9)}">${form}</g>`, 'screen');
  }

  /* ---------------------------------------------------------------- the six islands of a workshop state */
  // z = { druck: { p, farbe, rest, fertig }, trockner: true, knapp: 'ABS Grau', wind, steht }
  function zeichen(z = {}) {
    document.querySelectorAll('.lz').forEach((n) => n.remove());
    const wind = z.wind ?? .55, klein = (name) => { const i = insel(name); return !i || i.querySelector('.island__body').getBoundingClientRect().width < 260; };
    if (!z.druck && z.ruhe && insel('druck') && !klein('druck')) werkstueck(layer('druck'), { leer: true });
    if (z.druck && insel('druck')) {
      const l = layer('druck'), d = z.druck, k = klein('druck');
      licht(l, 'druck', 486, 152, k ? 13 : 8.5); licht(l, 'druck', 500, 150, 30, true);
      if (!k) { werkstueck(l, d); if (d.farbe) spuleAmHaken(l, d.farbe); }
      if (!d.fertig) dampf(l, 'druck', 586, 7, { wind, kraft: k ? 1.25 : 1 });
      if (!k) { pegel(l, 'druck', d.fertig ? 1 : d.p); if (z.schilder !== false) schild(l, 'druck', d.fertig ? '<b>fertig</b><span>Ergebnis buchen</span>' : `<b>${Math.round(d.p * 100)} %</b><span>${d.rest}</span>`, { farbe: d.fertig ? '#ffbd6b' : '#7cc6ff', dreh: -.9, ab: 1.6 }); }
    }
    if (insel('material')) {
      const l = layer('material'), k = klein('material');
      if (z.trockner) dampf(l, 'material', 792, 20, { wind, kraft: k ? 1.15 : .9 });
      if (z.knapp && !k && z.schilder !== false) schild(l, 'material', `<b>${z.knapp}</b><span>fast leer</span>`, { farbe: '#ffb547', dreh: 1 });
    }
    document.querySelectorAll('.lz').forEach((n) => n.classList.toggle('lz--steht', !!z.steht));
    // a still picture: every puff at a chosen moment of its way
    if (z.steht) document.querySelectorAll('.lz-dampf').forEach((d) => [...d.children].forEach((i, k) => { i.style.animationDelay = `-${(.3 + k * 1).toFixed(2)}s`; }));
  }
  // the state line on the wooden sign of a neighbour island (the app's own .island__status)
  function status(name, text, farbe = '#7cc6ff') {
    const isl = insel(name), box = isl?.querySelector('.island__label--schild .island__name'); if (!box) return false;
    box.querySelector('.lz-status')?.remove(); const s = el('span', 'island__status lz-status'); s.innerHTML = `<i class="dot" style="background:${farbe}"></i>${text}`; box.appendChild(s); return true;
  }

  window.Welt = { zeichen, status, insel, layer, bild, pct, BILD, SCHILD, el, licht, dampf, pegel, schild, werkstueck, spuleAmHaken, lum, mix };
})();

/* ================================================================== welt-2  Böen */
(() => {
  const W = window.Welt, el = W.el;
  // the sock of the Wetter island: masked out of the photo, drawn again as a sprite that turns about the top of the pole
  // kmh: the wind of the hour; von: 'west' | 'ost'
  const winkel = (kmh) => Math.round(38 - Math.min(1, kmh / 34) ** .8 * 74);          // +38 deg (limp) .. -36 deg (almost level), against the photo
  function sack({ kmh = 11, boe = 26, von = 'west' } = {}) {
    const isl = W.insel('wetter'); if (!isl) return null; const body = isl.querySelector('.island__body');
    body.querySelectorAll('.boe-sack').forEach((n) => n.remove());
    const imgs = [...body.querySelectorAll('img.island__img')]; imgs.forEach((i) => { i.classList.add('boe-ohne-sack'); i.style.filter = 'saturate(1.03) contrast(1.02)'; });
    // (prototype only: the photo still has its sock, so it is masked out. A mask also cuts the shadow of the picture, so the shadow moves to the island's body.)
    body.style.filter = 'var(--season-filter) drop-shadow(0 0 1px rgba(20,10,0,.25)) drop-shadow(0 30px 40px rgba(0,0,0,.35))';
    const zeig = imgs.find((i) => i.classList.contains('island__img--nacht') && i.classList.contains('is-da')) || imgs[0];
    const s = el('div', 'boe-sack'); s.style.backgroundImage = `url("${zeig.currentSrc || zeig.src}")`; s.style.filter = 'saturate(1.03) contrast(1.02)';
    s.style.setProperty('--sack', winkel(kmh) + 'deg'); s.style.setProperty('--sack-boe', winkel(boe) + 'deg'); s.style.setProperty('--seite', von === 'ost' ? -1 : 1);
    body.insertBefore(s, body.querySelector('.lz, .island__tafel')); return s;
  }
  // the parts a gust needs (made once): the veil over the clouds, the leaves, the delay of every island by its place
  function bereit({ laub = 7, farben = ['#d9772b', '#c9452a', '#e3a33a', '#9a5a2a', '#b8762e'] } = {}) {
    const st = document.querySelector('.stage'); st.classList.add('boe-ein');
    if (!st.querySelector('.boe-schleier')) for (const [y, w, h, v, f, a] of [[41, 30, 9, 0, 1, .8], [53, 22, 6.5, .9, .82, .6], [30, 18, 5, 1.5, .9, .4]]) { const e = el('div', 'boe-schleier'); e.style.setProperty('--y', y + '%'); e.style.setProperty('--w', w + '%'); e.style.setProperty('--wn', w / 100); e.style.setProperty('--h', h + '%'); e.style.setProperty('--v', v + 's'); e.style.setProperty('--f', f); e.style.setProperty('--a', a); st.querySelector('.clouds').appendChild(e); }
    let l = st.querySelector('.boe-laub'); if (!l) { l = el('div', 'boe-laub'); st.querySelector('.stage__bg').appendChild(l); }
    l.innerHTML = ''; let seed = 7; const r = () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; };
    for (let i = 0; i < laub; i++) { const s = 7 + r() * 6, e = el('i', '', { top: (18 + r() * 62).toFixed(1) + '%', width: s.toFixed(1) + 'px', height: (s * .62).toFixed(1) + 'px', background: farben[i % farben.length] });
      e.style.setProperty('--lv', (r() * 1.6).toFixed(2) + 's'); e.style.setProperty('--lt', (3.4 + r() * 1.6).toFixed(2) + 's'); e.style.setProperty('--ly', (-8 + r() * 26).toFixed(1)); e.style.setProperty('--rot', Math.round(r() * 360) + 'deg'); e.dataset.x = r().toFixed(3); l.appendChild(e); }
  }
  // one gust: kraft 0..1, von 'west' | 'ost'. Returns its duration in ms. Finite animations only; the attribute goes when it is over.
  function boe({ kraft = .7, von = 'west', dauer = 5.6, zeitlupe = 1 } = {}) {
    const st = document.querySelector('.stage'); if (!st || st.hasAttribute('data-boe') || document.documentElement.dataset.motion === 'reduziert') return 0;
    const r = von === 'ost' ? -1 : 1, w = innerWidth;
    st.style.setProperty('--boe', kraft); st.style.setProperty('--boe-r', r); st.style.setProperty('--boe-t', dauer + 's');
    document.querySelectorAll('.island').forEach((i) => { const b = i.getBoundingClientRect(), x = (b.left + b.width / 2) / w; i.style.setProperty('--boe-v', ((r > 0 ? x : 1 - x) * 1.5).toFixed(2) + 's'); });
    document.querySelectorAll('.boe-laub i').forEach((e) => { const x = Number(e.dataset.x); e.style.setProperty('--lx0', r > 0 ? (-6 + x * 30).toFixed(1) : (106 - x * 30).toFixed(1)); e.style.setProperty('--lw', (r * (70 + x * 40)).toFixed(1)); });
    st.setAttribute('data-boe', ''); const ms = (dauer + 1.8) * 1000 * zeitlupe; clearTimeout(boe.t); boe.t = setTimeout(() => st.removeAttribute('data-boe'), ms);
    // (for a film of the prototype on a slow machine: everything runs `zeitlupe` times slower and the film is played that much faster)
    if (zeitlupe !== 1) { void st.offsetWidth; document.getAnimations().forEach((a) => { a.playbackRate = 1 / zeitlupe; }); }
    return ms;
  }
  // the scene sleeps with the water: the film of the day card stops and starts with data-wa-ruht (the rest is the CSS rule)
  function schlaf() {
    const root = document.querySelector('[data-wasser]'); if (!root || schlaf.mo) return;
    const an = () => document.querySelectorAll('.tk-himmel video').forEach((v) => { if (root.hasAttribute('data-wa-ruht')) v.pause(); else v.play().catch(() => {}); });
    schlaf.mo = new MutationObserver(an); schlaf.mo.observe(root, { attributes: true, attributeFilter: ['data-wa-ruht'] }); an();
  }
  Object.assign(W, { sack, boe, boeBereit: bereit, schlaf, sackWinkel: winkel });
})();

/* ================================================================== welt-3  Schicht für Schicht */
(() => {
  const W = window.Welt, el = W.el;
  const ohneSchatten = (f) => (f || '').replace(/drop-shadow\((?:[^()]|\([^()]*\))*\)/g, '').trim() || 'none';
  // "Rohdruck": the part still to come looks like a raw print in ONE filament colour (the roll of the project): the photo's
  // light and shade stay, its colours become a ramp from the dark to the light of that filament. One small svg filter per colour.
  function roh(farbe) {
    const id = 'sch-roh-' + farbe.replace('#', ''); if (document.getElementById(id)) return `url(#${id})`;
    let host = document.getElementById('sch-filter'); if (!host) { host = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); host.id = 'sch-filter'; host.setAttribute('width', '0'); host.setAttribute('height', '0'); host.style.position = 'absolute'; document.body.appendChild(host); }
    const c = [1, 3, 5].map((i) => parseInt(farbe.slice(i, i + 2), 16) / 255), L = W.lum(farbe);
    // dark filament keeps grey lights, light filament keeps warm shade: a print is never flat
    const tief = c.map((v, i) => v * (L > .6 ? .24 : .3) + (L > .6 ? [.035, .02, 0][i] : 0)), mitte = c.map((v, i) => (L > .6 ? v * .7 + [.02, .01, 0][i] : L < .08 ? v + .1 : v)), hoch = c.map((v) => v + (1 - v) * (L < .08 ? .42 : .62));
    const tab = (k) => [tief[k], (tief[k] + mitte[k]) / 2, mitte[k], (mitte[k] + hoch[k]) / 2, hoch[k]].map((v) => v.toFixed(3)).join(' ');
    host.insertAdjacentHTML('beforeend', `<filter id="${id}" color-interpolation-filters="sRGB" x="0" y="0" width="100%" height="100%"><feColorMatrix type="matrix" values=".33 .56 .11 0 0  .33 .56 .11 0 0  .33 .56 .11 0 0  0 0 0 1 0"/><feComponentTransfer><feFuncR type="table" tableValues="${tab(0)}"/><feFuncG type="table" tableValues="${tab(1)}"/><feFuncB type="table" tableValues="${tab(2)}"/></feComponentTransfer></filter>`);
    return `url(#${id})`;
  }
  // box: the element the picture fills (position: relative); img: the picture; p: 0..1
  // art: 'roh' (raw print in the colour `farbe`) | 'geist' (a see-through preview)
  function lagen(box, img, p, { fit = '100% 100%', art = 'roh', farbe = '#d9cdb0', geist = .5, raster = 4, strich = .5, dick = 1.5, laeuft = false, steht = true, vor = null } = {}) {
    box.querySelectorAll('.sch-geist, .sch-linien, .sch-kante, .sch-schein, .sch-kopf').forEach((n) => n.remove());
    const src = img.currentSrc || img.src, sch = (p * 100).toFixed(2) + '%';
    for (const [k, v] of [['--sch', sch], ['--sch-bild', `url("${src}")`], ['--sch-fit', fit], ['--sch-geist', art === 'roh' ? 1 : geist], ['--sch-raster', raster + 'px'], ['--sch-strich', strich], ['--sch-dick', dick + 'px']]) box.style.setProperty(k, v);
    box.classList.toggle('sch--roh', art === 'roh'); box.classList.toggle('sch--dunkel', art === 'roh' && W.lum(farbe) < .25);
    box.classList.toggle('sch--steht', steht);
    if (p >= .999) { img.classList.remove('sch-fest'); return; }
    img.classList.add('sch-fest');
    const g = img.cloneNode(false); g.removeAttribute('loading'); g.className = 'sch-geist'; g.style.cssText = `object-fit: ${fit === 'contain' ? 'contain' : 'fill'}; filter: ${art === 'roh' ? roh(farbe) : ohneSchatten(getComputedStyle(img).filter).replace(/^none$/, '') + ' grayscale(.55) brightness(1.1) contrast(.92)'};`;
    const teile = [g, el('div', 'sch-linien'), el('div', 'sch-schein'), el('div', 'sch-kante')];
    if (laeuft) { const k = el('div', 'sch-kopf'); k.appendChild(el('i')); teile.push(k); }
    for (const t of teile) box.insertBefore(t, vor);
  }
  // ---- the second way (clip-path and one svg filter per colour, no mask pictures) ----
  function roh2(farbe, raster) {
    const dunkel = W.lum(farbe) < .25, id = `sch-roh2-${farbe.replace('#', '')}-${raster}`; if (document.getElementById(id)) return `url(#${id})`;
    roh(farbe);   // (makes the host svg and the ramp; the ramp is copied below)
    const host = document.getElementById('sch-filter'), alt = document.getElementById('sch-roh-' + farbe.replace('#', ''));
    const strich = `data:image/svg+xml;utf8,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' width='8' height='${raster}'><rect width='8' height='1' fill='${dunkel ? 'rgb(255,255,255)' : 'rgb(60,40,20)'}' fill-opacity='${dunkel ? .13 : .16}'/></svg>`)}`;
    host.insertAdjacentHTML('beforeend', `<filter id="${id}" color-interpolation-filters="sRGB" x="0" y="0" width="100%" height="100%">${alt.innerHTML.replace('</feComponentTransfer>', '</feComponentTransfer>').replace('<feComponentTransfer>', '<feComponentTransfer result="duo">')}<feImage href="${strich}" x="0" y="0" width="8" height="${raster}" preserveAspectRatio="none" result="strich"/><feTile in="strich" result="streifen"/><feComposite in="streifen" in2="SourceAlpha" operator="in" result="lin"/><feMerge><feMergeNode in="duo"/><feMergeNode in="lin"/></feMerge></filter>`);
    if (!document.getElementById('sch-kante')) host.insertAdjacentHTML('beforeend', '<filter id="sch-kante" color-interpolation-filters="sRGB" x="0" y="0" width="100%" height="100%"><feFlood flood-color="#ffc67c"/><feComposite in2="SourceAlpha" operator="in"/></filter>');
    return `url(#${id})`;
  }
  function lagen2(box, img, p, { fit = 'fill', farbe = '#d9cdb0', raster = 4, dick = 1.5, vor = null } = {}) {
    box.querySelectorAll('.sch2-roh, .sch2-kante, .sch-geist, .sch-linien, .sch-kante, .sch-schein, .sch-kopf').forEach((n) => n.remove());
    // (a picture that is fitted into its box - the phone's small islands - does not fill the box: the line is placed in the picture, not in the box)
    let sch = p; if (fit === 'contain' && img.naturalWidth) { const r = box.getBoundingClientRect(), a = img.naturalWidth / img.naturalHeight, ph = Math.min(r.height, r.width / a); sch = ((r.height - ph) / 2 + p * ph) / r.height; }
    box.style.setProperty('--sch', (sch * 100).toFixed(2) + '%'); box.style.setProperty('--sch-dick', dick + 'px');
    img.classList.remove('sch-fest'); img.classList.toggle('sch2-fest', p < .999); if (p >= .999) return;
    const g = img.cloneNode(false); g.removeAttribute('loading'); g.className = 'sch2-roh'; g.style.cssText = `object-fit: ${fit}; filter: ${roh2(farbe, raster)};`;
    const k = el('div', 'sch2-kante'), ki = img.cloneNode(false); ki.removeAttribute('loading'); ki.className = ''; ki.style.cssText = `object-fit: ${fit};`; k.appendChild(ki);
    box.insertBefore(g, vor); box.insertBefore(k, vor);
  }
  // a project island of the desktop stage
  function insel(isl, p, o = {}) {
    const body = isl.querySelector('.island__body'), imgs = [...body.querySelectorAll('img.island__img')];
    const sicht = imgs.find((i) => i.classList.contains('island__img--nacht') && i.classList.contains('is-da')) || imgs[0];
    // (a mask also cuts the shadow the picture casts: the shadow moves to the body of the island, as for the windsock)
    if (!body.dataset.sch) { imgs.forEach((i) => { i.style.filter = ohneSchatten(getComputedStyle(i).filter); }); body.style.filter = 'var(--season-filter) drop-shadow(0 0 1px rgba(20,10,0,.25)) drop-shadow(0 30px 40px rgba(0,0,0,.35))' + (isl.classList.contains('island--halo') ? ' drop-shadow(0 0 28px var(--halo))' : ''); body.dataset.sch = '1'; }
    imgs.forEach((i) => { if (i !== sicht) i.classList.toggle('sch-fest', p < .999); });
    const w = body.getBoundingClientRect().width;
    if (o.weg === 'maske') { lagen(body, sicht, p, { raster: w > 420 ? 4 : 3, dick: w > 420 ? 1.6 : 1.1, ...o, vor: body.querySelector('.island__props, .lz, .island__tafel') }); return; }
    imgs.forEach((i) => { if (i !== sicht) { i.classList.remove('sch-fest'); i.classList.toggle('sch2-fest', p < .999); } });
    lagen2(body, sicht, p, { raster: w > 420 ? 4 : 3, dick: w > 420 ? 1.6 : 1.1, ...o, vor: body.querySelector('.island__props, .lz, .island__tafel') });
  }
  // all project islands on the stage: { 'Sensorhalter Garten': .68, ... }; laeuft: names of projects with a running print
  // stand: { name: progress } or { name: [progress, filament colour] }
  const teil = (v) => (Array.isArray(v) ? { p: v[0], farbe: v[1] } : { p: v });
  function schichten(stand, { laeuft = [], ...o } = {}) {
    let n = 0; document.querySelectorAll('.island').forEach((isl) => { const name = isl.getAttribute('aria-label'); if (name in stand && getComputedStyle(isl).opacity !== '0') { const t = teil(stand[name]); insel(isl, t.p, { laeuft: laeuft.includes(name), ...(t.farbe ? { farbe: t.farbe } : {}), ...o }); n++; } }); return n;
  }
  // phone: the rows of the project list (.m-insel-mini) and the large island of an open project (.m-insel)
  function schichtenMobil(stand, { laeuft = [], ...o } = {}) {
    let n = 0;
    document.querySelectorAll('.m-row').forEach((row) => { const box = row.querySelector('.m-insel-mini'), img = box?.querySelector('img'); if (!box || !img) return; const name = Object.keys(stand).find((k) => row.textContent.includes(k)); if (!name) return;
      const t = teil(stand[name]); box.classList.add('sch'); lagen2(box, img, t.p, { fit: 'contain', raster: 3, dick: .9, ...(t.farbe ? { farbe: t.farbe } : {}), ...o }); n++; });
    const gross = document.querySelector('.m-insel:not(.m-insel--foto)'), titel = document.querySelector('.m-main h1, .m-main h2')?.textContent || '';
    if (gross) { const img = gross.querySelector('.sch-rahmen > img.sch2-fest, img:not(.sch2-roh):not(.sch-geist)'); const name = Object.keys(stand).find((k) => document.querySelector('.m-main').textContent.includes(k));
      if (img && name) { let r = gross.querySelector('.sch-rahmen'); if (!r) { r = el('span', 'sch-rahmen'); img.parentNode.insertBefore(r, img); r.appendChild(img); gross.classList.add('sch'); }
        img.style.animation = 'none'; const f = getComputedStyle(img).filter; if (/drop-shadow/.test(f)) { img.style.filter = ohneSchatten(f); r.style.filter = 'drop-shadow(0 18px 22px rgba(0,0,0,.5))'; }
        const t = teil(stand[name]); lagen2(r, img, t.p, { fit: 'contain', raster: 4, dick: 1.4, ...(t.farbe ? { farbe: t.farbe } : {}), ...o }); n++; } }
    return n;
  }
  Object.assign(W, { schichten, schichtenMobil, schichtInsel: insel, schichtLagen: lagen });
})();

/* ================================================================== welt-4  Tagwerk */
(() => {
  const W = window.Welt, el = W.el;
  // an evening sun on the line of the horizon, drawn in the amber of the quote mark
  const MARKE = '<svg class="tw-marke" viewBox="0 0 34 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M8.5 19a8.5 8.5 0 0 1 17 0" fill="currentColor" fill-opacity=".28"/><path d="M2 19h30"/><path d="M17 4.2v2.6M6.3 8.6l1.9 1.9M27.7 8.6l-1.9 1.9"/></svg>';
  // turns the sheet: desktop .feld-spruch, phone .tk__quote.   t = { zeile, zahlen, fuss }   weich: with the soft change
  function blatt(t, { weich = false } = {}) {
    const d = document.querySelector('.feld-spruch'), m = document.querySelector('.tk__quote'); const box = d || m; if (!box) return false;
    const text = d ? box.querySelector('.feld-spruch__text') : null, fuss = box.querySelector(d ? '.feld-spruch__fuss' : '.tk__quote-fuss'), marke = box.querySelector(d ? '.feld-spruch__marke' : '.tk__quote-marke');
    const setzen = () => {
      box.classList.add('tw'); box.setAttribute('aria-label', 'Tagwerk');
      marke.innerHTML = t.marke || MARKE;
      if (d) { text.textContent = t.zeile; text.querySelector('.tw-zahlen')?.remove(); if (t.zahlen) { const z = el('span', 'tw-zahlen'); z.textContent = t.zahlen; text.appendChild(z); } }
      else { [...box.childNodes].forEach((n) => { if (n.nodeType === 3) n.remove(); }); box.querySelector('.tw-text')?.remove(); const s = el('span', 'tw-text'); s.textContent = t.zeile; box.insertBefore(s, fuss); if (t.zahlen) { const z = el('span', 'tw-zahlen'); z.textContent = t.zahlen; s.appendChild(z); } }
      fuss.textContent = t.fuss || 'Tagwerk';
    };
    if (!weich) { setzen(); return true; }
    const teile = d ? [marke, text, fuss] : [box]; teile.forEach((x) => x.classList.add('tw-geht'));
    const zl = Number(getComputedStyle(document.documentElement).getPropertyValue('--tw-zl')) || 1;
    setTimeout(() => { setzen(); teile.forEach((x) => { x.classList.remove('tw-geht'); x.classList.add('tw-kommt'); }); }, 450 * zl); return true;
  }
  // the lanterns: the first n islands (Heute first, then round the stage) are lit, the others wait in the shade of the dusk
  const REIHE = ['heute', 'projekte', 'druck', 'archiv', 'wetter', 'material'];
  function laternen(n) { REIHE.forEach((name, i) => { const isl = W.insel(name); if (!isl) return; isl.classList.add('tw-an'); isl.classList.toggle('tw-dunkel', i >= n); }); }
  // the little ritual: all dark, then one lantern after the other, then the sheet turns. zl: slow motion for a film
  function abend(t, { zl = 1, takt = 850 } = {}) {
    document.documentElement.style.setProperty('--tw-zl', zl); REIHE.forEach((name) => { const isl = W.insel(name); if (isl) { isl.classList.remove('tw-an'); isl.classList.add('tw-dunkel'); } });
    void document.body.offsetWidth; let i = 0; const next = () => { i++; laternen(i); if (i < REIHE.length) setTimeout(next, takt * zl); else setTimeout(() => blatt(t, { weich: true }), 1500 * zl); };
    setTimeout(next, 900 * zl); return (900 + takt * (REIHE.length - 1) + 1500 + 1300) * zl;
  }
  // marks of other moments, drawn like the evening sun
  const svg = (inner) => `<svg class="tw-marke" viewBox="0 0 34 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${inner}</svg>`;
  const MARKEN = {
    abend: MARKE,
    richtfest: svg('<path d="M17 2.5 11.5 9.5h3L9.5 16.5h15L19.5 9.5h3Z" fill="currentColor" fill-opacity=".28"/><path d="M17 16.5V22M11.5 9.5c-2.6.6-3.6 2.2-3.9 4.6M22.5 9.5c2.6.6 3.6 2.2 3.9 4.6"/>'),
    schnee: svg('<path d="M17 2.5v19M8.8 7.2l16.4 9.6M25.2 7.2 8.8 16.8M17 6.3l-2.4-2.2M17 6.3l2.4-2.2M17 17.7l-2.4 2.2M17 17.7l2.4 2.2"/>'),
    hundert: '<span class="tw-marke tw-marke--zahl">100</span>',
  };
  Object.assign(W, { blatt, laternen, abend, MARKEN });
})();

/* welt-1 on the phone: the Druck island in the row of the running print (card "Läuft gerade") */
(() => {
  const W = window.Welt, el = W.el;
  function zeichenMobil({ steht = true, nacht = false } = {}) {
    const karte = [...document.querySelectorAll('.m-card')].find((c) => /Läuft gerade/.test(c.textContent)); const row = karte?.querySelector('.m-row'); if (!row) return false;
    row.querySelector('.lz-mini')?.remove();
    const box = el('div', 'lz-mini'), b = el('div', 'lz-mini__bild'), img = el('img'); img.src = `/img/insel-druck${nacht ? '-nacht' : ''}-640.webp`; img.alt = '';
    const l = el('div', 'lz' + (steht ? ' lz--steht' : '')); b.append(img, l); box.appendChild(b); row.insertBefore(box, row.firstChild);
    l.style.setProperty('--u', (92 / 100) + 'px');
    W.licht(l, 'druck', 486, 152, 13); W.licht(l, 'druck', 500, 150, 30, true);
    const d = W.dampf(l, 'druck', 586, 7, { wind: .55, kraft: 1.5 });
    if (steht) [...d.children].forEach((i, k) => { i.style.animationDelay = `-${(.3 + k).toFixed(2)}s`; });
    return true;
  }
  W.zeichenMobil = zeichenMobil;
})();

/* welt-3: a milestone is ticked: the layer line of an island rises softly to the new progress (the layers stay, only --sch moves) */
(() => {
  const W = window.Welt;
  W.schichtSteigt = (name, p, sekunden = 1.2) => { const isl = [...document.querySelectorAll('.island')].find((x) => x.getAttribute('aria-label') === name); const body = isl?.querySelector('.island__body'); if (!body) return false;
    body.classList.add('sch-weich'); body.style.setProperty('--sch-t', sekunden + 's'); void body.offsetWidth; body.style.setProperty('--sch', (p * 100).toFixed(2) + '%'); return true; };
})();
