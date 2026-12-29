// node scripts/vergleich.mjs --vorher <adresse> --nachher <adresse> --aus <ordner> [--runde r1] [--titel "…"]
//                            [--vorher-name 5c587c8] [--nachher-name f33e244] [--nur a,b] [--satz runde1]
//   Before and after, side by side: the same scenes are photographed on two builds of the app (same window, same clock, same
//   made-up weather, the example workshop) and written as pairs of pictures with a list of them:
//     <ordner>/<runde>/vorher/<id>.webp, <ordner>/<runde>/nachher/<id>.webp, <ordner>/<runde>/szenen.json
// node scripts/vergleich.mjs --seite <ordner> [--name "…"]
//   Writes <ordner>/index.html: one page for all rounds found in the folder, each pair behind a slider (left: before, right:
//   after). The page loads only its own files; publish the folder as it is.
//   A scene that cannot be reached on one of the two builds is left out and named. Nothing here judges: it only shows.
import fs from 'node:fs'; import path from 'node:path';
import { pw, wetterRoute, zeitOf, sharp, args, abs } from './wasser/lib.mjs';

const o = args({ vorher: '', nachher: '', aus: '', runde: 'r1', titel: '', 'vorher-name': 'vorher', 'nachher-name': 'nachher', nur: '', satz: 'runde1', seite: '', name: 'Vorher und nachher' });
const DEMO = '3druckwerkbank:v1';
const FORMAT = { d2000: { w: 2000, h: 993, handy: false }, d1920: { w: 1920, h: 1080, handy: false }, h390: { w: 390, h: 844, handy: true } };
const INHALT = '.stage .ui .panel, .m-main > *';

// ---- helpers inside a scene ----
async function klick(loc, was) { await loc.first().waitFor({ state: 'attached', timeout: 8000 }).catch(() => {}); const n = await loc.count(); for (let i = 0; i < n; i++) if (await loc.nth(i).isVisible()) { await loc.nth(i).click(); return; } throw new Error(`not found: ${was}`); }
async function ruhe(page, sel, ms = 12000) {   // wait until the place of the first match stops moving
  let last = ''; const end = Date.now() + ms;
  while (Date.now() < end) { const now = await page.evaluate((s) => { const e = document.querySelector(s); if (!e) return ''; const r = e.getBoundingClientRect(); return [r.x, r.y, r.width, r.height].map((v) => Math.round(v)).join(','); }, sel); if (now && now === last) return; last = now; await page.waitForTimeout(250); }
}
async function auf(browser, base, { format, ton = 'klar', zeit = 'tag', leer = false, aufgaben = [] }) {
  const f = FORMAT[format]; const t0 = zeitOf(zeit); const origin = new URL(base).origin;
  const ctx = await browser.newContext({ serviceWorkers: 'block', viewport: { width: f.w, height: f.h }, deviceScaleFactor: 2, isMobile: f.handy, hasTouch: f.handy, timezoneId: 'Europe/Vienna', locale: 'de-AT', reducedMotion: 'reduce' });
  const page = await ctx.newPage(); page.setDefaultTimeout(15000); page.setDefaultNavigationTimeout(45000);
  await page.route('**/*', (r) => { const u = r.request().url(); return !/^https?:/.test(u) || new URL(u).origin === origin ? r.continue() : r.abort(); });
  await page.clock.setFixedTime(new Date(t0)); await wetterRoute(page, 'klar', t0);
  await page.addInitScript((leer) => { try { localStorage.setItem('3druckwerkbank:willkommen', '1'); if (leer) localStorage.setItem('3druckwerkbank:bereich', 'echt'); } catch { /* private mode */ } }, leer);
  await page.goto(`${base}/#/start`, { waitUntil: 'networkidle' }); await page.waitForSelector('.m-shell, .stage', { timeout: 20000 });
  let pid = '';
  if (!leer) {
    await page.waitForFunction((k) => !!localStorage.getItem(k), DEMO);
    // (aufgaben: more open tasks for the first project, the same on both builds, to show a full panel)
    pid = await page.evaluate(([k, theme, aufgaben, t0]) => {
      const j = JSON.parse(localStorage.getItem(k)); const st = j.state; st.settings.theme = theme;
      const p = st.projects.find((x) => !x.archivedAt && !x.deletedAt && !x.isTemplate);
      if (p) aufgaben.forEach((title, i) => st.tasks.push({ id: `t-vergleich-${i}`, projectId: p.id, title, done: false, kind: 'allgemein', order: 900 + i, createdAt: new Date(t0).toISOString() }));
      localStorage.setItem(k, JSON.stringify(j)); return p ? p.id : '';
    }, [DEMO, ton === 'klar' ? 'hell' : 'dunkel', aufgaben, t0]);
    await page.reload({ waitUntil: 'networkidle' }); await page.waitForSelector('.m-shell, .stage', { timeout: 20000 });
  }
  await page.waitForTimeout(700);
  const s = {
    page, pid, handy: f.handy,
    geh: async (hash, wait = 600) => { await page.evaluate((x) => { location.hash = x; }, hash); await page.waitForTimeout(300); await page.waitForSelector(INHALT, { timeout: 20000 }).catch(() => {}); await ruhe(page, INHALT); await page.waitForTimeout(wait); },
    projekt: async () => { await s.geh('#/projekte/' + encodeURIComponent(pid), 300); await page.waitForSelector('.stage .ui .feld-kopf--projekt, .stage .ui .project-hero, .m-main .m-insel', { timeout: 20000 }); await page.waitForTimeout(900); },
    kommt: async (was) => { try { await page.waitForSelector('.sheet:not(.wa-geht)', { timeout: 10000 }); } catch { throw new Error(`${was}: no sheet opened`); } await ruhe(page, '.sheet:not(.wa-geht)'); await page.waitForTimeout(500); },
    klick: (sel, opt) => klick(typeof sel === 'string' ? (opt ? page.locator(sel, opt) : page.locator(sel)) : sel, typeof sel === 'string' ? sel + (opt?.hasText ? ` "${opt.hasText}"` : '') : 'a control'),
    menue: async (name) => { await s.klick('.m-head [aria-label="Konto und Einstellungen"]'); await s.kommt('the menu'); await klick(page.locator('.sheet:not(.wa-geht) button').filter({ has: page.locator('b', { hasText: new RegExp(`^\\s*${name}\\s*$`) }) }), `the row "${name}" of the menu`); await page.waitForTimeout(600); await s.kommt(name); },
    reiter: async (name) => { await s.projekt(); await s.klick('.m-main button', { hasText: 'Dateien' }); await s.kommt('Dateien'); if (name !== 'Dateien') { await s.klick('.sheet .tabs button', { hasText: new RegExp(`^\\s*${name}\\s*$`) }); await page.waitForTimeout(700); } },
    close: () => ctx.close(),
  };
  return s;
}

