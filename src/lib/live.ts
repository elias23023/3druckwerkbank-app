/**
 * Gemeinsame Werkstatt (Node.js-Server): Abgleich je Eintrag statt als ein großer Block, mit Live-Kanal.
 * Der Store ist die lokale Kopie der gerade gewählten Werkstatt. Geänderte Einträge gehen kurz nach der Eingabe einzeln zum Server
 * (`/workshops/:id/ops`); Änderungen anderer kommen über Server-Sent Events an und werden nachgeladen (`/items?since=`).
 * Regeln: Lokale, noch nicht gesendete Änderungen an einem Eintrag gewinnen gegen eine gleichzeitige fremde Änderung desselben Eintrags.
 * Beim ersten Abgleich der persönlichen Werkstatt mit Daten auf beiden Seiten entscheidet der Nutzer.
 */
import { useSyncExternalStore } from 'react';
import { loadBambu, setLeseRolle } from './bambu';
import { useStore, storeWriteFailed } from '../store';
import type { PersistedState } from '../types';
import { internals as c } from './cloud';
import { batches, connectionSentence, HintQueue, Refusals, refusalNotice, retryDelay, retrySentence, unsentKeys, withRole, type Op, type Rejected } from './syncBatch';
import { isDemo } from './workspace';
import { clearFileCache } from './pwa';
import { allowPhotoMove } from './staging';
import { entryTarget, lookAt } from './eintragZiel';
import { dropNotice, offer, renewNotice } from './notice';
import { leaveSheetForCommand } from './verlauf';
import { navigate, parseHash } from '../router';

const COLLS = ['projects', 'devices', 'spools', 'tasks', 'prints', 'reports', 'appointments', 'shopping', 'energy'] as const;
export type Role = 'owner' | 'editor' | 'reader';
export const ROLE_LABEL: Record<Role, string> = { owner: 'Eigentümer', editor: 'Bearbeiter', reader: 'Leser' };
export interface Workshop { id: number; name: string; personal: boolean; role: Role; members: number }
export interface Member { id: number; email: string; name?: string | null; avatar?: string | null; role: Role }
export interface LiveState {
  on: boolean; workshops: Workshop[]; activeId: number | null; role: Role | null; members: Member[]; invites: { email: string; role: Role }[]; online: boolean;
  /** Entries of the open workshop that the server did not take. They lie in this browser only. An entry leaves the list when it is changed (it is then sent again) or when the server takes it. */
  rejected: Rejected[];
  /**
   * How many entries lie in this browser and not in the account, counted after each round of the sync (so not while a change
   * waits its 0.7 s). Refused entries count. It stays true after the sync has stopped: a session that ended (401) leaves the
   * number of entries that wait here for the next sign-in.
   */
  waiting: number;
}

let live: LiveState = { on: false, workshops: [], activeId: null, role: null, members: [], invites: [], online: false, rejected: [], waiting: 0 };
setLeseRolle(() => live.role === 'reader');
const subs = new Set<() => void>();
const setLive = (p: Partial<LiveState>) => { live = { ...live, ...p }; subs.forEach((l) => l()); };
export function useLive(): LiveState { return useSyncExternalStore((l) => { subs.add(l); return () => subs.delete(l); }, () => live); }
/** The state right now, for code outside React (the hook above is for components). */
export const liveNow = (): LiveState => live;

type Item = { coll: string; id: string; rev: number; value: Record<string, unknown> | null };
type ItemsAnswer = { rev: number; role: Role; items: Item[] };
type Values = Map<string, unknown>;
const META_KEY = '3druckwerkbank:live';
const INVITE_KEY = '3druckwerkbank:einladung';
interface Meta { userId: number; wid: number; rev: number; hashes: Record<string, string>; /** the own settings are kept on this device only (see `shut`) */ shut?: boolean }
const readMeta = (): Meta | null => { try { return JSON.parse(localStorage.getItem(META_KEY) ?? 'null'); } catch { return null; } };
const activeKey = (uid: number) => `3druckwerkbank:werkstatt:${uid}`;
const clientId = Math.random().toString(36).slice(2, 12);

let userId = 0, wid = 0, rev = 0, gen = 0;
let es: EventSource | null = null;
let unsub: (() => void) | null = null;
let timer: ReturnType<typeof setTimeout> | null = null, retry: ReturnType<typeof setTimeout> | null = null, pullTimer: ReturnType<typeof setTimeout> | null = null, moveTimer: ReturnType<typeof setTimeout> | null = null;
let pushing: Promise<void> | null = null, again = false, applying = false, armed = false;
let retryFn: (() => void) | null = null, tries = 0; // what the pause before the next try waits for; "online" and the return to the tab do it at once
// The own settings were refused (a reader at a server that takes nothing from readers): they stay as they are in this browser
// and are not sent again while this workshop is open. Not a refused entry: nothing is wrong, and nothing is said.
let shut = false;
let noticeId = 0, noticeKey = ''; // the hint about a refused entry that is up, and the entry it names
const synced = new Map<string, string>();   // Eintrag -> zuletzt abgeglichener Inhalt (als Text), so wie er lokal aussieht
let lastObj = new Map<string, unknown>();    // Eintrag -> Objekt, das zuletzt geprüft wurde (erspart das Vergleichen unveränderter Einträge)
let pendingRemote: Values | null = null;     // Stand aus dem Konto, solange der Nutzer beim ersten Abgleich noch nicht gewählt hat

