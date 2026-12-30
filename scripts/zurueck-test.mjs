// node scripts/zurueck-test.mjs   the way back of the phone chips "← Projekte" and "← Mehr" and the scroll position of a page
// (src/lib/zurueck.ts), without a browser: a small stand-in plays history, location and hashchange.
let bad = 0; const ok = (name, good, info = '') => { if (!good) bad += 1; console.log(`${good ? 'OK  ' : 'FAIL'} ${name} ${good ? '' : JSON.stringify(info)}`); };
const url = (h) => `http://x/${h}`; const lauscher = [], zurueckT = [];
const stapel = [{ hash: '#/start', state: null }]; let i = 0;
const melde = (alt) => lauscher.forEach((f) => f({ oldURL: url(alt), newURL: url(stapel[i].hash) }));
const geh = (n) => { if (i + n < 0 || i + n >= stapel.length) return; const alt = stapel[i].hash; i += n; zurueckT.forEach((f) => f()); if (stapel[i].hash !== alt) melde(alt); };
const setze = (h) => { const alt = stapel[i].hash; if (h === alt) return; stapel.splice(i + 1); stapel.push({ hash: h, state: null }); i++; melde(alt); };
globalThis.window = { addEventListener: (n, f) => { if (n === 'hashchange') lauscher.push(f); if (n === 'popstate') zurueckT.push(f); } };
globalThis.history = { get state() { return stapel[i].state; }, replaceState(s) { stapel[i].state = s; }, back() { geh(-1); } };
globalThis.location = { get hash() { return stapel[i].hash; }, set hash(h) { setze(h); }, replace(h) { const alt = stapel[i].hash; stapel[i] = { hash: h, state: null }; melde(alt); } };
const z = await import('../src/lib/zurueck.ts');
const wo = () => `${i}/${stapel.map((e) => e.hash).join(' ')}`;

ok('rule: back only when the entry before is the page named', z.rueckweg('#/projekte', '#/projekte') === 'zurueck' && z.rueckweg('#/start', '#/projekte') === 'ersetzen' && z.rueckweg(undefined, '#/projekte') === 'ersetzen' && z.rueckweg('', '') === 'zurueck');
z.startZurueck(); z.startZurueck(); ok('started twice: one listener', lauscher.length === 1);
setze('#/projekte'); setze('#/projekte/a'); z.zurueckZu('#/projekte');
ok('list → project → chip: one step back, no new entry', wo() === '1/#/start #/projekte #/projekte/a', wo());
ok('… and the page knows it was reached with back', z.kamZurueck());
setze('#/material'); ok('a new page is not "back"', !z.kamZurueck());
geh(-1); geh(-1); setze('#/material'); z.zurueckZu('#/druck');
ok('Start → Material (island) → chip "Mehr": Mehr replaces Material', wo() === '1/#/start #/druck', wo());
geh(-1); ok('… the browser\'s back leads to Start', stapel[i].hash === '#/start', wo());
setze('#/druck'); setze('#/material'); z.zurueckZu('#/druck'); ok('Mehr → Material → chip: back', wo() === '1/#/start #/druck #/material', wo());
// a sheet writes its own mark into the same state (src/lib/verlauf.ts)
setze('#/projekte/b'); stapel[i].state = { ...stapel[i].state, wbBogen: 1 }; geh(-1); geh(1); ok('the state of others is kept', stapel[i].state.wbBogen === 1 && stapel[i].state.wbVor === '#/druck', stapel[i].state);
z.zurueckZu('#/projekte/b'); ok('the chip of the page one is on does nothing', stapel[i].hash === '#/projekte/b');
z.zurueckZu('#/projekte'); ok('a project opened from elsewhere: the list replaces it, the way before it stays', wo() === '2/#/start #/druck #/projekte', wo());
z.merkeRollstand('#/wetter', 900); ok('scroll positions per address', z.rollstand('#/wetter') === 900 && z.rollstand('#/heute') === 0);
// a search hit: the project AND its sheet come in one step, so the address change is heard when the sheet's entry is already there
stapel.splice(i + 1); stapel[i] = { hash: '#/projekte', state: { wbVor: '#/start' } };
{ const alt = stapel[i].hash; stapel.push({ hash: '#/projekte/p', state: null }, { hash: '#/projekte/p', state: { wbBogen: 1 } }); i += 2; melde(alt); }
geh(-1); ok('the sheet goes: the project behind it knows where it came from', stapel[i].hash === '#/projekte/p' && stapel[i].state?.wbVor === '#/projekte' && !stapel[i].state?.wbBogen, stapel[i]);
{ const vorher = i; z.zurueckZu('#/projekte'); ok('… and the chip goes back instead of leaving the list twice', i === vorher - 1 && stapel[i].hash === '#/projekte' && z.kamZurueck(), wo()); }
console.log(bad ? `\n${bad} FAIL` : '\nall cases OK'); process.exit(bad ? 1 : 0);
