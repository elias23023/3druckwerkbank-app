// The checks of the round "Hinter dem ersten Tipp" (29.12.): sheets, forms, the opened project, plus readability.
//
//   WASSER_APP=http://127.0.0.1:4173 node scripts/wasser/runde-2912.mjs [--nur <name>[,<name>]] [--erwarte-vorher] [--bilder <ordner>]
//
// A list of named checks; each prints one line per case: OK or FAIL, the case, the MEASURED numbers. Exit code 1 on any FAIL.
//   --nur             only these checks (names below, separated by commas)
//   --erwarte-vorher  the state BEFORE the round is being documented: nothing is inverted and nothing is weakened, the same
//                     lines are printed, but a FAIL does not end with exit code 1 (the table at the end says "vorher")
//   --bilder          a picture of every case goes into this folder (whole window, as the check left it)
//
// The checks (the demo workshop unless said otherwise; fixed clock 13.11.2026 12:40, made-up weather, nothing leaves the machine):
//   dock         opened project on the desktop, 2000x993 and 1920x1080, with 1, 3 and 8 open tasks: no panel ends below the top of the dock
//   fokus        "Neues Projekt", "Neue Rolle", "Gerät hinzufügen" opened and closed by keyboard: the focus is back on the opener,
//                .stage is never rolled sideways (scrollLeft 0 throughout, and still 0 on Start afterwards)
//   buehne       desktop, "Idee festhalten" on Start, the example and the empty real workshop: the browser is asked to centre a
//                button of the sheet's foot (what a focus on a half-shown control does, or a tool's click); soon after,
//                .stage stands at 0 again, and after every way out of the sheet (saved as an idea, Escape, the X) it
//                stands at 0 and the logo on Start where it stood
//   ziele        phone 390x844, eight sheets: every button, select, input and .check takes a finger on 40x40 px (asked with
//                elementFromPoint at the corners of that box, so an enlarged ::after counts and a neighbour lying over it does
//                not; a round control counts with the disc of 40 px, eight points on its edge; a failing line says why: too
//                small, beside the centre, or a corner that belongs to a neighbour);
//                no select or input that is written in has a font size under 16 px (iOS zooms the page otherwise)
//   laenge       phone: "Projekt bearbeiten" is at most 1900 px long; the settings have their four headings and a jump bar that rolls
//   platzhalter  an empty field of "Neue Rolle": the placeholder has at most 60 % of the contrast of a typed value and at least
//                3.5 to 1 itself (against the field's real ground, from a picture), light and dark, desktop and phone
//   symbole      light tone, Wetter and Heute on the desktop: no symbol in a panel under 3 to 1 against its real ground
//   drehen       820x1180: "Neue Rolle" open, text typed, turned to 1180x820 and back: the sheet and the text remain
//   fertig       phone: the sheets that bring no foot of their own (Hinweise, the menu, the project sheet, Konto, Bereich) have a
//                button "Fertig" at the foot that closes them
//   ort          the empty real workshop: "Ort wählen" opens a sheet called "Ort" (not the settings), a search result sets the
//                place and the sheet closes (the search is answered by this script)
//   naechstes    phone: the opened project shows a line beginning with "Als Nächstes" in the first 844 px, and a card "Bilder" (or, without a picture, the button "Foto")
//   hauptknopf   a fresh project (0 %, nothing done): its main button is not "Abschließen", desktop and phone
//
// A check whose thing is missing (no opener, no sheet, no dock) FAILS and says what was not found; it never passes empty.
import fs from 'node:fs'; import path from 'node:path';
import { pw, wetterRoute, APP, zeitOf, sharp, args, abs } from './lib.mjs';

const o = args({ nur: '', bilder: '' }, { flags: ['erwarte-vorher'] });
const VORHER = !!o['erwarte-vorher'];
const BILDER = o.bilder ? abs(o.bilder) : ''; if (BILDER) fs.mkdirSync(BILDER, { recursive: true });
const T0 = zeitOf('tag'), ORIGIN = new URL(APP).origin;
const DEMO = '3druckwerkbank:v1', ECHT = '3druckwerkbank:echt:v1';
const INHALT = '.stage .ui .panel, .m-main > *';                 // something of a world is on the page
const D2000 = [2000, 993], D1920 = [1920, 1080], HANDY = [390, 844];
const ZIEL = 40, SCHRIFT = 16, LANG = 1900;

