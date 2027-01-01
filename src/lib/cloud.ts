/**
 * Konto und Abgleich: the Node.js server (server/) answers under /api on the same domain, the session is an httpOnly cookie.
 * Sign-in with e-mail and password or with Google (ID token of Google Identity Services, checked by the server). Without a
 * server (a static copy of the app, the preview, the installed app without network at its first start) or with a server that
 * is not configured everything stays off and the data lies in the browser only. Synced is only „Meine Werkstatt“, entry by
 * entry over the live channel (src/lib/live.ts, loaded when somebody signs in).
 * (Until 30.12. the tree held a second way, live until 10.11.: PHP files under public/api with one stored state per account,
 * chosen at build time with VITE_API. The variable switches nothing any more; the git history has the old way.)
 */
import { useEffect, useSyncExternalStore } from 'react';
import { abgleichBeleg, flushStore, pruefsumme, setAnderesFenster, storeWriteFailed, useStore } from '../store';
import { dropNotes, followed } from './abgleichNotiz';
import { dropNotice, offer } from './notice';
import { heardServer } from './serverzeit';
import { gehoert, ohneMarke } from './speicher';
import type { PersistedState } from '../types';
import { isDemo, storageName } from './workspace';
import { istGrafikwahl } from './geraetegrafik';
import { clearFileCache, keepFileCacheFor } from './pwa';
import { makeEmptySeed } from '../seed';
import { NETZ, eintraege, fremdeKopie, kopieNachAbmelden, kopieNachSitzung, istAblehnung, serverWeg, type Eintraege, type Reach } from './verbindung';
import type { Zugang } from './geraete';

export interface CloudUser { id: number; email: string; name?: string | null; avatar?: string | null; provider: 'google' | 'email'; /** Node server: false for an account made with Google alone (deleting it asks for a fresh sign-in instead of the password) */ hasPassword?: boolean }
export interface CloudHealth { configured: boolean; google: boolean; googleClientId?: string | null; user: CloudUser | null; private?: boolean; /** Node server: it can send mail (confirmation, new password, invitations) */ mail?: boolean; /** one line of the operator: whom to ask (not sent by today's server) */ contact?: unknown }

const API = '/api';
/**
 * Every call notes whether the server could be reached (`AuthState.reach`): no answer at all, an answer that is not the server's
 * (the CDN's 502 page) and 502/503/504 count as "away", any answer the server wrote as "there". A failed call never says
 * "Failed to fetch": the error carries a German sentence and `kind` 'netz' (no `status`).
 */
async function call<T = Record<string, unknown>>(path: string, init?: RequestInit & { json?: unknown }): Promise<T> {
  let r: Response; const asked = Date.now();
  try { r = await fetch(`${API}${path}`, { method: init?.method ?? (init?.json !== undefined ? 'POST' : 'GET'), credentials: 'same-origin', headers: init?.json !== undefined ? { 'Content-Type': 'application/json' } : undefined, body: init?.json !== undefined ? JSON.stringify(init.json) : undefined, ...(init?.keepalive ? { keepalive: true } : {}) }); }
  catch { lost(); throw Object.assign(new Error(NETZ), { kind: 'netz' }); }
  heardServer(r.headers?.get('Date'), asked, Date.now());
  let j: Record<string, unknown> | null = null;
  try { j = await r.json(); } catch { j = null; }
  if (!j || typeof j !== 'object') { // the page of the app instead of the server (200: a static copy without a server), or the page of a proxy in front of a server that is down (5xx)
    if (r.status >= 500) lost();
    throw Object.assign(new Error(r.status >= 500 ? 'Der Server antwortet gerade nicht.' : 'Konto-Dienst nicht erreichbar.'), { kind: 'no_api', status: r.status });
  }
  if (!r.ok || j.ok === false) {
    if ([502, 503, 504].includes(r.status) && j.kind !== 'not_configured') lost();
    throw Object.assign(new Error(String(j.error ?? `Fehler ${r.status}`)), {
      kind: String(j.kind ?? ''), status: r.status, coll: j.coll, id: j.id, ticket: j.ticket, // (ticket: the password was right, a code is still missing)
    });
  }
  if (path !== '/health') found();
  return j as T;
}

// ---- Status (Health + Nutzer), app-weit geteilt ----
/** The account that is signed in in this browser, remembered so the app knows it while the server cannot be asked. Removed by „Abmelden“. */
export interface KnownAccount { id: number; email: string; name?: string | null }
export interface AuthState {
  ready: boolean; configured: boolean; google: boolean; googleClientId?: string | null; user: CloudUser | null;
  /** `ok` the server answers; `weg` it cannot be reached right now (asked again, nobody is signed out by that); `ohne` this page has no account service */
  reach: Reach;
  /** the account that signed in here and never signed out by hand: shown while the server is away, and the way back after the session ended */
  last: KnownAccount | null;
  /** the server answers and knows no session, but nobody pressed „Abmelden“ here: the session ran out or was ended on another device */
  ended: boolean;
  /** Node server: whether it can send mail; undefined when it does not say */
  mail?: boolean;
  /** whom to ask, one line set by the operator of the server; empty when there is none */
  contact?: string;
}
const KONTO_KEY = '3druckwerkbank:konto';
type Known = KnownAccount & { /** the end of the session has been said once */ said?: boolean };
const readKnown = (): Known | null => { try { const k = JSON.parse(localStorage.getItem(KONTO_KEY) ?? 'null') as Known | null; return k && typeof k.id === 'number' && typeof k.email === 'string' ? k : null; } catch { return null; } };
const writeKnown = (k: Known | null) => { try { if (k) localStorage.setItem(KONTO_KEY, JSON.stringify(k)); else localStorage.removeItem(KONTO_KEY); } catch { /* no storage */ } };
const knownOut = (k: Known | null): KnownAccount | null => (k ? { id: k.id, email: k.email, name: k.name ?? null } : null);
let auth: AuthState = { ready: false, configured: false, google: false, user: null, reach: 'ok', last: knownOut(readKnown()), ended: false };
const authListeners = new Set<() => void>();
// Private pictures stored by the service worker (public/sw.js, `/api/files/…`) belong to the signed-in account: whenever the server names
// an account, the store is checked against it (`setAuth`), and it is emptied whenever the account leaves (`forgetFiles`).
const forgetFiles = (): Promise<void> => clearFileCache();
let era = 0; // counts every change of who is signed in here: an answer of /health that was asked before the change says nothing about now
const setAuth = (patch: Partial<AuthState>) => {
  // Private site: the workshop stays in this browser when a session ends (`sessionEnded`), so the account that signs in next may
  // be another one. Then the copy goes before that account counts as signed in: no sync starts on it, nothing of it is sent
  // into the wrong account or kept as a backup the newcomer could open. The page loads anew, empty, with the session that now
  // lives. (Storage that cannot be emptied: the sign-in goes on, and `open` in src/lib/live.ts puts the copy aside as it does
  // on a site that is not private.)
  if (patch.user && privateSite && fremdeKopie(patch.user.id, readKnown(), copyMark()) && wipePrivate()) {
    void forgetFiles().finally(() => location.reload());
    patch = { ...patch, user: null, last: null };
  }
  if ('user' in patch && (patch.user?.id ?? null) !== (auth.user?.id ?? null)) era += 1;
  if (patch.user) {
    const k: Known = { id: patch.user.id, email: patch.user.email, name: patch.user.name ?? null };
    // Remembered when the account arrives here (a new sign-in: the end of an earlier session is no topic any more), not with
    // every answer of /health that names it again: such an answer, asked a moment before „Abmelden“ in another tab, wrote
    // the account back into the browser after that tab had removed it.
    if (auth.user?.id !== k.id) writeKnown(k);
    patch = { ...patch, last: knownOut(k) };
  }
  auth = { ...auth, ...patch }; auth.ended = auth.ready && auth.reach === 'ok' && !auth.user && !!auth.last;
  if (patch.user) keepFileCacheFor(patch.user.id);
  authListeners.forEach((l) => l());
};
export function useAuth(): AuthState { return useSyncExternalStore((l) => { authListeners.add(l); return () => authListeners.delete(l); }, () => auth); }
let privateSite = false; // private mode of the server: without a session there is only the sign-in page

