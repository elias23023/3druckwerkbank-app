#!/usr/bin/env node
// node scripts/csp-test.mjs   Nothing in the source that the Content-Security-Policy of the real site would block. Every check in a
// browser here runs against the preview, which sends no policy; the real one is only met after a deployment, where the browser blocks
// without a word. This test reads the policy itself out of server/index.js (with and without Google sign-in) and derives from it what
// the source must not hold: a style block or a script made at run time, eval, a frame, a worker out of a blob, an address the policy
// does not name. So a change of the policy changes what is looked for. The pages the server builds itself are read too, and the build
// when there is one (the packages are only there: run it again after `npm run build`). It reads text: an address in a variable, or
// what a package puts together at run time, it cannot see. Without a browser, without a server.
import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module'; import { fileURLToPath, pathToFileURL } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), at = (f) => path.join(ROOT, f), rd = (f) => fs.readFileSync(at(f), 'utf8');
const { parseSync } = await import(pathToFileURL(createRequire(at('package.json')).resolve('rolldown/utils')).href); // (the parser the build uses: it knows where the comments are)
let bad = 0; const ok = (name, good, info = '') => { if (!good) bad += 1; console.log(`${good ? 'OK  ' : 'FAIL'} ${name}${good || !info ? '' : `\n     ${[info].flat().join('\n     ')}`}`); };

// ---- the policy, as the server puts it together ----
const server = rd('server/index.js'), made = /^const G = [^\n]*\nconst CSP = \[[\s\S]*?\]\.join\('; '\);/m.exec(server)?.[0];
if (!made) { console.log('FAIL the policy is not where this test reads it (`const G = …` and `const CSP = […].join(\'; \')` in server/index.js): read it here in its new form'); process.exit(1); }
const parse = (text) => new Map(text.split(';').map((s) => s.trim().split(/\s+/)).filter((w) => w[0]).map(([name, ...src]) => [name, src]));
const policy = (env) => parse(new Function('env', `${made}\nreturn CSP;`)(env));
const STRICT = policy({}), GOOGLE = policy({ GOOGLE_CLIENT_ID: 'x.apps.googleusercontent.com' });
/** what a directive allows: its own list, or the one it falls back to */
const BACK = { 'worker-src': ['child-src', 'script-src'], 'frame-src': ['child-src'], 'style-src-attr': ['style-src'] };
const list = (p, dir) => p.get(dir) ?? (BACK[dir] ?? []).map((d) => p.get(d)).find(Boolean) ?? p.get('default-src') ?? [];
const has = (p, dir, word) => list(p, dir).includes(word);

ok('every answer of the server carries the policy', /'Content-Security-Policy': CSP\b/.test(server));
for (const [name, p] of [['without Google', STRICT], ['with Google', GOOGLE]]) {
  const all = [...p.values()].flat(), scripts = list(p, 'script-src').filter((s) => s !== "'self'");
  ok(`${name}: no directive is open to everything, nothing allows eval`, !all.some((s) => /^(\*|https?:|wss?:|http:\/\/.*|'unsafe-eval'|'unsafe-hashes')$/.test(s)), all.join(' '));
  ok(`${name}: scripts only from here${scripts.length ? ' and one named file' : ''}, never written into the page`, list(p, 'script-src').includes("'self'") && scripts.every((s) => /^https:\/\/[a-z0-9.-]+\/.*[^/]$/.test(s)) && scripts.length <= 1, list(p, 'script-src').join(' '));
  ok(`${name}: the rest falls back to this site; no plug-in, no frame around the app, no foreign base or form target`, ['default-src', 'base-uri', 'form-action'].every((d) => p.get(d)?.join() === "'self'") && ['object-src', 'frame-ancestors'].every((d) => p.get(d)?.join() === "'none'"), [...p].map(([d, s]) => `${d} ${s.join(' ')}`));
}
const foreign = (p) => [...p].filter(([d]) => !['frame-ancestors'].includes(d)).flatMap(([, s]) => s).filter((s) => s.includes('//'));
ok('without Google: rules for styles only from our own files, and Google is named nowhere', STRICT.get('style-src')?.join() === "'self'" && STRICT.get('frame-src')?.join() === "'none'" && !foreign(STRICT).some((s) => /google/.test(s)), foreign(STRICT));

