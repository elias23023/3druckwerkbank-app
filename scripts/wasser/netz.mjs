// node scripts/wasser/netz.mjs [folder for pictures]   the last net (src/ui/Netz.tsx): an entry that stops its page while it is drawn takes only that page away. Head, bar of
// worlds, account and every other page stay, a sheet that stops can be closed, the next page or project is whole again. What comes in is checked in normalizeState
// (scripts/boese-werte-test.mjs); here it is played that something slips through: every date of an entry ends in 777 ms, and the browser refuses to write such a date.
// Address: WASSER_APP. Local builds only.
import assert from 'node:assert/strict';
import { APP, pw } from './lib.mjs';
assert(['localhost', '127.0.0.1'].includes(new URL(APP).hostname));
const bilder = process.argv[2]; const browser = await pw.chromium.launch(); let bad = 0;
const ok = (name, good, info = '') => { console.log(`${good ? 'OK  ' : 'FAIL'} ${name} ${good ? '' : JSON.stringify(info).slice(0, 700)}`); if (!good) bad++; };
const KEY = '3druckwerkbank:v1';
for (const [was, o] of [['Schreibtisch', { viewport: { width: 1920, height: 1080 } }], ['Handy', { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }]]) {
  const handy = !!o.isMobile, c = await browser.newContext({ timezoneId: 'Europe/Vienna', locale: 'de-AT', serviceWorkers: 'block', reducedMotion: 'reduce', ...o });
  await c.addInitScript(() => {
    localStorage.setItem('3druckwerkbank:willkommen', '1');
    const boese = (d) => { const t = d instanceof Date ? d.getTime() : typeof d === 'number' ? d : 0; if (window.BRUCH && t % 1000 === 777) throw new RangeError('Invalid time value'); };
    const P = Intl.DateTimeFormat.prototype, lesen = Object.getOwnPropertyDescriptor(P, 'format').get;
    Object.defineProperty(P, 'format', { configurable: true, get() { const f = lesen.call(this); return (d) => { boese(d); return f(d); }; } });
    for (const n of ['toISOString', 'toLocaleDateString', 'toLocaleTimeString', 'getHours', 'getDate']) { const f = Date.prototype[n]; Date.prototype[n] = function (...a) { boese(this); return f.apply(this, a); }; }
  });
  await c.route('**/*', (r) => { const u = new URL(r.request().url()); return u.origin !== new URL(APP).origin || u.pathname.startsWith('/api/') ? r.abort() : r.continue(); });
  const p = await c.newPage(); await p.clock.setFixedTime(new Date('2026-12-30T10:00:00.000Z'));
  await p.goto(APP + '/#/start'); await p.waitForSelector('.island, .m-main'); await p.waitForTimeout(1500);
  // the sample workshop, with the mark at every moment of its prints and projects
  const ids = await p.evaluate((k) => { window.dispatchEvent(new Event('wb:sichern')); const roh = localStorage.getItem(k) ?? ''; const alles = JSON.parse(roh), s = alles.state; for (const l of ['prints', 'projects']) s[l] = JSON.parse(JSON.stringify(l === 'prints' ? s.prints : s.projects).replace(/("(?:startedAt|finishedAt|bookedAt|createdAt|at)":"\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d)\.\d{3}Z/g, '$1.777Z')); window.NEU = JSON.stringify(alles); return { n: (window.NEU.match(/\.777Z/g) ?? []).length, a: s.projects[0].id, druck: s.prints.find((x) => x.status === 'läuft')?.id }; }, KEY);
  await p.evaluate((k) => { sessionStorage.setItem('neu', window.NEU); Storage.prototype.setItem = () => {}; location.hash = '#/start'; void k; }, KEY);
  await c.addInitScript((k) => { const n = sessionStorage.getItem('neu'); if (n) { localStorage.setItem(k, n); sessionStorage.removeItem('neu'); } window.BRUCH = true; }, KEY);
  await p.reload(); await p.waitForTimeout(1500);
  ok(`${was}: die Werkstatt trägt die Marke`, ids.n > 20, ids);
  const lage = () => p.evaluate((h) => { const sicht = (s) => { const e = document.querySelector(s), r = e?.getBoundingClientRect(); return !!r && r.width > 0 && r.height > 0; }; return { absturz: !!document.querySelector('.crash'), kopf: sicht(h ? '.m-head .topbar__konto' : '.topbar .topbar__konto'), leiste: sicht(h ? '.m-tabs' : '.dock'), satz: [...document.querySelectorAll('.teil-fehler')].map((e) => e.textContent), karten: [...document.querySelectorAll('.panel__body > [role="status"], .m-card > [role="status"]')].filter((e) => /^Dieser Teil konnte nicht dargestellt werden\.$/.test(e.textContent)).length }; }, handy);
  let gefallen = 0; const seiten = ['#/start', '#/heute', '#/projekte', `#/projekte/${ids.a}`, '#/druck', '#/material', '#/archiv', '#/wetter', ...(handy ? ['#/mehr'] : [])];
  for (const h of seiten) {
    await p.evaluate((x) => { location.hash = x; }, h); await p.waitForTimeout(700); const l = await lage(); if (l.satz.length || l.karten) gefallen++;
    ok(`${was} ${h}: Kopf und Leiste stehen${l.satz.length ? ', die Seite sagt einen Satz' : l.karten ? `, ${l.karten} Karte(n) sagen einen Satz` : ''}`, !l.absturz && l.kopf && l.leiste && l.satz.length <= 1 && l.satz.every((t) => /^Dieser Bereich konnte nicht dargestellt werden\./.test(t)), l);
    if (bilder && (l.satz.length || l.karten)) await p.screenshot({ path: `${bilder}/netz-${handy ? 'handy' : 'tisch'}-${h.replace(/\W+/g, '-')}.jpg`, type: 'jpeg', quality: 70 });
  }
  ok(`${was}: die Probe trifft (mindestens zwei Seiten fallen aus)`, gefallen >= 2, gefallen);
  // the way out: a page without such an entry is whole, and a project that stopped leaves the next one alone
  await p.evaluate(() => { location.hash = '#/wetter'; }); await p.waitForTimeout(500); ok(`${was}: die nächste Seite ist wieder ganz`, !(await lage()).satz.length, await lage());
  // a sheet and the search
  await p.locator(handy ? '.m-head .topbar__konto' : '.topbar button[aria-label="Einstellungen"]').click(); await p.waitForTimeout(700); ok(`${was}: ein Bogen ohne solchen Eintrag geht auf`, await p.locator('.sheet').count() === 1 && !(await lage()).satz.length, await lage()); await p.keyboard.press('Escape'); await p.waitForTimeout(600);
  if (handy) await p.locator('.m-head [aria-label="Suche"]').tap(); else await p.keyboard.press('Control+k'); await p.waitForTimeout(500); await p.keyboard.type('druck'); await p.waitForTimeout(500);
  let l = await lage(); ok(`${was}: die Suche läuft oder sagt einen Satz`, !l.absturz && l.kopf && (l.satz.length === 1 ? /^Die Suche/.test(l.satz[0]) : await p.locator('.cmd').count() === 1), l);
  if (l.satz.length) await p.locator('.teil-fehler', { hasText: 'Die Suche' }).getByRole('button').click(); else await p.keyboard.press('Escape'); await p.waitForTimeout(600); l = await lage(); ok(`${was}: … und geht zu`, !l.satz.length && await p.locator('.cmd').count() === 0, l);
  // the print whose sheet cannot be drawn: said, closed, and the next sheet opens
  await p.evaluate(() => { window.BRUCH = false; location.hash = '#/druck'; }); await p.waitForTimeout(700); const noch = p.locator('.teil-fehler button').first(); if (await noch.count()) { await noch.click(); await p.waitForTimeout(500); }
  ok(`${was}: „Noch einmal“ zeigt die Seite, sobald der Eintrag in Ordnung ist`, !(await lage()).satz.length, await lage());
  await p.evaluate(() => { window.BRUCH = true; window.WIRFT = (e) => e.preventDefault(); });
  await p.keyboard.press('Escape'); await p.evaluate(() => { location.hash = '#/heute'; }); await p.waitForTimeout(600);
  await p.locator(handy ? '.m-head button[aria-label^="Hinweise"]' : '.topbar button[aria-label^="Hinweise"]').click({ timeout: 2000 }).catch(() => {}); await p.waitForTimeout(700); l = await lage();
  ok(`${was}: ein Bogen, der ausfällt, nimmt nichts mit`, !l.absturz && l.kopf && l.leiste, l);
  const zu = p.locator('.teil-fehler', { hasText: 'Dieser Bogen' }).getByRole('button', { name: 'Schließen' }); if (await zu.count()) { await zu.click(); await p.waitForTimeout(500); ok(`${was}: … und lässt sich schließen`, !(await lage()).satz.some((t) => /Bogen/.test(t))); } else console.log(`     (${was}: der Bogen der Hinweise hielt)`);
  await c.close();
}
await browser.close(); console.log(bad ? `${bad} FAILED` : 'alles bestanden'); process.exit(bad ? 1 : 0);