// ---- a workshop too large for this browser: nothing of it lies here, all of it in the account ----
const TOO_BIG = '3druckwerkbank:nur-im-konto';
type OnlyThere = Place & { /** what stands here and has reached the account: entry -> fingerprint */ da?: Record<string, string> };
const onlyInAccount = (): OnlyThere | null => { try { return JSON.parse(localStorage.getItem(TOO_BIG) ?? 'null') as OnlyThere | null; } catch { return null; } };
const standsHere = (): PersistedState | null => { try { return (JSON.parse(localStorage.getItem(ECHT_KEY) ?? 'null') as { state?: PersistedState } | null)?.state ?? null; } catch { return null; } };
const marks = (s: PersistedState | null) => Object.entries(eintraege(s as unknown as Record<string, unknown>)).map(([k, v]) => [k, hash(JSON.stringify(v))] as const);
/**
 * The live sync could not write its workshop here, or it can again (null). Marked only when what stands here holds nothing of it: an
 * older copy of the workshop would count as new and bring back what was deleted since. `has`: is this entry in the account?
 */
function setOnlyInAccount(p: Place | null, has: (key: string) => boolean = () => false) {
  try {
    if (!p) { if (localStorage.getItem(TOO_BIG) !== null) localStorage.removeItem(TOO_BIG); return; }
    const was = onlyInAccount(), same = was?.userId === p.userId && was.wid === p.wid, s = standsHere();
    if (s && hasData(s) && !same) return;
    const da: Record<string, string> = {}; for (const [k, h] of marks(s)) if (has(k) || was?.da?.[k] === h) da[k] = h;
    const t = JSON.stringify({ ...p, ...(Object.keys(da).length ? { da } : {}) }); if (t !== localStorage.getItem(TOO_BIG)) localStorage.setItem(TOO_BIG, t);
  } catch { /* not even room for this */ }
}
/** The entries written into the empty workshop that stood here in place of this one, each with the fingerprint the account had of it; null: no such workshop. */
function writtenAway(p: Place): Map<string, string | undefined> | null {
  const was = onlyInAccount(); if (!was || was.userId !== p.userId || was.wid !== p.wid) return null;
  flushStore(true); return new Map(marks(standsHere()).filter(([k, h]) => was.da?.[k] !== h).map(([k]) => [k, was.da?.[k]]));
}
/** The account's workshop never fitted in here and the server is away: what stands on the screen is an empty workshop, not the one of this account. */
export const workshopAway = (): boolean => { if (isDemo || auth.reach !== 'weg' || place) return false; const p = onlyInAccount(); return !!p && p.userId === (auth.user ?? auth.last)?.id; };
let awaySaid = false;
function sayAway() {
  if (awaySaid || !workshopAway()) return; awaySaid = true;
  const n = offer('Deine Werkstatt liegt im Konto und ist gerade nicht erreichbar. Was du jetzt einträgst, kommt später dazu.', 'Jetzt verbinden', () => { dropNotice(n); void askHealth(); });
}

// ---- can the server be reached ----
// A server that does not answer is asked again after 3, 10, then every 30 s, at once when the browser comes back online and when
// the tab is looked at again. A tab nobody looks at does not ask (like every other beat of the app): left open in the background
// it would ask day and night. Somebody signed in hears of the server through the sync (`found`). Until it answers nobody counts
// as signed out: `user` stays what it was (null at the start), `last` names the account that was signed in here.
const LADDER = [3_000, 10_000, 30_000];
let healthTry = 0; let healthTimer: ReturnType<typeof setTimeout> | null = null;
let asking: Promise<void> | null = null; let asked = false;
/** (a test that loads this file without a browser has a window of its own making, but no document) */
const unseen = () => typeof document !== 'undefined' && document.visibilityState === 'hidden';
function askAgainLater() {
  if (healthTimer || auth.reach === 'ohne' || unseen()) return;
  healthTimer = setTimeout(() => { healthTimer = null; if (!unseen()) void askHealth(); }, LADDER[Math.min(healthTry, LADDER.length - 1)]); healthTry += 1;
}
/** The tab is looked at again: the question that rested is asked now. */
const seenAgain = () => { if (asked && auth.reach === 'weg' && !unseen()) void askHealth(); };
/** A call got no answer of the server. */
function lost() { if (auth.reach === 'ohne') return; if (auth.reach !== 'weg') setAuth({ reach: 'weg' }); askAgainLater(); }
/** A call of the running sync was answered: the server is there again (who is signed in is known already). Without a user only /health can say so. */
function found() { if (auth.reach !== 'weg' || !auth.user) return; healthTry = 0; if (healthTimer) { clearTimeout(healthTimer); healthTimer = null; } setAuth({ reach: 'ok' }); }
/** A hint of the sync never takes the place of a running „Rückgängig“: it waits until that one is gone. */
function sayQuietly(text: string) {
  const st = useStore.getState(); if (!st.ui.toast?.undo) { st.toast(text); return; }
  // (decided one microtask later and only when no hint stands: the store's undo empties the hint and says "Wiederhergestellt" right after)
  let done = false;
  const off = useStore.subscribe((x) => { if (done || x.ui.toast?.undo) return; queueMicrotask(() => { const now = useStore.getState(); if (done || now.ui.toast) return; done = true; off(); now.toast(text); }); });
}
/**
 * The session is gone without „Abmelden“ here: it ran out, or it was ended on another device. Private site: the workshop must not
 * stay on the screen (`backToGate`). Otherwise it is said once, and the account stays remembered (`last`), so the sheet can lead
 * back to the sign-in. Either way the workshop and what was not sent yet stay in this browser: a session that ended is not a sign-out.
 */
