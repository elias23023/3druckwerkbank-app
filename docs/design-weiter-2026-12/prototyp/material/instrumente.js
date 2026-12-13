// Prototype "Messing misst": the instruments of the workbench, one family with the clock in the gable of the Heute island
// (anthracite dial, cream hands, copper accent, brass bezel, a pane of glass). Injected into the running app; reads the
// values the app shows and draws them as inline SVG. Nothing here animates at rest.
(function () {
  const rad = (d) => (d * Math.PI) / 180;
  const pt = (cx, cy, r, deg) => [cx + r * Math.sin(rad(deg)), cy - r * Math.cos(rad(deg))];
  const f = (n) => n.toFixed(2);
  const arc = (cx, cy, r, a0, a1) => { const [x0, y0] = pt(cx, cy, r, a0), [x1, y1] = pt(cx, cy, r, a1); return `M${f(x0)} ${f(y0)}A${r} ${r} 0 ${Math.abs(a1 - a0) > 180 ? 1 : 0} ${a1 > a0 ? 1 : 0} ${f(x1)} ${f(y1)}`; };
  const DEFS = `<svg width="0" height="0" style="position:absolute" aria-hidden="true" id="mi-defs"><defs>
    <linearGradient id="mi-m1" x1=".12" y1="0" x2=".88" y2="1"><stop offset="0" stop-color="#fff2c4"/><stop offset=".2" stop-color="#e6c377"/><stop offset=".47" stop-color="#9f7833"/><stop offset=".66" stop-color="#cfa85d"/><stop offset=".86" stop-color="#6d4f1c"/><stop offset="1" stop-color="#ad8843"/></linearGradient>
    <linearGradient id="mi-m2" x1=".88" y1="1" x2=".12" y2="0"><stop offset="0" stop-color="#f7e0a2"/><stop offset=".5" stop-color="#8d6828"/><stop offset="1" stop-color="#4c3611"/></linearGradient>
    <radialGradient id="mi-blatt" cx="42%" cy="38%" r="70%"><stop offset="0" stop-color="#30343a"/><stop offset="1" stop-color="#16181b"/></radialGradient>
    <radialGradient id="mi-glas" cx="30%" cy="22%" r="60%"><stop offset="0" stop-color="#fff" stop-opacity=".17"/><stop offset=".55" stop-color="#fff" stop-opacity=".03"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>
    <linearGradient id="mi-amber" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffd896"/><stop offset="1" stop-color="#f59642"/></linearGradient>
    <filter id="mi-rand" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="1.5"/></filter>
    <filter id="mi-weich" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="2.4"/></filter>
    <filter id="mi-zeiger" x="-50%" y="-50%" width="200%" height="200%"><feDropShadow dx=".5" dy="1.1" stdDeviation=".7" flood-color="#000" flood-opacity=".6"/></filter>
  </defs></svg>`;
  // the body every instrument shares: seat, brass bezel with chamfer, dial, shade under the rim. R = outer radius, w = width of the bezel
  const leib = (c, R, w) => `<circle cx="${c}" cy="${c}" r="${f(R - .3)}" fill="none" stroke="rgba(12,7,0,.55)" stroke-width="1"/>
    <circle cx="${c}" cy="${c}" r="${f(R - .6 - w / 2)}" fill="none" stroke="url(#mi-m1)" stroke-width="${w}"/>
    <circle cx="${c}" cy="${c}" r="${f(R - .6 - w - .35)}" fill="none" stroke="url(#mi-m2)" stroke-width="${f(Math.max(.9, w * .26))}"/>
    <circle cx="${c}" cy="${c}" r="${f(R - .6 - w - .7)}" fill="url(#mi-blatt)"/>
    <circle cx="${c}" cy="${c}" r="${f(R - w - 2.2)}" fill="none" stroke="#000" stroke-opacity=".55" stroke-width="${f(w * .5)}" filter="url(#mi-rand)"/>`;
  const glas = (c, r) => `<circle cx="${c}" cy="${c}" r="${f(r)}" fill="url(#mi-glas)"/>`;

  // progress of a print: a ring of amber light under glass, ticks every 2 % (long every 10 %), the number large
  function fortschritt({ pct, zeile = '', fertig = false }) {
    const c = 64, R = 63.6, w = 6.6, rs = 43.2; let t = '';
    for (let k = 0; k < 50; k++) { const lang = k % 5 === 0; const [x1, y1] = pt(c, c, lang ? 48.4 : 50.2, k * 7.2), [x2, y2] = pt(c, c, 53, k * 7.2); t += `<line x1="${f(x1)}" y1="${f(y1)}" x2="${f(x2)}" y2="${f(y2)}" stroke="#cfc8bc" stroke-width="${lang ? 1.4 : .7}" stroke-linecap="round" opacity="${lang ? .92 : .5}"/>`; }
    const a = Math.max(0.5, Math.min(359.5, pct * 3.6)); const [bx, by] = pt(c, c, rs, a); const col = fertig ? '#62d68c' : 'url(#mi-amber)';
    return `<svg class="mi mi-fortschritt" viewBox="0 0 128 128" role="img" aria-label="Fortschritt ${Math.round(pct)} Prozent${zeile ? ', ' + zeile : ''}">${leib(c, R, w)}${t}
      <circle cx="${c}" cy="${c}" r="${rs}" fill="none" stroke="rgba(255,255,255,.085)" stroke-width="4.6"/>
      <path d="${arc(c, c, rs, 0, a)}" fill="none" stroke="${fertig ? '#62d68c' : '#ffac55'}" stroke-width="8" stroke-linecap="round" opacity=".55" filter="url(#mi-weich)"/>
      <path d="${arc(c, c, rs, 0, a)}" fill="none" stroke="${col}" stroke-width="4.6" stroke-linecap="round"/>
      <circle cx="${f(bx)}" cy="${f(by)}" r="1.9" fill="#fff6e0"/>
      <path d="M${c - 2.6} 8.6h5.2l-2.6 4.4z" fill="#d0773e"/>
      <text x="${c}" y="${zeile ? 65 : 73}" text-anchor="middle" class="mi-zahl">${Math.round(pct)}<tspan class="mi-einheit" dx="2.5"> %</tspan></text>
      ${zeile ? `<text x="${c}" y="81" text-anchor="middle" class="mi-zeile">${zeile}</text>` : ''}
      ${glas(c, R - w - 1.3)}</svg>`;
  }
  function ruhe({ wort }) {
    const c = 64, R = 63.6, w = 6.6; let t = '';
    for (let k = 0; k < 50; k++) { const lang = k % 5 === 0; const [x1, y1] = pt(c, c, lang ? 48.4 : 50.2, k * 7.2), [x2, y2] = pt(c, c, 53, k * 7.2); t += `<line x1="${f(x1)}" y1="${f(y1)}" x2="${f(x2)}" y2="${f(y2)}" stroke="#cfc8bc" stroke-width="${lang ? 1.4 : .7}" stroke-linecap="round" opacity="${lang ? .6 : .32}"/>`; }
    return `<svg class="mi mi-fortschritt" viewBox="0 0 128 128" role="img" aria-label="${wort}">${leib(c, R, w)}${t}
      <circle cx="${c}" cy="${c}" r="43.2" fill="none" stroke="rgba(255,255,255,.085)" stroke-width="4.6"/>
      <path d="M${c - 2.6} 8.6h5.2l-2.6 4.4z" fill="#d0773e"/>
      <text x="${c}" y="70" text-anchor="middle" class="mi-wort">${wort}</text>${glas(c, R - w - 1.3)}</svg>`;
  }
  // a round thermometer (bimetal dial): scale over 270 degrees, the hand of the clock, the target as a copper mark
  function zeigerblatt({ v, max, ziel, schritt, lang, zonen, name }) {
    const c = 32, R = 31.7, w = 3.5, A = (x) => -135 + 270 * Math.max(0, Math.min(1, x / max)); let t = '';
    for (let x = 0; x <= max + .001; x += schritt) { const big = Math.round(x) % lang === 0; const [x1, y1] = pt(c, c, big ? 19.6 : 21.4, A(x)), [x2, y2] = pt(c, c, 24.2, A(x)); const voll = !zonen && x <= v + .001; t += `<line x1="${f(x1)}" y1="${f(y1)}" x2="${f(x2)}" y2="${f(y2)}" stroke="${voll ? '#241a10' : '#cfc8bc'}" stroke-width="${big ? 1.25 : .7}" stroke-linecap="round" opacity="${voll ? (big ? .8 : .55) : big ? .95 : .55}"/>`; }
    let z = '';
    if (zonen) for (const [a, b, col] of zonen) z += `<path d="${arc(c, c, 22.2, A(a) + (a ? 1 : 0), A(b) - (b < max ? 1 : 0))}" fill="none" stroke="${col}" stroke-width="4" opacity=".62"/>`;
    else z = `<path d="${arc(c, c, 22.2, -135, 135)}" fill="none" stroke="rgba(255,255,255,.07)" stroke-width="4"/><path d="${arc(c, c, 22.2, -135, Math.max(-134, A(v)))}" fill="none" stroke="url(#mi-amber)" stroke-width="4" opacity="${f(.3 + .5 * Math.min(1, v / max))}"/>`;
    const mark = ziel ? (() => { const a = A(ziel); const [x1, y1] = pt(c, c, 18.6, a), [x2, y2] = pt(c, c, 25.6, a); return `<line x1="${f(x1)}" y1="${f(y1)}" x2="${f(x2)}" y2="${f(y2)}" stroke="#2a1404" stroke-width="3.4" stroke-linecap="round" opacity=".7"/><line x1="${f(x1)}" y1="${f(y1)}" x2="${f(x2)}" y2="${f(y2)}" stroke="#ee8f4f" stroke-width="2.1" stroke-linecap="round"/>`; })() : '';
    return `<svg class="mi mi-blatt" viewBox="0 0 64 64" role="img" aria-label="${name}">${leib(c, R, w)}${z}${t}${mark}
      <g filter="url(#mi-zeiger)"><g transform="rotate(${f(A(v))} ${c} ${c})"><rect x="${c - .95}" y="${c - 20.4}" width="1.9" height="26" rx=".95" fill="#f4efe6"/></g><circle cx="${c}" cy="${c}" r="3" fill="#d0773e"/><circle cx="${c}" cy="${c}" r="1" fill="#2a2a2a"/></g>
      ${glas(c, R - w - 1.2)}</svg>`;
  }
  // the phone's thermometer: the dial is the tile, the reading stands in the free part of the scale
  function zeigerblattZahl({ v, max, ziel, schritt, lang, text, name }) {
    const c = 48, R = 47.6, w = 4.6, A = (x) => -135 + 270 * Math.max(0, Math.min(1, x / max)); let t = '';
    for (let x = 0; x <= max + .001; x += schritt) { const big = Math.round(x) % lang === 0; const [x1, y1] = pt(c, c, big ? 31 : 33.6, A(x)), [x2, y2] = pt(c, c, 37.6, A(x)); const voll = x <= v + .001; t += `<line x1="${f(x1)}" y1="${f(y1)}" x2="${f(x2)}" y2="${f(y2)}" stroke="${voll ? '#241a10' : '#cfc8bc'}" stroke-width="${big ? 1.6 : .8}" stroke-linecap="round" opacity="${voll ? (big ? .8 : .55) : big ? .95 : .55}"/>`; }
    const z = `<path d="${arc(c, c, 34.6, -135, 135)}" fill="none" stroke="rgba(255,255,255,.07)" stroke-width="6"/><path d="${arc(c, c, 34.6, -135, Math.max(-134, A(v)))}" fill="none" stroke="url(#mi-amber)" stroke-width="6" opacity="${f(.3 + .5 * Math.min(1, v / max))}"/>`;
    const mark = ziel ? (() => { const a = A(ziel); const [x1, y1] = pt(c, c, 29.4, a), [x2, y2] = pt(c, c, 39.6, a); return `<line x1="${f(x1)}" y1="${f(y1)}" x2="${f(x2)}" y2="${f(y2)}" stroke="#2a1404" stroke-width="4.6" stroke-linecap="round" opacity=".7"/><line x1="${f(x1)}" y1="${f(y1)}" x2="${f(x2)}" y2="${f(y2)}" stroke="#ee8f4f" stroke-width="2.8" stroke-linecap="round"/>`; })() : '';
    return `<svg class="mi mi-blatt" viewBox="0 0 96 96" role="img" aria-label="${name}">${leib(c, R, w)}${z}${t}${mark}
      <g filter="url(#mi-zeiger)"><g transform="rotate(${f(A(v))} ${c} ${c})"><rect x="${c - 1.25}" y="${c - 31}" width="2.5" height="38" rx="1.25" fill="#f4efe6"/></g><circle cx="${c}" cy="${c}" r="4" fill="#d0773e"/><circle cx="${c}" cy="${c}" r="1.3" fill="#2a2a2a"/></g>
      <text x="${c}" y="79.5" text-anchor="middle" class="mi-wert">${text}</text>
      ${glas(c, R - w - 1.4)}</svg>`;
  }
  // a spool seen from the side: clear flange, the winding in the colour of the filament (its radius is what is left), brass hub
  function spule({ farbe, fill, leer }) {
    const r = 6.2 + 11.4 * Math.max(.06, Math.min(1, fill)); let ringe = '';
    for (let q = r - 2.3; q > 7.4; q -= 2.3) ringe += `<circle cx="20" cy="20" r="${f(q)}" fill="none" stroke="rgba(0,0,0,.2)" stroke-width=".45"/><circle cx="20" cy="20" r="${f(q + .5)}" fill="none" stroke="rgba(255,255,255,.1)" stroke-width=".35"/>`;
    return `<svg class="mi mi-spule spoolsvg" viewBox="0 0 40 40" aria-hidden="true">
      <circle cx="20" cy="20" r="18.6" fill="rgba(10,14,22,.62)" stroke="rgba(255,255,255,.3)" stroke-width=".8"/>
      <circle cx="20" cy="20" r="17.4" fill="none" stroke="rgba(255,255,255,.1)" stroke-width=".5"/>
      ${leer ? `<circle cx="20" cy="20" r="12" fill="none" stroke="rgba(255,255,255,.34)" stroke-width="1" stroke-dasharray="2.5 3"/>` : `<circle cx="20" cy="20" r="${f(r)}" fill="${farbe}" stroke="rgba(255,255,255,.42)" stroke-width=".7"/>${ringe}
      <path d="${arc(20, 20, r - 1.1, -62, 8)}" fill="none" stroke="rgba(255,255,255,.42)" stroke-width="1" stroke-linecap="round"/>`}
      <circle cx="20" cy="20" r="5.3" fill="url(#mi-m1)" stroke="rgba(30,18,2,.8)" stroke-width=".5"/><circle cx="20" cy="20" r="3.9" fill="none" stroke="url(#mi-m2)" stroke-width=".7"/><circle cx="20" cy="20" r="2" fill="#0b0c0e"/>
      <path d="${arc(20, 20, 18, -70, -20)}" fill="none" stroke="rgba(255,255,255,.5)" stroke-width=".8" stroke-linecap="round"/></svg>`;
  }
  // the window of a running print on the dial of the gable clock (viewBox of the clock: 200): the part that is done faint,
  // the part to come as amber light from the hour hand to the hour the print ends, a copper stop at its end
  function fenster({ startH, jetztH, endeH }) {
    const a = (h) => (h % 12) * 30;
    // on the dial itself, at its rim: the lit part of the scale (tried and dropped: an inlay of light in the larch ring around the dial, too faint on the wood)
    const r = 94, wd = 10.4; const [ex, ey] = pt(100, 100, r, a(endeH)); let t = '';
    for (let k = Math.ceil(a(jetztH) / 30); k * 30 <= a(endeH) + .01; k++) { const [x1, y1] = pt(100, 100, 89.6, k * 30), [x2, y2] = pt(100, 100, 98.4, k * 30); t += `<line x1="${f(x1)}" y1="${f(y1)}" x2="${f(x2)}" y2="${f(y2)}" stroke="#1c1e22" stroke-width="2.6" opacity=".8"/>`; }
    return `<svg class="mi-fenster" viewBox="0 0 200 200" aria-hidden="true">
      <path d="${arc(100, 100, r, a(startH), a(jetztH))}" fill="none" stroke="#f3e2c2" stroke-width="${wd}" opacity=".24"/>
      <path d="${arc(100, 100, r, a(jetztH), a(endeH))}" fill="none" stroke="#ffab52" stroke-width="${wd + 6}" opacity=".6" filter="url(#mi-weich)"/>
      <path d="${arc(100, 100, r, a(jetztH), a(endeH))}" fill="none" stroke="url(#mi-amber)" stroke-width="${wd}"/>
      ${t}
      <circle cx="${f(ex)}" cy="${f(ey)}" r="6.6" fill="#fff4dc" stroke="#d0773e" stroke-width="3"/></svg>`;
  }
  // the small dial of a running print for lists (no number: it stands beside it)
  function fortschrittKlein({ pct }) {
    const c = 32, R = 31.7, w = 3.5, rs = 19.2; let t = '';
    for (let k = 0; k < 20; k++) { const lang = k % 5 === 0; const [x1, y1] = pt(c, c, lang ? 23.3 : 24.4, k * 18), [x2, y2] = pt(c, c, 26, k * 18); t += `<line x1="${f(x1)}" y1="${f(y1)}" x2="${f(x2)}" y2="${f(y2)}" stroke="#cfc8bc" stroke-width="${lang ? 1.2 : .7}" stroke-linecap="round" opacity="${lang ? .9 : .5}"/>`; }
    const a = Math.max(0.5, Math.min(359.5, pct * 3.6)); const [bx, by] = pt(c, c, rs, a);
    return `<svg class="mi mi-blatt" viewBox="0 0 64 64" role="img" aria-label="Fortschritt ${Math.round(pct)} Prozent">${leib(c, R, w)}${t}
      <circle cx="${c}" cy="${c}" r="${rs}" fill="none" stroke="rgba(255,255,255,.085)" stroke-width="4.4"/>
      <path d="${arc(c, c, rs, 0, a)}" fill="none" stroke="#ffac55" stroke-width="7" stroke-linecap="round" opacity=".5" filter="url(#mi-weich)"/>
      <path d="${arc(c, c, rs, 0, a)}" fill="none" stroke="url(#mi-amber)" stroke-width="4.4" stroke-linecap="round"/>
      <circle cx="${f(bx)}" cy="${f(by)}" r="1.7" fill="#fff6e0"/>
      <circle cx="${c}" cy="${c}" r="2.6" fill="#d0773e"/><circle cx="${c}" cy="${c}" r=".9" fill="#2a2a2a"/>
      ${glas(c, R - w - 1.2)}</svg>`;
  }
  const html = (s) => { const d = document.createElement('div'); d.innerHTML = s.trim(); return d.firstElementChild; };
  const num = (s) => parseFloat(String(s).replace(',', '.'));
  window.MI = { fortschritt, ruhe, fortschrittKlein, zeigerblatt, zeigerblattZahl, spule, fenster, html, num,
    defs() { if (!document.getElementById('mi-defs')) document.body.appendChild(html(DEFS)); },
    // the tiles of the printer's values: nozzle, bed and chamber get their dial
    kacheln(root) {
      root.querySelectorAll('.bl-wert').forEach((t) => {
        if (t.classList.contains('mi-mit')) return; const label = t.querySelector('span')?.textContent.trim() ?? '', b = t.querySelector('b')?.textContent ?? '', small = t.querySelector('small')?.textContent ?? '';
        if (!/°C/.test(b)) return; const v = num(b), ziel = (small.match(/Ziel (\d+)/) || [])[1];
        const o = /^Düse/.test(label) ? { max: 300, schritt: 25, lang: 100 } : /^Bett/.test(label) ? { max: 120, schritt: 10, lang: 40 } : { max: 60, schritt: 5, lang: 20 };
        t.classList.add('mi-mit'); t.prepend(html(`<span class="mi-dial">${zeigerblatt({ v, ziel: ziel ? +ziel : 0, name: `${label} ${b}`, ...o })}</span>`));
      });
    },
    // phone: nozzle, bed and chamber are round instruments with the reading inside; label and target stay as text below
    kachelnRund(root) {
      root.querySelectorAll('.bl-wert').forEach((t) => {
        if (t.classList.contains('mi-rund')) return; const label = t.querySelector('span')?.textContent.trim() ?? '', b = t.querySelector('b')?.textContent ?? '', small = t.querySelector('small')?.textContent ?? '';
        if (!/°C/.test(b)) return; const v = num(b), ziel = (small.match(/Ziel (\d+)/) || [])[1];
        const o = /^Düse/.test(label) ? { max: 300, schritt: 25, lang: 100 } : /^Bett/.test(label) ? { max: 120, schritt: 10, lang: 40 } : { max: 60, schritt: 5, lang: 20 };
        t.classList.add('mi-rund'); t.prepend(html(`<span class="mi-dial">${zeigerblattZahl({ v, ziel: ziel ? +ziel : 0, text: `${Math.round(v)}°`, name: `${label} ${b}`, ...o })}</span>`));
      });
    },
    // the spools of the AMS and the hygrometer of the unit
    ams(root) {
      root.querySelectorAll('.ams > div').forEach((cell) => {
        const old = cell.querySelector('svg.spoolsvg:not(.mi)'); if (!old || cell.querySelector('.mi-spule')) return; const cs = old.querySelectorAll('circle');
        const leer = /leer/.test(cell.textContent) && cs.length < 4; const farbe = cs[1]?.getAttribute('fill') ?? '#777'; const pct = (cell.textContent.match(/(\d+) %/) || [])[1];
        old.style.display = 'none'; old.after(html(spule({ farbe, fill: pct ? +pct / 100 : 1, leer })));
      });
      const zeile = [...root.querySelectorAll('.bl-ams .col > span.xs')].find((s) => /Feuchte \d+ %/.test(s.textContent));
      if (zeile && !zeile.classList.contains('mi-weg')) {
        const v = +zeile.textContent.match(/Feuchte (\d+) %/)[1], temp = (zeile.textContent.match(/(\d+) °C/) || [])[1];
        const wort = v <= 20 ? 'trocken' : v <= 40 ? 'geht noch' : 'zu feucht';
        zeile.classList.add('mi-weg');
        zeile.after(html(`<div class="mi-klima"><span class="mi-dial">${zeigerblatt({ v, max: 100, schritt: 10, lang: 50, name: `Feuchte ${v} Prozent`, zonen: [[0, 20, '#62d68c'], [20, 40, '#ffc46e'], [40, 100, '#ff7a66']] })}</span><span class="mi-klima__t"><span>Feuchte</span><b>${v} %</b></span><span class="pill xs ${v <= 20 ? 'pill--ok' : v <= 40 ? 'pill--warn' : 'pill--bad'}">${wort}</span>${temp ? `<span class="mi-klima__t mi-klima__t--r"><span>im AMS</span><b>${temp} °C</b></span>` : ''}</div>`));
      }
    },
  };
})();
