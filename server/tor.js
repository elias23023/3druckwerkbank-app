/**
 * The gate ("Tor"): the sign-in page of the private site, and everything it serves. Without a session of a listed address the
 * server hands out nothing but this page, its stylesheet and script, the guard service worker, four icons and the short list of
 * files below (GATE_FILES): the cloud sea of the season, the Heute island and four fonts. None of them shows anything of
 * anybody's workshop, and they are the same for everybody, so they may be cached publicly. No request leaves the site.
 *
 * The page is built after docs/tor-vorschlag/bau.mjs (the look the owner chose). It follows the system's light or dark setting
 * (prefers-color-scheme) and the month (season of the cloud sea). It must stay usable when a picture or a font is missing.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const SEASONS = ['winter', 'fruehling', 'sommer', 'herbst'];
/** March to May spring, June to August summer, September to November autumn, else winter. */
export const seasonOf = (date = new Date()) => { const m = date.getMonth(); return m >= 2 && m <= 4 ? 'fruehling' : m >= 5 && m <= 7 ? 'sommer' : m >= 8 && m <= 10 ? 'herbst' : 'winter'; };
const ICONS = ['/icons/icon-192.png', '/icons/favicon-32.png', '/icons/favicon-16.png', '/icons/apple-touch-icon.png'];
const FILE_ENDING = /\.[a-z0-9]{1,12}$/i;
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const short = (buf) => crypto.createHash('sha256').update(buf).digest('hex').slice(0, 10);
/** Source text is written to be read; what is sent has no indentation and no comment lines (script), no line breaks and no comments (stylesheet). */
const tight = (s) => s.split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('//')).join('\n');
const oneLine = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').split('\n').map((l) => l.trim()).filter(Boolean).join('');

/**
 * The files the gate may load without a session: gate address -> file below public/. An exact list, never a pattern over a
 * folder. Pictures: 1672 px of the cloud sea at noon and at night for each season (AVIF where the browser can, WebP otherwise),
 * the Heute island by day and by night in 1254 px (desktop) and 640 px (phone: a quarter of the weight).
 */
const pictures = () => {
  const list = [];
  for (const s of SEASONS) for (const [tone, phase] of [['tag', 'mittag'], ['nacht', 'nacht']]) for (const ext of ['avif', 'webp']) list.push([`himmel-${s}-${tone}.${ext}`, `img/landschaft-wolken-${s}-${phase}-1672.${ext}`, `image/${ext}`]);
  for (const [tone, part] of [['tag', ''], ['nacht', '-nacht']]) for (const w of [1254, 640]) list.push([`insel-${tone}-${w}.webp`, `img/insel-heute${part}-${w}.webp`, 'image/webp']);
  return list;
};
/** The build gives the fonts hashed names (assets/inter-latin-400-normal-C38fXH4l.woff2): found by pattern at start, served under a fixed address. */
const FONTS = [['fraunces-600.woff2', /^fraunces-latin-600-normal-[\w-]+\.woff2$/], ['inter-400.woff2', /^inter-latin-400-normal-[\w-]+\.woff2$/], ['inter-600.woff2', /^inter-latin-600-normal-[\w-]+\.woff2$/], ['caveat-600.woff2', /^caveat-latin-600-normal-[\w-]+\.woff2$/]];

// ---------------------------------------------------------------- stylesheet
const face = (family, weight, url) => `@font-face{font-family:'${family}';font-weight:${weight};font-style:normal;font-display:swap;src:url(${url}) format('woff2')}`;
// icons of the message box and the back arrow, as masks so they take the colour of the text (the CSP allows data: for pictures)
const mask = (svgBody) => `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="#000" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${svgBody}</svg>`)}")`;
const MASK_WARN = mask('<circle cx="12" cy="12" r="9"/><path d="M12 8v5"/><path d="M12 16.5v.01"/>');
const MASK_OK = mask('<circle cx="12" cy="12" r="9"/><path d="M8 12.5l2.8 2.8L16 9.8"/>');
const MASK_BACK = mask('<path d="M15 6l-6 6 6 6"/>');

