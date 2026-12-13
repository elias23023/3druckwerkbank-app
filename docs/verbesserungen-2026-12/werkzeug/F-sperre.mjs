// End to end on the local test server (:3111, database wb_lokal): a workshop that was filled without an account signs in.
// One project carries more than 3 MB of embedded picture data. What does the browser send, what does the server keep, what does the user see?
// One own account (the second and last one allowed). The password is made up at run time and neither printed nor stored.
import { createRequire } from 'module'; const require = createRequire(import.meta.url);
import crypto from 'node:crypto'; import { writeFileSync } from 'node:fs';
const { chromium } = require('/opt/node-tools/node_modules/playwright/index.js');
const base = 'http://localhost:3111'; const dir = process.argv[2];
const out = []; const note = (k, v) => { out.push([k, v]); console.log(k, JSON.stringify(v)); };
const b = await chromium.launch();
try {
  const c = await b.newContext({ viewport: { width: 1920, height: 1080 }, timezoneId: 'Europe/Vienna', locale: 'de-AT', serviceWorkers: 'block' });
  const p = await c.newPage(); p.on('dialog', (d) => d.accept());
  const errs = []; p.on('pageerror', (e) => errs.push(String(e).slice(0, 200)));
  await p.route(/open-meteo\.com/, (r) => r.abort());
  let ops = [];
  p.on('response', async (r) => { if (!/\/api\/workshops\/\d+\/ops$/.test(r.url())) return; let j = null; try { j = await r.json(); } catch { /* no body */ } ops.push({ status: r.status(), bytesSent: (r.request().postData() ?? '').length, entries: (() => { try { return JSON.parse(r.request().postData()).ops.length; } catch { return null; } })(), message: j?.error ?? null }); });
  // the workshop "Meine Werkstatt" as it would be after working without an account: two tasks and one project with a lot of embedded picture data
  await p.addInitScript(() => {
    try {
      localStorage.setItem('3druckwerkbank:bereich', 'echt');
      if (!localStorage.getItem('audit-f-gesetzt')) {
        const now = new Date().toISOString();
        const state = { version: 1, projects: [{ id: 'p-gross', name: 'Projekt mit vielen Fotos', stage: 'Idee', createdAt: now, updatedAt: now, files: [{ id: 'f-1', name: 'fotos.jpg', kind: 'foto', createdAt: now, dataUrl: 'data:image/jpeg;base64,' + 'A'.repeat(3_200_000), size: 2_400_000 }] }], devices: [], spools: [], tasks: [{ id: 't-a', title: 'Aufgabe A', done: false, order: 1 }, { id: 't-b', title: 'Aufgabe B', done: false, order: 2 }], prints: [], reports: [], appointments: [], shopping: [], energy: [] };
        localStorage.setItem('3druckwerkbank:echt:v1', JSON.stringify({ state, version: 1 }));
        localStorage.setItem('audit-f-gesetzt', '1');
      }
    } catch { /* storage refused */ }
    window.__toasts = [];
    new MutationObserver(() => { for (const t of document.querySelectorAll('.toast')) { const s = t.textContent.trim(); if (!window.__toasts.includes(s)) window.__toasts.push(s); } }).observe(document, { childList: true, subtree: true, characterData: true });
  });
  const api = (path, json) => p.evaluate(async ([path, json]) => { const r = await fetch('/api' + path, json === null ? {} : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(json) }); return { s: r.status, j: await r.json().catch(() => null) }; }, [path, json ?? null]);
  const local = () => p.evaluate(() => { const s = JSON.parse(localStorage.getItem('3druckwerkbank:echt:v1') || '{}').state ?? {}; return { projects: (s.projects ?? []).length, tasks: (s.tasks ?? []).map((t) => t.id), chars: (localStorage.getItem('3druckwerkbank:echt:v1') || '').length }; });
  const settle = async (ms = 20000) => { const t = Date.now(); while (Date.now() - t < ms && !ops.length) await p.waitForTimeout(300); await p.waitForTimeout(2500); };
  const konto = async (shot) => {
    await p.locator('.topbar button[aria-label^="Konto"]').click(); await p.waitForTimeout(900);
    const lines = await p.evaluate(() => [...document.querySelectorAll('.sheet .dot')].map((d) => ({ colour: d.style.background, text: (d.parentElement?.textContent ?? '').trim().slice(0, 200) })));
    const buttons = await p.evaluate(() => [...document.querySelectorAll('.sheet button')].map((x) => x.textContent.trim()).filter((x) => /versuchen|abgleichen|Jetzt/i.test(x)));
    if (shot) await p.screenshot({ path: `${dir}/${shot}` });
    await p.locator('.sheet__head button[aria-label="Schließen"]').first().click({ timeout: 2000 }).catch(() => {}); await p.waitForTimeout(600);
    return { lines, buttons };
  };
  const items = async (W) => { const r = await api(`/workshops/${W}/items?since=0`, null); return (r.j?.items ?? []).filter((i) => i.coll !== 'settings').map((i) => `${i.coll}/${i.id}`).sort(); };

  await p.goto(`${base}/#/start`, { waitUntil: 'load' }); await p.waitForTimeout(2500);
  note('lokaler Stand vor dem Anmelden', await local());
  const tag = Date.now().toString(36);
  const reg = await api('/auth/register', { email: `audit-f2-${tag}@example.com`, password: crypto.randomBytes(18).toString('base64url') });
  note('Konto angelegt', { status: reg.s, user: !!reg.j?.user });
  if (!reg.j?.user) throw new Error('keine Registrierung');
  const W = (await api('/workshops', null)).j?.workshops?.[0]?.id; note('eigene Werkstatt', { da: !!W });

  // 1) first start with the session: the browser sends what it has
  ops = []; await p.reload({ waitUntil: 'load' }); await settle();
  note('1 Anmelden: Antworten auf das Senden', ops); note('1 auf dem Server', await items(W)); note('1 Hinweise (Toast)', await p.evaluate(() => window.__toasts));
  note('1 Konto-Bogen', await konto('sperre-1-konto.png'));
  const body1 = await p.evaluate(() => ({ topbarText: (document.querySelector('.topbar')?.textContent ?? '').replace(/\s+/g, ' ').slice(0, 160), dots: document.querySelectorAll('.topbar .dot, .topbar [class*="fehler"], .topbar [class*="warn"]').length }));
  note('1 Kopfzeile', body1);

  // 2) the user works on: one more task (written to the stored state, then a new start as after closing the browser)
  await p.evaluate(() => { const raw = JSON.parse(localStorage.getItem('3druckwerkbank:echt:v1')); raw.state.tasks.push({ id: 't-c', title: 'Aufgabe C', done: false, order: 3 }); localStorage.setItem('3druckwerkbank:echt:v1', JSON.stringify(raw)); });
  ops = []; await p.reload({ waitUntil: 'load' }); await settle();
  note('2 weitere Aufgabe: Antworten auf das Senden', ops); note('2 auf dem Server', await items(W)); note('2 Hinweise (Toast)', await p.evaluate(() => window.__toasts));
  note('2 lokaler Stand', await local());

  // 3) control: the same workshop without the picture data
  await p.evaluate(() => { const raw = JSON.parse(localStorage.getItem('3druckwerkbank:echt:v1')); raw.state.projects[0].files = []; localStorage.setItem('3druckwerkbank:echt:v1', JSON.stringify(raw)); });
  ops = []; await p.reload({ waitUntil: 'load' }); await settle();
  note('3 ohne die Bilddaten: Antworten auf das Senden', ops); note('3 auf dem Server', await items(W));
  note('3 Konto-Bogen', await konto(null));

  // tidy up: take the entries out of the workshop again, sign out
  const gone = await api(`/workshops/${W}/ops`, { client: 'audit-f', ops: (await items(W)).map((k) => { const j = k.indexOf('/'); return { coll: k.slice(0, j), id: k.slice(j + 1), value: null }; }) });
  note('aufgeräumt', { status: gone.s, rest: await items(W) });
  note('abgemeldet', { status: (await api('/auth/logout', {})).s });
  note('Seitenfehler', errs);
} finally { await b.close(); writeFileSync(`${dir}/sperre.json`, JSON.stringify(out, null, 1)); }
