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
import { batches, Refusals, type Op } from './syncBatch';
import { isDemo } from './workspace';
import { clearFileCache } from './pwa';
import { allowPhotoMove } from './staging';

const COLLS = ['projects', 'devices', 'spools', 'tasks', 'prints', 'reports', 'appointments', 'shopping', 'energy'] as const;
export type Role = 'owner' | 'editor' | 'reader';
export const ROLE_LABEL: Record<Role, string> = { owner: 'Eigentümer', editor: 'Bearbeiter', reader: 'Leser' };
export interface Workshop { id: number; name: string; personal: boolean; role: Role; members: number }
export interface Member { id: number; email: string; name?: string | null; avatar?: string | null; role: Role }
export interface LiveState { on: boolean; workshops: Workshop[]; activeId: number | null; role: Role | null; members: Member[]; invites: { email: string; role: Role }[]; online: boolean }

let live: LiveState = { on: false, workshops: [], activeId: null, role: null, members: [], invites: [], online: false };
setLeseRolle(() => live.role === 'reader');
const subs = new Set<() => void>();
const setLive = (p: Partial<LiveState>) => { live = { ...live, ...p }; subs.forEach((l) => l()); };
export function useLive(): LiveState { return useSyncExternalStore((l) => { subs.add(l); return () => subs.delete(l); }, () => live); }

type Item = { coll: string; id: string; rev: number; value: Record<string, unknown> | null };
type ItemsAnswer = { rev: number; role: Role; items: Item[] };
type Values = Map<string, unknown>;
const META_KEY = '3druckwerkbank:live';
const INVITE_KEY = '3druckwerkbank:einladung';
interface Meta { userId: number; wid: number; rev: number; hashes: Record<string, string> }
const readMeta = (): Meta | null => { try { return JSON.parse(localStorage.getItem(META_KEY) ?? 'null'); } catch { return null; } };
const activeKey = (uid: number) => `3druckwerkbank:werkstatt:${uid}`;
const clientId = Math.random().toString(36).slice(2, 12);

let userId = 0, wid = 0, rev = 0, gen = 0;
let es: EventSource | null = null;
let unsub: (() => void) | null = null;
let timer: ReturnType<typeof setTimeout> | null = null, retry: ReturnType<typeof setTimeout> | null = null, pullTimer: ReturnType<typeof setTimeout> | null = null, moveTimer: ReturnType<typeof setTimeout> | null = null;
let pushing: Promise<void> | null = null, again = false, applying = false, armed = false;
const synced = new Map<string, string>();   // Eintrag -> zuletzt abgeglichener Inhalt (als Text), so wie er lokal aussieht
let lastObj = new Map<string, unknown>();    // Eintrag -> Objekt, das zuletzt geprüft wurde (erspart das Vergleichen unveränderter Einträge)
let pendingRemote: Values | null = null;     // Stand aus dem Konto, solange der Nutzer beim ersten Abgleich noch nicht gewählt hat

/** Alle Einträge des Stores als flache Liste: „liste/kennung“ -> Eintrag; die Einstellungen als eigener Eintrag je Mitglied. */
function items(): Values {
  const s = useStore.getState() as unknown as Record<string, unknown>; const m: Values = new Map();
  for (const coll of COLLS) for (const it of (s[coll] as { id: string }[] | undefined) ?? []) m.set(`${coll}/${it.id}`, it);
  m.set(`settings/u${userId}`, s.settings); return m;
}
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
function diff(): Op[] {
  const cur = items(); const ops: Op[] = [];
  for (const [k, v] of cur) { if (lastObj.get(k) === v && synced.has(k)) continue; const text = JSON.stringify(v); if (synced.get(k) !== text) ops.push({ key: k, value: v, text }); else lastObj.set(k, v); }
  for (const k of synced.keys()) if (!cur.has(k)) ops.push({ key: k, value: null });
  return ops;
}
function saveMeta() {
  // the store itself could not be written (storage full): without this record the next start takes the safe way (ask, or take the server's state)
  // instead of sending the old stored copy as own changes and deletions
  if (storeWriteFailed) { try { localStorage.removeItem(META_KEY); } catch { /* ignore */ } return; }
  const hashes: Record<string, string> = {}; for (const [k, v] of synced) hashes[k] = c.hash(v);
  try { localStorage.setItem(META_KEY, JSON.stringify({ userId, wid, rev, hashes } satisfies Meta)); } catch { /* voll: beim nächsten Start wird vollständig verglichen */ }
}
/**
 * Ein Druck, der im Konto schon gebucht ist, während er hier noch läuft: Dieser Browser hat das Buchen verpasst (zu, ohne Verbindung) und
 * seinen alten Stand nur selbst berührt (`tickPrints` setzt „Zeit abgelaufen“). Der alte Stand darf den gebuchten nicht ersetzen,
 * sonst läuft der Druck wieder, lässt sich ein zweites Mal buchen und zieht das Material doppelt ab.
 */
