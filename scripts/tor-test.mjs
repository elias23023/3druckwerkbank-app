// node scripts/tor-test.mjs
//   The gate of the private site (server/tor.js) without a server and without a browser: what a visitor without a session
//   gets, which files are let through (an exact list), and that the page asks nothing of another site.
//   Request and answer are small stand-ins for the two Express objects.
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import vm from 'node:vm';
import { makeGate, seasonOf } from '../server/tor.js';
let bad = 0; let n = 0;
const t = (name, ok, info = '') => { n++; if (!ok) bad++; console.log(ok ? 'OK  ' : 'FAIL', name, ok ? '' : info); };

// a build folder with the files the gate looks for, and others it must not hand out
const pub = fs.mkdtempSync(path.join(os.tmpdir(), 'tor-test-')); for (const d of ['img', 'assets', 'icons']) fs.mkdirSync(path.join(pub, d));
const put = (rel, text = rel) => fs.writeFileSync(path.join(pub, rel), text);
for (const s of ['winter', 'fruehling', 'sommer', 'herbst']) for (const p of ['mittag', 'nacht', 'morgen']) for (const e of ['avif', 'webp']) put(`img/landschaft-wolken-${s}-${p}-1672.${e}`);
for (const f of ['insel-heute-1254.webp', 'insel-heute-640.webp', 'insel-heute-nacht-1254.webp', 'insel-heute-nacht-640.webp', 'insel-heute-2048.webp', 'insel-projekte-1254.webp']) put('img/' + f);
for (const f of ['fraunces-latin-600-normal-AAAA1111.woff2', 'inter-latin-400-normal-BBBB2222.woff2', 'inter-latin-600-normal-CCCC3333.woff2', 'caveat-latin-600-normal-DDDD4444.woff2', 'inter-latin-500-normal-EEEE5555.woff2', 'index-FFFF6666.js']) put('assets/' + f);
const gate = makeGate({ pub, retry: '10', linkAlive: async (_req, token) => (token === 'a'.repeat(64) ? { email: 'mara@example.com', first: false } : token === 'e'.repeat(64) ? { email: 'neu@example.com', first: true } : null) });

const ask = (method, url, o = {}) => new Promise((done) => {
  const u = new URL(url, 'http://x'); const out = { status: 200, head: {}, body: null, file: null, next: false, redirect: null };
  const req = { method, path: u.pathname, query: Object.fromEntries(u.searchParams), get: (h) => (o.headers || {})[h], is: (type) => (o.type === type ? type : false) };
  const res = { headersSent: false,
    set(a, b) { if (typeof a === 'string') out.head[a] = b; else Object.assign(out.head, a); return res; }, status(s) { out.status = s; return res; },
    type(x) { out.head['Content-Type'] = x; return res; }, send(b) { out.body = String(b); done(out); return res; }, json(j) { out.body = JSON.stringify(j); out.json = j; done(out); return res; },
    redirect(s, to) { out.status = s; out.redirect = to; done(out); return res; }, sendFile(f) { out.file = f; done(out); return res; } };
  if (o.open) { if (!gate.open(req, res)) { out.open = false; done(out); } return; }
  gate.answer(req, res, () => { out.next = true; done(out); });
});

t('Jahreszeit folgt dem Monat', ['winter', 'winter', 'fruehling', 'fruehling', 'fruehling', 'sommer', 'sommer', 'sommer', 'herbst', 'herbst', 'herbst', 'winter'].every((s, m) => seasonOf(new Date(2026, m, 15)) === s));
t('genau 24 Dateien unter /tor/', gate.files.length === 24 && gate.files.every((f) => /^(himmel-(winter|fruehling|sommer|herbst)-(tag|nacht)\.(avif|webp)|insel-(tag|nacht)-(1254|640)\.webp|(fraunces-600|inter-400|inter-600|caveat-600)\.woff2)$/.test(f)), gate.files.join(' '));

