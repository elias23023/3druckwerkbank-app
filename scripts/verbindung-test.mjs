// node scripts/verbindung-test.mjs   which sign the account button shows in which state, which sentence a failed call gets, and
// how two stands of a workshop are told apart (src/lib/verbindung.ts), without a browser. The sentences of the sync that the
// helper recognises are read from src/lib/syncBatch.ts and src/lib/live.ts, so a changed wording there is noticed here. Also the
// two decisions src/lib/cloud.ts takes with it (`serverWeg`, `fremdeKopie`) and, read as text, the places there that must keep
// using them (a session that ended, another account on the private site, the backup copy).
import fs from 'node:fs';
const v = await import('../src/lib/verbindung.ts');
const { zeichen, fehlerSatz, abgleichSatz, istAblehnung, abgelehnt, eintraege, vergleich, unterschiedSatz, folgeSatz, zahlenSatz, nameVon, namenSatz, serverWeg, fremdeKopie, kopieNachSitzung, kopieNachAbmelden, NETZ } = v;
let bad = 0; const ok = (name, good, info = '') => { if (!good) bad += 1; console.log(`${good ? 'OK  ' : 'FAIL'} ${name} ${good ? '' : typeof info === 'string' ? info : JSON.stringify(info)}`); };
const J = (x) => JSON.stringify(x);
const lage = (p) => ({ ready: true, reach: 'ok', user: true, known: true, demo: false, status: 'bereit', ...p });

