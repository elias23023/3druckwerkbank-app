// node scripts/druckbuchung-test.mjs   what a print moves on spools and printers (src/lib/druckbuchung.ts), and the store actions on
// it: several spools, "Rolle gewechselt", a corrected and a removed booking, a print entered afterwards, refusals, "Rückgängig", the
// step of the project. In-memory workshop: no browser, no account, no network.
import { createServer } from 'vite';
process.env.TZ = 'Europe/Vienna';
let bad = 0; const J = (x) => JSON.stringify(x), H = 3_600_000, iso = (t) => new Date(t).toISOString(), near = (a, b, eps = 0.02) => Math.abs(a - b) < eps;
const ok = (name, good, info = '') => { if (!good) bad += 1; console.log(`${good ? 'OK  ' : 'FAIL'} ${name} ${good ? '' : info}`); };
const { anteil, buche, druckMinuten, ergebnisVon, korrigiert, mitWechsel, nachgetragen, vorschau, vorschauSaetze, wechselVorschlag } = await import('../src/lib/druckbuchung.ts');
const { mitTeilen, teileVon } = await import('../src/lib/druckteile.ts');
const T = Date.parse('2026-12-28T10:00:00Z'), S = (id, rest, x = {}) => ({ id, label: id, remainingGrams: rest, reservedGrams: 0, ...x }), D = (id, x = {}) => ({ id, name: id, status: 'bereit', hoursTotal: 10, ...x });