function sessionEnded() {
  const was = !!auth.user;
  setAuth({ user: null }); stopSync();
  // (the account is not remembered any more: „Abmelden“ or „Konto löschen“ in another tab of this browser emptied it, and this
  // tab must not leave the workshop behind after all)
  const kopie = kopieNachSitzung({ privat: privateSite, war: was, bekannt: !!readKnown(), behalten: KEEP_AFTER_ENDED });
  if (kopie.tor) { if (kopie.bleibt) backToGate(); else leavePrivate(kopie.tor); return; }
  void forgetFiles();
  const k = readKnown();
  if (!k && auth.last) setAuth({ last: null }); // forgotten by hand in another tab: this tab forgets too, and says nothing
  if (k && !k.said) { writeKnown({ ...k, said: true }); sayQuietly('Du bist nicht mehr angemeldet. Deine Einträge bleiben in diesem Browser.'); }
}
/** „Ohne Konto weiterarbeiten“ after the session ended: the account is forgotten here, the sign at the account button goes. */
export function forgetAccount() { if (auth.user) return; writeKnown(null); setAuth({ last: null }); }
/** Ask the server now: is it there, who is signed in. One question at a time. Also the button „Jetzt verbinden“. */
export function askHealth(): Promise<void> {
  if (asking) return asking;
  asked = true; if (healthTimer) { clearTimeout(healthTimer); healthTimer = null; }
  const at = era; let stale = false;
  asking = call<CloudHealth>('/health').then((h) => {
    privateSite = !!h.private; healthTry = 0;
    // Somebody signed in or out here while the question was on its way: the answer names who was signed in before that. It
    // must not sign the account in again after „Abmelden“, nor end the session of one who has just signed in. Asked once more.
    stale = at !== era;
    const before = auth.user;
    if (!h.user && !stale) void forgetFiles(); /* the server answers and knows no session */
    // (The account that was signed in until now is not passed through `user`: `setAuth` remembers every account it is given, so
    // a tab left open would write the account back after „Abmelden“ in another tab. It stays in `auth` until `sessionEnded` clears it.)
    setAuth({ ready: true, reach: h.configured ? 'ok' : 'ohne', configured: !!h.configured, google: !!h.google, googleClientId: h.googleClientId ?? null, mail: typeof h.mail === 'boolean' ? h.mail : undefined, contact: typeof h.contact === 'string' ? h.contact.trim().slice(0, 200) : '', ...(h.user && !stale ? { user: h.user } : {}) });
    if (!stale && !h.user && (before || auth.last)) sessionEnded();
  }).catch((e: Error & { kind?: string; status?: number }) => {
    // No answer, a 5xx (the CDN's 502/503, the server restarting while a new build goes in, 503 "db"): not final, and nobody is
    // signed out by it. Only a server that says "not configured" and, before the server has answered once, an answer that is not
    // its own (a 200 without JSON: the static site) mean: no account service here. (`serverWeg` in src/lib/verbindung.ts)
    if (serverWeg(e, auth.configured)) { setAuth({ ready: true, reach: 'weg' }); askAgainLater(); sayAway(); }
    else setAuth({ ready: true, reach: 'ohne', configured: false, google: false, user: null });
  }).finally(() => { asking = null; if (stale) void askHealth(); });
  return asking;
}
export function loadHealth(): Promise<void> { return asked ? asking ?? Promise.resolve() : askHealth(); }
if (typeof window !== 'undefined') {
  // The storage is full and what was written since is in no account: closing the page would lose it. The browser asks (its own words).
  window.addEventListener('beforeunload', (e) => { if (emptied || !storeWriteFailed || allInAccount()) return; flushStore(true); if (storeWriteFailed) e.preventDefault(); });
  window.addEventListener('online', () => { if (asked && auth.reach === 'weg') void askHealth(); });
  window.addEventListener('offline', () => { if (asked) void askHealth(); }); // the browser says so before any call of the sync fails: ask, so the sign shows it at once (a server on this very machine still answers)
  // (`pageshow`: a page that comes back out of the browser's memory is not told by every browser that it is seen again)
  if (typeof document !== 'undefined') { document.addEventListener('visibilitychange', seenAgain); window.addEventListener('pageshow', seenAgain); }
  // Another tab of this browser forgot the account („Abmelden“, „Konto löschen“, the private site emptied the browser). This tab
  // must not go on as if nothing had happened: an answer of /health that is on its way names the account again (`era`), and on
  // the private site this tab still holds the workshop and would store it again with the next change. Private site (or not
  // known yet): the page loads anew from what the browser holds now, and writes nothing before. Otherwise the server is asked.
  // (Nothing is removed here: the event can arrive late, in a tab that slept, when somebody has long signed in again.)
  window.addEventListener('storage', (e) => {
    if (e.key !== KONTO_KEY || e.newValue !== null) return;
    era += 1;
    if (privateSite || !auth.ready) { Storage.prototype.setItem = () => { /* leaving */ }; location.reload(); return; }
    if (auth.user || auth.last) void askHealth();
  });
}
/** Beim ersten Einbinden einmal laden. */
export function useCloudBoot() { useEffect(() => { void loadHealth(); }, []); }
export const useAuthUser = () => auth.user; // aktueller Wert ohne Hook, für einmalige Abfragen
/** Nobody is signed in, but an account is known in this browser and the server has not said yet (or cannot say right now) whether its session lives: it may still arrive. Read without a hook. */
export const accountPending = () => !auth.user && !!auth.last && (!auth.ready || auth.reach === 'weg');

// ---- Auth ----
export async function signInWithEmail(email: string, password: string) { const r = await call<{ user: CloudUser }>('/auth/login', { json: { email, password } }); setAuth({ user: r.user }); return r.user; }
/** Registrieren. Kann der Server Mails senden, kommt statt des Kontos `null` zurück: dann wartet das Konto auf den Link aus der Bestätigungs-Mail. */
export async function signUpWithEmail(email: string, password: string): Promise<CloudUser | null> { const r = await call<{ user?: CloudUser; pending?: boolean }>('/auth/register', { json: { email, password } }); if (!r.user) return null; setAuth({ user: r.user }); return r.user; }
/** The link of the confirmation mail and the password chosen at the registration make the account; it signs nobody in (server: /auth/confirm). Answers the address, for the sign-in that follows. */
export async function confirmEmail(token: string, password: string) { return (await call<{ email: string }>('/auth/confirm', { json: { token, password } })).email; }
/** For whom a link of the confirmation mail is. */
export async function confirmWho(token: string) { return (await call<{ email: string }>('/auth/confirm-who', { json: { token } })).email; }
/** The second step: the ticket from the error of `signInWithEmail`, `resetPassword` or Google (kind `second`), and a code. `codesLeft` only after a recovery code. */
export async function signInWithCode(ticket: string, code: string): Promise<number | null> { const r = await call<{ user: CloudUser; codesLeft?: number }>('/auth/second', { json: { ticket, code } }); setAuth({ user: r.user }); return r.codesLeft ?? null; }

