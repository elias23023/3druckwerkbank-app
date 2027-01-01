// node scripts/druckteile-test.mjs   one print from several spools (src/lib/druckteile.ts) and why a print failed
// (src/lib/druckgrund.ts): the shape an older app in the same workshop cannot break, what is held back and taken per spool, two
// versions of one list, foreign data, the reasons and what they add up to. Pure: no browser, no store.
import { TEILE_HOECHSTENS, entnommen, jeTeil, jetzigeRolle, jetzigeTeile, materialVon, mitTeilen, nutztRolle, reserviert, rollenImDruck, rollenVon, teileAusAuftrag, teileLesen, teileMischen, teileVon, verteilt } from '../src/lib/druckteile.ts';
import { GRUENDE, NOTIZ_HOECHSTENS, gruendeLesen, grundSatz, grundWorte, lehren, mitNotiz, notizVon } from '../src/lib/druckgrund.ts';
let bad = 0; const J = (x) => JSON.stringify(x);
const ok = (name, good, info = '') => { if (!good) bad += 1; console.log(`${good ? 'OK  ' : 'FAIL'} ${name} ${good ? '' : info}`); };
const gleich = (name, a, b) => ok(name, J(a) === J(b), `${J(a)} instead of ${J(b)}`);

// ---- the shape ----
const alt = { spoolId: 'a', gramsPlanned: 40, gramsUsed: 42 };
gleich('an old print is one part', teileVon(alt), [{ spoolId: 'a', grams: 40, used: 42 }]);
ok('a print without anything still has one part', teileVon({}).length === 1);
const bunt = { status: 'läuft', ...mitTeilen([{ spoolId: 'a', grams: 30 }, { spoolId: 'b', grams: 12 }]) };
ok('several spools: the print keeps the main spool and the sum for an older app', bunt.spoolId === 'a' && bunt.gramsPlanned === 42 && bunt.parts.length === 2, J(bunt));
ok('one spool leaves no parts: the print looks as it always did', mitTeilen([{ spoolId: 'a', grams: 30 }]).parts === undefined);
gleich('the same spool in two lines is one part', mitTeilen([{ spoolId: 'a', grams: 30 }, { spoolId: 'a', grams: 5 }]).gramsPlanned, 35);
ok('… also when a stretch of the print lies between: that stays apart', mitTeilen([{ spoolId: 'a', grams: 30, until: 'x' }, { spoolId: 'a', grams: 5, since: 'x' }]).parts.length === 2);
ok('the main spool is the first one that has an id', mitTeilen([{ grams: 5 }, { spoolId: 'b', grams: 9 }]).spoolId === 'b');
// an older app wrote the print afterwards and kept `parts`, which it does not know
gleich('an older app changed the grams: its fields are the truth', teileVon({ ...bunt, gramsPlanned: 60 }), [{ spoolId: 'a', grams: 60 }]);
gleich('an older app changed the spool', teileVon({ ...bunt, spoolId: 'c' }), [{ spoolId: 'c', grams: 42 }]);
gleich('an older app booked it: all from the main spool, as it did on its side', teileVon({ ...bunt, gramsUsed: 41 }), [{ spoolId: 'a', grams: 42, used: 41 }]);
gleich('an older app deleted the main spool: its material stands in the first part, the others stay', teileVon({ ...bunt, spoolId: undefined, material: 'PETG' }).map((x) => [x.spoolId, x.material, x.grams]), [[undefined, 'PETG', 30], ['b', undefined, 12]]);

