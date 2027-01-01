import { useSyncExternalStore } from 'react';

/**
 * Installable app (PWA): registers the service worker (public/sw.js) and tells the page when a newer build is ready.
 * Nothing reloads by itself. A running app keeps its build until the user presses „Neu laden“; a freshly started app
 * already has the new build (the page comes from the network first) and only lets the new service worker take over. See docs/PWA.md.
 */
const CHECK_EVERY = 15 * 60_000;
let updateReady = false;
let reloadCheck: (() => boolean) | null = null;
let reloadTimer: ReturnType<typeof setTimeout> | undefined;
function finishUpdate() {
  clearTimeout(reloadTimer);
  reloadTimer = undefined;
  const check = reloadCheck;
  reloadCheck = null;
  if (check?.()) location.reload();
}
let registration: ServiceWorkerRegistration | undefined;
const listeners = new Set<() => void>();
const setReady = (v: boolean) => { if (v !== updateReady) { updateReady = v; listeners.forEach((l) => l()); } };

/** True while a newer build than the running one is installed and waits for a reload. */
export const useUpdateReady = () => useSyncExternalStore((l) => { listeners.add(l); return () => { listeners.delete(l); }; }, () => updateReady);

/** Asks a service worker which files its build consists of. */
const filesOf = (sw: ServiceWorker) => new Promise<string[] | null>((resolve) => {
  const ch = new MessageChannel(); const timer = setTimeout(() => resolve(null), 3000);
  ch.port1.onmessage = (e) => { clearTimeout(timer); resolve(Array.isArray(e.data?.files) ? e.data.files : null); };
  sw.postMessage('wb-info', [ch.port2]);
});

