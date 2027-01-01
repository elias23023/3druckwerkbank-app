import assert from 'node:assert/strict';
import { batches, connectionSentence, HintQueue, Refusals, refusalNotice, refusalReason, retryDelay, retrySentence, unsentKeys, withRole } from '../src/lib/syncBatch.ts';
import { entryTarget, lookAt } from '../src/lib/eintragZiel.ts';
const refused = new Refusals();
const project = {key:'projects/p', value:{ name:'Gartenhaus' }, text:'first'};
const spool = {key:'spools/s', value:{ label:'Rot' }, text:'red'};
const deletion = {key:'tasks/t', value:null};
const pending = [project,spool,deletion];
for (const error of [null, {}, {status:413}, {status:400,coll:'projects',id:'other'},
  {status:403,coll:'projects',id:'p'}, {status:500,coll:'projects',id:'p'}]) {
  const part = [...pending];
  assert.equal(refused.refuse(part,error),false);
  assert.deepEqual(part,pending);
}
const part = [...pending];
const error = {status:413,coll:'projects',id:'p',message:'Bitte Fotos verkleinern.'};
assert(refused.refuse(part,error));
assert(!refused.refuse(part,error));
assert.match(refused.message,/Projekt „Gartenhaus“.*Fotos/);
assert.deepEqual(part,[spool,deletion]);
assert.deepEqual(refused.eligible(pending),part);
assert(refused.refuse(part,{status:400,coll:'tasks',id:'t'}));
assert.deepEqual(refused.eligible(pending),[spool]);
assert.match(refused.message,/Weitere offene Einträge: 1/);
const changed = {...project,text:'second'};
assert.deepEqual(refused.eligible([changed,spool,deletion]),[changed,spool]);
assert.match(refused.message,/Aufgabe/);
refused.clear();
assert.deepEqual(refused.eligible(pending),pending);
assert.equal(refused.message,undefined);
console.log('OK Abgleich mit eindeutiger Ablehnung, Löschung, Korrektur und Werkstattwechsel');

// Five individually valid values with 3-byte UTF-8 characters exceed the server's 13 MiB request limit.
const many = Array.from({ length:5 }, (_,i) => {
  const value = { id:String(i), name:'Muster', description:'☀'.repeat(980000) };
  return { key:'projects/' + i, value, text:JSON.stringify(value) };
});
const requestBytes = ops => Buffer.byteLength(JSON.stringify({ client:'test', ops:ops.map(o => ({
  coll:'projects', id:o.value.id, value:o.value,
})) }));
assert(many.every(op => Buffer.byteLength(op.text) < 3 * 1024 * 1024));
assert(requestBytes(many) > 13 * 1024 * 1024);
const parts = [...batches(many)];
assert(parts.every(part => requestBytes(part) < 13 * 1024 * 1024));
assert.deepEqual(parts.flat(), many);
assert.deepEqual([...batches(Array(601).fill(deletion))].map(part => part.length), [300,300,1]);
assert.deepEqual([...batches([])], []);
assert.deepEqual([...batches(pending)], [pending]);
console.log('OK Mehrere große Einträge in Reihenfolge unter der Grenze für den gesamten Auftrag');

{
  const r = new Refusals(); const voll = { key:'tasks/a', value:{ title:'A' }, text:'a' }, falsch = { key:'tasks/b', value:{ title:'B' }, text:'b' };
  r.refuse([voll], { status:413, kind:'full', coll:'tasks', id:'a', message:'Die Werkstatt ist voll. Lösche etwas.' }); r.refuse([falsch], { status:400, coll:'tasks', id:'b', message:'x' }); r.fresh();
  assert.deepEqual(r.eligible([voll, falsch]), []); assert.equal(r.roomMade(), true); assert.deepEqual(r.eligible([voll, falsch]), [voll]); assert.equal(r.roomMade(), false);
  r.refuse([voll], { status:413, kind:'full', coll:'tasks', id:'a', message:'Die Werkstatt ist voll. Lösche etwas.' }); assert.deepEqual(r.fresh(), []);
  console.log('OK Nach dem Löschen geht nur erneut hinaus, was an der vollen Werkstatt lag, und es wird nicht zweimal gesagt');
}