// ---- the sign ----
let z = zeichen(lage({ ready: false }));
ok('not asked yet: no sign, no sentence', z.art === 'kein' && z.satz === '' && !z.laut, J(z));
z = zeichen(lage({ reach: 'ohne', user: false, known: false }));
ok('no account service on this page: no sign', z.art === 'kein' && z.satz === '', J(z));
z = zeichen(lage({ user: false, known: false }));
ok('signed out: no sign, "Nicht angemeldet."', z.art === 'kein' && z.satz === 'Nicht angemeldet.' && !z.laut, J(z));
z = zeichen(lage({}));
ok('signed in, everything saved: the tick, not announced', z.art === 'gespeichert' && z.satz === 'Alles gespeichert.' && !z.laut, J(z));
for (const [status, satz] of [['speichert', 'Speichert …'], ['lädt', 'Lädt deinen Stand …']]) { z = zeichen(lage({ status })); ok(`${status}: three dots, not announced`, z.art === 'speichert' && z.satz === satz && !z.laut, J(z)); }
z = zeichen(lage({ demo: true, status: 'aus' }));
ok('the example workshop: no sign, it says that nothing goes to the account', z.art === 'kein' && /Beispiel-Werkstatt wird nicht im Konto gespeichert/.test(z.satz), J(z));
z = zeichen(lage({ status: 'aus' }));
ok('signed in, the sync has not begun: no sign yet', z.art === 'kein' && z.satz === '', J(z));
// no connection: never "signed out"
ok('the account\'s workshop never fitted in here and the server is away: it says where the workshop is', /liegt im Konto und ist gerade nicht erreichbar/.test(zeichen(lage({ reach: 'weg', user: false, known: true, status: 'aus', leer: true })).satz));
z = zeichen(lage({ reach: 'weg', user: false, known: true, status: 'aus' }));
ok('server away at the start, an account is known here: "no connection", announced, never "Nicht angemeldet"', z.art === 'getrennt' && /^Keine Verbindung zum Konto\./.test(z.satz) && z.laut && !/angemeldet/.test(z.satz), J(z));
z = zeichen(lage({ reach: 'weg', user: false, known: false, status: 'aus' }));
ok('server away at the start, nobody known: no sign, the sentence says the server is away', z.art === 'kein' && z.satz === 'Der Server ist gerade nicht erreichbar.', J(z));
z = zeichen(lage({ reach: 'weg' }));
ok('signed in, connection lost: changes wait here', z.art === 'getrennt' && z.satz === 'Keine Verbindung. Was du änderst, wartet in diesem Browser.' && z.laut, J(z));
z = zeichen(lage({ reach: 'weg', waiting: 1 }));
ok('… with the number when the sync knows it (one)', z.satz === 'Keine Verbindung. 1 Änderung wartet in diesem Browser.', J(z));
z = zeichen(lage({ reach: 'weg', status: 'fehler', waiting: 3, error: 'x' }));
ok('… (several), and "away" wins over whatever the last call said', z.art === 'getrennt' && z.satz === 'Keine Verbindung. 3 Änderungen warten in diesem Browser.', J(z));
// something needs the user
z = zeichen(lage({ status: 'konflikt' }));
ok('two stands: needs the user, announced', z.art === 'braucht' && /^Zwei Stände deiner Werkstatt\./.test(z.satz) && z.laut, J(z));
z = zeichen(lage({ status: 'konflikt', reach: 'weg' }));
ok('two stands win over "no connection" (nothing is sent before the choice anyway)', z.art === 'braucht', J(z));
z = zeichen(lage({ user: false, known: true, status: 'aus' }));
ok('the session ended elsewhere (server answers, no session, never signed out here): needs the user', z.art === 'braucht' && /^Du bist nicht mehr angemeldet\./.test(z.satz) && z.laut, J(z));
const REF1 = 'Noch nicht im Konto gespeichert: Projekt „Gartenhaus“. Der Eintrag ist zu groß. Bitte entferne Fotos daraus.';
z = zeichen(lage({ status: 'fehler', error: REF1 }));
ok('one refused entry (read from the sentence)', z.art === 'braucht' && /^1 Eintrag ist noch nicht im Konto\./.test(z.satz), J(z));
z = zeichen(lage({ status: 'fehler', error: `${REF1} Weitere offene Einträge: 2.` }));
ok('three refused entries (read from the sentence)', /^3 Einträge sind noch nicht im Konto\./.test(z.satz), J(z));
z = zeichen(lage({ status: 'fehler', error: REF1, refused: 5 }));
ok('the list of the live sync wins over the sentence', /^5 Einträge sind/.test(z.satz), J(z));
z = zeichen(lage({ status: 'fehler', error: 'Der Server ist gerade nicht bereit. Deine Änderungen bleiben in diesem Browser. Der nächste Versuch folgt von selbst.' }));
ok('an error the sync tries again by itself: "interrupted", not "needs you"', z.art === 'getrennt' && /^Der Abgleich ist unterbrochen\./.test(z.satz), J(z));
z = zeichen(lage({ status: 'fehler', error: 'Datenbank nicht erreichbar. Neuer Versuch folgt automatisch.' }));
ok('… the older wording of the same', z.art === 'getrennt', J(z));
z = zeichen(lage({ status: 'fehler', error: 'Keine Werkstatt gefunden.' }));
ok('an error that does not heal by itself: needs the user', z.art === 'braucht' && z.satz === 'Der Abgleich steht. Sieh im Konto nach.', J(z));
// every state has a sentence unless there is nothing to say, and only the two loud kinds are announced
for (const status of ['aus', 'bereit', 'lädt', 'speichert', 'fehler', 'konflikt']) for (const reach of ['ok', 'weg', 'ohne']) for (const user of [true, false]) for (const known of [true, false]) {
  const x = zeichen(lage({ status, reach, user, known }));
  if (x.laut !== (x.art === 'getrennt' || x.art === 'braucht')) ok(`announced exactly when the sign is "getrennt" or "braucht" (${status}, ${reach}, ${user}, ${known})`, false, J(x));
  if (x.art !== 'kein' && !x.satz) ok(`a sign without a sentence (${status}, ${reach}, ${user}, ${known})`, false, J(x));
  if (!user && reach === 'weg' && /Nicht angemeldet/.test(x.satz)) ok('never "Nicht angemeldet" while the server is away', false, J(x));
}
ok('all 72 combinations: a sign always has a sentence; "getrennt" and "braucht" are announced, nothing else', true);

