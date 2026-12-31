/**
 * Can everything be read? Measures EVERY text of the app: its size on the glass and its contrast against the pixels behind it.
 *
 *   WASSER_APP=http://localhost:4173 node scripts/wasser/lesbar.mjs [--nur <word>] [--alles] [--bilder <folder>]
 *
 * Against a build, like all tools here, a good minute on a quiet machine, two under load; --nur takes a part. Exit 1 when something falls below what was agreed on 30.12.:
 *   size       desktop 12 px, phone 13 px; on the phone 12 px for what is read at a glance and has no room (KLEIN_HANDY)
 *   contrast   4.5 to 1, large letters (24 px, or 18.6 px bold) 3 to 1 (WCAG AA)
 *   „Mehr Kontrast“   7 to 1 for every text (WCAG AAA); placeholders 4.5
 *   „Schrift: Groß“   the smallest text a sixth larger than the agreed size
 *   desktop sheets, normal and large type at 1440x900: nothing in a sheet is wider than the sheet (--nur bogenbreite)
 *   in three sheets at 360 px with large type: no word runs out of its button or under the next one (31.12.)
 * The sizes come from the tokens --g-12 and --g-13 (src/styles/tokens.css, runde/groessen.css): a new rule uses them and no number.
 * --nur takes the lines whose name holds the word (desktop, handy, hell, dunkel, kontrast, gross); --alles prints every page.
 */
import fs from 'node:fs';
import { pw, openApp } from './lib.mjs';
import { openDesktop } from './desktop-lib.mjs';
import { lesen } from './lesbar-lib.mjs';

const arg = (n) => { const i = process.argv.indexOf(n); return i < 0 ? undefined : process.argv[i + 1]; };
const nur = arg('--nur'), bilder = arg('--bilder'), alles = process.argv.includes('--alles'); if (bilder) fs.mkdirSync(bilder, { recursive: true });

/** phone, 12 px: axes and tiles of the diagrams, counters, the names under the tab bar, the workshop's name in the head */
const KLEIN_HANDY = /wx-plot|wx-achse|wx-marke|wx-zeit|wx-feldtitel|wx-ruhig|m-tabs|nav\.glass|badge|brand|ws-chip|workshop|m-hours|\.hour|dband|\bcnt\b/;
/** Words that leave the button they belong to, that lie under the button beside them, or that leave the screen: „where: word“. (An ellipsis is a decision, not a fault.) */
const rausgelaufen = (page) => page.evaluate(() => {
  const wurzel = document.querySelector('.sheet') ?? document.querySelector('.m-main'), out = [];
  const knoepfe = [...wurzel.querySelectorAll('button, .pill')].filter((e) => e.offsetParent), rolle = (e) => e.closest('.m-hours, .mr-roll');
  const w = document.createTreeWalker(wurzel, NodeFilter.SHOW_TEXT);
  for (let n = w.nextNode(); n; n = w.nextNode()) {
    const e = n.parentElement; if (!n.data.trim() || !e.offsetParent || rolle(e) || e.closest('svg')) continue;
    const g = document.createRange(); g.selectNodeContents(n); const r = g.getBoundingClientRect(); if (!r.width) continue;
    const c = getComputedStyle(e), ab = c.overflowX !== 'visible'; const rechts = ab ? Math.min(r.right, e.getBoundingClientRect().right) : r.right, wort = n.data.trim().slice(0, 30);
    const eigen = e.closest('button, .pill'), k = eigen?.getBoundingClientRect();
    if (k && (r.left < k.left - 1 || rechts > k.right + 1)) out.push(`runs out of its button: „${wort}“`);
    if (rechts > innerWidth + 1) out.push(`leaves the screen: „${wort}“`);
    for (const b of knoepfe) if (b.closest('.sheet__body') === e.closest('.sheet__body') && b !== eigen && !b.contains(e) && !(eigen && b.contains(eigen)) && !e.contains(b)) { const q = b.getBoundingClientRect(); if (Math.min(rechts, q.right) - Math.max(r.left, q.left) > 2 && Math.min(r.bottom, q.bottom) - Math.max(r.top, q.top) > 4 && getComputedStyle(b).position !== 'absolute') out.push(`„${wort}“ lies under „${b.innerText.trim().slice(0, 20)}“`); }
  }
  return [...new Set(out)];
});
/** letters that are part of a picture: the dial of the island clock, the names on the glass in the rock, the unit in a brass instrument */
const IM_BILD = /inseluhr|island__tafel|\bmi\b|mi-(einheit|wort|zahl|strich)|tk-day/;

