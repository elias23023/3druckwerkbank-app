/**
 * "Alles herunterladen": one ZIP with everything of a workshop, for its owner. It is the copy outside of the host.
 *   werkstatt.json          the entries, in the format of the app's own export (the settings are those of the owner)
 *   Übersicht.html          the projects with their pictures, to look at without the app (sicherungsseite.js)
 *   Bilder und Dateien/…    every stored file and every embedded picture, one folder per project, under readable names
 *   zuordnung.json          which stored file lies under which name: with it the app brings the files back (src/lib/sicherungZip.ts)
 * Two steps: POST checks and answers with an address that is good for a minute and once (so the page can show a refusal in its own
 * words), GET sends the archive while it is made. One at a time per account, two at a time on the server, five a day per account.
 * Everything in the entries was written by a member, not by the owner who saves: nothing in them may stop the archive or the server.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import { oneLine, asName } from './text.js';
import { zipWriter, packer, breather } from './zip.js';
import { overviewParts } from './sicherungsseite.js';
import { COLLECTIONS, IMAGE_DATA } from './workshops.js';
import { inTransaction } from './tx.js';

const PER_DAY = 5; const AT_ONCE = 2; const TICKET_MS = 60_000; const STALL_MS = 60_000; const MIN_PACE = 50_000; // bytes a second
const MAX_FILES = 60_000; // stored files and embedded pictures together (a plain ZIP holds 65 535 entries)
export const FOLDER = 'Bilder und Dateien';
const LISTS = COLLECTIONS.filter((c) => c !== 'settings');
/** How long reading the entries may take. It only reads and holds no lock, so longer than a writing transaction (TX_MS): a large workshop is 40 MB, ten entries at a time. */
export const SNAPSHOT_MS = 300_000;

export async function migrateBackup(q) {
  await q('CREATE TABLE IF NOT EXISTS backups (workshop_id INT UNSIGNED PRIMARY KEY, at DATETIME NOT NULL, bytes BIGINT UNSIGNED NOT NULL, files INT UNSIGNED NOT NULL, FOREIGN KEY (workshop_id) REFERENCES workshops(id) ON DELETE CASCADE) ENGINE=InnoDB DEFAULT CHARSET=ascii');
}