// ---- pure ----
{ const p = { id: 'x', status: 'läuft', printerId: 'a', startedAt: iso(T), estimatedMinutes: 100, spoolId: 'r', gramsPlanned: 100 }, half = T + 50 * 60_000;
  ok('the old spool had 30 g for 100 g: that is why it is changed', J(wechselVorschlag(p, 'r', [S('r', 30)], half)) === '{"genutzt":30,"rest":70}');
  ok('it had enough: the share of the time', J(wechselVorschlag(p, 'r', [S('r', 900)], half)) === '{"genutzt":50,"rest":50}');
  const w = mitWechsel(p, 'r', 'n', 30, half), t = teileVon(w);
  ok('changed: the old part keeps what it gave, the rest comes from the new one, the sum stays', w.gramsPlanned === 100 && J(t.map((x) => [x.spoolId, x.grams, !!x.until, !!x.since])) === '[["r",30,true,false],["n",70,false,true]]', J(w));
  ok('the new part starts to be used at the change', near(anteil(p, t[1], half), 0) && near(anteil(p, t[1], half + 25 * 60_000), 0.5));
  ok('nothing had come from the old one: the wrong spool was entered', J(teileVon(mitWechsel(p, 'r', 'n', 0, half)).map((x) => [x.spoolId, x.grams])) === '[["n",100]]' && mitWechsel(p, 'r', 'n', 0, half).parts === undefined); }
{ const lager = { spools: [S('r', 10), S('n', 500)], devices: [D('a', { status: 'druckt' })] }, vor = { id: 'x', status: 'läuft', printerId: 'a', startedAt: iso(T), estimatedMinutes: 60, ...mitTeilen([{ spoolId: 'r', grams: 40 }, { spoolId: 'n', grams: 20 }]) };
  lager.spools[0].reservedGrams = 40; lager.spools[1].reservedGrams = 20;
  const nach = { ...vor, status: 'fertig', result: 'erfolg', booked: true, finishedAt: iso(T + H), takenAt: iso(T + H), ...mitTeilen([{ spoolId: 'r', grams: 40, used: 40 }, { spoolId: 'n', grams: 20, used: 21 }], true) }, b = buche(vor, nach, lager, iso(T + H));
  ok('booked: each spool gives its own, the reservation goes, the hours come', b.spools[0].remainingGrams === 0 && b.spools[1].remainingGrams === 479 && b.spools.every((s) => s.reservedGrams === 0) && b.devices[0].hoursTotal === 11 && b.devices[0].status === 'bereit', J(b));
  ok('what the spool never had is noted, so that taking it back brings 10 g and not 40', b.print.parts[0].over === 30 && buche(b.print, undefined, b, 'z').spools[0].remainingGrams === 10, J(b.print));
  const zu = buche(b.print, undefined, b, 'z'); ok('removed: spools and hours as before the print', J(zu.spools.map((s) => s.remainingGrams)) === '[10,500]' && zu.devices[0].hoursTotal === 10);
  const danach = { ...b, spools: b.spools.map((s) => (s.id === 'n' ? { ...s, remainingGrams: 300, weighedAt: iso(T + 2 * H) } : s)), devices: b.devices.map((d) => ({ ...d, hoursTotal: 50, hoursSetAt: iso(T + 2 * H) })) };
  const k = korrigiert(b.print, { parts: [{ spoolId: 'r', grams: 5 }, { spoolId: 'n', grams: 60 }], minutes: 120 }), v = vorschau(b.print, k, danach), worte = vorschauSaetze(v, danach.spools, danach.devices, { grams: (n) => `${n} g`, dauer: (m) => `${Math.round(m)} min` });
  ok('weighed or typed in after the print: that stays, and it is said', J(worte) === J(['r: 5 g zurück', 'n bleibt, wie sie ist: Der Rest wurde danach neu eingetragen.', 'a behält seine Stunden: Sie wurden danach neu eingetragen.']), J(worte));
  ok('a correction keeps the time of the booking, and nothing else is touched', k.takenAt === b.print.takenAt && k.booked && druckMinuten(k) === 120 && k.finishedAt === b.print.finishedAt && ergebnisVon(k) === 'erfolg', J(k));
  ok('two people have started one each on this printer: it goes on printing', buche(vor, nach, { ...lager, prints: [vor, { id: 'y', status: 'läuft', printerId: 'a' }] }, 'z').devices[0].status === 'druckt'); }
{ const n = nachgetragen({ name: ' Haken ', kind: 'final', printerId: 'a', parts: [{ spoolId: 'r', grams: 20 }], minutes: 90, endedAt: iso(T), result: 'erfolg' }, 'n1');
  ok('entered afterwards: over, booked, with its own start and end', n.name === 'Haken' && n.booked && n.startedAt === iso(T - 1.5 * H) && n.finishedAt === iso(T) && n.takenAt === iso(T) && n.gramsUsed === 20, J(n));
  ok('a spool weighed since then has seen those grams already', buche(undefined, n, { spools: [S('r', 100, { weighedAt: iso(T + H) })], devices: [D('a')] }, 'z', n.finishedAt).spools[0].remainingGrams === 100);
  ok('one weighed before it has not', buche(undefined, n, { spools: [S('r', 100, { weighedAt: iso(T - H) })], devices: [D('a')] }, 'z', n.finishedAt).spools[0].remainingGrams === 80); }

// ---- every reckoning that goes by spool knows the parts ----
{ const { projektBedarf } = await import('../src/lib/bedarf.ts'), { rollenleben } = await import('../src/lib/rollenleben.ts'), { bilanz, materialVonDruck } = await import('../src/lib/buchung.ts'), { naechsterSchritt } = await import('../src/lib/naechsterSchritt.ts');
  const spools = [S('r', 400, { material: 'PLA', colorHex: '#f00', initialGrams: 1000, price: 20 }), S('n', 400, { material: 'PETG', colorHex: '#0f0', initialGrams: 1000, price: 40 })];
  const p = { id: 'x', status: 'fertig', result: 'erfolg', booked: true, kind: 'final', projectId: 'p', printerId: 'a', startedAt: iso(T), finishedAt: iso(T + H), estimatedMinutes: 60, ...mitTeilen([{ spoolId: 'r', grams: 30, used: 30 }, { spoolId: 'n', grams: 12, used: 10 }], true) };
  ok('needs: each spool of the project is served by its own part', J(projektBedarf('p', [{ id: 'p', name: 'p', stage: 'Druck', requiredSpools: [{ spoolId: 'r', grams: 100 }, { spoolId: 'n', grams: 50 }] }], spools, [p]).map((b) => [b.sp.id, b.printed, b.open])) === '[["r",30,70],["n",10,40]]');
  ok('costs: each part at the price of its spool', near(materialVonDruck(p, spools), 0.03 * 20 + 0.01 * 40, 1e-9) && near(bilanz([p], spools, [], { printerWatts: 0, pricePerKwh: 0 }).materialEur, 1, 1e-9), String(materialVonDruck(p, spools)));
  ok('the life of the second spool has the print, with its own grams', rollenleben({ id: 'n', remainingGrams: 400, reservedGrams: 0 }, [p]).summe === 10 && rollenleben({ id: 'r', remainingGrams: 400, reservedGrams: 0 }, [p]).summe === 30);
  const n = naechsterSchritt({ id: 'p', name: 'p', stage: 'Qualität', milestones: [], requiredSpools: [], progress: 50 }, [], [p]);
  ok('after a good final print the next step is to finish the project', n?.art === 'abschliessen', J(n)); }

