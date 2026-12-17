import assert from 'node:assert/strict';
import { createServer } from 'vite';
import { crc32 } from 'node:zlib';

const vite = await createServer({ configFile: false, server: { middlewareMode: true, hmr: false, watch: null },
  optimizeDeps: { noDiscovery: true } });
const original = global.fetch;
try {
  const { werkstattpaket, attachments } = await vite.ssrLoadModule('/src/lib/werkstattpaket.ts');
  const id = 'a'.repeat(32);
  const url = '/api/files/' + id;
  const state = { projects: [{ id:'42', name:'Eule', files:[
    { name:'../../hütte.stl', url }, { name:'Duplikat.stl', dataUrl:url },
    { name:'Nur Name' }, { name:'Bild', dataUrl:'data:image/png;base64,NA==' },
  ] }] };
  const json = JSON.stringify(state);
  const signal = new AbortController().signal;
  let calls = 0;
  let active = true;
  const run = () => werkstattpaket(json, signal, () => active, () => {});
  global.fetch = async (target, options) => {
    calls++;
    assert.equal(target, url);
    assert.equal(options.mode, 'same-origin');
    assert.equal(options.redirect, 'error');
    return new Response('123456789', { headers:{'content-length':'9','content-disposition':'attachment'} });
  };
  const { blob, labels, count } = await run();
  assert.equal(labels, 1);
  assert.equal(calls, 1);
  assert.equal(count, 1);
  const bytes = Buffer.from(await blob.arrayBuffer());
  const end = bytes.length - 22;
  assert.equal(bytes.readUInt32LE(end), 0x06054b50);
  assert.equal(bytes.readUInt16LE(end + 10), 3);
  let i = bytes.readUInt32LE(end + 16);
  for (const name of ['werkstatt.json', 'Dateien/'+id+'.stl', 'zuordnung.json']) {
    assert.equal(bytes.readUInt32LE(i), 0x02014b50);
    const length = bytes.readUInt16LE(i + 28);
    assert.equal(bytes.subarray(i+46,i+46+length).toString(), name);
    const offset = bytes.readUInt32LE(i + 42);
    assert.equal(bytes.readUInt32LE(offset), 0x04034b50);
    const start = offset + 30 + length;
    const data = bytes.subarray(start, start + bytes.readUInt32LE(i + 20));
    assert.equal(bytes.readUInt32LE(i + 16), crc32(data));
    if (name==='werkstatt.json') assert.equal(data.toString(),json);
    if (name==='zuordnung.json') assert.equal(JSON.parse(data).zuordnung.length,2);
    i += 46 + length;
  }
  assert.equal(i, end);
  active = false;
  await assert.rejects(run, /Werkstatt/);
  assert.equal(calls, 1);
  active = true;
  global.fetch = async () => new Response('', { status: 404 });
  await assert.rejects(run, /Anhang/);
  global.fetch = async () => new Response('1', { headers:{'content-length':'9','content-disposition':'attachment'} });
  await assert.rejects(run, /unvollständig/);
  for(const path of ['//example.org/file', url+'?x=1', '/api/health','https://example.org','/api/files/../']) {
    state.projects[0].files[0].url=path;
    assert.throws(() => attachments(state), /Dateiverweis/);
  }
  console.log('OK ZIP, CRC, Dateinamen, Duplikate, Werkstattwechsel, fehlende und unvollständige Anhänge');
} finally { global.fetch = original; await vite.close(); }
