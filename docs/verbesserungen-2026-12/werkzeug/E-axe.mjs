// axe-core on every world and every sheet, desktop and phone, demo data. Read-only on the app.
// node axe.mjs [desktop|handy|beide]
import fs from 'fs';
import { openDesktop } from '/home/user/3druckwerkbank-app/scripts/wasser/desktop-lib.mjs';
import { session } from '/home/user/3druckwerkbank-app/scripts/wasser/lib.mjs';

const OUT = '/tmp/claude-0/s/990294732738/scratchpad/audit/E';
const AXE = '/tmp/claude-0/s/990294732738/scratchpad/audit/tools/node_modules/axe-core/axe.min.js';
const what = process.argv[2] || 'beide';
const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'];
const res = {};

async function run(page, id) {
  if (!(await page.evaluate(() => !!window.axe))) await page.addScriptTag({ path: AXE });
  const r = await page.evaluate(async (tags) => {
    const r = await window.axe.run(document, { runOnly: { type: 'tag', values: tags }, resultTypes: ['violations', 'incomplete'] });
    const slim = (list) => list.map((v) => ({ id: v.id, impact: v.impact, help: v.help, tags: v.tags.filter((t) => /^wcag\d|best/.test(t)), nodes: v.nodes.map((n) => ({ target: n.target.join(' '), html: n.html.slice(0, 260), why: (n.failureSummary || '').replace(/\s+/g, ' ').slice(0, 300), any: n.any.map((a) => a.message).join(' | ').slice(0, 200) })) }));
    return { violations: slim(r.violations), incomplete: slim(r.incomplete) };
  }, TAGS);
  res[id] = r;
  console.log(id.padEnd(34), r.violations.map((v) => `${v.id}:${v.nodes.length}`).join('  ') || 'none', '| incomplete:', r.incomplete.map((v) => `${v.id}:${v.nodes.length}`).join(' '));
}

if (what === 'desktop' || what === 'beide') {
  const d = await openDesktop({ format: '1920', zeit: 'tag', wetter: 'klar', uhr: 'steht' });
  for (const w of ['start', 'heute', 'projekte', 'druck', 'material', 'wetter', 'archiv']) { await d.go(w); await run(d.page, `d-${w}`); }
  await d.project(); await run(d.page, 'd-innen');
  for (const s of ['einstellungen', 'konto', 'hinweise', 'bereich', 'projekt', 'projektBearbeiten', 'geraet', 'geraetForm', 'geraete', 'rolle', 'druck']) {
    try { await d.sheet(s); await run(d.page, `d-bogen-${s}`); } catch (e) { console.log('!!', s, String(e).split('\n')[0]); }
    await d.closeSheet(); await d.page.waitForTimeout(500);
  }
  await d.go('start'); await d.search('gar'); await run(d.page, 'd-suche'); await d.closeSearch();
  try { await d.toast(); await run(d.page, 'd-toast'); } catch (e) { console.log('!! toast', String(e).split('\n')[0]); }
  console.log('errors:', d.errors.slice(0, 5));
  await d.close();
}
if (what === 'handy' || what === 'beide') {
  const s = await session(); const a = await s.app({ zeit: 'tag', wetter: 'klar' });
  for (const h of ['start', 'heute', 'projekte', 'druck', 'material', 'wetter', 'archiv']) { await a.go('#/' + h); await run(a.page, `h-${h}`); }
  await a.project(); await run(a.page, 'h-innen');
  for (const n of ['menue', 'konto', 'einstellungen', 'hinweise', 'suche', 'projekt', 'rolle', 'neuerolle', 'geraet']) {
    await a.go('#/start');
    try { await a.sheet(n); await run(a.page, `h-bogen-${n}`); } catch (e) { console.log('!!', n, String(e).split('\n')[0]); }
    if (n === 'suche') { await a.page.keyboard.press('Escape'); await a.page.waitForTimeout(400); }
    // close whatever is open (menu -> sheet replaces the menu)
    for (let i = 0; i < 2 && await a.page.locator('.sheet').count(); i++) { await a.closeSheet(); await a.page.waitForTimeout(450); }
  }
  console.log('errors:', a.errors.slice(0, 5));
  await a.close(); await s.close();
}
const f = `${OUT}/axe-${what}.json`; fs.writeFileSync(f, JSON.stringify(res, null, 1)); console.log('written', f);
