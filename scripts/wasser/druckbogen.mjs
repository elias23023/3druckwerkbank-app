// WASSER_APP=<address of a build> node scripts/wasser/druckbogen.mjs [--bilder <folder>] [--nur <case>]
// The sheets of a print in the real app (example workshop), on the desk and on the phone: planning, starting, "Rolle gewechselt",
// ending early, booking when the time is up, correcting, removing, entering afterwards, the inbox. After every step the stored
// workshop is read: a sheet that looks right and books something else fails here. Rules without a browser: scripts/druckform-test.mjs.
import pw from '/opt/node-tools/node_modules/playwright/index.js';
import { wetterRoute } from './lib.mjs';
const B = process.env.WASSER_APP ?? 'http://localhost:4173', i = process.argv.indexOf('--bilder'), bilder = i > 0 ? process.argv[i + 1] : '', KEY = '3druckwerkbank:v1';
const browser = await pw.chromium.launch(); let bad = 0, n = 0;
const ok = (name, good, info = '') => { n += 1; if (!good) bad += 1; console.log(`${good ? 'OK  ' : 'FAIL'} ${name} ${good ? '' : info}`); };

async function app(handy, patch, hash = '#/druck') {
  const ctx = await browser.newContext({ viewport: handy ? { width: 390, height: 844 } : { width: 1920, height: 1080 }, isMobile: handy, hasTouch: handy, timezoneId: 'Europe/Vienna', locale: 'de-AT', serviceWorkers: 'block' });
  await wetterRoute(ctx, 'klar', Date.now()); const p = await ctx.newPage(), errors = []; p.setDefaultTimeout(8000); p.on('pageerror', (e) => errors.push(String(e)));
  await p.addInitScript(() => localStorage.setItem('3druckwerkbank:willkommen', '1')); await p.goto(`${B}/${hash}`); await p.waitForFunction((k) => !!localStorage.getItem(k), KEY); await p.waitForTimeout(800);
  // (the app writes its state when the page goes: the changed one is put back before the next page starts)
  const x = await p.evaluate(({ k, patch }) => { const j = JSON.parse(localStorage.getItem(k)); j.state.settings.motion = 'reduziert'; new Function('s', 'now', patch)(j.state, Date.now()); return JSON.stringify(j); }, { k: KEY, patch: patch ?? '' });
  await ctx.addInitScript(({ k, x }) => { if (!sessionStorage.getItem('gesetzt')) { localStorage.setItem(k, x); sessionStorage.setItem('gesetzt', '1'); } }, { k: KEY, x }); await p.reload(); await p.locator(handy ? '.m-tabs' : '.dock').waitFor(); await p.waitForTimeout(700);
  const T = (name) => p.locator('.sheet:not(.wa-geht)').getByRole('button', { name }).first();
  return { p, errors, T, tipp: async (name) => { await T(name).click(); await p.waitForTimeout(350); }, stand: async () => { await p.waitForTimeout(400); return JSON.parse(await p.evaluate((k) => localStorage.getItem(k), KEY)).state; }, sieht: (t) => p.locator('.sheet:not(.wa-geht)', { hasText: t }).count().then((c) => c > 0), zu: async () => p.locator('.sheet:not(.wa-geht)').count().then((c) => c === 0),
    suche: async (t) => { await p.keyboard.press('Control+k'); await p.locator('.cmd').waitFor(); await p.keyboard.type(t); await p.locator('.cmd__item', { hasText: t }).first().click(); await p.locator('.sheet').waitFor(); await p.waitForTimeout(500); },
    gramm: (k, g) => p.locator('.sheet .druckrolle__menge input').nth(k).fill(String(g)), feld: (ph, t) => p.locator('.sheet').getByPlaceholder(ph).fill(t), bild: (name) => (bilder ? p.screenshot({ path: `${bilder}/${handy ? 'handy' : 'tisch'}-${name}.png` }) : undefined), ende: () => ctx.close() };
}
const nur = process.argv.includes('--nur') ? process.argv[process.argv.indexOf('--nur') + 1] : '';
const fall = async (name, handy, patch, run) => { if (nur && name !== nur) return; const wo = handy ? 'Handy' : 'Tisch', a = await app(handy, patch); try { await run(a, (t, g, i) => ok(`${wo}, ${name}: ${t}`, g, i)); ok(`${wo}, ${name}: ohne Fehler`, !a.errors.length, a.errors[0]); } catch (e) { ok(`${wo}, ${name}`, false, String(e).split('\n')[0]); await a.bild(`fehler-${name}`); } await a.ende(); };
const druck = (s, id) => s.prints.find((x) => x.id === id), rolle = (s, id) => s.spools.find((x) => x.id === id);
const FREI = "s.prints = s.prints.filter((x) => x.status !== 'läuft' && x.status !== 'wartend'); s.devices.forEach((d) => { if (d.kind === 'drucker') d.status = 'bereit'; });", UM = "const p = s.prints.find((x) => x.id === 'pr-1'); p.startedAt = new Date(now - (p.estimatedMinutes + 20) * 60000).toISOString(); p.resultDue = true;";

