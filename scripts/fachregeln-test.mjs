// No server, weather request or stored workshop. Load the app's TypeScript graph in memory.
import assert from 'node:assert/strict';
import { createServer } from 'vite';
import { bestPvWindow, dryWindow, hourQuality, todayDaily } from '../src/lib/weather.ts';
import { seasonOf } from '../src/lib/season.ts';

const now = new Date('2026-12-17T10:00:00Z');
const at = h => new Date(+now + h * 3600000).toISOString();
const hour = (h, props) => ({ time:at(h), ghi:500, isDay:true, wind:10, precip:0, precipProb:10, temp:12, ...props });   // (temp: since round 3 a window for work outdoors must also be mild)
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
for (const limit of [{wind:25},{wind:15},{precipProb:25},{precip:0.1},{isDay:false},{temp:7.9},{humidity:86},{gust:35}])
  assert.equal(dryWindow([hour(0),hour(1,limit),hour(2)],3,now),null);
assert.equal(hourQuality(hour(0,{precipProb:60}),5),'sehr gut');
assert.equal(hourQuality(hour(0,{precipProb:61}),5),null);
assert.equal(todayDaily({daily:[{date:'2026-12-01'}]},now),undefined);
assert.deepEqual([2,5,8,11].map(m=>seasonOf(new Date(2026,m,1))),['fruehling','sommer','herbst','winter']);
console.log('OK Wetterfenster, Grenzen, Lücken, veraltete Vorhersage und Jahreszeiten');

const vite = await createServer({configFile:false, server:{middlewareMode:true,hmr:false,watch:null},optimizeDeps:{noDiscovery:true}});
try {
  const { materialfilter, rollenliste, fehlmengen } = await vite.ssrLoadModule('/src/lib/material.ts');
  const pla = { id:'a', material:'PLA', label:'Rot', remainingGrams:100, reservedGrams:40, location:'Regal A' };
  const petg = { id:'b', material:'PETG', label:'Blau', remainingGrams:75, reservedGrams:0, location:'Regal B' };
  const spools = [pla, petg];
  assert.deepEqual(materialfilter(spools, 'PLA').rollen, [pla]);
  // The chosen material disappears on deletion or when editing the same spool.
  assert.deepEqual(materialfilter([petg], 'PLA'), { mats:['PETG'], mat:'alle', rollen:[petg] });
  const umbenannt = { ...pla, material:'TPU' };
  const gewechselt = materialfilter([umbenannt,petg], 'PLA');
  assert.equal(gewechselt.mat, 'alle');
  assert.deepEqual(rollenliste(gewechselt.rollen), [petg,umbenannt]);
  assert.deepEqual(materialfilter([], 'PETG').rollen, []);
  assert.deepEqual(rollenliste(spools, 'avail'), [pla,petg]); // (Runde 3) what runs out first stands on top: 60 g free before 75 g
  assert.deepEqual(rollenliste(spools, 'label', 'regal a'), [pla]);
  assert.deepEqual(rollenliste(materialfilter(spools, 'PETG').rollen, 'label', 'Rot'), []);
  assert.deepEqual(spools, [pla,petg]); // never sort the store in place
  const project = { id:'p', requiredSpools:[{spoolId:'a',grams:80},{spoolId:'b',grams:75},{spoolId:'weg',grams:50}] };
  const projects = [project, {...project,id:'archiv',archivedAt:at(0)}, {...project,id:'weg',deletedAt:at(0)}];
  assert.deepEqual(fehlmengen(projects, spools).map(({ p, sp, missing }) => ({ p, sp, missing })), [{ p:project, sp:pla, missing:20 }]); // (Runde 3) a shortage also carries its reckoning (need, own, printed, open, free): scripts/bedarf-test.mjs
  assert.deepEqual(fehlmengen(projects, [{...pla,reservedGrams:20},petg]), []);
  assert.equal(fehlmengen(projects, [{...pla,reservedGrams:120}])[0].missing, 80);
  console.log('OK Materialfilter, Rollenwechsel, Sortierung und Fehlmengen aktiver Projekte mit Reservierungen');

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
