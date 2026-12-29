/**
 * Konto und Synchronisation direkt auf Hostinger: kleine PHP-Schnittstelle unter /api (gleiche Domain, Sitzung per httpOnly-Cookie),
 * Daten in MySQL auf demselben Server. Anmeldung mit E-Mail/Passwort oder mit Google (ID-Token per Google Identity Services,
 * serverseitig geprüft). Ist die Schnittstelle nicht eingerichtet (kein Server, keine Konfiguration), bleibt alles aus und die
 * Daten liegen wie bisher nur im Browser. Synchronisiert wird nur „Meine Werkstatt“.
 */
import { useEffect, useSyncExternalStore } from 'react';
import { storeWriteFailed, useStore } from '../store';
import type { PersistedState } from '../types';
import { isDemo, storageName } from './workspace';
import { istGrafikwahl } from './geraetegrafik';
import { clearFileCache, keepFileCacheFor } from './pwa';
import { makeEmptySeed } from '../seed';
import { NETZ, eintraege, fremdeKopie, istAblehnung, serverWeg, type Eintraege, type Reach } from './verbindung';

export interface CloudUser { id: number; email: string; name?: string | null; avatar?: string | null; provider: 'google' | 'email'; /** Node server: false for an account made with Google alone (deleting it asks for a fresh sign-in instead of the password) */ hasPassword?: boolean }
export interface CloudHealth { configured: boolean; google: boolean; googleClientId?: string | null; user: CloudUser | null; private?: boolean; /** Node server: it can send mail (confirmation, new password, invitations) */ mail?: boolean; /** one line of the operator: whom to ask (not sent by today's server) */ contact?: unknown }

const API = '/api';
// Umstieg von PHP auf den Node.js-Server: gleiche Aufrufe, andere Adressen (/auth.php?a=login wird /auth/login). Gesteuert beim Build über VITE_API=node.
const NODE_API = import.meta.env.VITE_API === 'node';
const route = (p: string) => (NODE_API ? p.replace(/\.php\?a=/, '/').replace(/\.php$/, '') : p);
/**
 * Every call notes whether the server could be reached (`AuthState.reach`): no answer at all, an answer that is not the server's
 * (the CDN's 502 page) and 502/503/504 count as "away", any answer the server wrote as "there". A failed call never says
 * "Failed to fetch": the error carries a German sentence and `kind` 'netz' (no `status`).
 */
async function call<T = Record<string, unknown>>(path: string, init?: RequestInit & { json?: unknown }): Promise<T> {
  let r: Response;
  try { r = await fetch(`${API}${route(path)}`, { method: init?.method ?? (init?.json !== undefined ? 'POST' : 'GET'), credentials: 'same-origin', headers: init?.json !== undefined ? { 'Content-Type': 'application/json' } : undefined, body: init?.json !== undefined ? JSON.stringify(init.json) : undefined }); }
  catch { lost(); throw Object.assign(new Error(NETZ), { kind: 'netz' }); }
  let j: Record<string, unknown> | null = null;
  try { j = await r.json(); } catch { j = null; }
  if (!j || typeof j !== 'object') { // z. B. SPA-Fallback statt PHP (200), or the page of a proxy in front of a server that is down (5xx)
    if (r.status >= 500) lost();
    throw Object.assign(new Error(r.status >= 500 ? 'Der Server antwortet gerade nicht.' : 'Konto-Dienst nicht erreichbar.'), { kind: 'no_api', status: r.status });
  }
  if (!r.ok || j.ok === false) {
    if ([502, 503, 504].includes(r.status) && j.kind !== 'not_configured') lost();
    throw Object.assign(new Error(String(j.error ?? `Fehler ${r.status}`)), {
      kind: String(j.kind ?? ''), status: r.status, coll: j.coll, id: j.id,
    });
  }
  if (path !== '/health.php') found();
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
// an account, the store is checked against it (`setAuth`), and it is emptied whenever the account leaves (`forgetFiles`). Node build only.
const forgetFiles = (): Promise<void> => (NODE_API ? clearFileCache() : Promise.resolve());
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
  if (NODE_API && patch.user) keepFileCacheFor(patch.user.id);
  authListeners.forEach((l) => l());
};
export function useAuth(): AuthState { return useSyncExternalStore((l) => { authListeners.add(l); return () => authListeners.delete(l); }, () => auth); }
let privateSite = false; // private mode of the server: without a session there is only the sign-in page