// ---- the sentences of the sync that are recognised here are the ones the sync writes ----
const batch = fs.readFileSync(new URL('../src/lib/syncBatch.ts', import.meta.url), 'utf8'); const live = fs.readFileSync(new URL('../src/lib/live.ts', import.meta.url), 'utf8');
ok('src/lib/syncBatch.ts still begins the sentence of a refused entry with "Noch nicht im Konto gespeichert"', batch.includes("'Noch nicht im Konto gespeichert") || batch.includes('`Noch nicht im Konto gespeichert'));
ok('… and counts the others with "Weitere offene Einträge: n."', /Weitere offene Einträge: \$\{more\}\./.test(batch));
ok('the sentence of an error that is tried again ends with a wording recognised here', /Der nächste Versuch folgt von selbst\./.test(batch) || /Neuer Versuch folgt automatisch\./.test(live));
ok('istAblehnung / abgelehnt', istAblehnung(REF1) && !istAblehnung('Keine Verbindung zum Server.') && !istAblehnung(undefined) && abgelehnt(REF1) === 1 && abgelehnt(`${REF1} Weitere offene Einträge: 4.`) === 5 && abgelehnt('x') === 0 && abgelehnt('x', 2) === 2);

// ---- what a failed call says ----
ok('no answer at all (kind "netz")', fehlerSatz({ kind: 'netz', message: NETZ }) === 'Keine Verbindung zum Server. Prüfe das Netz und versuche es noch einmal.');
for (const roh of ['Failed to fetch', 'NetworkError when attempting to fetch resource.', 'Load failed']) ok(`the browser's own words never show ("${roh}")`, fehlerSatz(new TypeError(roh)) === 'Keine Verbindung zum Server. Prüfe das Netz und versuche es noch einmal.', fehlerSatz(new TypeError(roh)));
ok('the page of a proxy instead of the server (502)', fehlerSatz({ kind: 'no_api', status: 502, message: 'Der Server antwortet gerade nicht.' }) === 'Der Server antwortet gerade nicht. Versuche es in einer Minute noch einmal.');
ok('the app\'s own page where the API should be (200)', /Der Konto-Dienst dieser Seite antwortet nicht\./.test(fehlerSatz({ kind: 'no_api', status: 200 })));
ok('503 "db": not ready, try in a minute', fehlerSatz({ status: 503, kind: 'db', message: 'Datenbank nicht erreichbar.' }) === 'Der Server ist gerade nicht bereit. Versuche es in einer Minute noch einmal.');
ok('the server\'s own sentences stay (wrong password)', fehlerSatz({ status: 403, kind: 'credentials', message: 'E-Mail oder Passwort stimmen nicht.' }) === 'E-Mail oder Passwort stimmen nicht.');
ok('… (too many tries)', fehlerSatz({ status: 429, kind: 'rate', message: 'Zu viele Versuche. Bitte in einigen Minuten noch einmal.' }) === 'Zu viele Versuche. Bitte in einigen Minuten noch einmal.');
ok('a message without a full stop gets one', fehlerSatz({ status: 400, message: 'Ungültige Anfrage' }) === 'Ungültige Anfrage.');
ok('"Fehler 500" is no sentence', fehlerSatz({ status: 500, message: 'Fehler 500' }) === 'Der Server hat einen Fehler gemeldet. Versuche es später noch einmal.');
ok('nothing known at all', fehlerSatz(null) === 'Keine Verbindung zum Server. Prüfe das Netz und versuche es noch einmal.' && fehlerSatz({ status: 400 }) === 'Das hat nicht geklappt. Versuche es noch einmal.');
ok('a full browser storage keeps its own sentence', fehlerSatz({ kind: 'speicher', message: 'Es wurde nichts ersetzt.' }) === 'Es wurde nichts ersetzt.');

// ---- a question to /health that failed: away for now, or no account service on this page ----
ok('no answer at all: away', serverWeg({ kind: 'netz', message: NETZ }, false) && serverWeg(new TypeError('Failed to fetch'), false) && serverWeg(null, false));
ok('a 5xx, with or without JSON (the CDN\'s 502, 503 "db"): away', serverWeg({ kind: 'no_api', status: 502 }, false) && serverWeg({ kind: 'db', status: 503 }, false) && serverWeg({ kind: '', status: 500 }, true));
ok('the server says "not configured": no service, also after it had answered', !serverWeg({ kind: 'not_configured', status: 503 }, false) && !serverWeg({ kind: 'not_configured', status: 503 }, true));
ok('first load, a 200 without JSON (the static site) or a 404: no service', !serverWeg({ kind: 'no_api', status: 200 }, false) && !serverWeg({ kind: 'no_api', status: 404 }, false));
ok('the server has answered as set up in this page load: a foreign 200/403/404/429 page is "away", never "no service"', [200, 403, 404, 429].every((status) => serverWeg({ kind: 'no_api', status }, true)) && serverWeg({ kind: 'rate', status: 429 }, true));