const css = (fontUrl) => oneLine(`
${fontUrl('fraunces-600.woff2') ? face('Fraunces', 600, fontUrl('fraunces-600.woff2')) : ''}
${fontUrl('inter-400.woff2') ? face('Inter', 400, fontUrl('inter-400.woff2')) : ''}
${fontUrl('inter-600.woff2') ? face('Inter', 600, fontUrl('inter-600.woff2')) : ''}
${fontUrl('caveat-600.woff2') ? face('Caveat', 600, fontUrl('caveat-600.woff2')) : ''}
*{box-sizing:border-box}
[hidden]{display:none!important}
:root{color-scheme:light dark;
--tinte:#17272e;--leise:#35474e;--glas:rgba(255,255,255,.5);--glas-rand:rgba(255,255,255,.82);--glas-filter:blur(16px) saturate(1.7) contrast(.75) brightness(1.2);--glas-kante:inset 0 1.5px 1px #fff,inset 1.5px 0 1px rgba(255,255,255,.77),inset -1.5px -1.5px 2px rgba(95,169,188,.7),inset 0 -14px 18px -13px rgba(189,239,255,.85),inset 0 10px 14px -11px rgba(255,255,255,.85);--feld:rgba(255,255,255,.70);--feld-rand:rgba(23,39,46,.60);--platz:#4f6067;
--haupt-a:#2c6f7c;--haupt-b:#1e5560;--haupt-text:#fff;--haupt-rand:rgba(255,255,255,.28);--wartet-a:#437d89;--wartet-b:#3a707b;
--schatten:rgba(24,52,66,.22);--schleier:linear-gradient(180deg,rgba(255,255,255,0) 40%,rgba(255,255,255,.18) 100%);
--rot:#8f271d;--rot-grund:rgba(255,238,234,.92);--rot-rand:rgba(155,45,34,.40);--gut:#1c5236;--gut-grund:rgba(234,247,238,.92);--gut-rand:rgba(28,82,54,.38);
--ring:#1e5560;--tafel:#3a2a1a;--fuss:#101d23;
--grund:linear-gradient(180deg,#8fb9e0 0%,#cfe0ef 45%,#f3f6f9 78%,#fff 100%)}
@media (prefers-color-scheme:dark){:root{
--tinte:#eef4f6;--leise:#c6d2d7;--glas:rgba(10,24,32,.62);--glas-rand:rgba(255,255,255,.16);--glas-filter:blur(22px);--glas-kante:inset 0 0 0 0 transparent;--feld:rgba(255,255,255,.09);--feld-rand:rgba(255,255,255,.44);--platz:#c6d1d6;
--haupt-a:rgba(244,186,104,.34);--haupt-b:rgba(226,150,60,.26);--haupt-text:#ffe9c4;--haupt-rand:rgba(246,196,120,.62);--wartet-a:rgba(244,186,104,.20);--wartet-b:rgba(226,150,60,.14);
--schatten:rgba(0,0,0,.45);--schleier:linear-gradient(180deg,rgba(6,14,22,.10) 0%,rgba(6,14,22,.34) 100%);
--rot:#ffd3cb;--rot-grund:rgba(104,26,19,.74);--rot-rand:rgba(255,160,146,.50);--gut:#cdeed8;--gut-grund:rgba(20,70,44,.74);--gut-rand:rgba(150,220,180,.48);
--ring:#f4ba68;--tafel:#3a2a1a;--fuss:#e8eef1;
--grund:linear-gradient(180deg,#070d18 0%,#0e1a2e 55%,#1a2a44 100%)}}
html{min-height:100%;background:var(--grund) no-repeat fixed;-webkit-text-size-adjust:100%;text-size-adjust:100%}
body{margin:0;min-height:100vh;min-height:100svh;color:var(--tinte);font:400 16px/1.45 'Inter',system-ui,-apple-system,'Segoe UI',Roboto,sans-serif}
.himmel,.schleier{position:fixed;left:0;top:0;width:100%;height:100%}
.himmel{object-fit:cover;object-position:50% 38%}
.schleier{background:var(--schleier)}
.buehne{position:relative;display:flex;flex-direction:column;align-items:center;gap:14px;min-height:100vh;min-height:100svh;padding:max(26px,env(safe-area-inset-top)) max(16px,env(safe-area-inset-right)) max(16px,env(safe-area-inset-bottom)) max(16px,env(safe-area-inset-left))}
.insel{position:relative;flex:none;width:min(68vw,420px,(100vh - 640px)*1.5);width:min(68vw,420px,(100svh - 640px)*1.5);container-type:inline-size}
.insel--fort{visibility:hidden}
.insel__bild{display:block;width:100%;height:auto;aspect-ratio:1254/834}
.insel__tafel{position:absolute;left:38.96%;top:69.9%;width:21.88%;height:9.03%;display:flex;align-items:center;justify-content:center;white-space:nowrap;font-family:'Fraunces',Georgia,'Times New Roman',serif;font-weight:600;font-size:1.3vw;font-size:3.2cqw;color:var(--tafel)}
.karte{position:relative;flex:none;display:flex;flex-direction:column;--luft:10px;gap:var(--luft);width:100%;max-width:460px;margin:auto 0;padding:20px 20px 10px;border-radius:26px;background:var(--glas);border:1px solid var(--glas-rand);box-shadow:var(--glas-kante),0 22px 60px var(--schatten);-webkit-backdrop-filter:var(--glas-filter);backdrop-filter:var(--glas-filter)}
.marke{display:flex;align-items:center;gap:12px}
.marke__bild{width:52px;height:52px;border-radius:15px;flex:none}
.marke__text{display:flex;flex-direction:column;gap:2px;min-width:0}
.marke__name{font-family:'Fraunces',Georgia,'Times New Roman',serif;font-weight:600;font-size:24px;line-height:1.1;letter-spacing:-.01em}
.marke__zeile{font-size:12px;font-weight:600;letter-spacing:.14em;color:var(--leise)}
.gruss{margin:2px 0 0;font-family:'Caveat',Georgia,'Times New Roman',serif;font-weight:600;font-size:34px;line-height:36px;height:36px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:var(--tinte)}
.wort{display:grid;align-items:center;min-height:84px}
.wort>*{grid-area:1/1;min-width:0}
.lead{margin:0;font-size:15px;line-height:22px;color:var(--leise);text-wrap:pretty}
.wort--hat .lead{visibility:hidden}
.meldung{display:flex;align-items:flex-start;gap:10px;margin:0;padding:11px 14px;border-radius:15px;border:1px solid;font-size:14px;line-height:20px}
.meldung:empty{display:none}
.meldung::before{content:'';flex:none;width:18px;height:18px;margin-top:1px;background:currentColor;-webkit-mask:${MASK_WARN} center/contain no-repeat;mask:${MASK_WARN} center/contain no-repeat}
.meldung--fehler{color:var(--rot);background:var(--rot-grund);border-color:var(--rot-rand)}
.meldung--gut{color:var(--gut);background:var(--gut-grund);border-color:var(--gut-rand)}
.meldung--gut::before{-webkit-mask-image:${MASK_OK};mask-image:${MASK_OK}}
/* shown only when the script has not started after four seconds (blocked, lost, or switched off): it removes this element first thing */
.spaet{visibility:hidden;animation:spaet 0s linear 4s forwards}
.spaet~.lead{animation:fort 0s linear 4s forwards}
@keyframes spaet{to{visibility:visible}}
@keyframes fort{to{visibility:hidden}}
form{display:flex;flex-direction:column;gap:var(--luft);margin:0}
.feld{display:flex;flex-direction:column;gap:6px;order:1}
.feld label{align-self:flex-start;overflow-wrap:anywhere;font-size:14px;font-weight:600;line-height:20px}
.feld__kasten{position:relative;display:flex}
.feld input{flex:1;min-width:0;width:100%;height:52px;margin:0;padding:0 16px;border-radius:15px;border:1px solid var(--feld-rand);background:var(--feld);box-shadow:inset 0 2px 5px rgba(20,40,50,.08);color:var(--tinte);font:inherit;font-size:16px;line-height:1.2;-webkit-appearance:none;appearance:none}
.feld input::placeholder{color:var(--platz);opacity:1}
#p{padding-right:54px}
.auge{position:absolute;right:4px;top:4px;display:flex;align-items:center;justify-content:center;width:44px;height:44px;padding:0;border:0;border-radius:50%;background:none;color:var(--leise);cursor:pointer}
.auge__strich{display:none}
.auge[aria-pressed=true]{color:var(--tinte)}
.auge[aria-pressed=true] .auge__strich{display:inline}
.feld__hilfe{font-size:13px;line-height:18px;color:var(--leise)}
#lp{order:2}
.knopf{order:3;display:flex;align-items:center;justify-content:center;height:54px;margin:6px 0 0;padding:0 18px;border-radius:999px;border:1px solid var(--haupt-rand);background:linear-gradient(180deg,var(--haupt-a),var(--haupt-b));box-shadow:0 10px 24px var(--schatten),inset 0 1px 0 rgba(255,255,255,.30);color:var(--haupt-text);font:inherit;font-weight:600;cursor:pointer;-webkit-appearance:none;appearance:none}
.knopf[aria-disabled=true]{background:linear-gradient(180deg,var(--wartet-a),var(--wartet-b));box-shadow:inset 0 1px 0 rgba(255,255,255,.22);cursor:default}
.leise{order:4;display:flex;justify-content:center;gap:4px 12px}
.leise__knopf{display:flex;align-items:center;gap:6px;min-height:44px;padding:0 14px;border:0;border-radius:999px;background:none;color:var(--leise);font:inherit;font-size:15px;font-weight:600;cursor:pointer}
/* one frame for all four modes: the field a mode does not need keeps its room at the end of the card, so neither the card nor
   anything around it moves; in "new password" and "code" the hint under the field takes 24px of that room. The field for the
   code is only there in its own mode, where it takes the place of the address. */
.modus-weg #lp,.modus-neu #le,.modus-code #lp{order:9;visibility:hidden}
.modus-neu #le,.modus-code #lp{margin-top:-24px}
#lc,.modus-code #le{display:none}
.modus-code #lc{display:flex}
#c{letter-spacing:.18em;font-variant-numeric:tabular-nums}
#c::placeholder{letter-spacing:.18em}
body:not(.modus-an) #n{display:none}
.modus-weg .leise__knopf::before,.modus-neu .leise__knopf::before,.modus-code .leise__knopf::before{content:'';width:18px;height:18px;background:currentColor;-webkit-mask:${MASK_BACK} center/contain no-repeat;mask:${MASK_BACK} center/contain no-repeat}
.fuss{flex:none;margin:0;max-width:460px;text-align:center;font-size:12px;font-weight:600;line-height:17px;letter-spacing:.02em;color:var(--fuss);text-wrap:balance}
.sr{position:absolute;width:1px;height:1px;margin:-1px;padding:0;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap;border:0}
:focus{outline:none}
:focus-visible{outline:2px solid var(--ring);outline-offset:2px}
.feld input:focus-visible{border-color:var(--ring)}
@media (hover:hover){.leise__knopf:hover,.auge:hover{color:var(--tinte)}.knopf:not([aria-disabled=true]):hover{filter:brightness(1.07)}}
.knopf:not([aria-disabled=true]):active{filter:brightness(.94)}
/* the short-outage page uses the same card with two sentences */
.karte--kurz{margin:auto 0;padding-bottom:22px}
.karte--kurz .lead{color:var(--tinte)}
@media (max-height:730px){.insel{display:none}}
/* the narrowest phones: the sentences keep the width they have at 360px */
@media (max-width:399px){.modus-an .leise{justify-content:space-between}.modus-an .leise__knopf{padding:0 4px;font-size:14px}}
@media (max-width:340px){.karte{padding-left:14px;padding-right:14px}.marke__zeile{letter-spacing:.1em}.meldung{padding-left:12px;padding-right:12px}.meldung::before{display:none}}
@media (min-width:600px){.wort{min-height:66px}.karte{--luft:16px;padding:36px 36px 28px;border-radius:30px}.gruss{margin-top:6px;font-size:40px;line-height:42px;height:42px}.karte--kurz{padding-bottom:36px}}
@media (min-width:940px) and (min-height:660px){
.buehne{display:grid;grid-template-columns:460px minmax(0,860px);grid-template-rows:1fr auto;column-gap:clamp(40px,11vw,210px);row-gap:12px;justify-content:center;align-items:center;padding:28px 48px 26px}
.insel{display:block;grid-column:2;grid-row:1;width:100%;max-width:min(45vw,(100vh - 140px)*1.5)}
.karte{grid-column:1;grid-row:1;margin:0}
.fuss{grid-column:1;grid-row:2;text-align:left}
.buehne--kurz{grid-template-columns:460px}
}
`);