// ---- can the server be reached ----
// A server that does not answer is asked again after 3, 10, then every 30 s, at once when the browser comes back online and when
// the tab is looked at again. Until it answers nobody counts as signed out: `user` stays what it was (null at the start), `last`
// names the account that was signed in here.
const LADDER = [3_000, 10_000, 30_000];
let healthTry = 0; let healthTimer: ReturnType<typeof setTimeout> | null = null;
let asking: Promise<void> | null = null; let asked = false;
function askAgainLater() {
  if (healthTimer || auth.reach === 'ohne') return;
  healthTimer = setTimeout(() => { healthTimer = null; void askHealth(); }, LADDER[Math.min(healthTry, LADDER.length - 1)]); healthTry += 1;
}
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
  if (privateSite && was) { const known = !!readKnown(); if (KEEP_AFTER_ENDED && known) backToGate(); else leavePrivate(known ? 'sitzung' : 'abgemeldet'); return; }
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
  asking = call<CloudHealth>('/health.php').then((h) => {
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
    if (serverWeg(e, auth.configured)) { setAuth({ ready: true, reach: 'weg' }); askAgainLater(); }
    else setAuth({ ready: true, reach: 'ohne', configured: false, google: false, user: null });
  }).finally(() => { asking = null; if (stale) void askHealth(); });
  return asking;
}
export function loadHealth(): Promise<void> { return asked ? asking ?? Promise.resolve() : askHealth(); }
if (typeof window !== 'undefined') {
  window.addEventListener('online', () => { if (asked && auth.reach === 'weg') void askHealth(); });
  window.addEventListener('offline', () => { if (asked) void askHealth(); }); // the browser says so before any call of the sync fails: ask, so the sign shows it at once (a server on this very machine still answers)
  // (a test that loads this file without a browser has a window of its own making, but no document)
  if (typeof document !== 'undefined') document.addEventListener('visibilitychange', () => { if (asked && auth.reach === 'weg' && document.visibilityState === 'visible') void askHealth(); });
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
export const cloudConfigured = () => auth.configured;
export const useAuthUser = () => auth.user; // aktueller Wert ohne Hook, für einmalige Abfragen

// ---- Auth ----
export async function signInWithEmail(email: string, password: string) { const r = await call<{ user: CloudUser }>('/auth.php?a=login', { json: { email, password } }); setAuth({ user: r.user }); return r.user; }
/** Registrieren. Mit dem Node.js-Server und Mailversand kommt statt des Kontos `null` zurück: dann wartet das Konto auf den Link aus der Bestätigungs-Mail. */
export async function signUpWithEmail(email: string, password: string): Promise<CloudUser | null> { const r = await call<{ user?: CloudUser; pending?: boolean }>('/auth.php?a=register', { json: { email, password } }); if (!r.user) return null; setAuth({ user: r.user }); return r.user; }
/** Link aus der Bestätigungs-Mail einlösen: legt das Konto an und meldet an. */
export async function confirmEmail(token: string) { const r = await call<{ user: CloudUser }>('/auth.php?a=confirm', { json: { token } }); setAuth({ user: r.user }); return r.user; }
export async function signInWithGoogleCredential(credential: string) { const r = await call<{ user: CloudUser }>('/auth.php?a=google', { json: { credential } }); setAuth({ user: r.user }); return r.user; }
export async function sendPasswordReset(email: string) { await call('/auth.php?a=reset-request', { json: { email } }); }
export async function resetPassword(token: string, password: string) { const r = await call<{ user: CloudUser }>('/auth.php?a=reset', { json: { token, password } }); setAuth({ user: r.user }); return r.user; }
/** Abmelden gilt erst, wenn der Server die Sitzung beendet hat (sonst wäre man nach dem Neuladen wieder angemeldet). */
/**
 * Private site: takes the workshop out of this browser's storage. True when it is gone; writing is then switched off, so nothing
 * that still runs until the page is gone can store the workshop again. The caller reloads the page.
 */
function wipePrivate(): boolean {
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
  void forgetFiles().finally(() => { try { history.replaceState(null, '', '/#sitzung'); } catch { /* no history: a plain reload */ } location.reload(); });
}
/** Check again just before reloading. A controller change may arrive seconds after the button was pressed. */
export function saveWarning(): string | null {
  if (storeWriteFailed) return 'Der Browserspeicher ist voll. Bitte sichere deine Daten zuerst.';
  if (isDemo || !auth.user) return null;
  if (syncState.status === 'konflikt') return 'Bitte wähle im Konto zuerst den richtigen Stand.';
  if (syncState.status === 'fehler') return syncState.error || 'Der Abgleich ist noch offen.';
  if (syncState.status !== 'bereit' || currentUser !== auth.user.id ||
      (NODE_API ? !livePending || livePending() : !armed || pushing || pushTimer || JSON.stringify(snapshot()) !== lastSerialized))
    return 'Noch nicht alle Änderungen sind im Konto gespeichert.';
  return null;
}

// ---- The copy on this device when the account leaves (sign-out with a foreign workshop open, deleting the account) ----
const LIVE_META = '3druckwerkbank:live'; // the same key as META_KEY in src/lib/live.ts: which workshop the copy in this browser belongs to
const ECHT_KEY = '3druckwerkbank:echt:v1';
/** The record the live sync left here: it names the account (and the workshop) the copy in this browser belongs to. */
const copyMark = (): { userId?: unknown; wid?: unknown } | null => { try { return JSON.parse(localStorage.getItem(LIVE_META) ?? 'null') as { userId?: unknown; wid?: unknown } | null; } catch { return null; } };
let copyRemoved = false;
let leaving = false; // the account is being deleted: the server reports its workshops as gone while it works, the live sync must not start anew
/**
 * Node build: the copy in this browser is the workshop of somebody else (the account is a member there, not the owner, or not even
 * that any more). The server is asked, so this works only while the session lives; without an answer the copy counts as the account's
 * own and stays, as it always did.
 */
async function foreignCopy(): Promise<boolean> {
  const u = auth.user; if (!NODE_API || !u) return false;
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
 * "Meine Werkstatt" goes, settings and drafts included.
 */
export async function clearDeviceCopy(all = true): Promise<boolean> {
  if (auth.user) return false;
  if (NODE_API && liveLoaded) { try { (await liveMod()).stop(); } catch { /* nothing runs */ } }
  try { for (const k of all ? [LIVE_META, META_KEY, BACKUP_KEY, KONTO_KEY] : [LIVE_META]) localStorage.removeItem(k); } catch { /* no storage */ }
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
 * Deletes the account for good (Node server, `POST /auth/delete`; an account without a password sends an empty one and needs a
 * sign-in younger than ten minutes). Called by the red button only. Afterwards this browser is signed out the way `signOut` does
 * it, the stored private pictures included. `private`: the page reloads to the sign-in page, nothing of the workshop stays here.
 * Otherwise the copy in this browser stays as plain local data (its marks of the sync go, so a later account takes it as a new
 * workshop instead of pushing it aside); `foreign`: it was somebody else's workshop and has been removed.
 */
export async function deleteAccount(password: string): Promise<{ private: boolean; foreign: boolean }> {
  const account = auth.user;
  if (!NODE_API || !account) throw Object.assign(new Error('Nicht angemeldet.'), { status: 401, kind: 'auth' });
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
  if (r.private) { leavePrivate(); return { private: true, foreign }; }
  await forgetFiles();
  try { for (const k of [LIVE_META, META_KEY, `3druckwerkbank:werkstatt:${account.id}`]) localStorage.removeItem(k); } catch { /* no storage */ }
  if (foreign) await clearDeviceCopy(false);
  return { private: false, foreign };
}

/** Asks before a sign-out that would lose something. The account sheet passes its own question inside the sheet; without one the browser asks. */
export type SignOutAsk = (reason: string, everywhere: boolean) => boolean | Promise<boolean>;
const browserAsk: SignOutAsk = (reason, everywhere) => window.confirm(`${reason}\n\nTrotzdem ${everywhere ? 'auf allen Geräten ' : ''}abmelden?`);
async function endSession(everywhere: boolean, ask: SignOutAsk = browserAsk) {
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
  try { r = await call<{ private?: boolean }>(everywhere ? '/auth.php?a=logout-all' : '/auth.php?a=logout', { json: {} }); }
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
  if (r?.private) leavePrivate(); else {
    await forgetFiles();
    if (foreign) {
      copyRemoved = await clearDeviceCopy(false);
      if (copyRemoved && account) { try { localStorage.removeItem(`3druckwerkbank:werkstatt:${account.id}`); } catch { /* no storage */ } } // the next sign-in opens the own workshop, where local entries are taken over or the user chooses
    }
  }
  return true;
}
/** What the sign-out that just ended has to say (once, as a hint). */
export const signOutNote = (everywhere = false) => (everywhere ? 'Auf allen Geräten abgemeldet.' : 'Abgemeldet.') + (copyRemoved ? ' Die Kopie der fremden Werkstatt ist von diesem Gerät entfernt.' : '');
export const signOut = (ask?: SignOutAsk) => endSession(false, ask);
export const canSignOutEverywhere = NODE_API;
export const signOutEverywhere = (ask?: SignOutAsk) => endSession(true, ask);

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
export interface SyncState { status: SyncStatus; lastSyncAt?: string; error?: string; local?: SyncCounts; remote?: SyncCounts }
let syncState: SyncState = { status: 'aus' };
const listeners = new Set<() => void>();
const setSync = (patch: Partial<SyncState>) => { syncState = { ...syncState, ...patch }; listeners.forEach((l) => l()); };
export function useSyncState(): SyncState { return useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l); }, () => syncState); }

