// WASSER_APP=<address of a build> node scripts/wasser/handgriffe.mjs [--bilder <folder>] [--nur <case>]
// What the hands do in the real app (example workshop): a second Enter or tap after a booking, the arrow keys in a dropdown that
// saves at once, the keyboard after a tick, moving a print in the plan, the commands of the search that open a place.
// After every step the stored workshop is read. Rules without a browser: doppeltipp-, sofortwahl-, reihe-, suche-test.mjs.
import { APP as B, pw, wetterRoute } from './lib.mjs';
const i = process.argv.indexOf('--bilder'), bilder = i > 0 ? process.argv[i + 1] : '', nur = process.argv.includes('--nur') ? process.argv[process.argv.indexOf('--nur') + 1] : '', KEY = '3druckwerkbank:v1', J = JSON.stringify;
const browser = await pw.chromium.launch(); let bad = 0, n = 0;
const ok = (name, good, info = '') => { n += 1; if (!good) bad += 1; console.log(`${good ? 'OK  ' : 'FAIL'} ${name} ${good ? '' : typeof info === 'string' ? info : J(info)}`); };

async function app(handy, patch, hash) {
  const ctx = await browser.newContext({ viewport: handy ? { width: 390, height: 844 } : { width: 1920, height: 1080 }, isMobile: handy, hasTouch: handy, timezoneId: 'Europe/Vienna', locale: 'de-AT', serviceWorkers: 'block' });
  await wetterRoute(ctx, 'klar', Date.now()); const p = await ctx.newPage(), errors = []; p.setDefaultTimeout(8000); p.on('pageerror', (e) => errors.push(String(e)));
  await p.addInitScript(() => localStorage.setItem('3druckwerkbank:willkommen', '1')); await p.goto(`${B}/${hash}`); await p.waitForFunction((k) => !!localStorage.getItem(k), KEY); await p.waitForTimeout(800);
  const x = await p.evaluate(({ k, patch }) => { const j = JSON.parse(localStorage.getItem(k)); j.state.settings.motion = 'reduziert'; new Function('s', 'now', patch)(j.state, Date.now()); return JSON.stringify(j); }, { k: KEY, patch });
  await ctx.addInitScript(({ k, x }) => { if (!sessionStorage.getItem('gesetzt')) { localStorage.setItem(k, x); sessionStorage.setItem('gesetzt', '1'); } }, { k: KEY, x }); await p.reload(); await p.locator(handy ? '.m-tabs' : '.dock').waitFor(); await p.waitForTimeout(700);
  return { p, errors, T: (name) => p.locator('.sheet:not(.wa-geht)').getByRole('button', { name }).first(), stand: async () => { await p.waitForTimeout(500); return JSON.parse(await p.evaluate((k) => localStorage.getItem(k), KEY)).state; },
    fokus: () => p.evaluate(() => { const a = document.activeElement; return !a || a === document.body ? '' : (a.getAttribute('aria-label') || a.textContent || a.tagName).trim().slice(0, 80); }), bild: (name) => (bilder ? p.screenshot({ path: `${bilder}/${handy ? 'handy' : 'tisch'}-${name}.png` }) : undefined), ende: () => ctx.close() };
}
const fall = async (name, handy, hash, patch, run) => { if (nur && name !== nur) return; const wo = handy ? 'Handy' : 'Tisch', a = await app(handy, patch, hash); try { await run(a, (t, g, i) => ok(`${wo}, ${name}: ${t}`, g, i)); ok(`${wo}, ${name}: ohne Fehler`, !a.errors.length, a.errors[0]); } catch (e) { ok(`${wo}, ${name}`, false, String(e).split('\n')[0]); await a.bild(`fehler-${name}`); } await a.ende(); };
const UM = "const p = s.prints.find((x) => x.id === 'pr-1'); p.startedAt = new Date(now - (p.estimatedMinutes + 20) * 60000).toISOString(); p.resultDue = true; s.prints.filter((x) => x.status === 'wartend').forEach((x) => { x.printerId = 'd-x1c'; x.waitReason = undefined; }); s.tasks = s.tasks.filter((t) => t.kind !== 'trocknung');";
const laeuft = (s) => s.prints.filter((x) => x.status === 'läuft').map((x) => x.id).join();