// ---- the scenes ----
// id: only a-z, 0-9 and "-" (it is the file name and the name in the address of the page). was: what to look at, one sentence.
const SAETZE = {
  runde1: [
    { id: 'projekt', titel: 'Geöffnetes Projekt', format: 'd2000', aufgaben: ['Düse 0,4 gegen 0,6 tauschen', 'Stützstrukturen am Lüftungsgitter entfernen'], was: 'Mit drei offenen Aufgaben lag die untere Reihe unter der Leiste. Der Hauptknopf nennt jetzt den nächsten Schritt statt „Abschließen“.', tun: (s) => s.projekt() },
    { id: 'projekt-dunkel', titel: 'Geöffnetes Projekt, dunkel', format: 'd2000', ton: 'dunkel', aufgaben: ['Düse 0,4 gegen 0,6 tauschen', 'Stützstrukturen am Lüftungsgitter entfernen'], was: 'Dasselbe im dunklen Ton.', tun: (s) => s.projekt() },
    { id: 'wetter', titel: 'Wetter, heller Ton', format: 'd2000', was: 'Sonne, Mond und Wolken waren im hellen Ton kaum zu sehen.', tun: (s) => s.geh('#/wetter', 1200) },
    { id: 'heute', titel: 'Heute, heller Ton', format: 'd2000', was: 'Wetter- und Statuszeichen in den Feldern sind jetzt lesbar.', tun: (s) => s.geh('#/heute', 1200) },
    { id: 'einstellungen', titel: 'Einstellungen', format: 'd2000', was: 'Vier Abschnitte mit Sprungleiste statt einem langen Bogen.', tun: async (s) => { await s.geh('#/start'); await s.klick('.stage .ui [aria-label="Einstellungen"]'); await s.kommt('Einstellungen'); } },
    { id: 'rolle-neu', titel: 'Neue Rolle', format: 'd2000', was: 'Beispieltexte sehen nicht mehr wie ausgefüllte Werte aus. Kein erfundener Lagerort mehr.', tun: async (s) => { await s.geh('#/material'); await s.klick(s.page.locator('.stage .ui button').filter({ hasText: /^\s*Neue Rolle\s*$/ })); await s.kommt('Neue Rolle'); } },
    { id: 'handy-projekt', titel: 'Projekt am Handy', format: 'h390', was: '„Als Nächstes“ mit dem passenden Hauptknopf, „Abschließen“ ist leiser.', tun: (s) => s.projekt() },
    { id: 'handy-projekt-nacht', titel: 'Projekt am Handy, nachts', format: 'h390', zeit: 'nacht', was: 'Die Projektinsel zeigt nachts ihr Nachtbild.', tun: (s) => s.projekt() },
    { id: 'handy-bearbeiten', titel: 'Projekt bearbeiten', format: 'h390', was: 'Der Bogen ist 1 683 statt 4 123 px lang. Das Beschreibungsfeld wächst mit.', tun: async (s) => { await s.projekt(); await s.klick(s.page.locator('.m-main button', { hasText: /^\s*Bearbeiten\s*$/ })); await s.kommt('Bearbeiten'); } },
    { id: 'handy-einstellungen', titel: 'Einstellungen am Handy', format: 'h390', was: 'Abschnitte und Sprungleiste auch am Handy.', tun: (s) => s.menue('Einstellungen') },
    { id: 'handy-meilensteine', titel: 'Meilensteine am Handy', format: 'h390', was: 'Zwei Zeilen je Eintrag, Knöpfe 40 statt 24 px. Der Titel wird nicht mehr abgeschnitten.', tun: (s) => s.reiter('Meilensteine') },
    { id: 'handy-druck', titel: 'Druck: Ergebnis buchen', format: 'h390', was: 'Drei große Knöpfe wählen das Ergebnis, erst der Hauptknopf bucht. Der Fuß ist 68 statt 173 px hoch.', tun: async (s) => { await s.geh('#/start'); await s.klick(s.page.locator('.m-main .m-card').filter({ hasText: 'Läuft gerade' }).locator('.m-row--click')); await s.kommt('the running print'); } },
    { id: 'handy-hinweise', titel: 'Hinweise am Handy', format: 'h390', was: 'Bögen ohne Fuß haben unten „Fertig“.', tun: async (s) => { await s.geh('#/heute'); await s.klick('.m-head [aria-label^="Hinweise"]'); await s.kommt('Hinweise'); } },
    { id: 'handy-rolle', titel: 'Rolle am Handy', format: 'h390', was: 'Auswahlfelder mit 16 statt 12 px Schrift, Trocknungsprofil passt zum Material.', tun: async (s) => { await s.geh('#/material'); await s.klick('.m-main .m-row--click'); await s.kommt('a spool'); } },
    { id: 'ort', titel: 'Ort wählen, leere Werkstatt', format: 'd2000', leer: true, was: '„Ort wählen“ öffnet einen kleinen eigenen Bogen statt der ganzen Einstellungen.', tun: async (s) => { await s.geh('#/wetter'); await s.klick(s.page.locator('.stage .ui button').filter({ hasText: /Ort (wählen|festlegen)/ })); await s.kommt('Ort'); } },
  ],
};