const META_KEY = '3druckwerkbank:cloud';
const BACKUP_KEY = '3druckwerkbank:echt:sicherung';
/** remoteUpdatedAt: zuletzt bekannter Stand im Konto; syncedHash: Prüfsumme des zuletzt abgeglichenen lokalen Standes (erkennt Änderungen, die ohne Verbindung oder in einem anderen Tab entstanden sind). */
interface CloudMeta { remoteUpdatedAt?: string; dirty?: boolean; userId?: number; syncedHash?: string }
const readMeta = (): CloudMeta => { try { return JSON.parse(localStorage.getItem(META_KEY) ?? '{}') ?? {}; } catch { return {}; } };
const writeMeta = (m: CloudMeta) => { try { localStorage.setItem(META_KEY, JSON.stringify(m)); } catch { /* voll oder gesperrt */ } };
const hash = (str: string): string => { let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return `${(h >>> 0).toString(36)}.${str.length}`; };

function snapshot(): PersistedState {
  const s = useStore.getState();
  return { version: 1, seededAt: s.seededAt, projects: s.projects, devices: s.devices, spools: s.spools, tasks: s.tasks, prints: s.prints, reports: s.reports, appointments: s.appointments, shopping: s.shopping, settings: s.settings, energy: s.energy };
}
const refs = () => { const s = useStore.getState(); return [s.projects, s.devices, s.spools, s.tasks, s.prints, s.reports, s.appointments, s.shopping, s.settings, s.energy]; };
const hasData = (s: PersistedState | null | undefined) => !!s && [s.projects, s.spools, s.prints, s.tasks, s.devices, s.reports, s.appointments, s.shopping].some((a) => Array.isArray(a) && a.length > 0);
const counts = (s: PersistedState, updatedAt?: string | null): SyncCounts => ({ projects: (s.projects ?? []).filter((p) => !p.deletedAt).length, spools: (s.spools ?? []).length, devices: (s.devices ?? []).length, updatedAt: updatedAt ?? undefined });
/** Kopie des lokalen Standes, bevor er durch den Stand aus dem Konto ersetzt wird (eine Kopie, wird überschrieben). */
type Place = { userId: number; wid: number };
let place: Place | null = null; // Node build: account and workshop that src/lib/live.ts has opened
// Read the verified workshop only. A remembered selection may belong to another account.
export function aktuelleWerkstatt(userId: number) {
  return place?.userId === userId ? place.wid : null;
}
/** `where`: the workshop this state belongs to (Node build). Without it the copy belongs to no workshop of the account and can only be looked at.
 *  Answers whether the copy is there now (true also when there was nothing to copy): whoever replaces a stand the user did not ask to lose checks it. */
