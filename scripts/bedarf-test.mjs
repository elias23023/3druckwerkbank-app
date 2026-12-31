// node scripts/bedarf-test.mjs   the material need of the projects against the stock (src/lib/bedarf.ts), without a browser.
// The cases are the ones of the survey of 30 December (alltag-01): a project's own print must not be counted against it,
// the need shrinks with what was printed well, two projects on one spool see each other.
const { werkstattBedarf, projektBedarf, fehlend, bedarfSatz, druckVorschlag } = await import('../src/lib/bedarf.ts');
let bad = 0; const ok = (name, good, info = '') => { if (!good) bad += 1; console.log(`${good ? 'OK  ' : 'FAIL'} ${name} ${good ? '' : info}`); };
const J = (x) => JSON.stringify(x);
const g = (n) => `${Math.round(n)} g`;
const rolle = (id, rest, res = 0, material = 'PLA') => ({ id, label: id, material, brand: '', colorName: '', colorHex: '#888888', initialGrams: 1000, remainingGrams: rest, reservedGrams: res, location: '' });
const projekt = (id, need, extra = {}) => ({ id, name: id, createdAt: '2026-12-01T10:00:00Z', requiredSpools: Object.entries(need).map(([spoolId, grams]) => ({ spoolId, grams })), ...extra });
const druck = (id, projectId, spoolId, extra = {}) => ({ id, projectId, spoolId, printerId: 'd1', name: id, kind: 'final', status: 'wartend', estimatedMinutes: 60, gramsPlanned: 0, queueOrder: 0, ...extra });
const kurz = (b) => b.map((x) => [x.p.id, x.sp.id, x.need, x.printed, x.open, x.own, x.free, x.missing]);

// ---- the walk of the survey: PLA 250 g, the project needs 300 g ----
let P = [projekt('regal', { pla: 300 })];
let b = projektBedarf('regal', P, [rolle('pla', 250)], []);
ok('250 g for 300 g: 50 g are missing', b.length === 1 && b[0].missing === 50 && b[0].open === 300 && b[0].free === 250, J(kurz(b)));
ok('the pill says "fehlen 50 g"', J(bedarfSatz(b[0], g)) === J({ text: 'fehlen 50 g', ton: 'bad' }), J(bedarfSatz(b[0], g)));

b = projektBedarf('regal', P, [rolle('pla', 250, 200)], [druck('final', 'regal', 'pla', { gramsPlanned: 200 })]);
ok('its own 200 g print planned from that spool: still 50 g missing, not 250', b[0].missing === 50 && b[0].own === 200 && b[0].free === 250, J(kurz(b)));

b = projektBedarf('regal', P, [rolle('pla', 250, 200)], [druck('final', 'regal', 'pla', { gramsPlanned: 200, status: 'läuft' })]);
ok('the same while the print runs', b[0].missing === 50 && b[0].own === 200, J(kurz(b)));

b = projektBedarf('regal', P, [rolle('pla', 0)], [druck('final', 'regal', 'pla', { gramsPlanned: 200, status: 'fertig', result: 'fehldruck', gramsUsed: 260, booked: true })]);
ok('260 g burnt by a failed print: nothing printed, the whole 300 g are missing', b[0].printed === 0 && b[0].open === 300 && b[0].missing === 300, J(kurz(b)));

b = projektBedarf('regal', P, [rolle('pla', 0), rolle('neu', 795)], [
  druck('final', 'regal', 'pla', { status: 'fertig', result: 'fehldruck', gramsUsed: 260, booked: true }),
  druck('nach', 'regal', 'neu', { status: 'fertig', result: 'erfolg', gramsUsed: 205, booked: true })]);
ok('205 g printed well from a fresh spool of the same material: 95 g are open', b[0].printed === 205 && b[0].open === 95 && b[0].missing === 95, J(kurz(b)));

P = [projekt('regal', { neu: 300 })];
b = projektBedarf('regal', P, [rolle('neu', 795)], [druck('nach', 'regal', 'neu', { status: 'fertig', result: 'erfolg', gramsUsed: 205, booked: true })]);
ok('the need moved to the fresh spool: 205 of 300 g printed, 95 g open, nothing missing', b[0].printed === 205 && b[0].open === 95 && b[0].missing === 0 && bedarfSatz(b[0], g).text === 'reicht', J(kurz(b)));
b = projektBedarf('regal', P, [rolle('neu', 700)], [
  druck('a', 'regal', 'neu', { status: 'fertig', result: 'erfolg', gramsUsed: 205, booked: true }),
  druck('b', 'regal', 'neu', { status: 'fertig', result: 'nacharbeit', gramsUsed: 95, booked: true })]);
