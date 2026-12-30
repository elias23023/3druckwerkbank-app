// Drives the two browsers Playwright does not bring here, without a package of its own:
//   WebKit   (the engine of Safari, as WebKitGTK)  over WebDriver: /usr/bin/WebKitWebDriver and MiniBrowser
//   Firefox  (any ordinary Firefox)                over Marionette: FIREFOX=<path to the program>
//   const b = await browser('webkit', { scale: 2, ruhe: true }); await b.open(url, [390, 844]); await b.js(() => document.title); …
// Both speak the same words: open, js, wait, shot, size, click, key, close. Needs Xvfb (a screen of its own per browser).
// GTK is not an iPhone: same engine for layout, style and script; other fonts, scrollbars, form fields, films and touch.
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import net from 'node:net'; import { spawn, execFileSync } from 'node:child_process';
import { sharp, pw } from '../wasser/lib.mjs';

const MINI = '/usr/lib/x86_64-linux-gnu/webkit2gtk-4.1/MiniBrowser';
/** Keys for b.key(): letters as they are, these two by name. */
export const ENTER = '\uE007', ESC = '\uE00C';
export const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));
const freePort = () => new Promise((ok, no) => { const s = net.createServer(); s.once('error', no); s.listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => ok(port)); }); });

/** Which of the two can run here, in one sentence each: '' = it can. */
export const missing = (engine) => (!fs.existsSync('/usr/bin/Xvfb') ? 'Xvfb is missing (apt-get install xvfb)'
  : engine === 'webkit' ? (fs.existsSync('/usr/bin/WebKitWebDriver') && fs.existsSync(MINI) ? '' : 'WebKit is missing (apt-get install webkit2gtk-driver)')
    : fs.existsSync(process.env.FIREFOX || '/usr/bin/firefox-esr') ? '' : 'Firefox is missing (FIREFOX=<path to the program>)');

const alive = new Set();
const killAll = () => { for (const p of alive) try { p.kill('SIGKILL'); } catch { /* gone */ } alive.clear(); };
process.once('exit', killAll); for (const s of ['SIGINT', 'SIGTERM']) process.once(s, () => { killAll(); process.exit(1); });
const run = (cmd, args, env) => { const p = spawn(cmd, args, { env, stdio: 'ignore' }); alive.add(p); p.once('exit', () => alive.delete(p)); return p; };

/** A screen that nobody sees; the number is the first free one. */
async function screen() {
  let n = 80; while (fs.existsSync(`/tmp/.X11-unix/X${n}`) || fs.existsSync(`/tmp/.X${n}-lock`)) n++;
  const p = run('Xvfb', [`:${n}`, '-screen', '0', '4400x2400x24', '-nolisten', 'tcp'], process.env);
  for (let i = 0; i < 60 && !fs.existsSync(`/tmp/.X11-unix/X${n}`); i++) await sleep(50);
  return { name: `:${n}`, stop: () => p.kill() };
}

// ---- WebKit: plain HTTP ----
async function webkit(env) {
  const port = await freePort(); const p = run('/usr/bin/WebKitWebDriver', [`--port=${port}`], env);
  const call = async (method, url, body) => {
    const r = await fetch(`http://127.0.0.1:${port}${url}`, { method, body: body === undefined ? undefined : JSON.stringify(body) });
    const { value } = await r.json(); if (!r.ok) throw new Error(`${value?.error}: ${String(value?.message).slice(0, 300)}`); return value;
  };
  let s; for (let i = 0; ; i++) try { s = await call('POST', '/session', { capabilities: { alwaysMatch: { 'webkitgtk:browserOptions': { binary: MINI, args: ['--automation'] } } } }); break; } catch (e) { if (i > 40) throw e; await sleep(100); }
  const at = `/session/${s.sessionId}`;
  return {
    version: `WebKitGTK ${s.capabilities.browserVersion}`,
    open: (url) => call('POST', `${at}/url`, { url }), run: (script, args) => call('POST', `${at}/execute/async`, { script, args }),
    frame: (id) => call('POST', `${at}/frame`, { id }), shot: () => call('GET', `${at}/screenshot`), rect: (r) => call('POST', `${at}/window/rect`, r), actions: (actions) => call('POST', `${at}/actions`, { actions }),
    close: async () => { await call('DELETE', at).catch(() => {}); p.kill(); },
  };
}