function backupLocal(reason: string, where?: Place): boolean {
  const state = snapshot(); if (!hasData(state)) return true;
  const text = JSON.stringify({ at: new Date().toISOString(), reason, state, place: where });
  try { localStorage.setItem(BACKUP_KEY, text); return localStorage.getItem(BACKUP_KEY) === text; } catch { return false; /* Speicher voll */ }
}
export function readBackup(): { at: string; reason: string; state: PersistedState; place?: Place } | null { try { const b = JSON.parse(localStorage.getItem(BACKUP_KEY) ?? 'null'); return b && b.state ? b : null; } catch { return null; } }
/** Can the backup copy come back into what is open now? Node build: only a copy taken from exactly this workshop (see `restoreBackup`). */
export function backupFits(): boolean { const b = readBackup(); return !!b && (!NODE_API || (!!b.place && !!place && b.place.userId === place.userId && b.place.wid === place.wid)); }

// ---- the stand in the account, while the user has not chosen between it and the stand of this device ----
type RemoteItem = { coll: string; id: string; value: Record<string, unknown> | null };
/** The entries the account holds right now: asked afresh, so a copy made from the answer is the stand the choice would replace. */
async function remoteEntries(): Promise<{ entries: Eintraege; settings?: unknown } | null> {
  if (NODE_API) {
    if (!place) return null;
    const r = await call<{ items: RemoteItem[] }>(`/workshops/${place.wid}/items?since=0`);
    const entries: Eintraege = {}; let settings: unknown;
    for (const it of r.items) { if (it.value === null) continue; if (it.coll === 'settings') { if (it.id === `u${place.userId}`) settings = it.value; } else entries[`${it.coll}/${it.id}`] = it.value; }
    return { entries, settings };
  }
  const r = await call<Remote>('/state.php');
  return r.state ? { entries: eintraege(r.state as unknown as Record<string, unknown>), settings: r.state.settings } : { entries: {} };
}
/** Both stands as flat entries, for the account sheet to say how they differ (src/lib/verbindung.ts `vergleich`). */
export async function conflictSides(): Promise<{ local: Eintraege; remote: Eintraege } | null> {
  const r = await remoteEntries(); if (!r) return null;
  return { local: eintraege(snapshot() as unknown as Record<string, unknown>), remote: r.entries };
}
/**
 * Before the stand of this device replaces the one in the account: the account's stand becomes the backup copy on this device
 * (the same single copy as before every other replacement; `restoreBackup` brings it back). Throws when the copy could not be
 * made: then nothing may be replaced.
 */