// ---- what that policy forbids in the source ----
/** [what it is, the directive that blocks it, found by, in which kind of file] for the policy `p`; an entry is only there while the policy blocks it */
const forbidden = (p) => [
  !has(p, 'style-src', "'unsafe-inline'") && ['a style block made at run time (style-src; `style=` on an element is fine)', /createElement\(\s*['"`]style['"`]|<style[\s>]/i, 'code html'],
  !has(p, 'style-src-attr', "'unsafe-inline'") && ['a style written onto an element as text (style-src-attr; `el.style.x = …` is fine)', /setAttribute\(\s*['"`]style['"`]|<[a-z][^<>]*\sstyle\s*=\s*["']/i, 'code html'],
  !has(p, 'script-src', "'unsafe-inline'") && ['a script written into the page (script-src)', /<script\b(?![^>]*\bsrc\s*=)[^>]*>|(?<![\w-])javascript:|setAttribute\(\s*['"`]on[a-z]+['"`]/i, 'code html'],
  !has(p, 'script-src', "'unsafe-inline'") && ['a handler written into the page (script-src)', /<[a-z][^<>]*\son[a-z]+\s*=/i, 'html'],
  !has(p, 'script-src', "'unsafe-inline'") && ['a script made at run time that is no file (script-src; one that gets its `.src` is fine)', /createElement\(\s*['"`]script['"`]\s*\)(?![\s\S]{0,300}?\.src\s*=(?!=))/i, 'code'],
  !has(p, 'script-src', "'unsafe-eval'") && ['text run as a script (script-src without eval)', /(?:(?<![\w.$])|\b(?:window|globalThis|self)\.)eval\s*\(|\(\s*0\s*,\s*eval\s*\)|\bnew Function\s*\(|(?<![\w.$])Function\s*\(|\bset(?:Timeout|Interval)\(\s*['"`]/, 'code built'],
  !has(p, 'script-src', "'unsafe-eval'") && !has(p, 'script-src', "'wasm-unsafe-eval'") && ['WebAssembly (script-src without wasm)', /\bWebAssembly\s*\./, 'code built'],
  has(p, 'frame-src', "'none'") && ['a frame (frame-src)', /<i?frame[\s>]|createElement\(\s*['"`]i?frame['"`]/i, 'code html'],
  has(p, 'object-src', "'none'") && ['a plug-in (object-src)', /<(?:object|embed)[\s>]|createElement\(\s*['"`](?:object|embed)['"`]/i, 'code html'],
  !has(p, 'worker-src', 'blob:') && ['a worker that is not a file of the app (worker-src)', /\bnew (?:Shared)?Worker\(\s*(?!new URL\(\s*['"`]\.{1,2}\/|['"`]\/(?!\/))/, 'code'],
].filter(Boolean);

// ---- addresses ----
/** Addresses people tap or that are only a name. The browser never loads them by itself, so the policy need not name them. Host -> why. */
const ONLY_LINK = { 'www.w3.org': 'the name of SVG and XML, never loaded', 'wiki.bambulab.com': 'maintenance pages people open themselves (src/lib/wartung.ts)', 'help.prusa3d.com': 'the same for Prusa' };
/** … and what only the packages in the build name */
const ONLY_LINK_BUILT = { 'react.dev': "the pages React's error messages point to" };
/** where an address is loaded by the browser itself, and which directives decide then (null: it only stands there) */
const LOADS = [[/(?:\bfetch|EventSource|WebSocket|sendBeacon|\.open)\(\s*['"`]$/, ['connect-src']], [/(?:\bimport|importScripts|Worker)\(\s*['"`]$/, ['script-src']], [/url\(\s*['"]?$/i, ['img-src', 'font-src']], [/@import\s+['"]$/i, ['style-src']]];
const TAG = { img: ['img-src'], input: ['img-src'], source: ['img-src', 'media-src'], video: ['media-src'], audio: ['media-src'], track: ['media-src'], script: ['script-src'], iframe: ['frame-src'], frame: ['frame-src'], link: ['style-src', 'img-src', 'manifest-src'], form: ['form-action'], object: ['object-src'], embed: ['object-src'] };
const ANY_SRC = ['script-src', 'img-src', 'media-src', 'frame-src'];
function loads(before) {
  for (const [re, dirs] of LOADS) if (re.test(before)) return dirs;
  const m = /<([a-z][\w.]*)\b[^<>]*\b(src|srcset|poster|href|action|data)\s*=\s*\{?['"`]$/i.exec(before); if (!m) return /\.src\s*=\s*['"`]$/.test(before) ? ANY_SRC : null;
  return m[2].toLowerCase() === 'poster' ? ['img-src'] : TAG[m[1].toLowerCase()] ?? (m[2].toLowerCase() === 'href' ? null : ANY_SRC); // (`href` on anything but <link> is a link to tap)
}
const FETCH = ['connect-src', 'script-src', 'style-src', 'img-src', 'font-src', 'media-src', 'frame-src'];
/** does a source of the policy (`https://host`, `https://*.host`, `https://host/path/`, `https://host/file`) cover this address */
const covers = (source, u) => { let s; try { s = new URL(source.replace('//*.', '//wildcard.')); } catch { return false; }
  const host = source.includes('//*.') ? u.hostname.endsWith(s.hostname.slice('wildcard'.length)) : u.hostname === s.hostname;
  return s.protocol === u.protocol && host && s.port === u.port && (!/\/\/[^/]+\//.test(source) || (s.pathname.endsWith('/') ? u.pathname.startsWith(s.pathname) : u.pathname === s.pathname)); };
const ADDRESS = /(?:\b(https?|wss?):)?\/\/([a-z0-9][a-z0-9.-]*\.[a-z]{2,}|localhost|\d+\.\d+\.\d+\.\d+)(:\d+)?([^\s'"`)<>\\]*)/gi;

// ---- reading the files ----
const lineOf = (text, i) => text.slice(0, i).split('\n').length;
/** the text without its comments, place for place (so a line stays the line) */
const blank = (text, from, to) => text.slice(0, from) + text.slice(from, to).replace(/[^\n]/g, ' ') + text.slice(to);
function bare(file, text) {
  if (/\.(?:css|webmanifest)$/.test(file)) { for (const m of text.matchAll(/\/\*[\s\S]*?\*\//g)) text = blank(text, m.index, m.index + m[0].length); return text; }
  if (file.endsWith('.html')) { for (const m of text.matchAll(/<!--[\s\S]*?-->/g)) text = blank(text, m.index, m.index + m[0].length); return text; }
  const r = parseSync(file, text); if (r.errors.length) throw new Error(`${file} cannot be read: ${r.errors[0].message}`);
  for (const c of r.comments) text = blank(text, c.start, c.end); return text;
}
/** What the policies would block in one file. `kind`: code, html, css or built (a file of the build: packages are in it); `code html` for code that holds a page as text. */
function blocked(file, raw, kind, strict = STRICT, wide = GOOGLE) {
  const text = bare(file, raw), out = [], say = (i, what) => out.push(`${file}:${lineOf(text, i)}  ${what}`);
  for (const [what, re, where] of forbidden(strict)) if (where.split(' ').some((w) => kind.split(' ').includes(w))) for (const m of text.matchAll(new RegExp(re, `${re.flags}g`))) say(m.index, `${what}: ${m[0].slice(0, 60)}`);
  for (const m of text.matchAll(ADDRESS)) {
    const before = text.slice(Math.max(0, m.index - 200), m.index), dirs = loads(before);
    if (!m[1] && !dirs) continue; // (`//` without a scheme is an address only where something is loaded)
    let u; try { u = new URL(`${m[1] ?? 'https'}:${m[0].slice(m[0].indexOf('//')).replace(/\$\{.*$/, '')}`); } catch { continue; }
    if ((dirs ?? FETCH).some((d) => list(wide, d).some((s) => covers(s, u)))) continue;
    const link = { ...ONLY_LINK, ...(kind === 'built' ? ONLY_LINK_BUILT : {}) }[u.hostname]; if (link && !dirs) { used.add(u.hostname); continue; }
    say(m.index, dirs ? `${m[0].slice(0, 80)} is loaded here, and ${dirs.join(' / ')} does not allow it: add it to CSP in server/index.js` : `${u.hostname} is not in the policy: if the browser loads it, add it to CSP in server/index.js; if people only tap it, add it to ONLY_LINK in this test`);
  }
  return out;
}
const used = new Set();
const walk = (dir) => fs.readdirSync(at(dir), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(`${dir}/${e.name}`) : [`${dir}/${e.name}`]));
const kindOf = (f) => (/\.(?:tsx?|m?js)$/.test(f) ? 'code' : f.endsWith('.html') ? 'html' : /\.(?:css|webmanifest)$/.test(f) ? 'css' : null);

// ---- the guard itself: it finds what it is for, and leaves alone what is allowed ----
const finds = (file, text, kind = kindOf(file)) => blocked(file, text, kind).length;
const PLANTED = [['a.tsx', "const s = document.createElement('style'); s.textContent = css;"], ['a.tsx', 'export const A = () => <style>{css}</style>;'], ['a.html', '<style>body{}</style>'], ['a.html', '<script>go()</script>'], ['a.html', '<body onload="go()">'],
  ['a.ts', "el.setAttribute('onclick', 'go()');"], ['a.ts', "const s = document.createElement('script'); s.textContent = code; document.head.appendChild(s);"], ['a.ts', 'const x = eval(text);'], ['a.ts', 'const x = window.eval(text);'], ['a.ts', 'const x = (0, eval)(text);'], ['a.ts', "const f = Function('return 1');"], ['a.ts', 'const f = Function(text);'], ['a.ts', "const f = new Function('a', 'return a');"], ['a.ts', "setTimeout('go()', 10);"], ['a.ts', 'await WebAssembly.instantiate(bytes);'],
  ['a.tsx', 'export const A = () => <iframe src="/x" />;'], ['a.tsx', 'export const A = () => <embed src="/x" />;'], ['a.ts', 'const w = new Worker(URL.createObjectURL(blob));'], ['a.ts', "const r = await fetch('https://fonts.example.com/a.css');"],
  ['a.ts', "const r = await fetch(`https://wiki.bambulab.com/en/${page}`);"], ['a.ts', "const HOST = 'https://cdn.example.org';"], ['a.css', '@import "https://fonts.example.com/inter.css";'], ['a.css', '.a { background: url(//cdn.example.org/a.png); }'],
  ['a.css', '.a { background: url("https://api.open-meteo.com/a.png"); }'], ['a.html', '<link rel="stylesheet" href="https://fonts.example.com/a.css">'], ['a.tsx', 'export const A = () => <img src="https://accounts.google.com/gsi/logo.png" />;'], ['a.ts', "const ws = new WebSocket('wss://live.example.org/x');"]];
const missed = PLANTED.filter(([f, t]) => finds(f, t) !== 1).map(([f, t]) => `${f}: ${t} (${finds(f, t)})`);
ok(`the guard names each of ${PLANTED.length} planted faults, once`, !missed.length, missed);
const ALLOWED = [['a.tsx', "export const A = () => <div style={{ color: 'red' }} onClick={() => go()}><a href=\"https://wiki.bambulab.com/en/x1\">Wiki</a></div>;"], ['a.ts', "el.style.setProperty('--x', '1'); el.setAttribute('style', 'top: 0');"], ['a.ts', "// document.createElement('style'), eval(x), https://fonts.example.com\n/* <script>go()</script> */ const a = 1;"],
  ['a.ts', "const r = await fetch(`https://api.open-meteo.com/v1/forecast?${p}`); const w = new Worker(new URL('../lib/stl.worker.ts', import.meta.url), { type: 'module' });"], ['a.ts', "s.src = 'https://accounts.google.com/gsi/client';"],
  ['a.ts', "const svg = '<svg xmlns=\"http://www.w3.org/2000/svg\"/>'; const u = `https://${host}/x`; const hint = 'mit http:// oder https:// beginnen'; const medieval = retrieval(x);"], ['a.css', '/* url(https://cdn.example.org/a.png) */ .a { background: url("data:image/svg+xml,%3Csvg xmlns=\'http://www.w3.org/2000/svg\'/%3E"), url(/img/a.webp); }'],
  ['a.html', '<!-- <script>go()</script> --><script type="module" src="/src/main.tsx"></script><link rel="icon" href="/icons/a.png" />']];
const wrong = ALLOWED.flatMap(([f, t]) => blocked(f, t, kindOf(f)));
ok('… and says nothing about what the policy allows, nor about comments', !wrong.length, wrong);
ok('a page that stands in code as text is read as a page too: its style block, its handler and its script without a file are named', blocked('a.js', 'const page = `<!doctype html><style>a{}</style><body onload="go()"><script>go()</script><script src="/a.js" defer></script><p style="top:0">`;', 'code html').length === 3);
const planted = (part) => { const hit = PLANTED.find(([, t]) => t.includes(part)); if (!hit) throw new Error(`no planted fault with ${part}`); return hit; }; // (by its text, so a new entry moves nothing)
const loose = new Map(STRICT).set('style-src', ["'self'", "'unsafe-inline'"]).set('frame-src', ["'self'"]).set('connect-src', [...list(STRICT, 'connect-src'), 'https://fonts.example.com']);
const tight = new Map(STRICT); tight.delete('style-src-attr');
ok('what is looked for follows the policy: one that allows style blocks, frames and another address lets them pass (eval stays a fault), one without `style=` as text names that',
  ["createElement('style')", '<iframe', "fetch('https://fonts.example.com"].every((part) => !blocked(...planted(part), 'code', loose, loose).length) && blocked(...planted('= eval('), 'code', loose, loose).length === 1 && blocked('a.ts', ALLOWED[1][1], 'code', tight, tight).length === 1, [...loose].map(([d, x]) => `${d} ${x.join(' ')}`));
used.clear();

// ---- the source ----
const files = ['index.html', 'public/sw.js', 'public/manifest.webmanifest', ...walk('src'), ...walk('docs/wasser-look/vorlage')].filter((f) => kindOf(f) && !f.endsWith('.d.ts'));
const found = files.flatMap((f) => blocked(f, rd(f), kindOf(f)));
ok(`${files.length} files of the app (src, index.html, public, the source of the look): nothing the policy of the real site would block`, !found.length && files.length > 200, found);
const idle = Object.keys(ONLY_LINK).filter((h) => !used.has(h));
ok('every address in ONLY_LINK is still in the source', !idle.length, idle.map((h) => `${h} is named nowhere any more: take it out of ONLY_LINK`));

// ---- the pages the server builds itself (the sign-in page of the private site, the pages that wait): they go out under the same policy ----
// (Every file of the server that holds a whole page. One whose page brings a policy of its own is not sent by the server: the page inside a backup, opened from disk.)
const pages = fs.readdirSync(at('server')).filter((f) => f.endsWith('.js')).map((f) => `server/${f}`).filter((f) => /<!doctype html/i.test(rd(f)) && !/http-equiv="Content-Security-Policy"/i.test(rd(f)));
const foundPages = pages.flatMap((f) => blocked(f, rd(f), 'code html'));
ok(`the pages the server builds itself (${pages.join(', ') || 'none found'}): nothing the policy would block`, !foundPages.length && pages.length > 0, foundPages);

// ---- the build, when there is one: the packages are in it ----
// (Only eval, WebAssembly and addresses: React carries code for <style> and <script> elements that this app never reaches, and it is
// not text of ours. The page of the build is read in full.)
if (!fs.existsSync(at('dist/assets')) || !fs.existsSync(at('dist/index.html'))) console.log('NOTE no build under dist/: the packages (React, zustand, the fonts) are not looked at here. They are after `npm run build`.');
else {
  let built = [], n = 0, when = '';
  try {
    when = fs.statSync(at('dist/index.html')).mtime.toISOString().slice(0, 16).replace('T', ' ');
    built = blocked('dist/index.html', rd('dist/index.html'), 'html');
    for (const f of ['dist/sw.js', ...walk('dist/assets')].filter((f) => /\.(?:m?js|css)$/.test(f) && fs.existsSync(at(f)))) { n += 1; built.push(...blocked(f, rd(f), f.endsWith('.css') ? 'css' : 'built')); }
    ok(`the build under dist/ (${n} files, built ${when} UTC): no eval, no WebAssembly, no address outside the policy, nothing written into its page`, !built.length && n > 10, [...built, 'an old build? then build again: npm run build']);
  } catch (e) { if (e.code === 'ENOENT') console.log('NOTE the build under dist/ changed while it was read (a build is running): not looked at this time.'); else ok('the build under dist/ can be read', false, [e.message, 'a build is running? then run this test again when it is done']); }
}
console.log(bad ? `\n${bad} check(s) failed` : '\nall checks passed'); process.exit(bad ? 1 : 0);
