// node scripts/handy-test.mjs   what only the phone reckons: the rows of a day, a swipe, the order of the projects, the tile „3D-Druck“,
// and the address of the page „Mehr“ (src/lib/handy.ts, src/router.ts). Without a browser.
import fs from 'node:fs';
import { aufgabenSicht, dringendZuerst, druckKurz, wischt, wischZiel } from '../src/lib/handy.ts';
let bad = 0; const ok = (name, good, info = '') => { if (!good) bad += 1; console.log(`${good ? 'OK  ' : 'FAIL'} ${name} ${good ? '' : JSON.stringify(info)}`); };
const J = JSON.stringify;

// The page asks for the phone shell together with the main script (vite.config.ts), under the very condition the app chooses the shell by
{ const q = (f, n) => fs.readFileSync(f, 'utf8').match(new RegExp(`${n} = '([^']+)'`))?.[1]; ok('the phone shell is fetched ahead where the app shows it', q('vite.config.ts', 'HANDY') && q('vite.config.ts', 'HANDY') === q('src/ui/Lazy.tsx', 'MOBILE_QUERY'), q('vite.config.ts', 'HANDY')); }

const Z = (lagen) => lagen.map((lage, i) => ({ t: { id: `${i}` }, lage, wann: '' })), sicht = (l, alle) => { const s = aufgabenSicht(Z(l), alle); return [s.zeigen.length, s.rest, s.spaeter]; };
ok('later days wait behind the tap, a task without a date does not', J(sicht(['ueber', 'heute', 'ohne', 'spaeter', 'spaeter'])) === J([3, 2, true]), sicht(['ueber', 'heute', 'ohne', 'spaeter', 'spaeter']));
ok('nine tasks of today: six and the rest', J(sicht(Array(9).fill('heute'))) === J([6, 3, false]));
ok('a single hidden row is shown instead of a button', J(sicht(['heute', 'spaeter'])) === J([2, 0, false]) && J(sicht(Array(7).fill('ohne'))) === J([7, 0, false]));
ok('asked for: all of them', J(sicht([...Array(9).fill('heute'), 'spaeter'], true)) === J([10, 0, false]) && J(sicht([])) === J([0, 0, false]));

ok('rolling the page is no swipe', !wischt(20, 40) && !wischt(14, 10) && !wischt(8, 0) && wischt(20, 5) && wischt(-30, 12));
ok('far enough: right is done, left is tomorrow', wischZiel(120, 330, 0, true) === 'erledigt' && wischZiel(-120, 330, 0, true) === 'morgen');
ok('a short pull springs back, a quick flick counts, a flick back does not', wischZiel(60, 330, .1, true) === null && wischZiel(60, 330, .8, true) === 'erledigt' && wischZiel(60, 330, -.8, true) === null);
ok('what cannot go to tomorrow (a drying) does not', wischZiel(-200, 330, -1, false) === null);

const P = [['a'], ['b', true], ['c'], ['d'], ['e', true], ['f']].map(([id, favorite]) => ({ id, favorite: !!favorite })), art = { c: 'druckt', d: 'ergebnis', f: 'blockiert', e: 'druckt' };
ok('projects: result, running, stopped, favourites, then as they stand', dringendZuerst(P, (p) => art[p.id] ?? 'station').map((p) => p.id).join('') === 'dcefba', dringendZuerst(P, (p) => art[p.id] ?? 'station').map((p) => p.id).join(''));

const D = (x) => ({ tat: 'planen', ton: 'ruhe', stand: '', primary: false, ...x });
ok('tile: no printer, free, ready', druckKurz([]).text === 'Noch kein Drucker' && druckKurz([D()]).text === 'Ein Drucker, frei' && druckKurz([D(), D({ tat: 'start', primary: true })]).text === 'Bereit zum Start');
ok('tile: running', druckKurz([D({ ton: 'lauf', tat: 'druck', pct: 46, stand: 'noch 1 h 40 · bis 12:00' }), D()]).text === '46 %, noch 1 h 40', druckKurz([D({ ton: 'lauf', tat: 'druck', pct: 46, stand: 'noch 1 h 40 · bis 12:00' })]));
ok('tile: a result to book comes before everything', druckKurz([D({ ton: 'lauf', tat: 'druck', pct: 46, stand: '' }), D({ tat: 'buchen', ton: 'faellig' })]).warn === true);

const { parseHash, routeHash, amSchreibtisch } = await import('../src/router.ts');
ok('#/mehr is an address of its own, both ways', parseHash('#/mehr').world === 'mehr' && routeHash({ world: 'mehr' }) === '#/mehr' && parseHash('#/druck').world === 'druck');
ok('on the desktop it is the start, everything else stays', amSchreibtisch({ world: 'mehr' }).world === 'start' && amSchreibtisch({ world: 'projekte', projectId: 'p' }).projectId === 'p');