async function backupRemote(): Promise<void> {
  const r = await remoteEntries();
  if (!r) throw Object.assign(new Error('Der Stand im Konto ließ sich nicht lesen. Es wurde nichts ersetzt.'), { kind: 'speicher' });
  if (!Object.keys(r.entries).length) return; // the account holds nothing that could get lost
  const state: Record<string, unknown> = { version: 1, settings: r.settings ?? snapshot().settings };
  for (const [key, value] of Object.entries(r.entries)) { const coll = key.slice(0, key.indexOf('/')); ((state[coll] ??= []) as unknown[]).push(value); }
  const text = JSON.stringify({ at: new Date().toISOString(), reason: 'Stand aus dem Konto, bevor er ersetzt wurde', state, place: place ?? undefined });
  let kept = false; try { localStorage.setItem(BACKUP_KEY, text); kept = localStorage.getItem(BACKUP_KEY) === text; } catch { kept = false; }
  if (!kept) throw Object.assign(new Error('Der Stand aus dem Konto passt nicht in den Speicher dieses Browsers und lässt sich hier nicht sichern. Es wurde nichts ersetzt.'), { kind: 'speicher' });
}

type Remote = { state: PersistedState | null; updatedAt: string | null };
let unsubscribe: (() => void) | null = null;
let pushTimer: ReturnType<typeof setTimeout> | null = null;
let retryTimer: ReturnType<typeof setTimeout> | null = null;
let lastSerialized = '';
let lastRefs: unknown[] = [];
let applying = false;
let currentUser: number | null = null;
let gen = 0;                              // steigt bei jedem Start/Stopp: verspätete Antworten werden verworfen
let knownRemote: string | undefined;      // Stand im Konto, den DIESER Tab geladen oder geschrieben hat
let armed = false;                        // erst nach erfolgreichem Laden werden Änderungen hochgeschoben
let pushing: Promise<void> | null = null;
let again = false, againForce = false;

const fail401 = (err: { status?: number }) => { if (err.status === 401) { sessionEnded(); return true; } return false; };
const markSynced = (userId: number, serialized: string, updatedAt?: string | null) => { lastSerialized = serialized; lastRefs = refs(); knownRemote = updatedAt ?? undefined; writeMeta({ userId, remoteUpdatedAt: knownRemote, dirty: false, syncedHash: hash(serialized) }); };

async function pushOnce(userId: number, force: boolean) {
  const g = gen; const state = snapshot(); const serialized = JSON.stringify(state);
  if (!force && serialized === lastSerialized) { if (syncState.status === 'speichert') setSync({ status: 'bereit' }); return; }
  setSync({ status: 'speichert', error: undefined });
  try {
    const r = await call<{ updatedAt: string }>('/state.php', { method: 'PUT', json: { state, ifUpdatedAt: knownRemote, force } });
    if (g !== gen) return;
    markSynced(userId, serialized, r.updatedAt);
    if (refs().some((x, i) => x !== lastRefs[i]) && JSON.stringify(snapshot()) !== serialized) { writeMeta({ ...readMeta(), dirty: true }); again = true; } // während des Speicherns weitergearbeitet
    armed = true;
    setSync({ status: 'bereit', lastSyncAt: r.updatedAt, error: undefined, local: undefined, remote: undefined });
  } catch (e) {
    if (g !== gen) return;
    const err = e as Error & { kind?: string; status?: number };
    writeMeta({ ...readMeta(), userId, dirty: true });
    if (err.kind === 'conflict') { again = false; setSync({ status: 'konflikt', error: err.message, local: counts(state) }); return; }
    if (fail401(err)) return;
    setSync({ status: 'fehler', error: err.message });
    if (retryTimer) clearTimeout(retryTimer);
    retryTimer = setTimeout(() => { retryTimer = null; if (g === gen) void push(userId); }, 20_000);
  }
}
/** Es läuft immer nur ein Speichervorgang; was währenddessen dazukommt, wird direkt danach gespeichert. */
function push(userId: number, force = false): Promise<void> {
  if (pushing) { again = true; againForce = againForce || force; return pushing; }
  pushing = (async () => {
    let f = force;
    do { again = false; await pushOnce(userId, f); f = againForce; againForce = false; } while (again && currentUser === userId && syncState.status !== 'konflikt');
  })().finally(() => { pushing = null; });
  return pushing;
}