// ---- private site: whose copy lies in this browser when somebody signs in ----
ok('nothing remembered here: nobody else\'s', !fremdeKopie(7, null, null) && !fremdeKopie(7, undefined, undefined) && !fremdeKopie(7, {}, {}));
ok('the same account comes back after its session ended: the copy stays', !fremdeKopie(7, { id: 7, email: 'a@example.com' }, { userId: 7, wid: 3 }) && !fremdeKopie(7, { id: 7 }, null) && !fremdeKopie(7, null, { userId: 7 }));
ok('another account signs in: the copy is somebody else\'s (the remembered account says so)', fremdeKopie(8, { id: 7, email: 'a@example.com' }, null) && fremdeKopie(8, { id: 7 }, { userId: 7 }));
ok('… or the record of the sync says so (the account was forgotten with "Ohne Konto weiterarbeiten", or the copy is older than this build)', fremdeKopie(8, null, { userId: 7, wid: 3 }) && fremdeKopie(8, { id: 8 }, { userId: 7 }));
ok('a record that names no account (broken, a text instead of a number) is nobody else\'s', !fremdeKopie(8, { id: '7' }, { userId: '7' }) && !fremdeKopie(8, { id: null }, { wid: 3 }));

// ---- when the copy in this browser goes ----
const ende_ = (x) => J(kopieNachSitzung({ privat: true, war: true, bekannt: true, behalten: false, ...x }));
ok('private site, the session ended elsewhere: the copy goes, the gate says that the session is over', ende_({}) === '{"bleibt":false,"tor":"sitzung"}', ende_({}));
ok('… with the switch it stays, and the gate says the same', ende_({ behalten: true }) === '{"bleibt":true,"tor":"sitzung"}', ende_({ behalten: true }));
ok('… signed out in another tab: it goes, whatever the switch says', [false, true].every((behalten) => ende_({ bekannt: false, behalten }) === '{"bleibt":false,"tor":"abgemeldet"}'));
ok('nobody was signed in in this tab, or the site is open to all: nothing goes and nobody is sent to a gate', [{ war: false }, { privat: false }, { privat: false, bekannt: false }, { privat: false, war: false, behalten: true }].every((x) => ende_(x) === '{"bleibt":true}'));
ok('by hand: private site everything, elsewhere only the workshop of somebody else', kopieNachAbmelden(true, false) === 'alles' && kopieNachAbmelden(true, true) === 'alles' && kopieNachAbmelden(false, true) === 'fremde' && kopieNachAbmelden(false, false) === 'nichts');