// ---- „Sicherheit“: devices and the second step (server/zugang.js) ----
/** A 401 without a session behind it (ended from another device meanwhile) goes the way of every ended session. A wrong code is a 401 as well, and is none. */
const mine = async <T,>(p: Promise<T>): Promise<T> => { try { return await p; } catch (e) { const f = e as { status?: number; kind?: string }; if (f.status === 401 && f.kind !== 'code') sessionEnded(); throw e; } };
export const ladeZugang = () => mine(call<Zugang>('/auth/access'));
export const geraetAbmelden = (id: string) => mine(call('/auth/access/end', { json: { id } }));
export const schrittBeginnen = (password: string) => mine(call<{ key: string; uri: string }>('/auth/second/start', { json: { password } }));
export const schrittEinschalten = async (code: string) => (await mine(call<{ codes: string[] }>('/auth/second/on', { json: { code } }))).codes;
export const schrittAusschalten = (password: string, code: string) => mine(call('/auth/second/off', { json: { password, code } }));
/** Whose password a link from a mail is about. */
export async function resetWho(token: string) { return (await call<{ email: string }>('/auth/reset-who', { json: { token } })).email; }
export async function signInWithGoogleCredential(credential: string) { const r = await call<{ user: CloudUser }>('/auth/google', { json: { credential } }); setAuth({ user: r.user }); return r.user; }
export async function sendPasswordReset(email: string) { await call('/auth/reset-request', { json: { email } }); }
export async function resetPassword(token: string, password: string) { const r = await call<{ user: CloudUser }>('/auth/reset', { json: { token, password } }); setAuth({ user: r.user }); return r.user; }
/** Abmelden gilt erst, wenn der Server die Sitzung beendet hat (sonst wäre man nach dem Neuladen wieder angemeldet). */
/**
 * Private site: takes the workshop out of this browser's storage. True when it is gone; writing is then switched off, so nothing
 * that still runs until the page is gone can store the workshop again. The caller reloads the page.
 */
let emptied = false; // leaving the private site: nothing is meant to stay
function wipePrivate(): boolean {
  emptied = true;
  try {
    // Keep only the demo, device switches and validated non-personal graphics choices.
    for (const k of Object.keys(localStorage)) {
      if (!k.startsWith('3druckwerkbank:') || istGrafikwahl(k)) continue;
      if (!['3druckwerkbank:v1', '3druckwerkbank:bereich', '3druckwerkbank:inseln'].includes(k)) localStorage.removeItem(k);
    }
    if ([KONTO_KEY, LIVE_META, ECHT_KEY].some((k) => localStorage.getItem(k) !== null)) return false; // (whoever reloads on "true" must find it gone afterwards, or the page would load again and again)
    Storage.prototype.setItem = () => { /* leaving */ };
    return true;
  } catch { return false; /* no storage */ }
}
/** Private site: signing out (and deleting the account) leaves nothing of the workshop in this browser (the account keeps it), then back to the sign-in page. */
function leavePrivate(mark: 'abgemeldet' | 'sitzung' = 'abgemeldet') {
  wipePrivate();
  // the stored private pictures first (at most 1.5 s), so the reload cannot overtake their removal. The address gets the mark
  // "#abgemeldet", or "#sitzung" when nobody signed out here (without a hashchange, the app must not route once more): the
  // sign-in page of the gate reads it and says so.
  void forgetFiles().finally(() => { try { history.replaceState(null, '', '/#' + mark); } catch { /* no history: a plain reload */ } location.reload(); });
}
/**
 * (server/tor.js does the same for a device whose app was closed when the session ended: change both together.)
 * The owner's call, not decided yet (29.12.): what happens to the workshop in this browser when a session of the PRIVATE site ends
 * without „Abmelden“ here. false (as it always was): it is removed, also what was not sent yet; „Überall abmelden“ from another
 * device empties a lost device. true: it stays until somebody signs in (another account removes it first), so an unsent change
 * survives; a lost device then keeps the copy in its storage behind the sign-in page.
 */
const KEEP_AFTER_ENDED = false;
/**
 * Private site, and the session ended without „Abmelden“ here (it ran out, it was ended on another device, the password was set
 * anew): back to the sign-in page, because the workshop must not stay on the screen. It stays in this browser, with what was not
 * sent yet. After the next sign-in of the same account the sync sends that (`open` in src/lib/live.ts); if another account signs
 * in, the copy goes first (`setAuth`). The mark "#sitzung" tells the gate that nobody signed out here.
 */
function backToGate() {
  emptied = true;
  void forgetFiles().finally(() => { try { history.replaceState(null, '', '/#sitzung'); } catch { /* no history: a plain reload */ } location.reload(); });
}
/** The running sync has sent everything: the copy in this browser may be missing (no room for it), nothing gets lost. */
export const allInAccount = (): boolean => !isDemo && !!auth.user && currentUser === auth.user.id && syncState.status === 'bereit' && !!livePending && !livePending();
/** Check again just before reloading. A controller change may arrive seconds after the button was pressed. */
export function saveWarning(): string | null {
  if (storeWriteFailed && !allInAccount()) return 'Der Browserspeicher ist voll. Bitte sichere deine Daten zuerst.';
  if (isDemo || !auth.user) return null;
  if (syncState.status === 'konflikt') return 'Bitte wähle im Konto zuerst den richtigen Stand.';
  if (syncState.status === 'fehler') return syncState.error || 'Der Abgleich ist noch offen.';
  if (syncState.status !== 'bereit' || currentUser !== auth.user.id ||
      !livePending || livePending())
    return 'Noch nicht alle Änderungen sind im Konto gespeichert.';
  return null;
}

// ---- The copy on this device when the account leaves (sign-out with a foreign workshop open, deleting the account) ----
const LIVE_META = '3druckwerkbank:live'; // the record of the sync: which workshop the copy in this browser belongs to. Removed through `dropSyncMarks` only
const ECHT_KEY = '3druckwerkbank:echt:v1';
const MERK_KEY = '3druckwerkbank:einlesen'; // the same key as in src/lib/dateienZurueck.ts: which files of a backup are stored already
/**
 * The copy in this browser belongs to no account any more: the record of the sync goes, the mark in the stored workshop, and what closed windows had left to send (src/lib/abgleichNotiz.ts).
 * `konto`: the account that leaves. What ANOTHER account left here unsent waits for its own sign-in (`keepUnsent`, src/lib/live.ts) and stays; without it (the person takes the copy off the device) all of it goes.
 */