// ---------------------------------------------------------------- page
const EYE = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/><path class="auge__strich" d="M4 4l16 16"/></svg>';
// withMark false: the short-outage page. The icon is one of the app's files and waits for the session lookup, which is just what fails then.
const brand = (withMark) => `<div class="marke">${withMark ? '<img class="marke__bild" src="/icons/icon-192.png" alt="" width="52" height="52">' : ''}<div class="marke__text"><span class="marke__name">3Druckwerkbank</span><span class="marke__zeile">IDEEN. MACHEN. ERLEBEN.</span></div></div>`;
const head = (title, cssUrl, extra = '') => `<!doctype html><html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"><meta name="robots" content="noindex, nofollow"><meta name="color-scheme" content="light dark"><meta name="theme-color" media="(prefers-color-scheme: light)" content="#cfe0ef"><meta name="theme-color" media="(prefers-color-scheme: dark)" content="#0b1220">${extra}<title>${title}</title><link rel="icon" type="image/png" href="/icons/favicon-32.png"><link rel="apple-touch-icon" href="/icons/apple-touch-icon.png"><link rel="stylesheet" href="${cssUrl}"></head>`;
/** Sky of the season: night for a dark system, AVIF where the browser can. A file that is missing is left out, the gradient of the page stays. */
const sky = (url, season) => {
  const day = url(`himmel-${season}-tag.webp`); const night = url(`himmel-${season}-nacht.webp`); if (!day) return '';
  const src = (name, media) => { const u = url(name); return u ? `<source${media ? ' media="(prefers-color-scheme: dark)"' : ''} type="image/avif" srcset="${u}">` : ''; };
  return `<picture>${night ? src(`himmel-${season}-nacht.avif`, true) + `<source media="(prefers-color-scheme: dark)" srcset="${night}">` : ''}${src(`himmel-${season}-tag.avif`, false)}<img class="himmel" src="${day}" alt="" width="1672" height="941"></picture>`;
};
const island = (url) => {
  const set = (tone) => { const big = url(`insel-${tone}-1254.webp`); const small = url(`insel-${tone}-640.webp`); return big && small ? `${small} 640w, ${big} 1254w` : big ? `${big} 1254w` : ''; };
  const day = set('tag'); const night = set('nacht'); if (!day) return '';
  // sizes: the widths the stylesheet gives the island (a column of at most 45vw beside the card, 68vw above it)
  const sizes = '(min-width: 940px) min(45vw, 860px), min(68vw, 420px)';
  return `<div class="insel" id="i" aria-hidden="true"><picture>${night ? `<source media="(prefers-color-scheme: dark)" srcset="${night}" sizes="${sizes}">` : ''}<img class="insel__bild" src="${url('insel-tag-1254.webp')}" srcset="${day}" sizes="${sizes}" alt="" width="1254" height="834"></picture><span class="insel__tafel">Willkommen</span></div>`;
};
const html = (url, season, cssUrl, jsUrl) => `${head('3Druckwerkbank – Anmelden', cssUrl)}<body class="modus-an">${sky(url, season)}<div class="schleier"></div><div class="buehne">${island(url)}<main class="karte" id="k">${brand(true)}<h1 class="gruss" id="g">Willkommen zurück</h1><div class="wort" id="w"><p class="meldung meldung--fehler spaet" id="s">Die Anmeldung ist noch nicht bereit. Lade die Seite bitte neu. Sie braucht JavaScript.</p><p class="lead" id="t">Diese Werkstatt ist privat. Melde dich mit deinem Konto an.</p><p class="meldung" id="m" role="alert"></p></div>`
  // method and action: should the script ever not hold the form back, the browser posts to "/" (answered with a redirect to the
  // page) and never builds an address with the password in it. The button starts disabled, so Enter does nothing before the script runs.
  + `<form id="f" method="post" action="/" autocomplete="on"><div class="feld" id="le"><label for="e">E-Mail</label><div class="feld__kasten"><input id="e" type="email" name="email" autocomplete="username" inputmode="email" autocapitalize="none" autocorrect="off" spellcheck="false" enterkeyhint="next" placeholder="du@beispiel.at" maxlength="190" required></div></div><div class="feld" id="lc"><label for="c">Code</label><div class="feld__kasten"><input id="c" type="text" name="code" autocomplete="one-time-code" inputmode="numeric" autocapitalize="none" autocorrect="off" spellcheck="false" enterkeyhint="go" placeholder="123456" maxlength="20" aria-describedby="ch" disabled></div><span class="feld__hilfe" id="ch">Oder ein Wiederherstellungscode.</span></div><div class="feld" id="lp"><label for="p" id="lpt">Passwort</label><div class="feld__kasten"><input id="p" type="password" name="password" autocomplete="current-password" enterkeyhint="go" placeholder="Passwort" aria-describedby="h" required><button type="button" class="auge" id="a" aria-pressed="false" aria-label="Passwort anzeigen">${EYE}</button></div><span class="feld__hilfe" id="h" hidden>Mindestens 8 Zeichen.</span></div><button type="submit" class="knopf" id="b" disabled>Anmelden</button><div class="leise"><button type="button" class="leise__knopf" id="v">Passwort vergessen?</button><button type="button" class="leise__knopf" id="n">Erstes Mal hier?</button></div></form><p class="sr" id="l" role="status"></p></main><p class="fuss">Privater Zugang. Nur freigegebene Adressen kommen hinein.</p></div><script src="${jsUrl}" defer></script></body></html>`;