/** Alle Einträge des Stores als flache Liste: „liste/kennung“ -> Eintrag; die Einstellungen als eigener Eintrag je Mitglied. */
function items(uid = userId): Values {
  const s = useStore.getState() as unknown as Record<string, unknown>; const m: Values = new Map();
  for (const coll of COLLS) for (const it of (s[coll] as { id: string }[] | undefined) ?? []) m.set(`${coll}/${it.id}`, it);
  m.set(`settings/u${uid}`, s.settings); return m;
}
const own = () => `settings/u${userId}`;
function toState(m: Values): PersistedState {
  const out: Record<string, unknown> = { version: 1 }; for (const coll of COLLS) out[coll] = [];
  for (const [k, v] of m) { const i = k.indexOf('/'); const coll = k.slice(0, i); if (coll === 'settings') out.settings = v; else (out[coll] as unknown[]).push(v); }
  return out as unknown as PersistedState;
}
const fromAnswer = (r: ItemsAnswer): Values => { const m: Values = new Map(); for (const it of r.items) if (it.value !== null) m.set(`${it.coll}/${it.id}`, it.value); return m; };
const hasContent = (m: Values) => [...m.keys()].some((k) => !k.startsWith('settings/'));
const count = (m: Values) => { const n = (p: string) => [...m.keys()].filter((k) => k.startsWith(p)).length; return { projects: n('projects/'), spools: n('spools/'), devices: n('devices/') }; };

/** Stand in den Store legen; danach gilt alles außer `keep` als abgeglichen. */
function apply(m: Values, keep: Set<string> = new Set()) {
  applying = true; try { useStore.getState().applyLive(toState(m)); } finally { applying = false; }
  const cur = items(); lastObj = new Map();
  for (const k of [...synced.keys()]) if (!keep.has(k) && !cur.has(k)) synced.delete(k);
  for (const [k, v] of cur) if (!keep.has(k)) synced.set(k, JSON.stringify(v));
}
const refused = new Refusals();
/** What differs from the agreed state. `all`: also the own settings while they are `shut` (they are not sent, but they are still this browser's and win over what arrives). */
function diff(all = false): Op[] {
  const cur = items(); const ops: Op[] = []; const skip = shut && !all ? own() : '';
  for (const [k, v] of cur) { if (k === skip || (lastObj.get(k) === v && synced.has(k))) continue; const text = JSON.stringify(v); if (synced.get(k) !== text) ops.push({ key: k, value: v, text }); else lastObj.set(k, v); }
  for (const k of synced.keys()) if (!cur.has(k)) ops.push({ key: k, value: null });
  return ops;
}
function saveMeta() {
  // the store itself could not be written (storage full): without this record the next start takes the safe way (ask, or take the server's state)
  // instead of sending the old stored copy as own changes and deletions
  if (storeWriteFailed) { try { localStorage.removeItem(META_KEY); } catch { /* ignore */ } return; }
  const hashes: Record<string, string> = {}; for (const [k, v] of synced) hashes[k] = c.hash(v);
  try { localStorage.setItem(META_KEY, JSON.stringify({ userId, wid, rev, hashes, ...(shut ? { shut } : {}) } satisfies Meta)); } catch { /* voll: beim nächsten Start wird vollständig verglichen */ }
}
/**
 * Entries that lie in this browser and not in the account. While the sync runs: what differs from the agreed state. Without it
 * (signed out, session ended, not loaded yet): read from the record the last sync left here, so it is true after a reload too.
 */
export function waitingOnDevice(): number {
  if (armed) return diff().length;
  const meta = readMeta(); if (isDemo || !meta) return 0;
  const sk = `settings/u${meta.userId}`;
  return unsentKeys(meta.hashes ?? {}, items(meta.userId), c.hash).filter((k) => !(meta.shut && k === sk)).length;
}
/** Keeps what the live state says in step with the lists in here: the refused entries, and how many entries wait on this device. */
function publish(waiting = waitingOnDevice()) {
  const rejected = refused.list;
  if (noticeId && !rejected.some((r) => `${r.coll}/${r.id}` === noticeKey)) { dropNotice(noticeId); noticeId = 0; } // settled: the hint about it has nothing to offer
  if (waiting !== live.waiting || JSON.stringify(rejected) !== JSON.stringify(live.rejected)) setLive({ rejected, waiting });
}
/**
 * Ein Druck, der im Konto schon gebucht ist, während er hier noch läuft: Dieser Browser hat das Buchen verpasst (zu, ohne Verbindung) und
 * seinen alten Stand nur selbst berührt (`tickPrints` setzt „Zeit abgelaufen“). Der alte Stand darf den gebuchten nicht ersetzen,
 * sonst läuft der Druck wieder, lässt sich ein zweites Mal buchen und zieht das Material doppelt ab.
 */
const settled = (k: string, local: unknown, remote: unknown) => k.startsWith('prints/') && !!(remote as { booked?: boolean } | null | undefined)?.booked && !(local as { booked?: boolean } | undefined)?.booked;
const base = () => `/workshops/${wid}`;
// A hint of the sync must never take a "Rückgängig" away: every new hint in the store replaces the one before, and the offer to
// take a deletion back goes with it (src/store.ts `showToast`). So what the sync has to say waits until that hint has had its
// time (and what followed it, "Wiederhergestellt"), then comes, one after the other (`HintQueue`, src/lib/syncBatch.ts).
const hints = new HintQueue({
  current: () => useStore.getState().ui.toast,
  show: (text) => useStore.getState().toast(text),
  subscribe: (heard) => useStore.subscribe(heard),
});
const toast = (text: string) => hints.say(text);
/**
 * "Ansehen" in the hint about a refused entry: to the place where the entry can be changed. A sheet with typed input asks first,
 * as for the search. Answers whether the hint is done with (`lookAt`): not while the sheet asks.
 */