const BOGEN = {
  'bogen/geraete': async ({ page, go }) => { await go('#/mehr'); await page.locator('.m-kachel', { hasText: 'Geräte' }).click(); await page.waitForTimeout(700); },
  'bogen/materialrat': async ({ page, go }) => { await go('#/material'); await page.locator('.m-main').getByRole('button', { name: /Welches Material|Materialrat/ }).first().click(); await page.waitForTimeout(700); },
};
const WELTEN = ['start', 'heute', 'projekte', 'innen', 'druck', 'material', 'wetter', 'archiv'];
const LAEUFE = [
  { name: 'desktop hell Tag', format: '2000', ton: 'klar', zeit: 'tag', orte: [...WELTEN, 'bogen/einstellungen'] },
  { name: 'desktop dunkel Nacht', format: '1920', ton: 'dunkel', zeit: 'nacht', orte: WELTEN },
  { name: 'handy hell Tag', handy: true, ton: 'klar', zeit: 'tag', orte: [...WELTEN, 'mehr', 'bogen/einstellungen'] },
  { name: 'handy dunkel Nacht', handy: true, ton: 'dunkel', zeit: 'nacht', orte: [...WELTEN, 'mehr'] },
  { name: 'desktop hell Mehr Kontrast', format: '2000', ton: 'klar', zeit: 'tag', wahl: { kartenglas: 'kontrast' }, orte: ['heute', 'druck', 'material', 'wetter'] },
  { name: 'desktop dunkel Mehr Kontrast', format: '1920', ton: 'dunkel', zeit: 'nacht', wahl: { kartenglas: 'kontrast' }, orte: ['heute', 'innen', 'archiv'] },
  { name: 'handy hell Mehr Kontrast', handy: true, ton: 'klar', zeit: 'tag', wahl: { kartenglas: 'kontrast' }, orte: ['start', 'druck', 'wetter'] },
  { name: 'desktop Schrift gross', format: '2000', ton: 'klar', zeit: 'tag', wahl: { schrift: 'gross' }, orte: ['heute', 'druck'] },
  { name: 'handy Schrift gross', handy: true, ton: 'klar', zeit: 'tag', wahl: { schrift: 'gross' }, orte: ['heute', 'druck'] },
  { name: 'handy schmal Schrift gross', handy: true, breite: 360, ton: 'klar', zeit: 'tag', wahl: { schrift: 'gross' }, orte: ['wetter', 'heute', 'druck', 'mehr', 'bogen/einstellungen', 'bogen/geraete', 'bogen/materialrat'], raus: true },
].filter((l) => !nur || l.name.toLowerCase().includes(nur.toLowerCase()));
const BREITE = !nur || 'desktop bogenbreite schrift gross'.includes(nur.toLowerCase());
if (!LAEUFE.length && !BREITE) { console.error(`--nur ${nur}: no line with this word`); process.exit(2); }