const settled = (k: string, local: unknown, remote: unknown) => k.startsWith('prints/') && !!(remote as { booked?: boolean } | null | undefined)?.booked && !(local as { booked?: boolean } | undefined)?.booked;
const base = () => `/workshops/${wid}`;
const toast = (t: string) => useStore.getState().toast(t);
/** The opened workshop is gone for this account (deleted, removed, left): its pictures leave the service worker's store too (public/sw.js). */
const dropPictures = () => { void clearFileCache(userId || undefined); };

async function pushOnce(g: number) {
  const pending = diff();
  const ops = refused.eligible(pending);
  if (!pending.length) {
    if (['speichert', 'fehler'].includes(c.getSync().status)) c.setSync({ status: 'bereit', error: undefined });
    return;
  }
  if (ops.length) c.setSync({ status: 'speichert', error: undefined });
  try {
    let newRev = rev;
    for (const part of batches(ops)) {
      while (part.length) {
        let r: { rev: number; kept?: boolean };
        try {
          r = await c.call(`${base()}/ops`, { json: { client: clientId, ops: part.map(o => {
            const j = o.key.indexOf('/');
            return { coll: o.key.slice(0, j), id: o.key.slice(j + 1), value: o.value };
          }) } });
        } catch (e) {
          if (g !== gen) return;
          // Only repeat the strictly smaller batch. A general error must never acknowledge any entry.
          if (!refused.refuse(part, e)) throw e;
          continue;
        }
        if (g !== gen) return;
        for (const o of part) {
          if (o.value === null) { synced.delete(o.key); lastObj.delete(o.key); }
          else { synced.set(o.key, o.text!); lastObj.set(o.key, o.value); }
        }
        // kept: the server held on to a booked print instead of our older copy - load it
        const gap = r.rev !== newRev + 1 || !!r.kept;
        newRev = r.rev;
        if (gap) { await pull(g, true); if (g !== gen) return; }
        else rev = newRev;
        saveMeta();
        break;
      }
    }
    const error = refused.message;
    if (error) {
      saveMeta();
      if (c.getSync().error !== error) toast(error);
      c.setSync({ status: 'fehler', error });
      return;
    }
    c.setSync({ status: 'bereit', lastSyncAt: new Date().toISOString(), error: undefined, local: undefined, remote: undefined });
  } catch (e) {
    if (g !== gen) return;
    const err = e as Error & { kind?: string; status?: number };
    if (err.status === 401) { c.signedOut(); return; }
    if (err.status === 403 && err.kind === 'forbidden') { toast('Du hast in dieser Werkstatt nur Lesezugriff. Die Änderung wurde nicht gespeichert.'); await reload(g); return; }
    if (err.status === 404) { if (c.leaving()) return; toast('Diese Werkstatt gibt es für dich nicht mehr.'); dropPictures(); void start(userId); return; }
    if (err.status === 400 || err.status === 413) { c.setSync({ status: 'fehler', error: err.message }); return; } // ein Eintrag wird abgelehnt: nicht in Dauerschleife wiederholen
    c.setSync({ status: 'fehler', error: `${err.message} Neuer Versuch folgt automatisch.` });
    if (retry) clearTimeout(retry); retry = setTimeout(() => { retry = null; if (g === gen) void pull(g, true).then(() => { if (g === gen) void push(); }); }, 15_000); // nach einer Pause zuerst holen, was inzwischen geschah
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
    if (live.role !== r.role) setLive({ role: r.role });
    if (r.items.length) {
      const pending = new Set(diff().map((o) => o.key)); const cur = items(); let changed = false;
      for (const it of r.items) { const k = `${it.coll}/${it.id}`; if (pending.has(k)) { if (!settled(k, cur.get(k), it.value)) continue; pending.delete(k); } changed = true; if (it.value === null) cur.delete(k); else cur.set(k, it.value); }
      if (changed) apply(cur, pending);
    }
    rev = Math.max(rev, r.rev); saveMeta();
    if (!quiet && c.getSync().status === 'fehler' && !diff().length) c.setSync({ status: 'bereit', error: undefined });
  } catch (e) { if (g !== gen) return; const err = e as { status?: number }; if (err.status === 401) c.signedOut(); else if (err.status === 404) { dropPictures(); void start(userId); } }
}
/** Alles neu vom Server (z. B. nach einer abgelehnten Änderung). */
async function reload(g: number) {
  try { const r = await c.call<ItemsAnswer>(`${base()}/items?since=0`); if (g !== gen) return; refused.clear(); synced.clear(); apply(fromAnswer(r)); rev = r.rev; saveMeta(); setLive({ role: r.role }); c.setSync({ status: 'bereit', error: undefined }); }
  catch { c.setSync({ status: 'fehler', error: 'Der Stand konnte nicht neu geladen werden.' }); }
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
  if (es) es.close();
  es = new EventSource(`/api${base()}/events`);
  es.onopen = () => { setLive({ online: true }); if (g === gen) void pull(g, true).then(() => { if (g === gen && diff().length) void push(); }); };
  es.onerror = () => setLive({ online: false });
  es.onmessage = (m) => {
    if (g !== gen) return; let d: { rev?: number; client?: string; members?: boolean; gone?: boolean; removed?: number; printers?: boolean } = {}; try { d = JSON.parse(m.data); } catch { return; }
    if (d.gone || d.removed === userId) { if (c.leaving()) return; toast(d.gone ? 'Diese Werkstatt wurde gelöscht.' : 'Du bist nicht mehr Mitglied dieser Werkstatt.'); dropPictures(); void start(userId); return; }
    if (d.members) void loadMembers();
    if (d.printers) void loadBambu(wid);
    if (d.rev && d.rev > rev && d.client !== clientId) { if (pullTimer) clearTimeout(pullTimer); pullTimer = setTimeout(() => { pullTimer = null; if (g === gen && !pushing) void pull(g); else if (g === gen) again = true; }, 150); }
  };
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
  if (es) { es.close(); es = null; } armed = false; pendingRemote = null; refused.clear(); synced.clear(); lastObj = new Map();
  wid = id; c.setPlace(null); setLive({ activeId: id, members: [], invites: [], online: false }); void loadBambu(id);
  try { localStorage.setItem(activeKey(userId), String(id)); } catch { /* ignore */ }
  c.setSync({ status: 'lädt', error: undefined, local: undefined, remote: undefined });
  let r: ItemsAnswer;
  try { r = await c.call<ItemsAnswer>(`${base()}/items?since=0`); }
  catch (e) {
    if (g !== gen) return; const err = e as Error & { status?: number };
    if (err.status === 401) { c.signedOut(); return; }
    c.setSync({ status: 'fehler', error: `${err.message} Neuer Versuch folgt automatisch.` });
    if (retry) clearTimeout(retry); retry = setTimeout(() => { retry = null; if (g === gen) void open(id, g); }, 15_000); return;
  }
  if (g !== gen) return;
  rev = r.rev; c.setPlace({ userId, wid: id }); setLive({ role: r.role }); void loadMembers();
  const remote = fromAnswer(r); const local = items(); const meta = readMeta(); const ws = live.workshops.find((w) => w.id === id);
  if (meta && meta.userId === userId && meta.wid === id) {
    // bekannte Werkstatt auf diesem Gerät: was hier seit dem letzten Abgleich geändert wurde (auch ohne Verbindung), bleibt und wird gesendet
    const mine = new Set<string>();
    for (const [k, v] of local) if (meta.hashes[k] !== c.hash(JSON.stringify(v)) && !settled(k, v, remote.get(k))) mine.add(k);
    for (const k of Object.keys(meta.hashes)) if (!local.has(k)) mine.add(k);
    // own settings the server never got (see the end of `open`): they stay, and are sent unless this member only reads (the server refuses a reader's ops)
    const sk = `settings/u${userId}`; const lost = !remote.has(sk) && local.has(sk);
    if (lost && r.role !== 'reader') mine.add(sk);
    const merged: Values = new Map(remote);
    for (const k of mine) { if (local.has(k)) merged.set(k, local.get(k)); else merged.delete(k); }
    if (lost) merged.set(sk, local.get(sk));
    apply(merged, mine);
    for (const k of mine) { if (local.has(k)) { if (remote.has(k)) synced.set(k, '\u0000'); else synced.delete(k); } else if (remote.has(k)) synced.set(k, '\u0000'); }
    arm(g); c.setSync({ status: 'bereit', lastSyncAt: new Date().toISOString() });
    if (diff().length) void push(); else saveMeta();
    return;
  }
  // Liegt hier die Kopie einer ANDEREN Werkstatt (oder eines anderen Kontos), gehört der lokale Stand nicht in diese Werkstatt:
  // er wird nie hineingeschrieben, sondern durch den Stand vom Server ersetzt. Nur ohne jede Vorgeschichte gilt er als eigener Stand.
  const foreign = !!meta;
  if (foreign && meta!.userId !== userId && c.hasData(c.snapshot())) c.backupLocal('Kontowechsel');
  const localHas = !foreign && c.hasData(c.snapshot()); const remoteHas = hasContent(remote);
  if (ws?.personal && localHas && remoteHas) {
    const same = remote.size === local.size && [...remote].every(([k, v]) => local.has(k) && JSON.stringify(local.get(k)) === JSON.stringify(v));
    if (!same) { pendingRemote = remote; c.setSync({ status: 'konflikt', error: 'In deinem Konto und in diesem Browser liegen unterschiedliche Stände.', local: count(local), remote: count(remote) }); return; }
  }
  if (ws?.personal && localHas && !remoteHas) { arm(g); await push(); if (g === gen && c.getSync().status === 'bereit') toast('Deine Werkstatt ist jetzt in deinem Konto gespeichert'); return; }
  if (localHas && !ws?.personal) c.backupLocal('Werkstatt gewechselt');
  const sk = `settings/u${userId}`; const carried = !remote.has(sk);
  if (carried) remote.set(sk, useStore.getState().settings); // eigene Einstellungen in eine neue Werkstatt mitnehmen
  apply(remote); if (carried && r.role !== 'reader') synced.delete(sk); // not on the server yet: the push below sends them
  arm(g); saveMeta();
  c.setSync({ status: 'bereit', lastSyncAt: new Date().toISOString() });
  if (diff().length) void push();
}