ok('all printed (rework counts as printed): open 0, the pill says "gedruckt"', b[0].open === 0 && b[0].missing === 0 && bedarfSatz(b[0], g).text === 'gedruckt', J(kurz(b)));
b = projektBedarf('regal', P, [rolle('neu', 0)], [druck('a', 'regal', 'neu', { status: 'fertig', result: 'erfolg', gramsUsed: 350, booked: true })]);
ok('more printed than needed, spool empty: nothing is missing', b[0].open === 0 && b[0].missing === 0, J(kurz(b)));
b = projektBedarf('regal', P, [rolle('neu', 500)], [druck('a', 'regal', 'neu', { status: 'abgebrochen', gramsUsed: 120 })]);
ok('a cancelled print with grams does not shrink the need', b[0].printed === 0 && b[0].open === 300, J(kurz(b)));
b = projektBedarf('regal', P, [rolle('neu', 500, 100)], [druck('a', 'regal', 'neu', { gramsPlanned: 100 })]);
ok('a planned print and enough on the spool: "100 g reserviert"', bedarfSatz(b[0], g).text === '100 g reserviert' && b[0].missing === 0, J(kurz(b)));

// ---- the demo: need 260 g, spool 310 g, the project's own waiting print reserves 60 g ----
b = fehlend([projekt('indigo', { mat: 260 })], [rolle('mat', 310, 60)], [druck('w', 'indigo', 'mat', { gramsPlanned: 60 })]);
ok('demo "PLA Mat Indigo": nothing is missing (was "fehlt 10 g")', b.length === 0, J(kurz(b)));

// ---- two projects, one spool: ASA 760 g, needs 38 g and 740 g ----
P = [projekt('gross', { asa: 740 }, { createdAt: '2026-12-10T10:00:00Z' }), projekt('klein', { asa: 38 }, { createdAt: '2026-12-02T10:00:00Z' })];
const S = [rolle('asa', 760, 0, 'ASA')];
b = fehlend(P, S, []);
ok('two projects want 778 g of 760 g: the younger one is 18 g short', b.length === 1 && b[0].p.id === 'gross' && b[0].missing === 18 && b[0].free === 722, J(kurz(b)));
b = fehlend(P, [rolle('asa', 760, 740, 'ASA')], [druck('w', 'gross', 'asa', { gramsPlanned: 740 })]);
ok('the project with a print already reserved comes first: now the other one is short', b.length === 1 && b[0].p.id === 'klein' && b[0].missing === 18, J(kurz(b)));
ok('the list keeps the order of the projects and their needs', J(werkstattBedarf(P, S, []).map((x) => x.p.id)) === J(['gross', 'klein']));

// ---- reservations of others, gone spools, resting projects ----
b = projektBedarf('regal', [projekt('regal', { pla: 300 })], [rolle('pla', 400, 150)], [druck('fremd', undefined, 'pla', { gramsPlanned: 150 })]);
ok('a print without project holds 150 g of 400 g: 50 g are missing', b[0].free === 250 && b[0].missing === 50 && b[0].own === 0, J(kurz(b)));
b = projektBedarf('regal', [projekt('regal', { pla: 300 }), projekt('anderes', {})], [rolle('pla', 400, 150)], [druck('fremd', 'anderes', 'pla', { gramsPlanned: 150 })]);
ok('a print of a project without a need on the spool holds its grams as well', b[0].free === 250 && b[0].missing === 50, J(kurz(b)));
b = werkstattBedarf([projekt('regal', { weg: 300, pla: 10 })], [rolle('pla', 400)], []);
ok('a need whose spool was deleted is left out', b.length === 1 && b[0].sp.id === 'pla', J(kurz(b)));
b = werkstattBedarf([projekt('a', { pla: 300 }, { archivedAt: '2026-12-20T10:00:00Z' }), projekt('b', { pla: 300 }, { deletedAt: '2026-12-20T10:00:00Z' }), projekt('c', { pla: 300 })], [rolle('pla', 300)], []);
ok('archived and deleted projects need nothing and take nothing', b.length === 1 && b[0].p.id === 'c' && b[0].missing === 0, J(kurz(b)));
b = werkstattBedarf([projekt('a', { pla: NaN }), projekt('b', { pla: -5 })], [rolle('pla', 300)], []);
ok('a broken amount counts as no need', b.every((x) => x.need === 0 && x.missing === 0), J(kurz(b)));
ok('the empty workshop: no line', werkstattBedarf([], [], []).length === 0 && fehlend([], [], []).length === 0);

// ---- what a fresh print proposes ----
ok('fresh print: the open need, at most what is free', druckVorschlag({ open: 300, own: 0, free: 250 }) === 250 && druckVorschlag({ open: 95, own: 0, free: 795 }) === 95);
ok('fresh print: what an own print has reserved is already planned', druckVorschlag({ open: 300, own: 200, free: 250 }) === 50);
ok('fresh print: nothing open or no need: 30 g', druckVorschlag({ open: 0, own: 0, free: 500 }) === 30 && druckVorschlag(undefined) === 30 && druckVorschlag({ open: 100, own: 0, free: 0 }) === 30);

