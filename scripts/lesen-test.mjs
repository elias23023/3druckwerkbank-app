// node scripts/lesen-test.mjs   who only reads (src/lib/lesen.ts), without a browser: the one answer "may this person write?",
// which sheets edit the workshop, and which part of such a sheet a reader keeps. Read as text: the sheet kinds of src/store.ts
// (a new kind must be decided here), the list FREE of the store's reader guard (a new free action must be decided here), and the
// places that must keep asking this one file (the guard, the sheet, the chip).
import fs from 'node:fs';
const L = await import('../src/lib/lesen.ts');
const { setLeser, leserJetzt, darfSchreiben, horcheLeser, leserSatz, LESE_ZEILE, LESE_GRUND, BEARBEITEN, gemerkterLeser, bogenBearbeitet, bogenNurZumSchreiben, sperre } = L;
let bad = 0; const ok = (name, good, info = '') => { if (!good) bad += 1; console.log(`${good ? 'OK  ' : 'FAIL'} ${name} ${good ? '' : typeof info === 'string' ? info : JSON.stringify(info)}`); };
const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');

// ---- one answer ----
ok('at the start everyone writes (not signed in, the example workshop, the own workshop)', darfSchreiben() && leserJetzt() === null);
let told = 0; const off = horcheLeser(() => { told += 1; });
setLeser({ name: 'Gartenteam', von: 'Mara' });
ok('a reader is handed in: nobody writes, listeners hear it once', !darfSchreiben() && leserJetzt()?.name === 'Gartenteam' && told === 1, told);
setLeser({ name: 'Gartenteam', von: 'Mara' });
ok('the same reader again: nothing is told (no redraw every second)', told === 1, told);
setLeser({ name: 'Gartenteam', von: '' }); ok('the owner is not known yet: told, still a reader', told === 2 && !darfSchreiben());
setLeser(null); setLeser(null);
ok('back to writing: told once', darfSchreiben() && told === 3, told); off();
ok('the hint names the workshop and who can change it', leserSatz({ name: 'Gartenteam', von: 'Mara' }) === 'Du liest in „Gartenteam“ nur mit. Ändern kann Mara.' && leserSatz({ name: 'Gartenteam', von: '' }) === 'Du liest in „Gartenteam“ nur mit.');
ok('the line of a sheet and the short reason: German, no exclamation mark', /^Du liest in dieser Werkstatt mit\./.test(LESE_ZEILE) && !/!/.test(LESE_ZEILE + LESE_GRUND) && LESE_GRUND === 'Nur lesen');

