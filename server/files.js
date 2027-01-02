/**
 * Photos and files as real files (step 4): stored on disk outside the web root, one folder per workshop, described in table `files`.
 * Only members of the workshop can read them. Pictures are recognised by their content and shown inline; everything else is only offered as a download.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pipeline } from 'node:stream';
import express from 'express';
import { oneLine, fileStar } from './text.js';
import { tooManyPoints } from './bildmasse.js';

const MAX_FILE = 25 * 1024 * 1024;
const QUOTA = 500 * 1024 * 1024; // per workshop
export const FILE_URL = /^\/api\/files\/[a-f0-9]{32}$/;
const MAX_FILES = 20_000; // per workshop: the limit above alone lets in half a billion files of one byte
const DAY = 24 * 60 * 60 * 1000;
const SWEEP_DAYS = 30;      // an orphaned file stays this long ("Rückgängig", browsers that come back with unsent changes)
const SWEEP_CAP = 200;      // files removed per workshop and run
const SWEEP_CAP_ALL = 1000; // files removed per run

/** Ids of all stored files that the given texts (entries as stored) point to, wherever the address stands in them. */
export function fileRefs(texts, into = new Set()) {
  for (const t of texts) if (typeof t === 'string') for (const m of t.matchAll(/\/api\/files\/([a-f0-9]+)/g)) into.add(m[1]); // the whole run of hex digits: `12` is not found in `123`
  return into;
}
/**
 * Decides what the clean-up does with the files of one workshop. Nothing here touches disk or database.
 * files: [{ id, created, orphanSince }] (times in ms, orphanSince null while nobody saw the file without a reference);
 * texts: the stored entries as texts, or the Set from fileRefs. A file goes only if no entry points to it AND it was uploaded
 * at least minAgeMs ago AND it has been seen without a reference for at least minAgeMs.
 * Returns { remove, mark, clear }: ids to delete, ids seen without a reference for the first time, ids that are in use again.
 */
export function pickOrphans(files, texts, now, minAgeMs, cap = SWEEP_CAP) {
  const refs = texts instanceof Set ? texts : fileRefs(texts);
  const remove = [], mark = [], clear = [];
  for (const f of files) {
    if (refs.has(f.id)) { if (f.orphanSince != null) clear.push(f.id); continue; }
    const since = f.orphanSince ?? now;
    if (Number.isFinite(f.created) && now - f.created >= minAgeMs && now - since >= minAgeMs && remove.length < cap) remove.push(f.id);
    else if (f.orphanSince == null) mark.push(f.id);
  }
  return { remove, mark, clear };
}

/**
 * Files on the disk that no row knows (a process that ended in the middle of an upload). There are only ever a few of those. When there
 * are more than a tenth as many as rows, or no rows at all, this folder and this database do not belong together (lost, made anew,
 * restored from an old backup), and the files are what somebody needs to put things right: then nothing is touched and nothing marked.
 * files: [{ id, at, since }] (ms; at: last written, since: when a run first saw it without a row, null: never), rows: ids in the table,
 * refs: ids the entries point to. A file goes only if no entry names it AND it is minAgeMs old AND a run saw it without a row that
 * long ago: the age alone let a workshop lose everything within half an hour of losing its database.
 * Returns { remove, mark, keep }: ids to delete, ids seen for the first time, ids whose mark has to stay; `odd`: how many were left alone.
 */
export function pickStray(files, rows, refs, now, minAgeMs, cap = SWEEP_CAP) {
  const out = { remove: [], mark: [], keep: [], odd: 0 }; const stray = files.filter((f) => !rows.has(f.id));
  if (stray.length * 10 > rows.size) return { ...out, odd: stray.length };
  for (const f of stray) {
    if (refs.has(f.id)) continue; // wanted: its row went missing, the file is all there is left
    if (f.since != null && now - f.since >= minAgeMs && Number.isFinite(f.at) && now - f.at >= minAgeMs && out.remove.length < cap) out.remove.push(f.id);
    else if (f.since == null) out.mark.push(f.id); else out.keep.push(f.id);
  }
  return out;
}

let orphansReady = false; // set by migrateFiles