// ---- Firefox: Marionette, "<length>:<json>" over a socket ----
async function firefox(env, dir, { scale, ruhe }) {
  const port = await freePort(); const prefs = { 'marionette.port': port, 'layout.css.devPixelsPerPx': String(scale), 'ui.prefersReducedMotion': ruhe ? 1 : 0, 'intl.accept_languages': 'de-AT,de', 'browser.shell.checkDefaultBrowser': false, 'datareporting.policy.dataSubmissionEnabled': false, 'app.update.enabled': false, 'network.captive-portal-service.enabled': false, 'network.connectivity-service.enabled': false, 'browser.aboutwelcome.enabled': false, 'browser.newtabpage.enabled': false, 'network.proxy.type': 0 };
  const profile = path.join(dir, 'firefox'); fs.mkdirSync(profile); fs.writeFileSync(path.join(profile, 'user.js'), Object.entries(prefs).map(([k, v]) => `user_pref(${JSON.stringify(k)}, ${JSON.stringify(v)});`).join('\n'));
  const p = run(process.env.FIREFOX || '/usr/bin/firefox-esr', ['--marionette', '--remote-allow-system-access', '--no-remote', '--profile', profile, 'about:blank'], env);
  let sock; for (let i = 0; !sock; i++) { sock = await new Promise((ok) => { const c = net.connect(port, '127.0.0.1', () => ok(c)); c.once('error', () => ok(null)); }); if (!sock) { if (i > 150) throw new Error('Firefox does not answer'); await sleep(200); } }
  let buf = Buffer.alloc(0), id = 0; const open = new Map();
  sock.on('data', (d) => { buf = Buffer.concat([buf, d]); for (;;) { const c = buf.indexOf(58); if (c < 0) return; const n = +buf.subarray(0, c).toString(); if (buf.length < c + 1 + n) return; const m = JSON.parse(buf.subarray(c + 1, c + 1 + n).toString()); buf = buf.subarray(c + 1 + n); if (Array.isArray(m)) { const w = open.get(m[1]); open.delete(m[1]); if (m[2]) w?.no(new Error(`${m[2].error}: ${String(m[2].message).slice(0, 300)}`)); else w?.ok(m[3]); } } });
  const call = (name, params = {}) => new Promise((ok, no) => { const text = JSON.stringify([0, ++id, name, params]); open.set(id, { ok: (v) => ok(v && 'value' in v ? v.value : v), no }); sock.write(`${Buffer.byteLength(text)}:${text}`); });
  const s = await call('WebDriver:NewSession', {});
  return {
    version: `Firefox ${s?.capabilities?.browserVersion ?? ''}`.trim(),
    open: (url) => call('WebDriver:Navigate', { url }), run: (script, args) => call('WebDriver:ExecuteAsyncScript', { script, args, sandbox: null, newSandbox: false }),
    frame: (id) => call('WebDriver:SwitchToFrame', { id }), shot: async () => {   // Firefox's own picture leaves out backdrop-filter (the glass looks broken in it): photograph the screen instead (ImageMagick)
      if (!fs.existsSync('/usr/bin/import')) return call('WebDriver:TakeScreenshot', { full: false, hash: false });
      const [x, y, w, h] = await call('WebDriver:ExecuteScript', { script: 'const t = window.top, k = t.devicePixelRatio; return [t.mozInnerScreenX * k, t.mozInnerScreenY * k, t.innerWidth * k, t.innerHeight * k].map(Math.round);', args: [] });
      return execFileSync('/usr/bin/import', ['-display', env.DISPLAY, '-window', 'root', '-crop', `${w}x${h}+${x}+${y}`, '+repage', 'png:-'], { env: { ...process.env, LD_LIBRARY_PATH: '' }, maxBuffer: 1 << 28 }).toString('base64');
    }, rect: (r) => call('WebDriver:SetWindowRect', r), actions: (actions) => call('WebDriver:PerformActions', { actions }),
    close: async () => { await Promise.race([call('Marionette:Quit', { flags: ['eForceQuit'] }).catch(() => {}), sleep(1500)]); sock.destroy(); p.kill(); },
  };
}

// ---- Chromium: the same words through Playwright, to put the pictures side by side ----
async function chromium(scale, ruhe) {
  const c = await pw.chromium.launch(); const ctx = await c.newContext({ deviceScaleFactor: scale, locale: 'de-AT', timezoneId: 'Europe/Vienna', reducedMotion: ruhe ? 'reduce' : 'no-preference' }); const p = await ctx.newPage(); p.setDefaultTimeout(8000);
  const b = {
    engine: 'chromium', version: `Chromium ${c.version()}`, js: (fn, ...args) => p.evaluate(`(${fn})(...${JSON.stringify(args)})`),
    size: async (width, height) => { await p.setViewportSize({ width, height }); return [width, height]; }, open: async (url, [w, h] = [1920, 1080]) => { await p.goto('about:blank'); await b.size(w, h); await p.goto(url); },
    wait: (fn, args = [], ms = 15000) => p.waitForFunction(`(${fn})(...${JSON.stringify(args)})`, null, { timeout: ms }), shot: (path) => p.screenshot(path ? { path } : {}),
    click: (sel, text = '') => p.locator(sel).filter({ hasText: text }).filter({ visible: true }).first().click(), key: async (value) => { for (const v of value) await (v === ENTER ? p.keyboard.press('Enter') : v === ESC ? p.keyboard.press('Escape') : p.keyboard.insertText(v)); }, close: () => c.close(),
  };
  return b;
}