/* ------------------------------------------------------------------ the page */
const browser = await pw.chromium.launch();
// One window of the app. ton: 'klar' | 'dunkel'. leer: the empty real workshop (its tone stays as it starts).
// patch: changes to the stored demo state before the app reads it: { aufgaben: n } = the first open project gets exactly n
// open tasks, { frisch: true } = one more project as it is right after it was made (0 %, nothing done, no print, no task).
async function auf({ w, h, ton = 'klar', leer = false, scale = 1, patch = null }) {
  const ctx = await browser.newContext({ serviceWorkers: 'block', viewport: { width: w, height: h }, deviceScaleFactor: scale, isMobile: w <= 500, hasTouch: w < 1200, timezoneId: 'Europe/Vienna', locale: 'de-AT' });
  const page = await ctx.newPage(); page.setDefaultTimeout(15000); page.setDefaultNavigationTimeout(45000);
  const errors = []; page.on('pageerror', (e) => errors.push(String(e).split('\n')[0].slice(0, 160)));
  await page.route('**/*', (r) => { const u = r.request().url(); return !/^https?:/.test(u) || new URL(u).origin === ORIGIN ? r.continue() : r.abort(); });
  await page.clock.setFixedTime(new Date(T0)); await wetterRoute(page, 'klar', T0);
  await page.addInitScript((leer) => { try { localStorage.setItem('3druckwerkbank:willkommen', '1'); if (leer) localStorage.setItem('3druckwerkbank:bereich', 'echt'); } catch { /* private mode */ } }, leer);
  const shell = '.m-shell, .stage';
  await page.goto(`${APP}/#/start`, { waitUntil: 'networkidle' }).catch((e) => { throw new Error(`the app is not reachable at ${APP}: ${String(e).split('\n')[0]}`); });
  await page.waitForSelector(shell, { timeout: 20000 });
  let pid = '', frisch = '';
  if (!leer) {
    await page.waitForFunction((k) => !!localStorage.getItem(k), DEMO);
    [pid, frisch] = await page.evaluate(([k, theme, patch, t0]) => {
      const j = JSON.parse(localStorage.getItem(k)); const s = j.state; s.settings.theme = theme;
      const first = s.projects.find((p) => !p.archivedAt && !p.deletedAt && !p.isTemplate); let frisch = '';
      if (patch && patch.aufgaben !== undefined && first) {
        s.tasks = s.tasks.filter((t) => t.projectId !== first.id).concat(Array.from({ length: patch.aufgaben }, (_, i) => ({ id: `t-pruef-${i}`, projectId: first.id, title: `Prüfaufgabe ${i + 1} von ${patch.aufgaben}`, done: false, kind: 'allgemein', order: 100 + i, createdAt: new Date(t0).toISOString() })));
      }
      if (patch && patch.frisch && first) {
        const now = new Date(t0).toISOString(); frisch = 'p-pruef-frisch';
        s.projects.unshift({ ...JSON.parse(JSON.stringify(first)), id: frisch, name: 'Frisches Prüfprojekt', description: '', stage: 'Idee', progress: 0, progressManual: false, favorite: false, createdAt: now, updatedAt: now,
          milestones: first.milestones.map((m, i) => ({ id: `m-pruef-${i}`, title: m.title, done: false, order: i })), versions: [], files: [], notes: '', experiences: [], history: [], requiredSpools: [], toolIds: [], plannedStart: undefined, plannedEnd: undefined, plannedHours: undefined });
      }
      localStorage.setItem(k, JSON.stringify(j)); return [first ? first.id : '', frisch];
    }, [DEMO, ton === 'klar' ? 'hell' : 'dunkel', patch, T0]);
    await page.reload({ waitUntil: 'networkidle' }); await page.waitForSelector(shell, { timeout: 20000 });
    const got = await page.evaluate(() => document.documentElement.getAttribute('data-wa-ton') || 'dunkel');
    if (got !== ton) throw new Error(`tone: asked for "${ton}", the app shows "${got}". Nothing was measured.`);
    if (!pid) throw new Error('the demo workshop has no open project');
  }
  await page.waitForTimeout(700);
  const s = {
    page, errors, pid, frisch,
    // (a world is a part of its own that is fetched when first shown: wait for its content, not for a time)
    geh: async (hash, wait = 500) => { await page.evaluate((x) => { location.hash = x; }, hash); await page.waitForTimeout(300); await page.waitForSelector(INHALT, { timeout: 20000 }).catch(() => {}); await ruhe(page, INHALT); await page.waitForTimeout(wait); },
    projekt: async (id = pid, wait = 900) => { await s.geh('#/projekte/' + encodeURIComponent(id), 300); await page.waitForSelector('.stage .ui .innen-haupt, .stage .ui .project-hero, .m-main .m-insel', { timeout: 20000 }).catch(() => { throw new Error(`the project ${id} does not open`); }); await page.waitForTimeout(wait); },
    /** the open sheet: its name, or '' */
    bogen: () => page.evaluate(() => { const b = [...document.querySelectorAll('.sheet:not(.wa-geht)')].pop(); return b ? b.getAttribute('aria-label') || '(sheet without a name)' : ''; }),
    /** wait for a sheet (after a click), give its name; a clear error when none came */
    kommt: async (was) => { try { await page.waitForSelector('.sheet:not(.wa-geht)', { timeout: 10000 }); } catch { throw new Error(`${was}: no sheet opened`); } await ruhe(page, '.sheet:not(.wa-geht)'); await page.waitForTimeout(400); return s.bogen(); },
    /** close whatever sheet is open, without saving */
    zu: async () => { for (let i = 0; i < 4 && await s.bogen(); i++) { const v = page.locator('.sheet__frage button', { hasText: 'Verwerfen' }); if (await v.count()) await v.click(); else await page.keyboard.press('Escape'); await page.waitForTimeout(600); } if (await s.bogen()) throw new Error(`the sheet "${await s.bogen()}" does not close`); await page.waitForSelector('.sheet, .sheet-back', { state: 'detached', timeout: 5000 }).catch(() => {}); },   // (its leaving picture too)
    bild: async (name) => { if (BILDER) await page.screenshot({ path: path.join(BILDER, name.replace(/[^a-z0-9äöüß-]+/gi, '-').replace(/^-|-$/g, '') + '.jpg'), type: 'jpeg', quality: 80, timeout: 30000 }); },
    // (an error the page threw is said, it is not a verdict of the check)
    close: async () => { if (errors.length) console.log(`NOTE the page threw ${errors.length} error${errors.length === 1 ? '' : 's'} in this window: ${[...new Set(errors)].slice(0, 3).join(' | ')}`); await ctx.close(); },
  };
  return s;
}
/** Click the first visible of these, or say what is missing. */
async function klick(loc, was) { await loc.first().waitFor({ state: 'attached', timeout: 8000 }).catch(() => {}); const n = await loc.count(); for (let i = 0; i < n; i++) if (await loc.nth(i).isVisible()) { await loc.nth(i).click({ timeout: 15000 }).catch((e) => { throw new Error(`${was}: there, but a click does not reach it (${String(e).split('\n')[0].slice(0, 80)})`); }); return; } throw new Error(`not found: ${was}`); }
/** Wait until these boxes stand still and have come in. Panels and sheets arrive with a movement and from opacity 0; on a busy
 *  machine that movement starts seconds late (its clock stands while no picture is drawn), so a fixed wait measures too early. */
async function ruhe(page, sel, ms = 15000) {
  const read = () => page.evaluate((sel) => { let laeuft = false; const sig = [...document.querySelectorAll(sel)].map((e) => { const r = e.getBoundingClientRect(); if (e.getAnimations().some((a) => a.playState === 'running' && a.effect && a.effect.getTiming().iterations !== Infinity)) laeuft = true; return [Math.round(r.top), Math.round(r.bottom), Math.round(r.left), Math.round(+getComputedStyle(e).opacity * 100)].join(); }).join(';'); return { sig, laeuft }; }, sel);
  const start = Date.now(); let a = await read();
  while (Date.now() - start < ms) { await page.waitForTimeout(250); const b = await read(); if (a.sig === b.sig && b.sig && !b.laeuft) return; a = b; }
}

/* ------------------------------------------------------------------ colours */
const lin = (c) => { c /= 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
const lum = ([r, g, b]) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
const kontrast = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
/** "rgb(…)" / "rgba(…)" / "color(srgb …)" → [r, g, b, a]; anything else (a gradient, "none") → null */
const farbe = (s) => {
  const m = /^rgba?\(([^)]+)\)/.exec(String(s)), n = m ? null : /^color\(srgb ([^)]+)\)/.exec(String(s)); if (!m && !n) return null;   // (a colour mixed in CSS is given as color(srgb r g b / a), 0 to 1)
  const c = (m ?? n)[1].split(/[,/ ]+/).filter(Boolean).map(Number); if (c.length < 3 || !c.every(Number.isFinite)) return null;
  return n ? [c[0] * 255, c[1] * 255, c[2] * 255, c.length > 3 ? c[3] : 1] : [c[0], c[1], c[2], c.length > 3 ? c[3] : 1];
};
/** a colour with its alpha laid over a ground */
const ueber = (c, a, bg) => [0, 1, 2].map((i) => c[i] * a + bg[i] * (1 - a));
/** the whole window as pixels (never a clipped picture: a clip loses the backdrop filter and reads too low) */
async function pixel(page) { const { data, info } = await sharp(await page.screenshot({ type: 'png', timeout: 30000 })).removeAlpha().raw().toBuffer({ resolveWithObject: true }); return { data, w: info.width, h: info.height }; }
function mittel(px, x, y, w, h, scale = 1) {
  const x0 = Math.max(0, Math.round(x * scale)), y0 = Math.max(0, Math.round(y * scale)), x1 = Math.min(px.w, Math.round((x + w) * scale)), y1 = Math.min(px.h, Math.round((y + h) * scale));
  if (x1 <= x0 || y1 <= y0) return null; let r = 0, g = 0, b = 0, n = 0;
  for (let yy = y0; yy < y1; yy++) for (let xx = x0; xx < x1; xx++) { const i = (yy * px.w + xx) * 3; r += px.data[i]; g += px.data[i + 1]; b += px.data[i + 2]; n++; }
  return [r / n, g / n, b / n];
}
const z1 = (n) => (Math.round(n * 10) / 10).toString(), z2 = (n) => (Math.round(n * 100) / 100).toString();

/* ------------------------------------------------------------------ the checks */
// t(case, good, measured) prints the line of one case.