function sniff(buf) {
  if (buf.length > 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg';
  if (buf.length > 8 && buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png';
  if (buf.length > 6 && ['GIF87a', 'GIF89a'].includes(buf.subarray(0, 6).toString('latin1'))) return 'image/gif';
  if (buf.length > 12 && buf.subarray(0, 4).toString('latin1') === 'RIFF' && buf.subarray(8, 12).toString('latin1') === 'WEBP') return 'image/webp';
  if (buf.length > 12 && buf.subarray(4, 12).toString('latin1') === 'ftypavif') return 'image/avif';
  return 'application/octet-stream';
}
function pickDir(env, here) {
  const cut = here.indexOf('/domains/');
  const c = [env.FILES_DIR, cut >= 0 ? path.join(here.slice(0, cut), 'domains', here.slice(cut + 9).split('/')[0], 'werkbank-files') : null, path.join(os.homedir(), 'werkbank-files'), path.join(here, '..', 'werkbank-files')].filter(Boolean);
  for (const dir of c) { try { fs.mkdirSync(dir, { recursive: true, mode: 0o700 }); const probe = path.join(dir, `.probe-${process.pid}`); fs.writeFileSync(probe, 'x'); fs.unlinkSync(probe); return dir; } catch { /* next */ } }
  return null;
}

export async function migrateFiles(q) {
  await q(`CREATE TABLE IF NOT EXISTS files (id CHAR(32) PRIMARY KEY, workshop_id INT UNSIGNED NOT NULL, name VARCHAR(190) NOT NULL, mime VARCHAR(60) NOT NULL, size INT UNSIGNED NOT NULL, created_by INT UNSIGNED NULL, created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, INDEX (workshop_id), FOREIGN KEY (workshop_id) REFERENCES workshops(id) ON DELETE CASCADE) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);
  // since when a file has had no entry pointing to it (written by the clean-up)
  // No foreign key and never fatal: this table only serves the clean-up. If it cannot be made, the clean-up stays off and
  // everything else starts as before (a failing migration would also keep the private accounts and the printers from starting).
  await orphansTable(q);
}
/** Makes the table of the clean-up; asked again by every run while it is missing (a database that was away at the start). */
async function orphansTable(q, logError) {
  try { await q(`CREATE TABLE IF NOT EXISTS file_orphans (file_id CHAR(32) PRIMARY KEY, since DATETIME NOT NULL) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`); orphansReady = true; }
  catch (e) { orphansReady = false; if (logError) logError('files-table', e); else console.error(`${new Date().toISOString()} error files-table`, e?.code ?? e?.name ?? 'error'); }
  return orphansReady;
}

export function mountFiles(api, d) {
  const { q, one, requireUser, fail, wrap, env, here, access, writeLimit, oneMoreBody } = d;
  const logError = d.logError ?? ((what, e) => console.error(what, e?.code ?? e?.name ?? 'error'));
  // The staging directory was validated at startup. Never fall back to another site's folder.
  const dir = d.stagingFiles ?? pickDir(env, here);
  // which folder it is belongs into the log: if the usual one cannot be written the next is taken, and the backup would not know it
  console.log(`${new Date().toISOString()} files in ${dir ? path.relative(os.homedir(), dir) || '.' : 'no folder'}`);
  const fileOf = (wid, id) => path.join(dir, String(wid), id);
  const raw = express.raw({ type: () => true, limit: MAX_FILE, inflate: false }); // a packed body would unpack to the limit in memory (see bigBody in index.js)

  const gate = async (req, res, next) => {
    try {
      if (!dir) fail(503, 'Der Dateispeicher ist auf dem Server nicht verfügbar.', 'no_files');
      req.ws = await access(req, 'editor');
      const len = Number(req.headers['content-length'] ?? 0); if (len > MAX_FILE) fail(413, 'Die Datei ist zu groß (über 25 MB).');
      writeLimit(req.ws.u.id, 60, 'files');
      const { n: used, files } = await one('SELECT COALESCE(SUM(size), 0) AS n, COUNT(*) AS files FROM files WHERE workshop_id = ?', [req.ws.id]);
      if (Number(files) >= MAX_FILES) fail(413, 'Mehr als 20.000 Dateien passen nicht in eine Werkstatt. Bitte Dateien entfernen.');
      if (Number(used) + len > QUOTA) fail(413, 'Der Speicher dieser Werkstatt ist voll (500 MB). Bitte Dateien entfernen.');
      oneMoreBody(req, res, req.ws.u.id);
    } catch (e) { return next(e); }
    raw(req, res, next);
  };
  api.post('/workshops/:id/files', gate, wrap(async (req, res) => {
    const { u, id: wid } = req.ws; const body = req.body;
    if (!Buffer.isBuffer(body) || body.length < 1) fail(400, 'Die Datei ist leer.');
    await access(req, 'editor'); // once more: the role was read before the file arrived, and that can take minutes
    let name = 'Datei'; try { name = decodeURIComponent(String(req.headers['x-file-name'] ?? 'Datei')); } catch { /* keep */ }
    name = oneLine(name).replace(/[\\/:*?"<>|]/g, '_').slice(0, 190) || 'Datei';
    const id = crypto.randomBytes(16).toString('hex'); let mime = sniff(body);
    // a picture that would take a gigabyte to show is kept as what it is, a file to download: nobody's page tries to draw it (bildmasse.js)
    if (mime.startsWith('image/') && tooManyPoints(body)) mime = 'application/octet-stream';
    try {
      await fs.promises.mkdir(path.join(dir, String(wid)), { recursive: true, mode: 0o700 });
      await fs.promises.writeFile(fileOf(wid, id), body, { mode: 0o600 });
      await q('INSERT INTO files (id, workshop_id, name, mime, size, created_by) VALUES (?, ?, ?, ?, ?, ?)', [id, wid, name, mime, body.length, u.id]);
    } catch (e) {
      try { fs.rmSync(fileOf(wid, id), { force: true }); } catch { /* the clean-up finds it */ } // half a file is nobody's, and it keeps the disk full
      if (e?.code === 'ENOSPC' || e?.code === 'EDQUOT') { logError('files-full', e, req, 507); fail(507, 'Auf dem Server ist gerade kein Platz mehr. Die Datei wurde nicht gespeichert.', 'no_space'); }
      throw e;
    }
    // The limit once more, counted after the row is written and with the real size: the check in `gate` runs before the file is read,
    // so uploads sent at the same time all saw the same free space, and an upload without a declared length counted as empty.
    if (Number((await one('SELECT COALESCE(SUM(size), 0) AS n FROM files WHERE workshop_id = ?', [wid])).n) > QUOTA) {
      await q('DELETE FROM files WHERE id = ?', [id]); fs.rmSync(fileOf(wid, id), { force: true });
      fail(413, 'Der Speicher dieser Werkstatt ist voll (500 MB). Bitte Dateien entfernen.');
    }
    res.json({ ok: true, id, url: `/api/files/${id}`, mime, size: body.length, image: mime.startsWith('image/') });
  }));

  // the numbers of the files the workshop holds (reading a backup back in uploads only what is missing)
  api.get('/workshops/:id/files/list', wrap(async (req, res) => {
    const { u, id } = await access(req, 'editor'); writeLimit(u.id, 10, 'files-list');
    res.json({ ok: true, ids: (await q('SELECT id FROM files WHERE workshop_id = ?', [id])).map((r) => String(r.id)).filter((x) => pathOf(id, x)) });
  }));

  // how full the store of the workshop is (every member): the sum of the rows, as the limit above counts it
  api.get('/workshops/:id/files/usage', wrap(async (req, res) => {
    const { id } = await access(req);
    res.json({ ok: true, used: Number((await one('SELECT COALESCE(SUM(size), 0) AS n FROM files WHERE workshop_id = ?', [id])).n), quota: QUOTA });
  }));

  api.get('/files/:fid', wrap(async (req, res) => {
    const u = await requireUser(req); const fid = String(req.params.fid);
    const f = /^[a-f0-9]{32}$/.test(fid) ? await one('SELECT f.id, f.workshop_id, f.name, f.mime, f.size FROM files f JOIN members m ON m.workshop_id = f.workshop_id AND m.user_id = ? WHERE f.id = ?', [u.id, fid]) : null;
    if (!f || !dir || !fs.existsSync(fileOf(f.workshop_id, f.id))) fail(404, 'Datei nicht gefunden.');
    const image = String(f.mime).startsWith('image/');
    // An <img> draws any bytes that are a picture, whatever type stands beside them. What is no picture for us is not handed to one: an entry can name any file.
    // (the `accept` of an <img> as well: our service worker asks on its behalf, and older Safari does not name the purpose)
    if (!image && (req.headers['sec-fetch-dest'] === 'image' || /^image\//.test(String(req.headers.accept ?? '')))) fail(415, 'Diese Datei lässt sich nur herunterladen.');
    res.set({ 'Content-Type': f.mime, 'Content-Length': String(f.size), 'Cache-Control': 'private, no-store', 'Content-Security-Policy': "default-src 'none'; sandbox", 'X-Content-Type-Options': 'nosniff',
      'Content-Disposition': `${image ? 'inline' : 'attachment'}; filename*=UTF-8''${fileStar(f.name)}` });
    // pipeline, not pipe: a download that is broken off has to close the file as well. With pipe every one of them left the file open,
    // until the process could open none any more (no page, no database connection).
    pipeline(fs.createReadStream(fileOf(f.workshop_id, f.id)), res, () => {});
  }));

  api.post('/files/:fid/delete', wrap(async (req, res) => {
    const u = await requireUser(req); const fid = String(req.params.fid);
    // Only a file this account stored itself within the last day: the app calls this for one case, the files of a backup whose reading
    // was broken off before an entry named them (`raeumeAuf`, src/lib/dateienZurueck.ts). Everything else waits for the clean-up
    // below, SWEEP_DAYS long and inside every full backup: a stolen or ill-meaning session that may write could otherwise take the
    // pictures out of the entries and then delete every file of the workshop for good. Anybody else's file is a plain 404.
    const f = /^[a-f0-9]{32}$/.test(fid) ? await one("SELECT f.id, f.workshop_id FROM files f JOIN members m ON m.workshop_id = f.workshop_id AND m.user_id = ? AND m.role IN ('owner', 'editor') WHERE f.id = ? AND f.created_by = ? AND f.created_at > NOW() - INTERVAL 1 DAY", [u.id, fid, u.id]) : null;
    if (!f) fail(404, 'Datei nicht gefunden.');
    writeLimit(u.id, 60, 'files'); // the check below reads every entry of the workshop
    // not while an entry of the workshop still shows it
    if (await one('SELECT 1 AS x FROM items WHERE workshop_id = ? AND deleted = 0 AND json LIKE ? LIMIT 1', [f.workshop_id, `%/api/files/${f.id}%`])) fail(409, 'Die Datei wird noch verwendet.', 'in_use');
    await q('DELETE FROM files WHERE id = ?', [f.id]); if (dir) fs.rmSync(fileOf(f.workshop_id, f.id), { force: true });
    res.json({ ok: true });
  }));

  // ---- clean-up: files that no entry points to any more ----
  /** The ids of all files the entries of a workshop point to, the settings of each member included; one entry at a time, an entry can be 3 MB. */
  async function refsOf(wid) {
    const refs = new Set();
    for (const k of await q("SELECT coll, id FROM items WHERE workshop_id = ? AND deleted = 0 AND json LIKE '%/api/files/%'", [wid])) {
      const it = await one('SELECT json FROM items WHERE workshop_id = ? AND coll = ? AND id = ? AND deleted = 0', [wid, k.coll, k.id]);
      if (it?.json) fileRefs([String(it.json)], refs);
    }
    return refs;
  }
  /** One workshop. Returns the number of removed files; throws on a database error (then nothing more is removed). */
  async function sweepWorkshop(wid, minAgeMs, cap = SWEEP_CAP) {
    const rows = await q('SELECT f.id, UNIX_TIMESTAMP(f.created_at) AS created, UNIX_TIMESTAMP(o.since) AS since, UNIX_TIMESTAMP() AS now FROM files f LEFT JOIN file_orphans o ON o.file_id = f.id WHERE f.workshop_id = ?', [wid]);
    if (!rows.length) return 0;
    const refs = await refsOf(wid);
    const ms = (v) => (v === null || v === undefined ? null : Number(v) * 1000);
    const plan = pickOrphans(rows.map((r) => ({ id: String(r.id), created: ms(r.created), orphanSince: ms(r.since) })), refs, ms(rows[0].now), minAgeMs, cap);
    for (const id of plan.clear) await q('DELETE FROM file_orphans WHERE file_id = ?', [id]);
    for (const id of plan.mark) await q('INSERT IGNORE INTO file_orphans (file_id, since) VALUES (?, NOW())', [id]);
    let n = 0;
    // asked once more right before the files go: an entry saved since the list above keeps its file. One pass over the entries of
    // the workshop for all files (it used to be one pass per file: 42 ms each, 21 of 24 s of a large run).
    const still = plan.remove.length ? await refsOf(wid) : refs;
    for (const id of plan.remove) {
      if (!/^[a-f0-9]{32}$/.test(id) || still.has(id)) continue;
      await q('DELETE FROM files WHERE id = ? AND workshop_id = ?', [id, wid]); // the row first: the used space is the sum of the rows
      await q('DELETE FROM file_orphans WHERE file_id = ?', [id]);
      fs.rmSync(fileOf(wid, id), { force: true }); n += 1;
    }
    return n;
  }
  /** Files without a row in the folder of one workshop. Their marks stand in file_orphans beside the others; `marked` collects the ones that have to stay. */
  async function sweepStray(wid, minAgeMs, marked) {
    const names = (await fs.promises.readdir(path.join(dir, String(wid))).catch(() => [])).filter((id) => /^[a-f0-9]{32}$/.test(id)); if (!names.length) return { removed: 0, odd: 0 };
    // the rows after the folder: a file is written before its row, so an upload under way is at worst marked once, and its row takes the mark over
    const rows = new Set((await q('SELECT id FROM files WHERE workshop_id = ?', [wid])).map((r) => String(r.id)));
    const files = []; for (const id of names) if (!rows.has(id)) { const st = await fs.promises.stat(fileOf(wid, id)).catch(() => null); if (st?.isFile()) files.push({ id, at: st.mtimeMs, since: null }); }
    if (!files.length) return { removed: 0, odd: 0 };
    const known = new Map((await q('SELECT o.file_id AS id, UNIX_TIMESTAMP(o.since) AS since FROM file_orphans o LEFT JOIN files f ON f.id = o.file_id WHERE f.id IS NULL')).map((r) => [String(r.id), Number(r.since) * 1000]));
    for (const f of files) f.since = known.get(f.id) ?? null;
    const plan = pickStray(files, rows, await refsOf(wid), Date.now(), minAgeMs);
    for (const id of plan.mark) { await q('INSERT IGNORE INTO file_orphans (file_id, since) VALUES (?, NOW())', [id]); marked.add(id); }
    for (const id of plan.keep) marked.add(id);
    for (const id of plan.remove) await fs.promises.rm(fileOf(wid, id), { force: true });
    return { removed: plan.remove.length, odd: plan.odd };
  }
  let sweeping = false; let lastSweep = null; // when the last run ended without an error (shown by /api/health)
  async function sweepAll() {
    if (!dir || sweeping) return; sweeping = true;
    const days = Number(env.FILES_SWEEP_DAYS); const minAgeMs = (Number.isFinite(days) && days >= 1 ? days : SWEEP_DAYS) * DAY;
    let removed = 0, seen = 0, stray = 0, odd = 0;
    try {
      if (!orphansReady && !(await orphansTable(q, logError))) return;
      for (const r of await q('SELECT DISTINCT workshop_id AS id FROM files')) {
        if (removed >= SWEEP_CAP_ALL) break;
        removed += await sweepWorkshop(Number(r.id), minAgeMs, Math.min(SWEEP_CAP, SWEEP_CAP_ALL - removed)); seen += 1;
      }
      const marked = new Set(); // files without a row whose mark has to stay
      for (const r of await q('SELECT id FROM workshops')) { const s = await sweepStray(Number(r.id), minAgeMs, marked); stray += s.removed; odd += s.odd; }
      // marks of files that went another way; at the very end, so a run that stopped half way drops none
      for (const r of await q('SELECT o.file_id AS id FROM file_orphans o LEFT JOIN files f ON f.id = o.file_id WHERE f.id IS NULL')) if (!marked.has(String(r.id))) await q('DELETE FROM file_orphans WHERE file_id = ?', [r.id]);
      lastSweep = new Date().toISOString();
      console.log(`${lastSweep} files clean-up: ${seen} workshops, ${removed} files removed${stray ? `, ${stray} without a row` : ''}${odd ? `; ${odd} files without a row left alone: too many beside the rows, looks like another database` : ''}`);
    } catch (e) { logError('files-sweep', e); console.error(`${new Date().toISOString()} note files-sweep stopped, ${removed} files removed before`); }
    finally { sweeping = false; }
  }
  /** Once a day per process, the first time a while after the start; never part of a request. */
  const startSweep = () => { setTimeout(() => { void sweepAll(); setInterval(() => { void sweepAll(); }, DAY).unref(); }, (10 + Math.random() * 20) * 60_000).unref(); };

  /** Where a stored file lies, or null when it is not there (sicherung.js). */
  const pathOf = (wid, id) => { const p = dir && /^[a-f0-9]{32}$/.test(id) ? fileOf(wid, id) : null; return p && fs.existsSync(p) ? p : null; };
  return { pathOf, ready: !!dir, startSweep, lastSweep: () => lastSweep, removeWorkshop: (wid) => { if (dir) fs.rmSync(path.join(dir, String(wid)), { recursive: true, force: true }); } };
}