// ---- the places in src/lib/cloud.ts that use the two (read as text: the file needs a browser) ----
const cloud = fs.readFileSync(new URL('../src/lib/cloud.ts', import.meta.url), 'utf8');
const teil = (von, bis) => { const a = cloud.indexOf(von); const b = a < 0 ? -1 : cloud.indexOf(bis, a); return a < 0 || b < 0 ? '' : cloud.slice(a, b); };
const health = teil('export function askHealth()', 'export function loadHealth()');
ok('askHealth decides "away" with serverWeg and what the server said before', /serverWeg\(e, auth\.configured\)/.test(health), health.slice(0, 200));
ok('askHealth never passes the account that was signed in through `user` (a tab left open wrote it back after "Abmelden" elsewhere)', health.length > 0 && !/user: h\.user \?\?/.test(health) && /\.\.\.\(h\.user && !stale \? \{ user: h\.user \} : \{\}\)/.test(health));
const ende = teil('function sessionEnded()', 'export function forgetAccount()');
// (the owner's call, not decided yet: KEEP_AFTER_ENDED. false: the workshop goes as it always did, the gate is told why)
ok('a session that ended on the private site: the workshop goes unless the switch says to keep it, and the gate learns that nobody signed out here', /kopieNachSitzung\(\{ privat: privateSite, war: was, bekannt: !!readKnown\(\), behalten: KEEP_AFTER_ENDED \}\);\s*if \(kopie\.tor\) \{ if \(kopie\.bleibt\) backToGate\(\); else leavePrivate\(kopie\.tor\); return; \}/.test(ende) && /const KEEP_AFTER_ENDED = false;/.test(cloud), ende.slice(0, 300));
ok('… and a tab whose account was forgotten in another tab forgets it too', /if \(!k && auth\.last\) setAuth\(\{ last: null \}\)/.test(ende));
const setzt = teil('const setAuth = ', 'export function useAuth()');
ok('another account signing in on the private site: the copy goes before anybody counts as signed in', /if \(patch\.user && privateSite && fremdeKopie\(patch\.user\.id, readKnown\(\), copyMark\(\)\) && wipePrivate\(\)\)/.test(setzt) && setzt.indexOf('wipePrivate()') < setzt.indexOf('writeKnown(k)'), setzt.slice(0, 300));
ok('the account is remembered when it arrives, not with every answer that names it again (a tab left open wrote it back after "Abmelden" in another tab)', /if \(auth\.user\?\.id !== k\.id\) writeKnown\(k\);/.test(setzt) && (setzt.match(/writeKnown\(/g) ?? []).length === 1, setzt.slice(-700));
const horcht = teil("window.addEventListener('storage', (e) => {\n    if (e.key !== KONTO_KEY", '/** Beim ersten Einbinden einmal laden. */');
ok('the account forgotten in another tab: this tab asks the server, on the private site it loads anew and writes nothing before; it removes nothing itself', /era \+= 1;/.test(horcht) && /if \(privateSite \|\| !auth\.ready\) \{ Storage\.prototype\.setItem = [^\n]*location\.reload\(\); return; \}/.test(horcht) && /void askHealth\(\)/.test(horcht) && !/removeItem|writeKnown|wipePrivate/.test(horcht), horcht);
const tor = teil('function backToGate()', 'export function saveWarning()');
ok('the two marks for the gate: "#abgemeldet" after a sign-out by hand, "#sitzung" after a session that ended; keeping the copy removes nothing', /'\/#sitzung'/.test(tor) && !/removeItem|wipePrivate/.test(tor) && /function leavePrivate\(mark: 'abgemeldet' \| 'sitzung' = 'abgemeldet'\)/.test(cloud) && /'\/#' \+ mark/.test(teil('function leavePrivate(', 'function backToGate()')));
ok('the account is compared by its id, never by the object (every answer of /health brings a new one)', !/account !== auth\.user/.test(cloud) && (cloud.match(/account\?\.id !== auth\.user\?\.id/g) ?? []).length === 2 && /account\.id !== auth\.user\?\.id/.test(cloud));
const zurueck = teil('export function restoreBackup(', 'export async function flushSync()');
ok('restoreBackup: the stand of now is stored and read back before the old copy replaces it', /if \(!keepBackup\('vor dem Wiederherstellen', snapshot\(\), b\.place, b\.key\)\) \{[^}]*return false; \}/.test(zurueck) && zurueck.indexOf('keepBackup(') < zurueck.indexOf('applyCloudState(b.state)') && /return localStorage\.getItem\(key\) === text; \} catch \{ return false;/.test(teil('function keepBackup(', 'function backupLocal(')), zurueck.slice(-500));
// (ausdauer-5) the browser asks before a page goes that could not write, unless the account has it all
ok('a full storage: the browser asks before the page goes, not where the account has it all', /addEventListener\('beforeunload', \(e\) => \{ if \(emptied \|\| !storeWriteFailed \|\| allInAccount\(\)\) return; flushStore\(true\); if \(storeWriteFailed\) e\.preventDefault\(\); \}\)/.test(cloud) && /if \(storeWriteFailed && !allInAccount\(\)\) return/.test(cloud));
const aus = teil('async function endSession(', 'export const signOutNote');
ok('"Überall abmelden" with a session that was gone: the end of a session, never "auf allen Geräten abgemeldet"', /status === 401\) \{[^\n]*sessionEnded\(\); \}\s*throw e;/.test(aus), aus.slice(-900));

