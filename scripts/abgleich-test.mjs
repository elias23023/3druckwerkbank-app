import assert from 'node:assert/strict';
import { batches, Refusals } from '../src/lib/syncBatch.ts';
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