const G = gemerkterLeser; const zul = { userId: 7, id: 3, name: 'Gartenteam', role: 'reader' };
ok('no list yet (start, no connection): the reader is remembered for the copy in this browser', JSON.stringify(G(7, { userId: 7, wid: 3 }, zul, 'Mara')) === JSON.stringify({ name: 'Gartenteam', von: 'Mara' }));
ok('... and nobody else: another account, another workshop, a writer, nothing kept', [G(8, { userId: 7, wid: 3 }, zul), G(7, { userId: 8, wid: 3 }, zul), G(7, { userId: 7, wid: 4 }, zul), G(7, { userId: 7, wid: 3 }, { ...zul, role: 'editor' }), G(7, null, zul), G(7, { userId: 7, wid: 3 }, null), G(undefined, { userId: 7, wid: 3 }, zul), G(7, { userId: 7, wid: 3 }, { ...zul, userId: 8 })].every((x) => x === null));
ok('the record of the sync has the name and the fields this reads', /beleg: '3druckwerkbank:live'/.test(read('src/store.ts')) && /interface Meta \{\s*userId: number; wid: number;/.test(read('src/lib/live.ts')) && /KOPIE = '3druckwerkbank:live'/.test(read('src/ui/Bereich.tsx')));

// ---- which sheets edit ----
const store = read('src/store.ts');
const kinds = [...store.slice(store.indexOf('export type SheetKind'), store.indexOf('interface UiState')).matchAll(/kind: '([a-zA-Z]+)'/g)].map((m) => m[1]);
const OWN = ['einstellungen', 'ueber', 'hinweise', 'konto', 'bereich', 'menue', 'ort', 'inseln', 'jahrbuch', 'materialrat', 'datenschutz', 'werkstatt'];   // a reader's own, or only a way somewhere
ok('the sheet kinds are read from the store', kinds.length >= 20 && kinds.includes('projektForm') && kinds.includes('werkstatt'), kinds);
ok('every sheet kind is decided: it edits the workshop, or it is a reader\'s own', kinds.every((k) => BEARBEITEN.has(k) !== OWN.includes(k)), kinds.filter((k) => BEARBEITEN.has(k) === OWN.includes(k)));
ok('no kind is named that the store does not know', [...BEARBEITEN, ...OWN].every((k) => kinds.includes(k)), [...BEARBEITEN, ...OWN].filter((k) => !kinds.includes(k)));
ok('bogenBearbeitet: forms yes, settings and no sheet no', bogenBearbeitet('spule') && bogenBearbeitet('projektDetail') && !bogenBearbeitet('einstellungen') && !bogenBearbeitet(undefined) && !bogenBearbeitet(null));

const N = bogenNurZumSchreiben;
ok('an empty form for something new, planning a print, closing a project: nothing to read, the tap gets the sentence', N({ kind: 'projektForm' }) && N({ kind: 'spule' }) && N({ kind: 'fach', deviceId: 'd', index: 1 }) && N({ kind: 'geraetForm', deviceKind: 'drucker' }) && N({ kind: 'version', projectId: 'p' }) && N({ kind: 'neuerDruck', projectId: 'p', aendern: 'x' }) && N({ kind: 'abschliessen', projectId: 'p' }) && N({ kind: 'neu' }));
ok('the form of an entry that exists opens to be read', !N({ kind: 'projektForm', projectId: 'p' }) && !N({ kind: 'spule', spoolId: 's' }) && !N({ kind: 'geraetForm', deviceId: 'd' }) && !N({ kind: 'version', projectId: 'p', versionId: 'v' }) && ['druck', 'bericht', 'geraet', 'geraete', 'projektDetail', ...OWN].every((kind) => !N({ kind })));
ok('the store asks it before it opens a sheet', /bogenNurZumSchreiben\(sheet\)\) stop\(note\)/.test(store));

// ---- the rule inside such a sheet ----
const t = (p) => sperre({ tag: 'button', cls: [], ort: 'inhalt', ...p });
ok('text fields are read-only, not disabled (their text can be marked)', ['text', 'number', 'date', 'time', 'url', 'email', undefined].every((type) => t({ tag: 'input', type }) === 'lesen') && t({ tag: 'textarea' }) === 'lesen');
ok('ticks, sliders, file fields and lists are disabled', ['checkbox', 'radio', 'range', 'file', 'color'].every((type) => t({ tag: 'input', type }) === 'zu') && t({ tag: 'select' }) === 'zu');
ok('a search field and a hidden field stay', t({ tag: 'input', type: 'search' }) === null && t({ tag: 'input', type: 'hidden' }) === null);
ok('the head (close) and the question stay', t({ ort: 'kopf', cls: ['btn', 'btn--icon', 'btn--ghost'] }) === null && t({ ort: 'frage', cls: ['btn', 'btn--danger'] }) === null);
ok('foot: saving and deleting are locked', t({ ort: 'fuss', cls: ['btn', 'btn--primary'] }) === 'zu' && t({ ort: 'fuss', cls: ['btn', 'btn--ghost', 'btn--danger'] }) === 'zu' && t({ ort: 'fuss', cls: ['btn', 'btn--danger'] }) === 'zu');
ok('foot: a plain button is locked too (safe by default)', t({ ort: 'fuss', cls: ['btn'] }) === 'zu');
ok('foot: "Abbrechen", "Schließen", "Fertig" stay', t({ ort: 'fuss', cls: ['btn', 'btn--ghost'] }) === null && t({ ort: 'fuss', cls: ['btn', 'btn--ghost', 'grow'] }) === null);
ok('body: a button that does something is locked, also a quiet one', t({ cls: ['btn', 'btn--sm'] }) === 'zu' && t({ cls: ['btn', 'btn--icon', 'btn--ghost'] }) === 'zu' && t({ cls: ['pill', 'xs'] }) === 'zu');
ok('body: tabs and folds stay', t({ reiter: true, cls: ['on'] }) === null && t({ falte: true, cls: ['link', 'xs'] }) === null && t({ falte: true, cls: ['btn', 'btn--sm'] }) === null);
ok('body: a choice of the form and a tick (aria-pressed outside tabs) are locked', t({ cls: ['tile', 'on'] }) === 'zu' && t({ cls: ['check', 'check--on'] }) === 'zu' && t({ cls: ['pill', 'pill--on'] }) === 'zu');
ok('body: links and rows that open what they name stay', ['link', 'item', 'dev-row', 'rollenleben__zeile'].every((c) => t({ cls: [c] }) === null));
ok('data-lesen="frei" keeps anything, fields included', t({ frei: true, cls: ['btn'] }) === null && t({ frei: true, ort: 'fuss', cls: ['btn', 'btn--primary'] }) === null && t({ frei: true, tag: 'input', type: 'text' }) === null);
ok('data-lesen="zu" locks a button whatever it looks like (a fold, a tab, a quiet foot button)', t({ zu: true, falte: true, cls: ['btn', 'btn--ghost', 'btn--danger'] }) === 'zu' && t({ zu: true, reiter: true }) === 'zu' && t({ zu: true, ort: 'fuss', cls: ['btn', 'btn--ghost'] }) === 'zu');