// ---- dock: nothing of the opened project lies under the dock ----
async function dock(t) {
  for (const [w, h] of [D2000, D1920]) for (const n of [1, 3, 8]) {
    const s = await auf({ w, h, patch: { aufgaben: n } });
    try {
      await s.projekt(); await ruhe(s.page, '.stage .ui .panel');
      const m = await s.page.evaluate(() => {
        const d = document.querySelector('.stage .dock, .dock'); if (!d) return { fehlt: 'the dock (.dock)' };
        const dr = d.getBoundingClientRect();
        const ps = [...document.querySelectorAll('.stage .ui .panel')].map((e) => ({ r: e.getBoundingClientRect(), name: (e.querySelector('h3, h2')?.textContent ?? e.className).trim().replace(/(\D)(\d+)$/, '$1 ($2)').slice(0, 24), c: getComputedStyle(e) })).filter((p) => p.r.width > 1 && p.r.height > 1 && p.c.visibility !== 'hidden' && +p.c.opacity > 0);
        if (!ps.length) return { fehlt: 'panels of the project (.stage .ui .panel)' };
        const low = ps.reduce((a, b) => (b.r.bottom > a.r.bottom ? b : a));
        return { dock: Math.round(dr.top * 10) / 10, tief: Math.round(low.r.bottom * 10) / 10, wer: low.name, panels: ps.length,
          drunter: ps.filter((p) => p.r.bottom > dr.top + 0.5).map((p) => p.name),
          verdeckt: ps.filter((p) => p.r.bottom > dr.top + 0.5 && p.r.right > dr.left && p.r.left < dr.right && p.r.top < dr.bottom).map((p) => p.name),
          da: document.querySelector('.stage .ui').innerText.includes('Prüfaufgabe 1 von') };
      });
      await s.bild(`dock-${w}-${n}`);
      if (m.fehlt) t(`${w}x${h}, ${n} open`, false, `not found: ${m.fehlt}`);
      else if (!m.da) t(`${w}x${h}, ${n} open`, false, `the injected tasks are not on the page ("Prüfaufgabe 1 von ${n}"): nothing was measured`);
      else t(`${w}x${h}, ${n} open`, m.drunter.length === 0, `lowest panel ends at ${m.tief} ("${m.wer}"), dock begins at ${m.dock}: ${m.tief <= m.dock ? z1(m.dock - m.tief) + ' px free' : z1(m.tief - m.dock) + ' px too low'}${m.drunter.length ? `; below the dock top: ${m.drunter.join(', ')}; under the dock itself: ${m.verdeckt.join(', ') || 'none'}` : ''} (${m.panels} panels)`);
    } finally { await s.close(); }
  }
}

// ---- fokus: by keyboard into a form and out again ----
const OEFFNER = [
  ['Neues Projekt', '#/projekte', (p) => p.locator('.stage .ui button').filter({ hasText: /^\s*(Neu|Neues Projekt)\s*$/ })],
  ['Neue Rolle', '#/material', (p) => p.locator('.stage .ui button').filter({ hasText: /^\s*Neue Rolle\s*$/ })],
  ['Gerät hinzufügen', '#/druck', (p) => p.locator('.stage .ui button[aria-label="Gerät hinzufügen"]')],
];
async function fokus(t) {
  for (const [w, h] of [D1920, D2000]) {
    const s = await auf({ w, h }); const page = s.page;
    try {
      // how far .stage was ever rolled sideways: every scroll event and every frame
      await page.evaluate(() => { const m = window.__roll = { max: 0 }; const look = () => { const st = document.querySelector('.stage'); if (st) m.max = Math.max(m.max, Math.abs(st.scrollLeft)); }; document.addEventListener('scroll', look, true); const tick = () => { look(); requestAnimationFrame(tick); }; tick(); });
      for (const [name, hash, find] of OEFFNER) {
        const fall = `${w}x${h} "${name}"`;
        try {
          await s.geh(hash, 1500); await page.evaluate(() => { const st = document.querySelector('.stage'); if (st) st.scrollLeft = 0; window.__roll.max = 0; });   // (each opener starts from an unrolled stage)
          const all = find(page); let op = null; for (let i = 0, n = await all.count(); i < n; i++) if (await all.nth(i).isVisible()) { op = all.nth(i); break; }
          if (!op) throw new Error(`not found: the button that opens "${name}" in ${hash}`);
          await op.focus(); if (!await op.evaluate((e) => e === document.activeElement)) throw new Error('the opener does not take the focus');
          await page.keyboard.press('Enter');
          const titel = await s.kommt(`Enter on "${name}"`);
          const drin = await page.evaluate(() => !!document.activeElement?.closest('.sheet'));
          await s.bild(`fokus-${w}-${name}`);
          await page.keyboard.press('Escape');
          await page.waitForSelector('.sheet:not(.wa-geht)', { state: 'detached', timeout: 10000 }).catch(() => { throw new Error(`Escape does not close "${titel}" (nothing was typed)`); });
          await page.waitForTimeout(900);
          const zurueck = await op.evaluate((e) => e === document.activeElement).catch(() => false);
          const wo = zurueck ? '' : await page.evaluate(() => { const a = document.activeElement; return !a || a === document.body ? 'the page (body)' : `<${a.tagName.toLowerCase()} class="${String(a.className).slice(0, 40)}"> "${(a.getAttribute('aria-label') || a.textContent || '').trim().slice(0, 30)}"`; });
          const roll = await page.evaluate(() => window.__roll.max);
          await s.geh('#/start', 900); const danach = await page.evaluate(() => document.querySelector('.stage')?.scrollLeft ?? -1);
          t(fall, zurueck && roll === 0 && danach === 0, `sheet "${titel}", focus inside ${drin ? 'yes' : 'NO'}; after closing the focus is ${zurueck ? 'on the opener' : 'NOT on the opener but on ' + wo}; .stage scrollLeft at most ${roll}, on Start afterwards ${danach}`);
        } catch (e) { t(fall, false, String(e.message ?? e).split('\n')[0]); await s.zu().catch(() => {}); }
      }
    } finally { await s.close(); }
  }
}

