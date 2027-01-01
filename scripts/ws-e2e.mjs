import { createRequire } from 'module'; const require = createRequire(import.meta.url);
const { chromium } = require('/opt/node-tools/node_modules/playwright/index.js');
const pw = process.env.WBPW; const base = process.env.WBHOST || 'https://antiquewhite-falcon-428175.hostingersite.com'; // (WBHOST: e.g. a local test variant)
const out = []; const ok = (n, c, i = '') => { out.push(c); console.log(`${c ? 'OK  ' : 'FAIL'} ${n} ${c ? '' : i}`); };
const b = await chromium.launch();
const mk = async () => { const c = await b.newContext({ viewport: { width: 1920, height: 1080 }, timezoneId: 'Europe/Vienna', locale: 'de-AT' }); const p = await c.newPage(); const errs = [], dialogs = []; p.on('pageerror', (e) => errs.push(String(e))); p.on('dialog', (d) => { dialogs.push(d.message()); return d.accept(); }); await p.addInitScript(() => { try { localStorage.setItem('3druckwerkbank:bereich', 'echt'); localStorage.setItem('3druckwerkbank:willkommen', '1'); } catch {} }); return { c, p, errs, dialogs }; }; // (willkommen: the welcome of a first visit is a window over the wide desktop scene, these checks are not about the first visit; dialogs: the app asks inside its sheets, a dialog of the browser is noted)
const api = (p, path, json) => p.evaluate(async ([path, json]) => { const r = await fetch('/api' + path, json === null ? {} : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(json) }); return { s: r.status, j: await r.json().catch(() => null) }; }, [path, json ?? null]);
const names = (p, coll = 'devices') => p.evaluate((coll) => (JSON.parse(localStorage.getItem('3druckwerkbank:echt:v1') || '{}').state?.[coll] ?? []).map((d) => d.name ?? d.title), coll);
const waitFor = async (fn, ms = 8000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await fn()) return true; await new Promise((r) => setTimeout(r, 300)); } return false; };
const closeSheet = async (p) => { for (let i = 0; i < 3 && await p.locator('.sheet').count(); i++) { await p.locator('.sheet__head button[aria-label="Schließen"]').first().click({ timeout: 1500 }).catch(() => {}); await p.waitForTimeout(450); } }; // (a sheet leaves softly: it is still in the page for a moment and must not be clicked again)
const addDevice = async (p, name, kind = 'werkzeug') => { await closeSheet(p); await p.evaluate(() => { location.hash = '#/druck'; }); await p.waitForTimeout(500); await p.locator('.panel button', { hasText: /verwalten|Drucker anlegen/ }).first().click(); await p.waitForTimeout(300); // (an empty workshop offers only the way to its first printer)
  if (await p.locator('.sheet .tabs button', { hasText: 'Werkzeuge' }).count()) { await p.locator('.sheet .tabs button', { hasText: kind === 'werkzeug' ? 'Werkzeuge' : 'Drucker' }).click(); await p.locator('.sheet__foot button', { hasText: kind === 'werkzeug' ? 'Werkzeug anlegen' : 'Drucker' }).click(); await p.waitForTimeout(300); }
  await p.locator('.sheet input.input').first().fill(name); await p.locator('.sheet__foot button', { hasText: 'Speichern' }).click(); await p.waitForTimeout(400); await closeSheet(p); };
