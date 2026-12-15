import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { readFileSync } from 'node:fs';
import { listenToReports } from '../server/bambu-reports.js';

// No real connection. A client with no publish method makes accidental writes fail on connect or reconnect.
const socket = new EventEmitter();
const subscriptions = [], reports = [];
let ends = 0;
socket.subscribe = topic => subscriptions.push(topic);
socket.end = () => ends++;
const stop = listenToReports({
  ids: ['abc123', 'x/#', '+', '', 'other/name'], uid: 1, token: 'test',
  ready() {}, report: (...args) => reports.push(args), failed() {}, closed() {},
}, (_url, opts) => { assert.equal(opts.will, undefined); return socket; });
socket.emit('connect');
socket.emit('close');
socket.emit('connect');
assert.deepEqual(subscriptions, ['device/abc123/report','device/abc123/report']);
const msg = Buffer.from('{"print":{"percent":30}}');
for (const topic of ['device/other/report','device/abc123/request','device/abc123/report']) socket.emit('message',topic,msg);
socket.emit('message','device/abc123/report',Buffer.from('{'));
socket.emit('error',{code:5});
socket.emit('message','device/abc123/report',msg);
socket.emit('connect');
stop();
assert.equal(ends,1);
assert.equal(subscriptions.length,2);
assert.deepEqual(reports,[['abc123',{percent:30}]]);
for (const file of ['bambu','bambu-reports']) {
  const script = readFileSync(new URL('../server/'+file+'.js', import.meta.url),'utf8');
  assert.doesNotMatch(script, /\.publish(?:Async)?\s*\(|\/request\b|\bpushall\b/);
}
console.log('OK  Bambu passiv, auch nach erneutem Verbindungsaufbau');