await fall('doppelt Enter', false, '#/druck', UM, async (a, ja) => {
  await a.p.getByRole('button', { name: 'Ergebnis buchen' }).first().focus(); await a.p.keyboard.press('Enter'); await a.p.locator('.sheet').waitFor(); await a.p.waitForTimeout(500);
  await a.p.locator('.sheet').getByRole('button', { name: 'Fehldruck', exact: true }).first().click(); await a.p.waitForTimeout(300); await a.T(/^Fehldruck buchen/).focus(); await a.p.keyboard.press('Enter'); await a.p.waitForTimeout(140); await a.p.keyboard.press('Enter');
  let s = await a.stand(); ja('der zweite Druck auf Enter startet keinen Druck', s.prints.find((x) => x.id === 'pr-1').result === 'fehldruck' && laeuft(s) === '' && await a.p.locator('.sheet:not(.wa-geht)').count() === 0, [laeuft(s), await a.fokus()]);
  await a.p.waitForTimeout(500); const wo = await a.fokus(); await a.p.keyboard.press('Enter'); s = await a.stand(); ja('danach gilt die Taste wieder', wo === '' || laeuft(s) !== '' || await a.p.locator('.sheet').count() > 0, wo);
});
await fall('doppelt getippt', true, '#/heute', UM, async (a, ja) => {
  await a.p.getByRole('button', { name: 'Ergebnis buchen' }).first().tap(); await a.p.locator('.sheet').waitFor(); await a.p.waitForTimeout(500); await a.p.locator('.sheet').getByRole('button', { name: 'Erfolg', exact: true }).first().tap(); await a.p.waitForTimeout(300);
  const b = await a.T(/buchen$/).boundingBox(), x = b.x + b.width / 2, y = b.y + b.height / 2; await a.p.touchscreen.tap(x, y); await a.p.waitForTimeout(120); await a.p.touchscreen.tap(x, y);
  const s = await a.stand(); ja('der zweite Tipp trifft nicht, was darunter liegt', s.prints.find((q) => q.id === 'pr-1').result === 'erfolg' && /#\/heute/.test(a.p.url()) && await a.p.locator('.sheet:not(.wa-geht)').count() === 0, a.p.url());
});
await fall('Pfeiltasten', false, '#/projekte/p-sensorhalter', '', async (a, ja) => {
  const feld = a.p.locator('select[aria-label*="tation"]').first(), zeilen = (s) => s.projects.find((p) => p.id === 'p-sensorhalter').history.filter((h) => /^Station/.test(h.title)).length, vor = await a.stand(); await feld.focus();
  await a.p.keyboard.press('ArrowUp'); await a.p.keyboard.press('ArrowUp'); let s = await a.stand(); ja('unterwegs ist nichts gespeichert', s.projects.find((p) => p.id === 'p-sensorhalter').stage === 'Druck' && zeilen(s) === zeilen(vor));
  await a.p.keyboard.press('Enter'); s = await a.stand(); ja('Enter speichert die eine Station, mit einer Zeile', s.projects.find((p) => p.id === 'p-sensorhalter').stage === 'Planung' && zeilen(s) === zeilen(vor) + 1, [s.projects.find((p) => p.id === 'p-sensorhalter').stage, zeilen(s) - zeilen(vor)]);
  await a.bild('station'); const zurueck = a.p.getByRole('button', { name: 'Rückgängig' }).first(); ja('und lässt sich zurücknehmen', await zurueck.count() === 1); await zurueck.click(); s = await a.stand(); ja('zurück auf „Druck“', s.projects.find((p) => p.id === 'p-sensorhalter').stage === 'Druck' && zeilen(s) === zeilen(vor));
  await feld.selectOption('Abgeschlossen'); await a.p.locator('.sheet').waitFor(); s = await a.stand(); await a.bild('abschliessen'); ja('„Abgeschlossen“ fragt wie der Abschluss und schließt nicht still', /bschließen/.test(await a.p.locator('.sheet').innerText()) && s.projects.find((p) => p.id === 'p-sensorhalter').stage === 'Druck');
});
for (const handy of [false, true]) await fall('abhaken', handy, '#/heute', '', async (a, ja) => {
  const haken = a.p.locator('[data-gehen] .check:not(:disabled)'), vorher = await haken.count(), erledigt = (s) => s.tasks.filter((t) => t.done).map((t) => t.id), vor = erledigt(await a.stand()); await haken.first().focus(); await a.p.keyboard.press('Enter'); await a.p.waitForTimeout(1500); const s = await a.stand(), neu = s.tasks.filter((t) => t.done && !vor.includes(t.id));
  ja('der Fokus geht zur nächsten Zeile, nicht an den Seitenanfang', vorher > 1 && await a.fokus() !== '', [vorher, await a.fokus()]); const hinweis = (await a.p.locator('.toast, .hinweisband, [role="status"]').allInnerTexts()).join(' | '); ja('der Hinweis nennt die Aufgabe', neu.length !== 1 || hinweis.includes(neu[0].title.slice(0, 20)), [neu.map((t) => t.title), hinweis]); await a.bild('abgehakt');
});
for (const handy of [false, true]) await fall('Reihe', handy, '#/druck', "s.prints.filter((x) => x.status === 'wartend').forEach((x) => { x.waitReason = undefined; }); s.prints.push({ ...s.prints.find((x) => x.id === 'pr-2'), id: 'pr-22', name: 'Zweiter für den X1C', spoolId: 's-pla-bronze', queueOrder: 3 });", async (a, ja) => {
  const zeiten = await a.p.locator('.dp-job .dp-when, .dp-job [data-uhr]').allInnerTexts(); const reihe = async () => (await a.p.locator('.dp-job .dp-was').allInnerTexts());
  const vor = await reihe(), zeile = a.p.locator('.dp-job', { hasText: 'Zweiter für den X1C' }).first(); if (!(await zeile.locator('[data-dir="-1"]').count())) await zeile.locator('.dp-row button[aria-expanded]').click(); await a.p.waitForTimeout(200); await zeile.locator('[data-dir="-1"]').focus(); await a.p.keyboard.press('Enter');
  const s = await a.stand(), o = (id) => s.prints.find((x) => x.id === id).queueOrder, nach = await reihe(); ja('ein Schritt nach vorne wirkt auf dem eigenen Drucker, auch an einem fremden vorbei', o('pr-22') < o('pr-2'), [vor, nach, zeiten]); ja('die Zeilen stehen danach in der neuen Folge', nach.indexOf('Zweiter für den X1C') < nach.findIndex((x) => /Sensorhalter v3/.test(x)), nach); ja('der Fokus bleibt bei der Zeile', await a.p.evaluate(() => !!document.activeElement?.closest('.dp-job')?.textContent?.includes('Zweiter für den X1C')), await a.fokus()); await a.bild('reihe');
});
await fall('gleiche Zahl', false, '#/druck', '', async (a, ja) => {
  const ams = (await a.p.locator('.amsf__name', { hasText: 'Indigo' }).first().locator('> span').innerText()).trim(); await a.bild('ams'); await a.p.evaluate(() => { location.hash = '#/material'; }); const rolle = a.p.locator('.regal__rolle', { hasText: 'Indigo' }).first(); await rolle.waitFor(); await a.p.waitForTimeout(900);
  const regal = (await rolle.locator('.regal__rest').innerText()).trim(); ja('Regal und AMS nennen für eine Rolle dasselbe, und dass es der freie Rest ist', ams === regal && / g frei$/.test(regal), [ams, regal]); await a.bild('regal');
});
await fall('Status mit Pfeiltasten', false, '#/projekte/p-sensorhalter', '', async (a, ja) => {
  await a.p.keyboard.press('Control+k'); await a.p.locator('.cmd').waitFor(); await a.p.keyboard.type('werkzeuge verwalten'); await a.p.waitForTimeout(400); await a.p.keyboard.press('Enter'); await a.p.waitForTimeout(900); const reiter = a.p.locator('.sheet').getByRole('button', { name: /^Werkzeuge \(/ }).or(a.p.locator('.sheet').getByRole('tab', { name: /^Werkzeuge \(/ })).first(); if (await reiter.count()) await reiter.click(); await a.p.waitForTimeout(400);
  const feld = a.p.locator('.sheet select[aria-label^="Status "]').first(), stande = (s) => s.devices.filter((d) => d.kind === 'werkzeug').map((d) => d.status).join(), vor = stande(await a.stand()); await feld.focus(); await a.p.keyboard.press('ArrowDown'); await a.p.keyboard.press('ArrowDown'); ja('unterwegs bleibt das Werkzeug, was es war', stande(await a.stand()) === vor, vor);
  const steht = await feld.inputValue(); await a.p.keyboard.press('Enter'); const s = await a.stand(); ja('Enter setzt, was dasteht, und der Bogen bleibt offen', stande(s) !== vor && stande(s).includes(steht) && await a.p.locator('.sheet:not(.wa-geht)').count() === 1, [vor, stande(s), steht]);
});
for (const handy of [false, true]) await fall('Suche', handy, '#/heute', '', async (a, ja) => {
  const frag = async (t) => { await a.p.keyboard.press('Control+k'); await a.p.locator('.cmd').waitFor(); await a.p.keyboard.type(t); await a.p.waitForTimeout(400); await a.p.keyboard.press('Enter'); await a.p.waitForTimeout(1300); };
  await frag('druck korrigieren'); ja('„druck korrigieren“ öffnet die Historie', /#\/druck/.test(a.p.url()) && await a.p.locator('.dp-history').count() > 0, a.p.url()); await a.bild('historie');
  await frag('rolle einlegen'); ja('„rolle einlegen“ öffnet die Slots', /Was liegt in den Slots/.test(await a.p.locator('.sheet').innerText())); await a.bild('slots'); await a.p.keyboard.press('Escape'); await a.p.waitForTimeout(500);
  await frag('person einladen'); ja('„person einladen“ sagt in der Beispiel-Werkstatt, wo es geht', /Gemeinsame Werkstätten/.test(await a.p.locator('.sheet').innerText())); await a.bild('einladen');
});
await browser.close(); console.log(`${n - bad} von ${n} Prüfungen bestanden`); process.exit(bad ? 1 : 0);