const ENDING = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif', 'image/avif': 'avif' };
// Endings that stay as they are. Anything else (a page, a script, a program somebody uploaded, an SVG: opened by itself it is a page with scripts) gets ".bin", so a double click in the unpacked folder runs nothing.
const KEEP = /^(?:jpe?g|png|webp|avif|gif|heic|stl|3mf|obj|step|stp|iges|igs|amf|f3d|f3z|fcstd|blend|scad|skp|dxf|dwg|lbrn2?|gcode|bgcode|pdf|mp4|mov|webm|txt|md|csv|json|xlsx|docx|odt|ods|zip)$/i;
const plain = (text) => oneLine(text).normalize('NFC').replace(/[\\/:*?"<>|]/g, '_').replace(/^\.+/, '');
/** The day in the name of the archive, by the clock of the workshop: a backup just after midnight on 1 January is not from last year (the server runs in UTC). */
export const dayOf = (at) => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Vienna', year: 'numeric', month: '2-digit', day: '2-digit' }).format(at);
/** One part of a path that every system takes: no separators, no reserved names, no dot or space at its end, at most 80 characters. */
export function safeName(text, instead = 'Datei') {
  let s = plain(text).slice(0, 80).replace(/[. ]+$/, '').toWellFormed();
  if (/^(?:con|prn|aux|nul|com\d|lpt\d)(?:\.|$)/i.test(s)) s = `_${s}`;
  return s || instead;
}
/** Hands out names, each once (also where capitals do not count): "a", "a (2)". It goes on counting where it stopped: thousands of equal names would otherwise be tried against each other. */
export function onceOnly() {
  const taken = new Set(); const next = new Map();
  return (stem, end = '') => {
    const key = `${stem}/${end}`.toLowerCase(); let n = next.get(key) ?? 1; let name;
    do { name = `${stem}${n > 1 ? ` (${n})` : ''}${end}`; n += 1; } while (taken.has(name.toLowerCase()));
    next.set(key, n); taken.add(name.toLowerCase()); return name;
  };
}
/** Hands out paths, each once: "Foto.jpg", "Foto (2).jpg". A long name is cut before its ending, never through it. */
export function pathMaker() {
  const once = onceOnly();
  return (folder, name, mime) => {
    const all = plain(name); const clean = (all.length > 200 ? all.slice(0, 100) + all.slice(-100) : all).replace(/[. ]+$/, ''); const dot = clean.lastIndexOf('.'); const had = dot > 0 ? clean.slice(dot + 1) : '';
    const ending = ENDING[mime] ? (had && ENDING[mime] === had.toLowerCase().replace('jpeg', 'jpg') ? had : ENDING[mime]) : had && KEEP.test(had) ? had : 'bin';
    const stem = safeName(had && (had === ending || (ENDING[mime] && /^(?:jpe?g|png|webp|gif|avif|heic)$/i.test(had))) ? clean.slice(0, dot) : clean);
    return once(`${folder}/${stem}`, `.${ending}`);
  };
}

/**
 * The entries as one state (a snapshot of the database), packed; of the projects and spools what the page shows. Pictures inside the
 * entries stay out of memory. Read through `inTransaction` like every transaction (the snapshot stands from the first read on): a
 * connection that goes silent is thrown away after `ms`, and the backup gives its place back instead of keeping it until the next start.
 */
export function entriesOf(pool, wid, uid, ms = SNAPSHOT_MS) {
  return inTransaction(pool, async (conn) => {
    const p = packer(); const projects = []; const spools = [];
    await p.add('{"version":1,"bereich":"meine-werkstatt"');
    const [[own]] = await conn.execute("SELECT json FROM items WHERE workshop_id = ? AND coll = 'settings' AND id = ? AND deleted = 0", [wid, `u${uid}`]); if (own?.json) await p.add(`,"settings":${own.json}`);
    for (const coll of LISTS) {
      await p.add(`,"${coll}":[`); let after = null, first = true;
      for (;;) { // ten at a time: an entry can be 3 MB
        const [rows] = await conn.query(`SELECT id, json FROM items WHERE workshop_id = ? AND coll = ? AND deleted = 0 AND json IS NOT NULL${after === null ? '' : ' AND id > ?'} ORDER BY id LIMIT 10`, [wid, coll, ...(after === null ? [] : [after])]);
        for (const r of rows) {
          let v; try { v = JSON.parse(r.json); } catch { continue; } // unreadable: the app could not use it either
          await p.add(`${first ? '' : ','}${r.json}`); first = false;
          if (coll === 'projects') projects.push(light(v)); if (coll === 'spools') spools.push(v);
        }
        if (rows.length < 10) break; after = rows.at(-1).id;
      }
      await p.add(']');
    }
    await p.add('}'); return { json: await p.done(), projects, spools };
  }, ms);
}
/** A project without its embedded pictures: each is replaced by a mark and read again when its turn comes. */
function light(p) {
  const mark = (v) => (typeof v === 'string' && v.startsWith('data:') ? 'data:' : v); const files = Array.isArray(p.files) ? p.files.filter((f) => f && typeof f === 'object') : [];
  return { ...p, island: { photoDataUrl: mark(p.island?.photoDataUrl) }, files: files.map((f) => ({ ...f, dataUrl: mark(f.dataUrl) })) };
}

export function mountBackup(api, d) {
  const { q, one, pool, fail, wrap, access, count, keyOf, tooMany, freeIn, writeLimit, files, sha256, cookieOf } = d;
  const logError = d.logError; const notice = d.notice ?? (() => {}); const running = new Set(); const tickets = new Map(); // ticket -> { uid, wid, session, until }
  const key = (uid) => keyOf('sicherung', uid);
  const lastOf = async (wid) => { const r = await one('SELECT UNIX_TIMESTAMP(at) AS at, bytes, files FROM backups WHERE workshop_id = ?', [wid]); return r ? { at: new Date(Number(r.at) * 1000).toISOString(), bytes: Number(r.bytes), files: Number(r.files) } : null; };

  api.get('/workshops/:id/backup', wrap(async (req, res) => {
    const { u, id } = await access(req, 'owner');
    const f = await one('SELECT COUNT(*) AS n, COALESCE(SUM(size), 0) AS bytes FROM files WHERE workshop_id = ?', [id]);
    res.json({ ok: true, last: await lastOf(id), files: Number(f.n), bytes: Number(f.bytes), running: running.has(u.id) });
  }));

  api.post('/workshops/:id/backup', wrap(async (req, res) => {
    const { u, id } = await access(req, 'owner'); writeLimit(u.id, 10, 'backup');
    if (running.has(u.id)) fail(409, 'Es läuft schon eine Sicherung. Warte, bis sie fertig ist.', 'running');
    if (running.size >= AT_ONCE) fail(429, 'Gerade laufen andere Sicherungen. Bitte in ein paar Minuten noch einmal.', 'rate', 60);
    if (await count(key(u.id), 'INTERVAL 1 DAY') >= PER_DAY) tooMany(await freeIn(key(u.id), PER_DAY - 1, 'INTERVAL 1 DAY', 86_400), 'Mehr als fünf vollständige Sicherungen am Tag sind nicht möglich.');
    if (Number((await one('SELECT COUNT(*) AS n FROM files WHERE workshop_id = ?', [id])).n) > MAX_FILES) fail(413, 'Die Werkstatt hat zu viele Dateien für ein Archiv.');
    const now = Date.now(); for (const [t, x] of tickets) if (x.until < now || x.uid === u.id) tickets.delete(t);
    const ticket = crypto.randomBytes(24).toString('hex'); tickets.set(ticket, { uid: u.id, wid: id, session: sha256(cookieOf(req)), until: now + TICKET_MS });
    res.json({ ok: true, url: `/api/workshops/${id}/backup/${ticket}` });
  }));

  api.get('/workshops/:id/backup/:ticket', wrap(async (req, res) => {
    const { u, id } = await access(req, 'owner'); const t = tickets.get(String(req.params.ticket));
    if (!t || t.until < Date.now() || t.uid !== u.id || t.wid !== id || t.session !== sha256(cookieOf(req))) fail(404, 'Dieser Link gilt nicht mehr. Starte die Sicherung bitte noch einmal.');
    tickets.delete(String(req.params.ticket)); // (nothing is awaited between here and `running.add`: of two at the same moment one goes on)
    if (running.has(u.id) || running.size >= AT_ONCE) fail(429, 'Es läuft schon eine Sicherung.', 'rate', 60);
    if (res.destroyed) return;
    running.add(u.id); let watch = null; let what = '';
    try {
      await q('INSERT INTO attempts (ip, at) VALUES (?, NOW())', [key(u.id)]);
      const ws = await one('SELECT name FROM workshops WHERE id = ?', [id]); what = `„${asName(String(ws.name), 'eine Werkstatt')}“`; const at = new Date(); const day = dayOf(at);
      const { json, projects, spools } = await entriesOf(pool, id, u.id);
      res.set({ 'Content-Type': 'application/zip', 'Cache-Control': 'private, no-store, no-transform', 'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(`${safeName(ws.name, 'Werkstatt')} ${day}.zip`)}` });
      res.setTimeout(STALL_MS, () => res.destroy()); // nobody takes anything for a minute: the place is free again
      // The archive can take minutes. Whoever is signed out or no longer the owner meanwhile gets no more of it; and whoever takes less
      // than MIN_PACE on average gives the place back: two slow readers would otherwise keep it from everybody.
      const from = Date.now(); const { socket } = req; const sent = () => socket.bytesWritten - socket.writableLength; const start = sent();
      watch = setInterval(() => {
        const s = (Date.now() - from) / 1000; if (s > 60 && sent() - start < MIN_PACE * s) return res.destroy();
        access(req, 'owner').catch(() => res.destroy());
      }, 10_000); watch.unref();
      const done = await send(res, { id, name: ws.name, at, json, projects, spools });
      await new Promise((ok, bad) => {
        const closed = () => (res.writableFinished ? ok() : bad(Object.assign(new Error('closed'), { code: 'ZIP_CLOSED' })));
        if (res.destroyed) return closed(); // closed in the last breath of send(): "close" was said before anybody listened and is not said again
        res.once('close', closed); res.end();
      });
      await q('INSERT INTO backups (workshop_id, at, bytes, files) VALUES (?, NOW(), ?, ?) ON DUPLICATE KEY UPDATE at = NOW(), bytes = VALUES(bytes), files = VALUES(files)', [id, done.bytes, done.files]);
    } catch (e) {
      if (!res.headersSent) throw e;
      if (e?.code !== 'ZIP_CLOSED' && !(e?.status < 500)) logError('backup', e, req, 500);
      res.destroy(); // a broken-off download is shown as failed by the browser, never as a complete archive
    } finally {
      clearInterval(watch); running.delete(u.id);
      if (what && res.headersSent) notice(req, String(u.email), 'backup', { what }); // also when it was broken off: whoever took it could stop at the last byte
    }
  }));

  async function send(res, { id, name, at, json, projects, spools }) {
    const zip = zipWriter(res, at); const path = pathMaker(); let n = 0; const breathe = breather();
    await zip.packed('werkstatt.json', json);
    const rows = new Map((await q('SELECT id, name, mime, size FROM files WHERE workshop_id = ? ORDER BY created_at, id', [id])).map((r) => [String(r.id), r]));
    const placed = new Map(); const map = []; const folderOf = onceOnly(); const shown = []; let missing = 0; let room = MAX_FILES - rows.size; // for embedded pictures
    const store = async (row, folder, label, project) => {
      if (placed.has(row.id)) return placed.get(row.id);
      const from = files.pathOf(id, row.id); const file = path(`${FOLDER}/${folder}`, label || row.name, row.mime);
      if (!from) { missing += 1; placed.set(row.id, null); return null; }
      await zip.file(file, from); n += 1; placed.set(row.id, file); map.push({ id: row.id, file, project: project ?? null, name: row.name, mime: row.mime }); return file;
    };
    for (const p of projects) {
      await breathe(); const folder = folderOf(safeName(p.name, 'Projekt'));
      const out = { ...p, cover: null, pictures: [], attached: [] }; let full, embedded;
      const take = async (value, label, pick) => {
        const stored = typeof value === 'string' ? /^\/api\/files\/([a-f0-9]{32})$/.exec(value)?.[1] : null;
        if (stored) return rows.has(stored) ? store(rows.get(stored), folder, label, p.id) : null;
        if (value !== 'data:' || room < 1) return null; // no room: it stands in werkstatt.json all the same, and the page says so
        if (full === undefined) { try { full = JSON.parse((await one("SELECT json FROM items WHERE workshop_id = ? AND coll = 'projects' AND id = ? AND deleted = 0", [id, p.id]))?.json ?? 'null'); } catch { full = null; } }
        const data = full ? pick(full) : null; if (typeof data !== 'string' || !IMAGE_DATA.test(data)) return null; // changed since the snapshot: it still stands in werkstatt.json
        room -= 1; const mime = data.slice(5, data.indexOf(';')); const file = path(`${FOLDER}/${folder}`, label, mime); await zip.buffer(file, Buffer.from(data.slice(data.indexOf(',') + 1), 'base64')); n += 1; return file;
      };
      out.cover = await take(p.island?.photoDataUrl, 'Inselbild', (x) => x.island?.photoDataUrl);
      for (const f of p.files) {
        const label = typeof f.name === 'string' && f.name ? f.name : 'Datei';
        const picture = await take(f.dataUrl, label, (x) => (embedded ??= new Map((Array.isArray(x.files) ? x.files : []).filter(Boolean).reverse().map((y) => [y.id, y.dataUrl]))).get(f.id)); if (picture) out.pictures.push({ name: label, file: picture });
        const file = f.url && f.url !== f.dataUrl ? await take(f.url, label, () => null) : null; if (file) out.attached.push({ name: label, file }); else if (!picture) out.attached.push({ name: label, file: null, inJson: f.dataUrl === 'data:' });
      }
      shown.push(out);
    }
    for (const row of rows.values()) if (!placed.has(row.id)) await store(row, 'Ohne Projekt', row.name, null); // removed from its project, still in the store (30 days)
    await zip.buffer('zuordnung.json', Buffer.from(JSON.stringify({ zuordnung: map, fehlen: missing, hinweis: 'Welche Datei der Werkstatt unter welchem Namen liegt. Die App braucht das beim Einlesen.' }, null, 1)));
    const page = packer(); for (const part of overviewParts({ name, at, projects: shown, spools, missing })) { await page.add(part); await breathe(); }
    await zip.packed('Übersicht.html', await page.done());
    return { bytes: await zip.end(), files: n };
  }
}
