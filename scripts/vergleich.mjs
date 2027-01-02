// node scripts/vergleich.mjs --vorher <adresse> --nachher <adresse> --aus <ordner> [--runde r1] [--titel "…"]
//                            [--vorher-name 5c587c8] [--nachher-name f33e244] [--nur a,b] [--satz runde1]
//   Before and after, side by side: the same scenes are photographed on two builds of the app (same window, same clock, same
//   made-up weather, the example workshop) and written as pairs of pictures with a list of them:
//     <ordner>/<runde>/vorher/<id>.webp, <ordner>/<runde>/nachher/<id>.webp, <ordner>/<runde>/szenen.json
// node scripts/vergleich.mjs --seite <ordner> [--name "…"]
//   Writes <ordner>/index.html: one page for all rounds found in the folder, each pair behind a slider (left: before, right:
//   after). The page loads only its own files; publish the folder as it is.
//   A scene that cannot be reached on one of the two builds is left out and named. Nothing here judges: it only shows.
//   Scenes behind a sign-in (set runde2) need two SERVERS as addresses and an account on each: --vorher-konto <file> and
//   --nachher-konto <file> (JSON: [{ "email": …, "password": … }], read here, never printed); the sign-in page of a private
//   site comes from --vorher-tor and --nachher-tor.
// node scripts/vergleich.mjs --standbild <adresse> --aus <ordner> [--satz figma] [--nur a,b]
//   Freezes each scene of the set into ONE self-contained HTML file (<ordner>/<id>.html): no scripts, the stylesheet with
//   the media queries of this window already decided and viewport units turned into px, every picture and font inside the
//   file. Made for tools that turn a page into layers (the Figma connector's html_to_figma) and cannot run the app.
import fs from 'node:fs'; import path from 'node:path';
import { pw, wetterRoute, zeitOf, sharp, args, abs } from './wasser/lib.mjs';

const o = args({ vorher: '', nachher: '', aus: '', runde: 'r1', titel: '', 'vorher-name': 'vorher', 'nachher-name': 'nachher', nur: '', satz: '', seite: '', name: 'Vorher und nachher', standbild: '', tor: '', 'vorher-tor': '', 'nachher-tor': '', 'vorher-konto': '', 'nachher-konto': '' });
const DEMO = '3druckwerkbank:v1';
const FORMAT = { d2000: { w: 2000, h: 993, handy: false }, d1920: { w: 1920, h: 1080, handy: false }, d1366: { w: 1366, h: 768, handy: false }, h390: { w: 390, h: 844, handy: true }, t820: { w: 820, h: 1180, handy: true } };
const INHALT = '.stage .ui .panel, .m-main > *';

// ---- helpers inside a scene ----
async function klick(loc, was) { await loc.first().waitFor({ state: 'attached', timeout: 8000 }).catch(() => {}); const n = await loc.count(); for (let i = 0; i < n; i++) if (await loc.nth(i).isVisible()) { await loc.nth(i).click(); return; } throw new Error(`not found: ${was}`); }
async function ruhe(page, sel, ms = 12000) {   // wait until the place of the first match stops moving
  let last = ''; const end = Date.now() + ms;
  while (Date.now() < end) { const now = await page.evaluate((s) => { const e = document.querySelector(s); if (!e) return ''; const r = e.getBoundingClientRect(); return [r.x, r.y, r.width, r.height].map((v) => Math.round(v)).join(','); }, sel); if (now && now === last) return; last = now; await page.waitForTimeout(250); }
}
async function auf(browser, base, { format, ton = 'klar', zeit = 'tag', leer = false, aufgaben = [], roh = '', erst = false, konto = null }) {
  const f = FORMAT[format]; const t0 = zeitOf(zeit); const origin = new URL(base).origin;
  if (roh) {   // a page that is not the app (the sign-in page of a private site): open it, in the tone asked for, nothing else
    const ctx = await browser.newContext({ serviceWorkers: 'block', viewport: { width: f.w, height: f.h }, deviceScaleFactor: 2, isMobile: f.handy, hasTouch: f.handy, locale: 'de-AT', colorScheme: ton === 'klar' ? 'light' : 'dark', reducedMotion: 'reduce' });
    const page = await ctx.newPage(); await page.goto(base, { waitUntil: 'networkidle' }); await page.waitForTimeout(800);
    return { page, handy: f.handy, close: () => ctx.close() };
  }
  const ctx = await browser.newContext({ serviceWorkers: 'block', viewport: { width: f.w, height: f.h }, deviceScaleFactor: 2, isMobile: f.handy, hasTouch: f.handy, timezoneId: 'Europe/Vienna', locale: 'de-AT', reducedMotion: 'reduce' });
  const page = await ctx.newPage(); page.setDefaultTimeout(15000); page.setDefaultNavigationTimeout(45000);
  await page.route('**/*', (r) => { const u = r.request().url(); return !/^https?:/.test(u) || new URL(u).origin === origin ? r.continue() : r.abort(); });
  await page.clock.setFixedTime(new Date(t0)); await wetterRoute(page, 'klar', t0);
  // (erst: a first visit, the welcome is not answered yet; konto: signed in before the app starts, the own workshop open)
  await page.addInitScript(([leer, erst]) => { try { if (!erst) localStorage.setItem('3druckwerkbank:willkommen', '1'); if (leer) localStorage.setItem('3druckwerkbank:bereich', 'echt'); } catch { /* private mode */ } }, [leer || !!konto, erst]);
  if (konto) { const r = await page.request.post(`${base}/api/auth/login`, { data: { email: konto.email, password: konto.password }, headers: { Origin: origin } }); if (!r.ok()) throw new Error(`sign-in at ${base} answered ${r.status()}`); }
  await page.goto(`${base}/#/start`, { waitUntil: 'networkidle' }); await page.waitForSelector('.m-shell, .stage', { timeout: 20000 });
  let pid = '';
  if (!leer && !konto) {
    await page.waitForFunction((k) => !!localStorage.getItem(k), DEMO);
    // (aufgaben: more open tasks for the first project, the same on both builds, to show a full panel)
    pid = await page.evaluate(([k, theme, aufgaben, t0]) => {
      const j = JSON.parse(localStorage.getItem(k)); const st = j.state; st.settings.theme = theme;
      const p = st.projects.find((x) => !x.archivedAt && !x.deletedAt && !x.isTemplate);
      if (p) aufgaben.forEach((title, i) => st.tasks.push({ id: `t-vergleich-${i}`, projectId: p.id, title, done: false, kind: 'allgemein', order: 900 + i, createdAt: new Date(t0).toISOString() }));
      localStorage.setItem(k, JSON.stringify(j)); return p ? p.id : '';
    }, [DEMO, ton === 'auto' ? 'auto' : ton === 'klar' ? 'hell' : 'dunkel', aufgaben, t0]);
    await page.reload({ waitUntil: 'networkidle' }); await page.waitForSelector('.m-shell, .stage', { timeout: 20000 });
  }
  await page.waitForTimeout(700);
  const s = {
    page, pid, handy: f.handy,
    geh: async (hash, wait = 600) => { await page.evaluate((x) => { location.hash = x; }, hash); await page.waitForTimeout(300); await page.waitForSelector(INHALT, { timeout: 20000 }).catch(() => {}); await ruhe(page, INHALT); await page.waitForTimeout(wait); },
    projekt: async () => { await s.geh('#/projekte/' + encodeURIComponent(pid), 300); await page.waitForSelector('.stage .ui .innen-haupt, .stage .ui .project-hero, .m-main .m-insel', { timeout: 20000 }); await page.waitForTimeout(900); },
    kommt: async (was) => { try { await page.waitForSelector('.sheet:not(.wa-geht)', { timeout: 10000 }); } catch { throw new Error(`${was}: no sheet opened`); } await ruhe(page, '.sheet:not(.wa-geht)'); await page.waitForTimeout(500); },
    klick: (sel, opt) => klick(typeof sel === 'string' ? (opt ? page.locator(sel, opt) : page.locator(sel)) : sel, typeof sel === 'string' ? sel + (opt?.hasText ? ` "${opt.hasText}"` : '') : 'a control'),
    menue: async (name) => { await s.klick('.m-head [aria-label="Konto und Einstellungen"]'); await s.kommt('the menu'); await klick(page.locator('.sheet:not(.wa-geht) button').filter({ has: page.locator('b', { hasText: new RegExp(`^\\s*${name}\\s*$`) }) }), `the row "${name}" of the menu`); await page.waitForTimeout(600); await s.kommt(name); },
    reiter: async (name) => { await s.projekt(); await s.klick('.m-main button', { hasText: 'Dateien' }); await s.kommt('Dateien'); if (name !== 'Dateien') { await s.klick('.sheet .tabs button', { hasText: new RegExp(`^\\s*${name}\\s*$`) }); await page.waitForTimeout(700); } },
    close: () => ctx.close(),
  };
  return s;
}