// The shared workshops have their own sheet (src/ui/WerkstattBogen.tsx); the account sheet keeps one row that leads there: "Werkstatt: <name> · verwalten".
const openWs = async (p) => { if (await p.locator('.sheet input[aria-label="Name der neuen Werkstatt"]').count() && await p.locator('.sheet .ws-wahl').count()) return true; await closeSheet(p); await p.locator('.topbar button[aria-label^="Konto"]').click(); const row = p.locator('.sheet .konto-zeile'); if (!(await waitFor(async () => (await row.count()) === 1))) return false; await row.click(); return waitFor(async () => (await p.locator('.sheet .ws-wahl').count()) === 1); };
const openName = (p) => p.locator('.sheet .ws-name').textContent({ timeout: 1000 }).catch(() => ''); // the workshop that is open, as the sheet names it
const toWorkshop = (p, text) => p.locator('.sheet .ws-wahl__zeile', { hasText: text }).click(); // a row of the list opens another workshop
// wait for the test variant (direct registration)
const tag = Date.now().toString(36); const mailB = `wb-e-${tag}@example.com`;
const A = await mk(), B = await mk();
await B.p.goto(`${base}/#/start`, { waitUntil: 'networkidle' });
let reg; for (let i = 0; i < 3; i++) { reg = await api(B.p, '/auth/register', { email: mailB, password: pw }); if (reg.j?.user || reg.s !== 429) break; await new Promise((r) => setTimeout(r, 120000)); }
ok('test variant live, B registered', !!reg.j?.user, JSON.stringify(reg.j));
await B.p.reload({ waitUntil: 'networkidle' }); await B.p.waitForTimeout(2500);
// A signs in through the panel
await A.p.goto(`${base}/#/druck`, { waitUntil: 'networkidle' }); await A.p.waitForTimeout(600);
await A.p.locator('.topbar button[aria-label^="Konto"]').click(); await A.p.waitForTimeout(500);
await A.p.locator('.sheet input[type="email"]').first().fill('werkbank-test2@example.com'); await A.p.locator('.sheet input[type="password"]').fill(pw); await A.p.locator('.sheet button[type="submit"]').click();
const told = await waitFor(async () => (await A.p.locator('.sheet__head', { hasText: 'Angemeldet' }).count()) === 1); // the sheet answers the sign-in with "Angemeldet", the workshops are one row further
ok('A sees the workshop section', told && await openWs(A.p), `"Angemeldet": ${told}`);
const wname = 'Team ' + tag;
await A.p.locator('.sheet input[aria-label="Name der neuen Werkstatt"]').fill(wname); await A.p.locator('.sheet button', { hasText: /^Anlegen$/ }).click();
ok('A creates and enters a shared workshop', await waitFor(async () => (await A.p.locator('.sheet .ws-wahl__zeile[aria-pressed="true"]', { hasText: wname }).count()) === 1 && (await openName(A.p)) === wname), await openName(A.p));
ok('A shows the live connection', await waitFor(async () => (await A.p.locator('.sheet .pill[role="status"]', { hasText: /^verbunden$/ }).count()) === 1), '');
const list = await api(A.p, '/workshops'); const W = list.j.workshops.find((w) => w.name === wname)?.id;
await addDevice(A.p, 'Team-Drucker', 'drucker');
ok('A adds a printer, stored per entry on the server', await waitFor(async () => { const r = await api(A.p, `/workshops/${W}/items?since=0`); return r.j?.items?.some((i) => i.coll === 'devices' && i.value?.name === 'Team-Drucker'); }), '');
const inv = await api(A.p, `/workshops/${W}/invites`, { email: mailB, role: 'editor' }); ok('A invites B', inv.s === 200 && !!inv.j?.testToken, JSON.stringify(inv.j));
// B opens the link from the "mail"
await B.p.goto(`${base}/#/einladung/${inv.j.testToken}`, { waitUntil: 'networkidle' });
// the link is not used by itself any more: the sheet says which workshop it is and who invites, and waits for "Annehmen"
const asked = await waitFor(async () => { const t = await B.p.locator('.sheet').first().textContent().catch(() => '') ?? ''; return t.includes('werkbank-test2 lädt dich in die Werkstatt') && t.includes(`„${wname}“`) && t.includes(mailB); });
await B.p.waitForTimeout(1500); const before = await api(B.p, '/workshops');
ok('the link says which workshop and who invites, and nothing is accepted before "Annehmen"', asked && before.s === 200 && !before.j.workshops.some((w) => w.id === W) && !(await names(B.p)).includes('Team-Drucker'), JSON.stringify([asked, before.j?.workshops?.map((w) => w.name), (await B.p.locator('.sheet').first().textContent().catch(() => '') ?? '').slice(0, 200)]));
await B.p.locator('.sheet__foot button', { hasText: /^Annehmen$/ }).click();
ok('B accepts through the link and sees the shared printer', await waitFor(async () => (await names(B.p)).includes('Team-Drucker'), 12000) && await waitFor(async () => (await B.p.locator('.sheet', { hasText: `Du bist jetzt in „${wname}“ (Bearbeiter)` }).count()) === 1), JSON.stringify(await names(B.p)));
ok('A sees B as a member without reloading', await openWs(A.p) && await waitFor(async () => (await A.p.locator('.sheet .field', { hasText: 'Mitglieder (2)' }).count()) === 1), '');
await closeSheet(A.p);
// live both ways
await addDevice(B.p, 'Zange von B');
ok('B\'s change appears live at A', await waitFor(async () => (await names(A.p)).includes('Zange von B')), JSON.stringify(await names(A.p)));
ok('A\'s screen shows it without reload', await (async () => { await A.p.evaluate(() => { location.hash = '#/druck'; }); await A.p.locator('.panel button', { hasText: 'verwalten' }).first().click(); await A.p.locator('.sheet .tabs button', { hasText: 'Werkzeuge' }).click(); const n = await A.p.locator('.sheet .item', { hasText: 'Zange von B' }).count(); await closeSheet(A.p); return n === 1; })(), '');
await addDevice(A.p, 'Feile von A');
ok('A\'s change appears live at B', await waitFor(async () => (await names(B.p)).includes('Feile von A')), JSON.stringify(await names(B.p)));
// a photo becomes a real file on the server and appears at the other member
const stamp = new Date().toISOString();
await api(A.p, `/workshops/${W}/ops`, { ops: [{ coll: 'projects', id: 'p-foto', value: { id: 'p-foto', name: 'Fotoprojekt', description: '', type: 'Sonstiges', areas: [], tags: [], priority: 2, difficulty: 2, stage: 'Idee', progress: 0, favorite: false, island: { kind: 'bibliothek', libraryId: 'werkstatt', frame: { ratio: 'quer', offsetX: 0, offsetY: 0, zoom: 1, style: 'holz' } }, milestones: [], versions: [], files: [], notes: '', experiences: [], history: [], requiredSpools: [], createdAt: stamp, updatedAt: stamp } }] });
ok('project from the server appears at A', await waitFor(async () => (await names(A.p, 'projects')).includes('Fotoprojekt')), JSON.stringify(await names(A.p, 'projects')));
await closeSheet(A.p); await A.p.evaluate(() => { location.hash = '#/projekte/p-foto'; }); await A.p.waitForTimeout(1200);
await A.p.locator('input[type="file"][accept="image/*"]').first().setInputFiles(new URL('../public/img/insel-heute-1254.webp', import.meta.url).pathname); // (a picture that is always in the repository and wider than the 600 px the next step asks for)
const fileOf = (p) => p.evaluate(() => (JSON.parse(localStorage.getItem('3druckwerkbank:echt:v1') || '{}').state?.projects ?? []).find((x) => x.id === 'p-foto')?.files?.[0]?.dataUrl ?? '');
ok('A\'s photo is stored as a file address, not as picture data', await waitFor(async () => /^\/api\/files\/[a-f0-9]{32}$/.test(await fileOf(A.p)), 15000), (await fileOf(A.p)).slice(0, 60));
ok('the photo appears live at B and loads there', await waitFor(async () => /^\/api\/files\//.test(await fileOf(B.p)), 12000) && await B.p.evaluate((src) => new Promise((res) => { const i = new Image(); i.onload = () => res(i.naturalWidth > 600); i.onerror = () => res(false); i.src = src; }), await fileOf(B.p)), await fileOf(B.p));
await A.p.waitForTimeout(600); ok('A\'s project page shows the photo', await A.p.locator('img[src^="/api/files/"]').count() >= 1, '');
// same moment, different entries: nothing is lost
await Promise.all([addDevice(A.p, 'Gleichzeitig A'), addDevice(B.p, 'Gleichzeitig B')]);
ok('simultaneous changes to different entries both survive', await waitFor(async () => { const a = await names(A.p), bb = await names(B.p); return ['Gleichzeitig A', 'Gleichzeitig B'].every((n) => a.includes(n) && bb.includes(n)); }, 10000), JSON.stringify([await names(A.p), await names(B.p)]));
// ---- two people, one entry: merged instead of overwritten (needs a server whose /ops knows `base` and answers `conflicts`) ----
// "without connection": the calls to the account fail, the page itself stays (its scripts load in parts, a browser that is offline as a whole could not open a sheet)
const cut = async (X, on) => { if (on) await X.p.route('**/api/**', (r) => r.abort()); else { await X.p.unroute('**/api/**'); await X.p.evaluate(() => window.dispatchEvent(new Event('online'))); } };
const entry = (p, coll, id) => p.evaluate(([coll, id]) => (JSON.parse(localStorage.getItem('3druckwerkbank:echt:v1') || '{}').state?.[coll] ?? []).find((x) => x.id === id) ?? null, [coll, id]);
const onServer = async (coll, id) => (await api(A.p, `/workshops/${W}/items?since=0`)).j?.items?.find((i) => i.coll === coll && i.id === id)?.value ?? null;
// every hint a page shows from now on (a hint with "Ansehen" stays 8 s, a plain one shorter: read at the end of a step it may be gone)
for (const X of [A, B]) await X.p.evaluate(() => { window.__hints = []; new MutationObserver(() => { for (const el of document.querySelectorAll('.toast > span')) { const t = el.textContent; if (t && !window.__hints.includes(t)) window.__hints.push(t); } }).observe(document.body, { childList: true, subtree: true, characterData: true }); });
const heard = (p, re, ms = 12000) => waitFor(async () => (await p.evaluate(() => window.__hints)).some((t) => re.test(t)), ms);
const hintsOf = async (p) => JSON.stringify(await p.evaluate(() => window.__hints));
await api(A.p, `/workshops/${W}/ops`, { ops: [{ coll: 'projects', id: 'p-zwei', value: { id: 'p-zwei', name: 'Gartenhaus', description: '', type: 'Sonstiges', areas: [], tags: [], priority: 2, difficulty: 2, stage: 'Idee', progress: 0, favorite: false, island: { kind: 'bibliothek', libraryId: 'werkstatt', frame: { ratio: 'quer', offsetX: 0, offsetY: 0, zoom: 1, style: 'holz' } }, milestones: [{ id: 'm1', title: 'Skizze', done: false, order: 0 }], versions: [], files: [], notes: '', experiences: [], history: [], requiredSpools: [], createdAt: stamp, updatedAt: stamp } }] });
await waitFor(async () => !!(await entry(A.p, 'projects', 'p-zwei')) && !!(await entry(B.p, 'projects', 'p-zwei')));
for (const X of [A, B]) { await closeSheet(X.p); await X.p.evaluate(() => { location.hash = '#/projekte/p-zwei'; }); }
const station = (p) => p.locator('select[aria-label^="Entwicklungsst"]'); await station(B.p).waitFor(); await station(A.p).waitFor(); await B.p.waitForTimeout(800);
// different fields: B ticks the milestone without connection, A moves the station meanwhile
await cut(B, true); await B.p.locator('.ms__btn').first().click(); await B.p.waitForTimeout(1200);
await station(A.p).selectOption('Planung'); await waitFor(async () => (await onServer('projects', 'p-zwei'))?.stage === 'Planung');
await cut(B, false);
const beide = (x) => x?.stage === 'Planung' && x?.milestones?.[0]?.done === true;
ok('two people, different fields of one project, one without connection: both changes survive everywhere', await waitFor(async () => beide(await onServer('projects', 'p-zwei')) && beide(await entry(A.p, 'projects', 'p-zwei')) && beide(await entry(B.p, 'projects', 'p-zwei')), 45000), JSON.stringify([await onServer('projects', 'p-zwei'), await entry(B.p, 'projects', 'p-zwei')].map((x) => [x?.stage, x?.milestones?.[0]?.done])));
ok('the one who came back is told who it was and that both are in', await heard(B.p, /^werkbank-test2 hat „Gartenhaus“ gleichzeitig geändert\. Beides ist drin\.$/), await hintsOf(B.p));
ok('the other one hears quietly that the project was changed, without a full address', await heard(A.p, /^wb-e-\w+ hat „Gartenhaus“ geändert\.$/) && !(await hintsOf(A.p)).includes('@'), await hintsOf(A.p));
await A.p.waitForTimeout(1500);
// the same field: the later pusher keeps his and is told which field it was
await cut(B, true); await station(B.p).selectOption('Druck'); await B.p.waitForTimeout(1200);
await station(A.p).selectOption('Nacharbeit'); await waitFor(async () => (await onServer('projects', 'p-zwei'))?.stage === 'Nacharbeit');
await cut(B, false);
ok('two people, the same field: the later pusher keeps his, everywhere', await waitFor(async () => (await onServer('projects', 'p-zwei'))?.stage === 'Druck' && (await entry(A.p, 'projects', 'p-zwei'))?.stage === 'Druck' && (await entry(B.p, 'projects', 'p-zwei'))?.stage === 'Druck', 45000), JSON.stringify([(await onServer('projects', 'p-zwei'))?.stage, (await entry(A.p, 'projects', 'p-zwei'))?.stage]));
ok('... and is told which field', await heard(B.p, /hat „Gartenhaus“ gleichzeitig geändert\. Bei Station gilt deine Fassung\.$/), await hintsOf(B.p));
ok('nothing of the earlier one is lost: both notes of the station are in the history', await waitFor(async () => { const h = ((await onServer('projects', 'p-zwei'))?.history ?? []).map((e) => e.title); return ['Station: Planung', 'Station: Nacharbeit', 'Station: Druck'].every((t) => h.includes(t)); }), JSON.stringify(((await onServer('projects', 'p-zwei'))?.history ?? []).map((e) => e.title)));
// ---- two people, one amount: the bookings of both count (a spool is no text field) ----
const rolleTeam = { id: 's-team', label: 'Teamrolle Weiss', material: 'PLA', brand: '', colorName: 'Weiss', colorHex: '#ffffff', initialGrams: 1000, remainingGrams: 500, reservedGrams: 100, location: 'Regal', price: 20 };
const teamDrucker = (await api(A.p, `/workshops/${W}/items?since=0`)).j.items.find((i) => i.coll === 'devices' && i.value?.name === 'Team-Drucker').value;
await api(A.p, `/workshops/${W}/ops`, { ops: [{ coll: 'spools', id: 's-team', value: rolleTeam }, { coll: 'prints', id: 'd-team', value: { id: 'd-team', printerId: teamDrucker.id, spoolId: 's-team', name: 'Teamdruck', kind: 'final', status: 'läuft', startedAt: new Date(Date.now() - 2 * 3600_000).toISOString(), estimatedMinutes: 60, gramsPlanned: 100, queueOrder: 0, resultDue: true } }] });
await waitFor(async () => !!(await entry(A.p, 'spools', 's-team')) && !!(await entry(B.p, 'spools', 's-team')) && !!(await entry(A.p, 'prints', 'd-team')) && !!(await entry(B.p, 'prints', 'd-team')));
const buche = async (X, g) => { await closeSheet(X.p); await X.p.evaluate(() => { location.hash = '#/material'; }); await X.p.locator('button, [role="button"]', { hasText: 'Teamrolle Weiss' }).first().click(); await X.p.locator('.sheet input[aria-label="Verbrauch in Gramm"]').fill(String(g)); await X.p.locator('.sheet button', { hasText: 'Verbrauch buchen' }).click(); await X.p.waitForTimeout(900); await closeSheet(X.p); };
const rest = (g, frei, n) => (x) => x?.remainingGrams === g && x?.reservedGrams === frei && (x?.handBookings ?? []).length === n;
const ueberall = (coll, id, wie, ms = 45000) => waitFor(async () => wie(await onServer(coll, id)) && wie(await entry(A.p, coll, id)) && wie(await entry(B.p, coll, id)), ms);
const stand = async (coll, id) => JSON.stringify([await onServer(coll, id), await entry(A.p, coll, id), await entry(B.p, coll, id)].map((x) => [x?.remainingGrams, x?.reservedGrams, x?.hoursTotal, (x?.handBookings ?? []).length]));
await cut(B, true); await buche(B, 60); await buche(A, 40); await waitFor(async () => (await onServer('spools', 's-team'))?.remainingGrams === 460); await cut(B, false);
ok('two people book 40 g and 60 g from one spool of 500 g, one without connection: 400 g everywhere, both bookings listed', await ueberall('spools', 's-team', rest(400, 100, 2)), await stand('spools', 's-team'));
// the SAME print ended by both: its grams and hours count once
const bucheDruck = async (X, g) => { await closeSheet(X.p); await X.p.evaluate(() => { location.hash = '#/druck'; }); await X.p.locator('button', { hasText: 'Ergebnis buchen' }).first().click(); await X.p.locator('.sheet button', { hasText: /^Erfolg/ }).first().click(); await X.p.locator('.sheet input[inputmode], .sheet input[type="number"]').first().fill(String(g)).catch(() => {}); await X.p.locator('.sheet__foot .btn--primary').click(); await X.p.waitForTimeout(900); await closeSheet(X.p); };
const std0 = (await onServer('devices', teamDrucker.id)).hoursTotal ?? 0;
await cut(B, true); await bucheDruck(B, 100); await bucheDruck(A, 100); await waitFor(async () => (await onServer('prints', 'd-team'))?.booked === true); await cut(B, false);
ok('both book the same finished print: 100 g and one hour once, nothing held any more', await ueberall('spools', 's-team', rest(300, 0, 2)) && await ueberall('devices', teamDrucker.id, (x) => x?.hoursTotal === std0 + 1, 15000), JSON.stringify([await stand('spools', 's-team'), await stand('devices', teamDrucker.id)]));
// a booking taken back after it reached the account ("Rückgängig" stands for 8 s, the save goes out after one): the print runs again
// everywhere, with its grams held; before 31.12. the account kept the booking and only the spool and the printer went back
await api(A.p, `/workshops/${W}/ops`, { ops: [{ coll: 'prints', id: 'd-undo', value: { id: 'd-undo', printerId: teamDrucker.id, spoolId: 's-team', name: 'Fehlgriff', kind: 'final', status: 'läuft', startedAt: new Date(Date.now() - 2 * 3600_000).toISOString(), estimatedMinutes: 60, gramsPlanned: 50, queueOrder: 0, resultDue: true } }, { coll: 'spools', id: 's-team', value: { ...(await onServer('spools', 's-team')), reservedGrams: 50 } }] });
await waitFor(async () => !!(await entry(A.p, 'prints', 'd-undo')) && !!(await entry(B.p, 'prints', 'd-undo')) && (await entry(A.p, 'spools', 's-team'))?.reservedGrams === 50);
await bucheDruck(A, 50); const kam = await waitFor(async () => (await onServer('prints', 'd-undo'))?.booked === true && (await onServer('spools', 's-team'))?.remainingGrams === 250, 6000);
await A.p.locator('.toast button', { hasText: 'Rückgängig' }).first().click({ timeout: 3000 }).catch(() => {});
ok('"Rückgängig" after the booking reached the account: the print runs again everywhere and holds its 50 g', kam && await ueberall('prints', 'd-undo', (x) => x?.status === 'läuft' && !x.booked, 15000) && await ueberall('spools', 's-team', rest(300, 50, 2), 15000), JSON.stringify([kam, await onServer('prints', 'd-undo'), await stand('spools', 's-team')]));
await bucheDruck(A, 50); ok('... and can be booked anew, once', await ueberall('spools', 's-team', rest(250, 0, 2), 20000), await stand('spools', 's-team'));
// a project thrown away by one and changed by the other comes back WITH the print that waited for it (throwing away cancels the queue)
const korb = { ...(await onServer('projects', 'p-zwei')), id: 'p-korb', name: 'Vogelhaus', stage: 'Idee', history: [], milestones: [] };
const wartet = { id: 'd-korb', projectId: 'p-korb', printerId: teamDrucker.id, spoolId: 's-team', name: 'Dach', kind: 'final', status: 'wartend', estimatedMinutes: 60, gramsPlanned: 80, queueOrder: 5 };
await api(A.p, `/workshops/${W}/ops`, { ops: [{ coll: 'projects', id: 'p-korb', value: korb }, { coll: 'prints', id: 'd-korb', value: wartet }, { coll: 'spools', id: 's-team', value: { ...(await onServer('spools', 's-team')), reservedGrams: 80 } }] });
await waitFor(async () => !!(await entry(B.p, 'projects', 'p-korb')) && !!(await entry(B.p, 'prints', 'd-korb')) && (await entry(B.p, 'spools', 's-team'))?.reservedGrams === 80);
await closeSheet(B.p); await B.p.evaluate(() => { location.hash = '#/projekte/p-korb'; }); await station(B.p).waitFor(); await B.p.waitForTimeout(800);
await cut(B, true); await station(B.p).selectOption('Planung'); await B.p.waitForTimeout(1200);
await api(A.p, `/workshops/${W}/ops`, { ops: [{ coll: 'projects', id: 'p-korb', value: { ...korb, deletedAt: new Date().toISOString() } }, { coll: 'prints', id: 'd-korb', value: { ...wartet, status: 'abgebrochen', finishedAt: new Date().toISOString() } }, { coll: 'spools', id: 's-team', value: { ...(await onServer('spools', 's-team')), reservedGrams: 0 } }] });
await cut(B, false);
ok('thrown away by one, changed by the other: the project is back, its print waits again and holds its grams, everywhere', await ueberall('projects', 'p-korb', (x) => !!x && !x.deletedAt && x.stage === 'Planung') && await ueberall('prints', 'd-korb', (x) => x?.status === 'wartend' && !x.finishedAt, 15000) && await ueberall('spools', 's-team', (x) => x?.reservedGrams === 80, 15000), JSON.stringify([await onServer('projects', 'p-korb'), await onServer('prints', 'd-korb')].map((x) => [x?.deletedAt, x?.stage, x?.status])) + await stand('spools', 's-team'));
// delete against change: B renames a tool without connection, A deletes it meanwhile: it comes back, and that is said
const renameTool = async (p, from, to) => { await closeSheet(p); await p.evaluate(() => { location.hash = '#/druck'; }); await p.waitForTimeout(500); await p.locator('.panel button', { hasText: 'verwalten' }).first().click(); await p.waitForTimeout(300); await p.locator('.sheet .tabs button', { hasText: 'Werkzeuge' }).click(); await p.locator('.sheet .item', { hasText: from }).locator('button', { hasText: 'Bearbeiten' }).click(); await p.waitForTimeout(300); await p.locator('.sheet input.input').first().fill(to); await p.locator('.sheet__foot button', { hasText: 'Speichern' }).click(); await p.waitForTimeout(400); await closeSheet(p); };
await addDevice(B.p, 'Säge von B'); await waitFor(async () => (await names(A.p)).includes('Säge von B'));
const saw = await B.p.evaluate(() => (JSON.parse(localStorage.getItem('3druckwerkbank:echt:v1') || '{}').state?.devices ?? []).find((d) => d.name === 'Säge von B')?.id);
await B.p.waitForTimeout(1500); await cut(B, true); await renameTool(B.p, 'Säge von B', 'Säge neu'); await B.p.waitForTimeout(1200);
await api(A.p, `/workshops/${W}/ops`, { ops: [{ coll: 'devices', id: saw, value: null }] }); await waitFor(async () => !(await names(A.p)).includes('Säge von B'));
await cut(B, false);
ok('deleted by one, changed by the other without connection: the entry comes back everywhere', await waitFor(async () => (await onServer('devices', saw))?.name === 'Säge neu' && (await names(A.p)).includes('Säge neu') && (await names(B.p)).includes('Säge neu'), 45000), JSON.stringify([await onServer('devices', saw), await names(A.p)]));
ok('... and that is said', await heard(B.p, /hat „Säge neu“ gelöscht, während du daran gearbeitet hast\. Deine Fassung ist wieder da\.$/), await hintsOf(B.p));
// the other way round: B deletes a tool without connection (through the form, which asks), A renames it meanwhile: it stays
await addDevice(B.p, 'Hobel von B'); await waitFor(async () => (await names(A.p)).includes('Hobel von B'));
const plane = await B.p.evaluate(() => (JSON.parse(localStorage.getItem('3druckwerkbank:echt:v1') || '{}').state?.devices ?? []).find((d) => d.name === 'Hobel von B'));
await B.p.waitForTimeout(1500); await cut(B, true);
await closeSheet(B.p); await B.p.locator('.panel button', { hasText: 'verwalten' }).first().click(); await B.p.waitForTimeout(300); await B.p.locator('.sheet .tabs button', { hasText: 'Werkzeuge' }).click(); await B.p.locator('.sheet .item', { hasText: 'Hobel von B' }).locator('button', { hasText: 'Bearbeiten' }).click(); await B.p.waitForTimeout(300);
await B.p.locator('.sheet button', { hasText: /öschen/ }).first().click(); await B.p.waitForTimeout(1200); await closeSheet(B.p);
const goneAtB = !(await names(B.p)).includes('Hobel von B');
await api(A.p, `/workshops/${W}/ops`, { ops: [{ coll: 'devices', id: plane.id, value: { ...plane, name: 'Hobel von A' } }] }); await waitFor(async () => (await names(A.p)).includes('Hobel von A'));
await cut(B, false);
ok('deleted without connection, changed by the other meanwhile: the entry stays, and that is said', goneAtB && await waitFor(async () => (await names(B.p)).includes('Hobel von A'), 45000) && (await onServer('devices', plane.id))?.name === 'Hobel von A' && await heard(B.p, /hat „Hobel von A“ geändert, während du es gelöscht hast\. Der Eintrag bleibt\.$/, 40000), JSON.stringify([goneAtB, await names(B.p), await hintsOf(B.p)]));
// (40 s: a quiet hint waits its turn. Here the "Rückgängig" of the deletion is up for 8 s, and the hint of the step before, which that one covered, gets its whole 8 s again before this one shows.)
// the trash: a project is never removed, only marked. A moves it there, B changed its station without connection: it comes back
await closeSheet(B.p); await B.p.evaluate(() => { location.hash = '#/projekte/p-zwei'; }); await station(B.p).waitFor(); await B.p.waitForTimeout(1500);
await cut(B, true); await station(B.p).selectOption('Planung'); await B.p.waitForTimeout(1200);
{ const cur = await onServer('projects', 'p-zwei'); const at = new Date().toISOString(); await api(A.p, `/workshops/${W}/ops`, { ops: [{ coll: 'projects', id: 'p-zwei', value: { ...cur, deletedAt: at, updatedAt: at } }] }); }
const trashedAtA = await waitFor(async () => !!(await entry(A.p, 'projects', 'p-zwei'))?.deletedAt);
await cut(B, false);
const here = (x) => !!x && !x.deletedAt && x.stage === 'Planung';
ok('moved to the trash by one, changed by the other without connection: the project comes back everywhere, and that is said', trashedAtA && await waitFor(async () => here(await onServer('projects', 'p-zwei')) && here(await entry(A.p, 'projects', 'p-zwei')) && here(await entry(B.p, 'projects', 'p-zwei')), 45000) && await heard(B.p, /hat „Gartenhaus“ gelöscht, während du daran gearbeitet hast\. Deine Fassung ist wieder da\.$/, 40000), JSON.stringify([trashedAtA, await onServer('projects', 'p-zwei').then((x) => [x?.deletedAt, x?.stage]), await hintsOf(B.p)]));
// the app opened without connection (the live sync is not even loaded then), a change made in that state, another field changed
// by the other meanwhile: both survive, because the first change kept what was agreed (src/lib/abgleichBasis.ts), and the hint
// names the member although the list of members comes after the merge
await cut(B, true); await B.p.reload({ waitUntil: 'load' }); await station(B.p).waitFor({ timeout: 20000 }).catch(() => {});
await B.p.evaluate(() => { window.__hints = []; new MutationObserver(() => { for (const el of document.querySelectorAll('.toast > span')) { const t = el.textContent; if (t && !window.__hints.includes(t)) window.__hints.push(t); } }).observe(document.body, { childList: true, subtree: true, characterData: true }); });
await B.p.waitForTimeout(1500); await station(B.p).selectOption('Qualität').catch(() => {}); await B.p.waitForTimeout(1200);
const keptBase = await B.p.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('3druckwerkbank:live') || '{}').bases ?? {}));
{ const cur = await onServer('projects', 'p-zwei'); await api(A.p, `/workshops/${W}/ops`, { ops: [{ coll: 'projects', id: 'p-zwei', value: { ...cur, notes: 'Notiz von A', updatedAt: new Date().toISOString() } }] }); }
await cut(B, false);
const both = (x) => !!x && x.stage === 'Qualität' && x.notes === 'Notiz von A';
ok('opened without connection and changed, another field changed by the other meanwhile: both survive everywhere', keptBase.includes('projects/p-zwei') && await waitFor(async () => both(await onServer('projects', 'p-zwei')) && both(await entry(A.p, 'projects', 'p-zwei')) && both(await entry(B.p, 'projects', 'p-zwei')), 60000), JSON.stringify([keptBase, await onServer('projects', 'p-zwei').then((x) => [x?.stage, x?.notes]), await entry(B.p, 'projects', 'p-zwei').then((x) => [x?.stage, x?.notes])]));
ok('... and the hint after such a start names the member and no field', await heard(B.p, /^werkbank-test2 hat „Gartenhaus“ gleichzeitig geändert\. Beides ist drin\.$/, 40000), await hintsOf(B.p));
// closed by one (closing sets 100 % whatever the milestones say), changed by the other without connection: merged, and the
// closed project keeps its 100 % (a recount from the merged milestones would say 50)
await B.p.waitForTimeout(1500); await cut(B, true); await station(B.p).selectOption('Nacharbeit').catch(() => {}); await B.p.waitForTimeout(1200);
{ const cur = await onServer('projects', 'p-zwei'); const at = new Date().toISOString(); await api(A.p, `/workshops/${W}/ops`, { ops: [{ coll: 'projects', id: 'p-zwei', value: { ...cur, milestones: [...cur.milestones, { id: 'm2', title: 'Lack', done: false, order: 1 }], progress: 100, archivedAt: at, updatedAt: at } }] }); }
await cut(B, false);
const closed = (x) => !!x && !!x.archivedAt && x.stage === 'Nacharbeit' && x.milestones?.length === 2;
ok('closed by one, changed by the other without connection: merged, and the closed project keeps its 100 %', await waitFor(async () => closed(await onServer('projects', 'p-zwei')) && closed(await entry(B.p, 'projects', 'p-zwei')), 45000) && (await onServer('projects', 'p-zwei'))?.progress === 100 && (await entry(B.p, 'projects', 'p-zwei'))?.progress === 100, JSON.stringify([await onServer('projects', 'p-zwei'), await entry(B.p, 'projects', 'p-zwei')].map((x) => [x?.archivedAt, x?.stage, x?.progress, x?.milestones?.length])));
for (const X of [A, B]) await closeSheet(X.p);
// reader
const idB = reg.j.user.id; await api(A.p, `/workshops/${W}/members/${idB}`, { role: 'reader' });
// since 30.12. the surface says it before anything is typed (src/lib/lesen.ts): the list of devices opens to be read, what writes is locked
await waitFor(async () => (await B.p.locator('.ws-chip__nur').count()) > 0, 15000); await B.p.evaluate(() => { location.hash = '#/druck'; }); await B.p.waitForTimeout(500); await B.p.locator('.panel button', { hasText: 'verwalten' }).first().click(); await B.p.waitForTimeout(600);
const liest = await B.p.evaluate(() => { const s = document.querySelector('.sheet'); return { zeile: s?.querySelector('.sheet__lesen')?.textContent ?? '', zu: s?.querySelectorAll('button[data-lesen-zu]:disabled').length ?? 0, offen: [...(s?.querySelectorAll('button[data-lesen-zu]:not(:disabled)') ?? [])].length }; });
ok('a reader sees at once that they only read: the line is there, the buttons that write are locked', /^Du liest in dieser Werkstatt mit/.test(liest.zeile) && liest.zu > 0 && liest.offen === 0, JSON.stringify(liest)); await closeSheet(B.p);
const darf = await api(B.p, `/workshops/${W}/ops`, { ops: [{ coll: 'devices', id: 'd-darf-nicht', value: { id: 'd-darf-nicht', kind: 'werkzeug', name: 'Darf nicht' } }] });
ok('and the server refuses a reader\'s change all the same', JSON.stringify(darf).includes('403') && !(await names(A.p)).includes('Darf nicht'), JSON.stringify(darf));
// B back to the personal workshop: own (empty) data, shared data gone from the screen
// (a quiet hint about the shared workshop is up at that moment: it must not come back after the switch)
await addDevice(A.p, 'Kurz vorher'); const upAtB = await heard(B.p, /hat „Kurz vorher“ angelegt\.$/, 40000);
await closeSheet(B.p); await openWs(B.p); await B.p.waitForTimeout(500);
await toWorkshop(B.p, 'Deine eigene'); // (the own workshop of an account is the row "Deine eigene · nur du")
ok('B switches to the personal workshop', await waitFor(async () => !(await names(B.p)).includes('Team-Drucker')), JSON.stringify(await names(B.p)));
await B.p.waitForTimeout(4500); // "Werkstatt: …" has had its time: a hint that waited underneath would be back now
const shown = await B.p.evaluate(() => [...document.querySelectorAll('.toast > span')].map((el) => el.textContent));
ok('a quiet hint about the workshop that was left does not come back in the next one', upAtB && !shown.some((t) => /Kurz vorher/.test(t ?? '')), JSON.stringify([upAtB, shown]));
// A reloads: state comes back from the server, nothing duplicated
await A.p.reload({ waitUntil: 'networkidle' }); await A.p.waitForTimeout(3000);
const after = await names(A.p); ok('after reload A has every entry exactly once', ['Team-Drucker', 'Zange von B', 'Feile von A', 'Gleichzeitig A', 'Gleichzeitig B'].every((n) => after.filter((x) => x === n).length === 1), JSON.stringify(after));
// offline: A changes something without connection, it is sent after reconnecting
await A.c.setOffline(true); await addDevice(A.p, 'Offline von A'); await A.p.waitForTimeout(1500); await A.c.setOffline(false);
await api(A.p, `/workshops/${W}/members/${idB}`, { role: 'editor' });
ok('a change made offline reaches the server after reconnecting', await waitFor(async () => { const r = await api(A.p, `/workshops/${W}/items?since=0`).catch(() => null); return r?.j?.items?.some((i) => i.value?.name === 'Offline von A'); }, 40000), '');
// personal workshop of A gets content; a fresh browser with own local data must be asked which state counts
await closeSheet(A.p); await openWs(A.p); await A.p.waitForTimeout(500);
await toWorkshop(A.p, 'Deine eigene'); await A.p.waitForTimeout(2500);
ok('A back in the personal workshop without the shared entries', !(await names(A.p)).includes('Team-Drucker'), JSON.stringify(await names(A.p)));
if (!(await names(A.p)).includes('Privat A')) await addDevice(A.p, 'Privat A'); await A.p.waitForTimeout(2500);
const D = await mk(); await D.p.goto(`${base}/#/druck`, { waitUntil: 'networkidle' }); await D.p.waitForTimeout(600);
await D.p.locator('.ui .panel button', { hasText: 'Drucker anlegen' }).first().click(); await D.p.locator('.sheet input.input').first().fill('Lokal D'); await D.p.locator('.sheet__foot button', { hasText: 'Speichern' }).click(); await D.p.waitForTimeout(400); await closeSheet(D.p);
await D.p.locator('.topbar button[aria-label^="Konto"]').click(); await D.p.waitForTimeout(500);
await D.p.locator('.sheet input[type="email"]').first().fill('werkbank-test2@example.com'); await D.p.locator('.sheet input[type="password"]').fill(pw); await D.p.locator('.sheet button[type="submit"]').click();
ok('first sign-in with data on both sides asks instead of overwriting', await waitFor(async () => (await D.p.locator('.sheet button', { hasText: 'Stand aus dem Konto übernehmen' }).count()) === 1) && (await names(D.p)).includes('Lokal D'), JSON.stringify(await names(D.p)));
await D.p.locator('.sheet button', { hasText: 'Stand aus dem Konto übernehmen' }).click(); await D.p.waitForTimeout(2000);
const bak = await D.p.evaluate(() => { const x = JSON.parse(localStorage.getItem('3druckwerkbank:echt:sicherung') || 'null'); return x ? x.state.devices.map((d) => d.name) : null; });
ok('taking the account state keeps a backup of the browser state', (await names(D.p)).includes('Privat A') && !(await names(D.p)).includes('Lokal D') && !!bak?.includes('Lokal D'), JSON.stringify([await names(D.p), bak]));
A.errs.push(...D.errs);
// the owner deletes the shared workshop: the question is asked inside the sheet (no dialog of the browser) and wants the name typed
// The way of a full backup: the owner downloads everything, a new account reads it into its empty workshop, the pictures come along.
{
  await closeSheet(A.p); await openWs(A.p); await toWorkshop(A.p, wname); await waitFor(async () => (await openName(A.p)) === wname); await closeSheet(A.p);
  const settings = (p) => waitFor(async () => { await closeSheet(p); await p.waitForTimeout(800); await p.locator('.topbar button[aria-label="Einstellungen"]').click({ timeout: 3000 }).catch(() => {}); return p.locator('.sheet .sicherung').waitFor({ timeout: 5000 }).then(() => true, () => false); }, 30000); await settings(A.p);
  const [dl] = await Promise.all([A.p.waitForEvent('download', { timeout: 20000 }).catch(() => null), A.p.locator('.sheet button', { hasText: 'Alles herunterladen' }).click()]); const zip = dl ? await dl.path() : null;
  ok('the owner downloads everything, and the settings say so', !!zip && dl.suggestedFilename().startsWith(wname) && await waitFor(async () => (await A.p.locator('.sheet .sicherung').textContent()).includes('Zuletzt alles gesichert heute'), 12000), dl?.suggestedFilename());
  await closeSheet(A.p); const N = await mk(); await N.p.goto(`${base}/#/start`, { waitUntil: 'networkidle' }); await api(N.p, '/auth/register', { email: `wb-n-${tag}@example.com`, password: pw }); await N.p.reload({ waitUntil: 'networkidle' }); await N.p.waitForTimeout(2500);
  await settings(N.p); if (zip) await N.p.locator('.sicherung input[type="file"]').setInputFiles({ name: 'alles.zip', mimeType: 'application/zip', buffer: require('node:fs').readFileSync(zip) }); await N.p.locator('.sicherung .import-frage button', { hasText: /^Einlesen$/ }).click({ timeout: 8000 }).catch(() => {});
  const bild = async () => fileOf(N.p); const da = await waitFor(async () => !!(await bild()), 20000); const alt = await fileOf(A.p), neu = await bild(); const st = await N.p.evaluate(async (u) => (await fetch(u)).status, neu || '/api/files/x');
  ok('it is read into the empty workshop of another account, with the photo as a file of its own', da && /^\/api\/files\/[a-f0-9]{32}$/.test(neu) && neu !== alt && st === 200, JSON.stringify([da, neu !== alt, st]));
  ok('reading a backup: no page errors, no browser dialog', N.errs.length === 0 && N.dialogs.length === 0, N.errs.join(' | ').slice(0, 300)); await api(N.p, '/auth/delete', { password: pw }); await N.p.context().close();
}
const dialogsBefore = A.dialogs.length; const still = async () => (await api(A.p, '/workshops')).j?.workshops?.some((w) => w.id === W);
await closeSheet(A.p); await openWs(A.p); await toWorkshop(A.p, wname); await waitFor(async () => (await openName(A.p)) === wname);
await A.p.locator('.sheet button', { hasText: 'Werkstatt löschen …' }).click();
const frage = A.p.locator('.sheet .ws-frage'); const yes = frage.locator('button', { hasText: /^Werkstatt löschen$/ });
await yes.click(); await A.p.waitForTimeout(800); // without the name: nothing happens but the sentence
const kept = (await frage.locator('[role="alert"]', { hasText: 'Der Name stimmt nicht überein.' }).count()) === 1 && await still();
await frage.locator('input').first().fill(wname); await yes.click(); const leer = (await frage.locator('[role="alert"]', { hasText: 'Das Passwort fehlt noch.' }).count()) === 1;
await frage.locator('input[type="password"]').fill('falsch-falsch'); await yes.click(); const falsch = await waitFor(async () => (await A.p.locator('.sheet .ws-meldung', { hasText: 'Das Passwort stimmt nicht.' }).count()) === 1) && await still();
await frage.locator('input[type="password"]').fill(pw); await yes.click();
ok('deleting a workshop is asked in the sheet and wants its name and the password', kept && leer && falsch && await waitFor(async () => !(await still())) && A.dialogs.length === dialogsBefore, JSON.stringify([kept, leer, falsch, A.dialogs.slice(dialogsBefore)]));
// An invitation whose mail never came: the sheet "Werkstatt" shows what waits for the signed-in address, and taking it opens the workshop.
{
  const zwei = `Zweite ${tag}`; const Z = (await api(A.p, '/workshops', { name: zwei })).j?.id; await api(A.p, `/workshops/${Z}/invites`, { email: mailB, role: 'reader' });
  await closeSheet(B.p); await openWs(B.p); const feld = B.p.locator('.sheet .field', { hasText: 'Einladung an dich' }); const da = await waitFor(async () => (await feld.count()) === 1); const text = (await feld.textContent({ timeout: 1000 }).catch(() => '')) ?? '';
  await feld.locator('button', { hasText: /^Annehmen$/ }).click({ timeout: 3000 }).catch(() => {}); const drin = await waitFor(async () => (await openName(B.p)) === zwei && (await feld.count()) === 0);
  ok('an invitation waits in the sheet "Werkstatt" as well: who invites, as what, and accepting opens the workshop', da && text.includes(zwei) && text.includes('von werkbank-test2') && text.includes('als Leser') && drin, JSON.stringify([da, text, await openName(B.p)]));
  await api(A.p, `/workshops/${Z}/delete`, { name: zwei, password: pw });
}
// cleanup (should the sheet not have done it)
await api(A.p, `/workshops/${W}/delete`, { name: wname, password: pw });
ok('no page errors', A.errs.length + B.errs.length === 0, [...A.errs, ...B.errs].join(' | ').slice(0, 300));
console.log(`${out.filter(Boolean).length}/${out.length} passed`); await b.close();
if (!out.every(Boolean)) process.exitCode = 1; // a failed check fails the run (ws-lokal.sh and the checks at every push look at it)