for (const handy of [false, true]) {
  await fall('planen', handy, FREI, async (a, ja) => {
    await a.suche('Druck planen'); await a.bild('planen'); ja('der Knopf nennt, was fehlt', await a.sieht('Schreib, was du druckst') && await a.T('In die Reihe legen').isDisabled());
    await a.feld('z. B. Haken für die Küche', 'Vase'); ja('keine Gramm und keine Dauer erfunden', await a.p.locator('.sheet .druckrolle__menge input').first().inputValue() === '' && await a.p.getByPlaceholder('z. B. 3 h 24').inputValue() === '');
    await a.tipp(/PLA Mat Bronze/); await a.gramm(0, 30); await a.feld('z. B. 3 h 24', '1:20'); await a.tipp('weitere Farbe'); await a.tipp(/PLA Weiß/); await a.gramm(1, 12); await a.bild('zwei-farben'); await a.tipp('In die Reihe legen');
    const s = await a.stand(), x = s.prints.find((y) => y.name === 'Vase'); ja('steht mit zwei Rollen ohne Projekt in der Reihe', x?.status === 'wartend' && !x.projectId && x.gramsPlanned === 42 && x.parts?.length === 2 && x.estimatedMinutes === 80, JSON.stringify(x)); ja('beide Rollen sind vorgemerkt', x && rolle(s, x.parts[0].spoolId).reservedGrams >= 30 && rolle(s, x.parts[1].spoolId).reservedGrams >= 12);
    await a.suche('Vase'); await a.tipp('Start eintragen'); ja('„Start eintragen“ startet mit einem Tipp', (await a.stand()).prints.find((y) => y.name === 'Vase').status === 'läuft' && await a.zu());
  });
  await fall('gleich starten', handy, FREI, async (a, ja) => {
    await a.suche('Druck planen'); await a.p.locator('.sheet select').first().selectOption({ index: 1 }); await a.p.waitForTimeout(300); ja('ein Projekt bringt Name und Rolle mit', (await a.p.locator('.sheet input.input').first().inputValue()) !== '' && !(await a.sieht('Schreib, was du druckst')));
    await a.p.locator('.sheet select').first().selectOption(''); await a.feld('z. B. Haken für die Küche', 'Haken'); if (!(await a.T('ohne Rolle').count())) await a.p.locator('.sheet .druckrolle__rolle--wahl').first().click(); await a.tipp('ohne Rolle'); await a.gramm(0, 5); await a.feld('z. B. 3 h 24', '45'); await a.tipp('Gleich starten'); await a.p.locator('.sheet__foot .btn--primary').click();
    const x = (await a.stand()).prints.find((y) => y.name === 'Haken'); ja('läuft sofort, ohne Rolle', x?.status === 'läuft' && !x.spoolId && x.estimatedMinutes === 45, JSON.stringify(x));
  });
  await fall('nachtragen', handy, '', async (a, ja) => {
    await a.suche('Druck nachtragen'); ja('„War schon fertig“ ist gewählt', await a.p.locator('.sheet .druck-weg button.on').textContent() === 'War schon fertig');
    const vorher = (await a.stand()).spools.find((x) => /Bronze/.test(x.label)); await a.feld('z. B. Haken für die Küche', 'Gestern'); await a.tipp(/PLA Mat Bronze/); await a.gramm(0, 40); await a.feld('z. B. 3 h 24', '2h'); await a.tipp('Fehldruck'); await a.tipp('Haftung'); await a.bild('nachtragen'); ja('sagt vorher, was sich ändert', await a.sieht('40 g weniger')); await a.tipp('Druck eintragen');
    const s = await a.stand(), x = s.prints.find((y) => y.name === 'Gestern'); ja('ist gebucht und abgezogen', x?.status === 'fertig' && x.result === 'fehldruck' && x.reasons?.[0] === 'haftung' && rolle(s, vorher.id).remainingGrams === vorher.remainingGrams - 40, JSON.stringify(x));
  });
  await fall('läuft', handy, '', async (a, ja) => {
    await a.suche('Bewässerungsclip ×12'); await a.bild('laeuft'); ja('zeigt zuerst Stand und Ende', await a.sieht(/noch \d/) && await a.sieht(/fertig (heute|morgen)/) && await a.p.locator('.sheet .druckkopf__uhr').count() === 1); ja('buchen ist hier nicht offen', !(await a.T('Fehldruck').count()));
    await a.tipp('Rolle gewechselt'); await a.gramm(0, 50); await a.tipp(/PETG Grün/); await a.bild('wechsel'); await a.tipp('Wechsel eintragen'); let x = druck(await a.stand(), 'pr-1'); ja('der Wechsel teilt die Menge', x.parts?.length === 2 && x.parts[0].grams === 50 && x.parts[1].grams === 70, JSON.stringify(x.parts));
    await a.tipp('Start oder Dauer ändern'); await a.feld('z. B. 3 h 24', '4h'); await a.tipp('Speichern'); ja('die Dauer lässt sich richtigstellen', druck(await a.stand(), 'pr-1').estimatedMinutes === 240);
    await a.T(/^Vorzeitig beenden/).press('Enter'); await a.p.waitForTimeout(350); ja('mit der Tastatur steht der Fokus danach in der Auswahl, nicht am Seitenanfang', await a.p.evaluate(() => !!document.activeElement?.closest('.sheet .ergebniswahl')), await a.p.evaluate(() => document.activeElement?.outerHTML.slice(0, 120))); await a.tipp('Abgebrochen'); await a.gramm(0, 48); await a.gramm(1, 3); await a.bild('abbruch'); await a.tipp('Abbruch buchen'); const s = await a.stand(); x = druck(s, 'pr-1'); ja('der Abbruch bucht je Rolle', x.status === 'abgebrochen' && x.parts[0].used === 48 && x.parts[1].used === 3 && await a.zu(), JSON.stringify(x.parts));
  });
  await fall('kurz gelaufen', handy, "const p = s.prints.find((x) => x.id === 'pr-1'); p.startedAt = new Date(now - 60000).toISOString(); p.estimatedMinutes = 300;", async (a, ja) => {
    await a.suche('Bewässerungsclip ×12'); await a.tipp(/^Vorzeitig beenden/); await a.tipp('Erfolg'); await a.bild('kurz'); ja('fragt nach der Druckzeit, wenn sie nicht passt', await a.sieht('Wie lange hat er gedruckt?')); await a.tipp('Zurück'); ja('„Zurück“ bucht nichts', druck(await a.stand(), 'pr-1').status === 'läuft' && await a.T(/^Vorzeitig beenden/).count() === 1);
  });
  await fall('Zeit um', handy, UM, async (a, ja) => {
    await a.suche('Bewässerungsclip ×12'); await a.bild('zeit-um'); ja('die vier Ergebnisse stehen offen, keines ist gewählt', await a.p.locator('.sheet .ergebniswahl__knoepfe button').count() === 4 && await a.p.locator('.sheet .ergebniswahl__knoepfe .pill--on').count() === 0 && await a.sieht('Ergebnis wählen'));
    await a.tipp('Erfolg'); await a.gramm(0, 111); await a.tipp('Erfolg buchen'); const x = druck(await a.stand(), 'pr-1'); ja('gebucht mit den Gramm', x.result === 'erfolg' && x.gramsUsed === 111, JSON.stringify(x));
  });
  await fall('Buchung', handy, '', async (a, ja) => {
    await a.suche('Sensorhalter v2 Test'); await a.bild('fertig'); const vor = (await a.stand()), alt = druck(vor, 'pr-4'); await a.tipp('Buchung ändern'); await a.gramm(0, alt.gramsUsed + 14); await a.tipp('Nacharbeit'); await a.bild('aendern'); ja('sagt, was die Rolle verliert', await a.sieht('14 g weniger')); await a.tipp('Speichern');
    let s = await a.stand(); ja('Ergebnis, Gramm und Rolle stimmen', druck(s, 'pr-4').result === 'nacharbeit' && druck(s, 'pr-4').gramsUsed === alt.gramsUsed + 14 && rolle(s, alt.spoolId).remainingGrams === rolle(vor, alt.spoolId).remainingGrams - 14);
    // (on the phone the hint with "Rückgängig" lies over the end of a short sheet for a few seconds)
    await a.p.locator('.toast').waitFor({ state: 'detached', timeout: 20_000 }).catch(() => {}); await a.tipp('Druck entfernen'); s = await a.stand(); ja('entfernt, die Rolle hat alles zurück', !druck(s, 'pr-4') && rolle(s, alt.spoolId).remainingGrams === rolle(vor, alt.spoolId).remainingGrams + alt.gramsUsed);
    await a.p.locator('.toast button', { hasText: 'Rückgängig' }).click(); ja('„Rückgängig“ holt ihn zurück', !!druck(await a.stand(), 'pr-4'));
  });
  await fall('Eingang', handy, '', async (a, ja) => {
    await a.suche('Kabelclip_v2'); await a.bild('eingang'); ja('fragt, wohin er gehört', await a.sieht('Wohin gehört er?') && await a.T('Neues Projekt').count() === 1 && await a.T('Ignorieren').count() === 1); await a.p.locator('.sheet .druck-eingang select').selectOption({ index: 1 }); ja('die Wahl allein ordnet nichts zu', !druck(await a.stand(), 'pr-7').projectId); await a.tipp('Zuordnen'); const x = druck(await a.stand(), 'pr-7'); ja('ist zugeordnet, die Frage ist weg', !!x.projectId && !x.imported && !(await a.sieht('Wohin gehört er?')));
  });
  await fall('Start im Projekt', handy, "s.prints = s.prints.filter((x) => x.status !== 'läuft'); s.devices.forEach((d) => { if (d.kind === 'drucker') { d.status = 'bereit'; d.maintenance = []; } }); s.tasks = [];", async (a, ja) => {
    await a.p.evaluate(() => { location.hash = '#/projekte/p-sensorhalter'; }); await a.p.waitForTimeout(1500); await a.p.locator('button', { hasText: 'Start eintragen' }).filter({ visible: true }).first().click(); const s = await a.stand();
    ja('ein Tipp startet, kein Bogen geht auf', druck(s, 'pr-2').status === 'läuft' && await a.zu(), druck(s, 'pr-2').status); await a.p.locator('.toast button', { hasText: 'Rückgängig' }).click(); ja('„Rückgängig“ stellt ihn zurück', druck(await a.stand(), 'pr-2').status === 'wartend');
  });
  await fall('nochmal', handy, "const p = s.prints.find((x) => x.id === 'pr-5'); p.reasons = ['haftung']; s.spools.find((x) => x.id === p.spoolId).remainingGrams = 12;", async (a, ja) => {
    await a.suche('Sensorhalter v1 Test'); ja('zeigt den Grund', await a.sieht('Haftung')); await a.tipp('Nochmal drucken'); await a.bild('nochmal'); ja('nennt den Grund von damals', await a.sieht('Beim letzten Mal') && await a.sieht('Haftung')); ja('sagt, dass die Rolle nicht reicht', await a.p.locator('.sheet .druck-hinweis').count() > 0);
  });
  // twelve spools: the choice shows whole rows and a button for the rest, it does not roll inside the rolling sheet
  await fall('viele Rollen', handy, "for (let i = 0; i < 12; i += 1) s.spools.push({ ...s.spools[0], id: `x${i}`, label: `PLA Zusatz ${i}`, amsSlot: undefined, reservedGrams: 0, remainingGrams: 500 });", async (a, ja) => {
    await a.suche('Druck planen'); const l = a.p.locator('.sheet .druckrollen').first(), zahl = () => l.locator('button').count(); const erst = await zahl();
    ja('nichts rollt in der Auswahl', await l.evaluate((e) => [e, ...e.querySelectorAll('*')].every((x) => !/auto|scroll/.test(getComputedStyle(x).overflowY)))); await a.bild('viele-rollen'); await a.tipp(/^alle \d+ Rollen zeigen/i); ja('alle Rollen lassen sich zeigen', await zahl() > erst, `${erst} -> ${await zahl()}`);
  });
  await fall('ohne Drucker', handy, 's.devices = []; s.prints = [];', async (a, ja) => { await a.suche('Druck planen'); ja('führt zum Drucker', await a.T('Drucker anlegen').count() === 1); });
}
await browser.close(); console.log(`${n - bad} von ${n} Prüfungen bestanden`); process.exit(bad ? 1 : 0);