// the pages, read as text
const lies = (f) => fs.readFileSync(new URL(`../src/${f}`, import.meta.url), 'utf8'), heute = lies('mobile/MHeute.tsx'), druck = lies('mobile/MDruck.tsx'), mehr = lies('mobile/MMehr.tsx');
ok('Heute takes a new task and moves one to tomorrow; it does not skip', heute.includes('<AufgabeNeu') && heute.includes('postponeTask') && !heute.includes('skipTask') && !heute.includes('legst du im Projekt an'));
ok('a start names its print and its warning', heute.includes('Nächster: '));
ok('3D-Druck has the inbox and the plan, Mehr has neither', druck.includes('title="Eingang"') && druck.includes('<Druckplan') && !mehr.includes('Druckplan') && !mehr.includes('Mobiler Begleiter'));
// (the second reading of round 5; the same things with a finger: scripts/wasser/handy.mjs)
ok('for a reader every tick on Heute is locked beforehand, as in the project', (heute.match(/<Check\b[^>]*/g) ?? []).length >= 3 && (heute.match(/<Check\b[^>]*/g) ?? []).every((x) => x.includes('zu={nurLesen}')), heute.match(/<Check\b[^>]*/g));
ok('words typed into „Neu“ go with the tile', ['projektForm', 'neuerDruck', 'termin'].every((k) => lies('mobile/NeuBogen.tsx').includes(`kind: '${k}', titel`)));
ok('a pull lets go of the click it holds back', /setTimeout\(\(\) => \{ eben\.current = false; \}/.test(lies('mobile/wischen.ts')));
ok('a reader is not offered „Idee festhalten“', /function Ideenknopf[\s\S]{0,400}useNurLesen\(\)[\s\S]{0,200}return null/.test(lies('ui/Tagwerk.tsx')));
// (package „drucken“) the phone and the desk show and do the same at the printers
ok('3D-Druck keeps plan and „Verlauf“ while there are prints, with or without a printer (as the desk)', /\{leer && !prints\.length \? null : <div className="m-spalte"><Card title="Druckplan"/.test(druck) && lies('worlds/Druck.tsx').includes('{leer && !prints.length ? null : ('));
ok('a drying that is through is ticked at the dryer; for a reader the button is locked', /const raus = d\.ton === 'faellig' \? offeneTrocknung\(tasks, d\.spoolId\)/.test(druck) && /\{raus \? <button type="button" className="btn btn--sm" disabled=\{nurLesen\} \{\.\.\.leseGrund\(nurLesen\)\}[^\n]{0,160}onClick=\{\(e\) => \{ e\.stopPropagation\(\); toggleTask\(raus\.id\); \}\}><ICheck[^>]*\/> Herausgenommen<\/button>/.test(druck));
ok('Heute at the desk: the words of a task without a project open its device, as on the phone', /const geraet = \(t: Task\) => \(t\.projectId \? undefined : devices\.find\(\(d\) => d\.id === t\.deviceId\)\?\.id\)/.test(lies('worlds/Heute.tsx')) && /: geraet\s+\? <button type="button" className="heute-zeile__text"[^\n]{0,200}: Gerät öffnen`\} onClick=\{\(\) => openSheet\(\{ kind: 'geraet', deviceId: geraet \}\)\}/.test(lies('worlds/Heute.tsx')) && /kind: 'geraet', deviceId: d\.id/.test(heute));
// (package „handy“)
// back from a finished piece leads to the shelf it was opened from (the chip of the desktop does the same, ProjektInnen.tsx)
{ const { rueckweg } = await import('../src/lib/zurueck.ts'), projekt = lies('mobile/MProjekt.tsx');
  ok('an archived project: the chip says „Archiv“ and goes back there in one step', /const zurueck = p\.archivedAt \? 'archiv' as const : 'projekte' as const/.test(projekt) && projekt.includes('zurueckZu(routeHash({ world: zurueck }))') && projekt.includes("{p.archivedAt ? 'Archiv' : 'Projekte'}") && !projekt.includes("zurueckZu(routeHash({ world: 'projekte' }))")
    && rueckweg(routeHash({ world: 'archiv' }), routeHash({ world: 'archiv' })) === 'zurueck' && rueckweg(routeHash({ world: 'archiv' }), routeHash({ world: 'projekte' })) === 'ersetzen'); }
// a list that shows only a part loses rows that are not gone: such a row has a test and leaves softly only when its task is gone (src/ui/gehen.ts)
{ const sieben = Z(Array(7).fill('ohne')), acht = Z(Array(8).fill('ohne')), bleibt = new Set(aufgabenSicht(acht, false).zeigen.map((z) => z.t.id));
  ok('an eighth task pushes the seventh out of the list although it is still open', aufgabenSicht(sieben, false).zeigen.length === 7 && !bleibt.has('6') && bleibt.size === 6);
  const seiten = fs.readdirSync(new URL('../src/mobile/', import.meta.url)).filter((f) => f.endsWith('.tsx')).map((f) => [f, lies(`mobile/${f}`)]);
  // (whatever the row calls its thing: a call of weich() with one argument is a row without a test; the one known is the inbox of the prints)
  const ohneProbe = seiten.flatMap(([f, s]) => [...s.matchAll(/\bweich\(/g)].map((m) => { let tiefe = 0, j = m.index + m[0].length, zwei = false; for (; j < s.length; j += 1) { if ('([{'.includes(s[j])) tiefe += 1; else if (')]}'.includes(s[j])) { if (!tiefe) break; tiefe -= 1; } else if (s[j] === ',' && !tiefe) zwei = true; } return zwei ? '' : `${f}: ${s.slice(m.index, j + 1)}`; }).filter(Boolean));
  ok('on the phone every row that leaves softly carries its test (known without: the inbox of the prints)', J(ohneProbe) === J(['MDruck.tsx: weich(p.id)']) && seiten.filter(([, s]) => /weich\(t\.id, \(\) => /.test(s)).length >= 2, ohneProbe);
  // the two tests as the pages write them, run against a store made up here
  const probe = (s) => { const k = s.indexOf('weich(t.id, () => '), i = k + 'weich(t.id, '.length; if (k < 0) return ''; let tiefe = 0, j = i; for (; j < s.length; j += 1) { if ('({'.includes(s[j])) tiefe += 1; else if (')}'.includes(s[j])) { if (!tiefe) break; tiefe -= 1; } } return s.slice(i, j); };
  const fort = (s, t, tasks) => (probe(s) ? new Function('useStore', 't', `return (${probe(s)})();`)({ getState: () => ({ tasks }) }, t) : undefined);
  const t = { id: 'a', due: '2026-12-13T09:00:00.000Z' }, andere = { id: 'b' };
  for (const [wo, s, morgen] of [['Heute', heute, true], ['the project', lies('mobile/MProjekt.tsx'), false]]) {
    ok(`${wo}: a task that is only pushed out of the list is not gone`, fort(s, t, [{ ...t }, andere]) === false, probe(s));
    ok(`${wo}: ticked, skipped or deleted it is gone`, fort(s, t, [{ ...t, done: true }, andere]) === true && fort(s, t, [{ ...t, skipped: true }, andere]) === true && fort(s, t, [andere]) === true);
    ok(`${wo}: put off to tomorrow it ${morgen ? 'leaves the day' : 'stays in its project'}`, fort(s, t, [{ ...t, due: '2026-12-14T08:00:00.000Z' }]) === morgen); } }
// the phone shell also shows beyond 900 px (a large tablet upright, a large phone sideways): the shared rules for sheet, scrim, search
// and hint stand a second time for those two ranges, for that shell only, and say the same as below 900 px
{ const teile = fs.readFileSync('src/ui/Lazy.tsx', 'utf8').match(/MOBILE_QUERY = '([^']+)'/)[1].split(', '), weiter = teile.slice(1).map((x) => `(min-width: 901px) and ${x}`).join(', ');
  const komma = (s) => { const out = []; let tiefe = 0, von = 0; for (let i = 0; i <= s.length; i += 1) { if (s[i] === '(') tiefe += 1; else if (s[i] === ')') tiefe -= 1; else if (i === s.length || (s[i] === ',' && !tiefe)) { out.push(s.slice(von, i).trim().replace(/\s+/g, ' ')); von = i + 1; } } return out; };
  const bloecke = (f) => { const css = lies(f).replace(/\/\*[\s\S]*?\*\//g, ''), out = []; for (const m of css.matchAll(/@media([^{]+)\{/g)) { let tiefe = 1, j = m.index + m[0].length; const i = j; for (; tiefe && j < css.length; j += 1) tiefe += css[j] === '{' ? 1 : css[j] === '}' ? -1 : 0; out.push({ wann: m[1].trim(), regeln: [...css.slice(i, j - 1).matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((r) => [komma(r[1]), r[2].trim().replace(/\s+/g, ' ')]) }); } return out; };
  ok('the phone shell has three ranges', teile.length === 3 && teile[0] === '(max-width: 900px)', teile);
  for (const [f, unten] of [['styles/global.css', teile[0]], ['styles/runde/boegen.css', '(min-width: 700px) and (max-width: 900px)'], ['styles/runde/heute.css', teile[0]]]) {
    const b = bloecke(f), i = b.findIndex((x) => x.wann === weiter), oben = b[i], davor = b[i - 1], ohne = (r) => J([r[0].map((s) => s.replace(/^:where\(\.m-shell\) /, '')), r[1]]);
    ok(`${f}: the rules for the phone shell beyond 900 px stand once, right after those up to 900 px`, i > 0 && b.filter((x) => x.wann === weiter).length === 1 && davor.wann === unten, b.map((x) => x.wann));
    ok(`${f}: they say the same, and only inside the phone shell (no weight added)`, !!oben && oben.regeln.length > 0 && oben.regeln.every((r) => r[0].every((s) => s.startsWith(':where(.m-shell) '))) && J(oben.regeln.map(ohne)) === J(davor.regeln.map((r) => J(r))), oben?.regeln.length); }
  // (every other stylesheet of the app: a block that ends at 900 px is a rule of the phone shell and needs its twin; head and picture of the year book have theirs)
  const alle = fs.readdirSync(new URL('../src/styles/', import.meta.url), { recursive: true }).map((f) => `styles/${String(f).replaceAll('\\', '/')}`).filter((f) => f.endsWith('.css')).sort();
  const allein = alle.flatMap((f) => { const b = bloecke(f); return b.filter((x, i) => x.wann.includes('(max-width: 900px)') && !x.wann.includes('(max-width: 1100px)') && b[i + 1]?.wann !== weiter).map((x) => `${f}: ${x.wann}`); });
  ok('no other block of the app ends at 900 px without its twin', allein.length === 0, allein);
  { const b = bloecke('styles/runde/archiv.css'), paare = b.map((x, i) => [x, b[i + 1]]).filter(([x]) => x.wann.includes('(max-width: 900px)')), ohne = (r) => J([r[0].map((s) => s.replace(/^:where\(\.m-shell\) /, '')), r[1]]);
    ok('runde/archiv.css: head and picture of the year book say beyond 900 px what they say below, and only inside the phone shell', paare.length === 2 && paare.every(([unten, oben]) => oben?.wann === weiter && oben.regeln.length > 0 && oben.regeln.every((r) => r[0].every((s) => /^(:where\(\.m-shell\)|\.m-shell) /.test(s))) && J(oben.regeln.map(ohne)) === J(unten.regeln.map((r) => J(r)))), paare.map(([unten, oben]) => [unten.wann, oben?.wann])); }
  ok('the shell stays while a sheet or the search is open (turning a tablet loses nothing typed)', lies('App.tsx').includes('useHeld(useMedia(MOBILE_QUERY), !!sheet || commandOpen)')); }
// (package „ersterdruck“) „Neu“ in a workshop without a printer or without a spool: no tile is locked, none leads nowhere
{ const neu = lies('mobile/NeuBogen.tsx');
  ok('without a printer „Druckdatei öffnen“ asks for no file and says why; with one the file field stands there', /const drucker = s\.devices\.some\(\(d\) => d\.kind === 'drucker'\)/.test(neu) && /\{drucker \? <Dateiwahl onDatei=\{\(datei\) => s\.openSheet\(\{ kind: 'neuerDruck', titel, datei \}\)\} \/> : <button type="button" className="datei-leise" aria-label="[^"]+" onClick=\{\(\) => s\.openSheet\(\{ kind: 'neuerDruck', titel \}\)\} \/>\}/.test(neu) && neu.includes("drucker ? 'Füllt einen Druck von selbst aus.' : 'Braucht zuerst einen Drucker.'") && (neu.match(/<Dateiwahl\b/g) ?? []).length === 1);
  ok('without a spool the tile is not locked: it leads to a new one, and the typed words wait', !/m-kachel" disabled/.test(neu) && /\{spools\.length \? <button[^\n]+<b>Verbrauch<\/b>[^\n]+\n\s*: <button type="button" className="glass m-kachel" onClick=\{\(\) => \{ liegt = wort; s\.openSheet\(\{ kind: 'spule' \}\); \}\}><ISpool \/><b>Rolle<\/b><span>\{s\.spools\.length \? 'neue anlegen' : 'die erste anlegen'\}<\/span><\/button>\}/.test(neu)); }
console.log(bad ? `\n${bad} FAIL` : '\nall cases OK'); process.exit(bad ? 1 : 0);