// ---- The refused entries as the live state names them, and what is said about them ----
{
  const r = new Refusals();
  const projekt = { key:'projects/p1', value:{ id:'p1', name:'Gartenhaus' }, text:'{"v":1}' };
  const einkauf = { key:'shopping/s1', value:{ id:'s1', title:'Düse 0,4' }, text:'{"u":"ftp"}' };
  const rolle = { key:'spools/r1', value:{ id:'r1', label:'Rot' }, text:'{"r":1}' };
  let waiting = [projekt, einkauf, rolle];
  // one round: the server names the first refused entry, the smaller batch goes again, the next one is named
  let part = [...waiting];
  assert(r.refuse(part, { status:400, coll:'projects', id:'p1', message:'Ungültiger Eintrag (Bild).' }));
  assert(r.refuse(part, { status:400, coll:'shopping', id:'s1', message:'Ungültiger Eintrag (Link).' }));
  assert.deepEqual(part, [rolle]);
  assert.deepEqual(r.list, [
    { coll:'projects', id:'p1', reason:'Ein Bild lässt sich so nicht speichern. Bitte entferne es oder wähle es neu.' },
    { coll:'shopping', id:'s1', reason:'Der Einkaufslink muss mit http:// oder https:// beginnen.' },
  ]);
  assert.equal(r.size, 2);
  assert.deepEqual(r.named.map(f => f.item), ['Projekt „Gartenhaus“', 'Einkauf „Düse 0,4“']); // for saying it again on request; does not count as said
  // said once: the first by name, the rest counted; a second look has nothing new
  const first = r.fresh();
  assert.deepEqual(first.map(f => f.item), ['Projekt „Gartenhaus“', 'Einkauf „Düse 0,4“']);
  assert.equal(refusalNotice(first), '2 Einträge sind nicht im Konto gespeichert: Projekt „Gartenhaus“ und ein weiterer.');
  assert.deepEqual(r.fresh(), []);
  assert.equal(refusalNotice([]), undefined);
  // the next rounds: the same content is not asked again, nothing is said again, however often the sync runs
  for (let round = 0; round < 5; round++) {
    assert.deepEqual(r.eligible(waiting), [rolle]);
    assert.deepEqual(r.fresh(), []);
    assert.equal(r.size, 2);
  }
  assert.match(r.message, /^Noch nicht im Konto gespeichert: Projekt „Gartenhaus“\. Ein Bild .* Weitere offene Einträge: 1\.$/);
  // the server took the roll: it is no longer waiting; the refused two stay
  waiting = [projekt, einkauf];
  assert.deepEqual(r.eligible(waiting), []);
  // the entry is changed: it leaves the list and is sent again
  const besser = { ...einkauf, text:'{"u":"https"}' };
  waiting = [projekt, besser];
  assert.deepEqual(r.eligible(waiting), [besser]);
  assert.deepEqual(r.list.map(x => x.coll + '/' + x.id), ['projects/p1']);
  // ... and is refused again in its new content: that is news, said once more (one entry: name and reason)
  part = [besser];
  assert(r.refuse(part, { status:400, coll:'shopping', id:'s1', message:'Ungültiger Eintrag (Link).' }));
  const again = r.fresh();
  assert.equal(again.length, 1);
  assert.equal(refusalNotice(again), 'Nicht im Konto gespeichert: Einkauf „Düse 0,4“. Der Einkaufslink muss mit http:// oder https:// beginnen.');
  // "Noch einmal versuchen": everything goes again; refused once more in the same content, nothing is said twice
  r.retry();
  assert.equal(r.size, 0);
  assert.deepEqual(r.eligible(waiting), waiting);
  part = [...waiting];
  assert(r.refuse(part, { status:400, coll:'projects', id:'p1', message:'Ungültiger Eintrag (Bild).' }));
  assert(r.refuse(part, { status:400, coll:'shopping', id:'s1', message:'Ungültiger Eintrag (Link).' }));
  assert.deepEqual(r.fresh(), []);
  assert.equal(r.list.length, 2);
  // the server takes the project after all (it is no longer waiting): the list shrinks; the entry is deleted here: gone as well
  assert.deepEqual(r.eligible([besser]), []);
  assert.deepEqual(r.list.map(x => x.id), ['s1']);
  assert.deepEqual(r.eligible([]), []);
  assert.deepEqual(r.list, []);
  assert.equal(r.message, undefined);
  // a deletion the server refuses has no name to show; another workshop forgets everything, also what was said
  part = [{ key:'tasks/t9', value:null }];
  assert(r.refuse(part, { status:400, coll:'tasks', id:'t9', message:'Ungültiger Eintrag (Kennung).' }));
  assert.equal(refusalNotice(r.fresh()), 'Nicht im Konto gespeichert: Aufgabe. Der Server nimmt den Eintrag in dieser Form nicht an.');
  r.clear();
  assert.deepEqual(r.list, []);
  part = [{ key:'tasks/t9', value:null }];
  assert(r.refuse(part, { status:400, coll:'tasks', id:'t9', message:'Ungültiger Eintrag (Kennung).' }));
  assert.equal(r.fresh().length, 1);
  // three or more at once
  assert.equal(refusalNotice([{ coll:'projects', id:'a', item:'Projekt „A“' }, { coll:'spools', id:'b', item:'Rolle „B“' }, { coll:'spools', id:'c', item:'Rolle „C“' }]),
    '3 Einträge sind nicht im Konto gespeichert: Projekt „A“ und 2 weitere.');
  console.log('OK Abgelehnte Einträge: Liste, einmal gesagt, nicht erneut gefragt, verlassen die Liste bei Änderung oder Annahme');
}