function look(coll: string, id: string): boolean {
  return lookAt(entryTarget(coll, id, useStore.getState()), {
    gone: () => toast('Diesen Eintrag gibt es hier nicht mehr.'),
    leave: leaveSheetForCommand,
    go: (to) => { if (to.hash) navigate(parseHash(to.hash)); if (to.sheet) useStore.getState().openSheet(to.sheet); },
  });
}
/** Says newly refused entries once, with the way to the first of them. The same content is not said again (`Refusals.fresh`). */
function tell(all = false) {
  const fresh = all ? refused.named : refused.fresh(); const text = refusalNotice(fresh); if (!text) return;
  const { coll, id } = fresh[0]; noticeKey = `${coll}/${id}`;
  // The hint goes only when the step was taken. A sheet that asks "Eingaben verwerfen?" first opened nothing: the hint stays
  // for a second try and gets its time anew (the same content is never said again, so nothing else would bring it back).
  const n = offer(text, 'Ansehen', () => { if (look(coll, id)) dropNotice(n); else renewNotice(n); }); noticeId = n;
}
/** The pause before the next try by itself; `wake` does the same at once. */
function later(fn: () => void) {
  if (retry) clearTimeout(retry);
  retryFn = fn; retry = setTimeout(() => { retry = null; retryFn = null; fn(); }, retryDelay(tries)); tries += 1;
}
/**
 * The session ended somewhere else or ran out (401). What was changed here stays in the store and in the record of the sync, and
 * goes to the account with the next sign-in (`open`). The sync stops here and now, not a moment later through src/lib/cloud.ts:
 * a round that is already on its way (fetch, then send) would otherwise set the state to "speichert" after it was set to "aus",
 * and it stayed there.
 */
function ended() { c.signedOut(); stop(); }
/** The opened workshop is gone for this account (deleted, removed, left): its pictures leave the service worker's store too (public/sw.js). */
const dropPictures = () => { void clearFileCache(userId || undefined); };

/**
 * The role an answer of the server names for the open workshop. It goes into the list of workshops too: the surface reads the
 * role there (src/ui/Bereich.tsx `offeneWerkstatt`: the reader guard of the store, the chip, the workshop sheet), and the list
 * only came anew with the live event "members". After a missed event (laptop asleep, phone in the background) a reader who was
 * made editor stayed locked out, and an editor who was made reader saw no "Nur lesen", until the page was loaded anew.
 * Answers whether anything changed.
 */
function takeRole(role: Role): boolean {
  const workshops = withRole(live.workshops, wid, role);
  if (live.role === role && workshops === live.workshops) return false;
  setLive({ role, workshops }); return true;
}
// The members and the list of workshops (names, roles, how many members) are asked for anew when something says they may be
// old: the live channel came back, the tab was away for a while, the server refused a change for the role. Never in a storm:
// what asks by itself (`force` not set) keeps a distance to the last question, whoever asked it.
const LIST_GAP = 20_000, AWAY = 30_000;
let listAt = 0, hiddenAt = 0, listAsked = 0, listShown = 0;
function refreshList(force = false) {
  if (!armed || !wid || c.leaving()) return;
  if (!force && Date.now() - listAt < LIST_GAP) return;
  void loadMembers();
}