// ---- ziele: what a finger meets in eight sheets of the phone ----
const mehr = (s) => klick(s.page.locator('.m-head [aria-label="Konto und Einstellungen"]'), 'the menu drop in the head of the phone ("Konto und Einstellungen")');
/** a row of the menu behind that drop (Konto, Einstellungen, Bereich …): the row whose bold name is exactly this */
const menue = async (s, name) => { await mehr(s); await s.kommt('the menu'); await klick(s.page.locator('.sheet:not(.wa-geht) button').filter({ has: s.page.locator('b', { hasText: new RegExp(`^\\s*${name}\\s*$`) }) }), `the row "${name}" of the menu`); await s.page.waitForTimeout(500); };
const reiter = async (s, name) => { await s.projekt(); await klick(s.page.locator('.m-main button', { hasText: 'Dateien' }), 'the button "Dateien & 3D-Ansicht" of the opened project'); await s.kommt('"Dateien & 3D-Ansicht"'); if (name !== 'Dateien') { await klick(s.page.locator('.sheet .tabs button', { hasText: new RegExp(`^\\s*${name}\\s*$`) }), `the tab "${name}" of the project sheet`); await s.page.waitForTimeout(600); } };
const HANDYBOEGEN = {
  'Projekt · Meilensteine': (s) => reiter(s, 'Meilensteine'),
  'Projekt · Aufgaben': (s) => reiter(s, 'Aufgaben'),
  'Projekt · Dateien': (s) => reiter(s, 'Dateien'),
  'Rolle': async (s) => { await s.geh('#/material'); await klick(s.page.locator('.m-main .regal__rolle'), 'a spool on the shelf in Material'); },
  'Gerät': async (s) => { await s.geh('#/mehr'); await klick(s.page.locator('.m-kachel', { hasText: 'Geräte' }), 'the tile "Geräte" of "Mehr"'); await klick(s.page.locator('.sheet__foot .btn', { hasText: 'Drucker' }), '"Drucker" at the foot of the list of devices'); },
  'Einstellungen': (s) => menue(s, 'Einstellungen'),
  'Druck planen': async (s) => { await s.projekt(); await klick(s.page.locator('.m-projekt .mehrmenue > .btn'), 'menu "Mehr" of the opened project'); await klick(s.page.locator('.m-projekt [role="menuitem"]', { hasText: 'Druck planen' }), '"Druck planen" in the opened project'); },
  'Hinweise': (s) => klick(s.page.locator('.m-head [aria-label^="Hinweise"]'), 'the drop "Hinweise" in the head of the phone'),
};
// Runs in the page. Every control of the open sheet is rolled to the middle, then asked at its centre and at the four corners
// of the box around it. A label counts for its field (a tap on it reaches the field). Disabled controls take no finger.
function messeZiele([ziel, schrift]) {
  const sheet = [...document.querySelectorAll('.sheet:not(.wa-geht)')].pop(); if (!sheet) return null;
  const vw = innerWidth, vh = innerHeight, out = { n: 0, rund: 0, verdeckt: [], klein: [], schrift: [], kleinste: 999, minSchrift: 999, textarea: 0 };
  const name = (el) => (el.getAttribute('aria-label') || el.getAttribute('title') || el.textContent.trim() || el.getAttribute('placeholder') || el.getAttribute('name') || el.type || el.className || el.tagName).toString().replace(/\s+/g, ' ').slice(0, 28);
  for (const el of sheet.querySelectorAll('button, select, input, .check')) {
    if (el.disabled || el.type === 'hidden' || el.hidden || el.classList.contains('datei-leise') || el.closest('[inert], [aria-hidden="true"]') || !el.checkVisibility()) continue;   // (checkVisibility: what stands in a closed <details> is no target yet)
    const c = getComputedStyle(el); if (c.display === 'none' || c.visibility === 'hidden' || c.pointerEvents === 'none') continue;
    el.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' });
    const r = el.getBoundingClientRect(); if (r.width < 1 || r.height < 1) continue;
    let cx = r.left + r.width / 2; const cy = r.top + r.height / 2;
    const own = (x, y) => { const h = document.elementFromPoint(Math.min(vw - 1, Math.max(1, x)), Math.min(vh - 1, Math.max(1, y))); if (!h) return false; if (h === el || el.contains(h)) return true; const lab = h.closest('label'); return !!lab && (lab.contains(el) || lab.control === el); };
    if (!own(cx, cy)) { out.verdeckt.push(name(el)); continue; }   // something lies over its centre: not a target as it stands, said in the line
    out.n += 1;
    // a tick in front of its words: the label takes the tap, its area lies to the right of the tick and not around it
    if (el.type === 'checkbox' && el.closest('label')) { let l = 0, q = 0; while (l < 30 && own(cx - l - 1, cy)) l++; while (q < 30 && own(cx + q + 1, cy)) q++; if (q > l) cx += Math.min(ziel / 2 - l, q - l); }
    // the four corners of the box; a round control (the X, a round sign button, the end of a pill) takes the finger on the
    // disc of the same width instead: eight points on its edge
    const k = ziel / 2 - 0.5, d = k * Math.SQRT1_2, hoch = el.closest('.tabs, .seg') ? 34 / 2 - 0.5 : k;   // (a row of choices in a sheet is 34 px high: a rule of the app since 30.12.)
    const eckig = own(cx - k, cy - hoch) && own(cx + k, cy - hoch) && own(cx - k, cy + hoch) && own(cx + k, cy + hoch);
    const rund = !eckig && own(cx - k, cy) && own(cx + k, cy) && own(cx, cy - k) && own(cx, cy + k) && own(cx - d, cy - d) && own(cx + d, cy - d) && own(cx - d, cy + d) && own(cx + d, cy + d);
    const ok = eckig || rund; if (rund) out.rund += 1;
    // the stretch it really takes through its centre (up to 60 px), for the number in the line
    const weit = (dx, dy) => { let n = 0; while (n < 30 && own(cx + dx * (n + 1), cy + dy * (n + 1))) n++; return n; };
    const bw = Math.min(60, weit(-1, 0) + weit(1, 0) + 1), bh = Math.min(60, weit(0, -1) + weit(0, 1) + 1);
    out.kleinste = Math.min(out.kleinste, bw, bh);
    if (!ok) {
      // why, when the stretch through the centre would do: the area lies beside the centre, or a neighbour takes a corner
      let warum = '';
      if (bw >= ziel && bh >= ziel) {
        const l = weit(-1, 0), r2 = weit(1, 0), u = weit(0, -1), dn = weit(0, 1);
        const fremd = [[-k, -k], [k, -k], [-k, k], [k, k]].map(([dx, dy]) => (own(cx + dx, cy + dy) ? null : document.elementFromPoint(Math.min(vw - 1, Math.max(1, cx + dx)), Math.min(vh - 1, Math.max(1, cy + dy))))).filter(Boolean).map((h) => h.closest('button, select, input, label, .check') ?? h);
        const wer = [...new Set(fremd.filter((h) => h !== sheet && !h.contains(el)).map((h) => (h.matches('button, select, input, label, .check') ? `"${name(h)}"` : `<${h.tagName.toLowerCase()} class="${String(h.className).slice(0, 24)}">`)))];
        warum = Math.abs(u - dn) > 2 || Math.abs(l - r2) > 2 ? ` (off centre: ${l} left, ${r2} right, ${u} up, ${dn} down)` : wer.length ? ` (a corner belongs to ${wer.join(', ')})` : ' (a corner is cut off)';
      }
      out.klein.push(`${name(el)} ${bw}x${bh}${warum}`);
    }
    const writes = el.tagName === 'SELECT' || (el.tagName === 'INPUT' && !/^(checkbox|radio|range|file|button|submit|reset|color)$/.test(el.type));
    if (writes) { const f = parseFloat(c.fontSize); out.minSchrift = Math.min(out.minSchrift, f); if (f < schrift - 0.01) out.schrift.push(`${name(el)} ${Math.round(f * 10) / 10} px`); }
  }
  for (const el of sheet.querySelectorAll('textarea')) if (parseFloat(getComputedStyle(el).fontSize) < schrift - 0.01 && el.getClientRects().length) out.textarea += 1;
  return out;
}
const kurz = (list, n = 6) => (list.length > n ? `${list.slice(0, n).join(' | ')} | … ${list.length - n} more` : list.join(' | '));
async function ziele(t) {
  const s = await auf({ w: HANDY[0], h: HANDY[1] });
  try {
    for (const [name, open] of Object.entries(HANDYBOEGEN)) {
      try {
        await s.geh('#/start', 500); await open(s); const titel = await s.kommt(name);
        const m = await s.page.evaluate(messeZiele, [ZIEL, SCHRIFT]);
        await s.bild(`ziele-${name}`);
        if (!m || m.n === 0) throw new Error(`the sheet "${titel}" has no control to measure`);
        t(`${name}: targets`, m.klein.length === 0, `${m.klein.length} of ${m.n} controls under ${ZIEL}x${ZIEL} px, smallest stretch ${m.kleinste} px${m.rund ? `, ${m.rund} round ones count with a disc of ${ZIEL} px` : ''}${m.verdeckt.length ? `, ${m.verdeckt.length} not counted because something lies over the centre (${kurz(m.verdeckt, 3)})` : ''}${m.klein.length ? ': ' + kurz(m.klein) : ''}`);
        t(`${name}: font size`, m.schrift.length === 0, m.minSchrift === 999 ? 'no select or written input in this sheet' : `${m.schrift.length} selects or inputs under ${SCHRIFT} px, smallest ${z1(m.minSchrift)} px${m.schrift.length ? ': ' + kurz(m.schrift) : ''}${m.textarea ? ` (also ${m.textarea} textarea under ${SCHRIFT} px, not counted)` : ''}`);
      } catch (e) { t(name, false, String(e.message ?? e).split('\n')[0]); }
      await s.zu().catch(async () => { await s.page.reload({ waitUntil: 'networkidle' }); await s.page.waitForSelector('.m-shell'); });
    }
  } finally { await s.close(); }
}