// ---- The server's reasons as sentences one can act on ----
assert.equal(refusalReason(400, 'Ungültiger Eintrag (Dateien).'), 'Ein Bild lässt sich so nicht speichern. Bitte entferne es oder wähle es neu.');
assert.equal(refusalReason(400, 'Ungültiger Eintrag (Aufbau).'), 'Der Server nimmt den Eintrag in dieser Form nicht an.');
assert.equal(refusalReason(413, 'Ein Eintrag ist zu groß (über 3 MB). Bitte Fotos verkleinern.'), 'Der Eintrag ist zu groß. Bitte entferne Fotos daraus.');
assert.equal(refusalReason(400, 'Etwas anderes'), 'Etwas anderes.');
assert.equal(refusalReason(400, undefined), 'Bitte prüfe die Eingabe.');
console.log('OK Gründe der Ablehnung als Sätze');

// ---- Connection errors: German sentences, never the browser's own words ----
{
  const browser = [new TypeError('Failed to fetch'), new TypeError('Load failed'), new TypeError('NetworkError when attempting to fetch resource.'), Object.assign(new Error('The operation was aborted.'), { name:'AbortError' })];
  for (const e of browser) assert.equal(connectionSentence(e), 'Keine Verbindung zum Server.');
  assert.equal(connectionSentence(Object.assign(new Error('Die Datenbank ist gerade nicht erreichbar.'), { status:503, kind:'db' })), 'Der Server ist gerade nicht bereit.');
  assert.equal(connectionSentence(Object.assign(new Error('Zu viele Anfragen'), { status:429, kind:'rate' })), 'Zu viele Anfragen. Bitte warte einen Moment.');
  assert.equal(connectionSentence(Object.assign(new Error('Konto-Dienst nicht erreichbar.'), { status:502, kind:'no_api' })), 'Der Server antwortet gerade nicht richtig.');
  assert.equal(connectionSentence(Object.assign(new Error('Konto-Dienst nicht erreichbar.'), { status:200, kind:'no_api' })), 'Der Server antwortet gerade nicht richtig.');
  assert.equal(connectionSentence(Object.assign(new Error('Fehler 500'), { status:500, kind:'' })), 'Der Server antwortet gerade nicht richtig.');
  assert.equal(connectionSentence(Object.assign(new Error('Ungültige Änderung'), { status:400, kind:'' })), 'Ungültige Änderung.');
  assert.equal(connectionSentence(Object.assign(new Error(''), { status:400 })), 'Der Abgleich ist gerade nicht möglich.');
  assert.equal(connectionSentence(null), 'Keine Verbindung zum Server.');
  assert.equal(retrySentence(browser[0], true), 'Keine Verbindung zum Server. Deine Änderungen bleiben in diesem Browser. Der nächste Versuch folgt von selbst.');
  assert.equal(retrySentence(browser[0], false), 'Keine Verbindung zum Server. Der nächste Versuch folgt von selbst.');
  for (const e of [...browser, { status:503 }, { status:429 }, { status:500 }, { status:502, kind:'no_api' }]) for (const w of [true, false]) {
    const t = retrySentence(e, w);
    assert(!/fetch|failed|Fehler|error|undefined|automatisch/i.test(t), t);
    assert(/\.$/.test(t) && !/\.\./.test(t) && !/  /.test(t), t);
  }
  // Two wordings other code reads (src/lib/verbindung.ts tells a refusal from a lost connection by them): how the line about refused
  // entries begins, and how a sentence ends whose next try comes by itself.
  const one = new Refusals(); assert(one.refuse([{ key:'spools/x', value:{ label:'Blau' }, text:'t' }], { status:400, coll:'spools', id:'x', message:'Ungültiger Eintrag (Aufbau).' }));
  assert(one.message.startsWith('Noch nicht im Konto gespeichert: '));
  assert(retrySentence({ status:503 }, true).endsWith(' Der nächste Versuch folgt von selbst.'));
  assert(!connectionSentence({ status:400, message:'Ungültige Änderung.' }).includes('von selbst'));
  assert.deepEqual([0, 1, 2, 3, 4, 50].map(retryDelay), [3000, 8000, 15000, 30000, 30000, 30000]);
  console.log('OK Verbindungsfehler als Sätze, Pausen 3, 8, 15, dann 30 s');
}

