// The page and the service worker name the same files: what vite.config.ts writes into the page under /assets is in the list the worker installs.
//   node scripts/schale-test.mjs
// public/sw.js refuses to install when the page names a file under /assets that is not in its own list (precache: "/ belongs to
// another build"). Since the mark of the header left the script (src/ui/TopBar.tsx, `?no-inline`), the page asks for a picture ahead
// (shellPreload), and the list takes pictures of that kind (SCHALE, pwaBuild): the two go together or not at all. One without the
// other is only seen after a build, in a browser, as an app that no longer installs. So this test runs the real pieces without a
// build: the two plugins of vite.config.ts on a made-up bundle with the names Vite gives, then the worker's own precache() on what
// they wrote, with a made-up server. Nothing is written outside a folder of its own under the system's temp folder.
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import vm from 'node:vm';
const root = path.resolve(import.meta.dirname, '..');
process.chdir(root);   // (pwaBuild reads src/scene/Island.tsx from where the build runs)
let bad = 0, n = 0; const ok = (good, name, info = '') => { n++; if (!good) bad++; console.log(`${good ? 'ok  ' : 'FAIL'} ${name}${!good && info ? `   ${info}` : ''}`); };
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');

const config = (await import('../vite.config.ts')).default;
const plugin = (name) => config.plugins.flat(Infinity).find((p) => p?.name === name);
const preload = plugin('wb-shell-preload'), pwa = plugin('wb-pwa-build');
ok(typeof preload?.transformIndexHtml?.handler === 'function' && typeof pwa?.generateBundle === 'function' && typeof pwa?.closeBundle === 'function', 'vite.config.ts has the two plugins this test runs');