function dropSyncMarks(konto?: number) {
  dropNotes(konto === undefined ? undefined : (n) => n.userId !== konto); abgleichBeleg.setze(null); shown = null; setOnlyInAccount(null);
  if (!isDemo) return;
  try { localStorage.removeItem(LIVE_META); const t = localStorage.getItem(ECHT_KEY); if (t && gehoert(t)) localStorage.setItem(ECHT_KEY, ohneMarke(t)); } catch { /* no storage */ }
}
/** The record the live sync left here: it names the account (and the workshop) the copy in this browser belongs to. */
const copyMark = (): { userId?: unknown; wid?: unknown } | null => { try { return JSON.parse(localStorage.getItem(LIVE_META) ?? 'null') as { userId?: unknown; wid?: unknown } | null; } catch { return null; } };
/** What „Bereich zurücksetzen“ put aside after a crash (src/ui/ErrorBoundary.tsx) is a whole workshop as well, with whose it was in front: it goes with the copy. `konto`: only when it is that account's. */
function dropBrokenCopy(konto?: number) { try { const k = `${ECHT_KEY}:defekt`, t = localStorage.getItem(k); if (t !== null && (konto === undefined || gehoert(t)?.u === konto)) localStorage.removeItem(k); } catch { /* no storage */ } }
let copyRemoved = false;
let leaving = false; // the account is being deleted: the server reports its workshops as gone while it works, the live sync must not start anew
/**
 * The copy in this browser is the workshop of somebody else (the account is a member there, not the owner, or not even
 * that any more). The server is asked, so this works only while the session lives; without an answer the copy counts as the account's
 * own and stays, as it always did.
 */
async function foreignCopy(): Promise<boolean> {
  const u = auth.user; if (!u) return false;
  let wid = place?.userId === u.id ? place.wid : 0;
  if (!wid) { try { const m = JSON.parse(localStorage.getItem(LIVE_META) ?? 'null') as { userId?: number; wid?: number } | null; if (m && m.userId === u.id) wid = Number(m.wid) || 0; } catch { /* no storage */ } }
  if (!wid) return false;
  try { const r = await call<{ workshops: { id: number; role: string }[] }>('/workshops'); const w = r.workshops.find((x) => x.id === wid); return !w || w.role !== 'owner'; } catch { return false; }
}
/**
 * Takes the workshop off this device: the entries of "Meine Werkstatt" in this browser, drafts, and the mark that says which
 * workshop of which account the copy belonged to (with the mark left, the next sign-in would send the missing entries to that
 * workshop as deletions, see `open` in src/lib/live.ts). Only without a session: a running sync would carry the empty state on.
 * `all`: the place, the other settings, the weather and the backup copy go too; the look (light or dark, motion) stays.
 * Without `all` the own settings stay (they are the member's, not the workshop's); with the example open the whole stored text of
 * "Meine Werkstatt" goes, settings and drafts included. `konto` (without `all`): the account that left, whose notes and put-aside copy go with it.
 */
export async function clearDeviceCopy(all = true, konto?: number): Promise<boolean> {
  if (auth.user) return false;
  if (liveLoaded) { try { (await liveMod()).stop(); } catch { /* nothing runs */ } }
  dropSyncMarks(all ? undefined : konto); dropBrokenCopy(all ? undefined : konto); try { if (all) for (const k of [META_KEY, ...backupKeys(), KONTO_KEY, MERK_KEY]) localStorage.removeItem(k); } catch { /* no storage */ }
  if (all && auth.last) setAuth({ last: null });
  if (isDemo) { try { localStorage.removeItem(ECHT_KEY); } catch { /* no storage */ } return true; } // the example is open: the other workspace is only a stored text
  const s = useStore.getState(); const empty = makeEmptySeed();
  s.applyCloudState({ ...empty, settings: all ? { ...empty.settings, theme: s.settings.theme, motion: s.settings.motion } : s.settings });
  useStore.setState((x) => ({ ...(all ? { weather: undefined } : {}), ui: { ...x.ui, drafts: {}, recent: [] } }));
  return true;
}
/** What of "Meine Werkstatt" lies in this browser: counts, or null when there is nothing. */
export function deviceCopy(): SyncCounts | null {
  let s: PersistedState | null = null;
  if (!isDemo) s = snapshot(); else { try { s = (JSON.parse(localStorage.getItem(ECHT_KEY) ?? 'null') as { state?: PersistedState } | null)?.state ?? null; } catch { s = null; } }
  return s && hasData(s) ? counts(s) : null;
}
/** The private mode of the server (known once the server has answered): leaving the account empties this browser. */
export const isPrivateSite = () => privateSite;
/**
 * Deletes the account for good (`POST /auth/delete`; an account without a password sends an empty one and needs a
 * sign-in younger than ten minutes). Called by the red button only. Afterwards this browser is signed out the way `signOut` does
 * it, the stored private pictures included. `private`: the page reloads to the sign-in page, nothing of the workshop stays here.
 * Otherwise the copy in this browser stays as plain local data (its marks of the sync go, so a later account takes it as a new
 * workshop instead of pushing it aside); `foreign`: it was somebody else's workshop and has been removed.
 */
export async function deleteAccount(password: string): Promise<{ private: boolean; foreign: boolean }> {
  const account = auth.user;
  if (!account) throw Object.assign(new Error('Nicht angemeldet.'), { status: 401, kind: 'auth' });
  await flushSync(); // what was typed into a workshop of others still goes there
  const foreign = await foreignCopy();
  if (account.id !== auth.user?.id) throw Object.assign(new Error('Nicht angemeldet.'), { status: 401, kind: 'auth' }); // (the account, not the object: every answer of /health brings a new object for the same account)
  let r: { private?: boolean };
  leaving = true;
  try { r = await call<{ private?: boolean }>('/auth/delete', { json: { password } }); }
  catch (e) { leaving = false; if ((e as { status?: number }).status === 401) internals.signedOut(); throw e; }
  writeKnown(null); setAuth({ user: null, last: null });
  stopSync();
  if (liveLoaded) { try { (await liveMod()).stop(); } catch { /* nothing runs */ } }
  leaving = false;
  const weg = kopieNachAbmelden(!!r.private, foreign);
  if (weg === 'alles') { leavePrivate(); return { private: true, foreign }; }
  await forgetFiles();
  dropSyncMarks(account.id); try { for (const k of [META_KEY, MERK_KEY, `3druckwerkbank:werkstatt:${account.id}`]) localStorage.removeItem(k); } catch { /* no storage */ }
  if (weg === 'fremde') await clearDeviceCopy(false, account.id);
  return { private: false, foreign };
}

