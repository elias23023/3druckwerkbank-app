import assert from 'node:assert/strict';
import { Refusals } from '../src/lib/syncBatch.ts';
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