function applyRemote(userId: number, r: Remote) {
  if (!r.state) return;
  applying = true;
  try { useStore.getState().applyCloudState(r.state); } finally { applying = false; }
  markSynced(userId, JSON.stringify(snapshot()), r.updatedAt);
  armed = true;
  setSync({ status: 'bereit', lastSyncAt: r.updatedAt ?? undefined, error: undefined, local: undefined, remote: undefined });
}

/** Erster Abgleich nach der Anmeldung. Entscheidet nie stillschweigend gegen Daten: liegen auf beiden Seiten unterschiedliche Stände, wählt der Nutzer. */
async function initialLoad(userId: number, g: number) {
  setSync({ status: 'lädt', error: undefined });
  let r: Remote;
  try { r = await call<Remote>('/state.php'); }
  catch (e) {
    if (g !== gen) return;
    const err = e as Error & { status?: number };
    if (fail401(err)) return;
    setSync({ status: 'fehler', error: `${err.message} Neuer Versuch folgt automatisch.` });
    if (retryTimer) clearTimeout(retryTimer);
    retryTimer = setTimeout(() => { retryTimer = null; if (g === gen) void initialLoad(userId, g); }, 15_000);
    return;
  }
  if (g !== gen) return;
  const meta = readMeta(); const local = snapshot(); const localSer = JSON.stringify(local); const toast = useStore.getState().toast;
  const remoteHas = hasData(r.state);
  if (meta.userId !== undefined && meta.userId !== userId) {
    // anderes Konto als zuletzt: der lokale Stand gehört zum vorigen Konto, er wird gesichert und nicht ins neue Konto geschrieben
    backupLocal('Kontowechsel');
    if (r.state) { applyRemote(userId, r); toast('Stand aus deinem Konto geladen'); }
    else { applying = true; try { useStore.getState().applyCloudState(makeEmptySeed()); } finally { applying = false; } lastSerialized = ''; lastRefs = []; knownRemote = undefined; writeMeta({ userId, dirty: false }); await push(userId, true); }
    return;
  }
  if (meta.userId === undefined) {
    // erste Anmeldung in diesem Browser
    if (!remoteHas) { lastSerialized = ''; knownRemote = r.updatedAt ?? undefined; await push(userId, true); if (g === gen && syncState.status === 'bereit' && hasData(local)) toast('Deine Werkstatt ist jetzt in deinem Konto gespeichert'); return; }
    if (!hasData(local) || JSON.stringify(r.state) === localSer) { applyRemote(userId, r); toast('Stand aus deinem Konto geladen'); return; }
    knownRemote = r.updatedAt ?? undefined;
    setSync({ status: 'konflikt', error: 'In deinem Konto und in diesem Browser liegen unterschiedliche Stände.', local: counts(local), remote: counts(r.state!, r.updatedAt) });
    return;
  }
  // gleiches Konto wie zuletzt
  const localDirty = !!meta.dirty || (meta.syncedHash !== undefined && hash(localSer) !== meta.syncedHash);
  const remoteNewer = !!r.state && (!meta.remoteUpdatedAt || (r.updatedAt ?? '') > meta.remoteUpdatedAt);
  if (!r.state) { lastSerialized = ''; knownRemote = undefined; await push(userId, true); return; }
  if (localDirty && remoteNewer) { knownRemote = meta.remoteUpdatedAt; setSync({ status: 'konflikt', error: 'Auf einem anderen Gerät gibt es einen neueren Stand, und hier liegen ungespeicherte Änderungen.', local: counts(local), remote: counts(r.state, r.updatedAt) }); return; }
  if (localDirty) { knownRemote = r.updatedAt ?? undefined; lastSerialized = ''; await push(userId); if (g === gen && syncState.status === 'bereit') toast('Lokale Änderungen ins Konto gespeichert'); return; }
  if (remoteNewer) { applyRemote(userId, r); toast('Neuerer Stand aus deinem Konto geladen'); return; }
  markSynced(userId, localSer, r.updatedAt); armed = true;
  setSync({ status: 'bereit', lastSyncAt: r.updatedAt ?? undefined });
}