// ---- the page ----
function seite(dir, name) {
  const runden = fs.readdirSync(dir).filter((d) => fs.existsSync(path.join(dir, d, 'szenen.json'))).sort().map((d) => ({ ordner: d, ...JSON.parse(fs.readFileSync(path.join(dir, d, 'szenen.json'), 'utf8')) }));
  if (!runden.length) throw new Error(`no round in ${dir} (run the tool with --vorher and --nachher first)`);
  for (const r of runden) r.szenen = [...r.szenen.filter((x) => !x.handy), ...r.szenen.filter((x) => x.handy)];   // desktop first, then the phone
  const daten = JSON.stringify(runden).replace(/</g, '\\u003c');
  const html = `<!DOCTYPE html>
<html lang="de">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${name}</title>
<meta name="claude:search" content="Vorher-Nachher-Vergleich der 3Druckwerkbank. Jede Ansicht der App liegt zweimal übereinander, ein Schieberegler blendet von links nach rechts zwischen dem alten und dem neuen Stand. Links wählt man die Ansicht, oben die Runde. Bildvergleich, Screenshot-Vergleich, before and after slider.">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link href="https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,600&display=swap" rel="stylesheet">
<style>
/* layout: a narrow list of scenes on the left, one large pair with a slider on the right; stacks on a phone */
:root {
  --grund: #eef2f4; --flaeche: #ffffff; --tinte: #17272e; --leise: #55666d; --linie: #cfd9dd; --petrol: #1f5f6b; --petrol-hell: #dcecee;
  --schrift-titel: "Fraunces", Georgia, "Times New Roman", serif; --schrift: system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
  color-scheme: light;
}
@media (prefers-color-scheme: dark) { :root:not([data-theme="light"]) { --grund: #10191d; --flaeche: #18242a; --tinte: #e8eff1; --leise: #9fb0b6; --linie: #2c3c43; --petrol: #7cc3cf; --petrol-hell: #1f3a40; color-scheme: dark; } }
:root[data-theme="dark"] { --grund: #10191d; --flaeche: #18242a; --tinte: #e8eff1; --leise: #9fb0b6; --linie: #2c3c43; --petrol: #7cc3cf; --petrol-hell: #1f3a40; color-scheme: dark; }
* { box-sizing: border-box; }
html, body { margin: 0; }
body { background: var(--grund); color: var(--tinte); font: 15px/1.5 var(--schrift); padding: 20px 16px 40px; }
.kopf { max-width: 1500px; margin: 0 auto 16px; display: flex; flex-wrap: wrap; gap: 8px 24px; align-items: baseline; }
h1 { font: 600 26px/1.2 var(--schrift-titel); margin: 0; text-wrap: balance; }
.kopf p { margin: 0; color: var(--leise); max-width: 65ch; }
.runden { max-width: 1500px; margin: 0 auto 14px; display: flex; flex-wrap: wrap; gap: 8px; }
.runden button, .liste button { font: inherit; color: inherit; cursor: pointer; border: 1px solid var(--linie); background: var(--flaeche); border-radius: 999px; padding: 7px 14px; text-align: left; }
.runden button[aria-pressed="true"], .liste button[aria-pressed="true"] { background: var(--petrol-hell); border-color: var(--petrol); font-weight: 600; }
button:focus-visible, input:focus-visible { outline: 3px solid var(--petrol); outline-offset: 2px; }
.gitter { max-width: 1500px; margin: 0 auto; display: grid; grid-template-columns: 250px minmax(0, 1fr); gap: 20px; align-items: start; }
.liste { display: flex; flex-direction: column; gap: 6px; }
.liste h2 { font: 600 12px/1.3 var(--schrift); letter-spacing: .06em; text-transform: uppercase; color: var(--leise); margin: 10px 0 2px; }
.liste button { border-radius: 12px; }
.buehne { background: var(--flaeche); border: 1px solid var(--linie); border-radius: 16px; padding: 16px; min-width: 0; }
.buehne h2 { font: 600 20px/1.25 var(--schrift-titel); margin: 0 0 4px; }
.buehne .was { margin: 0 0 12px; color: var(--leise); max-width: 70ch; }
.paar { position: relative; margin: 0 auto; border-radius: 10px; overflow: hidden; background: #0c1418; user-select: none; -webkit-user-select: none; }
.paar img { position: absolute; inset: 0; width: 100%; height: 100%; display: block; object-fit: cover; pointer-events: none; }
.paar .alt { clip-path: inset(0 calc(100% - var(--x, 50%)) 0 0); }
.paar .griff { position: absolute; top: 0; bottom: 0; left: var(--x, 50%); width: 2px; margin-left: -1px; background: #fff; box-shadow: 0 0 0 1px rgba(0, 0, 0, .35); pointer-events: none; }
.paar .griff::after { content: "‹ ›"; position: absolute; top: 50%; left: 50%; transform: translate(-50%, -50%); width: 44px; height: 44px; border-radius: 50%; background: #fff; color: #17272e; font: 700 16px/44px var(--schrift); text-align: center; box-shadow: 0 2px 10px rgba(0, 0, 0, .4); }
.paar .marke { position: absolute; top: 10px; padding: 3px 10px; border-radius: 999px; background: rgba(12, 20, 24, .78); color: #fff; font-size: 12px; font-weight: 600; pointer-events: none; }
.paar .marke.l { left: 10px; } .paar .marke.r { right: 10px; }
.paar input { position: absolute; inset: 0; width: 100%; height: 100%; margin: 0; opacity: 0; cursor: ew-resize; touch-action: pan-y; }
.fuss { display: flex; flex-wrap: wrap; gap: 8px 16px; align-items: center; margin-top: 12px; color: var(--leise); font-size: 13px; }
.fuss button { font: inherit; color: var(--tinte); cursor: pointer; border: 1px solid var(--linie); background: var(--grund); border-radius: 999px; padding: 6px 12px; }
@media (max-width: 800px) { .gitter { grid-template-columns: minmax(0, 1fr); } .liste { flex-direction: row; flex-wrap: wrap; } .liste h2 { width: 100%; } .liste button { border-radius: 999px; } }
</style>
</head>
<body>
<header class="kopf"><h1>${name}</h1><p id="untertitel"></p></header>
<nav class="runden" id="runden" aria-label="Runde"></nav>
<div class="gitter">
  <nav class="liste" id="liste" aria-label="Ansicht"></nav>
  <main class="buehne">
    <h2 id="titel"></h2>
    <p class="was" id="was"></p>
    <div class="paar" id="paar">
      <img class="neu" id="bild-neu" alt="">
      <img class="alt" id="bild-alt" alt="">
      <span class="marke l" id="marke-alt"></span><span class="marke r" id="marke-neu"></span>
      <span class="griff"></span>
      <input type="range" id="regler" min="0" max="100" step="0.1" value="50" aria-label="Von vorher zu nachher: nach links zeigt mehr vom neuen Stand, nach rechts mehr vom alten">
    </div>
    <div class="fuss"><button type="button" id="ganz-alt">Ganz vorher</button><button type="button" id="mitte">Mitte</button><button type="button" id="ganz-neu">Ganz nachher</button><span id="hinweis">Regler ziehen oder die Pfeiltasten nutzen. Links vom Strich steht der alte Stand, rechts der neue.</span></div>
  </main>
</div>
<script id="daten" type="application/json">${daten}</script>
<script>
const RUNDEN = JSON.parse(document.getElementById('daten').textContent);
const $ = (id) => document.getElementById(id);
let runde = RUNDEN.length - 1, szene = 0;
const paar = $('paar'), regler = $('regler');
const stelle = (x) => { regler.value = x; paar.style.setProperty('--x', x + '%'); };
regler.addEventListener('input', () => paar.style.setProperty('--x', regler.value + '%'));
$('ganz-alt').onclick = () => stelle(100); $('mitte').onclick = () => stelle(50); $('ganz-neu').onclick = () => stelle(0);
function zeige() {
  const r = RUNDEN[runde], s = r.szenen[szene];
  $('untertitel').textContent = r.titel + ' · vorher ' + r.vorher + ', nachher ' + r.nachher + ' · Beispiel-Werkstatt, gleiche Uhrzeit, gleiches Wetter';
  $('titel').textContent = s.titel; $('was').textContent = s.was;
  $('marke-alt').textContent = 'Vorher'; $('marke-neu').textContent = 'Nachher';
  paar.style.aspectRatio = s.w + ' / ' + s.h; paar.style.width = 'min(100%, calc(82vh * ' + s.w + ' / ' + s.h + '))';
  $('bild-alt').src = r.ordner + '/vorher/' + s.id + '.webp'; $('bild-neu').src = r.ordner + '/nachher/' + s.id + '.webp';
  $('bild-alt').alt = s.titel + ', vorher'; $('bild-neu').alt = s.titel + ', nachher';
  for (const b of $('runden').children) b.setAttribute('aria-pressed', String(+b.dataset.i === runde));
  for (const b of $('liste').querySelectorAll('button')) b.setAttribute('aria-pressed', String(+b.dataset.i === szene));
  try { history.replaceState(null, '', '#' + r.ordner + '-' + s.id); } catch (e) { /* the frame may refuse */ }
}
function liste() {
  const r = RUNDEN[runde], el = $('liste'); el.textContent = '';
  let gruppe = '';
  r.szenen.forEach((s, i) => {
    const g = s.handy ? 'Handy' : 'Desktop';
    if (g !== gruppe) { gruppe = g; const h = document.createElement('h2'); h.textContent = g; el.appendChild(h); }
    const b = document.createElement('button'); b.type = 'button'; b.dataset.i = i; b.textContent = s.titel; b.onclick = () => { szene = i; stelle(50); zeige(); }; el.appendChild(b);
  });
}
RUNDEN.forEach((r, i) => { const b = document.createElement('button'); b.type = 'button'; b.dataset.i = i; b.textContent = r.titel; b.onclick = () => { runde = i; szene = 0; liste(); stelle(50); zeige(); }; $('runden').appendChild(b); });
if (RUNDEN.length < 2) $('runden').hidden = true;
(function start() {
  const h = decodeURIComponent(location.hash.slice(1));
  RUNDEN.forEach((r, i) => r.szenen.forEach((s, k) => { if (h === r.ordner + '-' + s.id) { runde = i; szene = k; } }));
  liste(); stelle(50); zeige();
})();
document.addEventListener('keydown', (e) => { if (e.target === regler || e.altKey || e.ctrlKey || e.metaKey) return; const n = RUNDEN[runde].szenen.length; if (e.key === 'ArrowDown') { szene = (szene + 1) % n; stelle(50); zeige(); e.preventDefault(); } if (e.key === 'ArrowUp') { szene = (szene + n - 1) % n; stelle(50); zeige(); e.preventDefault(); } });
</script>
</body>
</html>
`;
  fs.writeFileSync(path.join(dir, 'index.html'), html);
  console.log(`page: ${path.join(dir, 'index.html')} (${runden.length} round${runden.length === 1 ? '' : 's'}, ${runden.reduce((n, r) => n + r.szenen.length, 0)} pairs)`);
}

