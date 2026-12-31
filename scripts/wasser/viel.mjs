#!/usr/bin/env node
// The desktop with more and longer things than the example workshop has: five running prints, long names on the wooden signs, a print that runs
// late at night, no weather service. What was cut or covered there until 31.12. is measured here.
//   WASSER_APP=<build> node scripts/wasser/viel.mjs
import { pw, wetterRoute } from './lib.mjs';
const APP = process.env.WASSER_APP ?? 'http://localhost:4173', KEY = '3druckwerkbank:v1', b = await pw.chromium.launch(); let bad = 0, n = 0;
const sag = (gut, was, info = '') => { n++; if (!gut) bad++; console.log(`${gut ? 'OK  ' : 'FAIL'} ${was}${gut ? '' : ` · ${info}`}`); };
async function auf(width, height, zeit, patch, dienst = true) {
  const ctx = await b.newContext({ viewport: { width, height }, timezoneId: 'Europe/Vienna', locale: 'de-AT', serviceWorkers: 'block', reducedMotion: 'reduce' }), t = +new Date(zeit); await ctx.clock.setFixedTime(new Date(zeit));
  if (dienst) await wetterRoute(ctx, 'klar', t); else await ctx.route(/open-meteo/, (r) => r.abort());
  const p = await ctx.newPage(); await p.addInitScript(() => localStorage.setItem('3druckwerkbank:willkommen', '1')); await p.goto(`${APP}/#/start`); await p.waitForFunction((k) => !!localStorage.getItem(k), KEY); await p.waitForTimeout(700);
  const x = await p.evaluate(({ k, patch, t }) => { const j = JSON.parse(localStorage.getItem(k)); j.state.settings.theme = 'hell'; new Function('s', 'now', patch)(j.state, t); return JSON.stringify(j); }, { k: KEY, patch, t });
  await ctx.addInitScript(({ k, x }) => { if (!sessionStorage.getItem('gesetzt')) { localStorage.setItem(k, x); sessionStorage.setItem('gesetzt', '1'); } }, { k: KEY, x }); await p.reload(); await p.locator('.dock').waitFor(); await p.waitForTimeout(900);
  return { p, geh: async (w) => { await p.evaluate((h) => { location.hash = `#/${h}`; }, w); await p.waitForTimeout(1500); }, zu: () => ctx.close() };
}
const LANG = "for (const x of s.spools) if (/ABS/.test(x.label)) x.label = 'ABS Grau Matt Sonderedition'; s.devices.find((d) => d.id === 'd-p1s').name = 'P1S Carbon Werkbank links';";
const FUENF = "const d = s.devices.find((x) => x.kind === 'drucker'), l = s.prints.find((x) => x.status === 'läuft'); s.devices = [...s.devices.filter((x) => x.kind !== 'drucker'), ...[0, 1, 2, 3, 4].map((i) => ({ ...d, id: 'v' + i, name: 'Drucker ' + i, status: 'druckt', maintenance: [] }))]; s.prints = [...s.prints.filter((x) => x.status !== 'läuft' && x.status !== 'wartend'), ...[0, 1, 2, 3, 4].map((i) => ({ ...l, id: 'l' + i, name: 'Druck ' + i, printerId: 'v' + i, startedAt: new Date(now - (200 - 20 * i) * 60000).toISOString(), estimatedMinutes: i === 4 ? 30 : 300, resultDue: i === 4 }))];";
for (const [w, h] of [[1600, 906], [1920, 1080], [2000, 993]]) {
  let a = await auf(w, h, '2026-12-31T16:20:00+01:00', FUENF); await a.geh('heute');
  const m = await a.p.evaluate(() => { const f = document.querySelector('.heute-drucke'), k = f.querySelector('.panel__body').getBoundingClientRect(), z = [...f.querySelectorAll('.heute-druck')].filter((e) => e.getClientRects().length); return { z: z.length, ganz: z.every((e) => { const r = e.getBoundingClientRect(); return r.top >= k.top - 1 && r.bottom <= k.bottom + 1; }), erste: z[0].textContent, kopf: f.querySelector('.panel__head').textContent }; });
  sag(m.z >= 3 && m.ganz, `${w}x${h}: of five prints three stand there whole`, JSON.stringify(m)); sag(/Druck 4/.test(m.erste), `${w}x${h}: the one waiting for its result is first`, m.erste); sag(/Alle 5/.test(m.kopf), `${w}x${h}: the head says how many there are`, m.kopf); await a.zu();
  a = await auf(w, h, '2026-12-31T23:50:00+01:00', LANG); await a.geh('heute');
  const s = await a.p.evaluate(() => [...document.querySelectorAll('.island__label--small .island__name')].filter((e) => e.getClientRects().length).flatMap((e) => { const r = e.getBoundingClientRect(); return [...e.children].filter((c) => { const q = c.getBoundingClientRect(); return q.width && (q.left < r.left - 1 || q.right > r.right + 1); }).map((c) => c.textContent); }));
  sag(!s.length, `${w}x${h}: a long state stays on the wood of its sign`, s.join(' | '));
  const t = await a.p.evaluate(() => { const k = document.querySelector('.feld-spruch--tw')?.getBoundingClientRect(), i = document.querySelector('.island[data-insel="druck"] .island__body')?.getBoundingClientRect(); return k && i ? { karte: Math.round(k.bottom), insel: Math.round(i.top + i.height * .1) } : null; });
  sag(!!t && t.karte <= t.insel + 6, `${w}x${h}: at night the sheet with the Tagwerk leaves the island under it free`, JSON.stringify(t)); await a.zu();
  a = await auf(w, h, '2026-12-31T11:20:00+01:00', 'delete s.weather;', false); await a.geh('wetter'); await a.p.waitForTimeout(800);
  const o = await a.p.evaluate(() => { const f = document.querySelector('.wx-haupt'); return { h: Math.round(f.getBoundingClientRect().height), tabs: f.querySelectorAll('[role=tab]').length, neu: [...f.querySelectorAll('button')].some((x) => /Neu versuchen/.test(x.textContent)) }; });
  sag(o.h < 180 && !o.tabs && o.neu, `${w}x${h}: without the service the large field is small, has no tabs and offers a new try`, JSON.stringify(o)); await a.zu();
}
{ const a = await auf(1366, 768, '2026-12-31T11:20:00+01:00', LANG); await a.geh('druck');
  const m = await a.p.evaluate(() => { const k = (s) => document.querySelector(s).getBoundingClientRect(), z = k('.island[data-insel="drucker"] .island__name'), g = k('.island--active :is(.island__name, .lz-schild)'); return { rechts: Math.round(z.right), links: Math.round(g.left) }; });
  sag(m.rechts <= m.links, '1366x768: the sign of the second printer is not behind the large one', JSON.stringify(m)); await a.geh('material');
  const r = await a.p.evaluate(() => [...document.querySelectorAll('.regal__lage')].filter((e) => e.scrollWidth > e.clientWidth + 1).map((e) => e.textContent)); sag(!r.some((x) => /trocknet/.test(x)), '1366x768: the shelf says "trocknet · 1 h" in full', r.join(' | ')); await a.zu(); }
await b.close(); console.log(`${n - bad} of ${n} passed`); process.exit(bad ? 1 : 0);