// ---- What waits on this device, from the record of the last sync alone (also after the session ended) ----
{
  const hash = (t) => 'h' + t.length + ':' + t;
  const state = [['projects/p1', { id:'p1', name:'A' }], ['spools/r1', { id:'r1', label:'Rot' }], ['settings/u7', { theme:'hell' }]];
  const hashes = Object.fromEntries(state.map(([k, v]) => [k, hash(JSON.stringify(v))]));
  assert.deepEqual(unsentKeys(hashes, state, hash), []);
  const changed = [['projects/p1', { id:'p1', name:'B' }], state[1], state[2], ['tasks/t1', { id:'t1', title:'neu' }]];
  assert.deepEqual(unsentKeys(hashes, changed, hash), ['projects/p1', 'tasks/t1']);
  assert.deepEqual(unsentKeys(hashes, [state[0], state[2]], hash), ['spools/r1']); // removed here: a deletion waits
  assert.deepEqual(unsentKeys({}, state, hash), state.map(([k]) => k));
  assert.deepEqual(unsentKeys(hashes, new Map(state), hash), []);
  console.log('OK Wartende Einträge: geändert, neu und hier gelöscht');
}

// ---- "Ansehen": where a refused entry can be looked at ----
{
  const s = {
    projects: [{ id:'p 1', name:'A' }, { id:'p2', name:'B', archivedAt:'2026-01-01' }, { id:'p3', name:'C', deletedAt:'2026-01-01' }],
    devices: [{ id:'d1', kind:'drucker' }, { id:'w1', kind:'werkzeug' }], spools: [{ id:'r1' }],
    tasks: [{ id:'t1', projectId:'p 1' }, { id:'t2', projectId:'p2' }, { id:'t3' }], prints: [{ id:'pr1' }], reports: [{ id:'b1' }],
  };
  assert.deepEqual(entryTarget('projects', 'p 1', s), { hash:'#/projekte/p%201' });
  assert.deepEqual(entryTarget('projects', 'p2', s), { hash:'#/projekte/p2' });
  assert.equal(entryTarget('projects', 'p3', s), null);      // in the bin: nothing to look at
  assert.equal(entryTarget('projects', 'fehlt', s), null);
  assert.deepEqual(entryTarget('spools', 'r1', s), { hash:'#/material', sheet:{ kind:'spule', spoolId:'r1' } });
  assert.equal(entryTarget('spools', 'fehlt', s), null);
  assert.deepEqual(entryTarget('devices', 'd1', s), { hash:'#/druck', sheet:{ kind:'geraet', deviceId:'d1' } });
  assert.deepEqual(entryTarget('devices', 'w1', s), { sheet:{ kind:'geraetForm', deviceId:'w1', returnTo:'werkzeuge' } });
  assert.deepEqual(entryTarget('prints', 'pr1', s), { hash:'#/druck', sheet:{ kind:'druck', printId:'pr1' } });
  assert.deepEqual(entryTarget('tasks', 't1', s), { hash:'#/projekte/p%201', sheet:{ kind:'projektDetail', projectId:'p 1', tab:'aufgaben' } });   // the list that shows it, like the search
  assert.deepEqual(entryTarget('tasks', 't2', s), { hash:'#/heute' });   // its project is archived: the task shows under "Heute" only
  assert.deepEqual(entryTarget('tasks', 't3', s), { hash:'#/heute' });
  assert.equal(entryTarget('tasks', 'fehlt', s), null);
  assert.deepEqual(entryTarget('reports', 'b1', s), { sheet:{ kind:'bericht', reportId:'b1' } });
  assert.deepEqual(entryTarget('shopping', 'x', s), { hash:'#/material' });
  assert.deepEqual(entryTarget('appointments', 'x', s), { hash:'#/heute' });
  assert.deepEqual(entryTarget('energy', 'x', s), { hash:'#/wetter' });
  assert.deepEqual(entryTarget('settings', 'u7', s), { sheet:{ kind:'einstellungen' } });
  assert.equal(entryTarget('unbekannt', 'x', s), null);
  console.log('OK „Ansehen“ führt zum Eintrag, oder nirgendhin, wenn es ihn nicht mehr gibt');
}

// ---- "Ansehen": the hint goes only when the step was taken ----
{
  const run = (to, leave) => { const log = []; const done = lookAt(to, { gone: () => log.push('gone'), leave: () => { log.push('leave'); return leave; }, go: (t) => log.push(t) }); return { done, log }; };
  const to = { hash:'#/material', sheet:{ kind:'spule', spoolId:'r1' } };
  assert.deepEqual(run(to, true), { done:true, log:['leave', to] });
  // an open sheet with typed input asks first: nothing was opened, so the hint must stay for a second try
  assert.deepEqual(run(to, false), { done:false, log:['leave'] });
  // the entry is gone: that is said, the sheet is not asked, and the hint has nothing more to offer
  assert.deepEqual(run(null, false), { done:true, log:['gone'] });
  console.log('OK „Ansehen“: Der Hinweis bleibt, solange ein Bogen erst fragt');
}