/** Nach der Anmeldung: Stand abgleichen; danach jede Änderung zeitversetzt speichern. */
export async function startSync(userId: number) {
  if (currentUser === userId) return;
  if (NODE_API) { // gemeinsame Werkstatt: Abgleich je Eintrag mit Live-Kanal (src/lib/live.ts)
    if (isDemo) { setSync({ status: 'aus' }); return; }
    currentUser = userId; liveLoaded = true; const m = await liveMod(); if (currentUser === userId) { livePending = m.hasUnsavedChanges; await m.start(userId); } return;
  }
  stopSync();
  if (isDemo) { setSync({ status: 'aus' }); return; }
  currentUser = userId; const g = ++gen;
  lastRefs = refs();
  const unsub = useStore.subscribe(() => {
    if (applying || currentUser !== userId) return;
    const now = refs(); if (now.every((x, i) => x === lastRefs[i])) return; // nur Oberfläche oder Wetter geändert
    lastRefs = now;
    const m = readMeta(); if (!m.dirty && m.userId === userId) writeMeta({ ...m, dirty: true });
    if (!armed || syncState.status === 'konflikt') return; // erst nach erfolgreichem Abgleich bzw. nach der Entscheidung des Nutzers
    if (pushTimer) clearTimeout(pushTimer);
    pushTimer = setTimeout(() => { pushTimer = null; void push(userId); }, 1500);
  });
  const onVisible = () => { if (document.visibilityState === 'visible') void pullIfNewer(userId); };
  const onOnline = () => { if (!armed && syncState.status === 'fehler') void initialLoad(userId, g); else if (syncState.status === 'fehler') void push(userId); };
  const onHide = () => { if (pushTimer && armed) { clearTimeout(pushTimer); pushTimer = null; void push(userId); } };
  document.addEventListener('visibilitychange', onVisible); window.addEventListener('online', onOnline); window.addEventListener('pagehide', onHide);
  unsubscribe = () => { unsub(); document.removeEventListener('visibilitychange', onVisible); window.removeEventListener('online', onOnline); window.removeEventListener('pagehide', onHide); };
  await initialLoad(userId, g);
}

/** Beim Zurückkehren in den Tab: neueren Stand eines anderen Geräts übernehmen, wenn hier nichts Ungespeichertes liegt. */
export async function pullIfNewer(userId: number) {
  const g = gen;
  const busy = () => currentUser !== userId || g !== gen || !armed || syncState.status === 'konflikt' || !!pushTimer || !!pushing || !!readMeta().dirty || JSON.stringify(snapshot()) !== lastSerialized;
  if (busy()) return;
  try {
    const r = await call<Remote>('/state.php');
    if (busy()) return; // inzwischen wurde hier weitergearbeitet: nichts überschreiben
    if (r.state && (r.updatedAt ?? '') > (knownRemote ?? '')) { applyRemote(userId, r); useStore.getState().toast('Neuerer Stand aus deinem Konto geladen'); }
  } catch (e) { fail401(e as { status?: number }); }
}