const forbidden = (e: unknown) => (e as { status?: number; kind?: string } | null)?.status === 403 && (e as { kind?: string }).kind === 'forbidden';
async function pushOnce(g: number) { try { await sendOnce(g); } finally { if (g === gen) publish(); } }
async function sendOnce(g: number) {
  const pending = diff();
  const ops = refused.eligible(pending);
  publish(pending.length); // an entry that was changed or taken has left the list of the refused
  if (!pending.length) {
    if (['speichert', 'fehler'].includes(c.getSync().status)) c.setSync({ status: 'bereit', error: undefined });
    tries = 0;
    return;
  }
  // While refused entries wait, the state goes on saying so. (It was emptied with every round and filled again, and the hint
  // came anew each time: every 0.7 s after a change, over whatever hint was up, a "Rückgängig" included.)
  if (ops.length) c.setSync(refused.size ? { status: 'fehler', error: refused.message } : { status: 'speichert', error: undefined });
  try {
    let newRev = rev, sent = false;
    // A reader's own settings go alone: the server may take them (they are the member's, not the workshop's) while it refuses
    // everything else of a reader, and an older server refuses them too. Alone, its answer says which of the two it was.
    const sk = own(); const alone = live.role === 'reader' && ops.length > 1 ? ops.filter((o) => o.key === sk) : [];
    for (const group of alone.length ? [alone, ops.filter((o) => o.key !== sk)] : [ops]) for (const part of batches(group)) {
      while (part.length) {
        let r: { rev: number; kept?: boolean };
        try {
          r = await c.call(`${base()}/ops`, { json: { client: clientId, ops: part.map(o => {
            const j = o.key.indexOf('/');
            return { coll: o.key.slice(0, j), id: o.key.slice(j + 1), value: o.value };
          }) } });
        } catch (e) {
          if (g !== gen) return;
          // The own settings and nothing else, refused for the role: they stay as they are in this browser, quietly. Nothing is
          // loaded anew (that set them back to the defaults), nothing is asked again while this workshop is open.
          if (forbidden(e) && part.length === 1 && part[0].key === sk) { shut = true; saveMeta(); if (live.role !== 'reader') void loadMembers(); break; }
          // Only repeat the strictly smaller batch. A general error must never acknowledge any entry.
          if (!refused.refuse(part, e)) throw e;
          continue;
        }
        if (g !== gen) return;
        for (const o of part) {
          if (o.value === null) { synced.delete(o.key); lastObj.delete(o.key); }
          else { synced.set(o.key, o.text!); lastObj.set(o.key, o.value); }
        }
        sent = true;
        // kept: the server held on to a booked print instead of our older copy - load it
        const gap = r.rev !== newRev + 1 || !!r.kept;
        newRev = r.rev;
        if (gap) { await pull(g, true); if (g !== gen) return; }
        else rev = newRev;
        saveMeta();
        break;
      }
    }
    tries = 0; revive(g);
    const error = refused.message;
    if (error) {
      saveMeta();
      tell(); // once per refused content, and under a hint with "Rückgängig", never over it
      c.setSync({ status: 'fehler', error });
      return;
    }
    c.setSync({ status: 'bereit', ...(sent || !c.getSync().lastSyncAt ? { lastSyncAt: new Date().toISOString() } : {}), error: undefined, local: undefined, remote: undefined });
  } catch (e) {
    if (g !== gen) return;
    const err = e as Error & { kind?: string; status?: number };
    if (err.status === 401) { ended(); return; }
    // (the role this browser went by was old: `reload` takes the one the server names, then the members and the list come anew)
    if (forbidden(err)) { toast('Du hast in dieser Werkstatt nur Lesezugriff. Die Änderung wurde nicht gespeichert.'); await reload(g); if (g === gen) refreshList(true); return; }
    if (err.status === 404) { if (c.leaving()) return; toast('Diese Werkstatt gibt es für dich nicht mehr.'); dropPictures(); void start(userId); return; }
    if (err.status === 400 || err.status === 413) { c.setSync({ status: 'fehler', error: connectionSentence(err) }); return; } // ein Eintrag wird abgelehnt: nicht in Dauerschleife wiederholen
    c.setSync({ status: 'fehler', error: retrySentence(err, true) });
    later(() => { if (g === gen) void pull(g, true).then(() => { if (g === gen) void push(); }); }); // nach einer Pause zuerst holen, was inzwischen geschah
  }
}
/** Immer nur ein Speichervorgang; was währenddessen dazukommt, folgt direkt danach. */
function push(): Promise<void> {
  if (pushing) { again = true; return pushing; }
  const g = gen;
  const active = (async () => { do { again = false; await pushOnce(g); } while (again && g === gen && (c.getSync().status !== 'fehler' || c.getSync().error === refused.message)); })().finally(() => { if (pushing === active) pushing = null; });
  pushing = active;
  return active;
}
/** Fremde Änderungen seit dem bekannten Stand holen. Einträge mit eigener, noch nicht gesendeter Änderung bleiben unberührt. */
async function pull(g: number, quiet = false) {
  try {
    const r = await c.call<ItemsAnswer>(`${base()}/items?since=${rev}`);
    if (g !== gen) return;
    if (takeRole(r.role)) refreshList(true); // the role changed and the event about it was missed: the members are old as well
    if (r.items.length) {
      const pending = new Set(diff(true).map((o) => o.key)); const cur = items(); let changed = false;
      for (const it of r.items) { const k = `${it.coll}/${it.id}`; if (pending.has(k)) { if (!settled(k, cur.get(k), it.value)) continue; pending.delete(k); } changed = true; if (it.value === null) cur.delete(k); else cur.set(k, it.value); }
      if (changed) apply(cur, pending);
    }
    rev = Math.max(rev, r.rev); saveMeta(); revive(g);
    if (!quiet && c.getSync().status === 'fehler' && !diff().length) c.setSync({ status: 'bereit', error: undefined });
  } catch (e) { if (g !== gen) return; const err = e as { status?: number }; if (err.status === 401) ended(); else if (err.status === 404) { dropPictures(); void start(userId); } }
}
/** Alles neu vom Server (z. B. nach einer abgelehnten Änderung). */
async function reload(g: number) {
  try {
    const r = await c.call<ItemsAnswer>(`${base()}/items?since=0`); if (g !== gen) return;
    // The own settings are the member's, not the workshop's: what the server refused were entries of the workshop. Settings
    // changed here stay and wait to be sent on their own; without a copy on the server the ones of this browser stay as well
    // (the state from the server alone has none, and the store would fill in the defaults: light or dark, name and place were gone).
    const remote = fromAnswer(r); const sk = own(); const mine = items().get(sk); const theirs = remote.get(sk);
    const keep = new Set<string>();
    if (mine !== undefined && (theirs === undefined || synced.get(sk) !== JSON.stringify(mine))) { remote.set(sk, mine); keep.add(sk); }
    refused.clear(); synced.clear(); apply(remote, keep);
    if (keep.has(sk) && theirs !== undefined) synced.set(sk, '\u0000'); // there is a copy on the server, and it differs
    rev = r.rev; saveMeta(); takeRole(r.role); c.setSync({ status: 'bereit', error: undefined });
    if (diff().length) { if (pushing) again = true; else void push(); } // the settings that stayed: sent alone now
  }
  catch { c.setSync({ status: 'fehler', error: 'Der Stand konnte nicht neu geladen werden.' }); }
}