// ---- what the others ask ----
gleich('held back per spool', [...reserviert(bunt)], [['a', 30], ['b', 12]]);
gleich('a booked print holds nothing back', [...reserviert({ ...bunt, status: 'fertig', booked: true })], []);
const fertig = { status: 'fertig', booked: true, ...mitTeilen([{ spoolId: 'a', grams: 30, used: 33, over: 3 }, { spoolId: 'b', grams: 12, used: 10 }], true) };
ok('taken per spool, without what the spool never had', fertig.gramsUsed === 43 && J([...entnommen(fertig)]) === J([['a', 30], ['b', 10]]), J([fertig, [...entnommen(fertig)]]));
gleich('a print per part: each with its own grams', jeTeil(fertig).map((p) => [p.spoolId, p.gramsPlanned, p.gramsUsed]), [['a', 30, 33], ['b', 12, 10]]);
ok('a print with one spool is itself', jeTeil(alt)[0] === alt);
const gewechselt = mitTeilen([{ spoolId: 'a', grams: 20, until: 't' }, { spoolId: 'c', grams: 22, since: 't' }]);
ok('after a change the new spool feeds the print, the old one still belongs to it', J(rollenVon(gewechselt)) === '["a","c"]' && J(rollenImDruck(gewechselt)) === '["c"]' && jetzigeRolle(gewechselt) === 'c' && jetzigeTeile(gewechselt).length === 1 && nutztRolle(gewechselt, 'a'), J(gewechselt));
// (docs/regeln/druckmodell.md, 1) a view that names ONE spool of a print asks jetzigeRolle: `spoolId` of the print stays the first one after "Rolle gewechselt"
{ const fs = await import('node:fs'), path = await import('node:path'), wurzel = path.resolve(import.meta.dirname, '../src'), hits = [];
  const geh = (dir) => { for (const e of fs.readdirSync(dir, { withFileTypes: true })) { const f = path.join(dir, e.name); if (e.isDirectory()) geh(f); else if (e.name.endsWith('.tsx')) fs.readFileSync(f, 'utf8').split('\n').forEach((z, n) => { if (/\.id === (print|pr|job|main|next|druck)\.spoolId\b/.test(z)) hits.push(`${path.relative(wurzel, f)}:${n + 1}`); }); } };
  geh(wurzel); ok('no view looks the spool of a print up by its `spoolId` (Heute named the spool that was taken out)', hits.length === 0, hits.join(', ')); }
gleich('the materials, also of a spool that is gone', materialVon({ ...mitTeilen([{ spoolId: 'a', grams: 1 }, { grams: 2, material: 'TPU' }]) }, [{ id: 'a', material: 'PLA' }]), ['PLA', 'TPU']);
gleich('a sum is shared out as planned and adds up', verteilt([{ grams: 30 }, { grams: 12 }, { grams: 1 }], 50), [35, 14, 1]);
gleich('nothing was planned: in equal shares', verteilt([{ grams: 0 }, { grams: 0 }], 11), [6, 5]);
ok('a job of the cloud with two filaments has two parts without a spool', (() => { const p = teileAusAuftrag([{ type: 'PLA', color: '#ff0000', grams: 12.3 }, { type: 'PETG', color: '#00ff00', grams: 4 }, { type: 'PLA', grams: 0 }]); return p.gramsUsed === 16.3 && p.parts.length === 2 && !p.spoolId && p.parts[1].material === 'PETG'; })());
gleich('a job that says nothing about filaments adds nothing', teileAusAuftrag(undefined), {});

// ---- foreign data ----
gleich('nonsense is no list', [teileLesen('x'), teileLesen([]), teileLesen([null, 3])], [undefined, undefined, undefined]);
gleich('numbers and words only where they belong', teileLesen([{ spoolId: 7, grams: -3, used: 'x', colorHex: 'url(x)', material: 'PLA', evil: 1 }]), [{ grams: 0, used: 0, material: 'PLA' }]);
ok('never more than the limit', teileLesen(Array.from({ length: 90 }, () => ({ grams: 1 }))).length === TEILE_HOECHSTENS);
{ const x = [{ since: '2026-12-30T10:00:00.000Z', grams: 6, spoolId: 'a', used: 1, until: '2026-12-30T11:00:00.000Z' }]; gleich('the order of the fields stays: the sync compares texts', teileLesen(x), x); gleich('a moment that is none goes', teileLesen([{ spoolId: 'a', grams: 6, since: 's', until: '+275760-09-13' }]), [{ spoolId: 'a', grams: 6 }]); }

