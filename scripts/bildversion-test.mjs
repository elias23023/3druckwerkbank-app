// node scripts/bildversion-test.mjs   Pictures under /img keep their names; the address carries their version (?v=, ASSET_VERSION in
// src/scene/Island.tsx). The server and the service worker keep a picture only when the version is the one of this build, so a version
// written out in a stylesheet has to be raised together with ASSET_VERSION, or that picture is fetched again at every visit.
import fs from 'node:fs';
import path from 'node:path';
let bad = 0; const ok = (name, good, info = '') => { if (!good) bad += 1; console.log(`${good ? 'OK  ' : 'FAIL'} ${name} ${good ? '' : info}`); };
const root = path.resolve(import.meta.dirname, '..'); const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');
const version = /ASSET_VERSION = '([^']+)'/.exec(read('src/scene/Island.tsx'))?.[1];
ok('ASSET_VERSION is there', !!version);
const files = ['src', 'docs/wasser-look/vorlage'].flatMap((d) => fs.readdirSync(path.join(root, d), { recursive: true }).filter((f) => /\.(css|tsx?|js)$/.test(f)).map((f) => path.join(d, f)));
const old = files.flatMap((f) => [...read(f).matchAll(/\/img\/[\w./-]+\?v=([\w.-]+)/g)].filter((m) => m[1] !== version).map((m) => `${f}: ${m[0]}`));
ok('every version written out in a stylesheet is ASSET_VERSION', old.length === 0, `\n  ${old.join('\n  ')}\n  (Vorlage ändern, dann node scripts/wasser/uebernehmen.mjs)`);
const sw = read('public/sw.js'); const server = read('server/index.js');
ok('the worker keeps only pictures of its own version', /const mine = \(url\.searchParams\.get\('v'\) \?\? IMG_VERSION\) === IMG_VERSION && !\/no-store\/i/.test(sw) && /if \(mine && res\.ok/.test(sw));
ok('the server says no-store for another version, and reads its own from the built sw.js', /foreignPicture\(res\.req\) \? 'no-store'/.test(server) && /const IMG_VERSION = '__WB_IMG__'/.test(sw) && /const IMG_VERSION = '\(/.test(server));
console.log(bad ? `\n${bad} FAILED` : '\nall passed'); process.exit(bad ? 1 : 0);