// ---- Hints of the sync wait behind a "Rückgängig", and behind the "Wiederhergestellt" that follows it ----
{
  // the store's one hint, with subscribers that hear inside the change (as zustand's do)
  const host = () => {
    let toast; let n = 0; const subs = new Set(); const shown = [];
    const set = (t) => { toast = t; for (const f of [...subs]) f(); };
    const show = (text, undo) => { shown.push(text); set({ id: ++n, text, ...(undo ? { undo:true } : {}) }); };
    return {
      current: () => toast, show: (text) => show(text), subscribe: (f) => { subs.add(f); return () => subs.delete(f); },
      shown, subs, text: () => toast?.text, deleted: () => show('Aufgabe gelöscht', true), expire: () => set(undefined),
      undo: () => { set(undefined); show('Wiederhergestellt'); }, // src/store.ts `undo`: empties the hint and says this in the same step
    };
  };
  const tick = () => new Promise((r) => setTimeout(r, 0));
  // nothing with "Rückgängig" is up: said at once, also over a plain hint
  let h = host(); let q = new HintQueue(h);
  q.say('A'); assert.equal(h.text(), 'A'); q.say('B'); assert.equal(h.text(), 'B'); assert.equal(h.subs.size, 0);
  // behind a "Rückgängig" that runs out: one after the other, the same sentence once
  h = host(); q = new HintQueue(h); h.deleted();
  q.say('A'); q.say('B'); q.say('A');
  assert.equal(h.text(), 'Aufgabe gelöscht');
  h.expire(); await tick(); assert.equal(h.text(), 'A');
  q.say('C'); assert.equal(h.text(), 'A');           // others wait already: this one joins them, it does not jump the line
  h.expire(); await tick(); assert.equal(h.text(), 'B');
  h.expire(); await tick(); assert.equal(h.text(), 'C');
  assert.equal(h.subs.size, 0);
  h.expire(); await tick(); assert.equal(h.text(), undefined);
  assert.deepEqual(h.shown, ['Aufgabe gelöscht', 'A', 'B', 'C']);
  // "Rückgängig" is pressed: the hint was shown inside the step that emptied the place and replaced before it was ever drawn
  h = host(); q = new HintQueue(h); h.deleted();
  q.say('Du bist nicht mehr angemeldet.');
  h.undo(); await tick();
  assert.equal(h.text(), 'Wiederhergestellt');
  assert.deepEqual(h.shown, ['Aufgabe gelöscht', 'Wiederhergestellt']);
  h.expire(); await tick();
  assert.equal(h.text(), 'Du bist nicht mehr angemeldet.');
  assert.deepEqual(h.shown, ['Aufgabe gelöscht', 'Wiederhergestellt', 'Du bist nicht mehr angemeldet.']);
  assert.equal(h.subs.size, 0);
  // a second "Rückgängig" comes up while a hint waits: it waits on
  h = host(); q = new HintQueue(h); h.deleted(); q.say('A'); h.deleted(); await tick();
  assert.equal(h.text(), 'Aufgabe gelöscht'); h.expire(); await tick(); assert.equal(h.text(), 'A');
  console.log('OK Hinweise des Abgleichs warten hinter „Rückgängig“ und hinter „Wiederhergestellt“');
}

// ---- The role an answer of the server names goes into the list of workshops ----
{
  const list = [{ id:1, name:'Meine Werkstatt', personal:true, role:'owner', members:1 }, { id:7, name:'Verein', personal:false, role:'reader', members:3 }];
  const next = withRole(list, 7, 'editor');
  assert.deepEqual(next[1], { id:7, name:'Verein', personal:false, role:'editor', members:3 });
  assert.equal(next[0], list[0]);                       // the others are the same entries
  assert.equal(list[1].role, 'reader');                 // the old list is not touched
  assert.equal(withRole(next, 7, 'editor'), next);      // nothing changes: the same list (nothing is drawn anew, nothing is said)
  assert.equal(withRole(list, 99, 'owner'), list);      // a workshop the list does not know yet
  assert.deepEqual(withRole([], 7, 'reader'), []);
  console.log('OK Die Rolle der offenen Werkstatt steht auch in der Liste');
}