/**
 * Shown instead of the app while the session cannot be looked up; asks again by itself (stylesheet and script are served without that
 * lookup). The refresh of the browser is only for one without scripts: with a hash in the address, as every page inside the app
 * has, it is a jump within the page and asks nobody (see `pause`).
 */
const pauseHtml = (url, season, cssUrl, waitUrl, retry, title, lead) => `${head(`3Druckwerkbank – ${title}`, cssUrl, `<noscript><meta http-equiv="refresh" content="${esc(retry)}"></noscript><script src="${waitUrl}" data-s="${esc(retry)}" defer></script>`)}<body>${sky(url, season)}<div class="schleier"></div><div class="buehne buehne--kurz"><main class="karte karte--kurz">${brand(false)}<div role="status"><h1 class="gruss">${title}</h1><p class="lead">${lead}</p></div></main></div></body></html>`;
const awayHtml = (url, season, cssUrl, waitUrl, retry) => pauseHtml(url, season, cssUrl, waitUrl, retry, 'Kurze Störung', 'Die Seite versucht es gleich von selbst noch einmal.');
/** ... and while the tables are brought up to a new program (server/index.js, `tables`): nothing is broken, so it does not say so. */
const buildingHtml = (url, season, cssUrl, waitUrl) => pauseHtml(url, season, cssUrl, waitUrl, 5, 'Wir bauen kurz um', 'Gleich geht es weiter. Die Seite öffnet sich von selbst.');
/** ... and when that takes minutes: "in a moment" is no longer true, and nobody would tell the operator. (Without the contact line of the operator: this page also comes to a made-up cookie.) */
const stuckHtml = (url, season, cssUrl, waitUrl) => pauseHtml(url, season, cssUrl, waitUrl, 15, 'Das dauert länger', 'Der Umbau braucht mehr Zeit als gedacht. Sag bitte dem Betreiber der Seite Bescheid. Sobald es weitergeht, öffnet sich die Seite von selbst.');
/** ... and when nobody can be told apart until the operator repairs something (no readable address on the list of the private site, no configuration): nothing is rebuilt and nothing is "in a moment", so it says neither. */
const closedHtml = (url, season, cssUrl, waitUrl) => pauseHtml(url, season, cssUrl, waitUrl, 15, 'Gerade geschlossen', 'Im Moment kommt niemand hinein. Sag bitte dem Betreiber der Seite Bescheid. Sobald die Seite wieder offen ist, öffnet sie sich von selbst.');

// ---------------------------------------------------------------- script of the page (runs in the browser, sent as text)
/* eslint-disable no-undef */
/**
 * The pages that wait: asks for the same address again and again. Still 503: only the words are exchanged when they are others, without
 * a flicker. Anything else: loads the address anew, hash included. No answer at all (the server is starting): asks again, where a plain
 * reload would end at the browser's own error page.
 */