const b = await pw.chromium.launch(); let fehler = 0, texte = 0; const beginn = Date.now();
const messen = async (l) => {
  const h = l.handy ? await openApp(b, 'chromium', { ton: l.ton, zeit: l.zeit, wetter: 'klar', reduced: true, scale: 1 })
    : await openDesktop({ browser: b, format: l.format, ton: l.ton, zeit: l.zeit, wetter: 'klar', uhr: 'steht', reduced: true });
  const { page } = h; const kontrast = l.wahl?.kartenglas === 'kontrast', gross = l.wahl?.schrift === 'gross';
  if (l.breite) await page.setViewportSize({ width: l.breite, height: 740 });
  if (l.wahl) {
    await page.addInitScript((w) => { try { for (const [k, v] of Object.entries(w)) localStorage.setItem(`3druckwerkbank:${k}`, v); } catch { /* no storage */ } }, l.wahl);
    await page.reload(); await page.waitForTimeout(2500);
    const an = await page.evaluate(() => [document.documentElement.hasAttribute('data-mehr-kontrast'), document.documentElement.hasAttribute('data-schrift-gross')]);
    if (an[0] !== kontrast || an[1] !== gross) { fehler++; console.log(`FAIL ${l.name}: the setting did not arrive`); }
  }
  let kleinste = 99, schwaechste = 99; const mangel = [];
  for (const ort of l.orte) {
    await h.closeSheet();
    if (BOGEN[ort]) await BOGEN[ort](h); else if (ort.startsWith('bogen/')) await h.sheet(ort.slice(6)); else if (ort === 'innen') await h.project(); else await h.go(l.handy ? `#/${ort}` : ort, 1000);
    if (!l.handy) await h.park(); await page.waitForTimeout(500);
    if (l.raus) for (const m of await rausgelaufen(page)) mangel.push(`${ort}: ${m}`);
    if (bilder) await page.screenshot({ path: `${bilder}/${l.name.replace(/ /g, '-')}-${ort.replace('/', '-')}.png` });
    const rolle = ort.startsWith('bogen/') ? '.sheet .sheet__body' : l.handy ? '.m-main' : null; const gesehen = new Set(); let n = 0;
    for (let seite = 0; seite < 8; seite++) {
      for (const t of await lesen(page)) {
        const key = t.wo + t.text + t.px; if (gesehen.has(key)) continue; gesehen.add(key); n++;
        const boden = (l.handy ? (KLEIN_HANDY.test(t.wo) ? 12 : 13) : 12) * (gross ? 7 / 6 : 1);
        if (!IM_BILD.test(t.wo) && !(gross && /tk__|island|lz-|inselschild|workshop|motto|ws-chip/.test(t.wo))) { kleinste = Math.min(kleinste, t.px); if (t.px < boden - 0.06) mangel.push(`${ort}: ${t.px} px, agreed ${Math.round(boden * 10) / 10}: „${t.text}“  ${t.wo}`); }
        const soll = kontrast ? (t.wo.includes('input') || t.wo.includes('textarea') ? 4.5 : 7) : t.px >= 24 || (t.fett && t.px >= 18.6) || !/[\p{L}\p{N}]/u.test(t.text) ? 3 : 4.5;   // (a sign without a letter, a star, is a drawing: 3)
        if (t.grund !== null && !t.gesperrt) { schwaechste = Math.min(schwaechste, t.grund); if (t.grund < soll - 0.03) mangel.push(`${ort}: contrast ${t.grund}, agreed ${soll}: „${t.text}“  ${t.wo}`); }
      }
      const weiter = rolle && await page.evaluate((s) => { const e = document.querySelector(s); if (!e || e.scrollTop + e.clientHeight >= e.scrollHeight - 4) return false; e.scrollTop += e.clientHeight * 0.8; return true; }, rolle);
      if (!weiter) break; await page.waitForTimeout(150);
    }
    texte += n; if (alles) console.log(`     ${l.name}, ${ort}: ${n} texts`);
  }
  await h.close(); fehler += mangel.length;
  console.log(`${mangel.length ? 'FAIL' : 'ok  '} ${l.name}: smallest ${kleinste} px, weakest contrast ${schwaechste} to 1`); for (const m of [...new Set(mangel)].slice(0, 30)) console.log(`       ${m}`);
};
// three lines at a time, each in a window of its own: nothing here measures time, the pictures stand still
const offen = [...LAEUFE]; await Promise.all([1, 2, 3].map(async () => { for (let l = offen.shift(); l; l = offen.shift()) await messen(l); }));
// every kind of sheet of the desktop, with the type as it is and large: nothing in it is wider than the sheet (the last tab stood out of it)
if (BREITE) for (const gross of [false, true]) {
  const h = await openDesktop({ browser: b, format: '1920', ton: 'klar', zeit: 'tag', wetter: 'klar', uhr: 'steht', reduced: true }), { page } = h; const mangel = [];
  await page.setViewportSize({ width: 1440, height: 900 }); if (gross) await page.addInitScript(() => localStorage.setItem('3druckwerkbank:schrift', 'gross')); await page.reload(); await page.waitForTimeout(2500);
  const arten = await page.evaluate(async () => {
    const m = await import([...document.querySelectorAll('script[type=module]')].map((s) => s.src)[0]); window.__s = Object.values(m).find((x) => typeof x === 'function' && x.getState?.().openSheet);
    const s = window.__s.getState(), projectId = s.projects.find((p) => p.versions.length && !p.archivedAt).id, d = (status) => s.prints.find((p) => p.status === status).id;
    return [...['projektForm', 'spule', 'geraetForm', 'geraete', 'einstellungen', 'neuerDruck', 'termin', 'inseln', 'jahrbuch', 'materialrat', 'konto', 'ort'].map((kind) => ({ kind })), { kind: 'projektForm', projectId }, { kind: 'spule', spoolId: s.spools[0].id }, { kind: 'geraet', deviceId: s.devices[0].id }, { kind: 'neuerDruck', wann: 'fertig' }, { kind: 'bericht', reportId: s.reports[0].id },
      ...['läuft', 'wartend', 'fertig'].map((x) => ({ kind: 'druck', printId: d(x) })), ...['meilensteine', 'aufgaben', 'versionen', 'drucke', 'dateien', 'material', 'werkzeuge', 'notizen', 'historie'].map((tab) => ({ kind: 'projektDetail', projectId, tab }))];
  });
  for (const a of arten) {
    await page.evaluate((x) => window.__s.getState().openSheet(x), a); await page.waitForSelector('.sheet .sheet__body'); await page.waitForTimeout(350);
    const zuviel = await page.evaluate(() => { const k = document.querySelector('.sheet:not(.wa-geht) .sheet__body'); return k.scrollWidth - k.clientWidth; });
    if (zuviel > 0) mangel.push(`${a.kind} ${a.tab ?? a.wann ?? ''}: ${zuviel} px wider than the sheet`);
    await page.evaluate(() => window.__s.getState().closeSheet()); await page.waitForTimeout(250);
  }
  await h.close(); fehler += mangel.length; console.log(`${mangel.length ? 'FAIL' : 'ok  '} desktop Bogenbreite${gross ? ' Schrift gross' : ''}: ${arten.length} sheets`); for (const m of mangel) console.log(`       ${m}`);
}
await b.close();
console.log(`${texte} texts in ${Math.round((Date.now() - beginn) / 1000)} s: ${fehler ? `${fehler} below what was agreed` : 'all as agreed'}`);
process.exit(fehler ? 1 : 0);