// ---- the places that must ask this file ----
const free = store.match(/const FREE = new Set\(\[([^\]]*)\]\)/)?.[1].match(/'([a-zA-Z]+)'/g)?.map((x) => x.slice(1, -1)) ?? [];
const FREI = ['openSheet', 'closeSheet', 'setCommand', 'applyCloudState', 'applyLive', 'setDraft', 'clearDraft', 'toast', 'pauseUndo', 'setSettings', 'setLocation', 'setWeather', 'exportJson', 'touchRecent', 'spotlight'];
ok('the guard\'s FREE list is exactly what never touches a shared entry (a new free action is decided here)', free.length === FREI.length && FREI.every((k) => free.includes(k)), free.filter((k) => !FREI.includes(k)).concat(FREI.filter((k) => !free.includes(k))));
for (const k of ['postponeTask', 'startDrying', 'retireSpool', 'updatePrint', 'duplicateProject', 'cancelPrint', 'reopenProject', 'importPrint', 'undo']) ok(`${k} is an action of the store and closed to a reader`, store.includes(`${k}:`) && !free.includes(k), free);
ok('the guard asks src/lib/lesen.ts at every call and keeps no answer of its own', /leserJetzt\(\)/.test(store.slice(store.indexOf('// ---- reader guard ----'))) && !/let readerNote\b/.test(store) && !/setReaderNote/.test(store));
ok('the guard says its sentence once while it stands (not one hint per tap)', /ui\.toast\?\.text !== note/.test(store));
const bereich = read('src/ui/Bereich.tsx'); const sheet = read('src/ui/Sheet.tsx');
ok('the chip hands the reader in, with the role from the list of workshops', /rolle === 'reader' \? \{ name, von \} : gemerkt/.test(bereich) && /rolleOffen\(ws\.live\)/.test(bereich) && (bereich.match(/setLeser\(/g) ?? []).length === 2 && !/setReaderNote/.test(bereich));
ok('the chip that goes with its shell is done before the new one speaks (layout clean-up: a turned tablet lost the lock)', /useLayoutEffect\(\(\) => \(\) => setLeser\(null\), \[\]\)/.test(bereich));
ok('the sheet shows the line, locks through sperreAn and never asks a reader', sheet.includes('LESE_ZEILE') && sheet.includes('sperreAn(') && /direct = useRef\(!!sofort \|\| nurLesen\)/.test(sheet) && /direct\.current = !!sofort \|\| nurLesen/.test(sheet));
console.log(bad ? `\n${bad} FAILED` : '\nall passed'); process.exit(bad ? 1 : 0);
