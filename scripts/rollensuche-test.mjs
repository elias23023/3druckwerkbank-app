// node scripts/rollensuche-test.mjs   finding a spool among many (src/lib/rollensuche.ts): search, marks, colours, order,
// the groups of the wall, the short list of low spools, the state of a drying. Without a browser.
const { rollenleben, rollensuche, suchtext, rollenzustand, nachMarken, farbtoepfe, rollenordnung, wandgruppen, knappe, trockenstand, materialfarbe, imRegal, aufgebraucht, freiGramm, waehlbar, rollenwahlname } = await import('../src/lib/rollensuche.ts');
const { farbwort } = await import('../src/lib/rollenform.ts');
let bad = 0; const ok = (name, good, info = '') => { if (!good) bad += 1; console.log(`${good ? 'OK  ' : 'FAIL'} ${name} ${good ? '' : info}`); };
const J = (x) => JSON.stringify(x);
const sp = (id, material, colorName, colorHex, remainingGrams, extra = {}) => ({ id, label: `${material} ${colorName}`, material, brand: 'Marke', colorName, colorHex, initialGrams: 1000, remainingGrams, reservedGrams: 0, location: 'Regal A1', ...extra });
const S = [
  sp('a', 'PLA', 'Rot', '#c8312b', 800),
  sp('b', 'PETG', 'Transparent', '#dfe9ee', 500),
  sp('c', 'PA', 'Blau', '#2a5fc4', 60),
  sp('d', 'PA-CF', 'Schwarz', '#1b1b1f', 0),
  sp('e', 'PLA', 'Tiefschwarz', '#101012', 400, { reservedGrams: 350, notes: 'zieht Fäden' }),
  sp('f', 'ASA', 'Feuerrot', '#e0201a', 990, { label: 'Dachrinne', brand: 'Extrudr', location: 'Keller' }),
];
const R = { grenze: 100, farbwort, trocknet: new Set(['a']) };
const ids = (l) => l.map((x) => x.id).join('');
const find = (q) => ids(rollensuche(S, q, R));

ok('no question: everything, in the given order', find('') === 'abcdef' && find('   ') === 'abcdef');
ok('"PA" is the material PA, not the "pa" in Transparent', find('PA') === 'cd', find('PA'));
ok('"pa-cf" names one spool', find('pa-cf') === 'd', find('pa-cf'));
ok('the material is found although the name lacks it', find('ASA') === 'f', find('ASA'));
ok('a long word may stand anywhere: "schwar" finds Tiefschwarz too', find('schwar') === 'de', find('schwar'));
ok('a short word that is no whole word anywhere counts as a beginning (the colour word of a black value counts too)', find('sch') === 'de' && find('tr') === 'ab', J([find('sch'), find('tr')]));
ok('"rot" as a whole word: by colour name and by the word of the colour value', find('rot') === 'af', find('rot'));
ok('two words must both be found', find('pla rot') === 'a' && find('pla blau') === '', J([find('pla rot'), find('pla blau')]));
ok('umlauts and ß fold: "faeden" finds the note', find('faeden') === 'e' && find('Fäden') === 'e');
ok('place and brand', find('keller') === 'f' && find('extrudr') === 'f');
ok('state words: leer, wenig, reserviert, trockner', find('leer') === 'd' && find('wenig') === 'ce' && find('reserviert') === 'e' && find('trockner') === 'a', J([find('leer'), find('wenig'), find('reserviert'), find('trockner')]));
ok('nothing found: an empty list', find('xyz') === '');
ok('the search text never throws on missing fields', typeof suchtext({ id: 'x' }, R) === 'string');

ok('state: empty, low (free below the threshold), good', rollenzustand(S[3], 100) === 'leer' && rollenzustand(S[2], 100) === 'wenig' && rollenzustand(S[4], 100) === 'wenig' && rollenzustand(S[0], 100) === 'gut');
ok('exactly the threshold is not low', rollenzustand({ remainingGrams: 100, reservedGrams: 0 }, 100) === 'gut' && rollenzustand({ remainingGrams: 99, reservedGrams: 0 }, 100) === 'wenig');
ok('free grams never fall below 0', freiGramm({ remainingGrams: 10, reservedGrams: 50 }) === 0);
ok('marks: none shows all, one or both narrow', ids(nachMarken(S, [], 100)) === 'abcdef' && ids(nachMarken(S, ['wenig'], 100)) === 'ce' && ids(nachMarken(S, ['leer'], 100)) === 'd' && ids(nachMarken(S, ['wenig', 'leer'], 100)) === 'cde');