// ---- The record written when a known workshop is opened, before the first push ----
{
  const hash = (t) => 'h' + t.length + ':' + t;
  const h = (v) => hash(JSON.stringify(v));
  const e1 = { id:'e', name:'v1' }, e2 = { id:'e', name:'v2' }, f = { id:'f', name:'here' }, neu = { id:'n', name:'new here' };
  // the record of the last sync on this device: E as v1, F, and G (deleted here since, without the account)
  const before = { 'projects/e': h(e1), 'projects/f': h({ id:'f', name:'old' }), 'projects/g': h({ id:'g' }) };
  // the store after `open` merged the account's state: E as others changed it (v2), F and the new entry as changed here
  const store = [['projects/e', e2], ['projects/f', f], ['projects/n', neu]];
  // kept until the first answer, the old record names E as an own change: the next start sent this device's v2 over a newer v3
  assert.deepEqual(unsentKeys(before, store, hash), ['projects/e', 'projects/f', 'projects/n', 'projects/g']);
  // written at once: what others changed is agreed, what is `mine` carries '\u0000' (the account has another copy) or nothing (new here)
  const atOnce = { 'projects/e': h(e2), 'projects/f': hash('\u0000'), 'projects/g': hash('\u0000') };
  assert.deepEqual(unsentKeys(atOnce, store, hash), ['projects/f', 'projects/n', 'projects/g']);
  console.log('OK Stand des Abgleichs gleich nach dem Öffnen: Nur Eigenes wartet, Fremdes gilt als abgeglichen');
}

// ---- Two people, one entry: no endless loop, and the entry given up is listed like a refused one ----
{
  const { Rounds, MERGE_ROUNDS, MERGE_GIVEN_UP, Calm } = await import('../src/lib/syncBatch.ts');
  const rounds = new Rounds(); const key = 'projects/p';
  assert(MERGE_ROUNDS >= 4 && MERGE_ROUNDS <= 10); const most = () => { for (let i = 1; i < MERGE_ROUNDS; i += 1) rounds.hit(key); };
  assert(!rounds.over(key)); most(); assert(!rounds.over(key));
  rounds.hit(key); assert(rounds.over(key)); assert(!rounds.over('projects/q'));
  rounds.done(key); assert(!rounds.over(key));           // the server took it: the count starts anew
  most(); rounds.hit(key); rounds.clear(); assert(!rounds.over(key));
  const list = new Refusals(); const op = { key, value: { name: 'Gartenhaus' }, text: 'merged-3' };
  list.giveUp(op, MERGE_GIVEN_UP);
  assert.deepEqual(list.list, [{ coll: 'projects', id: 'p', reason: MERGE_GIVEN_UP }]);
  assert.equal(list.message, `Noch nicht im Konto gespeichert: Projekt „Gartenhaus“. ${MERGE_GIVEN_UP}`);
  assert.deepEqual(list.eligible([op]), []);              // the same content is not sent again by itself
  assert.equal(refusalNotice(list.fresh()), `Nicht im Konto gespeichert: Projekt „Gartenhaus“. ${MERGE_GIVEN_UP}`);
  assert.deepEqual(list.eligible([{ ...op, text: 'merged-4' }]).length, 1); // changed (a new merge, an edit): sent again
  assert.equal(list.size, 0);
  list.giveUp({ key: 'spools/s', value: null }, MERGE_GIVEN_UP); assert.match(list.message, /: Rolle\. /); // a deletion has no name
  console.log('OK Zusammenführen: höchstens 3 Runden je Eintrag, danach wie ein abgelehnter Eintrag geführt');

  // ---- the quiet hint about what others changed: at most one per 10 s, what arrives meanwhile goes into the next one ----
  let now = 1_000_000; const waits = []; const said = [];
  const clock = { now: () => now, wait: (fn, ms) => { const t = { fn, at: now + ms }; waits.push(t); return t; }, drop: (t) => { waits.splice(waits.indexOf(t), 1); } };
  const run = (ms) => { now += ms; for (const t of [...waits]) if (t.at <= now) { waits.splice(waits.indexOf(t), 1); t.fn(); } };
  const calm = new Calm(10_000, (l) => said.push(l), clock);
  calm.add([]); assert.deepEqual(said, []);
  calm.add([['a', 1], ['b', 2]]); assert.deepEqual(said, [[1, 2]]);                 // the first at once, one hint for one moment
  run(3000); calm.add([['c', 3]]); run(2000); calm.add([['a', 4], ['c', 5]]);       // inside the 10 s: they wait
  assert.equal(said.length, 1); assert.equal(waits.length, 1);
  run(4999); assert.equal(said.length, 1); run(1); assert.deepEqual(said[1], [4, 5]); // together, the later one of the same entry
  run(60_000); calm.add([['d', 6]]); assert.deepEqual(said[2], [6]);                // long after: at once again
  calm.add([['e', 7]]); calm.clear(); run(20_000); assert.equal(said.length, 3); assert.equal(waits.length, 0); // another workshop: nothing follows
  calm.add([['f', 8]]); assert.deepEqual(said[3], [8]);
  console.log('OK Fremde Änderungen: höchstens ein Hinweis in 10 s, Gesammeltes kommt zusammen');
}