const page = await ask('GET', '/');
t('Seite: 200, nicht speichern, nicht indexieren', page.status === 200 && page.head['Cache-Control'] === 'no-store' && page.head['X-Robots-Tag'] === 'noindex, nofollow' && page.head['Content-Type'] === 'text/html');
t('Formular: method=post, action="/", Knopf gesperrt bis das Skript läuft', /<form id="f" method="post" action="\/"/.test(page.body) && /<button type="submit" class="knopf" id="b" disabled>/.test(page.body));
t('Felder für Passwort-Manager', /name="email" autocomplete="username"/.test(page.body) && /name="password" autocomplete="current-password"/.test(page.body) && /<label for="e">/.test(page.body) && /<label for="p"/.test(page.body) && /enterkeyhint="next"/.test(page.body) && /enterkeyhint="go"/.test(page.body));
const refs = [...page.body.matchAll(/(?:src|href|srcset)="([^"]+)"/g)].flatMap((m) => m[1].split(',').map((x) => x.trim().split(' ')[0]));
t('Seite lädt nur eigene Adressen des Tors', refs.length > 5 && refs.every((r) => /^\/(privat\.(css|js)\?v=[a-f0-9]+|tor\/[\w.-]+\?v=[a-f0-9]+|icons\/(icon-192|favicon-32|apple-touch-icon)\.png)$/.test(r)), refs.join(' '));
t('jede Adresse der Seite wird ohne Sitzung beantwortet', (await Promise.all(refs.map(async (r) => { const a = await ask('GET', r, { open: true }); return a.open !== false || (await ask('GET', r)).next; }))).every(Boolean));
const css = await ask('GET', refs.find((r) => r.startsWith('/privat.css')), { open: true }); const js = await ask('GET', refs.find((r) => r.startsWith('/privat.js')), { open: true });
t('Stil und Skript: öffentlich und mit ?v= für immer', css.head['Cache-Control'] === 'public, max-age=31536000, immutable' && js.head['Cache-Control'] === 'public, max-age=31536000, immutable');
t('ohne ?v=: jedes Mal fragen', (await ask('GET', '/privat.css', { open: true })).head['Cache-Control'] === 'public, no-cache' && (await ask('GET', '/tor/inter-400.woff2', { open: true })).head['Cache-Control'] === 'public, no-cache');
t('nichts verlässt die Seite', ![page.body, css.body, js.body].some((x) => /(?:https?:)?\/\/(?!www\.w3\.org\/2000\/svg)[a-z0-9-]+\.[a-z]/i.test(x.replace(/%3A%2F%2Fwww\.w3\.org/g, ''))));
t('Skript ist gültiges JavaScript', (() => { try { new vm.Script(js.body); return true; } catch { return false; } })());
t('Schrift liegt unter fester Adresse, Datei aus assets/', (await ask('GET', '/tor/caveat-600.woff2', { open: true })).file === path.join(pub, 'assets', 'caveat-latin-600-normal-DDDD4444.woff2'));
t('Insel liegt unter fester Adresse, Datei aus img/', (await ask('GET', '/tor/insel-nacht-640.webp', { open: true })).file === path.join(pub, 'img', 'insel-heute-nacht-640.webp'));