// ---- laenge: the two long sheets of the phone ----
const KAPITEL = ['Ansicht', 'Werkstatt', 'Ort & Energie', 'Daten & Konto'];
async function laenge(t) {
  const s = await auf({ w: HANDY[0], h: HANDY[1] }); const page = s.page;
  try {
    try {
      await s.projekt(); await klick(page.locator('.m-main button', { hasText: /^\s*Bearbeiten\s*$/ }), '"Bearbeiten" in the opened project');
      const titel = await s.kommt('"Bearbeiten"');
      const m = await page.evaluate(() => { const b = [...document.querySelectorAll('.sheet:not(.wa-geht)')].pop(), k = b.querySelector('.sheet__body'); return { lang: Math.round(b.offsetHeight - k.clientHeight + k.scrollHeight), felder: b.querySelectorAll('input, select, textarea, button').length }; });
      await s.bild('laenge-projekt-bearbeiten');
      t('"Projekt bearbeiten"', titel === 'Projekt bearbeiten' && m.lang <= LANG, `sheet "${titel}" is ${m.lang} px long (head, whole body, foot; at most ${LANG}), ${m.felder} controls`);
    } catch (e) { t('"Projekt bearbeiten"', false, String(e.message ?? e).split('\n')[0]); }
    await s.zu().catch(() => {});
    try {
      await s.geh('#/start', 500); await HANDYBOEGEN.Einstellungen(s); const titel = await s.kommt('Einstellungen');
      const m = await page.evaluate((kapitel) => {
        const b = [...document.querySelectorAll('.sheet:not(.wa-geht)')].pop(), k = b.querySelector('.sheet__body');
        const heads = [...k.querySelectorAll('h2, h3, h4, [role="heading"]')].map((x) => x.textContent.trim());
        const bar = [...b.querySelectorAll('nav')].find((n) => n.querySelectorAll('button, a').length >= kapitel.length);
        const tasten = bar ? [...bar.querySelectorAll('button, a')] : [];
        return { lang: Math.round(b.offsetHeight - k.clientHeight + k.scrollHeight), heads, fehlen: kapitel.filter((x) => !heads.includes(x)), leiste: tasten.map((x) => x.textContent.trim()), oben: bar ? Math.round(bar.getBoundingClientRect().top - k.getBoundingClientRect().top) : -1 };
      }, KAPITEL);
      t('Einstellungen: four headings', m.fehlen.length === 0, m.fehlen.length ? `missing as a heading: ${m.fehlen.join(', ')} (headings in the sheet: ${m.heads.join(', ') || 'none'}); sheet ${m.lang} px long` : `headings ${KAPITEL.join(', ')}; sheet ${m.lang} px long`);
      if (!m.leiste.length) t('Einstellungen: jump bar', false, `no jump bar (a <nav> with at least ${KAPITEL.length} buttons) in the sheet "${titel}"`);
      else {
        // the last button rolls the body, the bar stays at the top of it
        const vor = await page.evaluate(() => document.querySelector('.sheet:not(.wa-geht) .sheet__body').scrollTop);
        await page.locator('.sheet:not(.wa-geht) nav').locator('button, a').last().click(); await page.waitForTimeout(1200);
        const n = await page.evaluate(() => { const b = document.querySelector('.sheet:not(.wa-geht)'), k = b.querySelector('.sheet__body'), bar = [...b.querySelectorAll('nav')].pop(); return { top: Math.round(k.scrollTop), bar: Math.round(bar.getBoundingClientRect().top - k.getBoundingClientRect().top), on: [...bar.querySelectorAll('[aria-pressed="true"], .on, [aria-current]')].map((x) => x.textContent.trim()) }; });
        await s.bild('laenge-einstellungen-sprung');
        t('Einstellungen: jump bar', n.top > vor + 40 && n.bar <= 8 && n.bar >= -8, `bar with ${m.leiste.join(', ')}; a tap on "${m.leiste[m.leiste.length - 1]}" rolls the sheet from ${vor} to ${n.top} px, the bar stands ${n.bar} px from the top of the body, marked: ${n.on.join(', ') || 'none'}`);
      }
    } catch (e) { t('Einstellungen', false, String(e.message ?? e).split('\n')[0]); }
  } finally { await s.close(); }
}

// ---- platzhalter: an example must not look like a typed value ----
async function platzhalter(t) {
  for (const [w, h] of [D1920, HANDY]) for (const ton of ['klar', 'dunkel']) {
    const fall = `${w}x${h} ${ton}`; const s = await auf({ w, h, ton }); const page = s.page;
    try {
      await s.geh('#/material');
      await klick(w > 900 ? OEFFNER[1][2](page) : page.locator('.m-main .btn', { hasText: 'Neue Rolle' }), '"Neue Rolle" in Material');
      const titel = await s.kommt('"Neue Rolle"');
      await page.addStyleTag({ content: '.__ohne::placeholder { color: transparent !important; -webkit-text-fill-color: transparent !important; } .__ohne { caret-color: transparent !important; }' });
      // the fields that show an example now: empty, with a placeholder, written in. Each is rolled to the middle and measured alone.
      const n = await page.evaluate(() => { const b = [...document.querySelectorAll('.sheet:not(.wa-geht)')].pop(); let i = 0; b.querySelectorAll('details').forEach((x) => { x.open = true; });   /* (fields behind "Mehr Angaben" are drawn only when it is open) */ for (const el of b.querySelectorAll('input, textarea')) { if (!el.placeholder || el.value || el.disabled || /^(checkbox|radio|range|file|color|hidden)$/.test(el.type) || !el.getClientRects().length) continue; el.setAttribute('data-pl', String(i++)); } if (document.activeElement instanceof HTMLElement) document.activeElement.blur(); return i; });
      if (!n) throw new Error(`the sheet "${titel}" has no empty field with a placeholder`);
      const res = [];
      for (let i = 0; i < n; i++) {
        const f = await page.evaluate((i) => {
          const el = document.querySelector(`[data-pl="${i}"]`); el.scrollIntoView({ block: 'center', behavior: 'instant' });
          const c = getComputedStyle(el), p = getComputedStyle(el, '::placeholder'), r = el.getBoundingClientRect();
          let op = 1; for (let a = el; a && a !== document.body; a = a.parentElement) op *= +getComputedStyle(a).opacity;
          const fill = (x) => (x.webkitTextFillColor && x.webkitTextFillColor !== 'currentcolor' ? x.webkitTextFillColor : x.color);
          const f = { x: r.x, y: r.y, w: r.width, h: r.height, wert: fill(c), pl: fill(p), plOp: +p.opacity, op, text: el.placeholder.slice(0, 24) };
          el.classList.add('__ohne');   // (only now: the picture of the ground is taken without the example)
          return f;
        }, i);
        await page.waitForTimeout(120);
        const bg = mittel(await pixel(page), f.x + 4, f.y + 4, f.w - 8, f.h - 8);
        await page.evaluate((i) => document.querySelector(`[data-pl="${i}"]`).classList.remove('__ohne'), i);
        const cw = farbe(f.wert), cp = farbe(f.pl); if (!bg || !cw || !cp) { res.push({ text: f.text, fehlt: `colours not readable (value ${f.wert}, placeholder ${f.pl})` }); continue; }
        const kw = kontrast(ueber(cw, cw[3] * f.op, bg), bg), kp = kontrast(ueber(cp, cp[3] * f.plOp * f.op, bg), bg);
        res.push({ text: f.text, kw, kp, teil: kp / kw });
      }
      await s.bild(`platzhalter-${w}-${ton}`);
      const bad = res.filter((r) => r.fehlt || r.teil > 0.6 || r.kp < 3.5), mess = res.filter((r) => !r.fehlt);
      const laut = mess.reduce((a, b) => (b.teil > a.teil ? b : a), mess[0] ?? { teil: 0, kp: 0, kw: 0, text: '' }), leise = mess.reduce((a, b) => (b.kp < a.kp ? b : a), mess[0] ?? { kp: 0 });
      t(fall, bad.length === 0 && mess.length > 0, `${res.length} empty fields with an example in "${titel}"; loudest "${laut.text}": placeholder ${z2(laut.kp)} to 1, value ${z2(laut.kw)} to 1 = ${Math.round(laut.teil * 100)} % (at most 60 %); weakest placeholder ${z2(leise.kp)} to 1 (at least 3.5)${bad.length ? `; ${bad.length} fail` : ''}${res.some((r) => r.fehlt) ? '; ' + [...new Set(res.filter((r) => r.fehlt).map((r) => r.fehlt))].join('; ') : ''}`);
    } catch (e) { t(fall, false, String(e.message ?? e).split('\n')[0]); } finally { await s.close(); }
  }
}