/** Jetzt speichern. Im Konfliktfall entscheidet der Nutzer: `force` schreibt diesen Stand ins Konto (the account's stand is kept as the backup copy on this device first; without that copy nothing is replaced). */
export async function syncNow(force = false) {
  if (force && syncState.status === 'konflikt') await backupRemote();
  if (NODE_API) { const m = await liveMod(); if (force) await m.keepLocal(); else await m.syncNow(); return; }
  if (!currentUser) return;
  const uid = currentUser;
  if (!armed && !force && syncState.status !== 'konflikt') { await initialLoad(uid, gen); return; }
  if (syncState.status === 'konflikt' && !force) return;
  if (pushTimer) { clearTimeout(pushTimer); pushTimer = null; }
  lastSerialized = ''; if (force) setSync({ status: 'speichert', error: undefined });
  await push(uid, force);
}
/** Konflikt: den Stand aus dem Konto übernehmen. Der lokale Stand wird vorher gesichert. */
export async function takeRemote() {
  // The user chose the account's stand: the stand of this device must be kept as the backup copy first. If the copy cannot be
  // written (the browser's storage is full), nothing is replaced. (live.ts takes the same copy again right before it replaces.)
  const keep = () => { if (!backupLocal('Stand aus dem Konto übernommen', place ?? undefined)) throw Object.assign(new Error('Der Stand dieses Geräts lässt sich nicht sichern: Der Speicher dieses Browsers ist voll. Es wurde nichts ersetzt. Speichere ihn zuerst als Datei.'), { kind: 'speicher' }); };
  if (NODE_API) { if (syncState.status === 'konflikt') keep(); (await liveMod()).takeRemote(); return; }
  if (!currentUser) return;
  const uid = currentUser; const g = gen;
  try {
    const r = await call<Remote>('/state.php');
    if (g !== gen) return;
    if (!r.state) { await syncNow(true); return; }
    keep();
    applyRemote(uid, r);
    useStore.getState().toast('Stand aus dem Konto übernommen. Der vorige Stand dieses Browsers ist gesichert.');
  } catch (e) { const err = e as Error & { status?: number }; if (!fail401(err)) setSync({ status: 'konflikt', error: `Laden nicht möglich: ${err.message}` }); }
}
/** Die Sicherung zurückholen (ersetzt den aktuellen Stand; im Konto landet er beim nächsten Speichern). */
export function restoreBackup(): boolean {
  const b = readBackup(); if (!b) return false;
  // Node build: the live sync would send the copy into the opened workshop and delete there what the copy lacks. Only a copy taken from
  // exactly this workshop may come back ("Kontowechsel" and "Werkstatt gewechselt" were taken because the state did NOT belong here).
  if (NODE_API && (!b.place || !place || b.place.userId !== place.userId || b.place.wid !== place.wid)) { useStore.getState().toast('Nicht wiederhergestellt: Diese Sicherung gehört nicht zur geöffneten Werkstatt.'); return false; }
  // The stand of now becomes the backup copy first, and only a copy that is really there lets the old one in: the question
  // promises it, and in the Node build the sync deletes in the account what the old copy lacks. (`b` is in memory already.)
  const text = JSON.stringify({ at: new Date().toISOString(), reason: 'vor dem Wiederherstellen', state: snapshot(), place: b.place });
  let kept = false; try { localStorage.setItem(BACKUP_KEY, text); kept = localStorage.getItem(BACKUP_KEY) === text; } catch { kept = false; /* storage full */ }
  if (!kept) { useStore.getState().toast('Nicht zurückgeholt: Der jetzige Stand lässt sich nicht sichern. Der Speicher dieses Browsers ist voll.'); return false; }
  useStore.getState().applyCloudState(b.state);
  return true;
}
/** Vor dem Abmelden: Ungespeichertes noch hochschieben (ohne Erfolgsgarantie). */
export async function flushSync() { if (NODE_API) { if (liveLoaded) { try { await (await liveMod()).flush(); } catch { /* ignore */ } } return; } if (currentUser && armed && syncState.status !== 'konflikt') { if (pushTimer) { clearTimeout(pushTimer); pushTimer = null; } try { await push(currentUser); } catch { /* ignore */ } } }

// Zweiter Tab ohne Konto-Abgleich: Änderungen aus dem anderen Tab übernehmen, statt sie später mit einem alten Stand zu überschreiben.
// (Mit Konto läuft der Abgleich über den Server, sobald der Tab wieder sichtbar wird.)
if (typeof window !== 'undefined') window.addEventListener('storage', (e) => {
  if (e.key !== storageName || e.newValue === null || currentUser !== null) return; // angemeldet läuft der Abgleich über den Server
  applying = true; Promise.resolve(useStore.persist.rehydrate()).finally(() => { applying = false; });
});

export function stopSync() {
  livePending = undefined;
  if (NODE_API && liveLoaded) void liveMod().then((m) => { if (currentUser === null) m.stop(); });
  gen += 1;
  if (unsubscribe) { unsubscribe(); unsubscribe = null; }
  if (pushTimer) { clearTimeout(pushTimer); pushTimer = null; }
  if (retryTimer) { clearTimeout(retryTimer); retryTimer = null; }
  currentUser = null; lastSerialized = ''; lastRefs = []; knownRemote = undefined; armed = false; again = false; againForce = false;
  setSync({ status: 'aus', lastSyncAt: undefined, error: undefined, local: undefined, remote: undefined });
}

// ---- Brücke zum Live-Abgleich (src/lib/live.ts wird erst geladen, wenn jemand am Node.js-Server angemeldet ist) ----
export const liveMode = NODE_API;
let liveLoaded = false;
let livePending: (() => boolean) | undefined;
const liveMod = () => import('./live');
export const internals = { call, hash, hasData, snapshot, backupLocal, setPlace: (p: Place | null) => { place = p; }, setSync, getSync: () => syncState, leaving: () => leaving, signedOut: sessionEnded }; // a session that ended elsewhere ("Überall abmelden", expired): said once; on a private site the workshop must not stay on the screen