// ---- Hints with a step: a quiet one waits its turn and steps back for a pressing one ----
{
  const { offer, dropNotice, renewNotice, currentNotice } = await import('../src/lib/notice.ts');
  dropNotice();
  const a = offer('abgelehnt', 'Ansehen', () => {});            // pressing
  const b = offer('Mara hat …', 'Ansehen', () => {}, true);     // quiet: waits behind it
  const c2 = offer('Jo hat …', 'Ansehen', () => {}, true);
  assert.equal(currentNotice().id, a);
  dropNotice(a); assert.equal(currentNotice().id, b);           // its turn
  const d = offer('leer', 'Ablegen', () => {});                 // a pressing one comes at once ...
  assert.equal(currentNotice().id, d);
  dropNotice(d); assert.equal(currentNotice().id, b);           // ... and the quiet one comes back for its whole time
  const before = currentNotice(); renewNotice(b); assert.notEqual(currentNotice(), before); assert.equal(currentNotice().id, b);
  dropNotice(c2); dropNotice(b); assert.equal(currentNotice(), null); // one that waited can be taken away as well
  const e = offer('still', 'Ansehen', () => {}, true); assert.equal(currentNotice().id, e); // nothing up: a quiet one shows at once
  const f = offer('zweite', 'Ansehen', () => {}); const g2 = offer('dritte', 'Ansehen', () => {}); // pressing replaces pressing, as ever
  assert.equal(currentNotice().id, g2); dropNotice(g2); assert.equal(currentNotice().id, e); assert(f < g2);
  offer('x', 'y', () => {}, true); dropNotice(); assert.equal(currentNotice(), null); // without a number: everything goes
  console.log('OK Hinweise mit Schritt: ein leiser wartet, weicht einem dringenden und kommt wieder');
}

// ---- Entries changed while the sync does not run keep what was agreed on them (src/lib/abgleichBasis.ts) ----
{
  const { changedEntries, withBases, watchBases, basesOff, BASE_ONE } = await import('../src/lib/abgleichBasis.ts');
  const hash = (t) => `h${t.length}:${[...t].reduce((a, ch) => (a * 31 + ch.charCodeAt(0)) >>> 0, 7)}`;
  const COLLS = ['projects', 'spools'];
  const p1 = { id: 'p1', name: 'Gartenhaus', notes: '' }, p2 = { id: 'p2', name: 'Regal' }, s1 = { id: 's1', label: 'PLA' };
  const agreed = { projects: [p1, p2], spools: [s1], ui: {} };
  const record = () => ({ userId: 7, wid: 3, rev: 12, hashes: { 'projects/p1': hash(JSON.stringify(p1)), 'projects/p2': hash(JSON.stringify(p2)), 'spools/s1': hash(JSON.stringify(s1)) } });
  // which entries a change of the store touched: another object, or gone; an untouched list is not even looked at
  const edited = { ...agreed, projects: [{ ...p1, notes: 'Dach fehlt' }, p2] };
  assert.deepEqual(changedEntries(agreed, edited, COLLS), [['projects/p1', JSON.stringify(p1)]]);
  assert.deepEqual(changedEntries(agreed, { ...agreed, spools: [] }, COLLS), [['spools/s1', JSON.stringify(s1)]]);
  assert.deepEqual(changedEntries(agreed, { ...agreed, ui: { x: 1 } }, COLLS), []);
  assert.deepEqual(changedEntries(agreed, { ...agreed, projects: [p1, p2, { id: 'p3' }] }, COLLS), []); // a new entry has no "before"
  // the first change since the agreement is recorded; a second change of the same entry is not (its "before" is not the agreed state)
  let meta = withBases(record(), changedEntries(agreed, edited, COLLS), hash);
  assert.deepEqual(meta.bases, { 'projects/p1': JSON.stringify(p1) }); assert.equal(meta.rev, 12); assert.equal(meta.wid, 3);
  const again = { ...edited, projects: [{ ...p1, notes: 'Dach fehlt, Tür auch' }, p2] };
  assert.equal(withBases(meta, changedEntries(edited, again, COLLS), hash), null);
  assert.equal(withBases(record(), changedEntries(edited, again, COLLS), hash), null); // after a reload too: only the agreed state matches the checksum
  assert.equal(withBases(record(), [['projects/neu', '{"id":"neu"}']], hash), null);    // never agreed on
  const big = { id: 'p1', notes: 'x'.repeat(BASE_ONE) }; const bigMeta = { ...record(), hashes: { 'projects/p1': hash(JSON.stringify(big)) } };
  assert.equal(withBases(bigMeta, [['projects/p1', JSON.stringify(big)]], hash), null);  // too big for the record
  // the watch: writes the record once per first change, nothing while the sync runs, nothing without a record, nothing in the example workshop
  let heard; let stored = JSON.stringify(record()); let writes = 0, skip = false;
  watchBases({ subscribe: (f) => { heard = f; }, colls: COLLS, read: () => stored, write: (t) => { stored = t; writes += 1; }, hash, skip: () => skip });
  basesOff(true); heard(edited, agreed); assert.equal(writes, 0);                         // the sync runs: it keeps the bases itself
  basesOff(false); skip = true; heard(edited, agreed); assert.equal(writes, 0); skip = false;
  heard({ ...agreed, ui: { x: 1 } }, agreed); assert.equal(writes, 0);
  heard(edited, agreed); assert.equal(writes, 1); assert.deepEqual(JSON.parse(stored).bases, { 'projects/p1': JSON.stringify(p1) });
  heard(again, edited); assert.equal(writes, 1);                                          // the second change of the entry: the base stays
  heard({ ...again, spools: [] }, again); assert.equal(writes, 2); assert.deepEqual(Object.keys(JSON.parse(stored).bases), ['projects/p1', 'spools/s1']); // a deletion keeps its base too
  stored = null; heard(edited, agreed); assert.equal(writes, 2);                          // no record (nobody ever signed in here): nothing
  stored = '{kaputt'; heard(edited, agreed); assert.equal(writes, 2);                     // an unreadable record is left alone
  stored = JSON.stringify(record()); heard(edited, agreed); assert.equal(writes, 3);      // the record changed underneath (the sync wrote it): read anew
  let full = false; stored = JSON.stringify(record());
  watchBases({ subscribe: (f) => { heard = f; }, colls: COLLS, read: () => stored, write: () => { full = true; throw new Error('QuotaExceededError'); }, hash, skip: () => false });
  heard(edited, agreed); assert(full);                                                    // a full storage does not throw into the store
  console.log('OK Ausgangsstand ohne laufenden Abgleich: die erste Änderung eines Eintrags hält fest, was vereinbart war');
}