/** The live channel. A channel the server answered with an error is given up by the browser for good: `revive` opens it again. */
function listen(g: number) {
  if (es) es.close();
  es = new EventSource(`/api${base()}/events`);
  // (also after every gap in the channel: events were missed meanwhile, "members" among them, so the list is asked for as well)
  es.onopen = () => { setLive({ online: true }); if (g === gen) void pull(g, true).then(() => { if (g !== gen) return; refreshList(); if (diff().length) void push(); }); };
  es.onerror = () => setLive({ online: false });
  es.onmessage = (m) => {
    if (g !== gen) return; let d: { rev?: number; client?: string; members?: boolean; gone?: boolean; removed?: number; printers?: boolean } = {}; try { d = JSON.parse(m.data); } catch { return; }
    if (d.gone || d.removed === userId) { if (c.leaving()) return; toast(d.gone ? 'Diese Werkstatt wurde gelöscht.' : 'Du bist nicht mehr Mitglied dieser Werkstatt.'); dropPictures(); void start(userId); return; }
    if (d.members) void loadMembers();
    if (d.printers) void loadBambu(wid);
    if (d.rev && d.rev > rev && d.client !== clientId) { if (pullTimer) clearTimeout(pullTimer); pullTimer = setTimeout(() => { pullTimer = null; if (g === gen && !pushing) void pull(g); else if (g === gen) again = true; }, 150); }
  };
}
const revive = (g: number) => { if (armed && g === gen && es && es.readyState === 2) listen(g); };
/**
 * Back in the network, or back in the tab: do at once what would otherwise wait for a timer (up to half a minute).
 * A pause before the next try ends now; otherwise, if something waits or went wrong, fetch first what happened meanwhile, then send.
 */
function wake() {
  if (!userId || c.leaving()) return;
  if (retry && retryFn) { const fn = retryFn; clearTimeout(retry); retry = null; retryFn = null; tries = 0; fn(); return; }
  if (!armed || pushing || c.getSync().status === 'konflikt') return;
  const g = gen;
  if (es && es.readyState === 2) { listen(g); return; } // its `onopen` fetches and sends
  if (c.getSync().status === 'fehler' || (!timer && diff().length)) void pull(g, true).then(() => { if (g === gen) void push(); });
}
const onOnline = () => wake();
// Back in the tab after a while: a channel that looks open may have slept through an event (a frozen tab, a phone in the pocket).
const onVisible = () => {
  if (document.visibilityState !== 'visible') { hiddenAt ||= Date.now(); return; }
  const away = hiddenAt ? Date.now() - hiddenAt : 0; hiddenAt = 0;
  wake();
  if (away >= AWAY) refreshList();
};
let listening = false;
function listenWake(on: boolean) {
  if (on === listening || typeof window === 'undefined' || typeof document === 'undefined') return; listening = on;
  if (on) { window.addEventListener('online', onOnline); document.addEventListener('visibilitychange', onVisible); }
  else { window.removeEventListener('online', onOnline); document.removeEventListener('visibilitychange', onVisible); }
}

function arm(g: number) {
  armed = true;
  if (!unsub) {
    let refs = COLLS.map((k) => (useStore.getState() as unknown as Record<string, unknown>)[k]).concat(useStore.getState().settings);
    unsub = useStore.subscribe(() => {
      if (applying) return;
      const s = useStore.getState() as unknown as Record<string, unknown>; const now = COLLS.map((k) => s[k]).concat(s.settings);
      if (now.every((x, i) => x === refs[i])) return; refs = now;
      if (!armed || c.getSync().status === 'konflikt') return;
      if (timer) clearTimeout(timer); timer = setTimeout(() => { timer = null; void push(); }, 700);
    });
  }
  listen(g);
  // Die Baustelle zeigt eingebettete Fotos unverändert. Kein automatischer Dateiumzug.
  if (allowPhotoMove(location.hostname)) planMove(g, 25_000 + Math.random() * 15_000);
}

