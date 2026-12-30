// node scripts/webkit/bilder.mjs <build> <ordner> [--mit webkit,firefox] [--nur handy,hell] [--szenen start,druck,b-ort] [--ohne-chromium]
//   The same screens in Chromium and in the other engines, side by side: <ordner>/<szene>.jpg, one column per engine, and a
//   list of everything the page complained about. For looking at, it judges nothing (pruefen.mjs does). What it needs: treiber.mjs.
import fs from 'node:fs'; import path from 'node:path';
import { browser, sleep, ENTER } from './treiber.mjs'; import { serveBuild } from './server.mjs'; import { args, sharp } from '../wasser/lib.mjs';

const o = args({ mit: 'webkit', nur: '', szenen: '' }, { flags: ['ohne-chromium'] }); const [build, out] = o._;
if (!out) { console.error('node scripts/webkit/bilder.mjs <build> <ordner> [--mit webkit,firefox] [--nur handy,hell] [--szenen start,b-ort]'); process.exit(2); }
fs.mkdirSync(out, { recursive: true });

const WELTEN = ['start', 'heute', 'projekte', 'druck', 'material', 'wetter', 'archiv'];
/** Sheets are opened the way a person can always reach them: through the search. [name, what is typed] */
const BOEGEN = [['einstellungen', 'Einstellungen öffnen'], ['konto', 'Konto & Synchronisation'], ['hinweise', 'Hinweise ansehen'], ['rolle-neu', 'Neue Rolle anlegen'], ['projekt-neu', 'Neues Projekt anlegen'], ['geraete', 'Geräte & Werkzeuge verwalten'], ['ort', 'Ort wählen'], ['werkstatt', 'Werkstatt wechseln'], ['inseln', 'Alle Inseln'], ['drucker-neu', 'Drucker anlegen']];
const FORM = { desk: [2000, 993], handy: [390, 844] };
const SZENEN = [];
for (const [form, ton, zeit] of [['desk', 'hell', 'tag'], ['desk', 'dunkel', 'nacht'], ['handy', 'hell', 'tag'], ['handy', 'dunkel', 'nacht']]) {
  const vor = `${form}-${ton}`;
  for (const w of WELTEN) SZENEN.push({ id: `${vor}-${w}`, form, ton, zeit, welt: w });
  SZENEN.push({ id: `${vor}-projekt`, form, ton, zeit, projekt: true });
  if (ton === 'hell' || form === 'handy') for (const [n, text] of BOEGEN) SZENEN.push({ id: `${vor}-b-${n}`, form, ton, zeit, welt: 'heute', suche: text });
  SZENEN.push({ id: `${vor}-suche`, form, ton, zeit, welt: 'heute', suche: '' });
}
const wahl = SZENEN.filter((s) => !o.nur || o.nur.split(',').every((n) => s.id.includes(n)) && (!o.szenen || o.szenen.split(',').some((n) => s.id.endsWith('-' + n))));

const server = await serveBuild(build); const said = {};
for (const engine of [...(o['ohne-chromium'] ? [] : ['chromium']), ...o.mit.split(',').filter(Boolean)]) for (const form of ['desk', 'handy']) {
  const list = wahl.filter((s) => s.form === form); if (!list.length) continue;
  const b = await browser(engine, { scale: form === 'handy' ? 2 : 1, ruhe: true }); let last = '';
  for (const s of list) try {
    if (last !== s.ton + s.zeit) {   // the tone is a setting of the workshop: the first visit writes the workshop, the second reads the tone
      last = s.ton + s.zeit; server.set({ zeit: s.zeit, ton: s.ton });
      for (let i = 0; i < 2; i++) { await b.open(`${server.base}/?${i}#/start`, FORM[form]); await b.wait(() => !!document.querySelector('.stage, .m-shell') && !!localStorage.getItem('3druckwerkbank:v1')); await sleep(700); }
    }
    await b.js(() => { document.querySelector('.sheet-back') && history.back(); }); await sleep(250);
    await b.js((welt) => { const p = JSON.parse(localStorage.getItem('3druckwerkbank:v1')).state.projects.find((x) => !x.archivedAt && !x.deletedAt && !x.isTemplate); location.hash = welt ? '#/' + welt : '#/projekte/' + encodeURIComponent(p.id); }, s.welt ?? '');
    await sleep(1100);
    if (s.suche !== undefined) {
      await b.click(form === 'desk' ? '.topbar button[aria-label*="uche"], .topbar .search, .topbar [class*="such"]' : '.m-head [aria-label*="uche"]'); await b.wait(() => !!document.querySelector('.cmd input'));
      if (s.suche) { await sleep(400); await b.key(s.suche); await sleep(300); await b.key(ENTER); await b.wait(() => !!document.querySelector('.sheet')); } await sleep(900);
    }
    await b.js(async () => { await Promise.all([...document.images].map((i) => i.decode().catch(() => {}))); await new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok))); }); await sleep(400); await b.shot(path.join(out, `${s.id}.${engine}.png`));
  } catch (e) { console.log(`!! ${engine} ${s.id}: ${e.message.split('\n')[0]}`); last = ''; }
  (said[b.version] ??= []).push(...await b.js(() => window.__fehler).catch(() => [])); await b.close();
}
await server.close();
for (const s of wahl) {
  const files = ['chromium', 'webkit', 'firefox'].map((e) => path.join(out, `${s.id}.${e}.png`)).filter((f) => fs.existsSync(f)); if (!files.length) continue;
  const W = s.form === 'desk' ? 1300 : 520; const parts = await Promise.all(files.map((f) => sharp(f).resize({ width: W }).png().toBuffer())); const H = (await sharp(parts[0]).metadata()).height; const quer = s.form === 'handy';
  await sharp({ create: { width: quer ? files.length * (W + 12) : W, height: quer ? H : files.length * (H + 12), channels: 3, background: '#d33' } }).composite(parts.map((input, i) => ({ input, left: quer ? i * (W + 12) : 0, top: quer ? 0 : i * (H + 12) }))).jpeg({ quality: 88 }).toFile(path.join(out, `${s.id}.jpg`));
}
for (const [v, list] of Object.entries(said)) console.log(v, list.length ? '\n   ' + [...new Set(list)].join('\n   ') : 'no complaint');