/** Asks before a sign-out that would lose something. Every caller passes the question of its own sheet: never a dialog of the browser. */
export type SignOutAsk = (reason: string, everywhere: boolean) => boolean | Promise<boolean>;
async function endSession(everywhere: boolean, ask: SignOutAsk) {
  const account = auth.user;
  await flushSync();
  // (compared by the account, not by the object: a question to /health that is answered meanwhile brings a new object for the same account)
  if (account?.id !== auth.user?.id) throw new Error('Das Konto hat sich geändert. Bitte prüfe die Anmeldung.');
  const foreign = await foreignCopy(); // asked while the session still lives
  const warning = saveWarning();
  const draft = (privateSite || foreign) && !isDemo && Object.keys(useStore.getState().ui.drafts).length > 0;
  let reason = '';
  if (warning || draft) {
    const risk = privateSite ? 'Beim Abmelden werden lokale Werkstattdaten und Entwürfe auf diesem Gerät gelöscht.' :
      foreign ? 'Beim Abmelden wird die Kopie dieser fremden Werkstatt von diesem Gerät entfernt, samt Entwürfen und nicht gespeicherten Änderungen.' :
      'Was im Konto fehlt, bleibt nur auf diesem Gerät.';
    // (the state of a broken connection speaks of the next try: before a sign-out the point is only that something is missing.
    // A refused entry keeps its own sentence: it names the entry.)
    const open = warning && syncState.status === 'fehler' && !storeWriteFailed && !istAblehnung(syncState.error) ? 'Noch ist nicht alles im Konto gespeichert.' : warning;
    reason = [open, draft && 'Auf diesem Gerät gibt es noch lokale Entwürfe.', risk].filter(Boolean).join(' ');
  } else if (foreign && isDemo && !privateSite) reason = 'In „Meine Werkstatt“ liegt auf diesem Gerät die Kopie einer fremden Werkstatt. Beim Abmelden wird sie entfernt, samt Entwürfen und Änderungen, die noch nicht gesendet sind.';
  if (reason) {
    if (!(await ask(reason, everywhere))) return false;
    if (account?.id !== auth.user?.id) throw new Error('Das Konto hat sich geändert. Bitte prüfe die Anmeldung.'); // the question stood open for a while
  }
  let r: { private?: boolean };
  try { r = await call<{ private?: boolean }>(everywhere ? '/auth/logout-all' : '/auth/logout', { json: {} }); }
  // „Überall abmelden“ needs a session, and this one was gone already. That is the end of a session, not a sign-out: the sheet
  // shows the sign-in again, and nothing says "auf allen Geräten abgemeldet" (the sessions on the other devices may live on).
  // Private site: the person pressed a button that promises to leave nothing in this browser, so this browser is emptied as
  // after any sign-out by hand (what was not sent has been asked about above).
  catch (e) {
    if ((e as { status?: number }).status === 401) { if (privateSite && auth.user) { setAuth({ user: null }); stopSync(); leavePrivate(); } else sessionEnded(); }
    throw e;
  }
  writeKnown(null); setAuth({ user: null, last: null }); // signed out by hand: nothing of the account stays remembered here
  stopSync();
  copyRemoved = false;
  const weg = kopieNachAbmelden(!!r?.private, foreign);
  if (weg === 'alles') leavePrivate(); else {
    await forgetFiles();
    if (weg === 'fremde') {
      copyRemoved = await clearDeviceCopy(false, account?.id);
      if (copyRemoved && account) { try { localStorage.removeItem(`3druckwerkbank:werkstatt:${account.id}`); } catch { /* no storage */ } } // the next sign-in opens the own workshop, where local entries are taken over or the user chooses
    }
  }
  return true;
}
/** What the sign-out that just ended has to say (once, as a hint). */
export const signOutNote = (everywhere = false) => (everywhere ? 'Auf allen Geräten abgemeldet.' : 'Abgemeldet.') + (copyRemoved ? ' Die Kopie der fremden Werkstatt ist von diesem Gerät entfernt.' : '');
export const signOut = (ask: SignOutAsk) => endSession(false, ask);
export const signOutEverywhere = (ask: SignOutAsk) => endSession(true, ask);

/** Google Identity Services laden und den offiziellen Knopf in ein Element rendern. */
export function renderGoogleButton(el: HTMLElement, clientId: string, onCredential: (c: string) => void): () => void {
  let cancelled = false;
  const w = window as unknown as { google?: { accounts: { id: { initialize: (o: object) => void; renderButton: (el: HTMLElement, o: object) => void } } } };
  const render = () => { if (cancelled || !w.google) return; w.google.accounts.id.initialize({ client_id: clientId, callback: (resp: { credential: string }) => onCredential(resp.credential), ux_mode: 'popup', auto_select: false }); w.google.accounts.id.renderButton(el, { theme: 'outline', size: 'large', text: 'signin_with', shape: 'pill', width: Math.min(360, Math.max(220, Math.round(el.clientWidth || 300))), locale: 'de' }); };
  if (w.google) render();
  else {
    let s = document.getElementById('gis-script') as HTMLScriptElement | null;
    if (!s) { s = document.createElement('script'); s.id = 'gis-script'; s.src = 'https://accounts.google.com/gsi/client'; s.async = true; s.defer = true; document.head.appendChild(s); }
    s.addEventListener('load', render, { once: true });
  }
  return () => { cancelled = true; };
}

// ---- Sync ----
export type SyncStatus = 'aus' | 'bereit' | 'lädt' | 'speichert' | 'fehler' | 'konflikt';
export interface SyncCounts { projects: number; spools: number; devices: number; updatedAt?: string }
export interface SyncState { status: SyncStatus; lastSyncAt?: string; error?: string; local?: SyncCounts; remote?: SyncCounts; /** 'konflikt' because the state in this browser is nowhere else and does not fit beside the one of the account (`goOn`) */ platz?: true }
let syncState: SyncState = { status: 'aus' };
const listeners = new Set<() => void>();
const setSync = (patch: Partial<SyncState>) => { syncState = { ...syncState, platz: undefined, ...patch }; listeners.forEach((l) => l()); };
export function useSyncState(): SyncState { return useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l); }, () => syncState); }

const META_KEY = '3druckwerkbank:cloud'; // the record of the old PHP sync (one stored state per account): never written any more, only removed where the copy on this device goes
const BACKUP_KEY = '3druckwerkbank:echt:sicherung';
const hash = pruefsumme;