// ---- Umzug alter eingebetteter Fotos: aus den Bilddaten im Eintrag wird eine Datei auf dem Server ----
// Leise, einzeln und langsam, nur in Ruhe (verbunden, alles gesendet). Jeder Fehler beendet den Umzug bis zum nächsten Start;
// das eingebettete Bild bleibt dann, wie es ist. Das Inselbild (`island.photoDataUrl`) zieht nicht um: Es soll auch ohne Verbindung da sein.
const MAX_UPLOAD = 25 * 1024 * 1024;
const moveSkip = new Set<string>(); // Bilder, die in dieser Sitzung nicht umziehen (unlesbar, zu groß, vom Server nicht als Bild erkannt)
function planMove(g: number, ms: number, moved = 0, waits = 0) {
  if (moveTimer) clearTimeout(moveTimer);
  moveTimer = setTimeout(() => { moveTimer = null; void moveNext(g, moved, waits); }, ms);
}
function embeddedPhoto() {
  for (const p of useStore.getState().projects) for (const f of p.files ?? []) if (typeof f.dataUrl === 'string' && f.dataUrl.startsWith('data:image/') && !moveSkip.has(`${p.id}/${f.id}`)) return { pid: p.id, fid: f.id, name: f.name, data: f.dataUrl };
  return null;
}
function dataToBlob(data: string): Blob | null {
  const m = /^data:(image\/(?:jpeg|png|webp|gif|avif));base64,([A-Za-z0-9+/=]+)$/.exec(data); if (!m) return null;
  try { const bin = atob(m[2]); const bytes = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i); return new Blob([bytes], { type: m[1] }); } catch { return null; }
}
async function moveNext(g: number, moved: number, waits: number) {
  if (g !== gen || isDemo || !armed || !wid || !live.role || live.role === 'reader') return;
  const done = () => { if (moved > 0) toast(moved === 1 ? '1 Foto als Datei gespeichert' : `${moved} Fotos als Dateien gespeichert`); };
  const next = embeddedPhoto(); if (!next) { done(); return; }
  if (!live.online || pushing || timer || c.getSync().status !== 'bereit' || diff().length) { if (waits < 40) planMove(g, 30_000, moved, waits + 1); else done(); return; }
  const key = `${next.pid}/${next.fid}`; const blob = dataToBlob(next.data);
  if (!blob || blob.size > MAX_UPLOAD) { moveSkip.add(key); planMove(g, 500, moved); return; }
  try {
    const up = await uploadFile(blob, next.name || 'Foto');
    if (g !== gen) return; // Werkstatt gewechselt: die Datei bleibt ohne Verweis und wird vom Server aufgeräumt
    if (!up) return;
    if (!up.image) moveSkip.add(key);
    else {
      // erst ersetzen, wenn die Datei wirklich lesbar auf dem Server liegt: danach gibt es das Bild nur noch dort
      const back = await fetch(up.url, { credentials: 'same-origin' }); const got = back.ok ? await back.blob() : null;
      if (g !== gen) return;
      if (!got || got.size !== blob.size) throw new Error('Die Datei ist nicht lesbar.');
      useStore.getState().moveFilePicture(next.pid, next.fid, next.data, up.url, up.size);
      if (useStore.getState().projects.some((p) => p.id === next.pid && p.files.some((f) => f.id === next.fid && f.dataUrl === up.url))) moved += 1;
    }
  } catch { done(); return; } // voller Speicher, keine Verbindung, abgelehnt: aufhören, beim nächsten Start weiter
  planMove(g, 4_000, moved);
}

/** Eine Werkstatt öffnen: vollständig laden, mit der lokalen Kopie abgleichen, Live-Kanal starten. */
async function open(id: number, g: number) {
  if (es) { es.close(); es = null; } armed = false; pendingRemote = null; refused.clear(); synced.clear(); lastObj = new Map(); shut = false;
  wid = id; c.setPlace(null); setLive({ activeId: id, members: [], invites: [], online: false, rejected: [] }); void loadBambu(id);
  try { localStorage.setItem(activeKey(userId), String(id)); } catch { /* ignore */ }
  c.setSync({ status: 'lädt', error: undefined, local: undefined, remote: undefined });
  let r: ItemsAnswer;
  try { r = await c.call<ItemsAnswer>(`${base()}/items?since=0`); }
  catch (e) {
    if (g !== gen) return; const err = e as Error & { status?: number };
    if (err.status === 401) { ended(); return; }
    publish(); c.setSync({ status: 'fehler', error: retrySentence(err, live.waiting > 0) });
    later(() => { if (g === gen) void open(id, g); }); return;
  }
  if (g !== gen) return;
  tries = 0; rev = r.rev; c.setPlace({ userId, wid: id }); takeRole(r.role); void loadMembers();
  const remote = fromAnswer(r); const local = items(); const meta = readMeta(); const ws = live.workshops.find((w) => w.id === id);
  if (meta && meta.userId === userId && meta.wid === id) {
    // bekannte Werkstatt auf diesem Gerät: was hier seit dem letzten Abgleich geändert wurde (auch ohne Verbindung), bleibt und wird gesendet
    const mine = new Set<string>();
    for (const [k, v] of local) if (meta.hashes[k] !== c.hash(JSON.stringify(v)) && !settled(k, v, remote.get(k))) mine.add(k);
    for (const k of Object.keys(meta.hashes)) if (!local.has(k)) mine.add(k);
    // own settings the server never got (see the end of `open`): they stay and are sent, by a reader too (a server that takes
    // nothing from readers refuses them, and they then stay in this browser quietly: `shut` in `sendOnce`)
    const sk = `settings/u${userId}`; const lost = !remote.has(sk) && local.has(sk);
    if (lost) mine.add(sk);
    const merged: Values = new Map(remote);
    for (const k of mine) { if (local.has(k)) merged.set(k, local.get(k)); else merged.delete(k); }
    if (lost) merged.set(sk, local.get(sk));
    apply(merged, mine);
    for (const k of mine) { if (local.has(k)) { if (remote.has(k)) synced.set(k, '\u0000'); else synced.delete(k); } else if (remote.has(k)) synced.set(k, '\u0000'); }
    arm(g); c.setSync({ status: 'bereit', lastSyncAt: new Date().toISOString() });
    // The record first, then the push. The store already holds what others changed (`apply` wrote it to the browser); with the
    // old record a tab closed before the first answer counted all of that as own changes at the next start, sent this device's
    // older copy over newer ones and brought back what others had deleted. What is `mine` stays so in the record: it carries
    // '\u0000' or no checksum.
    saveMeta();
    if (diff().length) void push();
    publish(); // what was changed here without the account (no network, session ended) is known from the first moment
    return;
  }
  // Liegt hier die Kopie einer ANDEREN Werkstatt (oder eines anderen Kontos), gehört der lokale Stand nicht in diese Werkstatt:
  // er wird nie hineingeschrieben, sondern durch den Stand vom Server ersetzt. Nur ohne jede Vorgeschichte gilt er als eigener Stand.
  const foreign = !!meta;
  if (foreign && meta!.userId !== userId && c.hasData(c.snapshot())) c.backupLocal('Kontowechsel');
  const localHas = !foreign && c.hasData(c.snapshot()); const remoteHas = hasContent(remote);
  if (ws?.personal && localHas && remoteHas) {
    const same = remote.size === local.size && [...remote].every(([k, v]) => local.has(k) && JSON.stringify(local.get(k)) === JSON.stringify(v));
    if (!same) { pendingRemote = remote; c.setSync({ status: 'konflikt', error: 'In deinem Konto und in diesem Browser liegen unterschiedliche Stände.', local: count(local), remote: count(remote) }); publish(); return; }
  }
  // (not over the account sheet: right after the sign-in it says the same in its "Geschafft" view, and the hint lay on its links)
  if (ws?.personal && localHas && !remoteHas) { arm(g); await push(); if (g === gen && c.getSync().status === 'bereit' && useStore.getState().ui.sheet?.kind !== 'konto') toast('Deine Werkstatt ist jetzt in deinem Konto gespeichert'); return; }
  if (localHas && !ws?.personal) c.backupLocal('Werkstatt gewechselt');
  const sk = `settings/u${userId}`; const carried = !remote.has(sk);
  if (carried) remote.set(sk, useStore.getState().settings); // eigene Einstellungen in eine neue Werkstatt mitnehmen
  apply(remote); if (carried) synced.delete(sk); // not on the server yet: the push below sends them (a reader's too, see above)
  arm(g); saveMeta();
  c.setSync({ status: 'bereit', lastSyncAt: new Date().toISOString() });
  if (diff().length) void push(); else publish();
}