// ---- symbole: weather and status symbols on light glass ----
// The way the survey of 29.12. measured it (icons.mjs there): the colour a symbol is drawn with (the paint that covers most of it, with every
// opacity on the way) against the mean of the ground under it, taken from a picture in which the symbols are hidden.
// A symbol is a drawing of 8 to 48 px in a panel; diagrams are larger and have their own rules.
async function symbole(t) {
  const s = await auf({ w: D2000[0], h: D2000[1], ton: 'klar' }); const page = s.page;
  try {
    await page.addStyleTag({ content: '.__nackt svg { visibility: hidden !important; }' });
    for (const welt of ['wetter', 'heute']) {
      try {
        await s.geh('#/' + welt, 1500); await ruhe(page, '.stage .ui .panel'); await page.waitForTimeout(1500);
        const icons = await page.evaluate(() => [...document.querySelectorAll('.stage .ui .panel svg')].map((e) => {
          const r = e.getBoundingClientRect(); if (Math.min(r.width, r.height) < 8 || Math.max(r.width, r.height) > 48) return null;
          if (r.bottom < 0 || r.top > innerHeight || r.right < 0 || r.left > innerWidth) return null;
          let op = 1, vis = true; for (let a = e; a && a !== document.body; a = a.parentElement) { const c = getComputedStyle(a); op *= +c.opacity; if (c.visibility === 'hidden' || c.display === 'none') vis = false; }
          if (!vis || op === 0) return null;
          // not clipped away by a rolling panel body
          const mid = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); if (!mid || !(mid === e || e.contains(mid) || mid.contains(e))) return null;
          const paints = new Map();
          for (const p of e.querySelectorAll('path, circle, line, rect, polyline, polygon, ellipse')) {
            const c = getComputedStyle(p); if (c.visibility === 'hidden' || c.display === 'none') continue; const b = p.getBoundingClientRect(), area = Math.max(1, b.width) * Math.max(1, b.height), o = +c.opacity;
            if (c.stroke !== 'none' && parseFloat(c.strokeWidth) > 0) { const k = c.stroke + '|' + o * +c.strokeOpacity; paints.set(k, (paints.get(k) ?? 0) + area); }
            if (c.fill !== 'none') { const k = c.fill + '|' + o * +c.fillOpacity; paints.set(k, (paints.get(k) ?? 0) + area); }
          }
          const main = [...paints].sort((a, b) => b[1] - a[1])[0]; if (!main) return null;
          const [col, a] = main[0].split('|');
          return { x: r.x, y: r.y, w: r.width, h: r.height, col, a: +a * op, wo: (e.closest('.panel')?.querySelector('h3, h2')?.textContent ?? '').trim().slice(0, 26) };
        }).filter(Boolean));
        if (!icons.length) throw new Error(`no symbol found in the panels of ${welt} (.stage .ui .panel svg, 8 to 48 px)`);
        await page.evaluate(() => document.querySelector('.stage .ui').classList.add('__nackt')); await page.waitForTimeout(150);
        const px = await pixel(page); await page.evaluate(() => document.querySelector('.stage .ui').classList.remove('__nackt'));
        const res = []; let ohne = 0;
        for (const i of icons) { const c = farbe(i.col), bg = mittel(px, i.x, i.y, i.w, i.h); if (!c || !bg) { ohne++; continue; } res.push({ k: kontrast(ueber(c, c[3] * i.a, bg), bg), ...i }); }
        res.sort((a, b) => a.k - b.k); const low = res.filter((x) => x.k < 3);
        const seen = new Set(), bsp = []; for (const x of low) { const key = x.wo + x.col; if (seen.has(key)) continue; seen.add(key); bsp.push(`${z2(x.k)} ${x.col.replace(/\s/g, '')} in "${x.wo}"`); }
        await s.bild(`symbole-${welt}`);
        t(`${welt}, light tone, ${D2000.join('x')}`, low.length === 0 && res.length > 0, `${low.length} of ${res.length} symbols under 3 to 1 (${res.filter((x) => x.k < 2).length} under 2), weakest ${res.length ? z2(res[0].k) : '–'} to 1${ohne ? `, ${ohne} not measurable (gradient)` : ''}${bsp.length ? ': ' + kurz(bsp, 5) : ''}`);
      } catch (e) { t(welt, false, String(e.message ?? e).split('\n')[0]); }
    }
  } finally { await s.close(); }
}

// ---- drehen: a tablet is turned while a form is open ----
async function drehen(t) {
  const s = await auf({ w: 820, h: 1180 }); const page = s.page; const TEXT = 'Dreh-Test Rolle';
  try {
    await s.geh('#/material');
    await klick(page.locator('.m-main .btn, .stage .ui button').filter({ hasText: /^\s*Neue Rolle\s*$/ }), '"Neue Rolle" in Material at 820x1180');
    const titel = await s.kommt('"Neue Rolle"');
    const feld = page.locator('.sheet:not(.wa-geht) input[type="text"], .sheet:not(.wa-geht) input:not([type])').first();
    if (!await feld.count()) throw new Error(`the sheet "${titel}" has no text field`);
    await feld.click(); await page.keyboard.press('Control+a'); await page.keyboard.type(TEXT); await page.waitForTimeout(300);
    const lies = () => page.evaluate((text) => { const b = [...document.querySelectorAll('.sheet:not(.wa-geht)')].pop(); return { bogen: b ? b.getAttribute('aria-label') : '', text: b ? [...b.querySelectorAll('input, textarea')].some((x) => x.value === text) : false, frage: !!document.querySelector('.sheet__frage'), huelle: document.querySelector('.m-shell') ? 'phone shell' : 'desktop shell' }; }, TEXT);
    const a = await lies(); if (!a.text) throw new Error('the typed text did not arrive in the field');
    await page.setViewportSize({ width: 1180, height: 820 }); await page.waitForTimeout(1200); const b = await lies(); await s.bild('drehen-quer');
    await page.setViewportSize({ width: 820, height: 1180 }); await page.waitForTimeout(1200); const c = await lies(); await s.bild('drehen-hoch');
    const sag = (x) => `${x.bogen ? `sheet "${x.bogen}"` : 'NO sheet'}, text ${x.text ? 'there' : 'LOST'}${x.frage ? ', asks "Eingaben verwerfen?"' : ''} (${x.huelle})`;
    t('820x1180 → 1180x820', b.bogen === titel && b.text && !b.frage, sag(b));
    t('and back to 820x1180', c.bogen === titel && c.text && !c.frage, sag(c));
  } catch (e) { t('820x1180 → 1180x820', false, String(e.message ?? e).split('\n')[0]); } finally { await s.close(); }
}

