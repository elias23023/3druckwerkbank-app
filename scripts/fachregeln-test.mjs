// No server, weather request or stored workshop. Load the app's TypeScript graph in memory.
import assert from 'node:assert/strict';
import { createServer } from 'vite';
import { bestPvWindow, dryWindow, hourQuality, todayDaily } from '../src/lib/weather.ts';
import { seasonOf } from '../src/lib/season.ts';

const now = new Date('2026-12-17T10:00:00Z');
const at = h => new Date(+now + h * 3600000).toISOString();
const hour = (h, props) => ({ time:at(h), ghi:500, isDay:true, wind:10, precip:0, precipProb:10, ...props });
const sunny = [-1,0,1,2].map(h => hour(h));
const gap = [0,2,3,4].map(h => hour(h));
assert.equal(bestPvWindow(sunny,5,3,now).start,at(0));
assert.equal(bestPvWindow(gap,5,3,now).start,at(2));
assert.equal(bestPvWindow(gap.slice(0,3),5,3,now),null);
assert.equal(bestPvWindow([hour(48)],5,1,now),null);
assert.equal(bestPvWindow(sunny,0,2,now),null);
assert.equal(bestPvWindow(sunny,5,0,now),null);
assert.equal(bestPvWindow([hour(0,{ghi:NaN}),hour(1)],5,1,now).start,at(1));
assert.equal(dryWindow(sunny,3,new Date(at(6))),null);
assert.equal(dryWindow(gap,3,now).start,at(2));
for (const limit of [{wind:25},{precipProb:25},{precip:0.1},{isDay:false}])
  assert.equal(dryWindow([hour(0),hour(1,limit),hour(2)],3,now),null);
assert.equal(hourQuality(hour(0,{precipProb:60}),5),'sehr gut');
assert.equal(hourQuality(hour(0,{precipProb:61}),5),null);
assert.equal(todayDaily({daily:[{date:'2026-12-01'}]},now),undefined);
assert.deepEqual([2,5,8,11].map(m=>seasonOf(new Date(2026,m,1))),['fruehling','sommer','herbst','winter']);
console.log('OK Wetterfenster, Grenzen, Lücken, veraltete Vorhersage und Jahreszeiten');

const vite = await createServer({configFile:false, server:{middlewareMode:true,hmr:false,watch:null},optimizeDeps:{noDiscovery:true}});
try {
  const { normalizeState } = await vite.ssrLoadModule('/src/store.ts');
  const input = {
    projects: [null, {id:''}, {id:'p',progress:140,stage:'unbekannt',versions:[{id:'v'}]}],
    devices:[{id:'d',maintenance:[{id:'m',url:'file:///test'}]}],
    spools:[{id:'s',remainingGrams:-11,colorHex:'unknown'}],
    shopping:[{title:'PLA',url:'https://example.invalid'}],
    settings:{location:{name:'Wien',lat:48}},
  };
  const clean = normalizeState(input);
  assert.equal(clean.version,1);
  assert.equal(clean.projects.length,1);
  assert.equal(clean.projects[0].progress,100);
  assert.equal(clean.projects[0].stage,'Idee');
  assert.deepEqual(clean.projects[0].versions[0].changes,[]);
  assert.equal(clean.devices[0].maintenance[0].url,undefined);
  assert.equal(clean.spools[0].remainingGrams,0);
  assert.equal(clean.spools[0].colorHex,'#888888');
  assert(clean.shopping[0].id);
  assert.equal(clean.shopping[0].url,'https://example.invalid');
  assert.equal(clean.settings.location.name,'');
  assert.equal(input.projects[2].progress,140);
  const persisted = JSON.stringify(clean);
  assert.equal(JSON.stringify(normalizeState(JSON.parse(persisted))),persisted);
  console.log('OK Zustandsübernahme bei fehlenden oder ungültigen Werten und wiederholtem Laden');
} finally { await vite.close(); }