// ---- the store ----
const vite = await createServer({ configFile: false, server: { middlewareMode: true, hmr: false, watch: null }, optimizeDeps: { noDiscovery: true }, logLevel: 'silent' });
try {
  globalThis.window = Object.assign(new EventTarget(), { matchMedia: () => ({ matches: false }) }); const memory = new Map();
  Object.defineProperty(globalThis, 'localStorage', { value: { getItem: (k) => memory.get(k) ?? null, setItem: (k, v) => memory.set(k, v), removeItem: (k) => memory.delete(k) } });
  globalThis.fetch = () => { throw new Error('no network in this test'); };
  const { useStore, normalizeState } = await vite.ssrLoadModule('/src/store.ts'), lesen = await vite.ssrLoadModule('/src/lib/lesen.ts');
  const st = () => useStore.getState(), R = (id) => st().spools.find((s) => s.id === id), G = (id) => st().devices.find((d) => d.id === id), P = (id) => st().prints.find((p) => p.id === id);
  const rolle = (id, rest, x = {}) => ({ id, label: id, material: 'PLA', brand: '', colorName: '', colorHex: '#888888', initialGrams: 1000, remainingGrams: rest, reservedGrams: 0, location: '', price: 20, ...x });
  const drucker = (id) => ({ id, name: id, model: '', kind: 'drucker', status: 'bereit', location: '', hoursTotal: 10, maintenance: [] });
  const projekt = { id: 'p', name: 'p', description: '', type: 'Sonstiges / Universal', areas: [], tags: [], priority: 2, difficulty: 2, stage: 'Druck', progress: 0, favorite: false, createdAt: iso(T), updatedAt: iso(T), island: { kind: 'bibliothek', libraryId: 'werkstatt' }, milestones: [], versions: [], files: [], notes: '', experiences: [], history: [], requiredSpools: [] };
  const frisch = () => useStore.setState({ projects: [projekt], spools: [rolle('rot', 200), rolle('blau', 500), rolle('neu', 1000), rolle('weg', 0, { emptiedAt: iso(T) })], devices: [drucker('a1'), drucker('mk4')], prints: [], tasks: [], reports: [] });
  const stand = () => J([st().spools, st().devices, st().prints, st().projects, st().tasks]);
  const bunt = (x = {}) => ({ printerId: 'a1', name: 'Bunt', kind: 'final', estimatedMinutes: 60, ...mitTeilen([{ spoolId: 'rot', grams: 30 }, { spoolId: 'blau', grams: 12 }]), ...x });

  frisch(); const leer = stand(); let a = st().planAndStart(bunt(), iso(Date.now() - 30 * 60_000));
  ok('started with two spools, half an hour ago, without a project', a.ok && P(a.id).status === 'läuft' && R('rot').reservedGrams === 30 && R('blau').reservedGrams === 12 && G('a1').status === 'druckt' && Date.now() - Date.parse(P(a.id).startedAt) > 29 * 60_000, J(a));
  ok('a second one on the same printer is refused, nothing moves', st().planAndStart(bunt()).error === 'Auf „a1“ läuft schon ein Druck.' && st().prints.length === 1);
  ok('several spools: which one?', st().switchSpool(a.id, { to: 'neu' }).error === 'Welche Rolle hast du gewechselt?');
  ok('one put away is refused', /als aufgebraucht abgelegt/.test(st().switchSpool(a.id, { from: 'rot', to: 'weg' }).error));
  let vor = stand(); a = { ...a, ...st().switchSpool(a.id, { from: 'rot', to: 'neu', grams: 10 }) };
  ok('changed: 10 g stay with the old one until the booking, 20 g are held back on the new one', a.ok && R('rot').reservedGrams === 10 && R('neu').reservedGrams === 20 && R('rot').remainingGrams === 200, J(P(a.id)));
  st().undo(); ok('"Rückgängig" of the change', stand() === vor); st().switchSpool(a.id, { from: 'rot', to: 'neu', grams: 10 });
  vor = stand(); st().finishPrint(a.id, 'fehldruck', teileVon(P(a.id)).map((x) => ({ spoolId: x.spoolId, grams: x.grams })), { reasons: ['haftung', 'x'], note: 'Bett kalt' });
  ok('booked per spool, with the reason', R('rot').remainingGrams === 190 && R('neu').remainingGrams === 980 && R('blau').remainingGrams === 488 && st().spools.every((s) => s.reservedGrams === 0) && J(P(a.id).reasons) === '["haftung"]' && P(a.id).notes === 'Bett kalt' && near(G('a1').hoursTotal, 10.5), J(P(a.id)));
  st().undo(); ok('"Rückgängig" of the booking', stand() === vor); st().finishPrint(a.id, 'fehldruck', 42, { reasons: ['haftung'] });
  vor = stand(); const c = st().correctPrint(a.id, { result: 'erfolg', parts: [{ spoolId: 'blau', grams: 42 }], minutes: 90 });
  ok('corrected: result, spool, grams and time; the difference moves', c.ok && P(a.id).result === 'erfolg' && P(a.id).reasons === undefined && P(a.id).parts === undefined && R('rot').remainingGrams === 200 && R('neu').remainingGrams === 1000 && R('blau').remainingGrams === 458 && near(G('a1').hoursTotal, 11.5), J([P(a.id), st().spools, G('a1').hoursTotal]));
  st().undo(); ok('"Rückgängig" of the correction', stand() === vor);
  ok('what cannot be is refused', st().correctPrint(a.id, { endedAt: iso(Date.now() + H) }).error === 'Das Ende liegt in der Zukunft.' && st().correctPrint(a.id, { minutes: 0 }).error === 'Wie lange hat der Druck gedauert?' && st().correctPrint('nix', {}).error === 'Diesen Druck gibt es nicht mehr.' && stand() === vor);
  st().correctPrint(a.id, { printerId: 'mk4' }); ok('another printer: its hours go with it', near(G('a1').hoursTotal, 10) && near(G('mk4').hoursTotal, 10.5));
  ok('removed: everything as before the print', st().removePrint(a.id).ok && J(st().spools.map((s) => [s.remainingGrams, s.reservedGrams])) === '[[200,0],[500,0],[1000,0],[0,0]]' && near(G('mk4').hoursTotal, 10) && !st().prints.length); ok('… and nothing else was touched', J(st().projects) === J(JSON.parse(leer)[3]));

  { frisch(); const { druckplan } = await vite.ssrLoadModule('/src/lib/druckplan.ts'), { projektverlauf } = await vite.ssrLoadModule('/src/lib/projekttagebuch.ts');
    const q = st().enqueuePrint(bunt({ projectId: 'p', ...mitTeilen([{ spoolId: 'neu', grams: 30 }, { spoolId: 'rot', grams: 260 }]) })), f = druckplan(st(), Date.now()).queue[0];
    ok('the plan: one of the two spools holds too little, the start says so', !f.ready && /auf der Rolle/.test(f.reason ?? ''), J(f));
    st().retireSpool('rot'); ok('… or was put away', druckplan(st(), Date.now()).queue[0].reason === 'Rolle aufgebraucht'); st().undo();
    st().startNextPrint('a1'); st().finishPrint(q, 'fehldruck', 100, { reasons: ['haftung'], note: 'Bett kalt' });
    const z = projektverlauf(st().projects[0], st().tasks, st().prints); ok('the diary says why, once', z.filter((x) => /Bunt/.test(x.title)).length >= 1 && z.some((x) => /Haftung/.test(J(x))) && z.filter((x) => /Fehldruck/.test(x.title)).length === 1, J(z)); }

  // the project goes along, in the same step, and back with it
  frisch(); vor = stand(); const n = st().enterPastPrint({ name: 'Deckel', kind: 'final', printerId: 'a1', projectId: 'p', parts: [{ spoolId: 'rot', grams: 20 }], minutes: 90, endedAt: iso(Date.now() - 12 * H), result: 'erfolg' }), pj = () => st().projects[0];
  ok('entered afterwards: grams, hours, the line with its own time, the station', n.ok && R('rot').remainingGrams === 180 && near(G('a1').hoursTotal, 11.5) && pj().stage === 'Qualität' && pj().history.some((h) => h.title === 'Druck erfolgreich: Deckel' && h.at === P(n.id).finishedAt), J([n, pj().stage, pj().history]));
  st().correctPrint(n.id, { result: 'fehldruck', reasons: ['leer'] }); ok('it failed after all: the station goes back, the line says so, no second one', pj().stage === 'Druck' && pj().history.filter((h) => /Deckel/.test(h.title)).length === 1 && /Fehldruck/.test(pj().history.find((h) => /Deckel/.test(h.title)).title), J([pj().stage, pj().history]));
  st().undo(); st().undo(); ok('both steps back', stand() === vor);
  ok('refusals of a print from the past', st().enterPastPrint({ name: 'x', kind: 'final', printerId: 'nix', parts: [], minutes: 1, endedAt: iso(0), result: 'erfolg' }).error === 'Diesen Drucker gibt es nicht mehr.' && st().enterPastPrint({ name: 'x', kind: 'final', printerId: 'a1', parts: [], minutes: 1, endedAt: '', result: 'erfolg' }).error === 'Wann war der Druck fertig?');

  // a deleted spool, a stored state, a reader
  frisch(); const w = st().enqueuePrint(bunt()); st().updatePrint(w, bunt({ ...mitTeilen([{ spoolId: 'rot', grams: 30 }, { spoolId: 'neu', grams: 5 }]) }));
  ok('a waiting print with other spools: the reservations move', R('blau').reservedGrams === 0 && R('neu').reservedGrams === 5 && P(w).gramsPlanned === 35);
  st().deleteSpool('neu'); ok('a deleted spool leaves its material in the print', J(teileVon(P(w)).map((x) => [x.spoolId, x.grams, x.material])) === '[["rot",30,null],[null,5,"PLA"]]', J(P(w)));
  st().undo(); ok('… and comes back with it', teileVon(P(w))[1].spoolId === 'neu' && R('neu').reservedGrams === 5);
  const wieder = normalizeState(JSON.parse(J({ ...st(), prints: [...st().prints, { ...P(w), id: 'kaputt', parts: [{ grams: 'x' }, null], reasons: ['x'] }] })));
  ok('stored and read again: the same; nonsense in the parts does not get in', J(wieder.prints[0].parts) === J(P(w).parts) && wieder.prints[1].reasons === undefined && teileVon(wieder.prints[1]).length === 1, J(wieder.prints));
  lesen.setLeser(true); vor = stand(); const r = st().removePrint(w); ok('who only reads gets the sentence and changes nothing', r.ok === false && !!r.error && stand() === vor, J(r));
} finally { await vite.close(); }
console.log(bad ? `${bad} FAILED` : 'all good'); process.exit(bad ? 1 : 0);