// ---- two versions of one list ----
const b0 = { gramsPlanned: 42, spoolId: 'a', parts: bunt.parts };
ok('no version has parts: the ordinary rule holds', teileMischen(alt, alt, alt) === undefined);
{ const m = { ...mitTeilen([{ spoolId: 'c', grams: 42 }]) }, t = { ...mitTeilen([{ spoolId: 'a', grams: 10 }, { spoolId: 'b', grams: 32 }]) };
  ok('only they changed the spools: theirs', teileMischen(b0, b0, t).von === 'theirs');
  { const f = { ...mitTeilen([{ spoolId: 'a', grams: 50, used: 50 }, { spoolId: 'b', grams: 50, used: 50 }], true) }, k = (p, i, used) => ({ ...p, ...mitTeilen(teileVon(p).map((x, j) => (j === i ? { ...x, used } : x)), true) }), r = teileMischen(f, k(f, 0, 30), k(f, 1, 77)).felder;
    ok('both corrected, each another spool: both corrections stand', J(r.parts.map((x) => x.used)) === '[30,77]' && r.gramsUsed === 107, J(r)); ok('... the same spool: mine', J(teileMischen(f, k(f, 0, 30), k(f, 0, 60)).felder.parts.map((x) => x.used)) === '[30,50]'); }
  ok('both did: mine, as a whole', teileMischen(b0, m, t).von === 'mine' && teileMischen(b0, m, t).felder.spoolId === 'c'); }
{ const ohneB = { ...b0, parts: [bunt.parts[0], { grams: 12, material: 'PLA' }] }, mein = { ...mitTeilen([{ spoolId: 'a', grams: 28 }, { spoolId: 'b', grams: 20 }]) };
  const r = teileMischen(b0, ohneB, { ...b0, gramsUsed: 42, parts: [{ ...bunt.parts[0], used: 30 }, { ...bunt.parts[1], used: 12 }] });
  ok('I deleted a spool, they booked the print: their booking stands, without the spool', r.von === 'theirs' && r.felder.gramsUsed === 42 && J(rollenVon(r.felder)) === '["a"]' && r.felder.parts[1].material === 'PLA', J(r));
  ok('they deleted a spool, I changed the grams: mine, but that spool is gone', J(rollenVon(teileMischen(b0, mein, { ...b0, parts: [{ ...bunt.parts[0] }, { grams: 12, material: 'PLA' }] }).felder)) === '["a"]'); }

// ---- reasons ----
gleich('known marks only, each once, in their order', gruendeLesen(['leer', 'haftung', 'leer', 'x']), ['haftung', 'leer']);
ok('no mark is no list', gruendeLesen([]) === undefined && gruendeLesen('haftung') === undefined);
gleich('in words', grundWorte({ reasons: ['duese', 'haftung'] }), 'Haftung, Düse zu');
gleich('with the note', grundSatz({ reasons: ['haftung'], notes: 'Bett war kalt' }), 'Haftung. Bett war kalt');
gleich('"anderes" with a note is the note', grundSatz({ reasons: ['anderes'], notes: 'Strom weg' }), 'Strom weg');
{ const p = { notes: 'Bambu-Auftrag 77' }, n = mitNotiz(p, ' Bett kalt ');
  ok('a note never pushes out the number of the job in the cloud, and nobody reads that number', n === 'Bambu-Auftrag 77\nBett kalt' && notizVon({ notes: n }) === 'Bett kalt' && mitNotiz({ notes: n }, '') === 'Bambu-Auftrag 77' && grundSatz(p) === '', J(n)); }
ok('a note has an end', mitNotiz({}, 'x'.repeat(999)).length === NOTIZ_HOECHSTENS);
ok('every mark has a word', GRUENDE.every((g) => g.wort));
{ const R = [{ id: 'p', material: 'PLA' }, { id: 'p2', material: 'PLA' }, { id: 'g', material: 'PETG' }], pr = (x) => ({ status: 'fertig', spoolId: 'p', gramsPlanned: 1, ...x });
  const l = lehren([pr({ result: 'erfolg' }), pr({ result: 'fehldruck', reasons: ['haftung'] }), pr({ result: 'nacharbeit', reasons: ['faeden', 'haftung'], ...mitTeilen([{ spoolId: 'p', grams: 1 }, { spoolId: 'p2', grams: 1 }]) }), pr({ result: 'fehldruck', spoolId: 'g' }), pr({ status: 'abgebrochen', startedAt: 'x' }), pr({ result: 'fehldruck', spoolId: undefined, reasons: ['leer'] }), pr({ status: 'wartend' })], R);
  gleich('per material: failures, how many said why, of how many prints, most frequent reason first; two spools of one material count once', l.map((x) => [x.material, x.drucke, x.mitGrund, x.von, x.gruende.map((g) => `${g.grund} ${g.n}`).join()]), [['PLA', 2, 2, 4, 'haftung 2,faeden 1'], ['PETG', 1, 0, 1, '']]); }
console.log(bad ? `${bad} FAILED` : 'all good'); process.exit(bad ? 1 : 0);