function snapshot(): PersistedState {
  const s = useStore.getState();
  return { version: 1, seededAt: s.seededAt, projects: s.projects, devices: s.devices, spools: s.spools, tasks: s.tasks, prints: s.prints, reports: s.reports, appointments: s.appointments, shopping: s.shopping, settings: s.settings, energy: s.energy };
}
/** Every list of the store (docs/regeln/abgleich.md: a new one belongs here too, or a workshop that holds nothing else is replaced at the sign-in without a question and without a copy). */
const hasData = (s: PersistedState | null | undefined) => !!s && [s.projects, s.spools, s.prints, s.tasks, s.devices, s.reports, s.appointments, s.shopping, s.energy].some((a) => Array.isArray(a) && a.length > 0);
const counts = (s: PersistedState, updatedAt?: string | null): SyncCounts => ({ projects: (s.projects ?? []).filter((p) => !p.deletedAt).length, spools: (s.spools ?? []).length, devices: (s.devices ?? []).length, updatedAt: updatedAt ?? undefined });
type Place = { userId: number; wid: number };
let place: Place | null = null; // account and workshop that src/lib/live.ts has opened
let shown: Place | null = null; // the last one that was open on this page: a workshop too large for the browser's storage leaves no mark there, and the next account must not take it for its own
// Read the verified workshop only. A remembered selection may belong to another account.
export function aktuelleWerkstatt(userId: number) {
  return place?.userId === userId ? place.wid : null;
}
/**
 * The copies of a stand that was replaced, newest first. Each holds something that is nowhere else, so none replaces another: the next
 * one gets a key of its own ("3druckwerkbank:echt:sicherung:<time>") until the person removes it. (What the account has already is not
 * copied at all: `keepUnsent` in src/lib/live.ts.)
 */
export interface Backup { at: string; reason: string; state: PersistedState; place?: Place; /** where it lies */ key: string }
const backupKeys = (): string[] => { try { return Object.keys(localStorage).filter((k) => k === BACKUP_KEY || k.startsWith(`${BACKUP_KEY}:`)); } catch { return []; } };
export function readBackups(): Backup[] {
  return backupKeys().flatMap((key) => { try { const b = JSON.parse(localStorage.getItem(key) ?? 'null') as Backup | null; return b?.state ? [{ ...b, key }] : []; } catch { return []; } }).sort((a, b) => (a.at < b.at ? 1 : -1));
}
export const dropBackup = (key: string) => { if (backupKeys().includes(key)) try { localStorage.removeItem(key); } catch { /* no storage */ } };
/** Keeps this state. `over`: the one copy it may take the place of (that one is the open workshop from now on). Answers whether it is there now. */
function keepBackup(reason: string, state: unknown, where?: Place, over?: string): boolean {
  const same = JSON.stringify(state), b = { at: new Date().toISOString(), reason, state, place: where };
  if (!over && readBackups().some((x) => JSON.stringify(x.state) === same)) return true;
  const text = JSON.stringify(b), key = over ?? (backupKeys().includes(BACKUP_KEY) ? `${BACKUP_KEY}:${Date.now().toString(36)}` : BACKUP_KEY);
  try { localStorage.setItem(key, text); return localStorage.getItem(key) === text; } catch { return false; /* Speicher voll */ }
}
/** `where`: the workshop this state belongs to. Without it the copy belongs to no workshop of the account and can only be looked at.
 *  Answers whether the copy is there now (true also when there was nothing to copy): whoever replaces a stand the user did not ask to lose checks it. */
function backupLocal(reason: string, where?: Place): boolean { const state = snapshot(); return !hasData(state) || keepBackup(reason, state, where); }
/** Can the backup copy come back into what is open now? Only a copy taken from exactly this workshop (see `restoreBackup`). */
export function backupFits(b: Backup): boolean { return !!b.place && !!place && b.place.userId === place.userId && b.place.wid === place.wid; }

// ---- the stand in the account, while the user has not chosen between it and the stand of this device ----
type RemoteItem = { coll: string; id: string; value: Record<string, unknown> | null };
/** The entries the account holds right now: asked afresh, so a copy made from the answer is the stand the choice would replace. */
async function remoteEntries(): Promise<{ entries: Eintraege; settings?: unknown } | null> {
  if (!place) return null;
  const r = await call<{ items: RemoteItem[] }>(`/workshops/${place.wid}/items?since=0`);
  const entries: Eintraege = {}; let settings: unknown;
  for (const it of r.items) { if (it.value === null) continue; if (it.coll === 'settings') { if (it.id === `u${place.userId}`) settings = it.value; } else entries[`${it.coll}/${it.id}`] = it.value; }
  return { entries, settings };
}
/** Both stands as flat entries, for the account sheet to say how they differ (src/lib/verbindung.ts `vergleich`). */
export async function conflictSides(): Promise<{ local: Eintraege; remote: Eintraege } | null> {
  const r = await remoteEntries(); if (!r) return null;
  return { local: eintraege(snapshot() as unknown as Record<string, unknown>), remote: r.entries };
}
/** The account's stand as a workshop of its own: for the copy on this device, and for a file. null: it holds nothing that could get lost. */
export async function remoteStand(): Promise<PersistedState | null> {
  const r = await remoteEntries();
  if (!r) throw Object.assign(new Error('Der Stand im Konto ließ sich nicht lesen. Es wurde nichts ersetzt.'), { kind: 'speicher' });
  if (!Object.keys(r.entries).length) return null;
  const state: Record<string, unknown> = { version: 1, settings: r.settings ?? snapshot().settings };
  for (const [key, value] of Object.entries(r.entries)) { const coll = key.slice(0, key.indexOf('/')); ((state[coll] ??= []) as unknown[]).push(value); }
  return state as unknown as PersistedState;
}
/** No room for the copy: nothing was replaced. `platz`: the sheet offers the file and the way on without a copy. */
const keinPlatz = (text: string) => Object.assign(new Error(text), { kind: 'speicher', platz: true });
/**
 * Before the stand of this device replaces the one in the account: the account's stand becomes a backup copy on this device
 * (`restoreBackup` brings it back). Throws when the copy could not be made: then nothing may be replaced.
 */
async function backupRemote(): Promise<void> {
  const state = await remoteStand(); if (!state) return;
  if (!keepBackup('Stand aus dem Konto, bevor er ersetzt wurde', state, place ?? undefined)) throw keinPlatz('Der Stand aus dem Konto passt nicht als Sicherung in diesen Browser. Es wurde nichts ersetzt.');
}

let currentUser: number | null = null; // the account whose workshop the live sync holds open (null: no sync runs)

/** After the sign-in: the live sync opens the account's workshop and keeps it in step, entry by entry (src/lib/live.ts). Never in the example. */
export async function startSync(userId: number) {
  if (currentUser === userId) return;
  if (isDemo) { setSync({ status: 'aus' }); return; }
  currentUser = userId; liveLoaded = true; const m = await liveMod(); if (currentUser === userId) { livePending = m.hasUnsavedChanges; await m.start(userId); }
}