export async function loadWorkshops() {
  const n = ++listAsked; const r = await c.call<{ workshops: Workshop[] }>('/workshops');
  // an answer that was asked for before one already shown is older than what stands there (two questions can overtake each other)
  if (n > listShown) { listShown = n; setLive({ workshops: r.workshops }); }
  return r.workshops;
}
export async function loadMembers() {
  if (!wid) return; const id = wid; listAt = Date.now();
  try {
    const r = await c.call<{ members: Member[]; invites: { email: string; role: Role }[]; role: Role }>(`/workshops/${id}/members`);
    if (id !== wid) return; // another workshop was opened meanwhile (or the sync stopped): these are not its members
    // the role into the list at once: the list itself comes with a second question, and that one may fail
    setLive({ members: r.members, invites: r.invites, role: r.role, workshops: withRole(live.workshops, id, r.role) });
    void loadWorkshops().catch(() => { listAt = 0; });
  } catch { listAt = 0; /* beim nächsten Mal: the next occasion asks again without waiting */ }
}

/** Nach der Anmeldung. */
export async function start(uid: number) {
  if (c.leaving()) return; // the account is being deleted
  stop(true); const g = ++gen; userId = uid; setLive({ on: true }); listenWake(true);
  c.setSync({ status: 'lädt', error: undefined });
  let list: Workshop[];
  try { list = await loadWorkshops(); }
  catch (e) {
    if (g !== gen) return; const err = e as Error & { status?: number }; if (err.status === 401) { ended(); return; }
    publish(); c.setSync({ status: 'fehler', error: retrySentence(err, live.waiting > 0) });
    later(() => { if (g === gen) void start(uid); }); return;
  }
  if (g !== gen) return;
  tries = 0;
  // eine offene Einladung (Link aus der Mail) zuerst annehmen
  const token = (() => { try { return sessionStorage.getItem(INVITE_KEY); } catch { return null; } })();
  let want = Number((() => { try { return localStorage.getItem(activeKey(uid)); } catch { return null; } })()) || 0;
  if (token) {
    try { sessionStorage.removeItem(INVITE_KEY); } catch { /* ignore */ }
    try { const r = await c.call<{ id: number }>('/invites/accept', { json: { token } }); want = r.id; list = await loadWorkshops(); toast('Einladung angenommen.'); }
    catch (e) { toast((e as Error).message || 'Die Einladung konnte nicht angenommen werden.'); }
    if (g !== gen) return;
  }
  const target = list.find((w) => w.id === want) ?? list.find((w) => w.personal) ?? list[0];
  if (!target) { c.setSync({ status: 'fehler', error: 'Keine Werkstatt gefunden.' }); return; }
  await open(target.id, g);
}
export function stop(keepUser = false) {
  // Counted before anything is let go: what waits here stays true in the live state after the sync has stopped (a session that
  // ended, a sign-out with the network gone). A start for the same account (`keepUser`) counts anew once it has loaded.
  const waiting = keepUser ? live.waiting : waitingOnDevice();
  gen += 1; if (es) { es.close(); es = null; } if (unsub) { unsub(); unsub = null; }
  for (const t of [timer, retry, pullTimer, moveTimer]) if (t) clearTimeout(t); timer = retry = pullTimer = moveTimer = null; retryFn = null;
  if (!keepUser) tries = 0; // a new try of `start` comes through here as well: its pauses go on growing
  if (noticeId) { dropNotice(noticeId); noticeId = 0; }
  pushing = null; armed = false; again = false; pendingRemote = null; refused.clear(); synced.clear(); lastObj = new Map(); shut = false; wid = 0; rev = 0; c.setPlace(null); if (!keepUser) userId = 0;
  setLive({ on: false, workshops: [], activeId: null, role: null, members: [], invites: [], online: false, rejected: [], waiting }); void loadBambu(null);
  if (!keepUser) {
    listenWake(false);
    // Whoever stopped the sync may take the copy off this device right after (sign-out from a workshop of others, src/lib/cloud.ts
    // `clearDeviceCopy`): then nothing waits here any more. Looked at once more when that is done.
    setTimeout(() => { if (!live.on && !armed) { const now = waitingOnDevice(); if (now !== live.waiting) setLive({ waiting: now }); } }, 0);
  }
}
export function hasUnsavedChanges() { return !armed || !!timer || !!pushing || diff().length > 0; }
/** Ungespeichertes jetzt senden (vor Abmelden oder Werkstattwechsel). */
export async function flush() { if (!armed || c.getSync().status === 'konflikt') return; if (timer) { clearTimeout(timer); timer = null; } await push(); }
export async function syncNow() { if (!userId) return; if (!armed && c.getSync().status !== 'konflikt') { tries = 0; await start(userId); return; } const g = gen; refused.retry(); shut = false; if (retry) { clearTimeout(retry); retry = null; retryFn = null; } tries = 0; await flush(); if (g === gen && !pushing) await pull(g); }
/** Konflikt beim ersten Abgleich: den Stand dieses Browsers behalten (ersetzt den Stand im Konto). */
export async function keepLocal() {
  if (!pendingRemote) return; const g = gen; const remote = pendingRemote; pendingRemote = null;
  refused.clear(); synced.clear(); for (const k of remote.keys()) synced.set(k, '\u0000'); lastObj = new Map();
  arm(g); await push();
}
/** Konflikt beim ersten Abgleich: den Stand aus dem Konto übernehmen (der Stand des Browsers wird vorher gesichert). */
export function takeRemote() {
  if (!pendingRemote) return; const g = gen; const remote = pendingRemote; pendingRemote = null;
  // an account without settings of this member (as in `open`): the ones of this browser stay instead of the defaults, and are sent
  const sk = own(); const carried = !remote.has(sk); if (carried) remote.set(sk, useStore.getState().settings);
  c.backupLocal('Stand aus dem Konto übernommen', { userId, wid }); refused.clear(); synced.clear(); apply(remote); if (carried) synced.delete(sk); arm(g); saveMeta();
  c.setSync({ status: 'bereit', lastSyncAt: new Date().toISOString(), error: undefined, local: undefined, remote: undefined });
  toast('Stand aus dem Konto übernommen. Der vorige Stand dieses Browsers ist gesichert.');
  if (diff().length) void push(); else publish();
}