// ---- fertig: sheets of the phone that bring no foot of their own ----
const OHNE_FUSS = {
  'Hinweise': HANDYBOEGEN.Hinweise,
  'Menü': mehr,
  'Projekt-Bogen': (s) => reiter(s, 'Dateien'),
  'Konto': (s) => menue(s, 'Konto'),
  'Werkstatt wechseln': (s) => menue(s, 'Werkstatt wechseln'),
};
async function fertig(t) {
  const s = await auf({ w: HANDY[0], h: HANDY[1] }); const page = s.page;
  try {
    for (const [name, open] of Object.entries(OHNE_FUSS)) {
      try {
        await s.geh('#/start', 500); await open(s); const titel = await s.kommt(name);
        const m = await page.evaluate(() => { const b = [...document.querySelectorAll('.sheet:not(.wa-geht)')].pop(), f = b.querySelector(':scope > .sheet__foot'); const k = f ? [...f.querySelectorAll('button')].map((x) => ({ text: x.textContent.trim(), r: x.getBoundingClientRect() })) : []; return { fuss: !!f, tasten: k.map((x) => x.text), fertig: k.filter((x) => x.text === 'Fertig').map((x) => `${Math.round(x.r.width)}x${Math.round(x.r.height)} at y ${Math.round(x.r.top)}`)[0] ?? '', sicht: k.some((x) => x.text === 'Fertig' && x.r.bottom <= innerHeight && x.r.height > 0) }; });
        await s.bild(`fertig-${name}`);
        if (!m.fuss) { t(name, false, `sheet "${titel}" has no foot and no button "Fertig" (only the X at the top closes it)`); continue; }
        if (!m.fertig) { t(name, m.tasten.length > 0, `sheet "${titel}" has a foot of its own with ${m.tasten.join(', ') || 'no button'}: ${m.tasten.length ? 'not a footless sheet any more' : 'a foot without a button'}`); continue; }
        await page.locator('.sheet:not(.wa-geht) > .sheet__foot button', { hasText: /^\s*Fertig\s*$/ }).click(); await page.waitForTimeout(900);
        const offen = await s.bogen();
        t(name, m.sicht && offen !== titel, `sheet "${titel}": "Fertig" ${m.fertig}${m.sicht ? '' : ', NOT in view'}; a tap ${offen === titel ? 'does NOT close it' : offen ? `leads back to "${offen}"` : 'closes it'}`);
      } catch (e) { t(name, false, String(e.message ?? e).split('\n')[0]); } finally {
        await s.zu().catch(async () => { await page.reload({ waitUntil: 'networkidle' }); await page.waitForSelector('.m-shell'); });
      }
    }
  } finally { await s.close(); }
}

// ---- ort: the first place of an empty workshop ----
async function ort(t) {
  for (const [w, h] of [D1920, HANDY]) {
    const fall = `${w}x${h}, empty workshop`; const s = await auf({ w, h, leer: true }); const page = s.page;
    try {
      // the search of this page: one made-up answer (registered after the weather routes, so it comes first)
      await page.route('**/geocoding-api.open-meteo.com/**', (r) => r.fulfill({ contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ results: [{ name: 'Prüfstadt', admin1: 'Steiermark', country: 'Österreich', latitude: 47.0707, longitude: 15.4395, timezone: 'Europe/Vienna' }] }) }));
      await s.geh('#/wetter', 1800);
      await klick(page.locator('button', { hasText: /^\s*Ort wählen\s*$/ }), `"Ort wählen" in the weather of the empty workshop`);
      const titel = await s.kommt('"Ort wählen"'); await s.bild(`ort-${w}-offen`);
      const feld = page.locator('.sheet:not(.wa-geht) input[aria-label="Ort suchen"], .sheet:not(.wa-geht) input[placeholder*="Ort"]').first();
      if (!await feld.count()) throw new Error(`the sheet "${titel}" has no search field for the place`);
      await feld.fill('Prüfstadt'); await feld.press('Enter');
      await page.waitForSelector('.sheet:not(.wa-geht) .place-hit', { timeout: 10000 }).catch(() => { throw new Error(`the sheet "${titel}" shows no search result (.place-hit) for the routed answer`); });
      await page.locator('.sheet:not(.wa-geht) .place-hit').first().click(); await page.waitForTimeout(1500);
      const m = await page.evaluate((k) => { let name = ''; try { name = JSON.parse(localStorage.getItem(k)).state.settings.location.name; } catch { /* not stored */ } return { name, noch: [...document.querySelectorAll('button')].some((b) => b.textContent.trim() === 'Ort wählen' && !b.closest('.sheet') && b.getClientRects().length) }; }, ECHT);
      const offen = await s.bogen(); await s.bild(`ort-${w}-gewaehlt`);
      t(fall, titel === 'Ort' && /^Prüfstadt/.test(m.name) && !offen, `"Ort wählen" opens the sheet "${titel}"${titel === 'Ort' ? '' : ' (expected "Ort")'}; after the choice the stored place is "${m.name || 'none'}"; the sheet ${offen ? `"${offen}" stays OPEN` : 'is closed'}${m.noch ? '; the page still offers "Ort wählen"' : ''}`);
    } catch (e) { t(fall, false, String(e.message ?? e).split('\n')[0]); } finally { await s.close(); }
  }
}

// ---- naechstes: the opened project on the phone says what is due and shows pictures ----
async function naechstes(t) {
  const s = await auf({ w: HANDY[0], h: HANDY[1] }); const page = s.page;
  try {
    await s.projekt(); await page.evaluate(() => { document.querySelector('.m-main')?.scrollTo(0, 0); scrollTo(0, 0); });
    const m = await page.evaluate(() => {
      const main = document.querySelector('.m-main') ?? document.body;
      // the innermost element whose own text begins with the words
      const zeilen = [...main.querySelectorAll('*')].filter((e) => /^Als Nächstes/.test(e.textContent.trim()) && e.getClientRects().length && ![...e.children].some((c) => /^Als Nächstes/.test(c.textContent.trim()) && c.textContent.trim().length > 'Als Nächstes'.length));
      // (a heading that says only "Als Nächstes" over a list is not a line that says what is due)
      const z = zeilen.map((e) => ({ text: e.textContent.trim().replace(/\s+/g, ' '), r: e.getBoundingClientRect() })).filter((x) => x.text.length > 'Als Nächstes'.length + 2)[0];
      const leiste = document.querySelector('.m-tabbar, .m-nav, nav.m-leiste, .m-shell > nav'); const bilder = [...main.querySelectorAll('h2, h3, h4')].find((x) => /^Bilder/.test(x.textContent.trim())) ?? main.querySelector('.leerreihe .m-bilder__neu');   // (without a picture there is no card: the camera waits in the row of empty things)
      return { zeile: z ? { text: z.text.slice(0, 70), top: Math.round(z.r.top), bottom: Math.round(z.r.bottom) } : null, leiste: leiste ? Math.round(leiste.getBoundingClientRect().top) : -1, bilder: bilder ? { text: bilder.textContent.trim().replace(/(\D)(\d+)$/, '$1 ($2)').slice(0, 30), top: Math.round(bilder.getBoundingClientRect().top + (main.scrollTop || scrollY)) } : null, karten: [...main.querySelectorAll('h3')].map((x) => x.textContent.trim().replace(/(\D)(\d+)$/, '$1 ($2)').slice(0, 18)) };
    });
    await s.bild('naechstes');
    t('line "Als Nächstes"', !!m.zeile && m.zeile.top >= 0 && m.zeile.bottom <= HANDY[1], m.zeile ? `"${m.zeile.text}" at y ${m.zeile.top} to ${m.zeile.bottom} of ${HANDY[1]} px${m.leiste > 0 ? ` (the bar at the foot begins at ${m.leiste}: ${m.zeile.bottom <= m.leiste ? 'free' : 'the line lies under it'})` : ''}` : 'no line beginning with "Als Nächstes" in the opened project');
    t('card "Bilder"', !!m.bilder, m.bilder ? `card "${m.bilder.text}" at y ${m.bilder.top} of the page` : `no card with the heading "Bilder" and no button "Foto" (cards: ${m.karten.join(', ') || 'none'})`);
  } catch (e) { t('opened project', false, String(e.message ?? e).split('\n')[0]); } finally { await s.close(); }
}

