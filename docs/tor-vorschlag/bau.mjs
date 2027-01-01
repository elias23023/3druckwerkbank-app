// Builds ONE self-contained HTML file with the proposal for the sign-in page ("Tor") of 29.12. in eight frames (.rahmen),
// pictures and fonts inside the file: node docs/tor-vorschlag/bau.mjs <repo> <out.html>. The built page lives in server/tor.js.
import fs from 'node:fs'; import path from 'node:path';
const [repo, out] = process.argv.slice(2);
const b64 = (p, mime) => `data:${mime};base64,${fs.readFileSync(path.join(repo, p)).toString('base64')}`;
const img = (n) => b64('public/img/' + n, 'image/webp');
const font = (pkg, file) => b64(`node_modules/@fontsource/${pkg}/files/${file}`, 'font/woff2');
const A = { tag: img('landschaft-wolken-herbst-mittag-2560.webp'), nacht: img('landschaft-wolken-herbst-nacht-2560.webp'), insel: img('insel-heute-1254.webp'), inselNacht: img('insel-heute-nacht-1254.webp'), marke: b64('public/icons/icon-192.png', 'image/png') };
const auge = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/></svg>';
const warn = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 8v5"/><path d="M12 16.5v.01"/></svg>';
const pfeil = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 6l-6 6 6 6"/></svg>';
const feld = (label, wert, platz, typ = 'text', extra = '') => `<div class="feld"><span class="feld__name">${label}</span><div class="feld__kasten${wert ? '' : ' feld__kasten--leer'}"><span class="feld__wert">${wert || platz}</span>${typ === 'pw' ? `<span class="feld__auge" aria-label="Passwort zeigen">${auge}</span>` : ''}</div>${extra}</div>`;
const karte = (art) => {
  const kopf = `<div class="marke"><img class="marke__bild" src="${A.marke}" alt="" width="52" height="52"><div class="marke__text"><span class="marke__name">3Druckwerkbank</span><span class="marke__zeile">IDEEN. MACHEN. ERLEBEN.</span></div></div>`;
  if (art === 'vergessen') return `<div class="karte" id="karte">${kopf}<h1 class="gruss">Passwort vergessen</h1><p class="lead">Gib deine E-Mail-Adresse an. Gibt es dazu ein Konto, schicken wir dir einen Link für ein neues Passwort.</p>${feld('E-Mail', 'elias@example.com', '')}<div class="knopf knopf--haupt">Link schicken</div><div class="leise"><span class="leise__knopf">${pfeil}<span>Zurück zum Anmelden</span></span></div></div>`;
  if (art === 'neu') return `<div class="karte" id="karte">${kopf}<h1 class="gruss">Neues Passwort</h1><p class="lead">Wähle ein neues Passwort für dein Konto. Danach bist du angemeldet.</p>${feld('Neues Passwort', '', 'mindestens 10 Zeichen', 'pw', '<span class="feld__hilfe">Mindestens 10 Zeichen. Ein Satz ist besser als ein Wort.</span>')}<div class="knopf knopf--haupt">Passwort speichern</div><div class="leise"><span class="leise__knopf">${pfeil}<span>Zurück zum Anmelden</span></span></div></div>`;
  const fehler = art === 'fehler' ? `<div class="meldung meldung--fehler">${warn}<span>E-Mail oder Passwort stimmen nicht. Prüfe beides und versuche es noch einmal.</span></div>` : '';
  const wartet = art === 'wartet';
  return `<div class="karte" id="karte">${kopf}<h1 class="gruss">Willkommen zurück</h1><p class="lead">Diese Werkstatt ist privat. Melde dich mit deinem Konto an.</p>${fehler}${feld('E-Mail', art === 'leer' ? '' : 'elias@example.com', 'du@beispiel.at')}${feld('Passwort', art === 'leer' ? '' : '••••••••••••', 'Passwort', 'pw')}<div class="knopf knopf--haupt${wartet ? ' knopf--wartet' : ''}">${wartet ? 'Die Werkstatt öffnet sich …' : 'Anmelden'}</div><div class="leise"><span class="leise__knopf"><span>Passwort vergessen?</span></span></div></div>`;
};
const rahmen = (id, name, form, ton, art) => `<section class="rahmen rahmen--${form} ton--${ton}" id="${id}" aria-label="${name}"><img class="himmel" src="${ton === 'nacht' ? A.nacht : A.tag}" alt=""><div class="schleier"></div><div class="insel"><img class="insel__bild" src="${ton === 'nacht' ? A.inselNacht : A.insel}" alt=""><span class="insel__tafel">Willkommen</span></div>${karte(art)}<span class="fuss">3druckwerkbank.com · Privater Zugang</span></section>`;
const html = `<!DOCTYPE html>
<html lang="de"><head><meta charset="utf-8"><title>Tor: Vorschlag</title>
<style>
@font-face{font-family:'Fraunces';font-weight:600;font-style:normal;src:url(${font('fraunces', 'fraunces-latin-600-normal.woff2')}) format('woff2')}
@font-face{font-family:'Inter';font-weight:400;font-style:normal;src:url(${font('inter', 'inter-latin-400-normal.woff2')}) format('woff2')}
@font-face{font-family:'Inter';font-weight:500;font-style:normal;src:url(${font('inter', 'inter-latin-500-normal.woff2')}) format('woff2')}
@font-face{font-family:'Inter';font-weight:600;font-style:normal;src:url(${font('inter', 'inter-latin-600-normal.woff2')}) format('woff2')}
@font-face{font-family:'Caveat';font-weight:600;font-style:normal;src:url(${font('caveat', 'caveat-latin-600-normal.woff2')}) format('woff2')}
*{box-sizing:border-box}html,body{margin:0;background:#dfe6ea}body{display:flex;flex-wrap:wrap;gap:80px;padding:80px;width:6400px;font-family:'Inter',system-ui,sans-serif}
/* one frame = one state of the page. Tokens per tone. */
.rahmen{position:relative;overflow:hidden;flex:none;color:var(--tinte)}
.rahmen--desktop{width:1920px;height:1080px}.rahmen--handy{width:390px;height:844px}
.ton--tag{--tinte:#17272e;--leise:#44565d;--glas:rgba(255,255,255,.60);--glas-rand:rgba(255,255,255,.82);--feld:rgba(255,255,255,.66);--feld-rand:rgba(23,39,46,.20);--platz:#5b6c73;--haupt-a:#2c6f7c;--haupt-b:#1e5560;--haupt-text:#ffffff;--haupt-rand:rgba(255,255,255,.28);--schatten:rgba(24,52,66,.22);--schleier:linear-gradient(180deg,rgba(255,255,255,0) 40%,rgba(255,255,255,.18) 100%);--rot:#9b2d22;--rot-grund:rgba(255,236,232,.86);--rot-rand:rgba(155,45,34,.35)}
.ton--nacht{--tinte:#eef4f6;--leise:#c1ced3;--glas:rgba(10,24,32,.56);--glas-rand:rgba(255,255,255,.16);--feld:rgba(255,255,255,.09);--feld-rand:rgba(255,255,255,.22);--platz:#aebcc2;--haupt-a:rgba(244,186,104,.34);--haupt-b:rgba(226,150,60,.26);--haupt-text:#ffe9c4;--haupt-rand:rgba(246,196,120,.62);--schatten:rgba(0,0,0,.45);--schleier:linear-gradient(180deg,rgba(6,14,22,.10) 0%,rgba(6,14,22,.34) 100%);--rot:#ffc9c0;--rot-grund:rgba(120,30,22,.42);--rot-rand:rgba(255,160,146,.45)}
.himmel{position:absolute;left:0;top:0;width:100%;height:100%;object-fit:cover;object-position:50% 38%}
.schleier{position:absolute;left:0;top:0;width:100%;height:100%;background:var(--schleier)}
.insel{position:absolute}.insel__bild{display:block;width:100%;height:auto}
.insel__tafel{position:absolute;left:36.6%;width:26.8%;top:68.6%;height:11.4%;display:flex;align-items:center;justify-content:center;font-family:'Fraunces',Georgia,serif;font-weight:600;color:#3a2a1a}
.rahmen--desktop .insel{width:860px;left:880px;top:206px}.rahmen--desktop .insel__tafel{font-size:27px}
.rahmen--handy .insel{width:264px;left:63px;top:34px}.rahmen--handy .insel__tafel{font-size:9px}
.karte{position:absolute;display:flex;flex-direction:column;background:var(--glas);border:1px solid var(--glas-rand);box-shadow:0 22px 60px var(--schatten);-webkit-backdrop-filter:blur(22px);backdrop-filter:blur(22px)}
.rahmen--desktop .karte{left:210px;top:218px;width:460px;padding:36px 36px 28px;border-radius:30px;gap:16px}
.rahmen--handy .karte{left:16px;right:16px;bottom:52px;padding:20px 20px 10px;border-radius:26px;gap:10px}
.marke{display:flex;align-items:center;gap:12px}
.marke__bild{width:52px;height:52px;border-radius:15px;flex:none}
.marke__text{display:flex;flex-direction:column;gap:2px}
.marke__name{font-family:'Fraunces',Georgia,serif;font-weight:600;font-size:24px;line-height:1.1;letter-spacing:-.01em}
.marke__zeile{font-size:12px;font-weight:600;letter-spacing:.14em;color:var(--leise)}
.gruss{margin:6px 0 0;font-family:'Caveat','Segoe Script',cursive;font-weight:600;font-size:40px;line-height:1.05;color:var(--tinte)}
.rahmen--handy .gruss{font-size:34px;margin-top:2px}
.lead{margin:0;font-size:15px;line-height:1.45;color:var(--leise)}
.feld{display:flex;flex-direction:column;gap:6px}
.feld__name{font-size:14px;font-weight:600;color:var(--tinte)}
.feld__kasten{display:flex;align-items:center;justify-content:space-between;gap:8px;height:52px;padding:0 6px 0 16px;border-radius:15px;background:var(--feld);border:1px solid var(--feld-rand);box-shadow:inset 0 2px 5px rgba(20,40,50,.08)}
.feld__wert{font-size:16px;line-height:1.2;color:var(--tinte)}
.feld__kasten--leer .feld__wert{color:var(--platz)}
.feld__auge{display:flex;align-items:center;justify-content:center;width:44px;height:44px;border-radius:50%;color:var(--leise);flex:none}
.feld__hilfe{font-size:13px;line-height:1.35;color:var(--leise)}
.knopf{display:flex;align-items:center;justify-content:center;height:54px;border-radius:999px;font-size:16px;font-weight:600}
.knopf--haupt{margin-top:6px;color:var(--haupt-text);background:linear-gradient(180deg,var(--haupt-a),var(--haupt-b));border:1px solid var(--haupt-rand);box-shadow:0 10px 24px var(--schatten),inset 0 1px 0 rgba(255,255,255,.30)}
.knopf--wartet{opacity:.72}
.leise{display:flex;justify-content:center}
.leise__knopf{display:flex;align-items:center;gap:6px;height:44px;padding:0 14px;border-radius:999px;font-size:15px;font-weight:500;color:var(--leise)}
.meldung{display:flex;align-items:flex-start;gap:10px;padding:12px 14px;border-radius:15px;font-size:14px;line-height:1.4}
.meldung svg{flex:none;margin-top:1px}
.meldung--fehler{color:var(--rot);background:var(--rot-grund);border:1px solid var(--rot-rand)}
.fuss{position:absolute;font-size:12px;font-weight:500;letter-spacing:.04em;color:var(--leise)}
.rahmen--desktop .fuss{left:210px;bottom:44px}.rahmen--handy .fuss{left:0;right:0;bottom:20px;text-align:center}
.ton--tag .fuss{color:#2f4148}.ton--nacht .fuss{color:#d3dde1}
</style></head><body>
${rahmen('tor-desktop-tag', 'Tor Desktop, Tag', 'desktop', 'tag', 'leer')}
${rahmen('tor-desktop-nacht', 'Tor Desktop, Nacht', 'desktop', 'nacht', 'gefuellt')}
${rahmen('tor-desktop-wartet', 'Tor Desktop, nach dem Anmelden', 'desktop', 'tag', 'wartet')}
${rahmen('tor-handy-tag', 'Tor Handy, Tag', 'handy', 'tag', 'leer')}
${rahmen('tor-handy-nacht', 'Tor Handy, Nacht', 'handy', 'nacht', 'gefuellt')}
${rahmen('tor-handy-fehler', 'Tor Handy, falsches Passwort', 'handy', 'tag', 'fehler')}
${rahmen('tor-handy-vergessen', 'Tor Handy, Passwort vergessen', 'handy', 'tag', 'vergessen')}
${rahmen('tor-handy-neu', 'Tor Handy, neues Passwort', 'handy', 'tag', 'neu')}
</body></html>`;
fs.writeFileSync(out, html); console.log(out, Math.round(html.length / 1024) + ' kB');