// ---- Werkstätten und Mitglieder ----
export async function switchWorkshop(id: number) {
  if (id === wid || !userId) return;
  await flush();
  if (hasUnsavedChanges()) {
    // only refused entries hold the workshop open: the connection is fine, so name them (again) with the way to the first
    if (refused.size && !pushing && !timer && diff().length === refused.size) tell(true);
    else toast('Es gibt noch ungespeicherte Änderungen. Bitte zuerst die Verbindung prüfen.');
    return;
  }
  const g = ++gen; if (unsub) { unsub(); unsub = null; }
  await open(id, g); const w = live.workshops.find((x) => x.id === id); if (w && g === gen) toast(`Werkstatt: ${w.name}`);
}
export async function createWorkshop(name: string) { const r = await c.call<{ id: number }>('/workshops', { json: { name } }); await loadWorkshops(); await switchWorkshop(r.id); }
export async function renameWorkshop(name: string) { await c.call(`${base()}/rename`, { json: { name } }); await loadWorkshops(); }
export async function deleteWorkshop() { await c.call(`${base()}/delete`, { json: {} }); dropPictures(); await start(userId); }
export async function invite(email: string, role: Role) { await c.call(`${base()}/invites`, { json: { email, role } }); await loadMembers(); }
export async function revokeInvite(email: string) { await c.call(`${base()}/invites/revoke`, { json: { email } }); await loadMembers(); }
export async function setRole(memberId: number, role: Role) { await c.call(`${base()}/members/${memberId}`, { json: { role } }); await loadMembers(); }
export async function removeMember(memberId: number) { await c.call(`${base()}/members/${memberId}/remove`, { json: {} }); if (memberId === userId) { dropPictures(); await start(userId); } else await loadMembers(); }
/** Link aus der Einladungs-Mail merken; angenommen wird, sobald jemand angemeldet ist. */
export function rememberInvite(token: string) { try { sessionStorage.setItem(INVITE_KEY, token); } catch { /* ignore */ } if (userId) void start(userId); }
export const hasPendingInvite = () => { try { return !!sessionStorage.getItem(INVITE_KEY); } catch { return false; } };

/** Datei in die geöffnete Werkstatt hochladen. `null`, wenn gerade keine Werkstatt mit Schreibrecht verbunden ist. */
export async function uploadFile(file: Blob, name: string): Promise<{ url: string; size: number; image: boolean } | null> {
  if (!live.on || !wid || live.role === 'reader') return null;
  const r = await fetch(`/api/workshops/${wid}/files`, { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/octet-stream', 'X-File-Name': encodeURIComponent(name) }, body: file });
  const j = await r.json().catch(() => null) as { ok?: boolean; url?: string; size?: number; image?: boolean; error?: string } | null;
  if (!r.ok || !j?.ok || !j.url) throw new Error(j?.error ?? 'Die Datei konnte nicht hochgeladen werden.');
  return { url: j.url, size: j.size ?? file.size, image: !!j.image };
}