/** engine: webkit | firefox | chromium. scale: pixels per CSS pixel. ruhe: the system asks for reduced motion. */
export async function browser(engine, { scale = 1, ruhe = false } = {}) {
  if (engine === 'chromium') return chromium(scale, ruhe);
  const no = missing(engine); if (no) throw new Error(no);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'wb-treiber-')); fs.mkdirSync(path.join(dir, 'gtk-3.0'));
  fs.writeFileSync(path.join(dir, 'gtk-3.0/settings.ini'), `[Settings]\ngtk-enable-animations=${ruhe ? 'false' : 'true'}\n`);
  const x = await screen();
  const env = { ...process.env, DISPLAY: x.name, XDG_CONFIG_HOME: dir, HOME: dir, TZ: 'Europe/Vienna', LANGUAGE: 'de_AT:de', LANG: 'de_AT.UTF-8', GDK_SCALE: String(engine === 'webkit' ? scale : 1), http_proxy: '', https_proxy: '', HTTP_PROXY: '', HTTPS_PROXY: '', no_proxy: '*', LIBGL_ALWAYS_SOFTWARE: '1' };
  if (engine === 'firefox') env.LD_LIBRARY_PATH = [path.dirname(process.env.FIREFOX || ''), process.env.LD_LIBRARY_PATH].filter(Boolean).join(':');
  let d; try { d = await (engine === 'webkit' ? webkit(env) : firefox(env, dir, { scale, ruhe })); } catch (e) { x.stop(); fs.rmSync(dir, { recursive: true, force: true }); throw e; }
  const wrap = 'const done = arguments[arguments.length - 1], given = Array.prototype.slice.call(arguments, 0, -1); (async () => (FN)(...given))().then((v) => done({ v: v === undefined ? null : v }), (e) => done({ e: String((e && e.message) || e) }));';
  let cut = null;   // the page sits in a frame of this size
  const b = {
    engine, version: d.version,
    js: async (fn, ...args) => { const r = await d.run(wrap.replace('FN', () => String(fn)), args); if (r.e) throw new Error(r.e); return r.v; },
    /** Opens a page in a window of this size. A desktop browser is never as narrow as a phone: then the page sits in a frame
     *  of that size (rahmen.html of server.mjs), its media queries and 100dvh see the frame, and pictures are cut to it. */
    open: async (url, [w, h] = [1920, 1080]) => {
      await d.frame(null).catch(() => {}); cut = null;
      if (w < 500) { await d.open(new URL('/rahmen.html', url).href); await b.size(Math.max(w, 520), h); await b.js((url, w, h) => { const f = document.querySelector('iframe'); f.style.width = w + 'px'; f.style.height = h + 'px'; f.src = url; return new Promise((ok) => { f.onload = () => ok(true); }); }, url, w, h); await d.frame(0); cut = [w, h]; }
      else { await d.open('about:blank'); await b.size(w, h); await d.open(url); }
    },
    /** The inside of the window gets this size; says what it really became (a desktop browser may refuse to be as narrow as a phone). */
    size: async (w, h) => {
      let add = [0, 0]; for (let i = 0; i < 3; i++) {
        await d.rect({ x: 0, y: 0, width: w + add[0], height: h + add[1] }); let is; for (let k = 0; k < 20; k++) { await sleep(60); is = await b.js(() => [innerWidth, innerHeight]); if (is[0] === w && is[1] === h) return is; }
        add = [add[0] + w - is[0], add[1] + h - is[1]]; if (i === 2) return is;
      }
      return null;
    },
    wait: async (fn, args = [], ms = 15000) => { const end = Date.now() + ms; for (;;) { const v = await b.js(fn, ...args).catch(() => null); if (v) return v; if (Date.now() > end) throw new Error(`waited in vain for ${String(fn).slice(0, 120)}`); await sleep(100); } },
    shot: async (file) => { let png = Buffer.from(await d.shot(), 'base64'); if (cut) png = await sharp(png).extract({ left: 0, top: 0, width: Math.round(cut[0] * scale), height: Math.round(cut[1] * scale) }).png().toBuffer(); if (file) fs.writeFileSync(file, png); return png; },
    /** A real click in the middle of the first visible match. */
    click: async (sel, text = '') => {
      const at = await b.wait((sel, text) => { for (const e of document.querySelectorAll(sel)) { if (text && !e.textContent.includes(text)) continue; e.scrollIntoView({ block: 'nearest' }); const r = e.getBoundingClientRect(); if (r.width && r.height && getComputedStyle(e).visibility !== 'hidden') return [Math.round(r.x + r.width / 2), Math.round(r.y + r.height / 2)]; } return null; }, [sel, text], 8000).catch(() => { throw new Error(`nothing to click: ${sel} ${text}`); });
      await d.actions([{ type: 'pointer', id: 'maus', parameters: { pointerType: 'mouse' }, actions: [{ type: 'pointerMove', duration: 0, x: at[0], y: at[1] }, { type: 'pointerDown', button: 0 }, { type: 'pause', duration: 40 }, { type: 'pointerUp', button: 0 }] }]);
    },
    key: (value) => d.actions([{ type: 'key', id: 'tasten', actions: [...value].flatMap((v) => [{ type: 'keyDown', value: v }, { type: 'keyUp', value: v }]) }]),
    close: async () => { await d.close(); x.stop(); for (let i = 0; i < 10; i++) { await sleep(200); try { fs.rmSync(dir, { recursive: true, force: true }); break; } catch { /* the browser is still writing */ } } },
  };
  return b;
}