// ---- an archived or deleted project that is opened: reckoned alone (review of round 3, buchung-1) ----
{
  const weiss = rolle('pla', 250);
  const alt = projekt('alt', { pla: 300 }, { archivedAt: '2026-12-20T10:00:00Z' });
  const drucke = [druck('a', 'alt', 'pla', { status: 'fertig', result: 'erfolg', gramsUsed: 120, booked: true })];
  b = projektBedarf('alt', [alt, projekt('c', { pla: 200 })], [weiss], drucke);
  ok('an opened archived project still shows its need: 120 of 300 g printed, 250 g on the spool', b.length === 1 && b[0].p.id === 'alt' && b[0].need === 300 && b[0].printed === 120 && b[0].open === 180 && b[0].free === 250, J(kurz(b)));
  b = werkstattBedarf([alt, projekt('c', { pla: 200 })], [weiss], drucke);
  ok('and it still takes nothing from the running projects', b.length === 1 && b[0].p.id === 'c' && b[0].free === 250 && b[0].missing === 0, J(kurz(b)));
  b = projektBedarf('weg', [projekt('weg', { pla: 300 }, { deletedAt: '2026-12-20T10:00:00Z' })], [weiss], []);
  ok('the same for a project in the bin', b.length === 1 && b[0].need === 300, J(kurz(b)));
  ok('an archived project without a need: no line; an unknown id: no line', projektBedarf('leer', [projekt('leer', {}, { archivedAt: '2026-12-20T10:00:00Z' })], [weiss], []).length === 0 && projektBedarf('nie', [alt], [weiss], []).length === 0);
  ok('archived projects are not counted as missing in the workshop', fehlend([alt], [weiss], drucke).length === 0);
}

// ---- the credit of a good print from another spool needs the same colour (review of round 3, buchung-3) ----
{
  const weiss = { ...rolle('weiss', 250), colorHex: '#FFFFFF' }, grau = { ...rolle('grau', 500), colorHex: '#8a8a8a' }, weissNeu = { ...rolle('weiss2', 800), colorHex: ' #ffffff' };
  P = [projekt('regal', { weiss: 300 })];
  b = projektBedarf('regal', P, [weiss, grau], [druck('klein', 'regal', 'grau', { status: 'fertig', result: 'erfolg', gramsUsed: 80, booked: true })]);
  ok('80 g printed well in grey: nothing white is printed, 50 g are still missing', b[0].printed === 0 && b[0].open === 300 && b[0].missing === 50 && bedarfSatz(b[0], g).text === 'fehlen 50 g', J(kurz(b)));
  ok('and the fresh print still proposes what the white spool holds', druckVorschlag(b[0]) === 250, String(druckVorschlag(b[0])));
  b = projektBedarf('regal', P, [weiss, weissNeu, grau], [druck('nach', 'regal', 'weiss2', { status: 'fertig', result: 'erfolg', gramsUsed: 205, booked: true }), druck('klein', 'regal', 'grau', { status: 'fertig', result: 'erfolg', gramsUsed: 80, booked: true })]);
  ok('205 g from a fresh spool of the same colour (written differently) count, the grey 80 g do not', b[0].printed === 205 && b[0].open === 95 && b[0].missing === 0, J(kurz(b)));
  const ohne = (id, rest) => { const { colorHex: _c, ...r } = rolle(id, rest); return r; };
  b = projektBedarf('regal', [projekt('regal', { a: 300 })], [ohne('a', 0), ohne('b', 500)], [druck('nach', 'regal', 'b', { status: 'fertig', result: 'erfolg', gramsUsed: 205, booked: true })]);
  ok('spools without a colour value: the material alone decides, as before', b[0].printed === 205 && b[0].open === 95, J(kurz(b)));
}

// ---- a waiting print on another spool covers only what that spool really holds ----
{
  const f = { colorHex: '#ffffff' }, P1 = [projekt('regal', { weiss: 300 })], wartet = [druck('w', 'regal', 'neu', { status: 'wartend', gramsPlanned: 300 })];
  const fehlt = (neu) => projektBedarf('regal', P1, [{ ...rolle('weiss', 0), ...f }, { ...rolle('neu', 0), ...f, ...neu }], wartet)[0].missing;
  ok('300 g wait on a spool with 80 g: 220 g are missing', fehlt({ remainingGrams: 80, reservedGrams: 300 }) === 220, String(fehlt({ remainingGrams: 80, reservedGrams: 300 })));
  ok('... on one with 500 g of which others hold 350 g: 150 g are missing', fehlt({ remainingGrams: 500, reservedGrams: 650 }) === 150, String(fehlt({ remainingGrams: 500, reservedGrams: 650 })));
  ok('... on one that holds it: nothing is missing', fehlt({ remainingGrams: 300, reservedGrams: 300 }) === 0);
}

console.log(bad ? `\n${bad} failed` : '\nall good');
process.exit(bad ? 1 : 0);