/** Opens the account sheet on the desktop (the button's name differs between builds: it is the one with the person or the initial). */
async function kontoAuf(s) { await s.geh('#/start', 600); await klick(s.page.locator('.stage .ui .topbar button').filter({ has: s.page.locator('.topbar__initial, svg') }).last(), 'the account button of the top bar'); await s.kommt('the account sheet'); }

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
  // round 3 ("the worlds"): what a person sees every day. Scenes that open something new try it and stay where they are on the older build.
  runde3: [
    { id: 'heute', titel: 'Heute', format: 'd2000', was: 'Weniger Felder, die mehr sagen: Aufgaben in der Reihenfolge des Tages mit Platz für fünf Zeilen, „Als Nächstes“, ein Satz für den Tag.', tun: (s) => s.geh('#/heute', 1400) },
    { id: 'heute-leer', titel: 'Heute, leere Werkstatt', format: 'd2000', leer: true, was: 'In der leeren Werkstatt bleiben nur Felder, die etwas zu sagen haben, mit einem einzigen Hauptknopf.', tun: (s) => s.geh('#/heute', 1400) },
    { id: 'projekte', titel: 'Projekte', format: 'd2000', was: 'Die Reihe sagt, wo man steht, der Filter wählt wirklich aus, die Schilder zeigen Fortschritt und laufende Drucke.', tun: (s) => s.geh('#/projekte', 1400) },
    { id: 'alle-inseln', titel: 'Projekte: Alle Inseln', format: 'd2000', was: 'Neu: alle Projekte auf einen Blick, mit Suche und Reihenfolge (Taste A).', tun: async (s) => { await s.geh('#/projekte', 900); await s.page.keyboard.press('a'); await s.page.waitForTimeout(1500); } },
    { id: 'archiv', titel: 'Archiv', format: 'd2000', was: 'Die Galerie zeigt ganze Karten mit Namen, Filter bleiben stehen, die Zeitreise lässt sich antippen.', tun: (s) => s.geh('#/archiv', 1400) },
    { id: 'druck', titel: '3D-Druck', format: 'd2000', was: 'Die Welt folgt dem Druck, der dich braucht. Die rechte Spalte schneidet nichts mehr ab.', tun: (s) => s.geh('#/druck', 1400) },
    { id: 'druck-leer', titel: '3D-Druck, leere Werkstatt', format: 'd2000', leer: true, was: 'Kein erfundener Druck mehr in der eigenen Werkstatt.', tun: (s) => s.geh('#/druck', 1400) },
    { id: 'material', titel: 'Material', format: 'd2000', was: 'Der ganze Bestand auf einen Blick: Rollenwand oder Karten, echte Suche, Marken für „wenig“ und „trocknet“.', tun: (s) => s.geh('#/material', 1400) },
    { id: 'wetter', titel: 'Wetter', format: 'd2000', was: 'Ein Satz zum Tag, Warnungen oben, Kurve und Stundenkacheln auf derselben Zeitachse, Rat zum Drucken nur noch, wo er stimmt.', tun: (s) => s.geh('#/wetter', 1400) },
    { id: 'wetter-nacht', titel: 'Wetter, nachts', format: 'd2000', zeit: 'nacht', ton: 'dunkel', was: 'Dasselbe bei Nacht im dunklen Ton.', tun: (s) => s.geh('#/wetter', 1400) },
    { id: 'handy-heute', titel: 'Heute am Handy', format: 'h390', was: 'Aufgaben in der Reihenfolge des Tages, Termine der Projekte, Abhaken mit „Rückgängig“.', tun: (s) => s.geh('#/heute', 1200) },
    { id: 'handy-start', titel: 'Start am Handy', format: 'h390', was: '„Als Nächstes“ nennt Aufgaben, Termine und Wartung der nächsten Tage.', tun: (s) => s.geh('#/start', 1200) },
    { id: 'handy-wetter', titel: 'Wetter am Handy', format: 'h390', was: 'Der Wettersatz oben, Warnungen zuerst, Diagramme lassen sich wieder frei scrollen.', tun: (s) => s.geh('#/wetter', 1200) },
  ],
  // round 4 (wave B: shell and foundation): the phone, the search, sizes and tone, the brass instruments.
  runde4: [
    { id: 'druck', titel: '3D-Druck: Messinginstrumente', format: 'd2000', was: 'Fortschritt, Düse, Bett, Kammer und Feuchte im AMS als Instrumente aus einer Familie mit der Inseluhr.', tun: (s) => s.geh('#/druck', 1400) },
    { id: 'druck-nacht', titel: '3D-Druck, nachts', format: 'd2000', zeit: 'nacht', ton: 'dunkel', was: 'Dieselben Instrumente im dunklen Ton.', tun: (s) => s.geh('#/druck', 1400) },
    { id: 'suche', titel: 'Suche', format: 'd2000', was: 'Die leere Suche beginnt mit „Jetzt“: was gerade läuft und was als Nächstes dran ist.', tun: async (s) => { await s.geh('#/heute', 900); await s.page.keyboard.press('Control+k'); await s.page.waitForTimeout(1200); } },
    { id: 'heute', titel: 'Heute', format: 'd2000', was: 'Größere kleine Schrift, kürzere Sätze, dieselbe Ruhe.', tun: (s) => s.geh('#/heute', 1400) },
    { id: 'laptop', titel: 'Kleiner Laptop (1366 × 768)', format: 'd1366', was: 'Die feste Bühne schnitt hier Felder ab. Jetzt fließt die Seite, das Hauptfeld kommt zuerst.', tun: (s) => s.geh('#/heute', 1400) },
    { id: 'laptop-druck', titel: '3D-Druck am kleinen Laptop', format: 'd1366', was: 'Dasselbe in der Druckwelt.', tun: (s) => s.geh('#/druck', 1400) },
    { id: 'abend', titel: 'Sonnenuntergang, Einstellung „Automatisch“', format: 'd2000', zeit: '2026-11-13T16:32:00+01:00', ton: 'auto', was: 'Dunkel wird die App von selbst nur noch in der blauen Stunde und nachts, nicht schon am Abend.', tun: (s) => s.geh('#/heute', 1400) },
    { id: 'handy-start', titel: 'Start am Handy', format: 'h390', was: '„Läuft gerade“ steht oben, die Inseln tragen Licht und Schild.', tun: (s) => s.geh('#/start', 1200) },
    { id: 'handy-heute', titel: 'Heute am Handy', format: 'h390', was: 'Der Jetzt-Streifen über der Leiste zeigt den laufenden Druck auf jeder Seite.', tun: (s) => s.geh('#/heute', 1200) },
    { id: 'handy-material', titel: 'Material am Handy', format: 'h390', was: 'Suche und Marken wie am Desktop, „+“ statt langer Knöpfe.', tun: (s) => s.geh('#/material', 1200) },
    { id: 'handy-projekte', titel: 'Projekte am Handy', format: 'h390', was: 'Zeilen mit größerer Schrift und größeren Tippflächen.', tun: (s) => s.geh('#/projekte', 1200) },
    { id: 'tablet', titel: 'Tablet hochkant (820 × 1180)', format: 't820', was: 'Zwei Spalten statt einer gedehnten Handyseite.', tun: (s) => s.geh('#/heute', 1200) },
  ],
  // round 5 (wave C: the day, the bench, the door). The second step of the sign-in needs an account and is not in this set.
  runde5: [
    { id: 'heute', titel: 'Heute', format: 'd2000', was: 'Ein Band „Dein Tag“ ersetzt drei Felder. Die Aufgaben stehen ganz da, nichts rollt mehr.', tun: (s) => s.geh('#/heute', 1600) },
    { id: 'heute-nacht', titel: 'Heute, nachts', format: 'd1920', zeit: 'nacht', ton: 'dunkel', was: 'Das Band reicht bis in den Morgen, mit Sonnenaufgang und den Temperaturen der Nacht.', tun: (s) => s.geh('#/heute', 1600) },
    { id: 'druck', titel: '3D-Druck: die Druckerbank', format: 'd2000', was: 'Je Drucker eine Kachel mit Druckuhr und genau einer Tat. Der Druckplan ist ein Band über 24 Stunden.', tun: (s) => s.geh('#/druck', 1600) },
    { id: 'wetter', titel: 'Wetter: Für die Werkstatt', format: 'd2000', was: 'Drei Antworten statt Tabellen: mit Sonne drucken, lüften, draußen lackieren. Die Nacht steht als Himmelsband unter den Stunden.', tun: (s) => s.geh('#/wetter', 1600) },
    { id: 'rolle', titel: 'Bogen einer Rolle', format: 'd2000', was: 'Die Lebenslinie zeigt, wann wie viel Filament verbraucht wurde und wie lange es noch reicht.', tun: async (s) => { await s.geh('#/material', 1200); await s.klick(s.page.locator('.stage .ui button, .stage .ui [role="button"]').filter({ hasText: 'PETG Schwarz' }).first()); await s.page.waitForTimeout(1200); } },
    { id: 'laptop', titel: 'Heute am kleinen Laptop', format: 'd1366', was: 'Aufgaben, Drucke und Wetter stehen auf der ersten Seite.', tun: (s) => s.geh('#/heute', 1400) },
    { id: 'handy-heute', titel: 'Heute am Handy', format: 'h390', was: 'Der Tag als schmales Band über den Aufgaben.', tun: (s) => s.geh('#/heute', 1200) },
    { id: 'handy-wetter', titel: 'Wetter am Handy', format: 'h390', was: 'Die Wetterinsel sitzt an der Karte, die Antworten für die Werkstatt kommen gleich danach.', tun: (s) => s.geh('#/wetter', 1200) },
    { id: 'handy-material', titel: 'Material am Handy', format: 'h390', was: 'Auch diese Seite hat ihre Insel.', tun: (s) => s.geh('#/material', 1200) },
    { id: 'handy-mehr', titel: '„Mehr“ am Handy', format: 'h390', was: 'Material und Archiv mit ihren Inseln, die Drucker mit ihrer Uhr.', tun: (s) => s.geh('#/mehr', 1200) },
  ],
  // round 6 (wave D): the opened project, the archive as a shelf of works, the spool shelf, the start sentence
  runde6: [
    { id: 'projekt', titel: 'Geöffnetes Projekt', format: 'd2000', was: 'Aus elf kleinen Feldern werden vier. Ein Hauptfeld sagt, was es ist, wie weit es ist und was als Nächstes kommt. Die Insel ist deutlich größer.', tun: (s) => s.geh('#/projekte/p-bewaesserung', 1600) },
    { id: 'archiv', titel: 'Archiv: die Werkschau', format: 'd2000', was: 'Ein Regal mit deinen fertigen Teilen, groß, mit dem, was du dabei gelernt hast. Darunter das Jahr als Linie.', tun: (s) => s.geh('#/archiv', 1600) },
    { id: 'material', titel: 'Material: das Regal', format: 'd2000', was: 'Die Rollen stehen im Regal, so voll, wie sie sind. Daneben steht nur noch, was fehlt.', tun: (s) => s.geh('#/material', 1600) },
    { id: 'projekte', titel: 'Projekte', format: 'd2000', was: 'Die blassen Seitenfelder sind weg, der nächste Schritt steht im Hauptfeld. Filter kommen erst ab acht Projekten.', tun: (s) => s.geh('#/projekte', 1600) },
    { id: 'start', titel: 'Start', format: 'd2000', was: 'Unter dem Wochentag steht ein Satz über deine Werkstatt. Er führt zu dem, was er nennt.', tun: (s) => s.geh('#/start', 1600) },
    { id: 'projekt-nacht', titel: 'Geöffnetes Projekt, nachts', format: 'd1920', zeit: 'nacht', ton: 'dunkel', was: 'Dasselbe Projekt am Abend.', tun: (s) => s.geh('#/projekte/p-sensorhalter', 1600) },
    { id: 'handy-start', titel: 'Start am Handy', format: 'h390', was: 'Der Satz zum Tag steht in der Karte, alle sechs Inseln sind ohne Wischen zu sehen.', tun: (s) => s.geh('#/start', 1200) },
    { id: 'handy-projekt', titel: 'Projekt am Handy', format: 'h390', was: 'Weg, nächster Schritt und Zahlen stehen auf der ersten Seite.', tun: (s) => s.geh('#/projekte/p-bewaesserung', 1200) },
    { id: 'handy-material', titel: 'Material am Handy', format: 'h390', was: 'Dasselbe Regal, ein Brett je Material.', tun: (s) => s.geh('#/material', 1200) },
    { id: 'handy-archiv', titel: 'Archiv am Handy', format: 'h390', was: 'Dein Jahr in vier Zahlen, darunter die fertigen Teile groß.', tun: (s) => s.geh('#/archiv', 1200) },
  ],
  // round 7 (round 5 of the work, waves E1 to E3): the lighter glass, the print sheets, the phone
  runde7: [
    { id: 'heute', titel: 'Heute', format: 'd2000', was: 'Das Glas ist heller. Der nächste Druck hat seine eigene Zeile, und sein Name steht ganz da.', tun: (s) => s.geh('#/heute', 1600) },
    { id: 'start', titel: 'Start', format: 'd2000', was: 'Die Tageskarte und die Namen der Inseln sind größer und besser zu lesen.', tun: (s) => s.geh('#/start', 1600) },
    { id: 'druck', titel: '3D-Druck', format: 'd2000', was: 'Drei Felder auf einem Raster: AMS, Druckerbank und Plan. Die grauen Flecken hinter Druckern und Rollen sind weg.', tun: (s) => s.geh('#/druck', 1600) },
    { id: 'wetter', titel: 'Wetter', format: 'd2000', was: 'Helles Glas, und überall gilt dasselbe Sonnenfenster.', tun: (s) => s.geh('#/wetter', 1600) },
    { id: 'projekte', titel: 'Projekte', format: 'd2000', was: 'Die Berge stehen nicht mehr scharf hinter der Schrift.', tun: (s) => s.geh('#/projekte', 1600) },
    { id: 'archiv', titel: 'Archiv', format: 'd2000', was: 'Die Namen stehen auf einer Linie, das Jahr hat ein eigenes Feld.', tun: (s) => s.geh('#/archiv', 1600) },
    { id: 'druck-planen', titel: 'Druck planen', format: 'd2000', was: 'Eine Druckdatei füllt den Bogen selbst aus. Ein Druck kann mehrere Rollen haben.', tun: async (s) => { await s.geh('#/projekte/p-sensorhalter', 1200); await s.klick('.stage .ui button', { hasText: /^\s*Mehr\s*$/ }); await s.page.waitForTimeout(500); await s.klick('.mehrmenue__liste button, [role="menuitem"]', { hasText: /Druck/ }); await s.kommt('the print form'); await s.page.waitForTimeout(700); } },
    { id: 'heute-nacht', titel: 'Heute, nachts', format: 'd1920', zeit: 'nacht', ton: 'dunkel', was: 'Die dunkle Ansicht bleibt dunkel und bekommt dieselbe Ordnung.', tun: (s) => s.geh('#/heute', 1600) },
    { id: 'laptop', titel: '3D-Druck am kleinen Laptop', format: 'd1366', was: 'Die Suche steht in der Mitte, die Schilder passen auf ihre Inseln.', tun: (s) => s.geh('#/druck', 1400) },
    { id: 'handy-start', titel: 'Start am Handy', format: 'h390', was: 'Unten steht ein rundes Plus: Aufgabe, Druck, Rolle und mehr, von jeder Seite.', tun: (s) => s.geh('#/start', 1200) },
    { id: 'handy-heute', titel: 'Heute am Handy', format: 'h390', was: 'Aufgaben lassen sich mit einem Wisch abhaken.', tun: (s) => s.geh('#/heute', 1200) },
    { id: 'handy-druck', titel: '3D-Druck am Handy', format: 'h390', was: 'Eine Karte je Drucker, höchstens ein Knopf darin.', tun: (s) => s.geh('#/druck', 1200) },
  ],
  // round 8: the main site, as it was from the middle of December and as it is after the move (both with the sample workshop)
  runde8: [
    { id: 'start', titel: 'Start', format: 'd2000', was: 'Jede Insel trägt ein Schild mit dem, was gerade zählt. Ein Satz unter dem Wochentag sagt, was ansteht.', tun: (s) => s.geh('#/start', 1600) },
    { id: 'heute', titel: 'Heute', format: 'd2000', was: 'Das Band „Dein Tag“ zeigt Drucke, Termine, Sonne und Nacht auf einen Blick.', tun: (s) => s.geh('#/heute', 1600) },
    { id: 'projekte', titel: 'Projekte', format: 'd2000', was: 'Der nächste Schritt steht im Hauptfeld.', tun: (s) => s.geh('#/projekte', 1600) },
    { id: 'projekt', titel: 'Geöffnetes Projekt', format: 'd2000', was: 'Ein Hauptfeld mit Weg und nächstem Schritt statt vieler kleiner Felder, die Insel ist größer.', tun: (s) => s.geh('#/projekte/p-sensorhalter', 1600) },
    { id: 'druck', titel: '3D-Druck', format: 'd2000', was: 'Je Drucker eine Kachel mit Messinguhr, daneben AMS und Druckplan.', tun: (s) => s.geh('#/druck', 1600) },
    { id: 'material', titel: 'Material', format: 'd2000', was: 'Die Rollen stehen im Regal, so voll, wie sie sind.', tun: (s) => s.geh('#/material', 1600) },
    { id: 'wetter', titel: 'Wetter', format: 'd2000', was: 'Drei Antworten für die Werkstatt: mit Sonne drucken, lüften, draußen lackieren.', tun: (s) => s.geh('#/wetter', 1600) },
    { id: 'archiv', titel: 'Archiv', format: 'd2000', was: 'Eine Werkschau mit deinen fertigen Teilen, darunter das Jahr.', tun: (s) => s.geh('#/archiv', 1600) },
    { id: 'heute-nacht', titel: 'Heute, nachts', format: 'd1920', zeit: 'nacht', ton: 'dunkel', was: 'Dieselbe Seite am Abend, in der dunklen Ansicht.', tun: (s) => s.geh('#/heute', 1600) },
    { id: 'laptop', titel: 'Heute am kleinen Laptop', format: 'd1366', was: 'Aufgaben, Drucke und Wetter stehen auf der ersten Seite.', tun: (s) => s.geh('#/heute', 1400) },
    { id: 'handy-start', titel: 'Start am Handy', format: 'h390', was: 'Alle Inseln auf einen Blick, unten ein Plus für alles Neue.', tun: (s) => s.geh('#/start', 1200) },
    { id: 'handy-heute', titel: 'Heute am Handy', format: 'h390', was: 'Der Tag als Band, der laufende Druck als Streifen über der Leiste.', tun: (s) => s.geh('#/heute', 1200) },
    { id: 'handy-projekt', titel: 'Projekt am Handy', format: 'h390', was: 'Weg, nächster Schritt und Zahlen stehen auf der ersten Seite.', tun: (s) => s.geh('#/projekte/p-sensorhalter', 1200) },
    { id: 'handy-material', titel: 'Material am Handy', format: 'h390', was: 'Das Regal, ein Brett je Material.', tun: (s) => s.geh('#/material', 1200) },
  ],
  // round 9: the glass is glass again (thin panes, the scene shows through), islands and landscape lighter and fuller in colour
  runde9: [
    { id: 'start', titel: 'Start', format: 'd2000', was: 'Himmel und Inseln sind heller und farbiger. Die Felder sind wieder Glas: Man sieht die Landschaft durch.', tun: (s) => s.geh('#/start', 1600) },
    { id: 'heute', titel: 'Heute', format: 'd2000', was: 'Durch „Aufgaben heute“ und „Aktive Drucke“ scheinen die Berge. Die Kanten fangen das Licht.', tun: (s) => s.geh('#/heute', 1600) },
    { id: 'wetter', titel: 'Wetter', format: 'd2000', was: 'Vorher weiße Karten, jetzt Scheiben mit Himmel und Fels dahinter.', tun: (s) => s.geh('#/wetter', 1600) },
    { id: 'druck', titel: '3D-Druck', format: 'd2000', was: 'Die Insel leuchtet kräftiger, die Felder unten sind Glas über den Wolken.', tun: (s) => s.geh('#/druck', 1600) },
    { id: 'material', titel: 'Material', format: 'd2000', was: 'Das Regal steht in einer Scheibe statt auf einer weißen Karte.', tun: (s) => s.geh('#/material', 1600) },
    { id: 'archiv', titel: 'Archiv', format: 'd2000', was: 'Die Werkschau liegt auf Glas, der Baum der Insel ist grüner.', tun: (s) => s.geh('#/archiv', 1600) },
    { id: 'projekt', titel: 'Geöffnetes Projekt', format: 'd2000', was: 'Hauptfeld, Aufgaben und Mappe lassen die Landschaft durch.', tun: (s) => s.geh('#/projekte/p-sensorhalter', 1600) },
    { id: 'einstellungen', titel: 'Bogen Einstellungen', format: 'd2000', was: 'Auch ein offener Bogen ist Glas: Der Himmel scheint durch.', tun: async (s) => { await s.geh('#/heute'); await s.klick('.stage .ui [aria-label="Einstellungen"]'); await s.kommt('Einstellungen'); } },
    { id: 'wetter-abend', titel: 'Wetter am Abend', format: 'd2000', zeit: 'abend', was: 'Die goldene Stunde behält ihre Stimmung und wird etwas wärmer.', tun: (s) => s.geh('#/wetter', 1600) },
    { id: 'heute-nacht', titel: 'Heute, nachts, helle Ansicht', format: 'd1920', zeit: 'nacht', was: 'Nachts waren die hellen Felder weiße Blöcke. Jetzt sind sie Glas im Mondlicht.', tun: (s) => s.geh('#/heute', 1600) },
    { id: 'handy-start', titel: 'Start am Handy', format: 'h390', was: 'Der Hintergrund ist heller und farbiger, die Karten sind Glas.', tun: (s) => s.geh('#/start', 1200) },
    { id: 'handy-heute', titel: 'Heute am Handy', format: 'h390', was: 'Durch die Karten sieht man See und Berge.', tun: (s) => s.geh('#/heute', 1200) },
    { id: 'handy-material', titel: 'Material am Handy', format: 'h390', was: 'Das Regal in einer Scheibe, der See dahinter leuchtet.', tun: (s) => s.geh('#/material', 1200) },
    { id: 'handy-projekte', titel: 'Projekte am Handy', format: 'h390', was: 'Die kleinen Inseln der Projekte sind heller.', tun: (s) => s.geh('#/projekte', 1200) },
  ],
  // round 10: the night of 2 January: the remaining closed surfaces are glass, the dark tone shows the scene by day, dawn and low sun keep small text readable
  runde10: [
    { id: 'start', titel: 'Start', format: 'd2000', was: 'Tageskarte und Spruchkarte lassen Himmel und Landschaft durch, die Kopfleiste ist Glas.', tun: (s) => s.geh('#/start', 1600) },
    { id: 'projekt', titel: 'Geöffnetes Projekt', format: 'd2000', was: 'Kacheln, Etiketten und Reiter liegen nicht mehr als weiße Kästchen auf dem Glas.', tun: (s) => s.geh('#/projekte/p-sensorhalter', 1600) },
    { id: 'einstellungen', titel: 'Bogen Einstellungen', format: 'd2000', was: 'Die Reihen zum Wählen und der Fuß des Bogens sind dünnes Glas.', tun: async (s) => { await s.geh('#/heute'); await s.klick('.stage .ui [aria-label="Einstellungen"]'); await s.kommt('Einstellungen'); } },
    { id: 'wetter-daemmerung', titel: 'Wetter in der Dämmerung', format: 'd2000', zeit: '2026-07-15T06:20:00+02:00', was: 'Vor Sonnenaufgang war kleine Schrift zu schwach (4,15 zu 1). Jetzt trägt das Glas dort mehr.', tun: (s) => s.geh('#/wetter', 1600) },
    { id: 'heute-dunkel', titel: 'Heute, dunkle Ansicht am Tag', format: 'd2000', ton: 'dunkel', was: 'Die dunklen Felder waren geschlossene Platten. Jetzt scheinen Wolken und Berge durch.', tun: (s) => s.geh('#/heute', 1600) },
    { id: 'druck-dunkel', titel: '3D-Druck, dunkle Ansicht am Tag', format: 'd2000', ton: 'dunkel', was: 'Dasselbe in der Druckwelt.', tun: (s) => s.geh('#/druck', 1600) },
    { id: 'leer-start', titel: 'Leere Werkstatt: Start', format: 'd2000', leer: true, was: 'Die ersten Schritte führen jetzt auch ohne Ort bis zum ersten Druck.', tun: (s) => s.geh('#/start', 1600) },
    { id: 'handy-mehr', titel: 'Mehr am Handy', format: 'h390', was: 'Sechs fast weiße Platten waren es. Jetzt sieht man den See durch die Kacheln.', tun: (s) => s.geh('#/mehr', 1200) },
    { id: 'handy-heute', titel: 'Heute am Handy', format: 'h390', was: 'Der Streifen des laufenden Drucks und der untere Rand sind Glas.', tun: (s) => s.geh('#/heute', 1200) },
    { id: 'handy-start', titel: 'Start am Handy', format: 'h390', was: 'Die Tageskarte zeigt den Himmel.', tun: (s) => s.geh('#/start', 1200) },
    { id: 'handy-heute-dunkel', titel: 'Heute am Handy, dunkle Ansicht', format: 'h390', ton: 'dunkel', was: 'Auch die dunklen Karten lassen am Tag mehr durch.', tun: (s) => s.geh('#/heute', 1200) },
    { id: 'handy-leer', titel: 'Leere Werkstatt am Handy', format: 'h390', leer: true, was: 'Der erste Tag am Handy.', tun: (s) => s.geh('#/heute', 1200) },
  ],
  // round 2 ("the way in"): the sign-in page of a private site, the welcome, the account sheet, the workshops, the connection.
  // Needs two servers and an account on each (see the head).
  runde2: [
    { id: 'tor', titel: 'Tor (Anmeldeseite)', format: 'd1920', roh: 'tor', was: 'Die Anmeldeseite war eine fremde dunkle Seite. Jetzt ist sie die Tür der Werkstatt: Wolkenmeer, Insel, Glas.', tun: async () => {} },
    { id: 'tor-nacht', titel: 'Tor, dunkle Einstellung', format: 'd1920', roh: 'tor', ton: 'dunkel', was: 'Mit dunkler Systemeinstellung zeigt das Tor die Nacht. Vorher sah es immer gleich aus.', tun: async () => {} },
    { id: 'handy-tor', titel: 'Tor am Handy', format: 'h390', roh: 'tor', was: 'Felder mit 16 px Schrift, Insel über der Karte, großer Knopf.', tun: async () => {} },
    { id: 'handy-tor-fehler', titel: 'Tor: falsches Passwort', format: 'h390', roh: 'tor', was: 'Die Meldung steht als ganzer Satz an festem Platz, die Seite springt nicht.', tun: async (s) => { await s.page.locator('#e').fill('niemand@example.com'); await s.page.locator('#p').fill('falsch-falsch'); await s.page.locator('#p').press('Enter'); await s.page.waitForTimeout(2500); } },
    { id: 'willkommen', titel: 'Erster Besuch', format: 'd2000', erst: true, was: 'Das Willkommen war ein schmaler Zettel am Rand. Jetzt sagt es, was die App ist, und nennt das Konto.', tun: async (s) => { await s.page.waitForTimeout(1500); } },
    { id: 'handy-willkommen', titel: 'Erster Besuch am Handy', format: 'h390', erst: true, was: 'Dasselbe am Handy.', tun: async (s) => { await s.page.waitForTimeout(1500); } },
    { id: 'konto-anmelden', titel: 'Konto: Anmelden', format: 'd2000', leer: true, was: 'Eigener Titel, Fokus im ersten Feld, Passwort auf Wunsch sichtbar, klare Wege zu „Neues Konto“ und „Passwort vergessen“.', tun: async (s) => { await kontoAuf(s); } },
    { id: 'handy-konto-anmelden', titel: 'Konto: Anmelden am Handy', format: 'h390', leer: true, was: 'Der Hauptknopf steht im Fuß, die zwei Wege sind echte Knöpfe mit 40 px.', tun: async (s) => { await s.menue('Konto'); } },
    { id: 'start-angemeldet', titel: 'Angemeldet: eigene Werkstatt', format: 'd2000', konto: 0, was: 'Der Chip nennt die offene Werkstatt, am Konto-Knopf sitzt das Zeichen der Verbindung.', tun: async (s) => { await s.geh('#/start', 1500); } },
    { id: 'konto-angemeldet', titel: 'Konto: angemeldet', format: 'd2000', konto: 0, was: 'Ruhiger Bogen: wer, welche Werkstatt, der Zustand in einer Zeile. Die Werkstatt-Verwaltung ist ausgezogen.', tun: async (s) => { await kontoAuf(s); } },
    { id: 'werkstatt', titel: 'Werkstatt verwalten', format: 'd2000', konto: 0, was: 'Vorher ein Block im Konto-Bogen, jetzt ein eigener Bogen mit Mitgliedern, Einladungen und Speicher.', tun: async (s, seite) => { await kontoAuf(s); if (seite === 'nachher') { await s.klick('.sheet .konto-zeile', { hasText: 'Werkstatt' }); await s.page.waitForTimeout(900); await s.kommt('Werkstatt'); } else await s.page.locator('.sheet__body').last().evaluate((e) => { e.scrollTop = 99999; }); await s.page.waitForTimeout(500); } },
    { id: 'handy-werkstatt', titel: 'Werkstatt am Handy', format: 'h390', konto: 0, was: 'Zeilen, die in 390 px passen, Tippziele mit 40 px.', tun: async (s, seite) => { await s.menue('Konto'); if (seite === 'nachher') { await s.klick('.sheet .konto-zeile', { hasText: 'Werkstatt' }); await s.page.waitForTimeout(900); await s.kommt('Werkstatt'); } else await s.page.locator('.sheet__body').last().evaluate((e) => { e.scrollTop = 99999; }); await s.page.waitForTimeout(500); } },
    { id: 'ohne-netz', titel: 'Server nicht erreichbar', format: 'd2000', konto: 0, was: 'Vorher wirkte man abgemeldet und der Bogen sagte Falsches. Jetzt steht da, dass nur die Verbindung fehlt.', tun: async (s) => { await s.geh('#/start', 800); await s.page.route('**/api/**', (r) => r.abort()); await s.page.evaluate(() => window.dispatchEvent(new Event('offline'))); await s.page.waitForTimeout(6000); await kontoAuf(s); } },
  ],
  // the app as it stands, for a design tool: the worlds, two sheets, the phone, and the sign-in page of a private site (--tor).
  // Desktop at 1920x1080: there the app does not zoom its panels (a design tool does not know CSS zoom).
  figma: [
    { id: 'start', titel: 'Start', format: 'd1920', tun: (s) => s.geh('#/start', 1500) },
    { id: 'heute', titel: 'Heute', format: 'd1920', tun: (s) => s.geh('#/heute', 1500) },
    { id: 'projekte', titel: 'Projekte', format: 'd1920', tun: (s) => s.geh('#/projekte', 1500) },
    { id: 'projekt', titel: 'Geöffnetes Projekt', format: 'd1920', tun: (s) => s.projekt() },
    { id: 'druck', titel: '3D-Druck', format: 'd1920', tun: (s) => s.geh('#/druck', 1500) },
    { id: 'material', titel: 'Material', format: 'd1920', tun: (s) => s.geh('#/material', 1500) },
    { id: 'wetter', titel: 'Wetter', format: 'd1920', tun: (s) => s.geh('#/wetter', 1500) },
    { id: 'archiv', titel: 'Archiv', format: 'd1920', tun: (s) => s.geh('#/archiv', 1500) },
    { id: 'start-nacht', titel: 'Start, nachts im dunklen Ton', format: 'd1920', ton: 'dunkel', zeit: 'nacht', tun: (s) => s.geh('#/start', 1500) },
    { id: 'einstellungen', titel: 'Bogen Einstellungen', format: 'd1920', tun: async (s) => { await s.geh('#/start'); await s.klick('.stage .ui [aria-label="Einstellungen"]'); await s.kommt('Einstellungen'); } },
    { id: 'rolle-neu', titel: 'Bogen Neue Rolle', format: 'd1920', tun: async (s) => { await s.geh('#/material'); await s.klick(s.page.locator('.stage .ui button').filter({ hasText: /^\s*Neue Rolle\s*$/ })); await s.kommt('Neue Rolle'); } },
    { id: 'handy-start', titel: 'Handy Start', format: 'h390', tun: (s) => s.geh('#/start', 1500) },
    { id: 'handy-heute', titel: 'Handy Heute', format: 'h390', tun: (s) => s.geh('#/heute', 1500) },
    { id: 'handy-projekte', titel: 'Handy Projekte', format: 'h390', tun: (s) => s.geh('#/projekte', 1500) },
    { id: 'handy-projekt', titel: 'Handy Projekt', format: 'h390', tun: (s) => s.projekt() },
    { id: 'handy-wetter', titel: 'Handy Wetter', format: 'h390', tun: (s) => s.geh('#/wetter', 1500) },
    { id: 'handy-mehr', titel: 'Handy Mehr', format: 'h390', tun: (s) => s.geh('#/mehr', 1500) },
    { id: 'handy-bearbeiten', titel: 'Handy Projekt bearbeiten', format: 'h390', tun: async (s) => { await s.projekt(); await s.klick(s.page.locator('.m-main button', { hasText: /^\s*Bearbeiten\s*$/ })); await s.kommt('Bearbeiten'); } },
    { id: 'tor', titel: 'Tor heute', format: 'd1920', roh: 'tor', tun: async () => {} },
    { id: 'handy-tor', titel: 'Handy Tor heute', format: 'h390', roh: 'tor', tun: async () => {} },
  ],
};

