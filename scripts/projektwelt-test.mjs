// node scripts/projektwelt-test.mjs   which island pictures the project form offers first (src/lib/projektwelt.ts), without a browser.
// The library of worlds is the real one: the list LIB is read out of src/forms/ProjektForm.tsx as text (the form itself needs React).
import fs from 'node:fs';
const { weltPunkte, weltRang, weltVorschlaege, weltAuswahl, weltVorwahl, worte, passt, WELT_ANZAHL } = await import('../src/lib/projektwelt.ts');
let bad = 0; const ok = (name, good, info = '') => { if (!good) bad += 1; console.log(`${good ? 'OK  ' : 'FAIL'} ${name} ${good ? '' : info}`); };
const J = (x) => JSON.stringify(x);
const ids = (l) => l.map((x) => x.id);

const src = fs.readFileSync(new URL('../src/forms/ProjektForm.tsx', import.meta.url), 'utf8');
const m = /\nconst LIB\b[^\n]*= \[\n([\s\S]*?)\n\];/.exec(src);
ok('the form still holds its library as a plain list', !!m);
const LIB = m ? new Function(`return [${m[1]}];`)() : [];
ok('the library has its worlds, each with name and hint', LIB.length >= 40 && LIB.every((l) => l.id && l.name && l.hint && Array.isArray(l.types) && Array.isArray(l.areas)), String(LIB.length));
const OHNE = ['rahmen', 'staffelei'];
const frage = (x = {}) => ({ type: '', areas: [], tags: [], name: '', ...x });

// ---- words ----
ok('words: lower case, umlauts written out, no scraps', J(worte('Gehäuse für den Außen-Sensor, Ø 3 mm')) === J(['gehaeuse', 'fuer', 'den', 'aussen', 'sensor']), J(worte('Gehäuse für den Außen-Sensor, Ø 3 mm')));
ok('a word is part of a longer one', passt('sensorhalter', 'sensor') && passt('sensor', 'sensorhalter') && passt('gartenhaus', 'garten'));
ok('endings do not matter', passt('sensorhalter', 'halterungen') && passt('kiste', 'kisten'));
ok('the same beginning: two compounds of one thing', passt('spulenhalter', 'spulenlager') && passt('sensorhalter', 'sensoren') && !passt('werkstatt', 'werkzeug'));
ok('short words only as a whole', passt('rad', 'rad') && !passt('rad', 'fahrrad') && !passt('werkbank', 'bank') && !passt('gehaeuse', 'haus'));

// ---- points ----
const by = (id) => LIB.find((l) => l.id === id);
ok('kind 2, area 1, own picture of the kind 3 more', weltPunkte(by('art-halterung'), frage({ type: 'Halterung / Befestigung' })) === 5 && weltPunkte(by('projekt-buero'), frage({ type: 'Halterung / Befestigung' })) === 2 && weltPunkte(by('projekt-buero'), frage({ type: 'Halterung / Befestigung', areas: ['Schule / Lernen', 'Büro & Arbeitsplatz'] })) === 4);
ok('a world painted for another kind never fills up the list', weltPunkte(by('art-gehaeuse'), frage({ type: 'Deko / Geschenk' })) === -1 && weltPunkte(by('bereich-garten'), frage({ areas: ['Haushalt'] })) === -1);
ok('words of name and tags count: 1 for the hint, 2 for the name, at most 3', weltPunkte(by('metall'), frage({ name: 'Schraubstock-Backen' })) === 1 && weltPunkte(by('metall'), frage({ name: 'Backen für die Metallwerkstatt' })) === 2 && weltPunkte(by('metall'), frage({ name: 'Backen', tags: ['Schraubstock', 'Drehbank', 'Metallwerkstatt'] })) === 3);
ok('words never beat the picture painted for the kind', weltPunkte(by('art-reparatur'), frage({ type: 'Reparatur / Ersatzteil' })) > weltPunkte(by('metall'), frage({ type: 'Reparatur / Ersatzteil', name: 'Backen', tags: ['Schraubstock', 'Drehbank', 'Metallwerkstatt'] })));
ok('no kind chosen: an empty kind matches nothing', LIB.every((l) => weltPunkte(l, frage()) <= 0));

