// The check after an upload (scripts/baustelle-pruefen.mjs), as far as it goes without a browser: what counts against the site
// (scripts/baustelle-fehler.mjs), and the part without an account against a made-up private site on this machine.
//   node scripts/baustelle-pruefen-test.mjs
import http from 'node:http';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { ownErrors, ownFailure } from './baustelle-fehler.mjs';

let bad = 0; const ok = (name, cond, info = '') => { if (!cond) bad += 1; console.log(`${cond ? 'OK  ' : 'FAIL'} ${name}${cond ? '' : ` ${info}`}`); };
const SITE = 'https://site.example';

// ---- a failed answer of another service never hides one of the site ----
{
  const line = (url, status = 500) => `Failed to load resource: the server responded with a status of ${status} () ${url}`;   // Chromium's text, then m.location().url
  const own = line(`${SITE}/api/workshops/7/items`), weather = line('https://wetter.example/v1/forecast?x=1', 429), thrown = 'TypeError: x is not a function';
  ok('the weather service fails: its line goes, the 500 of the site stays', ownErrors(SITE, [own, weather, thrown], 1).join('|') === [own, thrown].join('|'), ownErrors(SITE, [own, weather, thrown], 1).join(' | '));
  ok('nothing foreign failed: every line counts', ownErrors(SITE, [own, weather, thrown], 0).length === 3);
  ok('an address that only begins like the site is foreign', ownErrors(SITE, [line(`${SITE}.evil.example/x`)], 1).length === 0);
  ok('the interface failing on the server counts', ownFailure(SITE, `${SITE}/api/workshops/7/items?since=3`, 500) === '500 /api/workshops/7/items' && ownFailure(SITE, `${SITE}/api/workshops/7/ops`, 503) !== '');
  ok('the wanted 401 and 404 of the interface do not', ownFailure(SITE, `${SITE}/api/auth/login`, 401) === '' && ownFailure(SITE, `${SITE}/api/files/abc`, 404) === '');
  ok('a missing file of the build counts, a good one does not', ownFailure(SITE, `${SITE}/img/insel-heute-640.webp`, 404) === '404 /img/insel-heute-640.webp' && ownFailure(SITE, `${SITE}/assets/index-1.js`, 200) === '');
  ok('another service is never the site', ownFailure(SITE, 'https://wetter.example/api/x', 500) === '' && ownFailure(SITE, 'https://wetter.example/img/x.png', 404) === '');
}

// ---- without an account: a private site that hands out a file of the app fails ----
{
  const HEAD = { 'Content-Security-Policy': "default-src 'self'", 'X-Content-Type-Options': 'nosniff', 'Strict-Transport-Security': 'max-age=31536000' };
  /** a made-up site; `files(path)`: the status of everything that ends like a file */
  const site = async ({ privat = true, files = () => 401 } = {}) => {
    const asked = []; const srv = http.createServer((req, res) => {
      const p = new URL(req.url, 'http://x').pathname; asked.push(p);
      if (p === '/') return res.writeHead(200, { ...HEAD, 'Content-Type': 'text/html' }).end(privat ? '<!doctype html><title>Anmelden</title>' : '<!doctype html><meta name="wb-stand" content="probe">');
      if (p === '/api/health') return res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify({ ok: true, db: true, bereit: true, stand: 'probe', private: privat }));
      if (p === '/api/workshops') return res.writeHead(401, { 'Content-Type': 'application/json' }).end('{"ok":false}');
      return res.writeHead(files(p), { 'Content-Type': 'text/plain' }).end('x');
    });
    await new Promise((r) => srv.listen(0, '127.0.0.1', r)); return { srv, asked, url: `http://127.0.0.1:${srv.address().port}` };
  };
  const script = path.join(path.dirname(fileURLToPath(import.meta.url)), 'baustelle-pruefen.mjs');
  const run = (url) => new Promise((done) => {
    const env = { ...process.env, PLAYWRIGHT: '/nirgends/playwright.js', NO_PROXY: '127.0.0.1' }; delete env.NODE_USE_ENV_PROXY;   // no browser is there, and none may be needed
    let out = ''; const p = spawn(process.execPath, [script, url, '--ohne-konto', '--stand', 'probe'], { env, stdio: ['ignore', 'pipe', 'pipe'] });
    for (const s of [p.stdout, p.stderr]) s.on('data', (d) => { out += d; }); p.on('close', (code) => done({ code, out }));
  });
  const LINE = /^(ok {2}|FAIL) ohne Anmeldung keine Seite, kein Skript und kein Bild der App \(401\)(.*)$/m;

  let s = await site(); let r = await run(s.url); s.srv.close();
  ok('a private site that refuses every file passes, without a browser', r.code === 0 && LINE.exec(r.out)?.[1] === 'ok  ' && /alle Prüfungen bestanden/.test(r.out), r.out);
  ok('it asked for the page, a script and a picture', ['/index.html', '/assets/index.js'].every((p) => s.asked.includes(p)) && s.asked.some((p) => p.startsWith('/img/')), s.asked.join(' '));

  s = await site({ files: (p) => (p.startsWith('/img/') ? 200 : 401) }); r = await run(s.url); s.srv.close();
  ok('a picture handed out without a session fails, and is named', r.code === 1 && LINE.exec(r.out)?.[1] === 'FAIL' && /200 \/img\//.test(LINE.exec(r.out)?.[2] ?? ''), r.out);

  s = await site({ files: (p) => (p.startsWith('/assets/') ? 404 : 401) }); r = await run(s.url); s.srv.close();
  ok('a 404 instead of the gate fails too: the gate did not stand in front', r.code === 1 && /404 \/assets\/index\.js/.test(LINE.exec(r.out)?.[2] ?? ''), r.out);

  s = await site({ privat: false, files: () => 200 }); r = await run(s.url); s.srv.close();
  ok('an open site is not asked for its gate', r.code === 0 && !LINE.test(r.out) && !s.asked.includes('/index.html'), r.out);
}

console.log(bad ? `${bad} FAILED` : 'all passed'); process.exit(bad ? 1 : 0);