// ---- The record of the sync and a full storage: without the bases rather than not at all, and never removed ----
{
  const { keepRecord } = await import('../src/lib/abgleichBasis.ts');
  const text = (b) => JSON.stringify({ rev: 13, ...(b ? { bases: b } : {}) }); const bases = { 'projects/p1': 'x'.repeat(5000) };
  let stored = '{"rev":12}'; const room = (n) => (t) => { if (t.length > n) throw new Error('QuotaExceededError'); stored = t; };
  assert.equal(keepRecord(room(1e6), text, bases), 'ganz'); assert.equal(JSON.parse(stored).bases['projects/p1'].length, 5000);
  stored = '{"rev":12}'; assert.equal(keepRecord(room(100), text, bases), 'ohne'); assert.deepEqual(JSON.parse(stored), { rev: 13 }); // the new revision and checksums stand, the bases do not
  stored = '{"rev":12}'; assert.equal(keepRecord(room(5), text, bases), 'alt'); assert.equal(stored, '{"rev":12}');               // nothing fits: the old record stays, it is not removed
  stored = '{"rev":12}'; let tries = 0; assert.equal(keepRecord((t) => { tries += 1; room(5)(t); }, text, undefined), 'alt'); assert.equal(tries, 1); // without bases there is no second try
  console.log('OK Stand des Abgleichs bei vollem Speicher: ohne Ausgangsstände statt gar nicht, und nie entfernt');
}

// ---- every list of the store stands at every place that has to know it (docs/regeln/abgleich.md, "Eine neue Liste des Stores") ----
{
  const fs = await import('node:fs'); const { COLLECTIONS } = await import('../server/workshops.js'); const { LISTEN } = await import('../src/lib/dateiadressen.ts');
  const soll = COLLECTIONS.filter((c) => c !== 'settings').sort(); const src = (f) => fs.readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
  const names = (text) => [...new Set([...text.matchAll(/['.]([a-z]+)\b/g)].map((m) => m[1]).filter((w) => soll.includes(w)))].sort();
  assert.equal(soll.length, 9); assert.deepEqual(LISTEN.map(([c]) => c).sort(), soll, 'src/lib/dateiadressen.ts');
  for (const [f, re] of [['src/store.ts', /const LISTEN = \[[^\]]*\]/], ['src/lib/live.ts', /const COLLS = \[[^\]]*\]/], ['src/lib/abgleichBasisWacht.ts', /const COLLS = \[[^\]]*\]/], ['src/lib/verbindung.ts', /const LISTEN: \[string, string, string\]\[\] = \[[\s\S]*?\n\];/], ['src/lib/cloud.ts', /const hasData = [^\n]*/]]) {
    const m = re.exec(src(f)); assert.ok(m, `${f}: the list is not where it was`); assert.deepEqual(names(m[0]), soll, f);
  }
  console.log('OK jede Liste des Stores steht an allen Stellen, die sie kennen müssen (auch: was als Werkstatt mit Inhalt zählt)');
}