// ---- freezing a page into one file ----
// Runs in the page. What a tool without the app needs: the look as text. Media and supports rules are decided here (the tool's
// own window is not ours), viewport units become px, pictures are redrawn as WebP (AVIF is not read everywhere) and put
// into the file, fonts too. Canvases are dropped (start the browser without WebGL and the app paints its plain glass instead).
async function frieren(page, W, H) {
  return page.evaluate(async ({ W, H }) => {
    const cache = new Map();
    const lesen = (blob) => new Promise((ok) => { const f = new FileReader(); f.onload = () => ok(String(f.result)); f.onerror = () => ok(''); f.readAsDataURL(blob); });
    // a picture as WebP data, at most `max` px wide (0: as it is)
    const bild = async (url, max = 0) => {
      const key = url + '|' + max; if (cache.has(key)) return cache.get(key);
      let d = '';
      try {
        const img = new Image(); img.crossOrigin = 'anonymous'; img.src = url; await img.decode();
        const k = max && img.naturalWidth > max ? max / img.naturalWidth : 1;
        const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(img.naturalWidth * k)); c.height = Math.max(1, Math.round(img.naturalHeight * k));
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); d = c.toDataURL('image/webp', 0.88);
      } catch { d = ''; }
      cache.set(key, d); return d;
    };
    const datei = async (url) => {   // any other file (a font) as it is
      if (cache.has(url)) return cache.get(url); let d = '';
      try { d = await lesen(await (await fetch(url)).blob()); } catch { d = ''; }
      cache.set(url, d); return d;
    };
    const px = (text) => text.replace(/(-?\d*\.?\d+)(dvw|svw|lvw|vw|dvh|svh|lvh|vh|vmin|vmax)\b/g, (_, n, u) => `${Math.round(+n * (u.endsWith('w') ? W : u.endsWith('h') ? H : u === 'vmin' ? Math.min(W, H) : Math.max(W, H))) / 100}px`);
    const urls = async (text, base, font) => {
      const found = [...text.matchAll(/url\(\s*(['"]?)([^'")]+)\1\s*\)/g)];
      for (const m of found) { if (m[2].startsWith('data:') || m[2].startsWith('#')) continue; let abs; try { abs = new URL(m[2], base).href; } catch { continue; } const d = font ? await datei(abs) : await bild(abs, Math.min(2600, 2 * W)); text = text.split(m[0]).join(d ? `url("${d}")` : 'none'); }
      return text;
    };
    // 1. the stylesheet, flat
    const out = [];
    // one rule as text; a rule that holds others (a container query, a layer, a nested rule) is rebuilt around its children, so a
    // media query inside it is decided here as well
    const text = async (r, base) => {
      if (r instanceof CSSMediaRule) return matchMedia(r.conditionText).matches ? (await kinder(r.cssRules, base)).join('\n') : '';
      if (r instanceof CSSSupportsRule) return CSS.supports(r.conditionText) ? (await kinder(r.cssRules, base)).join('\n') : '';
      if (r instanceof CSSImportRule) { try { return (await kinder(r.styleSheet.cssRules, r.styleSheet.href || base)).join('\n'); } catch { return ''; } }
      if (r instanceof CSSFontFaceRule) { const fam = r.style.getPropertyValue('font-family').replace(/['"]/g, ''); return [...document.fonts].some((f) => f.status === 'loaded' && f.family.replace(/['"]/g, '') === fam) ? urls(r.cssText, base, true) : ''; }   // every cut of a family that is in use (a few hundred kB)
      if (r.cssRules && r.cssRules.length && !(r instanceof CSSKeyframesRule)) { const kopf = r.cssText.slice(0, r.cssText.indexOf('{')).trim(); const eigen = r.style ? await urls(px(r.style.cssText), base, false) : ''; return `${kopf} { ${eigen} ${(await kinder(r.cssRules, base)).join('\n')} }`; }
      return urls(px(r.cssText), base, false);
    };
    const kinder = async (rules, base) => { const t = []; for (const r of rules) { const x = await text(r, base); if (x) t.push(x); } return t; };
    for (const sh of document.styleSheets) { try { out.push(...await kinder(sh.cssRules, sh.href || location.href)); } catch { /* foreign sheet */ } }
    // 2. the page, without the app
    const live = [...document.querySelectorAll('*')];
    live.forEach((e, i) => e.setAttribute('data-fz', String(i)));
    const clone = document.documentElement.cloneNode(true);
    const von = (c) => live[+c.getAttribute('data-fz')];
    for (const c of [...clone.querySelectorAll('script, link, noscript, template, style, canvas, source, iframe')]) c.remove();
    // what cannot be seen is not a layer: hidden parts go (a night picture waiting at opacity 0, a closed menu)
    for (const c of [...clone.querySelectorAll('body [data-fz]')]) { if (!clone.contains(c)) continue; const e = von(c); const cs = getComputedStyle(e); if (cs.display === 'none' || cs.visibility === 'hidden' || +cs.opacity === 0) { c.remove(); continue; }
      // a design tool has no colour filter for a layer: a picture with drop-shadow or brightness came out as a grey box. Only blur stays.
      if (cs.filter !== 'none' && /drop-shadow|brightness|saturate|contrast|hue-rotate|sepia|grayscale/.test(cs.filter)) { const blur = (cs.filter.match(/blur\([^)]*\)/g) || []).join(' '); c.setAttribute('style', `${c.getAttribute('style') || ''};filter:${blur || 'none'} !important`); } }
    for (const c of [...clone.querySelectorAll('img')]) { const e = von(c); const r = e.getBoundingClientRect(); const d = e.currentSrc || e.src ? await bild(e.currentSrc || e.src, Math.min(2600, Math.max(64, Math.ceil(r.width * 2)))) : ''; if (!d) { c.remove(); continue; } c.setAttribute('src', d); for (const a of ['srcset', 'sizes', 'loading', 'decoding', 'fetchpriority']) c.removeAttribute(a); }
    for (const c of [...clone.querySelectorAll('video')]) { const e = von(c); let d = ''; try { const k = document.createElement('canvas'); k.width = e.videoWidth; k.height = e.videoHeight; k.getContext('2d').drawImage(e, 0, 0); d = k.toDataURL('image/webp', 0.88); } catch { d = e.poster ? await bild(e.poster) : ''; } const i = document.createElement('img'); if (d) i.setAttribute('src', d); i.className = c.className; i.setAttribute('style', c.getAttribute('style') || ''); c.replaceWith(i); }
    for (const c of [...clone.querySelectorAll('input, textarea, select')]) { const e = von(c); if (c.tagName === 'TEXTAREA') c.textContent = e.value; else if (c.tagName === 'SELECT') [...c.options].forEach((o, i) => { if (i === e.selectedIndex) o.setAttribute('selected', ''); else o.removeAttribute('selected'); }); else if (e.type === 'checkbox' || e.type === 'radio') { if (e.checked) c.setAttribute('checked', ''); else c.removeAttribute('checked'); } else if (e.type !== 'password' && e.type !== 'file') c.setAttribute('value', e.value); }
    for (const c of [...clone.querySelectorAll('[style]')]) c.setAttribute('style', await urls(px(c.getAttribute('style')), location.href, false));
    for (const c of [clone, ...clone.querySelectorAll('[data-fz]')]) c.removeAttribute('data-fz');
    live.forEach((e) => e.removeAttribute('data-fz'));
    // (cqw outside any container means the window: the page itself becomes the container, so another window changes nothing)
    const head = clone.querySelector('head'); const st = document.createElement('style');
    st.textContent = out.join('\n') + `\nhtml{width:${W}px;height:${H}px;overflow:hidden;container-type:size}body{width:${W}px;height:${H}px;margin:0;position:relative;overflow:hidden;transform:translate(0)}`;
    head.appendChild(st);
    return '<!DOCTYPE html>\n' + clone.outerHTML;
  }, { W, H });
}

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
if (o.standbild) {
  if (!o.aus) { console.error('--standbild needs --aus <ordner>'); process.exit(2); }
  const satz = SAETZE[o.satz || 'figma']; if (!satz) { console.error(`--satz: "${o.satz}" is none of ${Object.keys(SAETZE).join(' | ')}`); process.exit(2); }
  const nur = String(o.nur || '').split(',').map((x) => x.trim()).filter(Boolean); const dir = abs(o.aus); fs.mkdirSync(dir, { recursive: true });
  const browser = await pw.chromium.launch({ args: ['--disable-3d-apis'] });   // no WebGL: the app paints its plain glass, nothing lives in a canvas
  const liste = [];
  for (const sz of satz) {
    if (nur.length && !nur.includes(sz.id)) continue;
    const base = (sz.roh ? o[sz.roh] : o.standbild).replace(/\/$/, ''); if (!base) { console.log(`LEFT OUT ${sz.id}: no address given with --${sz.roh}`); continue; }
    let s = null;
    try {
      s = await auf(browser, base, sz); await sz.tun(s); const f = FORMAT[sz.format];
      const html = await frieren(s.page, f.w, f.h); fs.writeFileSync(path.join(dir, sz.id + '.html'), html);
      await s.page.screenshot({ path: path.join(dir, sz.id + '.jpg'), type: 'jpeg', quality: 70 });
      liste.push({ id: sz.id, titel: sz.titel, w: f.w, h: f.h, kb: Math.round(html.length / 1024) }); console.log(`ok ${sz.id} ${Math.round(html.length / 1024)} kB`);
    } catch (e) { console.log(`LEFT OUT ${sz.id}: ${String(e).split('\n')[0].slice(0, 200)}`); }
    finally { if (s) await s.close(); }
  }
  await browser.close(); fs.writeFileSync(path.join(dir, 'liste.json'), JSON.stringify(liste, null, 1)); console.log(`${liste.length} page${liste.length === 1 ? '' : 's'} in ${dir}`); process.exit(0);
}
if (!o.vorher || !o.nachher || !o.aus) { console.error('usage: node scripts/vergleich.mjs --vorher <adresse> --nachher <adresse> --aus <ordner> [--runde r1] [--titel "…"]   |   --seite <ordner>'); process.exit(2); }
if (!/^[a-z0-9-]+$/.test(o.runde)) { console.error('--runde: only a-z, 0-9 and "-"'); process.exit(2); }
const satz = SAETZE[o.satz || 'runde1']; if (!satz) { console.error(`--satz: "${o.satz}" is none of ${Object.keys(SAETZE).join(' | ')}`); process.exit(2); }
const nur = String(o.nur || '').split(',').map((x) => x.trim()).filter(Boolean);
const ziel = path.join(abs(o.aus), o.runde); for (const d of ['vorher', 'nachher']) fs.mkdirSync(path.join(ziel, d), { recursive: true });
const browser = await pw.chromium.launch();
const fertig = [];
for (const sz of satz) {
  if (nur.length && !nur.includes(sz.id)) continue;
  let gut = true, mass = null;
  for (const seiteName of ['vorher', 'nachher']) {
    let s = null;
    try {
      // (a plain page has its own address per side; a scene behind the sign-in takes its account of that side)
      const base = (sz.roh ? o[`${seiteName}-${sz.roh}`] : o[seiteName]).replace(/\/$/, ''); if (!base) throw new Error(`no address given with --${seiteName}-${sz.roh}`);
      let konto = null; if (sz.konto !== undefined) { const f = o[`${seiteName}-konto`]; if (!f) throw new Error(`no account file given with --${seiteName}-konto`); konto = JSON.parse(fs.readFileSync(abs(f), 'utf8'))[sz.konto]; if (!konto) throw new Error(`account ${sz.konto} is not in the file of --${seiteName}-konto`); }
      s = await auf(browser, base, { ...sz, konto }); await sz.tun(s, seiteName);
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
