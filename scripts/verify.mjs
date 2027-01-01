import { pw, wetterRoute } from './wasser/lib.mjs';
const { chromium, devices } = pw;
const testwetter = process.argv.includes('--testwetter');
const base = process.argv.slice(2).find(arg => arg !== '--testwetter') ?? 'http://localhost:4173';
const browser = await chromium.launch();
async function openContext(options) {
  const context = await browser.newContext(options);
  // (the welcome of a first visit is a window over the wide desktop scene since 29.12.: these checks are not about the first visit)
  await context.addInitScript(() => { try { if (localStorage.getItem('3druckwerkbank:willkommen') === null) localStorage.setItem('3druckwerkbank:willkommen', '1'); } catch { /* private mode */ } });
  if (testwetter) await wetterRoute(context, 'klar', Date.now());
  return context;
}
if (testwetter) console.log('Lokales Testwetter aktiv. Kein Test des externen Wetterdienstes.');
const results = [];
const check = (name, ok, info = '') => { results.push({ name, ok, info }); console.log(`${ok ? 'OK  ' : 'FAIL'} ${name} ${info}`); };
const ctxOpts = { viewport: { width: 1920, height: 1080 }, timezoneId: 'Europe/Vienna', locale: 'de-AT' };
const ctx = await openContext(ctxOpts);
const page = await ctx.newPage();
const errors = [];
page.on('console', (m) => { if (m.type() === 'error') errors.push(`${m.text()} ${m.location().url}`); });
page.on('pageerror', (e) => errors.push(String(e)));
const wx = page.waitForResponse((r) => r.url().includes('api.open-meteo.com'), { timeout: 20000 }).catch(() => null);
await page.goto(`${base}/#/start`, { waitUntil: 'networkidle' });
const res = await wx;
check(testwetter ? 'Lokale Wetterantwort' : 'Open-Meteo response', !!res && res.ok(), res ? String(res.status()) : 'none');
// on the start world the weather stands in the card of the day (.tk), the top bar shows its chip in the other worlds only
await page.waitForFunction(() => /°C/.test(document.querySelector('.tk')?.textContent ?? ''), null, { timeout: 15000 }).catch(() => {});
check('Weather chip shows °C', /°C/.test(await page.locator('.tk').textContent()));
check('Scene ready', (await page.getAttribute('.stage', 'data-scene-ready')) === 'true');
check('Start world shows 6 islands with their names on the panels', (await page.locator('.island__tafel b').count()) === 6);
check('Start world has no status cards', (await page.locator('.minicard').count()) === 0);
check('Hints bell has a badge', (await page.locator('.topbar .badge').count()) === 1);
// (waits for what the wheel does, not for a fixed time: under load the dive took longer than 600 ms)
await page.mouse.move(960, 540); await page.mouse.wheel(0, 400); await page.waitForFunction(() => location.hash === '#/heute', null, { timeout: 8000 }).catch(() => {}); await page.locator('.island--active .inseluhr').first().waitFor({ state: 'attached', timeout: 8000 }).catch(() => {});
check('Wheel on start dives into Heute', (await page.evaluate(() => location.hash)) === '#/heute');
check('Heute clock sits inside the island', (await page.locator('.island--active .inseluhr').count()) === 1);
check('Clock shows the time with twelve numbers', await page.evaluate(() => document.querySelectorAll('.island--active .inseluhr__zahl').length === 12 && /Uhr: \d{2}:\d{2}/.test(document.querySelector('.island--active .inseluhr')?.getAttribute('aria-label') || '')));
check('Names stand on the panels of the main islands', (await page.locator('.island__tafel b').count()) >= 1);
for (const w of ['projekte', 'druck', 'material', 'wetter', 'archiv']) {
  await page.goto(`${base}/#/${w}`);
  const heading = page.locator(`[data-world="${w}"] .feld-kopf h1`);
  await heading.first().waitFor({ state: 'visible', timeout: 5000 }).catch(() => {});
  check(`World ${w} title`, (await heading.count()) === 1 && await heading.first().isVisible());
}
await page.goto(`${base}/#/druck`); await page.waitForTimeout(500);
// the inbox is one line under the plan, only while a print waits in it; the line opens the sheet
check('Druck: one line says that a print has no project', /1 Druck ohne Projekt/.test(await page.locator('.dp-eingang').innerText().catch(() => '')));
await page.locator('.dp-eingang').click(); await page.locator('.sheet .eingang__zeile').first().waitFor({ state: 'visible', timeout: 15000 }).catch(() => {});
check('Druck: Eingang shows imported print', (await page.locator('.sheet').getByText('Kabelclip_v2.gcode').count()) === 1);
await page.locator('.sheet').getByRole('button', { name: /Neues Projekt/ }).first().click(); await page.waitForTimeout(500);
check('Eingang: new project from print', (await page.evaluate(() => location.hash)) === '#/druck' && (await page.locator('.eingang__zeile:not(.wa-geht)').count()) === 0);
await page.keyboard.press('Escape'); await page.waitForTimeout(500);
check('Druck: the line of the inbox goes when nothing waits', (await page.locator('.dp-eingang').count()) === 0);
await page.goto(`${base}/#/wetter`); await page.waitForTimeout(500);
check('Wetter: three instruments in "Jetzt", nothing over the island', (await page.locator('.wx-jetztfeld .wx-uhr').count()) === 3 && (await page.locator('.wchip').count()) === 0);
await page.keyboard.press('0'); await page.waitForTimeout(300); check('Key 0 → start', (await page.evaluate(() => location.hash)) === '#/start');
await page.goto(`${base}/#/projekte/p-sensorhalter`); await page.waitForTimeout(600);
check('Inner world: one main field and the fields beside it', (await page.locator('.ui .innen-haupt').count()) === 1 && (await page.locator('.ui .panel').count()) >= 4);
check('Inner world: tools in the folder', (await page.locator('.mappe__zeile[data-fach="werkzeuge"]').count()) > 0);
await page.getByPlaceholder('Aufgabe hinzufügen …').fill('Playwright-Testaufgabe'); await page.keyboard.press('Enter'); await page.waitForTimeout(300);
await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(600);
check('Task persists after reload', (await page.getByText('Playwright-Testaufgabe').count()) > 0);
await page.locator('.ms').nth(4).locator('button').first().click(); await page.waitForTimeout(300);
check('Milestone toggle updates progress text', /\d+ %/.test(await page.locator('.ui .innen-haupt').textContent()));
// detail sheet with checklist
await page.locator('.innen-aufgaben button[title="Alles anzeigen"]').click(); await page.waitForTimeout(400);
await page.getByText('+ Druckvorbereitung').click(); await page.waitForTimeout(300);
check('Checklist template inserted', (await page.getByText('Slicer-Einstellungen kontrollieren').count()) > 0);
await page.keyboard.press('Escape'); await page.waitForTimeout(200);
// project form stepper
await page.goto(`${base}/#/projekte`); await page.waitForTimeout(500);
await page.getByRole('button', { name: /Neu$/ }).click(); await page.waitForTimeout(400);
await page.getByPlaceholder('z. B. Sensorhalter Garten').fill('Playwright-Projekt'); await page.locator('.sheet__foot button', { hasText: 'Weiter' }).click(); await page.waitForTimeout(200);
await page.locator('.sheet .tile', { hasText: 'Halterung / Befestigung' }).click(); await page.locator('.sheet__foot button', { hasText: 'Weiter' }).click(); await page.waitForTimeout(200);
await page.locator('.sheet .tile', { hasText: 'Garten & Outdoor' }).click(); await page.locator('.sheet__foot button', { hasText: 'Weiter' }).click(); await page.waitForTimeout(200);
check('Form suggests 3 worlds', (await page.locator('.sheet .island-lib button').count()) === 3);
await page.locator('.sheet__foot button', { hasText: 'Weiter' }).click(); await page.waitForTimeout(200);
await page.waitForTimeout(500);   // (the form ignores "Projekt erstellen" for 0.4 s after the step: a double tap on "Weiter" must not create the project)
await page.locator('.sheet__foot button', { hasText: 'Projekt erstellen' }).click(); await page.waitForTimeout(800);
check('New project focused in carousel with template milestones', (await page.locator('.project-hero h2').textContent()) === 'Playwright-Projekt');
// reset & persistence gone (the question stands in the sheet, not in a browser dialog)
await page.locator('.topbar button[aria-label="Einstellungen"]').click(); await page.waitForTimeout(300);
await page.getByText('Beispieldaten zurücksetzen').click(); await page.waitForTimeout(300); await page.locator('.sheet .import-frage button', { hasText: 'Zurücksetzen' }).click(); await page.waitForTimeout(500); await page.keyboard.press('Escape'); await page.waitForTimeout(300);
await page.goto(`${base}/#/projekte/p-sensorhalter`); await page.waitForTimeout(400);
check('Task gone after reset', (await page.getByText('Playwright-Testaufgabe').count()) === 0);
await page.keyboard.press('Control+k'); await page.waitForTimeout(300);
check('Command bar opens', (await page.locator('.cmd').count()) === 1);
await page.keyboard.type('sensor'); await page.waitForTimeout(200);
check('Command bar finds project', (await page.locator('.cmd__item').first().textContent())?.includes('Sensorhalter') ?? false);
await page.keyboard.press('Enter'); await page.waitForTimeout(500);
check('Enter navigates to inner world', (await page.evaluate(() => location.hash)).includes('p-sensorhalter'));
// (the wait for the file starts when the button is there and tapped, and ends when the download arrives: under load the sheet alone took seconds)
await page.locator('.topbar button[aria-label="Einstellungen"]').click(); const exportKnopf = page.getByText('Sicherung speichern'); await exportKnopf.first().waitFor({ state: 'visible', timeout: 15000 }).catch(() => {});
const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 30000 }).catch(() => null), exportKnopf.first().click({ timeout: 15000 }).catch(() => {})]);
check('Export download', !!dl, dl ? await dl.suggestedFilename() : '');
await page.keyboard.press('Escape');
check('No console errors', errors.length === 0, errors.join(' | ').slice(0, 300));
await ctx.close();
const ctx2 = await openContext(ctxOpts);
const p2 = await ctx2.newPage(); const err2 = [];
p2.on('console', (m) => { if (m.type() === 'error') err2.push(`${m.text()} ${m.location().url}`); }); p2.on('pageerror', (e) => err2.push(String(e)));
await p2.route('**/api.open-meteo.com/**', (r) => r.abort());
await p2.goto(`${base}/#/heute`, { waitUntil: 'load' }); await p2.waitForTimeout(2500);
check('Weather failure shows message', /nicht verfügbar/.test(await p2.locator('.topbar').textContent() ?? ''));
check('No console errors on weather failure', err2.filter((e) => !/open-meteo|ERR_FAILED|Failed to fetch/i.test(e)).length === 0, err2.join(' | ').slice(0, 200));
await ctx2.close();
const ctx3 = await openContext({ ...ctxOpts, reducedMotion: 'reduce' });
const p3 = await ctx3.newPage(); await p3.goto(`${base}/#/heute`, { waitUntil: 'networkidle' }); await p3.waitForTimeout(500);
const anim = await p3.evaluate(() => [...document.querySelectorAll('.island__body')].map((e) => getComputedStyle(e).animationName).filter((a) => a !== 'none'));
check('Reduced motion disables float', anim.length === 0, anim.join(','));
await ctx3.close();
// ---- seasonal landscapes by real sunrise/sunset (clock pinned to TODAY's date, because Open-Meteo only returns today onwards; the season follows the month) ----
const TODAY = new Date().toISOString().slice(0, 10);
const SEASON = ['winter', 'winter', 'fruehling', 'fruehling', 'fruehling', 'sommer', 'sommer', 'sommer', 'herbst', 'herbst', 'herbst', 'winter'][Number(TODAY.slice(5, 7)) - 1];
// only the two hours that mean the same look on every day of the year (dawn, sunset and blue hour move with the season: they are checked below with a fixed sun)
for (const [iso, look, key] of [[`${TODAY}T12:30:00+01:00`, 'mittag', `wolken-${SEASON}-mittag`], [`${TODAY}T01:00:00+01:00`, 'nacht', `wolken-${SEASON}-nacht`]]) {
  const c = await openContext(ctxOpts); const pg = await c.newPage();
  await pg.clock.install({ time: new Date(iso) });
  await pg.goto(`${base}/#/start`, { waitUntil: 'networkidle' }); await pg.waitForTimeout(1500);
  const dl = await pg.getAttribute('.stage', 'data-look');
  // the exact look depends on today's sunrise/sunset; what matters is the seasonal image it maps to (grey weather shows the graded <season>-regen image instead)
  check(`Landscape at ${iso.slice(11, 16)} (${look}) is ${key}`, (await pg.locator(`.land img[src*="landschaft-${/bedeckt|nebel|regen/.test(dl ?? '') ? `wolken-${SEASON}-regen` : key}-"]`).count()) >= 1, `${dl} ${await pg.locator('.land img').first().getAttribute('src') ?? ''}`);
  await c.close();
}
// ---- Alpensee backgrounds with a fixed sun and weather (Open-Meteo answered by the test: sunrise 07:00, sunset 16:20, 14.11. = Herbst) ----
{
  const meteo = (day, code) => {
    const days = [...Array(7)].map((_, i) => new Date(Date.parse(`${day}T00:00:00Z`) + i * 864e5).toISOString().slice(0, 10));
    const hours = days.flatMap((d) => [...Array(24)].map((_, h) => `${d}T${String(h).padStart(2, '0')}:00`)); const n = (v) => hours.map(() => v); const dd = (v) => days.map(() => v);
    return { current: { time: `${day}T12:00`, temperature_2m: 6, relative_humidity_2m: 70, apparent_temperature: 4, is_day: 1, precipitation: 0, weather_code: code, cloud_cover: 50, wind_speed_10m: 8, surface_pressure: 1015 },
      hourly: { time: hours, temperature_2m: n(6), precipitation_probability: n(10), precipitation: n(0), weather_code: n(code), cloud_cover: n(50), shortwave_radiation: n(100), is_day: n(1), wind_speed_10m: n(8), wind_gusts_10m: n(15), surface_pressure: n(1015), uv_index: n(1) },
      daily: { time: days, weather_code: dd(code), temperature_2m_max: dd(9), temperature_2m_min: dd(2), sunrise: days.map((d) => `${d}T07:00`), sunset: days.map((d) => `${d}T16:20`), daylight_duration: dd(33600), precipitation_sum: dd(0), shortwave_radiation_sum: dd(6), wind_gusts_10m_max: dd(20), uv_index_max: dd(1) } };
  };
  const bg = async (time, code, mobile, then) => {
    const c = await openContext(mobile ? { ...devices['iPhone 13'], timezoneId: 'Europe/Vienna', locale: 'de-AT' } : ctxOpts);
    await c.route('**/api.open-meteo.com/**', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(meteo('2026-11-14', code)) }));
    const pg = await c.newPage(); await pg.clock.install({ time: new Date(`2026-11-14T${time}:00+01:00`) });
    await pg.goto(`${base}/#/start`, { waitUntil: 'networkidle' }); await pg.waitForTimeout(1200);
    if (then) { await pg.evaluate((h) => { location.hash = h; }, then); await pg.waitForFunction((sel) => document.querySelectorAll(sel).length === 1, '.m-bg img', { timeout: 8000 }).catch(() => {}); }
    const r = await pg.evaluate((sel) => ({ look: document.querySelector('[data-look]')?.getAttribute('data-look'), src: [...document.querySelectorAll(sel)].pop()?.getAttribute('src') ?? '' }), mobile ? '.m-bg img' : '.land img');
    await c.close(); return r;
  };
  let r = await bg('06:00', 0); check('Landscape: 06:00 shows the dawn image', /landschaft-wolken-herbst-daemmerung-/.test(r.src), `${r.look} ${r.src}`);
  r = await bg('17:15', 0); check('Landscape: blue hour shows its own image', /landschaft-wolken-herbst-blau-/.test(r.src), `${r.look} ${r.src}`);
  r = await bg('12:30', 61); check('Landscape: rain code shows the rain image', r.look === 'regen' && /landschaft-wolken-herbst-regen-/.test(r.src), `${r.look} ${r.src}`);
  // the phone: one picture per page, whatever the time of day and the weather
  r = await bg('12:30', 0, true); const r2 = await bg('12:30', 0, true, '#/heute');
  check('Handy-Hintergrund: Start shows seite-start, Heute shows seite-heute', /\/img\/seite-start-/.test(r.src) && /\/img\/seite-heute-/.test(r2.src), `${r.src} -> ${r2.src}`);
  r = await bg('21:00', 61, true); check('Handy-Hintergrund: the same picture at night and in rain', /\/img\/seite-start-/.test(r.src), `${r.look} ${r.src}`);
}
// ---- account sheet opens from the top bar (unconfigured install explains itself, configured one shows the login) ----
{
  const c = await openContext(ctxOpts); const pg = await c.newPage(); const errs = []; pg.on('pageerror', (e) => errs.push(String(e)));
  await pg.goto(`${base}/#/start`, { waitUntil: 'networkidle' }); await pg.waitForTimeout(500);
  await pg.locator('.topbar button[aria-label^="Konto"]').click(); await pg.waitForTimeout(300);
  const txt = await pg.locator('.sheet').textContent() ?? '';
  check('Account sheet opens with login or setup hint', /Konto/.test(txt) && (/Mit Google anmelden/.test(txt) || /noch nicht eingerichtet/.test(txt) || /Passwort vergessen/.test(txt)) && errs.length === 0, (txt.slice(0, 80) + ' ' + errs.join('|')).trim());
  await c.close();
}
// ---- workspaces: 'Meine Werkstatt' starts empty and every world renders without errors ----
{
  const c = await openContext(ctxOpts); const pg = await c.newPage(); const errs = []; pg.on('pageerror', (e) => errs.push(String(e)));
  await pg.addInitScript(() => { try { localStorage.setItem('3druckwerkbank:bereich', 'echt'); } catch {} });
  await pg.goto(`${base}/#/start`, { waitUntil: 'networkidle' }); await pg.waitForTimeout(600);
  const chip = await pg.locator('.topbar .ws-chip').textContent() ?? '';
  for (const w of ['heute', 'projekte', 'druck', 'material', 'wetter', 'archiv']) { await pg.goto(`${base}/#/${w}`, { waitUntil: 'networkidle' }); await pg.waitForTimeout(400); }
  // (13.12.: a new workshop starts without a place, so no forecast is fetched and nothing is written yet: no stored state is an empty start as well)
  const n = await pg.evaluate(() => JSON.parse(localStorage.getItem('3druckwerkbank:echt:v1') || '{}').state?.projects?.length ?? 0);
  check('Real workspace: chip, empty start, all worlds render', /Meine Werkstatt/.test(chip) && n === 0 && errs.length === 0, `${chip} projects=${n} ${errs.join('|')}`);
  const demo = await pg.evaluate(() => JSON.parse(localStorage.getItem('3druckwerkbank:v1') || '{}').state?.projects?.length ?? -1);
  check('Demo workspace storage untouched by real workspace', demo === -1 || demo > 0, String(demo));
  await c.close();
}
// ---- own devices and tools: create, edit, delete in 'Meine Werkstatt' (starts without any device) ----
{
  const c = await openContext(ctxOpts); const pg = await c.newPage(); const errs = []; pg.on('pageerror', (e) => errs.push(String(e)));
  pg.on('dialog', (d) => d.accept());
  await pg.addInitScript(() => { try { localStorage.setItem('3druckwerkbank:bereich', 'echt'); } catch {} });
  const devs = () => pg.evaluate(() => JSON.parse(localStorage.getItem('3druckwerkbank:echt:v1') || '{}').state?.devices ?? []);
  await pg.goto(`${base}/#/druck`, { waitUntil: 'networkidle' }); await pg.waitForTimeout(500);
  check('Real workspace starts without devices', (await devs()).length === 0, String((await devs()).length));
  await pg.locator('.ui .panel button', { hasText: 'Drucker anlegen' }).first().click();
  await pg.locator('.sheet input[placeholder="z. B. X1C"]').fill('Mein Drucker');
  await pg.locator('.sheet .rolle-mehr > summary').click();   // (a printer that is not among the tiles: its model stands behind "Mehr Angaben")
  await pg.locator('.sheet input[placeholder="z. B. Bambu Lab X1 Carbon"]').fill('Prusa MK4');
  await pg.locator('.sheet__foot button', { hasText: 'Speichern' }).click(); await pg.waitForTimeout(400);
  let d = await devs();
  check('Create own printer', d.length === 1 && d[0].name === 'Mein Drucker' && d[0].kind === 'drucker' && await pg.locator('.druck-haupt .bank__platz', { hasText: 'Mein Drucker' }).count() === 1, JSON.stringify(d.map((x) => x.name)));
  const def = await pg.evaluate(() => JSON.parse(localStorage.getItem('3druckwerkbank:echt:v1')).state.settings.defaultPrinterId);
  check('First printer becomes the default printer', def === d[0].id, String(def));
  await pg.locator('.druck-haupt .bank__oeffnen').click(); await pg.waitForTimeout(250);
  await pg.locator('.sheet__foot button', { hasText: 'Bearbeiten' }).click(); await pg.waitForTimeout(250);
  await pg.locator('.sheet input[placeholder="z. B. X1C"]').fill('Werkstattdrucker');
  await pg.locator('.sheet__foot button', { hasText: 'Speichern' }).click(); await pg.waitForTimeout(300);
  d = await devs();
  check('Edit own printer', d.length === 1 && d[0].name === 'Werkstattdrucker' && d[0].model === 'Prusa MK4', JSON.stringify(d.map((x) => x.name)));
  await pg.keyboard.press('Escape'); await pg.waitForTimeout(200);
  // tool via settings
  await pg.locator('.topbar button[aria-label="Einstellungen"]').click(); await pg.waitForTimeout(250);
  await pg.locator('.sheet button', { hasText: 'Werkzeuge (' }).click(); await pg.waitForTimeout(250);
  await pg.locator('.sheet__foot button', { hasText: 'Werkzeug anlegen' }).click(); await pg.waitForTimeout(250);
  await pg.locator('.sheet input[placeholder="z. B. Seitenschneider"]').fill('Entgrater');
  await pg.locator('.sheet__foot button', { hasText: 'Speichern' }).click(); await pg.waitForTimeout(300);
  d = await devs();
  check('Create own tool', d.length === 2 && d.some((x) => x.kind === 'werkzeug' && x.name === 'Entgrater' && x.status === 'verfügbar') && await pg.locator('.sheet .item', { hasText: 'Entgrater' }).count() === 1, JSON.stringify(d.map((x) => `${x.kind}:${x.name}`)));
  await pg.locator('.sheet .item', { hasText: 'Entgrater' }).locator('button', { hasText: 'Bearbeiten' }).click(); await pg.waitForTimeout(250);
  await pg.locator('.sheet__foot button', { hasText: 'Löschen' }).click(); await pg.waitForTimeout(300);
  d = await devs();
  check('Delete own tool', d.length === 1 && d[0].kind === 'drucker', JSON.stringify(d.map((x) => x.name)));
  await pg.locator('.toast__undo').click(); await pg.waitForTimeout(300);
  d = await devs();
  check('Undo restores the deleted tool', d.length === 2 && d.some((x) => x.name === 'Entgrater') && await pg.locator('.sheet .item', { hasText: 'Entgrater' }).count() === 1, JSON.stringify(d.map((x) => x.name)));
  await pg.locator('.sheet .item', { hasText: 'Entgrater' }).locator('button', { hasText: 'Bearbeiten' }).click(); await pg.waitForTimeout(250);
  await pg.locator('.sheet__foot button', { hasText: 'Löschen' }).click(); await pg.waitForTimeout(300);
  await pg.locator('.sheet .tabs button', { hasText: 'Drucker' }).click(); await pg.waitForTimeout(200);
  await pg.locator('.sheet .item', { hasText: 'Werkstattdrucker' }).locator('button', { hasText: 'Bearbeiten' }).click(); await pg.waitForTimeout(250);
  await pg.locator('.sheet__foot button', { hasText: 'Löschen' }).click(); await pg.waitForTimeout(300);
  d = await devs();
  const def2 = await pg.evaluate(() => JSON.parse(localStorage.getItem('3druckwerkbank:echt:v1')).state.settings.defaultPrinterId ?? null);
  check('Delete own printer (default printer cleared)', d.length === 0 && def2 === null, `${d.length} ${def2}`);
  check('Device management without console errors', errs.length === 0, errs.join(' | '));
  // free choice of the weather location: search (stubbed), pick, forecast is requested for the new coordinates
  await pg.keyboard.press('Escape'); await pg.waitForTimeout(200);
  await pg.route('**/geocoding-api.open-meteo.com/**', (r) => r.fulfill({ contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ results: [{ name: 'Linz', admin1: 'Oberösterreich', country: 'Österreich', latitude: 48.30639, longitude: 14.28611, timezone: 'Europe/Vienna' }] }) }));
  const asked = []; pg.on('request', (r) => { if (r.url().includes('api.open-meteo.com/v1/forecast')) asked.push(r.url()); });
  await pg.locator('.topbar button[aria-label="Einstellungen"]').click(); await pg.waitForTimeout(250);
  await pg.locator('.sheet input[aria-label="Ort suchen"]').fill('Linz'); await pg.locator('.sheet button', { hasText: /^Suchen$/ }).click(); await pg.waitForTimeout(500);
  await pg.locator('.sheet .place-hit', { hasText: 'Linz' }).click(); await pg.waitForTimeout(1200);
  const loc = await pg.evaluate(() => JSON.parse(localStorage.getItem('3druckwerkbank:echt:v1')).state.settings.location);
  check('Weather location can be chosen freely', loc.name === 'Linz, Oberösterreich' && loc.lat === 48.3064 && asked.some((u) => u.includes('latitude=48.3064')), `${JSON.stringify(loc)} requests=${asked.length}`);
  await c.close();
}
// ---- demo workspace: tools can be created from a project and are assigned to it ----
{
  const c = await openContext(ctxOpts); const pg = await c.newPage(); const errs = []; pg.on('pageerror', (e) => errs.push(String(e)));
  await pg.goto(`${base}/#/projekte/p-zahnrad`, { waitUntil: 'networkidle' }); await pg.waitForTimeout(500);
  await pg.locator('.leerreihe button', { hasText: 'Werkzeug' }).click(); await pg.waitForTimeout(250);
  await pg.locator('.sheet button', { hasText: 'Neues Werkzeug' }).click(); await pg.waitForTimeout(250);
  await pg.locator('.sheet input[placeholder="z. B. Seitenschneider"]').fill('Zahnradlehre');
  await pg.locator('.sheet__foot button', { hasText: 'Speichern' }).click(); await pg.waitForTimeout(300);
  const st = await pg.evaluate(() => { const s = JSON.parse(localStorage.getItem('3druckwerkbank:v1')).state; const t = s.devices.find((x) => x.name === 'Zahnradlehre'); return { tool: !!t, assigned: !!t && (s.projects.find((p) => p.id === 'p-zahnrad').toolIds ?? []).includes(t.id) }; });
  await pg.keyboard.press('Escape'); await pg.waitForTimeout(250);
  const shown = await pg.locator('.mappe__zeile[data-fach="werkzeuge"]').locator('text=Zahnradlehre').count();
  check('Tool created from a project is assigned and shown', st.tool && st.assigned && shown === 1 && errs.length === 0, `${JSON.stringify(st)} shown=${shown} ${errs.join('|')}`);
  // a finished estimate never books by itself: the print waits for the result
  await pg.evaluate(() => { const k = '3druckwerkbank:v1'; const j = JSON.parse(localStorage.getItem(k)); const p = j.state.prints.find((x) => x.status === 'läuft'); p.startedAt = new Date(Date.now() - (p.estimatedMinutes + 5) * 60000).toISOString(); localStorage.setItem(k, JSON.stringify(j)); });
  await pg.goto(`${base}/#/druck`, { waitUntil: 'networkidle' }); await pg.reload({ waitUntil: 'networkidle' }); await pg.waitForTimeout(1600);
  const pr = await pg.evaluate(() => { const s = JSON.parse(localStorage.getItem('3druckwerkbank:v1')).state; const p = s.prints.find((x) => x.id === 'pr-1'); return { status: p.status, due: !!p.resultDue, booked: !!p.booked, running: s.prints.filter((x) => x.status === 'läuft').length }; });
  check('Elapsed print waits for the result instead of booking itself', pr.status === 'läuft' && pr.due && !pr.booked && pr.running === 1, JSON.stringify(pr));
  await c.close();
}
// ---- seasons: override in settings changes stage, particles and island filter ----
{
  const c = await openContext(ctxOpts); const pg = await c.newPage();
  await pg.goto(`${base}/#/start`, { waitUntil: 'networkidle' }); await pg.waitForTimeout(800);
  const auto = await pg.evaluate(() => document.querySelector('.stage')?.getAttribute('data-season'));
  check(`Season auto follows the month (${SEASON})`, auto === SEASON, auto ?? '');
  await pg.locator('.topbar button[aria-label="Einstellungen"]').click(); await pg.waitForTimeout(300);
  await pg.locator('.sheet .seg button', { hasText: 'Winter' }).click(); await pg.waitForTimeout(400);
  const w = await pg.evaluate(() => ({ s: document.querySelector('.stage')?.getAttribute('data-season'), fx: document.querySelectorAll('.season-fx--flake i').length, filter: getComputedStyle(document.querySelector('.island--active .island__body, .island .island__body')).filter }));
  check('Season override Winter: snow dust + island filter', w.s === 'winter' && w.fx >= 20 && /saturate/.test(w.filter), JSON.stringify(w));
  await pg.waitForTimeout(600);
  check('Season override Winter: winter landscape', (await pg.locator('.land img[src*="landschaft-wolken-winter-"]').count()) >= 1, await pg.locator('.land img').last().getAttribute('src') ?? '');
  await pg.locator('.sheet .seg', { hasText: 'Winter' }).locator('button', { hasText: 'Auto' }).click(); await pg.waitForTimeout(300);
  check('Season back to auto', (await pg.evaluate(() => document.querySelector('.stage')?.getAttribute('data-season'))) === SEASON);
  await c.close();
}
// ---- the clock of the Heute island follows the time ----
{
  const hands = {};
  for (const [iso, key] of [[`${TODAY}T12:30:00+01:00`, 'mittag'], [`${TODAY}T22:00:00+01:00`, 'nacht']]) {
    const c = await openContext(ctxOpts); const pg = await c.newPage();
    await pg.clock.install({ time: new Date(iso) });
    await pg.goto(`${base}/#/heute`, { waitUntil: 'networkidle' }); await pg.waitForTimeout(2000);
    hands[key] = await pg.evaluate(() => Number(document.querySelector('.island--active .inseluhr')?.getAttribute('data-h')));
    await c.close();
  }
  check('Clock hands: 12:30 and 22:00', Math.abs(hands.mittag - 0.5) < 0.05 && Math.abs(hands.nacht - 10) < 0.05, JSON.stringify(hands));
}
// ---- mobile companion (iPhone viewport) ----
const ctxM = await openContext({ ...devices['iPhone 13'], timezoneId: 'Europe/Vienna', locale: 'de-AT' });
const pm = await ctxM.newPage(); const errM = [];
// (with the address: "429 (Too Many Requests)" alone does not say that it was the weather service, and the filters below look for its name)
pm.on('console', (m) => { if (m.type() === 'error') errM.push(`${m.text()} ${m.location().url}`); }); pm.on('pageerror', (e) => errM.push(String(e)));
await pm.goto(`${base}/#/start`, { waitUntil: 'networkidle' }); await pm.waitForTimeout(800);
check('Mobile: companion shell instead of desktop stage', (await pm.locator('.m-shell').count()) === 1 && (await pm.locator('.stage').count()) === 0);
check('Mobile: five tabs', (await pm.locator('.m-tabs button').count()) === 5);
check('Mobile: dark theme forced', (await pm.evaluate(() => document.documentElement.dataset.theme)) === 'dunkel');
await pm.locator('.m-tabs button', { hasText: 'Heute' }).click(); await pm.waitForTimeout(400);
const openBefore = await pm.locator('.m-main .m-row .check').count();
await pm.locator('.m-main .m-row .check').first().click(); await pm.waitForTimeout(300);
// (:not(.wa-geht): a row that leaves softly stays for 0.26 s as an inert picture - Wasser-Look, src/ui/gehen.ts - it is not a row of the list any more)
check('Mobile: task toggle removes it from open list', (await pm.locator('.m-main .m-row:not(.wa-geht) .check').count()) < openBefore, `${openBefore} → ${await pm.locator('.m-main .m-row:not(.wa-geht) .check').count()}`);
await pm.locator('.m-tabs button', { hasText: 'Projekte' }).click(); await pm.waitForTimeout(400);
await pm.locator('.m-row--click').first().click(); await pm.waitForTimeout(500);
check('Mobile: project card opens', /#\/projekte\/p-/.test(await pm.evaluate(() => location.hash)) && (await pm.locator('.m-hero h2').count()) === 1);
await pm.locator('.m-projekt .mehrmenue > .btn').click(); await pm.locator('.m-projekt [role="menuitem"]', { hasText: 'Druck planen' }).click(); await pm.waitForTimeout(400);
check('Mobile: sheet opens as bottom sheet', (await pm.locator('.sheet').count()) === 1 && (await pm.locator('.sheet').evaluate((e) => getComputedStyle(e).position)) === 'fixed');
await pm.keyboard.press('Escape'); await pm.waitForTimeout(300);
await pm.locator('.m-head button[aria-label="Suche"]').click(); await pm.waitForTimeout(300);
await pm.keyboard.type('petg'); await pm.waitForTimeout(300);
check('Mobile: search finds spool', /PETG/i.test(await pm.locator('.cmd__item').first().textContent() ?? ''));
await pm.keyboard.press('Escape');
await pm.locator('.m-tabs button', { hasText: 'Mehr' }).click(); await pm.waitForTimeout(400); await pm.locator('.m-main .m-row--click', { hasText: 'Material' }).click(); await pm.waitForTimeout(900);   // the material is a page behind "Mehr" (the weather has its tab now)
check('Mobile: material page of its own', /#\/material/.test(await pm.evaluate(() => location.hash)) && (await pm.locator('.m-back').count()) === 1 && (await pm.locator('.m-bg img[src*="seite-material"]').count()) >= 1);
check('Mobile: spool list', (await pm.locator('.m-main .regal__rolle').count()) >= 5);
const tabBox = await pm.locator('.m-tabs').boundingBox();
check('Mobile: tab bar inside viewport', !!tabBox && tabBox.y + tabBox.height <= 845, JSON.stringify(tabBox));
// 3D-Druck has its own page behind "Mehr": one card per printer, at most one button each; "Mehr" itself fits one screen
await pm.locator('.m-tabs button', { hasText: 'Mehr' }).click(); await pm.waitForTimeout(500);
const mehrSeite = await pm.evaluate(() => ({ hash: location.hash, n: document.querySelectorAll('.m-kacheln .m-kachel').length, rollt: (() => { const m = document.querySelector('.m-main'); return m.scrollHeight - m.clientHeight; })() }));
check('Mobile: "Mehr" is six tiles on one screen', mehrSeite.hash === '#/mehr' && mehrSeite.n === 6 && mehrSeite.rollt < 2, JSON.stringify(mehrSeite));
await pm.locator('.m-kachel', { hasText: '3D-Druck' }).click(); await pm.waitForTimeout(900);
check('Mobile: 3D-Druck, a card per printer with one button at most', (await pm.evaluate(() => location.hash)) === '#/druck' && (await pm.locator('.m-drucker').count()) === 2 && (await pm.locator('.m-drucker').evaluateAll((l) => l.every((x) => x.querySelectorAll('.btn').length <= 1))) && (await pm.locator('.m-tabs button.on', { hasText: 'Mehr' }).count()) === 1);
await pm.locator('.m-back').click(); await pm.waitForTimeout(400);
check('Mobile: back to "Mehr"', (await pm.evaluate(() => location.hash)) === '#/mehr');
// the round "+" beside the bar: a task from any page
await pm.locator('.m-neu-knopf').click(); await pm.waitForTimeout(500); await pm.locator('.sheet .heute-neu .input').fill('Prüfaufgabe'); await pm.keyboard.press('Enter'); await pm.waitForTimeout(500);
await pm.locator('.m-tabs button', { hasText: 'Heute' }).click(); await pm.waitForTimeout(500);
check('Mobile: the round + takes a task', (await pm.locator('.sheet').count()) === 0 && (await pm.locator('.m-wisch', { hasText: 'Prüfaufgabe' }).count()) === 1);
await pm.locator('.m-wisch', { hasText: 'Prüfaufgabe' }).locator('button[aria-label$="auf morgen verschieben"]').click(); await pm.waitForTimeout(500);
check('Mobile: "Auf morgen" takes it from today', (await pm.locator('.m-wisch:not(.wa-geht)', { hasText: 'Prüfaufgabe' }).count()) === 0);
// "Mehr": material and archive are pages of their own, with their own picture; the weather is a tab; account and settings behind one drop
await pm.locator('.m-tabs button', { hasText: 'Mehr' }).click(); await pm.waitForTimeout(400);
await pm.locator('.m-main .m-row--click', { hasText: 'Archiv' }).click(); await pm.waitForTimeout(900);
check('Mobile: archive page of its own', /#\/archiv/.test(await pm.evaluate(() => location.hash)) && (await pm.locator('.m-main .m-card h3', { hasText: 'Archiv' }).count()) === 1 && (await pm.locator('.m-main .m-card h3', { hasText: 'Drucker' }).count()) === 0 && (await pm.locator('.m-bg img[src*="seite-archiv"]').count()) >= 1);
await pm.locator('.m-back').click(); await pm.waitForTimeout(400);
await pm.locator('.m-tabs button', { hasText: 'Wetter' }).click(); await pm.waitForTimeout(900);
check('Mobile: weather is a tab', /#\/wetter/.test(await pm.evaluate(() => location.hash)) && (await pm.locator('.m-tabs button.on', { hasText: 'Wetter' }).count()) === 1 && (await pm.locator('.m-back').count()) === 0 && (await pm.locator('.m-main .wx-woche').count()) === 1 && (await pm.locator('.m-bg img[src*="seite-wetter"]').count()) >= 1);
await pm.locator('.m-head button[aria-label="Konto und Einstellungen"]').click(); await pm.waitForTimeout(400);
await pm.locator('.sheet .menue-row', { hasText: 'Einstellungen' }).click(); await pm.waitForTimeout(500);
check('Mobile: settings behind the one drop of the header', (await pm.locator('.m-head .m-ico').count()) === 3 && /Einstellungen/.test(await pm.locator('.sheet .sheet__head').textContent() ?? ''));
await pm.keyboard.press('Escape'); await pm.waitForTimeout(300);
await pm.locator('.m-tabs button', { hasText: 'Mehr' }).click(); await pm.waitForTimeout(400); await pm.locator('.m-main .m-row--click', { hasText: 'Material' }).click(); await pm.waitForTimeout(900);   // (what follows goes on in "Material")
check('Mobile: no console errors', errM.filter((e) => !/open-meteo|ERR_FAILED|Failed to fetch|CORS/i.test(e)).length === 0, errM.join(' | ').slice(0, 300));
// mobile shopping list: add, tick, remove, undo
await pm.locator('.m-main input[aria-label="Auf die Einkaufsliste"]').fill('Testfilament Rot'); await pm.keyboard.press('Enter'); await pm.waitForTimeout(250);
const shopRow = pm.locator('.m-main .m-shop', { hasText: 'Testfilament Rot' });
const added = await shopRow.count();
await shopRow.locator('.check').click(); await pm.waitForTimeout(200);
const ticked = await pm.evaluate(() => JSON.parse(localStorage.getItem('3druckwerkbank:v1')).state.shopping.find((x) => x.title === 'Testfilament Rot')?.done);
await pm.waitForTimeout(600); const gefaltet = await shopRow.count(); await pm.locator('.m-main [data-einkauf-erledigt]').click(); await pm.waitForTimeout(250);   // (a ticked entry leaves the open ones and waits behind "Erledigt (n)")
await shopRow.locator('button[aria-label$="von der Liste entfernen"]').click(); await pm.waitForTimeout(250);
const removed = await pm.locator('.m-main .m-shop:not(.wa-geht)', { hasText: 'Testfilament Rot' }).count();   // (the leaving picture of the row does not count, see above)
await pm.locator('.toast:not(.wa-geht) .toast__undo').click(); await pm.waitForTimeout(250);   // (the hint of the tick may still be leaving)
const back = await pm.locator('.m-main .m-shop', { hasText: 'Testfilament Rot' }).count();
check('Mobile: shopping list add, tick, remove, undo', added === 1 && ticked === true && gefaltet === 0 && removed === 0 && back === 1, `${added} ${ticked} ${gefaltet} ${removed} ${back}`);
await ctxM.close();
// installable app (PWA): manifest, icons, service worker, start without network, nothing of /api/ in a cache (docs/PWA.md)
{
  const c = await openContext(ctxOpts); const pg = await c.newPage(); const errs = []; pg.on('pageerror', (e) => errs.push(String(e)));
  await pg.goto(`${base}/#/start`, { waitUntil: 'networkidle' });
  const man = await pg.evaluate(async () => { const href = document.querySelector('link[rel="manifest"]')?.getAttribute('href'); if (!href) return null; const r = await fetch(href); return r.ok ? r.json() : null; });
  check('PWA: manifest linked and complete', !!man && man.name === '3Druckwerkbank' && man.short_name.length <= 12 && man.display === 'standalone' && man.start_url === '/' && man.scope === '/' && man.lang === 'de'
    && ['any', 'maskable'].every((p) => ['192x192', '512x512'].every((sz) => man.icons.some((i) => i.purpose === p && i.sizes === sz))) && man.shortcuts.length === 3, man ? man.short_name : 'no manifest');
  const imgs = [...(man?.icons ?? []), ...(man?.screenshots ?? []), { src: await pg.getAttribute('link[rel="apple-touch-icon"]', 'href'), sizes: '180x180' }, { src: await pg.getAttribute('link[rel="icon"][sizes="32x32"]', 'href'), sizes: '32x32' }];
  const sizes = await pg.evaluate((list) => Promise.all(list.map(async (i) => { const r = await fetch(i.src); if (!r.ok) return `${i.src} HTTP ${r.status}`; const b = await createImageBitmap(await r.blob()); return `${b.width}x${b.height}` === i.sizes ? '' : `${i.src} ${b.width}x${b.height}`; })), imgs);
  check('PWA: icons and screenshots answer in the stated size', imgs.length >= 8 && sizes.every((x) => x === ''), sizes.filter(Boolean).join(', '));
  const controlled = await pg.waitForFunction(() => !!navigator.serviceWorker?.controller, null, { timeout: 15000 }).then(() => true).catch(() => false);
  await pg.reload({ waitUntil: 'networkidle' });
  check('PWA: service worker controls the page on the second load', controlled && await pg.evaluate(() => !!navigator.serviceWorker.controller));
  await pg.evaluate(() => fetch('/api/health').catch(() => null));
  const keys = await pg.evaluate(async () => { const out = []; for (const k of await caches.keys()) for (const r of await (await caches.open(k)).keys()) out.push(`${k} ${new URL(r.url).pathname}`); return out; });
  check('PWA: shell is cached, nothing below /api/', keys.some((k) => /^wb-shell-[a-f0-9]{12} \/$/.test(k)) && keys.some((k) => /\/assets\/index-.*\.js$/.test(k)) && !keys.some((k) => / \/api(\/|$)/.test(k)), `${keys.length} entries`);
  await c.setOffline(true); errs.length = 0;
  const nav = await pg.reload({ waitUntil: 'load', timeout: 20000 }).then(() => true).catch(() => false); await pg.waitForTimeout(1500);
  const nav2 = await pg.goto(`${base}/#/projekte`).then(() => true, (e) => { errs.push(`goto: ${e.message.split('\n')[0]}`); return false; }); await pg.waitForTimeout(800);
  check('PWA: starts without network and opens a world', nav && nav2 && (await pg.locator('.stage').count()) === 1 && (await pg.locator('.feld-kopf h1, .world-title h1').count()) === 1 && errs.length === 0, `${nav ? '' : 'reload failed '}${errs.join(' | ')}`.slice(0, 200));
  check('PWA: /api is not answered from a cache without network', (await pg.evaluate(() => fetch('/api/health').then((r) => `answered ${r.status}`, () => 'failed')).catch((e) => `page gone: ${e.message.slice(0, 60)}`)) === 'failed');
  await c.close();
}
// A laptop (the flowing page): on Start all six islands stand whole on the first screen; in Heute and Projekte no island begins above the
// edge of the page or lies under the field with the title, also with the pointer in a corner.
for (const [w, h] of [[1440, 900], [1366, 768], [1280, 800]]) {
  const c = await openContext({ viewport: { width: w, height: h }, locale: 'de-AT', timezoneId: 'Europe/Vienna', serviceWorkers: 'block' }); const pg = await c.newPage();
  await pg.addInitScript(() => localStorage.setItem('3druckwerkbank:willkommen', '1'));
  await pg.goto(`${base}/#/start`, { waitUntil: 'networkidle' }); await pg.waitForSelector('[data-scene-ready="true"]');
  const lage = () => pg.evaluate(() => { const st = document.querySelector('.stage').getBoundingClientRect(), k = document.querySelector('.feld-kopf')?.getBoundingClientRect();
    return [...document.querySelectorAll('.island')].filter((i) => +getComputedStyle(i).opacity > .1).map((i) => { const b = i.querySelector('.island__img').getBoundingClientRect(); return { n: i.getAttribute('aria-label') ?? '', oben: b.top - st.top, unten: st.bottom - b.bottom, kopf: !!k && b.left < k.right - 1 && b.right > k.left + 1 && b.top < k.bottom - 1 && b.bottom > k.top + 1 }; }); });
  await pg.waitForTimeout(1200); const s = await lage(), schlecht = s.filter((i) => i.oben < -1 || i.unten < -1);
  check(`Laptop ${w}x${h}: six whole islands on the first screen of Start`, s.length === 6 && !schlecht.length, schlecht.map((i) => `${i.n} ${Math.round(i.oben)}/${Math.round(i.unten)}`).join(', '));
  for (const welt of ['heute', 'projekte']) {
    await pg.evaluate((x) => { location.hash = `#/${x}`; }, welt); await pg.waitForTimeout(1500); const zu = [];
    for (const [x, y] of [[w / 2, h / 2], [4, 4], [w - 4, 4]]) { await pg.mouse.move(x, y); await pg.waitForTimeout(700); zu.push(...(await lage()).filter((i) => i.oben < -1 || i.kopf).map((i) => `${i.n} ${Math.round(i.oben)}${i.kopf ? ' under the title' : ''}`)); }
    check(`Laptop ${w}x${h}: no island of ${welt} is cut or covered`, !zu.length, zu.join(', '));
  }
  await c.close();
}
await browser.close();
const fails = results.filter((r) => !r.ok).length;
console.log(`\n${results.length - fails}/${results.length} checks passed`);
process.exit(fails ? 1 : 0);