// ---- suggestions ----
let v = weltVorschlaege(LIB, frage({ type: 'Halterung / Befestigung', areas: ['Garten & Outdoor'], name: 'Sensorhalter Garten', tags: ['Hochbeet', 'ASA'] }), { ohne: OHNE });
ok('three suggestions', v.length === WELT_ANZAHL && WELT_ANZAHL === 3, J(ids(v)));
ok('"Sensorhalter Garten": the painted holders, the painted garden, the garden project', J(ids(v)) === J(['art-halterung', 'bereich-garten', 'projekt-garten']), J(ids(v)));
v = weltVorschlaege(LIB, frage({ type: 'Halterung / Befestigung', areas: ['Garten & Outdoor'], name: 'Playwright-Projekt' }), { ohne: OHNE });
ok('kind and area alone: the two painted worlds first', ids(v)[0] === 'art-halterung' && ids(v)[1] === 'bereich-garten', J(ids(v)));
v = weltVorschlaege(LIB, frage({ type: 'Sonstiges / Universal', name: 'Spulenhalter', tags: ['Regal'] }), { ohne: OHNE });
ok('the name decides when the kind says little: "Spulenhalter" with tag "Regal"', ids(v)[0] === 'spulen', J(ids(v)));
v = weltVorschlaege(LIB, frage({ type: 'Gehäuse / Elektronik', name: 'Gehäuse Wetterstation' }), { ohne: OHNE });
ok('"Gehäuse Wetterstation": the weather station is among them', ids(v).includes('wetter') && ids(v)[0] === 'art-gehaeuse', J(ids(v)));
const a1 = J(ids(weltRang(LIB, frage({ type: 'Deko / Geschenk', tags: ['Lampe'] }), { ohne: OHNE }))), a2 = J(ids(weltRang([...LIB], frage({ type: 'Deko / Geschenk', tags: ['Lampe'] }), { ohne: OHNE })));
ok('the same question, the same order', a1 === a2);
ok('the frames for an own picture are never suggested, every other world has its place', (() => { const r = ids(weltRang(LIB, frage({ type: 'Deko / Geschenk' }), { ohne: OHNE })); return !r.includes('rahmen') && !r.includes('staffelei') && r.length === LIB.length - 2 && new Set(r).size === r.length; })());
v = weltVorschlaege(LIB, frage({ name: 'Xyz' }), { ohne: OHNE, notfalls: 'ideen' });
ok('nothing fits: the default world leads, no painted world of another kind', ids(v)[0] === 'ideen' && v.every((l) => !l.own), J(ids(v)));
v = weltVorschlaege(LIB, frage({ type: 'Deko / Geschenk' }), { ohne: OHNE, notfalls: 'vitrine' });
ok('where worlds fit, the default world gets no head start', J(ids(v)) === J(ids(weltVorschlaege(LIB, frage({ type: 'Deko / Geschenk' }), { ohne: OHNE }))) && !ids(v).includes('vitrine'), J(ids(v)));
v = weltVorschlaege(LIB, frage({ name: 'Xyz' }), { ohne: OHNE, benutzt: { labor: 2, holz: 5 } });
ok('ties: worlds the workshop uses more often first, then the library order', J(ids(v)) === J(['holz', 'labor', 'werkstatt']), J(ids(v)));
ok('a kind the user typed himself: still three', weltVorschlaege(LIB, frage({ type: 'Leuchtobjekt', areas: ['Balkon'], name: 'Offline-Windlicht' }), { ohne: OHNE }).length === 3);
ok('fewer worlds than asked for: all of them, no hole', weltVorschlaege(LIB.slice(9, 11), frage({ name: 'x' })).length === 2 && weltVorschlaege([], frage()).length === 0);