function pause() {
  const s = Math.max(1, Number(document.currentScript.dataset.s) || 5) * 1000;
  const ask = () => fetch(location.pathname + location.search, { cache: 'no-store', headers: { Accept: 'text/html' } }).then((r) => {
    if (r.status < 500) { location.reload(); return; }
    return r.text().then((t) => {
      const d = new DOMParser().parseFromString(t, 'text/html'); const now = document.querySelector('[role=status]'), next = d.querySelector('.karte--kurz [role=status]');
      if (now && next && now.innerHTML !== next.innerHTML) { now.replaceChildren(...next.childNodes); document.title = d.title; }
    });
  }).catch(() => { /* no answer: asked again */ }).then(() => { setTimeout(ask, s); });
  setTimeout(ask, s);
  window.addEventListener('online', () => location.reload());
}
function page() {
  const $ = (i) => document.getElementById(i);
  const f = $('f'), m = $('m'), b = $('b'), e = $('e'), p = $('p'), v = $('v'), first = $('n'), t = $('t'), g = $('g'), a = $('a'), h = $('h'), w = $('w'), lpt = $('lpt'), live = $('l'), c = $('c');
  const late = $('s'); if (late) late.remove();
  f.noValidate = true; // the browser's own bubbles speak the browser's language and cannot say what the server wants
  const MAIL = '3druckwerkbank:tor-mail', PRE = '#/konto/reset/', INV = '#/einladung/';
  const T = {
    an: { g: 'Willkommen zurück', t: 'Diese Werkstatt ist privat. Melde dich mit deinem Konto an.', b: 'Anmelden', busy: 'Wird angemeldet …', v: 'Passwort vergessen?', title: 'Anmelden' },
    weg: { g: 'Passwort vergessen', t: 'Gib deine E-Mail-Adresse an. Gibt es dazu ein Konto, bekommst du einen Link für ein neues Passwort.', b: 'Link schicken', busy: 'Wird gesendet …', v: 'Zurück zum Anmelden', title: 'Passwort vergessen' },
    // a listed person without an account yet. Same address of the server and same answer as "weg": which of the two mails goes out is only seen in the mailbox.
    erst: { g: 'Willkommen', t: 'Ist deine Adresse hier freigegeben, bekommst du einen Link und wählst dein Passwort.', b: 'Link schicken', busy: 'Wird gesendet …', v: 'Zurück zum Anmelden', title: 'Erstes Mal hier' },
    neu: { g: 'Neues Passwort', t: 'Wähle ein neues Passwort für dein Konto. Danach bist du angemeldet.', b: 'Passwort speichern', busy: 'Wird gespeichert …', v: 'Zurück zum Anmelden', title: 'Neues Passwort' },
    // the password was right, and the account has the second step (server/zugang.js): nobody sees this mode before that
    code: { g: 'Noch der Code', t: 'Öffne deine Authenticator-App und gib den Code ein, der dort für 3Druckwerkbank steht.', b: 'Anmelden', busy: 'Wird angemeldet …', v: 'Zurück zum Anmelden', title: 'Code eingeben' },
  };
  /** The two modes that ask for a mail. */
  const asks = () => mode === 'weg' || mode === 'erst';
  const OPENING = 'Die Werkstatt öffnet sich …';
  const LINK_DEAD = 'Der Link ist abgelaufen oder wurde schon benutzt.';
  const LINK_CUT = 'Der Link ist unvollständig.';
  // "gerade", not "nicht eingerichtet": the server also says so for a moment after each start and for half an hour after one failed check
  const NO_MAIL = 'Dieser Server kann gerade keine E-Mails senden. Bitte wende dich an den Betreiber.';
  let mode = 'an', tok = '', busy = false, done = false, wem = '', pause = 0, noMail = false, link = '', mailAsk = 0, ticket = '', read = 0, invite = '';
  /** The link of the invitation the person came with: from the address, or carried along by the link for a password. */
  const invited = () => invite || (location.hash.indexOf(INV) === 0 ? location.hash.slice(INV.length) : '');
  const fine = () => { try { return matchMedia('(pointer:fine)').matches; } catch (_) { return false; } };
  const say = (kind, text) => { m.className = 'meldung meldung--' + kind; m.textContent = text; w.classList.add('wort--hat'); };
  const hush = () => { link = ''; m.textContent = ''; m.className = 'meldung'; w.classList.remove('wort--hat'); };
  /** A link that does not work brought the person to "weg". A new one is only offered while the server can send it. */
  const linkSay = (s) => { link = s; say('fehler', s + (noMail ? ' ' + NO_MAIL : ' Fordere hier einen neuen an.')); };
  // aria-disabled, not disabled: a disabled button loses the focus to the page, and the next Tab would start at the top
  const lock = (on) => { b.setAttribute('aria-disabled', on ? 'true' : 'false'); f.setAttribute('aria-busy', busy ? 'true' : 'false'); };
  const peek = (on) => { p.type = on ? 'text' : 'password'; a.setAttribute('aria-pressed', on ? 'true' : 'false'); };
  const cleanHash = () => { try { history.replaceState(null, '', location.pathname + location.search); } catch (_) { /* stays */ } };
  function show(focus) {
    const x = T[mode];
    document.body.className = 'modus-' + (mode === 'erst' ? 'weg' : mode);
    g.textContent = x.g; b.textContent = x.b; v.textContent = x.v;
    t.textContent = mode === 'an' && invited() ? 'Du wurdest in eine Werkstatt eingeladen. Melde dich an, dann geht es weiter.' : x.t;
    document.title = '3Druckwerkbank – ' + x.title;
    lpt.textContent = mode === 'neu' ? (wem || 'Neues Passwort') : 'Passwort';
    p.setAttribute('aria-label', mode === 'neu' ? 'Neues Passwort' : 'Passwort');
    p.setAttribute('autocomplete', mode === 'neu' ? 'new-password' : 'current-password');
    p.placeholder = mode === 'neu' ? 'mindestens 8 Zeichen' : 'Passwort';
    h.hidden = mode !== 'neu';
    // a field that is not shown must not be reachable or filled by a password manager
    e.disabled = mode === 'neu' || mode === 'code'; p.disabled = asks() || mode === 'code'; a.disabled = p.disabled; c.disabled = mode !== 'code';
    e.setAttribute('enterkeyhint', mode === 'an' ? 'next' : 'send');
    peek(false); lock(busy || pause > 0 || (asks() && noMail));
    if (focus) (mode === 'code' ? c : mode === 'neu' ? p : asks() ? e : e.value ? p : e).focus();
  }
  const go = (to, focus) => { if (mode === 'neu' && to !== 'neu') { tok = ''; p.value = ''; cleanHash(); } c.value = ''; if (to !== 'code') ticket = ''; mode = to; hush(); show(focus); if (asks()) askMail(); };
  function send(url, body, headers) {
    const head = Object.assign({ 'Content-Type': 'application/json' }, headers || {});
    return fetch(url, { method: 'POST', credentials: 'same-origin', cache: 'no-store', headers: head, body: JSON.stringify(body || {}) })
      .then((r) => r.json().catch(() => ({})).then((j) => ({ status: r.status, ok: r.ok && j.ok === true, j: j, wait: Number(r.headers.get('Retry-After')) || 0 })))
      .catch(() => ({ status: 0, ok: false, j: {}, wait: 0 }));
  }
  /** App codes are used up for the day; a recovery code is taken all the same, so the button must not rest. */
  const dayFull = (r, was) => r.status === 429 && was === 'code' && r.wait > 3600;
  /** One plain sentence per kind of failure; the server's own wording is not shown (it is written for the app's panels). */
  function why(r, was) {
    if (r.status === 0) return 'Keine Verbindung. Prüfe das Netz und versuche es noch einmal.';
    if (was === 'code' && r.status === 401) return 'Der Code stimmt nicht oder wurde schon benutzt. Nimm den nächsten.';
    if (r.status === 401) return 'E-Mail oder Passwort stimmen nicht.';
    if (r.status === 403) return 'Diese Adresse ist für diese Werkstatt nicht freigegeben.';
    if (dayFull(r, was)) return 'Für heute sind zu viele falsche Codes eingegeben worden. Nimm bitte einen Wiederherstellungscode.';
    if (r.status === 429) { const min = Math.ceil(r.wait / 60); return r.wait > 0 ? 'Zu viele Versuche. Bitte warte ' + (min <= 1 ? 'eine Minute' : min + ' Minuten') + '.' : 'Zu viele Versuche. In etwa einer Viertelstunde geht es wieder.'; }
    if (r.status === 502 || r.status === 503 || r.status === 504) return 'Kurze Störung. Bitte gleich noch einmal versuchen.';
    if (r.status === 400 && was === 'an') return 'Bitte prüfe E-Mail und Passwort.';
    return 'Das hat gerade nicht geklappt. Bitte gleich noch einmal versuchen.';
  }
  /** After "too many tries" the button rests for a minute, so impatient taps do not lengthen the wait. */
  function rest() { pause = Date.now() + 60000; lock(true); setTimeout(() => { pause = 0; if (!busy && !done) lock(asks() && noMail); }, 60000); }
  /** "weg" and "erst" while the server cannot send mail: the button is locked and the reason stands beside it (a dead button without a word looks broken). */
  function mailLock() {
    if (!asks() || !noMail || busy || done) return false;
    lock(true); say('fehler', (link ? link + ' ' : '') + NO_MAIL); return true;
  }
  /** Only the server knows whether it can send mail. If it says it cannot, do not promise a link. Every answer counts, also the one that takes the lock back. */
  function askMail() {
    const mine = ++mailAsk;
    mailLock(); // what was learnt last stands until the new answer is in, and stays when none comes
    fetch('/api/health', { credentials: 'same-origin', cache: 'no-store' }).then((r) => r.json()).then((j) => {
      if (mine !== mailAsk || !j || typeof j.mail !== 'boolean') return; // an older question answered late must not undo the newer answer
      const was = noMail; noMail = !j.mail;
      if (!asks() || busy || done || mailLock() || !was) return;
      // mail is back: take away only the sentence that was put there for this reason
      if (link) linkSay(link); else if (m.textContent === NO_MAIL) hush();
      lock(pause > 0);
    }).catch(() => { /* no answer: what was learnt last stands */ });
  }
  /** The first files of the app are fetched while the sentence still stands, so the reload paints from the browser's store and not onto an empty page. At most four seconds. */
  function enter() {
    done = true; busy = false; lock(true); b.textContent = OPENING; live.textContent = OPENING;
    if (invite) try { history.replaceState(null, '', location.pathname + location.search + INV + invite); } catch (_) { /* the mail still has it */ }
    try { localStorage.setItem('3druckwerkbank:bereich', 'echt'); } catch (_) { /* private window */ }
    try { sessionStorage.removeItem(MAIL); } catch (_) { /* nothing kept */ }
    let left = false; const leave = () => { if (left) return; left = true; location.reload(); };
    setTimeout(leave, 4000);
    fetch('/', { credentials: 'same-origin', cache: 'no-store' }).then((r) => r.text()).then((doc) => {
      const found = doc.match(/(?:src|href)="\/assets\/[^"]+\.(?:js|css)"/g) || [];
      return Promise.all(found.slice(0, 12).map((x) => fetch(x.slice(x.indexOf('"') + 1, -1), { credentials: 'same-origin' }).then((r) => r.blob()).catch(() => null)));
    }).catch(() => null).then(leave);
  }
  /** Signed in with a recovery code and hardly any are left: only here is there room to say it before the app opens, so it takes one more press (not the second half of a double click: the button stands where „Anmelden“ stood). */
  function fewCodes(left) {
    done = true; read = Date.now(); busy = false; c.value = ''; c.disabled = true; v.style.visibility = $('lc').style.visibility = 'hidden'; g.textContent = 'Du bist angemeldet'; lock(false); b.textContent = 'Weiter zur Werkstatt';
    say('gut', (left === 0 ? 'Kein Wiederherstellungscode mehr übrig.' : left === 1 ? 'Noch ein Wiederherstellungscode übrig.' : 'Noch ' + left + ' Wiederherstellungscodes übrig.') + ' Neue bekommst du im Konto.'); // (short: three lines on a small phone, the card keeps its size)
    b.focus();
  }
  function check() {
    const mail = e.value.trim(), pw = p.value;
    if (mode === 'code') return /^(\d{6}|\d{12})$/.test(c.value.replace(/[\s-]/g, '')) ? null : [c, 'Der Code hat 6 Ziffern, ein Wiederherstellungscode 12.'];
    if (mode !== 'neu' && !mail) return [e, 'Gib deine E-Mail-Adresse ein.'];
    if (mode !== 'neu' && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(mail)) return [e, 'Diese E-Mail-Adresse ist unvollständig.'];
    if (mode === 'an' && !pw) return [p, 'Gib dein Passwort ein.'];
    if (mode === 'neu' && pw.length < 8) return [p, 'Das Passwort braucht mindestens 8 Zeichen.'];
    if (mode === 'neu' && new Blob([pw]).size > 72) return [p, 'Das Passwort ist zu lang. Höchstens 72 Zeichen.'];
    return null;
  }
  f.addEventListener('submit', (ev) => {
    ev.preventDefault();
    if (read) { if (Date.now() - read > 800) { read = 0; enter(); } return; }
    if (busy || done || pause > Date.now()) return;
    if (mailLock()) return; // says why once more instead of doing nothing
    const bad = check(); if (bad) { say('fehler', bad[1]); bad[0].focus(); return; }
    const was = mode; hush(); peek(false); busy = true; lock(true); b.textContent = T[was].busy;
    const mail = e.value.trim();
    (was === 'code' ? send('/api/auth/second', { ticket: ticket, code: c.value }) : was === 'an' ? send('/api/auth/login', { email: mail, password: p.value }) : was === 'weg' || was === 'erst' ? send('/api/auth/reset-request', invited() ? { email: mail, invite: invited() } : { email: mail }) : send('/api/auth/reset', { token: tok, password: p.value })).then((r) => {
      busy = false;
      // the answer about mail may have come while this request was on its way: then the server sent nothing, and the page must not say it did
      if (r.ok && (was === 'weg' || was === 'erst')) { b.textContent = T[was].b; if (!mailLock()) { lock(false); say('gut', (was === 'weg' ? 'Gibt es das Konto' : 'Ist die Adresse freigegeben') + ', ist eine E-Mail unterwegs. Der Link gilt eine Stunde.'); } return; }
      if (r.ok) { if (was === 'neu') cleanHash(); if (typeof r.j.codesLeft === 'number' && r.j.codesLeft <= 2) fewCodes(r.j.codesLeft); else enter(); return; }
      if (mode !== was) return; // the person went on meanwhile
      // right so far, and the account asks for a code: the password leaves the form, the ticket takes its place (five minutes, only in memory)
      if (r.j.kind === 'second' && r.j.ticket) { p.value = ''; go('code', true); ticket = r.j.ticket; if (was === 'neu') say('gut', 'Dein neues Passwort gilt. Gib jetzt noch den Code aus deiner Authenticator-App ein.'); return; }
      if (was === 'code' && r.j.kind === 'ticket') { go('an', true); say('fehler', 'Das hat zu lange gedauert. Gib dein Passwort bitte noch einmal ein.'); return; }
      b.textContent = T[was].b; lock(false);
      if (was === 'neu' && r.status === 400 && /Link/.test(String(r.j.error || ''))) { go('weg', true); linkSay(LINK_DEAD); return; }
      say('fehler', was === 'neu' && r.status === 400 && r.j.error ? String(r.j.error) : why(r, was));
      if (r.status === 429 && !dayFull(r, was)) rest();
      mailLock();
      if (was === 'weg' || was === 'erst') e.focus(); else { const x = was === 'code' ? c : p; x.focus(); x.select(); }
    });
  });
  v.addEventListener('click', () => { if (busy || done) return; go(mode === 'an' ? 'weg' : 'an', true); });
  first.addEventListener('click', () => { if (!busy && !done) go('erst', true); });
  a.addEventListener('click', () => { peek(p.type === 'password'); });
  e.addEventListener('keydown', (ev) => { if (ev.key === 'Enter' && mode === 'an' && !p.value) { ev.preventDefault(); p.focus(); } }); // "next" on the phone keyboard

  // ---- how the person got here
  // The app leaves one word in the address before it reloads into this page. The address is the only way: by then it has
  // emptied its storage and switched writing off. "#abgemeldet": signed out here by hand. "#sitzung": the session ended
  // without that (ended on another device, a new password, run out), and the app removed the workshop all the same.
  const ENDED = 'Deine Anmeldung wurde beendet. Die Werkstatt ist von diesem Gerät entfernt. Was noch nicht gesendet war, fehlt im Konto. Bitte melde dich wieder an.';
  let mark = '';
  if (location.hash === '#abgemeldet' || location.hash === '#sitzung') { mark = location.hash.slice(1); cleanHash(); }
  const hash = location.hash;
  if (hash.indexOf(PRE) === 0) { const way = hash.slice(PRE.length).split('/einladung/'); tok = way[0]; if (/^[a-f0-9]{64}$/.test(way[1] || '')) invite = way[1]; if (/^[a-f0-9]{64}$/.test(tok)) mode = 'neu'; else { tok = ''; mode = 'weg'; cleanHash(); } }
  try { const kept = sessionStorage.getItem(MAIL); sessionStorage.removeItem(MAIL); if (kept && !e.value) e.value = kept; } catch (_) { /* no storage */ }
  b.disabled = false; show(fine());
  if (mode === 'weg') { linkSay(LINK_CUT); askMail(); }
  else if (mode === 'neu') {
    // ask before the person types a password for a link that is dead; no answer (old server, no network) leaves the field open
    const asked = tok;
    send('/tor/link', {}, { 'X-Tor-Link': asked }).then((r) => {
      if (!r.ok || mode !== 'neu' || tok !== asked || busy || done) return;
      if (r.j.alive === false) { go('weg', fine()); linkSay(LINK_DEAD); return; }
      if (r.j.first === true) { g.textContent = 'Willkommen'; t.textContent = 'Wähle ein Passwort für dein neues Konto. Danach bist du angemeldet.'; }
      if (typeof r.j.email === 'string') { wem = lpt.textContent = 'Für ' + r.j.email; p.setAttribute('aria-label', 'Neues Passwort für ' + r.j.email); } // whose account it is: the link may have been passed on
    });
  } else if (mark === 'abgemeldet') say('gut', 'Du bist abgemeldet. Von deiner Werkstatt ist auf diesem Gerät nichts geblieben.');
  // not the green check: a change that was not sent yet is gone with the copy, and the person should read that
  else if (mark === 'sitzung') say('fehler', ENDED);
  // The session ended while no window of the app was open (a lost device, „Überall abmelden“, run out): nobody took the workshop out of
  // this browser yet. The server is asked first, and only its clear "nobody is signed in here" empties the browser: this page also shows
  // while the server is only half up, and then a change that was not sent yet must stay. Same keys as wipePrivate in src/lib/cloud.ts,
  // and the same decision (KEEP_AFTER_ENDED there: if it ever becomes true, this block goes as well). STAYS: the view settings of
  // this device, by name the ones istGrafikwahl (src/lib/geraetegrafik.ts) keeps; scripts/tor-test.mjs compares the two lists.
  const APP = '3druckwerkbank:', STAYS = /^(v1|bereich|inseln|kartenglas|schrift|inselbilder|lichtsaum|blattseite|lieblingsinsel|designprofil:.*)$/;
  let copy = false; try { copy = localStorage.getItem(APP + 'konto') !== null || localStorage.getItem(APP + 'live') !== null; } catch (_) { /* no storage */ }
  if (copy) fetch('/api/health', { cache: 'no-store', credentials: 'same-origin' }).then((r) => (r.ok ? r.json() : null)).then((h) => {
    if (!h || h.db !== true || h.configured !== true || h.user !== null) return;
    try { Object.keys(localStorage).forEach((k) => { if (k.indexOf(APP) === 0 && !STAYS.test(k.slice(APP.length))) localStorage.removeItem(k); }); } catch (_) { return; }
    // said in every case, also over a filled password field and beside a reset link: a change that was not sent is gone
    if (!mark && !done && !m.textContent) say('fehler', mode === 'an' ? ENDED : ENDED.replace(' Bitte melde dich wieder an.', ''));
  }).catch(() => { /* no answer: everything stays */ });
  window.addEventListener('hashchange', () => { if (location.hash.indexOf(PRE) === 0) location.reload(); }); // a reset link pasted into the open page
  // a picture that does not arrive: the sky falls back to the gradient, the island goes with its sign but keeps its room (the card must not jump when a picture fails late)
  const isl = $('i'); if (isl) { const pic = isl.querySelector('img'); const gone = () => { isl.classList.add('insel--fort'); }; pic.addEventListener('error', gone); if (pic.complete && !pic.naturalWidth) gone(); }
  const skyPic = document.querySelector('.himmel'); if (skyPic) { const gone = () => { skyPic.hidden = true; }; skyPic.addEventListener('error', gone); if (skyPic.complete && !skyPic.naturalWidth) gone(); }

  // ---- an installed app from before the site was closed
  // Its worker is replaced by the guard (see guard below), which asks every open window whether it already shows this page.
  // Only a window that does not answer still shows the stored app and is reloaded; this page stays, with what was typed.
  if ('serviceWorker' in navigator) {
    try {
      navigator.serviceWorker.addEventListener('message', (ev) => { if (ev.data === 'wb-tor?' && ev.ports && ev.ports[0]) ev.ports[0].postMessage('wb-tor'); });
      navigator.serviceWorker.startMessages();
      navigator.serviceWorker.getRegistration().then((r) => { if (r) r.update().catch(() => null); }).catch(() => null); // now, not when the browser gets round to it
    } catch (_) { /* no worker here */ }
  }
  // should the page be reloaded all the same, the address typed so far comes along (never the password)
  window.addEventListener('pagehide', () => { try { if (!done && e.value) sessionStorage.setItem(MAIL, e.value.slice(0, 190)); } catch (_) { /* nothing kept */ } });
}