/** Jetzt speichern. Im Konfliktfall entscheidet der Nutzer: `force` schreibt diesen Stand ins Konto (the account's stand is kept as a backup copy on this device first; without that copy nothing is replaced, unless the person says so: `ohne`). */
export async function syncNow(force = false, ohne = false) {
  if (force && !ohne && syncState.status === 'konflikt') await backupRemote();
  const m = await liveMod(); if (force) await m.keepLocal(); else await m.syncNow();
}
/** Konflikt: den Stand aus dem Konto übernehmen. Der lokale Stand wird vorher gesichert (`ohne`: the person goes on without that copy). */
export async function takeRemote(ohne = false) {
  // The user chose the account's stand: the stand of this device must be kept as a backup copy first. If the copy cannot be
  // written (the browser's storage is full), nothing is replaced. (live.ts asks for the same copy again right before it replaces.)
  if (!ohne && syncState.status === 'konflikt' && !backupLocal('Stand aus dem Konto übernommen', place ?? undefined)) throw keinPlatz('Der Stand dieses Geräts passt nicht als Sicherung in diesen Browser. Es wurde nichts ersetzt.');
  (await liveMod()).takeRemote(!ohne);
}
/** The state of this browser belongs to somebody else, is not in an account and does not fit beside the one of this account: go on without it. */
export async function goOn() { (await liveMod()).goOn(); }
/** Die Sicherung zurückholen (ersetzt den aktuellen Stand; im Konto landet er beim nächsten Speichern). */
export function restoreBackup(b: Backup): boolean {
  // The live sync would send the copy into the opened workshop and delete there what the copy lacks. Only a copy taken from
  // exactly this workshop may come back.
  if (!backupFits(b)) { useStore.getState().toast('Nicht wiederhergestellt: Diese Sicherung gehört nicht zur geöffneten Werkstatt.'); return false; }
  // The stand of now becomes the backup copy first, and only a copy that is really there lets the old one in: the question
  // promises it, and the sync deletes in the account what the old copy lacks. (`b` is in memory already, and is the open stand afterwards: its place is free.)
  if (!keepBackup('vor dem Wiederherstellen', snapshot(), b.place, b.key)) { useStore.getState().toast('Nicht zurückgeholt: Der jetzige Stand lässt sich nicht sichern. Der Speicher dieses Browsers ist voll.'); return false; }
  useStore.getState().applyCloudState(b.state);
  return true;
}
/** Vor dem Abmelden: Ungespeichertes noch hochschieben (ohne Erfolgsgarantie). */
export async function flushSync() { if (liveLoaded) { try { await (await liveMod()).flush(); } catch { /* ignore */ } } }

// Zweiter Tab ohne Konto-Abgleich: Änderungen aus dem anderen Tab übernehmen, statt sie später mit einem alten Stand zu überschreiben.
// (Mit Konto läuft der Abgleich über den Server. Only what a window WITHOUT a running sync wrote into the same workshop is taken over
// here as well, e.g. the installed app opened without a network beside a tab from before: nobody else sends it.)
const follow = (text: string): boolean => { if (currentUser === null) return true; const g = gehoert(text); return !!g?.frei && !!place && g.u === place.userId && g.w === place.wid; };
/**
 * Another window had put a workshop there that did not come from the one here, and this window has not written since: what is laid
 * over that one later says nothing about what waits here, it never saw it (`waitingAgain` in src/lib/live.ts).
 */
let displaced = -1, waitingAgain: (() => () => void) | null = null;
const takeOver = () => { const again = displaced === abgleichBeleg.geschrieben() ? waitingAgain?.() : undefined; displaced = -1; followed(() => { void useStore.persist.rehydrate(); }); again?.(); };
if (typeof window !== 'undefined') window.addEventListener('storage', (e) => {
  if (e.key !== storageName || e.newValue === null || !abgleichBeleg.verdraengt()) return;
  let now: string | null = null; try { now = localStorage.getItem(storageName); } catch { /* no storage */ } // (the event may be older than what stands there)
  if (now === null) return;
  if (!follow(now)) displaced = abgleichBeleg.geschrieben();
  else takeOver(); // (what was changed here and still waits to be written goes over it: src/lib/speicher.ts)
});
// The same when this window finds the other one's text before it heard of it.
setAnderesFenster((text) => { if (!follow(text)) return false; takeOver(); return true; }, () => currentUser === null);

// ---- Vollständige Sicherung (server/sicherung.js) ----
export interface SicherungStand { last: { at: string; bytes: number; files: number } | null; files: number; bytes: number; running: boolean }
export const ladeSicherungStand = (wid: number) => mine(call<SicherungStand>(`/workshops/${wid}/backup`));
/** Sends what still waits, then asks for the archive. The answer is an address that is good once and for a minute: the browser downloads it like any file. */
export async function starteSicherung(wid: number): Promise<string> { await flushSync(); return (await mine(call<{ url: string }>(`/workshops/${wid}/backup`, { json: {} }))).url; }
/** The files the workshop holds already (reading a backup back in uploads only the others). */
export async function vorhandeneDateien(wid: number): Promise<Set<string>> { return new Set((await mine(call<{ ids: string[] }>(`/workshops/${wid}/files/list`))).ids); }
/** Stores one file in this workshop, `null` when it is refused for now (too many in a minute: ask again). */
export async function legeDateiAb(wid: number, file: Blob, name: string, signal: AbortSignal): Promise<string | null> {
  const r = await fetch(`${API}/workshops/${wid}/files`, { method: 'POST', credentials: 'same-origin', signal, headers: { 'Content-Type': 'application/octet-stream', 'X-File-Name': encodeURIComponent(name.replace(/[\uD800-\uDFFF]/gu, '_')) }, body: file });
  const j = await r.json().catch(() => null) as { ok?: boolean; url?: string; error?: string } | null;
  if (r.status === 429) return null;
  if (!r.ok || !j?.ok || !j.url) throw Object.assign(new Error(j?.error ?? 'Eine Datei konnte nicht hochgeladen werden.'), { status: r.status });
  return j.url;
}
/** Removes a stored file that no entry names. True when it is settled (also: it is gone already, or it is in use after all), false when the server wants a pause. */
export async function entferneDatei(id: string): Promise<boolean> {
  try { await mine(call(`/files/${id}/delete`, { json: {} })); return true; } catch (e) { const s = (e as { status?: number }).status; if (s === 429) return false; if (s === 404 || s === 409) return true; throw e; }
}

export function stopSync() {
  livePending = undefined;
  if (liveLoaded) void liveMod().then((m) => { if (currentUser === null) m.stop(); });
  currentUser = null;
  setSync({ status: 'aus', lastSyncAt: undefined, error: undefined, local: undefined, remote: undefined });
}

// ---- Brücke zum Live-Abgleich (src/lib/live.ts wird erst geladen, wenn jemand angemeldet ist) ----
let liveLoaded = false;
let livePending: (() => boolean) | undefined;
const liveMod = () => import('./live');
export const internals = { setWaitingAgain: (fn: () => () => void) => { waitingAgain = fn; }, call, hash, hasData, snapshot, backupLocal, setPlace: (p: Place | null) => { place = p; }, show: (p: Place) => { shown = p; }, setOnlyInAccount, writtenAway, shown: () => (shown ? { u: shown.userId, w: shown.wid } : undefined), setSync, getSync: () => syncState, leaving: () => leaving, signedOut: sessionEnded }; // a session that ended elsewhere ("Überall abmelden", expired): said once; on a private site the workshop must not stay on the screen