// ---- run ----
if (o.seite) { seite(abs(o.seite), o.name); process.exit(0); }
if (!o.vorher || !o.nachher || !o.aus) { console.error('usage: node scripts/vergleich.mjs --vorher <adresse> --nachher <adresse> --aus <ordner> [--runde r1] [--titel "…"]   |   --seite <ordner>'); process.exit(2); }
if (!/^[a-z0-9-]+$/.test(o.runde)) { console.error('--runde: only a-z, 0-9 and "-"'); process.exit(2); }
const satz = SAETZE[o.satz]; if (!satz) { console.error(`--satz: "${o.satz}" is none of ${Object.keys(SAETZE).join(' | ')}`); process.exit(2); }
const nur = String(o.nur || '').split(',').map((x) => x.trim()).filter(Boolean);
const ziel = path.join(abs(o.aus), o.runde); for (const d of ['vorher', 'nachher']) fs.mkdirSync(path.join(ziel, d), { recursive: true });
const browser = await pw.chromium.launch();
const fertig = [];
for (const sz of satz) {
  if (nur.length && !nur.includes(sz.id)) continue;
  let gut = true, mass = null;
  for (const [seiteName, base] of [['vorher', o.vorher.replace(/\/$/, '')], ['nachher', o.nachher.replace(/\/$/, '')]]) {
    let s = null;
    try {
      s = await auf(browser, base, sz); await sz.tun(s);
      const buf = await s.page.screenshot({ type: 'png', timeout: 30000 }); const m = await sharp(buf).metadata(); mass = { w: m.width, h: m.height };
      await sharp(buf).webp({ quality: 80 }).toFile(path.join(ziel, seiteName, sz.id + '.webp'));
    } catch (e) { gut = false; console.log(`LEFT OUT ${sz.id} (${seiteName}): ${String(e).split('\n')[0].slice(0, 200)}`); }
    finally { if (s) await s.close(); }
    if (!gut) break;
  }
  if (gut) { fertig.push({ id: sz.id, titel: sz.titel, was: sz.was, handy: FORMAT[sz.format].handy, w: mass.w, h: mass.h }); console.log(`ok ${sz.id}`); }
  else for (const d of ['vorher', 'nachher']) fs.rmSync(path.join(ziel, d, sz.id + '.webp'), { force: true });
}
await browser.close();
fs.writeFileSync(path.join(ziel, 'szenen.json'), JSON.stringify({ titel: o.titel || o.runde, vorher: o['vorher-name'], nachher: o['nachher-name'], szenen: fertig }, null, 1));
console.log(`${fertig.length} pair${fertig.length === 1 ? '' : 's'} in ${ziel}`);