// ---- the line of the sync in the account sheet ----
let s = abgleichSatz({ status: 'fehler', reach: 'weg', error: 'Failed to fetch Neuer Versuch folgt automatisch.' });
ok('no connection: one calm sentence, no "Fehler:", nothing English', s === 'Keine Verbindung. Deine Änderungen bleiben in diesem Browser und werden gesendet, sobald es wieder geht.', s);
s = abgleichSatz({ status: 'bereit', reach: 'weg' });
ok('… also while the sync itself has not noticed yet', /^Keine Verbindung\./.test(s), s);
s = abgleichSatz({ status: 'fehler', reach: 'ok', error: REF1 });
ok('a refused entry: which one, why, and where it lies', s === '1 Eintrag ist noch nicht im Konto: Projekt „Gartenhaus“. Der Eintrag ist zu groß. Bitte entferne Fotos daraus. Er liegt nur in diesem Browser.', s);
s = abgleichSatz({ status: 'fehler', reach: 'ok', error: 'Noch nicht im Konto gespeichert · Projekt „Gartenhaus“. Zu groß (3 MB). Weitere offene Einträge: 1.' });
ok('… the older wording with "·", two entries', s === '2 Einträge sind noch nicht im Konto: Projekt „Gartenhaus“. Zu groß (3 MB). Weitere offene Einträge: 1. Sie liegen nur in diesem Browser.', s);
s = abgleichSatz({ status: 'fehler', reach: 'ok', error: 'Der Server ist gerade nicht bereit. Deine Änderungen bleiben in diesem Browser. Der nächste Versuch folgt von selbst.' });
ok('the sync\'s own sentence is not doubled', s === 'Der Server ist gerade nicht bereit. Deine Änderungen bleiben in diesem Browser. Der nächste Versuch folgt von selbst.', s);
s = abgleichSatz({ status: 'fehler', reach: 'ok', error: 'Failed to fetch Neuer Versuch folgt automatisch.' });
ok('an older sentence with the browser\'s words is put into German', s === 'Keine Verbindung zum Server. Deine Änderungen bleiben in diesem Browser. Der nächste Versuch folgt von selbst.', s);
ok('two stands', abgleichSatz({ status: 'konflikt', reach: 'ok' }) === 'Auf diesem Gerät und im Konto liegen zwei verschiedene Stände.');
ok('nothing wrong: nothing to say', abgleichSatz({ status: 'bereit', reach: 'ok' }) === '');