// a bundle as Vite names it: the main script, the two shells with a shared piece, the stylesheet, a font, and the mark of the header
const chunk = (fileName, facadeModuleId, imports = [], isEntry = false) => ({ type: 'chunk', fileName, facadeModuleId, imports, isEntry });
const asset = (fileName) => ({ type: 'asset', fileName });
const LOGO = 'assets/logo-96-Dk3_a-Zq.webp';
const bundle = (logo = [LOGO]) => Object.fromEntries([
  chunk('assets/index-AAAA1111.js', path.join(root, 'index.html'), [], true),
  chunk('assets/Mobile-BBBB2222.js', path.join(root, 'src/mobile/Mobile.tsx'), ['assets/teil-CCCC3333.js']), chunk('assets/teil-CCCC3333.js', null),
  chunk('assets/Start-DDDD4444.js', path.join(root, 'src/worlds/Start.tsx'), ['assets/teil-CCCC3333.js']),
  asset('assets/index-EEEE5555.css'), asset('assets/inter-latin-400-normal-FFFF6666.woff2'), ...logo.map(asset),
].map((f) => [f.fileName, f]));
/** index.html as Vite leaves it before the plugins of the project: the script and the stylesheet under their built names */
const seite = read('index.html').replace('<script type="module" src="/src/main.tsx"></script>', '<script type="module" crossorigin src="/assets/index-AAAA1111.js"></script>').replace('</head>', '  <link rel="stylesheet" crossorigin href="/assets/index-EEEE5555.css">\n  </head>');
ok(seite.includes('/assets/index-AAAA1111.js') && seite.includes('/assets/index-EEEE5555.css'), 'index.html still has the one script tag this test replaces');

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'wb-schale-'));
try {
  /** what the build leaves: the page after shellPreload, and the worker after pwaBuild (its list of files filled in) */
  const baue = (b) => {
    const html = preload.transformIndexHtml.handler(seite, { bundle: b });
    const out = path.join(tmp, 'dist'); fs.rmSync(out, { recursive: true, force: true }); fs.mkdirSync(out, { recursive: true });
    fs.writeFileSync(path.join(out, 'index.html'), html); fs.copyFileSync(path.join(root, 'public/sw.js'), path.join(out, 'sw.js')); fs.copyFileSync(path.join(root, 'public/manifest.webmanifest'), path.join(out, 'manifest.webmanifest'));
    pwa.configResolved({ root: tmp, build: { outDir: 'dist' } }); pwa.generateBundle({}, b); pwa.closeBundle();
    return { html, sw: fs.readFileSync(path.join(out, 'sw.js'), 'utf8') };
  };
  /** the worker's own precache() against a server that has `files` (path → content type); resolves to the paths it stored, rejects as the worker does */
  const installiere = async ({ html, sw }, files) => {
    const stored = [];
    const antwort = (body, type) => ({ ok: true, status: 200, redirected: false, type: 'basic', headers: { get: (k) => (k === 'content-type' ? type : null) }, clone() { return this; }, text: async () => body });
    const ctx = vm.createContext({
      self: { addEventListener() {}, location: { origin: 'https://werkbank.example' }, clients: { claim: async () => {} }, skipWaiting: async () => {} },
      caches: { open: async () => ({ put: async (p) => { stored.push(p); }, match: async () => undefined }) },
      // the server of the app answers a file it does not have with the page (200, text/html): the worker must not take that for the file
      fetch: async (p) => (p === '/' ? antwort(html, 'text/html; charset=utf-8') : files[p] ? antwort('x', files[p]) : antwort(html, 'text/html; charset=utf-8')),
      URL, console, setTimeout, clearTimeout, AbortController,
    });
    vm.runInContext(sw, ctx, { filename: 'sw.js' });
    await ctx.precache();
    return stored;
  };
  const art = (f) => (f.endsWith('.js') ? 'text/javascript' : f.endsWith('.css') ? 'text/css' : f.endsWith('.woff2') ? 'font/woff2' : f.endsWith('.webp') ? 'image/webp' : 'application/manifest+json');
  const server = (b) => Object.fromEntries([...Object.keys(b), 'manifest.webmanifest'].map((f) => [`/${f}`, art(f)]));
  const grund = (p) => p.then(() => '', (e) => String(e?.message ?? e));

  const b = bundle(); let gebaut = null, fehler = ''; try { gebaut = baue(b); } catch (e) { fehler = String(e?.message ?? e); }
  ok(!!gebaut, 'the two plugins build the page and the worker from the bundle', fehler);
  if (!gebaut) throw new Error('nothing built: the checks below have nothing to run on');
  const liste = JSON.parse(/const PRECACHE = (\[[^\]]*\]);/.exec(gebaut.sw)?.[1] ?? '[]');
  const genannt = [...gebaut.html.matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g)].map((m) => m[1]);
  const vor = [...gebaut.html.matchAll(/<link[^>]*rel="preload"[^>]*>/g)].map((m) => m[0]);
  ok(vor.length === 1 && vor[0].includes(`href="/${LOGO}"`) && vor[0].includes('as="image"') && !/media=|crossorigin/.test(vor[0]), 'the page asks for the mark of the header ahead: once, as a picture, on every screen (both shells show it)', vor.join(' '));
  ok(/<\/head>/.test(gebaut.html) && gebaut.html.indexOf(vor[0]) < gebaut.html.indexOf('</head>'), 'the link stands in the head');
  ok(liste.includes(`/${LOGO}`) && liste.includes('/') && liste.includes('/manifest.webmanifest'), 'the list of the worker has the mark, the page and the manifest', liste.join(' '));
  ok(genannt.length >= 6 && genannt.every((f) => liste.includes(f)), 'every file the page names under /assets is in the list of the worker', genannt.filter((f) => !liste.includes(f)).join(' '));
  { const stored = await installiere(gebaut, server(b)).catch((e) => String(e?.message ?? e));
    ok(Array.isArray(stored) && stored.includes(`/${LOGO}`) && stored.length === liste.length, 'the worker installs what the build wrote, the mark with it', String(stored)); }

  // the two cannot drift apart unseen: each half alone is refused, by the worker or by the build
  { const ohne = { html: gebaut.html, sw: gebaut.sw.replace(`,"/${LOGO}"`, '') }; const e = await grund(installiere(ohne, server(b)));
    ok(ohne.sw !== gebaut.sw && /belongs to another build/.test(e), 'a page that asks for the mark while the list lacks it: the worker refuses to install (so the test above can fail)', e || 'it installed'); }
  { let e = ''; try { baue(bundle([])); } catch (x) { e = String(x.message); }
    ok(/wb-shell-preload: the mark of the header/.test(e), 'a build in which the mark is no file of its own stops (the import lost its ?no-inline)', e || 'it built'); }
  { let e = ''; try { baue(bundle([LOGO, 'assets/logo-96-Zweite00.webp'])); } catch (x) { e = String(x.message); }
    ok(/wb-shell-preload: the mark of the header/.test(e), 'two files that look like the mark stop the build as well', e || 'it built'); }
  ok(/^import logoUrl from '\.\.\/assets\/logo-96\.webp\?no-inline';$/m.test(read('src/ui/TopBar.tsx')) && fs.existsSync(path.join(root, 'src/assets/logo-96.webp')), 'the header imports the mark as a file of its own (?no-inline), and the file is there');
  // the worker checks the picture like every other file: the page in its place (a deploy half done, a missing file) is not stored
  { const s = server(b); delete s[`/${LOGO}`]; const e = await grund(installiere(gebaut, s));
    ok(e.includes(LOGO) && /text\/html/.test(e), 'a server that answers the mark with the page: nothing is stored', e || 'it installed'); }
} catch (e) { ok(false, 'the test ran to its end', String(e?.message ?? e)); } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
console.log(bad ? `\n${bad} of ${n} FAILED` : `\nall ${n} passed`); process.exit(bad ? 1 : 0);