export async function loadWorkshops() { const r = await c.call<{ workshops: Workshop[] }>('/workshops'); setLive({ workshops: r.workshops }); return r.workshops; }
export async function loadMembers() { if (!wid) return; try { const r = await c.call<{ members: Member[]; invites: { email: string; role: Role }[]; role: Role }>(`${base()}/members`); setLive({ members: r.members, invites: r.invites, role: r.role }); void loadWorkshops().catch(() => undefined); } catch { /* beim nächsten Mal */ } }

/** Nach der Anmeldung. */
export async function start(uid: number) {
  if (c.leaving()) return; // the account is being deleted
  stop(true); const g = ++gen; userId = uid; setLive({ on: true });
  c.setSync({ status: 'lädt', error: undefined });
  let list: Workshop[];
  try { list = await loadWorkshops(); }
  catch (e) {
    if (g !== gen) return; const err = e as Error & { status?: number }; if (err.status === 401) { c.signedOut(); return; }
    c.setSync({ status: 'fehler', error: `${err.message} Neuer Versuch folgt automatisch.` });
    retry = setTimeout(() => { retry = null; if (g === gen) void start(uid); }, 15_000); return;
  }
  if (g !== gen) return;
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
  gen += 1; if (es) { es.close(); es = null; } if (unsub) { unsub(); unsub = null; }
  for (const t of [timer, retry, pullTimer, moveTimer]) if (t) clearTimeout(t); timer = retry = pullTimer = moveTimer = null;
  pushing = null; armed = false; again = false; pendingRemote = null; refused.clear(); synced.clear(); lastObj = new Map(); wid = 0; rev = 0; c.setPlace(null); if (!keepUser) userId = 0;
  setLive({ on: false, workshops: [], activeId: null, role: null, members: [], invites: [], online: false }); void loadBambu(null);
}
export function hasUnsavedChanges() { return !armed || !!timer || !!pushing || diff().length > 0; }
/** Ungespeichertes jetzt senden (vor Abmelden oder Werkstattwechsel). */
export async function flush() { if (!armed || c.getSync().status === 'konflikt') return; if (timer) { clearTimeout(timer); timer = null; } await push(); }
export async function syncNow() { if (!userId) return; if (!armed && c.getSync().status !== 'konflikt') { await start(userId); return; } const g = gen; refused.clear(); await flush(); if (g === gen && !pushing) await pull(g); }
/** Konflikt beim ersten Abgleich: den Stand dieses Browsers behalten (ersetzt den Stand im Konto). */
export async function keepLocal() {
  if (!pendingRemote) return; const g = gen; const remote = pendingRemote; pendingRemote = null;
  refused.clear(); synced.clear(); for (const k of remote.keys()) synced.set(k, '\u0000'); lastObj = new Map();
  arm(g); await push();
}
/** Konflikt beim ersten Abgleich: den Stand aus dem Konto übernehmen (der Stand des Browsers wird vorher gesichert). */
export function takeRemote() {
  if (!pendingRemote) return; const g = gen; const remote = pendingRemote; pendingRemote = null;
  c.backupLocal('Stand aus dem Konto übernommen', { userId, wid }); refused.clear(); synced.clear(); apply(remote); arm(g); saveMeta();
  c.setSync({ status: 'bereit', lastSyncAt: new Date().toISOString(), error: undefined, local: undefined, remote: undefined });
  toast('Stand aus dem Konto übernommen. Der vorige Stand dieses Browsers ist gesichert.');
}

// ---- Werkstätten und Mitglieder ----
export async function switchWorkshop(id: number) {
  if (id === wid || !userId) return;
  await flush();
  if (hasUnsavedChanges()) { toast('Es gibt noch ungespeicherte Änderungen. Bitte zuerst die Verbindung prüfen.'); return; }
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