// ---- two stands ----
const sp = (id, label) => ({ id, label, material: 'PLA', brand: 'Bambu Lab', colorName: 'Grün' });
const hier = eintraege({ projects: [{ id: 'p1', name: 'Gartenhaus mit Dach', updatedAt: '2026-12-28T18:10:00.000Z' }, { id: 'p9', name: 'Im Papierkorb', deletedAt: '2026-12-01T00:00:00.000Z', updatedAt: '2026-12-29T00:00:00.000Z' }], spools: [sp('s1', 'PLA Grün'), sp('s2', 'PETG Blau')], devices: [{ id: 'd1', name: 'Drucker oben', location: 'Keller' }], settings: { theme: 'hell' } });
const konto = eintraege({ projects: [{ id: 'p1', name: 'Gartenhaus', updatedAt: '2026-12-27T08:30:00.000Z' }], spools: [sp('s1', 'PLA Grün'), sp('s3', '')], devices: [{ id: 'd1', name: 'Drucker oben', location: 'Werkstatt' }, { id: 'd9', name: 'Trockner' }], tasks: 'kaputt' });
ok('eintraege: flat keys, settings and broken lists are no entries', J(Object.keys(hier)) === J(['projects/p1', 'projects/p9', 'devices/d1', 'spools/s1', 'spools/s2']) && Object.keys(konto).length === 5 && J(eintraege(null)) === '{}', J([Object.keys(hier), Object.keys(konto)]));
const g = vergleich(hier, konto);
ok('each side in plain numbers; a project in the bin does not count', g.hier.zahlen === '1 Projekt · 1 Gerät · 2 Rollen' && g.konto.zahlen === '1 Projekt · 2 Geräte · 2 Rollen', J([g.hier.zahlen, g.konto.zahlen]));
ok('the youngest change of a project per side (the bin does not count)', g.hier.geaendert === '2026-12-28T18:10:00.000Z' && g.konto.geaendert === '2026-12-27T08:30:00.000Z', J([g.hier.geaendert, g.konto.geaendert]));
ok('only here, only there, different, the same', J(g.nurHier.keys) === J(['spools/s2']) && J(g.nurKonto.keys) === J(['devices/d9', 'spools/s3']) && g.verschieden === 2 && g.gleich === 1, J(g));
ok('names: label, name; a spool without a label by brand, material and colour', J(g.nurHier.namen) === J(['PETG Blau']) && J(g.nurKonto.namen) === J(['Trockner', 'Bambu Lab PLA Grün']), J([g.nurHier.namen, g.nurKonto.namen]));
ok('the difference in sentences', unterschiedSatz(g) === 'Nur auf diesem Gerät: 1 Rolle („PETG Blau“). Nur im Konto: 1 Gerät und 1 Rolle („Trockner“, „Bambu Lab PLA Grün“). 2 Einträge gibt es auf beiden Seiten, aber verschieden. 1 Eintrag ist gleich.', unterschiedSatz(g));
ok('what keeping this device\'s stand costs', folgeSatz(g, 'hier') === 'Im Konto werden 1 Gerät und 1 Rolle entfernt („Trockner“, „Bambu Lab PLA Grün“) und 2 Einträge überschrieben, auch auf deinen anderen Geräten.', folgeSatz(g, 'hier'));
ok('what taking the account\'s stand costs', folgeSatz(g, 'konto') === 'Auf diesem Gerät werden 1 Rolle entfernt („PETG Blau“) und 2 Einträge überschrieben.', folgeSatz(g, 'konto'));
const eins = vergleich(eintraege({ spools: [sp('s1', 'A'), sp('s2', 'B')] }), eintraege({ spools: [sp('s1', 'A')] }));
ok('one single loss: singular', folgeSatz(eins, 'konto') === 'Auf diesem Gerät wird 1 Rolle entfernt („B“).' && folgeSatz(eins, 'hier') === 'Im Konto geht kein Eintrag verloren.', J([folgeSatz(eins, 'konto'), folgeSatz(eins, 'hier')]));
const gleich = vergleich(eintraege({ spools: [sp('s1', 'A')] }), eintraege({ spools: [sp('s1', 'A')] }));
ok('the same entries on both sides: nothing differs, nothing is lost', unterschiedSatz(gleich) === '1 Eintrag ist gleich.' && folgeSatz(gleich, 'hier') === 'Im Konto geht kein Eintrag verloren.');
const viele = { keys: ['spools/a', 'spools/b', 'spools/c', 'spools/d', 'spools/e'], namen: ['A', 'B', 'C'] };
ok('more than three names: the rest is counted', namenSatz(viele) === '„A“, „B“, „C“ und 2 weitere' && namenSatz({ keys: ['a/1', 'a/2', 'a/3', 'a/4'], namen: ['A', 'B', 'C'] }) === '„A“, „B“, „C“ und 1 weiterer');
ok('zahlenSatz: order of the app, "keine Einträge", in a sentence with "und"', zahlenSatz(['tasks/1', 'projects/1', 'tasks/2']) === '1 Projekt · 2 Aufgaben' && zahlenSatz([]) === 'keine Einträge' && zahlenSatz(['spools/1', 'devices/1', 'projects/1'], true) === '1 Projekt, 1 Gerät und 1 Rolle');
ok('nameVon: a long name is cut, an entry without any name is called by its kind', nameVon('projects/x', { name: 'x'.repeat(60) }).length === 40 && nameVon('appointments/x', {}) === 'Termin' && nameVon('energy/x', null) === 'Energiewert');

console.log(bad ? `\n${bad} FAILED` : '\nall passed');
process.exit(bad ? 1 : 0);