const f = farbtoepfe(S, farbwort);
ok('colours: each word once, counted, in the order of the rainbow', J(f.map((x) => [x.wort, x.n])) === J([['Schwarz', 2], ['Rot', 2], ['Blau', 2]]), J(f.map((x) => [x.wort, x.n])));
ok('a colour dot has one steady value per word', f.every((x) => /^#[0-9a-f]{6}$/i.test(x.hex)));
ok('no colours without spools', farbtoepfe([], farbwort).length === 0);

ok('order "avail": what runs out first on top', ids(rollenordnung(S, 'avail')) === 'decbaf', ids(rollenordnung(S, 'avail')));
ok('order "material", then name', ids(rollenordnung(S, 'material')) === 'fcdbae', ids(rollenordnung(S, 'material')));
ok('order "label"', ids(rollenordnung(S, 'label')) === 'fcdbae'.split('').sort((x, y) => S.find((s) => s.id === x).label.localeCompare(S.find((s) => s.id === y).label)).join(''));
ok('the order does not change the given list', ids(S) === 'abcdef');

const g = wandgruppen(rollenordnung(S, 'material'), 'material');
ok('wall: one group per material, in order', J(g.map((x) => [x.name, x.rollen.length])) === J([['ASA', 1], ['PA', 1], ['PA-CF', 1], ['PETG', 1], ['PLA', 2]]), J(g.map((x) => [x.name, x.rollen.length])));
ok('wall: another order is one group without a name', wandgruppen(rollenordnung(S, 'avail'), 'avail').length === 1 && wandgruppen(S, 'avail')[0].name === '' && wandgruppen([], 'avail').length === 0);

const viele = Array.from({ length: 8 }, (_, i) => sp('w' + i, 'PLA', 'Grau', '#888888', 10 + i * 10));
const k = knappe([...S, ...viele], 100, 3);
ok('low spools: three rows, the lowest first, the rest as a number', ids(k.zeilen) === 'w0w1w2' && k.weitere === 7, J([ids(k.zeilen), k.weitere]));
ok('empty spools are a number, not a "wenig" row', k.leer === 1 && !k.zeilen.some((x) => x.remainingGrams <= 0));
ok('nothing low', J(knappe([S[0]], 100)) === J({ zeilen: [], weitere: 0, leer: 0 }));

const t0 = Date.parse('2026-12-30T08:00:00Z'), h = 3600_000;
ok('drying: half way', J(trockenstand(new Date(t0).toISOString(), new Date(t0 + 12 * h).toISOString(), t0 + 6 * h)) === J({ anteil: 0.5, restMin: 360 }));
ok('drying: over is full and 0 minutes', J(trockenstand(new Date(t0).toISOString(), new Date(t0 + 12 * h).toISOString(), t0 + 13 * h)) === J({ anteil: 1, restMin: 0 }));
ok('drying: before the start is 0, a broken date does not throw', trockenstand(new Date(t0).toISOString(), new Date(t0 + h).toISOString(), t0 - h).anteil === 0 && J(trockenstand('x', 'y', t0)) === J({ anteil: 0, restMin: 0 }));

ok('material colours: known ones keep theirs, others get a steady hue of their own', materialfarbe('PLA') === '#4ccf7a' && materialfarbe('pla') === '#4ccf7a' && materialfarbe('PVA') === materialfarbe('PVA') && materialfarbe('PVA') !== materialfarbe('PLA Silk') && /^hsl\(/.test(materialfarbe('PVA')));
const mix = [{ id: 1 }, { id: 2, emptiedAt: '2026-12-01T00:00:00Z' }];
ok('used-up spools leave the shelf and stand in their own list', imRegal(mix).length === 1 && imRegal(mix)[0].id === 1 && aufgebraucht(mix)[0].id === 2);
ok('a rest below half a gram is an empty spool, as its sheet says', rollenzustand({ remainingGrams: 0.4, reservedGrams: 0 }, 100) === 'leer' && rollenzustand({ remainingGrams: 0.5, reservedGrams: 0 }, 100) === 'wenig' && rollenzustand({ remainingGrams: 0, reservedGrams: 0 }, 100) === 'leer');
ok('a select offers no used-up spool, but keeps the one already chosen and marks it', J(waehlbar(mix).map((x) => x.id)) === '[1]' && J(waehlbar(mix, 2).map((x) => x.id)) === '[1,2]' && J(waehlbar(mix, 1).map((x) => x.id)) === '[1]' && rollenwahlname({ label: 'PLA Weiß', emptiedAt: 'x' }) === 'PLA Weiß (aufgebraucht)' && rollenwahlname({ label: 'PLA Weiß' }) === 'PLA Weiß');

const PR = [
  { id: '1', spoolId: 'a', name: 'alt', status: 'fertig', result: 'erfolg', gramsUsed: 40, gramsPlanned: 40, finishedAt: '2026-12-01T10:00:00Z' },
  { id: '2', spoolId: 'a', name: 'neu', status: 'fertig', result: 'fehldruck', gramsUsed: 12, gramsPlanned: 60, finishedAt: '2026-12-20T10:00:00Z' },
  { id: '3', spoolId: 'a', name: 'mitte', status: 'fertig', result: 'nacharbeit', gramsUsed: 100, gramsPlanned: 90, finishedAt: '2026-12-10T10:00:00Z' },
  { id: '4', spoolId: 'a', name: 'wartet', status: 'wartend', gramsPlanned: 50 },
  { id: '5', spoolId: 'b', name: 'fremd', status: 'fertig', result: 'erfolg', gramsUsed: 70, gramsPlanned: 70, finishedAt: '2026-12-21T10:00:00Z' },
  { id: '6', spoolId: 'a', name: 'abgebrochen', status: 'abgebrochen', gramsUsed: 5, gramsPlanned: 30, finishedAt: '2026-12-22T10:00:00Z' },
];
const L = rollenleben({ id: 'a', remainingGrams: 800, reservedGrams: 50 }, PR);
ok('life of a spool: its booked prints, the newest first; waiting and foreign ones are left out', ids(L.drucke) === '6231', ids(L.drucke));
ok('life: what they took together', L.summe === 157);
ok('life: the last GOOD print is the measure (not the failed or cancelled one); free rest 750 g lasts 7 times', L.letzter === 100 && L.reicht === 7, J([L.letzter, L.reicht]));
ok('life: no print, no forecast', J(rollenleben({ id: 'z', remainingGrams: 100, reservedGrams: 0 }, PR)) === J({ drucke: [], summe: 0 }));
ok('life: the rest is too small for one more', rollenleben({ id: 'a', remainingGrams: 60, reservedGrams: 0 }, PR).reicht === 0);

console.log(bad ? `\n${bad} FAILED` : '\nall good');
process.exit(bad ? 1 : 0);