// ---- what the form shows ----
const garten = frage({ type: 'Halterung / Befestigung', areas: ['Garten & Outdoor'], name: 'Sensorhalter Garten', tags: ['Hochbeet'] });
let w = weltAuswahl(LIB, garten, { ohne: OHNE, zuerst: 'wetter', gewaehlt: 'wetter' });
ok('editing: the world of the project first, then three suggestions', J(ids(w.vorn)) === J(['wetter', 'art-halterung', 'bereich-garten', 'projekt-garten']) && !w.dazu, J(ids(w.vorn)));
ok('the rest is every other world once, in the library order', w.rest.length === LIB.length - 2 - 4 && J(ids(w.rest)) === J(ids(LIB.filter((l) => !OHNE.includes(l.id) && !w.vorn.includes(l)))));
w = weltAuswahl(LIB, garten, { ohne: OHNE, zuerst: 'bereich-garten', gewaehlt: 'bereich-garten' });
ok('the world of the project is itself the best fit: still it plus three others', w.vorn.length === 4 && new Set(ids(w.vorn)).size === 4 && ids(w.vorn)[0] === 'bereich-garten', J(ids(w.vorn)));
const vorher = J(ids(weltAuswahl(LIB, garten, { ohne: OHNE, zuerst: 'wetter', gewaehlt: 'wetter' }).vorn));
w = weltAuswahl(LIB, garten, { ohne: OHNE, zuerst: 'wetter', gewaehlt: 'projekt-garten' });
ok('choosing a suggestion moves nothing', J(ids(w.vorn)) === vorher && !w.dazu);
w = weltAuswahl(LIB, garten, { ohne: OHNE, zuerst: 'wetter', gewaehlt: 'labor' });
ok('a world chosen from the rest: the front stays, the chosen one is named for the closed list', J(ids(w.vorn)) === vorher && w.dazu?.id === 'labor' && ids(w.rest).includes('labor'));
w = weltAuswahl(LIB, garten, { ohne: OHNE, zuerst: 'rahmen', gewaehlt: 'rahmen' });
ok('the project has an own picture: three suggestions, no frame among the worlds', w.vorn.length === 3 && !w.dazu && !ids(w.rest).includes('rahmen'));
w = weltAuswahl(LIB, garten, { ohne: OHNE, gewaehlt: 'art-halterung', notfalls: 'ideen' });
ok('a new project: three suggestions, the chosen one among them', w.vorn.length === 3 && ids(w.vorn)[0] === 'art-halterung' && !w.dazu);
w = weltAuswahl(LIB, garten, { ohne: OHNE, gewaehlt: 'ideen', notfalls: 'ideen' });
ok('a new project whose world is none of the three: it is named for the closed list', w.vorn.length === 3 && w.dazu?.id === 'ideen');

// ---- the world a new project gets by itself ----
ok('something speaks for a world: it is chosen', weltVorwahl(LIB, garten, { ohne: OHNE, notfalls: 'ideen' })?.id === 'art-halterung');
ok('nothing speaks for any world: the default stays', weltVorwahl(LIB, frage({ type: 'Leuchtobjekt', name: 'Xyz' }), { ohne: OHNE, notfalls: 'ideen' }) === undefined);
ok('every kind of the form has a world that fits', ['Reparatur / Ersatzteil', 'Halterung / Befestigung', 'Organizer / Aufbewahrung', 'Werkzeug / Hilfsmittel', 'Gehäuse / Elektronik', 'Mechanisches Bauteil', 'Prototyp / Testteil', 'Deko / Geschenk', 'Modell / Miniatur', 'Experiment / Neue Idee', 'Sonstiges / Universal'].every((t) => !!weltVorwahl(LIB, frage({ type: t }), { ohne: OHNE })));

console.log(bad ? `\n${bad} FAILED` : '\nall passed');
process.exit(bad ? 1 : 0);