// ---- no type under 12 px (hard rule 16; scripts/schriftgroesse-test.mjs reads the stylesheets of the app, this one is built here).
// A size that follows the screen (vw, cqw) has no floor: only the sign on the island may have one, lettering inside the picture
// like .island__tafel in the app.
// A size in em or % counts against the 16 px of the page; what stands behind the stroke of `font:` is the line height.
{ const klein = (text) => { const out = [];
    for (const m of text.matchAll(/([^{}]+)\{([^{}]*)\}/g)) for (const g of m[2].matchAll(/(?:^|;)\s*font(?:-size)?\s*:([^;]+)/g)) {
      const v = g[1].split('/')[0]; const px = /(?:^|[\s(,])(\d*\.?\d+)px/.exec(v); const rel = /(?:^|[\s(,])(\d*\.?\d+)(em|%)/.exec(v);
      const frei = /\d(?:vw|vh|vmin|vmax|svh|cqw|cqh|cqi|pt|rem)\b/.test(v) || /\b(?:smaller|x-small|xx-small)\b/.test(v);
      if ((px && Number(px[1]) < 12) || (rel && Number(rel[1]) * (rel[2] === '%' ? 0.16 : 16) < 12) || (frei && m[1].trim() !== '.insel__tafel')) out.push(`${m[1].trim().slice(0, 40)} ${g[1].trim().slice(0, 40)}`);
    }
    return out; };
  const zu = ['a{font-size:11px}', 'a{color:red; font-size: 11px}', 'a{font-size:.6em}', 'a{font-size : 70%}', 'a{font : 600 11px/1.4 Inter}', 'a{font-size:x-small}', 'a{font-size:3vw}', 'a{font-size:.7rem}'].filter((x) => klein(x).length !== 1);
  const auf = ['a{font-size:12px}', 'a{font:400 16px/1.45 Inter}', 'a{font:inherit;font-weight:600}', 'a{font-size:1em}', 'a{font-size:75%}', 'a{font:400 16px/11px Inter}', '.insel__tafel{font-size:3.2cqw}', 'a{font-family:x;font-variant-numeric:tabular-nums}'].filter((x) => klein(x).length !== 0);
  t('die Suche nach kleiner Schrift sieht jede Schreibweise: px, em, %, Wörter, mit und ohne Leerzeichen', zu.length === 0 && auf.length === 0, `nicht gemeldet: ${zu.join(' ')} · zu Unrecht gemeldet: ${auf.join(' ')}`);
  const hier = klein(css.body);
  t('keine Schrift unter 12 px im Stil des Tors', /font-size:\d/.test(css.body) && hier.length === 0, hier.join(' | ')); }

// ---- what the gate leaves in a browser whose session ended while the app was closed: by name the keys „Abmelden“ in the app keeps
// (wipePrivate in src/lib/cloud.ts with istGrafikwahl in src/lib/geraetegrafik.ts). Two lists in two programs: compared here.
{ const stays = new RegExp(/STAYS = \/(.*?)\/;/.exec(js.body)?.[1] ?? '^$'); const lies = (rel) => fs.readFileSync(new URL(rel, import.meta.url), 'utf8');
  const wahl = lies('../src/lib/geraetegrafik.ts'); const kept = /export const istGrafikwahl = ([\s\S]*?);\n/.exec(wahl)?.[1] ?? '';
  const keys = [...wahl.matchAll(/export const (\w+) = geraetewahl\('3druckwerkbank:([\w:-]+)'/g)].filter((m) => kept.includes(`${m[1]}.behalten(`)).map((m) => m[2]);
  const fixed = [...(/if \(!\[([^\]]+)\]\.includes\(k\)\) localStorage\.removeItem\(k\)/.exec(lies('../src/lib/cloud.ts'))?.[1] ?? '').matchAll(/'3druckwerkbank:([\w:-]+)'/g)].map((m) => m[1]);
  const app = [...fixed, ...keys, ...(kept.includes('profilBehalten(') ? ['designprofil:1'] : [])];
  t('jede Ansichts-Einstellung, die „Abmelden“ in der App behält, bleibt auch am Tor', fixed.length === 3 && keys.length >= 6 && app.every((k) => stays.test(k)), `fehlt am Tor: ${app.filter((k) => !stays.test(k)).join()} (${fixed.length} feste, ${keys.length} gewählte)`);
  const names = (/^\^\((.*)\)\$$/.exec(stays.source)?.[1] ?? '').split('|').map((x) => x.replace(/:\.\*$/, ':1'));
  t('und sonst bleibt am Tor nichts: keine Werkstatt, kein Konto', names.length === app.length && names.every((k) => app.includes(k)) && !['echt:v1', 'konto', 'live', 'cloud', 'werkstatt-hinweis'].some((k) => stays.test(k)), names.filter((k) => !app.includes(k)).join()); }

for (const u of ['/assets/index-FFFF6666.js', '/assets/inter-latin-500-normal-EEEE5555.woff2', '/assets/caveat-latin-600-normal-DDDD4444.woff2', '/img/insel-heute-640.webp', '/img/insel-projekte-1254.webp', '/img/landschaft-wolken-winter-mittag-1672.webp', '/manifest.webmanifest', '/robots.txt', '/icons/icon-512.png', '/index.html', '/tor/insel-tag-2048.webp', '/tor/himmel-winter-morgen.webp', '/tor/inter-500.woff2', '/tor/../img/insel-projekte-1254.webp', '/TOR/inter-400.woff2', '/privat.css.map']) {
  const o = await ask('GET', u, { open: true }); const a = o.open === false ? await ask('GET', u) : o;
  t('401 ohne Sitzung: ' + u, o.open === false && a.status === 401 && !a.next && a.file === null && a.head['Cache-Control'] === 'no-store');
}
for (const u of ['/icons/icon-192.png', '/icons/favicon-32.png', '/icons/favicon-16.png', '/icons/apple-touch-icon.png']) t('Symbol geht an die App-Dateien weiter: ' + u, (await ask('GET', u)).next);
const sw = await ask('GET', '/sw.js');
t('Wächter: fragt die Fenster, lädt nur die anderen neu', sw.status === 200 && sw.head['Cache-Control'] === 'no-store' && /wb-tor\?/.test(sw.body) && /navigate/.test(sw.body) && /caches\.delete/.test(sw.body) && /unregister/.test(sw.body) && (() => { try { new vm.Script(sw.body); return true; } catch { return false; } })());
t('Skript der Seite antwortet dem Wächter', /wb-tor\?/.test(js.body) && /postMessage\('wb-tor'\)/.test(js.body));

t('Formular vom Browser selbst gesendet: 303 nach /', (await ask('POST', '/', { type: 'application/x-www-form-urlencoded' })).redirect === '/');
t('anderer POST: 401', (await ask('POST', '/', { type: 'application/json' })).status === 401 && (await ask('POST', '/anderswo', { type: 'application/x-www-form-urlencoded' })).status === 401);
t('Adresse mit Passwort: 303 nach /', (await ask('GET', '/?email=a%40b.c&password=x')).redirect === '/' && (await ask('GET', '/?password=')).redirect === '/');
t('Link lebt', (await ask('POST', '/tor/link', { headers: { 'X-Tor-Link': 'a'.repeat(64) } })).json.alive === true);
t('ein lebender Link nennt sein Konto, ein toter nichts', (await ask('POST', '/tor/link', { headers: { 'X-Tor-Link': 'a'.repeat(64) } })).json.email === 'mara@example.com' && !('email' in (await ask('POST', '/tor/link', { headers: { 'X-Tor-Link': 'b'.repeat(64) } })).json));
t('Link tot oder gekürzt', (await ask('POST', '/tor/link', { headers: { 'X-Tor-Link': 'b'.repeat(64) } })).json.alive === false && (await ask('POST', '/tor/link', { headers: { 'X-Tor-Link': 'abc' } })).json.alive === false && (await ask('POST', '/tor/link')).json.alive === false);
const wartet = (html, s) => new RegExp(`<noscript><meta http-equiv="refresh" content="${s}"></noscript><script src="/warten\\.js\\?v=[a-f0-9]+" data-s="${s}" defer></script>`).test(html) && [...html.matchAll(/http-equiv="refresh"/g)].length === 1 && [...html.matchAll(/<script/g)].length === 1;
t('Störungsseite: fragt von selbst wieder (Skript, ohne Skript der Browser), ohne Symbol der App', wartet(gate.away, 10) && !/\/icons\/icon-192/.test(gate.away) && /Kurze Störung/.test(gate.away));
t('Umbau-Seite: ruhig, fragt von selbst wieder, dieselbe Karte wie die Störungsseite', wartet(gate.building, 5) && /Wir bauen kurz um/.test(gate.building) && !/Störung/.test(gate.building) && gate.building.includes('karte--kurz'));
t('dauert der Umbau Minuten, sagt die Seite es und verspricht kein „gleich“', wartet(gate.stuck, 15) && /Das dauert länger/.test(gate.stuck) && /Betreiber/.test(gate.stuck) && !/[Gg]leich/.test(gate.stuck.replace(/<[^>]+>/g, '')));
{ const worte = gate.closed.replace(/<[^>]+>/g, ' '); // no readable address on the list, no configuration: nothing is rebuilt and nothing is broken for a moment
  t('ist die Seite zu, bis der Betreiber etwas richtet, sagt sie genau das: kein Umbau, keine Störung, kein „gleich“', wartet(gate.closed, 15) && /Gerade geschlossen/.test(worte) && /Betreiber/.test(worte) && /von selbst/.test(worte) && !/Umbau|bauen|Störung|[Gg]leich|dauert/.test(worte) && gate.closed.includes('karte--kurz') && !/\/icons\/icon-192/.test(gate.closed), worte.slice(-220)); }
{ const o = await ask('GET', /\/warten\.js\?v=[a-f0-9]+/.exec(gate.building)[0], { open: true }); t('das Skript dieser Seiten geht ohne Sitzung hinaus, für immer', o.status === 200 && o.head['Cache-Control'] === 'public, max-age=31536000, immutable' && o.head['Content-Type'] === 'application/javascript');
  // played: what it does with the answers. A hash in the address: only a real reload asks again, a refresh to the same address is a jump within the page.
  const spiel = async (...antworten) => { const timers = []; let neu = 0; const gefragt = []; const status = { innerHTML: 'alt', replaceChildren(x) { this.innerHTML = x; } }; const doc = { currentScript: { dataset: { s: '5' } }, title: 'alt', querySelector: () => status };
    vm.runInNewContext(o.body, { document: doc, location: { pathname: '/', search: '', hash: '#/material', reload() { neu += 1; } }, window: { addEventListener() {} }, setTimeout: (fn, ms) => timers.push([fn, ms]), DOMParser: class { parseFromString(text) { return { title: text, querySelector: () => (text ? { innerHTML: text, childNodes: [text] } : null) }; } },
      fetch: async (url) => { gefragt.push(url); const a = antworten.shift(); if (a === undefined) throw new Error('kein Netz'); return { status: a[0], text: async () => a[1] }; } });
    for (let i = 0; i < 4 && timers.length; i++) { const [fn, ms] = timers.shift(); if (ms !== 5000) return null; fn(); for (let k = 0; k < 8; k++) await new Promise((r) => setImmediate(r)); if (neu) break; } return { neu, gefragt: gefragt.length, text: status.innerHTML, title: doc.title }; };
  let r = await spiel([503, 'alt'], [200, 'app']); t('Umbau vorbei: lädt neu', r?.neu === 1 && r.gefragt === 2, JSON.stringify(r)); r = await spiel(undefined, undefined, [200, 'app']); t('ein Server, der gerade startet, antwortet nicht: fragt weiter und lädt dann neu', r?.neu === 1 && r.gefragt === 3, JSON.stringify(r));
  r = await spiel([503, 'dauert länger'], [503, ''], [502, '']); t('andere Worte werden ausgetauscht, eine fremde Fehlerseite nicht', r?.neu === 0 && r.text === 'dauert länger' && r.title === 'dauert länger' && r.gefragt === 4, JSON.stringify(r)); }

// ---- the script of the page, run against a small stand-in for the document: what it says and when the button is locked
// health: the answers of /api/health in order (true/false = mail, 'aus' = no answer, or a promise of one); post: answer of a sent form
const flush = async () => { for (let i = 0; i < 6; i++) await new Promise((r) => setImmediate(r)); };
const later = () => { let go; const p = new Promise((r) => { go = r; }); return { p, go }; };
const stage = async ({ hash = '', health = [], post = async () => ({ status: 200, body: { ok: true } }) } = {}) => {
  const els = new Map(); const posts = [], bodies = []; const body = {};
  const el = (id) => {
    if (id === 'i' || id === 's') return null; // no island, no late notice
    if (!els.has(id)) { const attrs = {}; const on = {}; els.set(id, { value: '', style: {}, textContent: '', className: '', type: id === 'p' ? 'password' : '', on, classList: { add() {}, remove() {} }, setAttribute(k, v) { attrs[k] = String(v); }, getAttribute: (k) => attrs[k] ?? null, addEventListener(ev, fn) { on[ev] = fn; }, focus() {}, select() {}, remove() {} }); }
    return els.get(id);
  };
  const location = { hash, pathname: '/', search: '', reload() {} };
  const answer = (status, body, wait = null) => ({ status, ok: status >= 200 && status < 300, headers: { get: (h) => (h === 'Retry-After' ? wait : null) }, json: async () => body });
  const fetch = async (url, o = {}) => {
    if (url !== '/api/health') { posts.push(url); bodies.push(o.body ? JSON.parse(o.body) : {}); const r = await post(url); return answer(r.status, r.body, r.wait); }
    const next = await health.shift(); if (typeof next !== 'boolean') throw new Error('kein Netz');
    return answer(200, { configured: true, private: true, mail: next });
  };
  const store = { getItem: () => null, setItem() {}, removeItem() {} };
  vm.runInNewContext(js.body, { document: { getElementById: el, querySelector: () => null, body, title: '' }, window: { addEventListener() {} }, navigator: {}, location, history: { replaceState(_a, _b, to) { location.hash = to.includes('#') ? to.slice(to.indexOf('#')) : ''; } }, sessionStorage: store, localStorage: store, matchMedia: () => ({ matches: false }), setTimeout: () => 0, fetch, Blob });
  await flush();
  const m = el('m'); const b = el('b');
  return { m, b, e: el('e'), p: el('p'), c: el('c'), body, bodies, location, posts, locked: () => b.getAttribute('aria-disabled') === 'true', other: async () => { el('v').on.click(); await flush(); }, first: async () => { el('n').on.click(); await flush(); }, g: el('g'), t: el('t'), submit: async () => { el('f').on.submit({ preventDefault() {} }); await flush(); } };
};
const antwortet = (...list) => async () => list.shift();
const NO_MAIL = /^Dieser Server kann gerade keine E-Mails senden\./;
let s = await stage();
t('Seite ohne Marke: kein Satz, Knopf frei', s.m.textContent === '' && !s.locked());
s = await stage({ hash: '#abgemeldet' });
t('"#abgemeldet": Satz zum Abmelden, Marke aus der Adresse', /^Du bist abgemeldet\./.test(s.m.textContent) && s.m.className === 'meldung meldung--gut' && s.location.hash === '');
s = await stage({ hash: '#sitzung' });
t('"#sitzung": Anmeldung wurde beendet, als Warnung, Marke aus der Adresse', /^Deine Anmeldung wurde beendet\./.test(s.m.textContent) && /nicht gesendet/.test(s.m.textContent) && s.m.className === 'meldung meldung--fehler' && s.location.hash === '', s.m.textContent);
s = await stage({ hash: '#anderswo' });
t('andere Marke: kein Satz', s.m.textContent === '');

s = await stage({ health: [false, true] }); await s.other();
t('Mail nicht bereit: Knopf gesperrt, Grund steht da', s.locked() && NO_MAIL.test(s.m.textContent), s.m.textContent);
await s.other();
t('zurück zum Anmelden: Satz weg, Knopf frei', !s.locked() && s.m.textContent === '');
await s.other();
t('Mail wieder bereit: Knopf frei, kein Satz', !s.locked() && s.m.textContent === '', s.m.textContent);
s.e.value = 'a@b.at'; await s.submit();
t('dann geht der Link hinaus', s.posts.join() === '/api/auth/reset-request' && /E-Mail unterwegs/.test(s.m.textContent));

s = await stage({ health: [false, 'aus'] }); await s.other(); await s.other(); await s.other();
t('keine neue Antwort: gesperrt bleibt gesperrt, mit Grund', s.locked() && NO_MAIL.test(s.m.textContent), s.m.textContent);
s.e.value = 'a@b.at'; await s.submit();
t('gesperrter Knopf sendet nichts und sagt warum', s.posts.length === 0 && s.locked() && NO_MAIL.test(s.m.textContent));

const slow = later(); const old = later();
s = await stage({ health: [old.p, true] }); await s.other(); await s.other(); await s.other(); old.go(false); await flush();
t('alte Antwort kommt nach der neuen: zählt nicht', !s.locked() && s.m.textContent === '', s.m.textContent);
const sent = later();
s = await stage({ health: [slow.p], post: () => sent.p }); await s.other(); s.e.value = 'a@b.at'; await s.submit(); slow.go(false); await flush(); sent.go({ status: 200, body: { ok: true } }); await flush();
t('Antwort zur Mail kommt während des Sendens: kein „unterwegs“', s.posts.length === 1 && s.locked() && NO_MAIL.test(s.m.textContent), s.m.textContent);

s = await stage({ hash: '#/konto/reset/abc', health: [true] });
t('gekürzter Link: neuer Link wird angeboten', s.m.textContent === 'Der Link ist unvollständig. Fordere hier einen neuen an.' && !s.locked(), s.m.textContent);
s = await stage({ hash: '#/konto/reset/abc', health: [false] });
t('gekürzter Link, Mail nicht bereit: beides gesagt, kein Angebot', /^Der Link ist unvollständig\. Dieser Server kann gerade keine E-Mails senden\./.test(s.m.textContent) && !/Fordere/.test(s.m.textContent) && s.locked(), s.m.textContent);
s = await stage({ hash: '#/konto/reset/' + 'b'.repeat(64), health: [true], post: async () => ({ status: 200, body: { ok: true, alive: false } }) });
t('toter Link: Satz bleibt stehen, wenn die Mail-Antwort kommt', s.m.textContent === 'Der Link ist abgelaufen oder wurde schon benutzt. Fordere hier einen neuen an.' && !s.locked(), s.m.textContent);

// ---- a listed person without an account
t('„Erstes Mal hier?“ steht da und ist nur beim Anmelden zu sehen', /id="n">Erstes Mal hier\?<\/button>/.test(page.body) && /body:not\(\.modus-an\) #n\{display:none\}/.test(css.body));
s = await stage({ health: [true] }); await s.first(); s.e.value = 'neu@example.com'; await s.submit();
t('erstes Mal: dieselbe Adresse des Servers wie beim vergessenen Passwort, die Antwort verrät nichts', s.posts.join() === '/api/auth/reset-request' && /^Ist die Adresse freigegeben, ist eine E-Mail unterwegs\./.test(s.m.textContent) && s.p.disabled && s.body.className === 'modus-weg', s.m.textContent);
await s.other(); t('zurück zum Anmelden', s.body.className === 'modus-an' && s.m.textContent === '');
s = await stage({ health: [false] }); await s.first(); s.e.value = 'neu@example.com'; await s.submit(); t('erstes Mal ohne Mail: gesperrt mit Grund, nichts geht hinaus', s.locked() && NO_MAIL.test(s.m.textContent) && s.posts.length === 0);
s = await stage({ hash: '#/konto/reset/' + 'e'.repeat(64), post: antwortet({ status: 200, body: { ok: true, alive: true, first: true, email: 'neu@example.com' } }, { status: 200, body: { ok: true } }) });
t('der Link aus der Mail begrüßt und fragt nach einem Passwort', s.g.textContent === 'Willkommen' && /neues Konto/.test(s.t.textContent) && s.body.className === 'modus-neu'); s.p.value = 'mein-passwort'; await s.submit(); t('das Passwort geht hinaus, die Werkstatt öffnet sich', s.posts[1] === '/api/auth/reset' && s.bodies[1].password === 'mein-passwort' && s.locked());
// ---- a listed person without an account who comes from an invitation: the way through the mail leads back to it
const EINL = '#/einladung/' + 'c'.repeat(64);
s = await stage({ hash: EINL, health: [true] }); await s.first(); s.e.value = 'neu@example.com'; await s.submit(); t('von der Einladung her: sie geht mit der Bitte um einen Link mit', s.bodies[0].invite === 'c'.repeat(64) && s.bodies[0].email === 'neu@example.com' && s.location.hash === EINL, JSON.stringify(s.bodies[0]));
s = await stage({ health: [true] }); await s.first(); s.e.value = 'neu@example.com'; await s.submit(); t('ohne Einladung: nur die Adresse', JSON.stringify(s.bodies[0]) === '{"email":"neu@example.com"}');
s = await stage({ hash: '#/konto/reset/' + 'e'.repeat(64) + EINL.slice(1), post: antwortet({ status: 200, body: { ok: true, alive: true, first: true, email: 'neu@example.com' } }, { status: 200, body: { ok: true } }) }); s.p.value = 'mein-passwort'; await s.submit();
t('der Link aus dieser Mail: das Passwort gilt für den Link, danach steht die Einladung in der Adresse', s.posts.slice(0, 2).join() === '/tor/link,/api/auth/reset' && s.bodies[1].token === 'e'.repeat(64) && s.location.hash === EINL, `${JSON.stringify(s.bodies[1])} ${s.location.hash}`);
s = await stage({ hash: '#/konto/reset/' + 'e'.repeat(64) + '/einladung/unfug', post: antwortet({ status: 200, body: { ok: true, alive: true } }, { status: 200, body: { ok: true } }) }); s.p.value = 'mein-passwort'; await s.submit(); t('ein verstümmelter Rest wird nicht mitgenommen', s.body.className === 'modus-neu' && s.location.hash === '', s.location.hash);
t('nur ein erster Link sagt, dass er einer ist', (await ask('POST', '/tor/link', { headers: { 'X-Tor-Link': 'e'.repeat(64) } })).json.first === true && (await ask('POST', '/tor/link', { headers: { 'X-Tor-Link': 'a'.repeat(64) } })).json.first === false);

// ---- the second step: the fourth state of the same form
t('Feld für den Code: steht da, gesperrt und unsichtbar, bis er gefragt ist', /<input id="c" type="text" name="code" autocomplete="one-time-code" inputmode="numeric"[^>]* disabled>/.test(page.body) && /#lc,\.modus-code #le\{display:none\}/.test(css.body) && /<label for="c">/.test(page.body));
t('die Seite selbst sagt nicht, ob jemand den zweiten Schritt hat', !/zweite[rn]? Schritt/i.test(page.body));
const TICKET = 'c'.repeat(64); const antworten = (...list) => async () => list.shift(); const noetig = { status: 401, body: { ok: false, kind: 'second', error: 'Code nötig.', ticket: TICKET } };
s = await stage({ post: antworten(noetig, { status: 401, body: { ok: false, kind: 'code' } }, { status: 200, body: { ok: true } }) }); s.e.value = 'a@b.at'; s.p.value = 'geheim12'; await s.submit();
t('Passwort stimmt, Code nötig: das Feld kommt, das Passwort ist aus dem Formular, kein Fehler', s.body.className === 'modus-code' && s.p.value === '' && s.p.disabled && s.e.disabled && !s.c.disabled && s.m.textContent === '' && !s.locked(), s.m.textContent);
s.c.value = '12345'; await s.submit(); t('ein halber Code wird nicht gesendet', s.posts.length === 1 && /6 Ziffern/.test(s.m.textContent));
s.c.value = '000 000'; await s.submit(); t('falscher Code: ein eigener Satz, das Feld bleibt', s.posts[1] === '/api/auth/second' && s.bodies[1].ticket === TICKET && !('password' in s.bodies[1]) && /^Der Code stimmt nicht/.test(s.m.textContent) && s.body.className === 'modus-code', s.m.textContent);
s.c.value = '1234 5678 9012'; await s.submit(); t('ein Wiederherstellungscode geht im selben Feld, dann öffnet sich die Werkstatt', s.posts[2] === '/api/auth/second' && s.bodies[2].code === '1234 5678 9012' && s.locked());
for (const [wait, want, zu] of [['68400', /^Für heute .*Nimm bitte einen Wiederherstellungscode/, false], ['600', /warte 10 Minuten/, true]]) {
  s = await stage({ post: antworten(noetig, { status: 429, wait, body: { ok: false, kind: 'rate' } }) }); s.e.value = 'a@b.at'; s.p.value = 'geheim12'; await s.submit(); s.c.value = '123456'; await s.submit();
  t(`zu viele Codes, Wartezeit ${wait} s: ein wahrer Satz, der Knopf ${zu ? 'ruht' : 'bleibt für den Wiederherstellungscode frei'}`, want.test(s.m.textContent) && s.locked() === zu, `${s.m.textContent} ${s.locked()}`);
}
for (const [left, want] of [[0, /^Kein Wiederherstellungscode mehr/], [1, /^Noch ein /], [2, /^Noch 2 /]]) {
  s = await stage({ post: antworten(noetig, { status: 200, body: { ok: true, codesLeft: left } }) }); s.e.value = 'a@b.at'; s.p.value = 'geheim12'; await s.submit(); s.c.value = '123456789012'; await s.submit();
  const da = want.test(s.m.textContent) && !s.locked() && s.b.textContent === 'Weiter zur Werkstatt' && s.c.value === ''; await s.submit(); const doppelt = s.b.textContent === 'Weiter zur Werkstatt'; await new Promise((r) => setTimeout(r, 850)); await s.submit();
  t(`noch ${left} Wiederherstellungscodes: es steht da, bevor die Werkstatt aufgeht, und ein Doppelklick geht nicht darüber hinweg`, da && doppelt && s.b.textContent === 'Die Werkstatt öffnet sich …' && s.posts.filter((x) => x.startsWith('/api/auth/')).length === 2, `${da} ${doppelt} ${s.m.textContent} ${s.b.textContent}`);
}
s = await stage({ post: antworten(noetig, { status: 200, body: { ok: true, codesLeft: 3 } }) }); s.e.value = 'a@b.at'; s.p.value = 'geheim12'; await s.submit(); s.c.value = '123456789012'; await s.submit(); t('noch genug Codes: die Werkstatt geht gleich auf', s.locked() && s.m.textContent === '');
s = await stage({ post: antworten(noetig, { status: 400, body: { ok: false, kind: 'ticket' } }) }); s.e.value = 'a@b.at'; s.p.value = 'geheim12'; await s.submit(); s.c.value = '123456'; await s.submit(); t('zu lange gewartet: zurück zum Passwort, mit Grund', s.body.className === 'modus-an' && /zu lange gedauert/.test(s.m.textContent) && s.c.disabled && s.c.value === '', s.m.textContent);
s = await stage({ post: antworten(noetig, { status: 401, body: { ok: false } }) }); s.e.value = 'a@b.at'; s.p.value = 'geheim12'; await s.submit(); await s.other(); t('zurück zum Anmelden: Code und Ticket sind weg', s.body.className === 'modus-an' && s.c.disabled && !s.e.disabled); s.p.value = 'x'; await s.submit(); t('und das nächste Anmelden geht wieder mit Adresse und Passwort', s.posts[1] === '/api/auth/login' && !('ticket' in s.bodies[1]) && s.m.textContent === 'E-Mail oder Passwort stimmen nicht.');
s = await stage({ hash: '#/konto/reset/' + 'b'.repeat(64), post: antworten({ status: 200, body: { ok: true, alive: true } }, noetig) }); s.p.value = 'neues-passwort'; await s.submit(); t('neues Passwort bei zweitem Schritt: gespeichert, der Code fehlt noch, der Link ist aus der Adresse', s.body.className === 'modus-code' && /^Dein neues Passwort gilt\./.test(s.m.textContent) && s.m.className === 'meldung meldung--gut' && s.location.hash === '', s.m.textContent);

// a server without the built app: the page does without pictures and fonts
const leer = fs.mkdtempSync(path.join(os.tmpdir(), 'tor-leer-')); const kahl = makeGate({ pub: leer });
const kahlPage = await new Promise((done) => kahl.answer({ method: 'GET', path: '/', query: {}, get: () => undefined, is: () => false }, { set() { return this; }, type() { return this; }, send(b) { done(String(b)); } }, () => done('next')));
const kahlCss = await new Promise((done) => kahl.open({ method: 'GET', path: '/privat.css', query: {}, get: () => undefined }, { set() { return this; }, type() { return this; }, send(b) { done(String(b)); } }));
t('ohne Build: keine Datei unter /tor/, Seite ohne Bild, Stil ohne Schriftdatei', kahl.files.length === 0 && !/\/tor\//.test(kahlPage) && !/@font-face/.test(kahlCss) && /<form id="f"/.test(kahlPage));
fs.rmSync(pub, { recursive: true, force: true }); fs.rmSync(leer, { recursive: true, force: true });
console.log(bad ? `\n${bad} von ${n} fehlgeschlagen` : `\nAlle ${n} Prüfungen bestanden`); process.exit(bad ? 1 : 0);