// ---- hauptknopf: a project that has just been made ----
async function hauptknopf(t) {
  for (const [w, h] of [D2000, HANDY]) {
    const fall = `${w}x${h}, fresh project`; const s = await auf({ w, h, patch: { frisch: true } }); const page = s.page;
    try {
      await s.projekt(s.frisch, 2000); if (w > 900) await ruhe(page, '.stage .ui .panel');
      const m = await page.evaluate(() => {
        const root = document.querySelector('.m-main') ?? document.querySelector('.stage .ui'); const text = root ? root.innerText : '';
        const haupt = root ? [...root.querySelectorAll('.btn--primary')].filter((b) => b.getClientRects().length && getComputedStyle(b).visibility !== 'hidden').map((b) => b.textContent.trim().replace(/\s+/g, ' ')) : [];
        return { da: text.includes('Frisches Prüfprojekt'), null: /(^|\s)0\s?%/.test(text), haupt };
      });
      await s.bild(`hauptknopf-${w}`);
      if (!m.da) throw new Error('the injected project "Frisches Prüfprojekt" is not on the page: nothing was measured');
      t(fall, m.haupt.length > 0 && !m.haupt.some((x) => /Abschließen/.test(x)), `${m.null ? '0 %' : 'progress not 0 %'}; main button${m.haupt.length === 1 ? '' : 's'} (.btn--primary): ${m.haupt.map((x) => `"${x}"`).join(', ') || 'NONE'}`);
    } catch (e) { t(fall, false, String(e.message ?? e).split('\n')[0]); } finally { await s.close(); }
  }
}
// ---- buehne: no way out of a sheet leaves the stage rolled ----
// The stage clips (overflow: hidden) and is wider inside than it shows (the landscape stands out). Whatever centres a control
// that is only partly in view rolls it: a keyboard focus, a tool's click. So "Idee festhalten", a name, "Als Idee speichern"
// ended with the stage 40 px to the left and the logo cut, but not on every run. The check asks for that centring on purpose.
const WEGE = [
  ['Als Idee speichern', (page) => klick(page.locator('.sheet:not(.wa-geht) button', { hasText: 'Als Idee speichern' }), 'the button "Als Idee speichern"')],
  ['Escape', (page) => page.keyboard.press('Escape')],
  ['Schließen (X)', (page) => klick(page.locator('.sheet:not(.wa-geht) .sheet__head button[aria-label="Schließen"]'), 'the X of the sheet')],
];
async function buehne(t) {
  for (const [w, h] of [D2000, D1920]) for (const leer of [false, true]) {
    const s = await auf({ w, h, leer }); const page = s.page;
    try {
      const stand = () => page.evaluate(() => { const st = document.querySelector('.stage'), e = document.querySelector('.topbar .brand__logo'); return { x: st ? st.scrollLeft : -1, y: st ? st.scrollTop : -1, logo: e ? Math.round(e.getBoundingClientRect().left) : null }; });
      for (const [weg, geh] of WEGE) {
        const fall = `${w}x${h} ${leer ? 'empty workshop' : 'example'}, out by "${weg}"`;
        try {
          await s.geh('#/start', 900); await page.evaluate(() => { const st = document.querySelector('.stage'); if (st) { st.scrollLeft = 0; st.scrollTop = 0; } });   // (each way starts from an unrolled stage)
          const vorher = await stand(); if (vorher.logo === null) throw new Error('not found: the logo in the top bar (.topbar .brand__logo)');
          await klick(page.locator('.stage .ui .idee-merken'), 'the button "Idee festhalten" on Start');
          const titel = await s.kommt('"Idee festhalten"');
          await page.locator('.sheet:not(.wa-geht) input').first().fill('Bühnenprobe');
          await page.evaluate(() => { const st = document.querySelector('.stage'); st.scrollLeft = 0; st.scrollTop = 0; });   // (whatever the tool's own steps did so far)
          const raum = await page.evaluate(() => { const st = document.querySelector('.stage'); return st.scrollWidth - st.clientWidth; });
          const gefragt = await page.evaluate(() => { const b = [...document.querySelectorAll('.sheet:not(.wa-geht) .sheet__foot button')].pop(); if (!b) return false; b.scrollIntoView({ inline: 'center', block: 'center' }); return true; });
          if (!gefragt) throw new Error(`the sheet "${titel}" has no button in its foot`);
          await page.waitForTimeout(500);
          const offen = await stand();
          await geh(page); await page.waitForTimeout(300);
          const frage = page.locator('.sheet__frage button', { hasText: 'Verwerfen' }); if (await frage.count()) await frage.click();   // (a form that keeps no draft asks first)
          await page.waitForSelector('.sheet:not(.wa-geht)', { state: 'detached', timeout: 10000 }).catch(() => { throw new Error(`"${weg}" does not close "${titel}"`); });
          await page.waitForTimeout(1200);
          const zu = await stand(); await s.geh('#/start', 900); const danach = await stand();
          t(fall, offen.x === 0 && offen.y === 0 && zu.x === 0 && zu.y === 0 && danach.x === 0 && danach.logo === vorher.logo, `sheet "${titel}", the stage could roll ${raum} px sideways; asked to centre a button of the foot: .stage scrollLeft ${offen.x}; after the way out ${zu.x}; on Start afterwards ${danach.x}, the logo at ${danach.logo} px (before: ${vorher.logo} px)`);
          await s.bild(`buehne-${w}-${leer ? 'leer' : 'beispiel'}-${weg}`);
        } catch (e) { t(fall, false, String(e.message ?? e).split('\n')[0]); await s.zu().catch(() => {}); }
      }
    } finally { await s.close(); }
  }
}

/* ------------------------------------------------------------------ the run */
const CHECKS = { dock, fokus, buehne, ziele, laenge, platzhalter, symbole, drehen, fertig, ort, naechstes, hauptknopf };
const nur = String(o.nur || '').split(',').map((x) => x.trim()).filter(Boolean);
for (const n of nur) if (!(n in CHECKS)) { console.error(`!! --nur ${n}: not one of ${Object.keys(CHECKS).join(' | ')}`); await browser.close(); process.exit(2); }
console.log(`runde-2912 against ${APP}${VORHER ? '  (--erwarte-vorher: the state before the round, a FAIL is a finding)' : ''}`);
const tafel = []; let bad = 0;
for (const [name, check] of Object.entries(CHECKS)) {
  if (nur.length && !nur.includes(name)) continue;
  const row = { name, ok: 0, fail: 0 }; tafel.push(row);
  const t = (fall, good, info = '') => { if (good) row.ok += 1; else { row.fail += 1; bad += 1; } console.log(`${good ? 'OK  ' : 'FAIL'} ${name}: ${fall}  ·  ${info}`); };
  try { await check(t); } catch (e) { t('(the check itself)', false, String(e.message ?? e).split('\n')[0]); }
  if (row.ok + row.fail === 0) t('(the check itself)', false, 'it measured nothing');
}
await browser.close();
console.log(`\n${VORHER ? 'vorher' : 'Stand'}: ${tafel.map((r) => `${r.name} ${r.fail ? `${r.fail} FAIL${r.ok ? ` / ${r.ok} OK` : ''}` : `${r.ok} OK`}`).join(' · ')}`);
console.log(bad ? `${bad} FAIL in ${tafel.filter((r) => r.fail).length} of ${tafel.length} checks${VORHER ? ' (documented, exit code 0)' : ''}` : `all ${tafel.reduce((a, r) => a + r.ok, 0)} cases OK`);
process.exit(bad && !VORHER ? 1 : 0);