/**
 * Guard worker: an installed app still has its old worker and its stored pages. This one takes its place, empties the stores,
 * removes itself and reloads the open windows so they reach the sign-in page. A window that already shows the sign-in page says
 * so and is left alone (a reload there wiped what the person had typed, three seconds after the page appeared).
 */
function guard() {
  self.addEventListener('install', () => { self.skipWaiting(); });
  self.addEventListener('activate', (e) => {
    const isGate = (c) => new Promise((done) => {
      try {
        const ch = new MessageChannel(); const t = setTimeout(() => done(false), 700);
        ch.port1.onmessage = (ev) => { clearTimeout(t); done(ev.data === 'wb-tor'); };
        c.postMessage('wb-tor?', [ch.port2]);
      } catch (_) { done(false); }
    });
    e.waitUntil(caches.keys().then((k) => Promise.all(k.map((n) => caches.delete(n))))
      .then(() => self.clients.matchAll({ type: 'window' }))
      .then((cs) => Promise.all(cs.map((c) => isGate(c).then((yes) => ({ c: c, yes: yes })))))
      .then((list) => self.registration.unregister().then(() => list))
      .then((list) => { list.forEach((x) => { if (!x.yes) { try { x.c.navigate(x.c.url); } catch (_) { /* window gone */ } } }); }));
  });
}
/* eslint-enable no-undef */
const text = (fn) => tight(`(${fn.toString()})();`);