/** Does this page already run the build of that service worker? (All of its scripts and stylesheets belong to the worker's file list.) */
async function sameBuild(sw: ServiceWorker) {
  const files = await filesOf(sw); if (!files) return false;
  const own = [...document.querySelectorAll<HTMLScriptElement>('script[src]')].map((s) => s.src)
    .concat([...document.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"]')].map((l) => l.href))
    .map((u) => new URL(u, location.href)).filter((u) => u.origin === location.origin).map((u) => u.pathname);
  return own.length > 0 && own.every((p) => files.includes(p));
}

/** A new worker is installed and waits: take it over silently if the page is already its build, otherwise show the hint. */
async function onWaiting(sw: ServiceWorker) {
  if (await sameBuild(sw)) sw.postMessage('wb-skip-waiting'); else setReady(true);
}

/** The first files a page names: the scripts of its build. */
const ersteDateien = (html: string) => [...html.matchAll(/\ssrc="(\/assets\/[^"]+\.js)"/g)].map((m) => m[1]);
/** Whether the page the server hands out now belongs to another build than the running one. A page without scripts (a door, a notice of the host) says nothing about it. Pure. */
export const andererStand = (html: string, eigene: readonly string[]): boolean => { const neu = ersteDateien(html); return neu.length > 0 && eigene.length > 0 && !eigene.some((x) => neu.includes(x)); };
let fragt: Promise<boolean> | undefined;
/**
 * A file of this build could not be fetched: was it the connection, or was the app renewed while this page stood open? Then the file
 * is gone for good, trying again never helps, and the hint „Neue Version“ comes up. Matters where no service worker keeps the files
 * of the running build: a private window, the first visit, a browser without one.
 */
export function standWeg(): Promise<boolean> {
  if (updateReady) return Promise.resolve(true);
  return (fragt ??= (async () => {
    try {
      // (not '/': the worker answers that one from its store)
      const res = await fetch('/index.html', { cache: 'no-store', signal: AbortSignal.timeout(6000) }); if (!res.ok) return false;
      const weg = andererStand(await res.text(), [...document.querySelectorAll<HTMLScriptElement>('script[src]')].map((s) => new URL(s.src, location.href).pathname)); if (weg) setReady(true); return weg;
    } catch { return false; } finally { fragt = undefined; }
  })());
}
/** The second half of a sentence about something that could not be fetched. */
export const warumNicht = async (): Promise<string> => (await standWeg() ? 'Die App wurde inzwischen erneuert. Lade die Seite neu.' : 'Prüfe die Verbindung und versuche es noch einmal.');

/** „Neu laden“ in the hint: let the waiting worker take over, then reload once. */
export function applyUpdate(check: () => boolean) {
  if (reloadCheck || !check()) return;
  reloadCheck = check;
  const waiting = registration?.waiting;
  if (!waiting) { finishUpdate(); return; }
  // A blocked reload may be retried with the same check. Each attempt needs its own full timeout.
  reloadTimer = setTimeout(finishUpdate, 4000);
  waiting.postMessage('wb-skip-waiting'); // the reload follows on 'controllerchange'
}

// ---- private pictures kept by the service worker (/api/files/…, see `file()` in public/sw.js) ----
const FILES = 'wb-files-1';             // both names as in public/sw.js
const FILES_OWNER = '/wb-files-owner';  // entry in the store: id of the account it is filled for; the worker stores nothing without it

/**
 * Deletes the store of private pictures. It is keyed by the address alone, so it must go whenever the account leaves: sign-out,
 * a session that is gone, another account, a workshop the account has lost. Never throws and is done after 1.5 s at the latest;
 * without `caches` (http, some private windows) there is nothing to delete.
 * `stillFor`: this account is signed in: a new, empty store is made and noted as its own.
 */
export function clearFileCache(stillFor?: number): Promise<void> {
  const work = (async () => {
    if (typeof caches === 'undefined') return;
    try { if ('serviceWorker' in navigator) navigator.serviceWorker.controller?.postMessage('wb-files-clear'); } catch { /* no worker */ } // answers still on their way are not stored
    for (const key of await caches.keys()) if (key.startsWith('wb-files-')) await caches.delete(key);
    if (stillFor !== undefined) await (await caches.open(FILES)).put(FILES_OWNER, new Response(String(stillFor)));
  })().catch(() => { /* cache storage blocked */ });
  return Promise.race([work, new Promise<void>((done) => setTimeout(done, 1500))]);
}

/** The server named the signed-in account: the stored pictures stay only if the store was made for this account. */
export function keepFileCacheFor(userId: number) {
  void (async () => {
    let known: string | undefined;
    try { known = await (await caches.match(FILES_OWNER, { cacheName: FILES }))?.text(); } catch { /* no cache storage */ }
    if (known !== String(userId)) await clearFileCache(userId);
  })();
}

const installed = () => matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
/** Safari, and not the installed app: it deletes what a page has stored after seven days of use without a visit to that page. (Chrome and Firefox on an iPhone carry a name of their own.) */
export const istSafariTab = () => /^Apple/.test(navigator.vendor ?? '') && /Version\/[\d.]+.*Safari\//.test(navigator.userAgent) && !/CriOS|FxiOS|EdgiOS|OPiOS|OPT\//.test(navigator.userAgent) && !installed();

/**
 * The workshop lies in this browser. Installed as an app, ask the browser not to clear it when the disk gets full: Chrome and
 * Safari answer by themselves, without a question. In a tab nothing is asked (Firefox would show a dialog). See docs/PWA.md.
 */
function keepStorage() {
  if (installed()) void navigator.storage?.persist?.().catch(() => { /* not granted: as before */ });
}

export function registerServiceWorker() {
  keepStorage();
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
  const sw = navigator.serviceWorker;
  const start = async () => {
    try {
      let hadController = !!sw.controller;
      const reg = await sw.register('/sw.js', { scope: '/', updateViaCache: 'none' });
      registration = reg;
      const watch = (w: ServiceWorker | null) => { if (!w) return; w.addEventListener('statechange', () => { if (w.state === 'installed' && sw.controller && reg.waiting === w) void onWaiting(w); }); };
      if (reg.waiting && sw.controller) void onWaiting(reg.waiting);
      watch(reg.installing);
      reg.addEventListener('updatefound', () => watch(reg.installing));
      sw.addEventListener('controllerchange', () => {
        if (reloadCheck) { finishUpdate(); return; }
        const first = !hadController; hadController = true;
        if (first || !sw.controller) return; // first installation: nothing to announce
        // another window let a new build take over: this one still runs the old build
        void sameBuild(sw.controller).then((same) => setReady(!same));
      });
      // Check sooner when returning to the app. Avoid concurrent requests or replacing a pending update.
      let checked = Date.now();
      let checking = false;
      const check = (minAge: number) => {
        if (checking || updateReady || document.visibilityState !== 'visible' || !navigator.onLine || Date.now() - checked < minAge) return;
        checking = true;
        reg.update().then(() => { checked = Date.now(); }, () => {}).finally(() => { checking = false; });
      };
      setInterval(() => check(CHECK_EVERY), 5 * 60_000);
      document.addEventListener('visibilitychange', () => check(5 * 60_000));
      window.addEventListener('online', () => check(60_000));
    } catch { /* no service worker (private mode, blocked, http): the app works as before */ }
  };
  // after the first picture of the page, so the registration never competes with the start
  const idle = () => ('requestIdleCallback' in window ? requestIdleCallback(() => void start(), { timeout: 4000 }) : setTimeout(() => void start(), 1500));
  if (document.readyState === 'complete') idle(); else window.addEventListener('load', idle, { once: true });
}
