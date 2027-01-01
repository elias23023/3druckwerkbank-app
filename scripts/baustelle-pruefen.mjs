// node scripts/baustelle-pruefen.mjs [<adresse>] [--stand <kennung>] [--ohne-konto]
//   Checks a deployed site after an upload (default: the staging site). With the test account of that site (mail in WBUSER,
//   password in WBPW; neither is printed): which state it serves (<meta name="wb-stand">, compared with --stand or the local
//   commit), day and night without failed pictures or errors, a wrong password is refused with 401, a file can be uploaded,
//   read and deleted again. --ohne-konto: no sign-in at all, only what everybody may see (the page answers, the
//   security headers are there, a call to the interface from a foreign page is refused and one from the site's own page is
//   not, the server has started and its tables fit, the build is the one named with --stand, and a
//   private site hands out no data, no page, no script and no picture of the app). It needs no browser. Use only --ohne-konto
//   against the live site.
//   Behind a proxy (the cloud sessions): NODE_USE_ENV_PROXY=1 in front, as for scripts/ws-api.mjs. Without --stand the site is
//   compared with the local commit: after a commit that was not uploaded, name the uploaded one.
//   What counts against the site in the browser part is decided in scripts/baustelle-fehler.mjs (test: scripts/baustelle-pruefen-test.mjs).
import { execSync } from 'node:child_process';
import { ownErrors, ownFailure } from './baustelle-fehler.mjs';
const args = process.argv.slice(2); const flag = (n) => args.includes(n); const opt = (n) => (args.includes(n) ? args[args.indexOf(n) + 1] : undefined);
const B = (args.find((a) => a.startsWith('http')) ?? 'https://antiquewhite-falcon-428175.hostingersite.com').replace(/\/$/, '');
let soll = opt('--stand'); if (!soll) { try { soll = execSync('git log -1 --format=%h', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim(); } catch { soll = ''; } }
let bad = 0; const ok = (name, good, info = '') => { if (!good) bad += 1; console.log(`${good ? 'ok  ' : 'FAIL'} ${name}${info ? `   ${info}` : ''}`); };

const head = await fetch(B + '/', { redirect: 'manual' }); const h = (n) => head.headers.get(n) ?? '';
ok('die Seite antwortet', head.status === 200, String(head.status));
ok('Kopfzeilen: CSP, nosniff, HSTS', /default-src/.test(h('content-security-policy')) && h('x-content-type-options') === 'nosniff' && /max-age/.test(h('strict-transport-security')), [h('content-security-policy') ? '' : 'CSP fehlt', h('x-content-type-options') ? '' : 'nosniff fehlt', h('strict-transport-security') ? '' : 'HSTS fehlt'].filter(Boolean).join(', '));
// Who may call the interface (the origin check in front of /api, server/index.js): a writing call carries the origin of its page. One
// from another site is refused, and so is the site's own name over http; the site's own https page is what every signed-in browser
// sends and must pass, through the whole chain of proxy and CDN. The address asked for does not exist: the check stands in front of
// everything, so nothing is read and nothing is written, whatever the answer (404 behind the check). Only an answer of the interface
// itself is judged (its refusals are JSON with ok: false); the page of a proxy in between is named and not counted.
{
  const call = async (origin) => { try { const r = await fetch(B + '/api/herkunft-probe', { method: 'POST', redirect: 'manual', cache: 'no-store', headers: { 'Content-Type': 'application/json', Origin: origin }, body: '{}' }); const j = await r.json().catch(() => null); return { s: r.status, ours: j?.ok === false, no: r.status === 403 && j?.error === 'Falsche Herkunft.' }; } catch { return { s: 0, ours: false, no: false }; } };
  const fremd = await call('https://fremd.example'), eigen = await call(B);
  if (!fremd.ours || !eigen.ours) console.log(`     Schnittstelle: Herkunftsprüfung nicht gewertet, die Antwort kam nicht von der Schnittstelle (fremd ${fremd.s}, eigene ${eigen.s})`);
  else {
    ok('Schnittstelle: eine fremde Herkunft wird abgelehnt (403), die eigene Seite nicht', fremd.no && !eigen.no, `fremd ${fremd.s}, eigene ${eigen.s}${eigen.no ? ': Die eigene Seite wird abgelehnt, niemand kann sich anmelden oder speichern. Diesen Stand nicht auf die Hauptseite.' : ''}`);
    if (B.startsWith('https://')) { const klar = await call(B.replace(/^https:/, 'http:')); ok('Schnittstelle: derselbe Name über http gilt als fremd (403)', klar.no, `${klar.s}${klar.no ? '' : ': läuft dort ein älterer Stand?'}`); }
  }
}
if (flag('--ohne-konto')) {
  const page = await head.text(); const privat = !/name="wb-stand"/.test(page);
  console.log(privat ? 'private Seite: ohne Anmeldung ist nur die Anmeldeseite zu sehen' : `offene Seite, Stand ${/name="wb-stand" content="([^"]*)"/.exec(page)?.[1]}`);
  // What a stranger sees looks well while everybody signed in gets errors, when the tables do not fit the program: the server says
  // itself whether its start is through (`bereit`). A minute, because a table can be held for a moment.
  let g = {}; let http = 0; const until = Date.now() + 60_000;
  for (;;) { try { const r = await fetch(B + '/api/health', { cache: 'no-store' }); http = r.status; g = await r.json(); } catch { g = {}; } if ((http === 200 && g.bereit === true) || Date.now() > until) break; await new Promise((r) => { setTimeout(r, 3000); }); }
  ok('der Server ist fertig gestartet, seine Tabellen passen', http === 200 && g.db === true && g.bereit === true, `${http}${g.db === false ? ', Datenbank nicht erreichbar' : g.bereit === undefined ? ', die Antwort nennt „bereit“ nicht (älterer Stand)' : g.bereit ? '' : ', noch nicht bereit: Laufzeit-Protokoll lesen'}`);
  ok('Stand der Seite', !soll || g.stand === soll, `${g.stand || 'ohne Kennung'}${soll && g.stand !== soll ? ` statt ${soll}` : ''}`);
  if (privat) {
    const r = await fetch(B + '/api/workshops'); ok('ohne Anmeldung keine Daten', r.status === 401 || r.status === 403, String(r.status));
    // the gate refuses every file but those of its own sign-in page, before it looks whether the file exists: the names need not be real
    const offen = []; for (const u of ['/index.html', '/assets/index.js', '/img/insel-projekte-1254.webp']) { const f = await fetch(B + u, { redirect: 'manual', cache: 'no-store' }); await f.arrayBuffer().catch(() => {}); if (f.status !== 401) offen.push(`${f.status} ${u}`); }
    ok('ohne Anmeldung keine Seite, kein Skript und kein Bild der App (401)', !offen.length, offen.join(', '));
  }
  console.log(bad ? `${bad} Prüfung(en) fehlgeschlagen` : 'alle Prüfungen bestanden'); process.exit(bad ? 1 : 0);
}
const user = process.env.WBUSER, pw = process.env.WBPW; if (!user || !pw) { console.error('WBUSER und WBPW (Testkonto dieser Seite) fehlen.'); process.exit(2); }
const { chromium } = await import(process.env.PLAYWRIGHT ?? '/opt/node-tools/node_modules/playwright/index.js').then((m) => m.default ?? m);
const b = await chromium.launch();
try {
  for (const [name, zeit] of [['Tag', '2026-11-27T12:30:00+01:00'], ['Nacht', '2026-11-27T22:00:00+01:00']]) {
    const c = await b.newContext({ viewport: { width: 2000, height: 993 }, timezoneId: 'Europe/Vienna', locale: 'de-AT', serviceWorkers: 'block' }); const p = await c.newPage();
    const errors = [], failed = []; let enc = ''; let fremd = 0;   // fremd: answers of other services (the weather service) that failed; they are not the site's fault
    p.on('console', (m) => { if (m.type() === 'error') errors.push(`${m.text().slice(0, 120)} ${m.location().url}`.slice(0, 300)); }); p.on('pageerror', (e) => errors.push(String(e).slice(0, 120)));
    p.on('response', (r) => { const u = new URL(r.url()); if (u.origin !== B && r.status() >= 400) fremd += 1; const own = ownFailure(B, r.url(), r.status()); if (own) failed.push(own); if (/\/assets\/index-.*\.js$/.test(u.pathname)) enc = r.headers()['content-encoding'] ?? 'unkomprimiert'; });
    await p.goto(B + '/', { waitUntil: 'networkidle' });
    if (name === 'Tag') {
      const wrong = await p.evaluate(async (email) => { const r = await fetch('/api/auth/login', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password: `sicher-falsch-${Math.random()}` }) }); return r.status; }, user);
      ok('falsches Passwort wird abgelehnt (401)', wrong === 401, String(wrong));
    }
    if (await p.locator('#e').count()) { await p.fill('#e', user); await p.fill('#p', pw); await p.click('#b'); }
    await p.waitForSelector('.stage', { timeout: 30000 }).catch(() => {});
    ok(`${name}: angemeldet, die Bühne steht`, await p.locator('.stage').count() > 0);
    errors.length = 0; // the 401 of the wrong password above is wanted
    await p.clock.install({ time: new Date(zeit) }); await p.goto(B + '/#/projekte', { waitUntil: 'load' }); await p.reload({ waitUntil: 'load' }); await p.clock.runFor(4000); await p.waitForTimeout(3000); await p.clock.runFor(3000); await p.waitForTimeout(1500);   // not 'networkidle': a printer that reports keeps the live channel busy
    for (let i = 0; i < 30 && !(await p.evaluate(() => [...document.images].some((im) => /landschaft-/.test(im.currentSrc) && im.naturalWidth > 0))); i += 1) { await p.clock.runFor(500); await p.waitForTimeout(500); }   // the landscape has arrived (up to 15 s)
    const s = await p.evaluate(() => ({ stand: document.querySelector('meta[name="wb-stand"]')?.content ?? '', look: document.documentElement.dataset.look ?? document.querySelector('[data-look]')?.getAttribute('data-look') ?? '', land: [...document.querySelectorAll('img')].filter((i) => /landschaft-/.test(i.currentSrc)).map((i) => `${i.currentSrc.split('/').pop().split('?')[0]} ${i.naturalWidth}`), broken: [...document.querySelectorAll('img')].filter((i) => i.complete && i.currentSrc && !i.naturalWidth).length }));
    if (name === 'Tag') { ok('Stand der Seite', !soll || s.stand === soll, `${s.stand || 'ohne Kennung'}${soll && s.stand !== soll ? ` statt ${soll}` : ''}`); console.log(`     Programm ${enc}`); }
    ok(`${name}: Landschaft geladen`, s.land.length > 0 && s.land.every((l) => !l.endsWith(' 0')), `${s.look} · ${s.land.join(', ')}`);
    const eigene = ownErrors(B, errors, fremd);
    if (fremd) console.log(`     ${fremd} fehlgeschlagene Antwort(en) fremder Dienste (z. B. Wetterdienst überlastet), nicht gewertet`);
    ok(`${name}: keine fehlenden Bilder, keine Fehler`, !failed.length && !s.broken && !eigene.length, [...failed.slice(0, 3), s.broken ? `${s.broken} kaputte Bilder` : '', ...eigene.slice(0, 3)].filter(Boolean).join(' | '));
    if (name === 'Nacht') {
      const f = await p.evaluate(async () => { const j = async (u, o) => { const r = await fetch(u, { credentials: 'same-origin', ...o }); return { s: r.status, j: await r.json().catch(() => null) }; };
        const ws = await j('/api/workshops'); const w = (ws.j?.workshops ?? []).find((x) => x.role === 'owner'); if (!w) return { skip: `keine eigene Werkstatt (${ws.s})` };
        const png = Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=='), (ch) => ch.charCodeAt(0));
        const up = await j(`/api/workshops/${w.id}/files`, { method: 'POST', headers: { 'Content-Type': 'application/octet-stream', 'X-File-Name': 'pruefung.png' }, body: new Blob([png]) }); if (!up.j?.url) return { up: up.s };
        const get = await fetch(up.j.url, { credentials: 'same-origin', cache: 'no-store' }); const del = await j(`${up.j.url}/delete`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
        return { up: up.s, image: up.j.image, get: get.status, type: get.headers.get('content-type'), del: del.s, after: (await fetch(up.j.url, { credentials: 'same-origin', cache: 'no-store' })).status }; });
      if (f.skip) console.log(`     Datei-Probe übersprungen: ${f.skip}`); else ok('Datei: hochladen, lesen, löschen', f.up === 200 && f.image === true && f.get === 200 && f.type === 'image/png' && f.del === 200 && f.after === 404, JSON.stringify(f));
    }
    await c.close();
  }
} finally { await b.close(); }
console.log(bad ? `${bad} Prüfung(en) fehlgeschlagen` : 'alle Prüfungen bestanden'); process.exit(bad ? 1 : 0);