// ---------------------------------------------------------------- what the server calls
/**
 * @param pub        folder of the built app (server/public)
 * @param retry      seconds after which the short-outage page asks again
 * @param linkAlive  async (req, token) => { email, first } of the account this link belongs to (first: it makes the account), null when it is dead (throws like the API when over the limit)
 * @returns away: HTML of the short-outage page; building: the same while a new program starts; stuck: when that takes minutes; closed: while the operator has to repair something; open(req, res): answers the gate's public files, with or without a session
 *          (true when answered); answer(req, res, next): everything a visitor without a session gets
 */
export function makeGate({ pub, retry = '10', linkAlive = null }) {
  const files = new Map(); // gate address below /tor/ -> { file, type, v }
  const add = (name, file, type) => { try { files.set(name, { file, type, v: short(fs.readFileSync(file)) }); } catch { /* not delivered: the page does without */ } };
  for (const [name, rel, type] of pictures()) add(name, path.join(pub, rel), type);
  let assets = []; try { assets = fs.readdirSync(path.join(pub, 'assets')); } catch { /* no build here */ }
  for (const [name, pattern] of FONTS) { const hit = assets.filter((n) => pattern.test(n)).sort()[0]; if (hit) add(name, path.join(pub, 'assets', hit), 'font/woff2'); }
  const url = (name) => { const f = files.get(name); return f ? `/tor/${name}?v=${f.v}` : ''; };
  const CSS = css(url); const JS = text(page); const SW = text(guard); const WAIT = text(pause);
  const cssUrl = `/privat.css?v=${short(CSS)}`; const jsUrl = `/privat.js?v=${short(JS)}`; const waitUrl = `/warten.js?v=${short(WAIT)}`;
  const pages = new Map(SEASONS.map((s) => [s, { gate: html(url, s, cssUrl, jsUrl), away: awayHtml(url, s, cssUrl, waitUrl, retry), building: buildingHtml(url, s, cssUrl, waitUrl), stuck: stuckHtml(url, s, cssUrl, waitUrl), closed: closedHtml(url, s, cssUrl, waitUrl) }]));
  // The same bytes for everybody: a shared store (the CDN) may keep them. With the right ?v= the address names exactly this
  // content and may be kept for good; without it the browser asks each time.
  const cache = (req, v) => (req.query.v === v ? 'public, max-age=31536000, immutable' : 'public, no-cache');
  const GATE_HEAD = { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow' };

  function open(req, res) {
    if (req.method !== 'GET' && req.method !== 'HEAD') return false;
    if (req.path === '/privat.css') { res.set({ 'Cache-Control': cache(req, cssUrl.split('=')[1]), 'X-Robots-Tag': 'noindex, nofollow' }).type('text/css').send(CSS); return true; }
    if (req.path === '/privat.js') { res.set({ 'Cache-Control': cache(req, jsUrl.split('=')[1]), 'X-Robots-Tag': 'noindex, nofollow' }).type('application/javascript').send(JS); return true; }
    if (req.path === '/warten.js') { res.set({ 'Cache-Control': cache(req, waitUrl.split('=')[1]), 'X-Robots-Tag': 'noindex, nofollow' }).type('application/javascript').send(WAIT); return true; }
    if (!req.path.startsWith('/tor/')) return false;
    const f = files.get(req.path.slice(5)); if (!f) return false;
    res.set({ 'Cache-Control': cache(req, f.v), 'X-Robots-Tag': 'noindex, nofollow' }).type(f.type);
    res.sendFile(f.file, { cacheControl: false }, (err) => { if (err && !res.headersSent) res.status(404).set('Cache-Control', 'no-store').type('text/plain').send('Nicht gefunden'); });
    return true;
  }

  function answer(req, res, next) {
    res.set(GATE_HEAD);
    if (req.method === 'POST' && req.path === '/tor/link' && linkAlive) {
      const token = String(req.get('X-Tor-Link') ?? '');
      if (!/^[a-f0-9]{64}$/.test(token)) return res.json({ ok: true, alive: false });
      return void linkAlive(req, token).then((who) => res.json({ ok: true, alive: !!who, ...(who ? { email: who.email, first: !!who.first } : {}) }), (err) => { const s = Number(err?.status); res.status(s === 429 ? 429 : 503).json({ ok: false }); });
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      // the sign-in form posted by the browser itself (the script was not there to hold it back): back to the page, nothing is read
      if (req.method === 'POST' && req.path === '/' && req.is('application/x-www-form-urlencoded')) return res.redirect(303, '/');
      return res.status(401).type('text/plain').send('Bitte anmelden.');
    }
    if (req.path === '/sw.js') return res.type('application/javascript').send(SW);
    if (ICONS.includes(req.path)) return next(); // the mark on the sign-in page (served by the static files of the app)
    if (FILE_ENDING.test(req.path)) return res.status(401).type('text/plain').send('Bitte anmelden.');
    // an address that carries a password (a form sent as a query by an old page): leave it at once, so it is not kept in the bar or the history
    if ('password' in req.query || 'email' in req.query) return res.redirect(303, '/');
    return res.type('text/html').send(pages.get(seasonOf()).gate);
  }

  return { get away() { return pages.get(seasonOf()).away; }, get building() { return pages.get(seasonOf()).building; }, get stuck() { return pages.get(seasonOf()).stuck; }, get closed() { return pages.get(seasonOf()).closed; }, open, answer, files: [...files.keys()] };
}
