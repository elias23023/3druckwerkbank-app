import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';

/**
 * Installable app (PWA): fills the service worker (public/sw.js is the template) with the files of this build and an id for them.
 * The id is a hash over everything the shell consists of, so the same sources give the same id and any change gives a new one. See docs/PWA.md.
 */
/**
 * The files of a build the service worker keeps as its shell: scripts, stylesheet, fonts, and the one picture the page itself names (the mark in the
 * header, LOGO below). public/sw.js refuses to install when the page names a file under /assets that is not in its list: a kind of file the page
 * asks for ahead (shellPreload) must be in this list too (scripts/schale-test.mjs runs both against the worker).
 */
const SCHALE = /\.(js|css|woff2|webp)$/;
function pwaBuild(): Plugin {
  // no PNG icons in the shell: nothing offline needs them, and Hostinger's CDN runs .png/.jpg through an image service (docs/PWA.md)
  const SHELL_EXTRA = ['manifest.webmanifest'];
  let outDir = 'dist'; let files: string[] = [];
  return {
    name: 'wb-pwa-build', apply: 'build',
    configResolved(c) { outDir = path.resolve(c.root, c.build.outDir); },
    generateBundle(_o, bundle) { files = Object.keys(bundle).filter((f) => SCHALE.test(f)).sort(); },
    closeBundle() {
      const sw = path.join(outDir, 'sw.js'); if (!fs.existsSync(sw) || !files.length) return;
      const extra = SHELL_EXTRA.filter((f) => fs.existsSync(path.join(outDir, f)));
      const template = fs.readFileSync(sw, 'utf8');
      const hash = createHash('sha256').update(template).update(files.join('|'));
      for (const f of ['index.html', ...extra]) hash.update(fs.readFileSync(path.join(outDir, f)));
      const img = /ASSET_VERSION = '([^']+)'/.exec(fs.readFileSync('src/scene/Island.tsx', 'utf8'))?.[1] ?? '0';
      const list = ['/', ...files.map((f) => `/${f}`), ...extra.map((f) => `/${f}`)];
      fs.writeFileSync(sw, template.replace('__WB_BUILD__', hash.digest('hex').slice(0, 12)).replace('__WB_IMG__', img).replace("['__WB_FILES__']", JSON.stringify(list)));
    },
  };
}

/**
 * Which state this build is: the short commit and its date, a "+" when files were changed after that commit. Shown under
 * „Über diesen Entwurf“ and written into the page as <meta name="wb-stand"> (and its date as wb-stand-datum), never into the
 * scripts: a build without a change in the code keeps the names of its files, so visitors do not fetch them again.
 * A check can tell from the page which state a site serves
 * (scripts/baustelle-pruefen.mjs). Without git: "unbekannt".
 */
function stand(): { commit: string; datum: string } {
  const git = (a: string) => execSync(`git ${a}`, { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim();
  try { const [commit, datum] = git('log -1 --format=%h/%cs').split('/'); return { commit: commit + (git('status --porcelain') ? '+' : ''), datum: datum.split('-').reverse().join('.') }; }
  catch { return { commit: 'unbekannt', datum: '' }; }
}
const STAND = stand();
const standMeta = (): Plugin => ({ name: 'wb-stand', transformIndexHtml: (html) => html.replace('</head>', `  <meta name="wb-stand" content="${STAND.commit}" />\n    <meta name="wb-stand-datum" content="${STAND.datum}" />\n  </head>`) });

/**
 * The page asks for the part its first picture shows together with the main script, not after it: on a phone the shell (Mobile.tsx), on the desktop the start
 * world. Measured on 31.12. (nine pairs of runs, 100 ms delay, 10 Mbit/s) the phone's shell stood after 2.25 instead of 2.55 s in the middle. The condition is
 * the one the app itself chooses the shell by (MOBILE_QUERY in src/ui/Lazy.tsx; scripts/handy-test.mjs compares both), so neither fetches the files of the other.
 */
const HANDY = '(max-width: 900px), (orientation: portrait) and (max-width: 1100px), (orientation: landscape) and (max-height: 500px) and (max-width: 1000px) and (pointer: coarse)';
const SCHREIBTISCH = `not (${HANDY.split(', ').map((x) => `(${x})`).join(' or ')})`;   // (a browser that cannot read it fetches the start world a moment later)
/** The mark in the header (Logo in src/ui/TopBar.tsx) as the build names it. Both shells show it, so the page asks for it on every screen, together with the
 *  main script: it is a file of its own (`?no-inline`), no longer 5 kB of text inside the script, and stands there when the header does. */
const LOGO = /^assets\/logo-96-[^/]+\.webp$/;
const shellPreload = (): Plugin => ({ name: 'wb-shell-preload', apply: 'build', transformIndexHtml: { order: 'post', handler: (html, ctx) => {
  const files = ctx.bundle ?? {};
  const links = (source: string, media: string) => {
    const seen = new Set<string>();
    const add = (name: string) => { const f = files[name]; if (seen.has(name) || f?.type !== 'chunk' || f.isEntry) return; seen.add(name); f.imports.forEach(add); };
    for (const f of Object.values(files)) if (f.type === 'chunk' && f.facadeModuleId?.endsWith(source)) add(f.fileName);
    if (!seen.size) throw new Error(`wb-shell-preload: ${source} is not a file of its own in this build`);
    return [...seen].sort().map((f) => `  <link rel="modulepreload" crossorigin href="/${f}" media="${media}" />\n  `).join('');
  };
  const logo = Object.keys(files).filter((f) => LOGO.test(f));
  if (logo.length !== 1 || !SCHALE.test(logo[0])) throw new Error(`wb-shell-preload: the mark of the header is not one file of the shell in this build (${logo.join(', ') || 'none'})`);
  return html.replace('</head>', `  <link rel="preload" as="image" type="image/webp" href="/${logo[0]}" />\n  ${links('/src/mobile/Mobile.tsx', HANDY)}${links('/src/worlds/Start.tsx', SCHREIBTISCH)}</head>`);
} } });

export default defineConfig({
  plugins: [react(), standMeta(), shellPreload(), pwaBuild()],
  base: '/',
  build: { target: 'es2022', sourcemap: false },
});
