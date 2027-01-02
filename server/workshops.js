/**
 * Shared workshops (step 2 of the move to Node.js): a workshop has members with roles, its content is stored entry by entry
 * (table `items`), every change gets a running revision number, and connected browsers are told at once (Server-Sent Events).
 * Each account owns one personal workshop; the former single-document state (`werkstatt`) is taken over into it on first use.
 */
import crypto from 'node:crypto';
import { FILE_URL } from './files.js'; // a file stored by files.js
import { oneLine, asName } from './text.js';
import { tooManyPoints } from './bildmasse.js';
import { inTransaction } from './tx.js';

export const COLLECTIONS = ['projects', 'devices', 'spools', 'tasks', 'prints', 'reports', 'appointments', 'shopping', 'energy', 'settings'];
const ROLES = ['owner', 'editor', 'reader'];
export const IMAGE_DATA = /^data:image\/(jpeg|png|webp|gif|avif);base64,[A-Za-z0-9+/=]+$/;
const MAX_ITEM_BYTES = 3 * 1024 * 1024;
const MAX_OPS = 2000;
// How much one workshop may hold. Measured with scripts/daten-gross.mjs: a busy workshop writes about 900 entries and 0.5 MB a year,
// 5 300 entries and 3 MB after six years; every browser of every member keeps all of it in at most 5 MB. So no workshop anybody
// works in gets near these numbers, and an account can no longer fill the database (before: 60 x 2000 entries a minute, no end).
// Deleted entries stay as empty rows (the other devices learn of the deletion from them) and have their own, higher limit.
export const LIMITS = { entries: Number(process.env.WB_MAX_ENTRIES) || 50_000, rows: Number(process.env.WB_MAX_ROWS) || 200_000, bytes: 40 * 1024 * 1024 };
const DELETED_DAYS = 180; // an empty row stays this long; at the limit of rows the oldest go earlier, down to a quarter of it
const STREAM_BYTES = 64 * 1024; // what may wait for a slow live channel (a line is about 60 bytes)
const MAX_LOADS = 8; // answers with a whole workshop under way per account
const MAX_PULLS = 64; const SMALL_PULL = 256 * 1024; // ... and answers with what is new: after a save every open window and device of an account asks at once
const READER_BYTES = 64 * 1024; // the whole request of a reader: one settings entry is a few hundred bytes
const SAME_ID = new Intl.Collator('en', { sensitivity: 'base' }); // roughly how the column `id` compares: without case and accents
export const MAX_DEPTH = 32; // levels of lists and objects inside one entry, the entry itself counted; the deepest the app writes has 4

/**
 * Is a value nested deeper than `max` levels? Looked at level by level, never by a function that calls itself: 5000 levels are 10 kB
 * of text, come through JSON.parse, and JSON.stringify then gives up with a RangeError (an "Interner Fehler" and a line in the log for
 * every request). The browser refuses the same entries with the same limit (`zuTief` in src/lib/sicherung.ts, `normalizeState`).
 */
export function tooDeep(value, max = MAX_DEPTH) {
  let level = value !== null && typeof value === 'object' ? [value] : [];
  for (let depth = 1; level.length; depth += 1) {
    if (depth > max) return true;
    const next = [];
    for (const v of level) for (const x of Array.isArray(v) ? v : Object.values(v)) if (x !== null && typeof x === 'object') next.push(x);
    level = next;
  }
  return false;
}

/**
 * For the ids of a request: which of them mean the row called `id`? The exact one if it is there, otherwise those the column takes for
 * the same (without case and accents). Sorted once and then searched: compared pair by pair, 2000 ids in other capitals were four
 * million comparisons and held the whole server for over a second.
 */
export function sameRow(ids) {
  const exact = new Set(ids); let list = null;
  return (id) => {
    if (exact.has(id)) return [id];
    list ??= ids.map((x) => [x.trimEnd(), x]).sort((a, b) => SAME_ID.compare(a[0], b[0]));
    const want = id.trimEnd(); let lo = 0; let hi = list.length;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (SAME_ID.compare(list[mid][0], want) < 0) lo = mid + 1; else hi = mid; }
    const hits = []; for (let i = lo; i < list.length && SAME_ID.compare(list[i][0], want) === 0; i += 1) hits.push(list[i][1]);
    return hits;
  };
}

export async function migrateWorkshops(q) {
  await q(`CREATE TABLE IF NOT EXISTS workshops (id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY, owner_id INT UNSIGNED NOT NULL, name VARCHAR(80) NOT NULL, rev BIGINT UNSIGNED NOT NULL DEFAULT 0, personal TINYINT(1) NOT NULL DEFAULT 0, created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, INDEX (owner_id), FOREIGN KEY (owner_id) REFERENCES users(id) ON DELETE CASCADE) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);
  // the newest revision among the deleted entries whose empty rows are gone (see `tidyDeleted`)
  if (!(await q("SELECT 1 AS x FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'workshops' AND COLUMN_NAME = 'tidied_rev'")).length) await q('ALTER TABLE workshops WAIT 5 ADD COLUMN IF NOT EXISTS tidied_rev BIGINT UNSIGNED NOT NULL DEFAULT 0');
  await q(`CREATE TABLE IF NOT EXISTS members (workshop_id INT UNSIGNED NOT NULL, user_id INT UNSIGNED NOT NULL, role VARCHAR(10) NOT NULL, joined_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, PRIMARY KEY (workshop_id, user_id), INDEX (user_id), FOREIGN KEY (workshop_id) REFERENCES workshops(id) ON DELETE CASCADE, FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);
  await q(`CREATE TABLE IF NOT EXISTS invites (token_hash CHAR(64) PRIMARY KEY, workshop_id INT UNSIGNED NOT NULL, email VARCHAR(190) NOT NULL, role VARCHAR(10) NOT NULL, invited_by INT UNSIGNED NOT NULL, expires_at DATETIME NOT NULL, INDEX (workshop_id), INDEX (email), FOREIGN KEY (workshop_id) REFERENCES workshops(id) ON DELETE CASCADE) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);
  await q(`CREATE TABLE IF NOT EXISTS items (workshop_id INT UNSIGNED NOT NULL, coll VARCHAR(20) NOT NULL, id VARCHAR(80) NOT NULL, json MEDIUMTEXT NULL, rev BIGINT UNSIGNED NOT NULL, deleted TINYINT(1) NOT NULL DEFAULT 0, updated_by INT UNSIGNED NULL, updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, PRIMARY KEY (workshop_id, coll, id), INDEX (workshop_id, rev), FOREIGN KEY (workshop_id) REFERENCES workshops(id) ON DELETE CASCADE) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);
}

/** One stored entry must be a plain object of its collection, nested no deeper than MAX_DEPTH; pictures only as inline image data, links only http(s). */
export function checkItem(coll, id, value, fail) {
  const bad = (why) => fail(400, `Ungültiger Eintrag (${why}).`);
  if (!COLLECTIONS.includes(coll)) bad('Liste');
  if (typeof id !== 'string' || id.length < 1 || id.length > 80) bad('Kennung');
  if (value === null) return;
  if (!value || typeof value !== 'object' || Array.isArray(value)) bad('Aufbau');
  if (tooDeep(value)) bad('zu tief verschachtelt');
  if (coll !== 'settings' && value.id !== id) bad('Kennung');
  const image = (v) => v === undefined || v === null || (typeof v === 'string' && (FILE_URL.test(v) || (IMAGE_DATA.test(v) && (!tooManyPoints(v) || bad('Bild mit zu vielen Bildpunkten')))));
  const link = (v) => v === undefined || v === null || (typeof v === 'string' && FILE_URL.test(v));
  if (coll === 'projects') {
    if (!image(value.island?.photoDataUrl)) bad('Bild');
    if (value.files !== undefined && !Array.isArray(value.files)) bad('Dateien');
    for (const f of value.files ?? []) if (!f || typeof f !== 'object' || !image(f.dataUrl) || !link(f.url)) bad('Bild');
  }
  if (coll === 'shopping' && value.url !== undefined && value.url !== null && value.url !== '' && !(typeof value.url === 'string' && /^https?:\/\//i.test(value.url) && value.url.length <= 2000)) bad('Link');
}

/** The same JSON value, whatever the order of the keys (two browsers may write the fields of one entry in another order). */
export function sameJson(a, b) {
  if (a === b) return true;
  if (a === null || b === null || typeof a !== 'object' || typeof b !== 'object' || Array.isArray(a) !== Array.isArray(b)) return false;
  if (Array.isArray(a)) return a.length === b.length && a.every((v, i) => sameJson(v, b[i]));
  const ka = Object.keys(a);
  return ka.length === Object.keys(b).length && ka.every((k) => Object.hasOwn(b, k) && sameJson(a[k], b[k]));
}

/**
 * Two people, one entry: which changes of a request may be stored. `base` is the revision of the workshop the sender has loaded
 * up to, `stored` says for `coll/id` what is in the table now: { rev, value (null = deleted), by, broken? }.
 *   - an entry that does not exist yet, or one the sender knows (rev <= base): stored as sent
 *   - written after `base` and the same as sent (a deletion equals a deletion): nothing to do, it is neither stored nor named
 *   - written after `base` and different: NOT stored, named in `conflicts` with what is stored, so the sender can merge and try again
 *   - the own settings never conflict (only their owner writes them); a change the server itself put in place of the sent one
 *     (`held`: a booked print stays booked) is stored as ever; a stored entry nobody can read (`broken`) protects nothing
 * Returns { write, conflicts, same, left }: `write` in the order sent, each conflicting entry named once, `same` = how many changes
 * were left out because they equal what is stored, `left` = which ones (`coll/id`).
 */
export function sift(ops, stored, base) {
  const write = []; const conflicts = []; const named = new Set(); const left = []; let same = 0;
  for (const op of ops) {
    const key = `${op.coll}/${op.id}`; const have = op.held || op.coll === 'settings' ? undefined : stored.get(key);
    if (!have || !(have.rev > base) || have.broken) { write.push(op); continue; }
    let equal = false; try { equal = sameJson(have.value, op.value); } catch { equal = false; /* nested too deep to compare: treated as different */ }
    if (equal) { same += 1; left.push(key); continue; }
    if (!named.has(key)) { named.add(key); conflicts.push({ coll: op.coll, id: op.id, rev: have.rev, value: have.value, by: have.by ?? null }); }
  }
  return { write, conflicts, same, left };
}

/**
 * A booked print stays booked: a device that slept through the booking sends its old "still running" copy, and the stored one takes
 * its place (`held`). `booked`: id -> { rev, value } of the stored booked prints among `ops`. A sender whose `base` covers the
 * booking knew it: it takes its own booking back ("Rückgängig" stands for eight seconds, the save goes out after one), and the print
 * runs again together with its spool and its printer. Refused, the two came back alone and the printer stayed busy for ever.
 */
export function keepBooked(ops, booked, base) {
  return ops.map((o) => {
    const have = o.coll === 'prints' && o.value && o.value.booked !== true ? booked.get(o.id) : undefined;
    return have && (base === null || have.rev > base) ? { ...o, value: have.value, held: true } : o;
  });
}

/**
 * Does a change still fit? `have`: what the workshop holds ({ entries, rows, bytes }), `sizes`: `coll/id` -> size of the stored entry
 * (null: a deleted one, missing: there is none), only for the entries of this change. Answers the first change that no longer fits,
 * or null. Deleting always fits, and so does changing an entry without making it larger: a full workshop can be tidied up.
 */
export function overLimit(have, ops, sizes, max = LIMITS) {
  let { entries, rows, bytes } = have; const now = new Map(sizes);
  for (const op of ops) {
    const key = `${op.coll}/${op.id}`; const old = now.get(key); const size = op.value === null ? null : Buffer.byteLength(JSON.stringify(op.value));
    if (old === undefined && size === null) continue; // deletes what never was: nothing is written (`writeItems`)
    if (old === undefined) rows += 1;
    if (size !== null && (old === undefined || old === null)) entries += 1; else if (size === null && typeof old === 'number') entries -= 1;
    bytes += (size ?? 0) - (old ?? 0); now.set(key, size);
    if (op.coll === 'settings' || size === null) continue;
    if (typeof old !== 'number' && (entries > max.entries || rows > max.rows)) return op;
    if (bytes > max.bytes && size > (old ?? 0)) return op;
  }
  return null;
}

export function mountWorkshops(api, d) {
  const { q, one, pool, requireUser, fail, wrap, sha256, cookieOf, str, validEmail, throttle, reauth, notice = () => {}, mayInvite, inviteBack = async () => {}, allowed = () => true, sendMail, mailReady, BASE_URL, bigBody, oneMoreBody, writeLimit } = d;
  const logError = d.logError ?? ((what, e) => console.error(what, e?.code ?? e?.name ?? 'error'));
  const listeners = new Map(); // workshop id -> Set of open event streams
  /**
   * One line into a live channel. A browser that does not read (asleep, or on purpose) makes the server keep every line for it: over
   * STREAM_BYTES the channel is cut. The browser opens it again by itself and then asks for everything since its last revision.
   */
  const line = (res, text) => { if (res.writableLength > STREAM_BYTES) { res.wbStop(); res.destroy(); } else res.write(text); };
  const tell = (wid, payload) => { const text = `data: ${JSON.stringify(payload)}\n\n`; for (const res of [...(listeners.get(wid) ?? [])]) line(res, text); };
  /** Ends every open live channel of a workshop (it was deleted). */
  const hangUpAll = (workshopId) => { for (const res of [...(listeners.get(workshopId) ?? [])]) { res.wbStop(); res.end(); } };
  /** Ends the open live channels of one member of one workshop (removed, or left): they are told nothing more about changes there. */
  const hangUp = (workshopId, userId) => { for (const res of [...(listeners.get(workshopId) ?? [])]) if (res.wbUser === userId) { res.wbStop(); res.end(); } };
  /** ... of an account in every workshop (all its sessions are over), or of one session (it signed out): a lost device hears nothing more. */
  const hangUpWhere = (is) => { for (const set of [...listeners.values()]) for (const res of [...set]) if (is(res)) { res.wbStop(); res.end(); } };
  const hangUpUser = (userId) => hangUpWhere((res) => res.wbUser === Number(userId)); const hangUpSession = (hash) => hangUpWhere((res) => res.wbSession === hash);
  const wid = (req) => { const n = Number(req.params.id); if (!Number.isInteger(n) || n < 1) fail(404, 'Werkstatt nicht gefunden.'); return n; };
  const roleOf = async (userId, workshopId) => (await one('SELECT role FROM members WHERE workshop_id = ? AND user_id = ?', [workshopId, userId]))?.role ?? null;
  const access = async (req, need = 'reader') => {
    const u = await requireUser(req); const id = wid(req); const role = await roleOf(u.id, id);
    if (!role) fail(404, 'Werkstatt nicht gefunden.');
    if (ROLES.indexOf(role) > ROLES.indexOf(need)) fail(403, need === 'owner' ? 'Das darf nur die Eigentümerin oder der Eigentümer.' : 'Du hast in dieser Werkstatt nur Lesezugriff.', 'forbidden');
    return { u, id, role };
  };

  // What a workshop holds at most: counted once per process, then only added to (never less than the truth), and counted again when
  // that sum reaches a limit. A plain save therefore costs no counting. Runs inside the transaction that holds the workshop's row.
  const held = new Map();
  async function checkRoom(conn, id, list) {
    const add = { n: list.length, bytes: list.reduce((a, o) => a + (o.value === null ? 0 : Buffer.byteLength(JSON.stringify(o.value))), 0) };
    let h = held.get(id); const near = () => h.entries + add.n > LIMITS.entries || h.rows + add.n > LIMITS.rows || h.bytes + add.bytes > LIMITS.bytes;
    if (!h || near()) {
      const [[r]] = await conn.query('SELECT COUNT(*) AS n, COALESCE(SUM(deleted = 0), 0) AS e, COALESCE(SUM(LENGTH(json)), 0) AS b FROM items WHERE workshop_id = ?', [id]);
      h = { entries: Number(r.e), rows: Number(r.n), bytes: Number(r.b) }; if (held.size > 5000) held.clear(); held.set(id, h);
      if (h.rows + add.n > LIMITS.rows) { h.rows -= await makeRoom(conn, id); held.set(id, h); }
      if (near()) {
        const sizes = new Map();
        for (const coll of new Set(list.map((o) => o.coll))) {
          const ids = [...new Set(list.filter((o) => o.coll === coll).map((o) => o.id))];
          const [rows] = await conn.query(`SELECT id, deleted, LENGTH(json) AS n FROM items WHERE workshop_id = ? AND coll = ? AND id IN (${ids.map(() => '?').join(',')})`, [id, coll, ...ids]);
          for (const x of rows) sizes.set(`${coll}/${x.id}`, Number(x.deleted) || x.n === null ? null : Number(x.n));
        }
        const op = overLimit(h, list, sizes);
        // the answer names the entry, as with any refused one: the app keeps it, says why, and sends the rest
        if (op) { try { fail(413, 'Die Werkstatt ist voll. Lösche, was du nicht mehr brauchst, dann wird auch das gespeichert.', 'full'); } catch (e) { e.entry = { coll: op.coll, id: op.id }; throw e; } }
      }
    }
    held.set(id, { entries: h.entries + add.n, rows: h.rows + add.n, bytes: h.bytes + add.bytes });
  }

  /**
   * Empty rows of deleted entries come to an end. They are only there for a browser that has the workshop open and missed the deletion;
   * it asks with its last revision. `tidied_rev` remembers up to which revision rows are gone: whoever asks from before that is told to
   * load the workshop anew (`/items`), and a full load is how every start of the app begins anyway. It finds what is no longer there
   * and drops it, so nothing deleted comes back. `which`: the condition on the rows. Needs the row of the workshop locked.
   */
  async function dropEmpty(conn, id, which, params = []) {
    const [[r]] = await conn.query(`SELECT MAX(rev) AS rev, COUNT(*) AS n FROM items WHERE workshop_id = ? AND deleted = 1 AND ${which}`, [id, ...params]);
    if (!Number(r.n)) return 0;
    await conn.query(`DELETE FROM items WHERE workshop_id = ? AND deleted = 1 AND ${which}`, [id, ...params]);
    await conn.execute('UPDATE workshops SET tidied_rev = GREATEST(tidied_rev, ?) WHERE id = ?', [r.rev, id]); held.delete(id);
    return Number(r.n);
  }
  /** Once a day: the rows of everything deleted more than DELETED_DAYS ago. Numbers only in the log. */
  async function tidyDeleted(days = DELETED_DAYS) {
    let n = 0; const old = `updated_at < NOW() - INTERVAL ${Number(days)} DAY`;
    for (const w of await q(`SELECT DISTINCT workshop_id AS id FROM items WHERE deleted = 1 AND ${old}`)) n += await inTx(async (conn) => { await conn.execute('SELECT rev FROM workshops WHERE id = ? FOR UPDATE', [w.id]); return dropEmpty(conn, w.id, old); });
    if (n) console.log(`${new Date().toISOString()} deleted entries: ${n} empty rows removed`);
    return n;
  }
  /** Too many rows: the oldest empty ones go until a quarter of the limit is left of them. An account that makes and deletes entries on purpose could otherwise keep everybody in the workshop from adding one. */
  async function makeRoom(conn, id) {
    const [[r]] = await conn.query(`SELECT rev FROM items WHERE workshop_id = ? AND deleted = 1 ORDER BY rev DESC LIMIT 1 OFFSET ${Math.floor(LIMITS.rows / 4)}`, [id]);
    return r ? dropEmpty(conn, id, 'rev <= ?', [r.rev]) : 0;
  }

  /** Applies entries inside an open transaction and returns the new revision. */
  async function writeItems(conn, workshopId, userId, ops) {
    await conn.execute('UPDATE workshops SET rev = LAST_INSERT_ID(rev + 1) WHERE id = ?', [workshopId]);
    const [[{ rev }]] = await conn.query('SELECT LAST_INSERT_ID() AS rev');
    for (const op of ops) {
      // A deletion empties the row there is and never makes one: with made-up ids an account could otherwise fill the table with
      // empty rows no tidying up removes, until nobody in the workshop can add anything.
      if (op.value === null) { await conn.execute('UPDATE items SET json = NULL, rev = ?, deleted = 1, updated_by = ?, updated_at = NOW() WHERE workshop_id = ? AND coll = ? AND id = ?', [rev, userId, workshopId, op.coll, op.id]); continue; }
      await conn.execute('INSERT INTO items (workshop_id, coll, id, json, rev, deleted, updated_by, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, NOW()) ON DUPLICATE KEY UPDATE json = VALUES(json), rev = VALUES(rev), deleted = VALUES(deleted), updated_by = VALUES(updated_by), updated_at = NOW()',
        [workshopId, op.coll, op.id, JSON.stringify(op.value), rev, 0, userId]);
    }
    return Number(rev);
  }
  const inTx = (fn) => inTransaction(pool, fn);

  /**
   * The saves of one workshop wait for each other here, before they take one of the five connections to the database. There they would
   * wait as well (for the row of the workshop), but each with a connection in its hand that everybody else then lacks. One that has
   * waited WAIT_MS is sent away with "ask again".
   */
  const lines = new Map(); const WAIT_MS = 20_000; // workshop -> settles when everybody in its line is through
  async function oneByOne(id, fn) {
    const before = lines.get(id); let done; const mine = new Promise((go) => { done = go; });
    const end = Promise.all([before, mine]).then(() => { if (lines.get(id) === end) lines.delete(id); }); lines.set(id, end);
    let late;
    try {
      if (before) await Promise.race([before, new Promise((go) => { late = setTimeout(() => go('late'), WAIT_MS); })]).then((r) => { if (r === 'late') fail(503, 'Gerade speichern viele gleichzeitig. Gleich noch einmal.', 'db'); });
      return await fn();
    } finally { clearTimeout(late); done(); }
  }

  /** Every account has exactly one personal workshop; the old single-document state moves into it once. */
  async function ensurePersonal(u) {
    const have = await one('SELECT id FROM workshops WHERE owner_id = ? AND personal = 1', [u.id]);
    if (have) return have.id;
    return inTx(async (conn) => {
      // The account's row first: two windows opened at once then wait for each other. Locking the workshop that is not there yet
      // locked only the gap, for both, and each insert waited for the other (a deadlock, "Interner Fehler" in one window).
      await conn.execute('SELECT id FROM users WHERE id = ? FOR UPDATE', [u.id]);
      const [[again]] = await conn.execute('SELECT id FROM workshops WHERE owner_id = ? AND personal = 1', [u.id]);
      if (again) return again.id;
      if (d.blockLegacyImport) {
        const [[legacy]] = await conn.execute('SELECT 1 FROM werkstatt WHERE user_id = ? FOR UPDATE', [u.id]);
        if (legacy) fail(409, 'Für dieses Konto liegen ältere Daten vor. Auf der Baustelle ist die Übernahme gesperrt.');
      }
      const [r] = await conn.execute('INSERT INTO workshops (owner_id, name, personal) VALUES (?, ?, 1)', [u.id, 'Meine Werkstatt']);
      const id = r.insertId;
      await conn.execute("INSERT INTO members (workshop_id, user_id, role) VALUES (?, ?, 'owner')", [id, u.id]);
      if (d.blockLegacyImport) return id;
      const [[old]] = await conn.execute('SELECT state FROM werkstatt WHERE user_id = ?', [u.id]);
      if (old) {
        let state = null; try { state = JSON.parse(old.state); } catch { state = null; }
        const ops = []; let skipped = 0;
        for (const coll of COLLECTIONS) if (coll !== 'settings') for (const it of Array.isArray(state?.[coll]) ? state[coll] : []) { try { if (it && typeof it.id === 'string') { checkItem(coll, it.id, it, () => { throw new Error('skip'); }); ops.push({ coll, id: it.id, value: it }); } } catch { skipped += 1; /* a damaged entry is left out, the rest moves */ } }
        if (state?.settings && typeof state.settings === 'object') { if (tooDeep(state.settings)) skipped += 1; else ops.push({ coll: 'settings', id: `u${u.id}`, value: state.settings }); } // (one nested too deep cannot be written: the account would never get its workshop)
        if (skipped) console.error(`${new Date().toISOString()} note personal-workshop ${skipped} entries left out`); // a number only, so the loss is not silent
        if (ops.length) await writeItems(conn, id, u.id, ops);
      }
      return id;
    });
  }

  /** Removes a workshop with everything in it: its row (entries, members, invitations, file rows and the printer link go with it), the live channels, then the hooks in `gone` (the files on disk, the printer connection). */
  async function removeWorkshop(id) {
    await q('DELETE FROM workshops WHERE id = ?', [id]); tell(id, { gone: true }); hangUpAll(id); /* told, then ended: no stream and no heartbeat stays for a workshop that is gone */
    for (const fn of d.gone ?? []) { try { fn(id); } catch { /* cleanup only */ } }
  }
  /** Names of the workshops an account owns that other members work in (the personal one can be shared too). While there are any, the account cannot be deleted. */
  const sharedOwned = async (userId) => (await q('SELECT w.name FROM workshops w WHERE w.owner_id = ? AND (SELECT COUNT(*) FROM members m WHERE m.workshop_id = w.id) > 1 ORDER BY w.name', [userId])).map((r) => String(r.name));
  /** How many other people are in the workshops of an account, and how many invitations to them are open. */
  const sharedCount = async (userId) => {
    const r = await one("SELECT (SELECT COUNT(DISTINCT m.user_id) FROM members m JOIN workshops w ON w.id = m.workshop_id WHERE w.owner_id = ? AND m.user_id <> w.owner_id) AS members, (SELECT COUNT(*) FROM invites i JOIN workshops w ON w.id = i.workshop_id WHERE w.owner_id = ? AND i.expires_at > NOW()) AS invites", [userId, userId]);
    return { members: Number(r.members), invites: Number(r.invites) };
  };
  /** Takes an account out of every workshop (for deleting it): its personal settings and memberships in the workshops of others, then the workshops it owns. */
  async function removeAccount(userId) {
    const uid = Number(userId);
    // the personal settings (place, look) in the workshops of others, also in those the account has left; found by key per workshop, no scan of all entries
    await q("DELETE i FROM workshops w JOIN items i ON i.workshop_id = w.id AND i.coll = 'settings' AND i.id = ? WHERE w.owner_id <> ?", [`u${uid}`, uid]);
    for (const m of await q('SELECT m.workshop_id AS id FROM members m JOIN workshops w ON w.id = m.workshop_id WHERE m.user_id = ? AND w.owner_id <> ?', [uid, uid])) {
      const id = Number(m.id); await q('DELETE FROM members WHERE workshop_id = ? AND user_id = ?', [id, uid]); tell(id, { members: true, removed: uid }); hangUp(id, uid);
    }
    for (const w of await q('SELECT id FROM workshops WHERE owner_id = ?', [uid])) await removeWorkshop(Number(w.id));
  }
  /** Ends every live channel (the server is stopping): the browsers connect again to the next process. */
  const closeAll = () => { for (const id of [...listeners.keys()]) hangUpAll(id); };

  api.get('/workshops', wrap(async (req, res) => {
    const u = await requireUser(req); await ensurePersonal(u);
    const rows = await q('SELECT w.id, w.name, w.personal, w.rev, m.role, (SELECT COUNT(*) FROM members x WHERE x.workshop_id = w.id) AS members FROM members m JOIN workshops w ON w.id = m.workshop_id WHERE m.user_id = ? ORDER BY w.personal DESC, w.name', [u.id]);
    res.json({ ok: true, workshops: rows.map((r) => ({ id: Number(r.id), name: r.name, personal: !!Number(r.personal), rev: Number(r.rev), role: r.role, members: Number(r.members) })) });
  }));

  api.post('/workshops', wrap(async (req, res) => {
    const u = await requireUser(req); await throttle(req, 'wsnew', 10);
    const name = oneLine(str(req.body?.name, 80)); if (!name) fail(400, 'Bitte einen Namen angeben.');
    const id = await inTx(async (conn) => {
      // counted with the account's row locked: requests sent at the same moment wait for each other and cannot all pass the limit
      await conn.execute('SELECT id FROM users WHERE id = ? FOR UPDATE', [u.id]);
      const [[have]] = await conn.execute('SELECT COUNT(*) AS n FROM workshops WHERE owner_id = ?', [u.id]); if (Number(have.n) >= 10) fail(400, 'Mehr als zehn Werkstätten sind nicht möglich.');
      const [r] = await conn.execute('INSERT INTO workshops (owner_id, name) VALUES (?, ?)', [u.id, name]); await conn.execute("INSERT INTO members (workshop_id, user_id, role) VALUES (?, ?, 'owner')", [r.insertId, u.id]); return r.insertId;
    });
    res.json({ ok: true, id: Number(id) });
  }));

  api.post('/workshops/:id/rename', wrap(async (req, res) => {
    const { id } = await access(req, 'owner'); const name = oneLine(str(req.body?.name, 80)); if (!name) fail(400, 'Bitte einen Namen angeben.');
    await q('UPDATE workshops SET name = ? WHERE id = ?', [name, id]); tell(id, { members: true }); res.json({ ok: true });
  }));

  api.post('/workshops/:id/delete', wrap(async (req, res) => {
    const { u, id } = await access(req, 'owner'); await throttle(req, 'wsdel', 20);
    const w = await one('SELECT name, personal FROM workshops WHERE id = ?', [id]);
    if (Number(w.personal)) fail(400, 'Die persönliche Werkstatt lässt sich nicht löschen.');
    // The name and the password, asked here and not only in the browser: there is no way back, and an unlocked computer or a stolen
    // cookie was enough. The name first, so a slip there costs no try at the password.
    if (oneLine(str(req.body?.name, 200)).toLowerCase() !== oneLine(String(w.name)).toLowerCase()) fail(400, 'Der Name stimmt nicht mit der Werkstatt überein. Lade die Seite neu, falls du ihn nicht eingeben konntest.', 'name');
    await reauth(req, u, 'Danach kannst du die Werkstatt zehn Minuten lang löschen.');
    await removeWorkshop(id); res.json({ ok: true });
    notice(req, String(u.email), 'gone', { what: `„${asName(String(w.name), 'eine Werkstatt')}“` });
  }));

  // entries changed since a revision (0 = everything that exists)
  api.get('/workshops/:id/items', wrap(async (req, res) => {
    const { u, id, role } = await access(req);
    // The answer can be 40 MB and stays in memory until the browser has taken it: fourteen that nobody read took 850 MB.
    // What is new since a revision is mostly tiny and counted apart; when it is large it needs one of the same eight places (below).
    const since = Math.max(0, Number(req.query.since) || 0); const load = () => oneMoreBody(req, res, `laden:${u.id}`, MAX_LOADS);
    if (since === 0) load(); else oneMoreBody(req, res, `nachladen:${u.id}`, MAX_PULLS);
    // the revision first: a change committed between the two reads is then delivered again with the next pull instead of being skipped
    const { rev, tidied } = await one('SELECT rev, tidied_rev AS tidied FROM workshops WHERE id = ?', [id]).then((r) => ({ rev: Number(r.rev), tidied: Number(r.tidied) }));
    // Deletions after `since` whose rows are gone (see dropEmpty): this browser has to load everything. 404 because that is the answer
    // every version of the app takes as "start over": it asks for its workshops again and loads with since=0.
    // The same when the browser is ahead of the database: it was put back from a backup, and counting on from here the browser would
    // never hear of what the others write.
    if (since > 0 && (since < tidied || since > rev)) fail(404, 'Dieser Stand ist zu alt. Die Werkstatt wird neu geladen.', 'reload');
    const rows = await q(`SELECT coll, id, json, rev, deleted, updated_by FROM items WHERE workshop_id = ? AND rev > ? ${since === 0 ? 'AND deleted = 0' : ''} ORDER BY rev`, [id, since]);
    // settings are personal: every member only sees and writes the own entry
    // `by`: the account that wrote the entry last (null if unknown), so the app can say who changed something
    const mine = `u${u.id}`;
    const parts = rows.filter((r) => r.coll !== 'settings' || r.id === mine).map((r) => `{"coll":"${r.coll}","id":${JSON.stringify(r.id)},"rev":${Number(r.rev)},"by":${r.updated_by === null || r.updated_by === undefined ? 'null' : Number(r.updated_by)},"value":${Number(r.deleted) || r.json === null ? 'null' : r.json}}`);
    const text = `{"ok":true,"rev":${rev},"role":"${role}","items":[${parts.join(',')}]}`; if (since > 0 && text.length > SMALL_PULL) load();
    res.type('json').send(text);
  }));

  // session, role and write limit before the (possibly large) body is read
  // A reader may send one thing, the own settings entry (look, name, place: they belong to the person, not to the workshop). That
  // change is small, so a reader's body is only read when it says its length and stays under READER_BYTES: the large body stays
  // reserved for members who may write. The length on the wire only counts for a body sent as it is: `bigBody` unpacks gzip and
  // deflate by itself and applies its 13 MB to the unpacked text (3 kB on the wire were 2.9 MB of JSON), so a packed body of a
  // reader is refused unread. No browser packs what it sends. What a reader sends is looked at in the route below.
  const readOnly = () => fail(403, 'Du hast in dieser Werkstatt nur Lesezugriff.', 'forbidden');
  const gate = async (req, res, next) => {
    try {
      const a = await access(req); req.ws = a; const len = Number(req.headers['content-length'] ?? NaN);
      const packed = String(req.headers['content-encoding'] ?? 'identity').trim().toLowerCase() !== 'identity';
      if (a.role === 'reader' && (packed || !(len >= 0 && len <= READER_BYTES))) readOnly();
      if (len > 13 * 1024 * 1024) fail(413, 'Die Änderung ist zu groß.');
      writeLimit(a.u.id, 60, 'ops'); oneMoreBody(req, res, a.u.id);
    } catch (e) { return next(e); }
    bigBody(req, res, next);
  };
  api.post('/workshops/:id/ops', gate, wrap(async (req, res) => {
    const { u, id, role } = req.ws; const ops = req.body?.ops;
    // before anything else is said about the change: a reader who sends more than the own settings gets the plain "read only", as ever.
    // Exactly one change: the settings are a single entry and the app sends it alone. 2000 copies of it fit into a reader's 64 kB
    // and were 2000 statements in one transaction that holds the row of the workshop while the saves of the others wait.
    if (role === 'reader' && !(Array.isArray(ops) && ops.length === 1 && ops.every((op) => op && typeof op === 'object' && op.coll === 'settings' && op.id === `u${u.id}`))) readOnly();
    if (!Array.isArray(ops) || ops.length < 1 || ops.length > MAX_OPS) fail(400, 'Ungültige Änderung.');
    const clean = ops.map((op) => {
      if (!op || typeof op !== 'object') fail(400, 'Ungültige Änderung.');
      try {
        const value = op.value ?? null; checkItem(op.coll, op.id, value, fail);
        if (op.coll === 'settings' && op.id !== `u${u.id}`) fail(403, 'Einstellungen sind persönlich.', 'forbidden');
        if (value !== null && Buffer.byteLength(JSON.stringify(value)) > MAX_ITEM_BYTES) fail(413, 'Ein Eintrag ist zu groß (über 3 MB). Bitte Fotos verkleinern.');
        return { coll: op.coll, id: op.id, value };
      } catch (e) {
        // The answer names the first refused entry (`coll`, `id` beside the error text), so the app can say which one it is and
        // send the rest without it. Nothing of the change is stored, as before.
        if (e && typeof e === 'object') e.entry = { coll: typeof op.coll === 'string' ? op.coll.slice(0, 20) : null, id: typeof op.id === 'string' ? op.id.slice(0, 80) : null };
        throw e;
      }
    });
    // `base`: the revision of the workshop the sender has loaded up to. With it, a change to an entry somebody else wrote after that
    // revision is not stored but named in the answer (`conflicts`, see `sift`), so the later of two people no longer replaces the
    // work of the earlier one without a word. Without it (older browsers) every change is stored as sent, as before.
    let base = req.body?.base ?? null;
    if (base !== null && !(Number.isSafeInteger(base) && base >= 0)) fail(400, 'Ungültige Änderung.');
    // A booked print stays booked: a device that slept through the booking (closed, offline) would otherwise send its old "still running"
    // copy and the material could be booked a second time. Its copy is replaced by the stored one, which every device then loads again.
    // This comes first: a print put in place here is stored as ever and is never a conflict.
    const { rev, kept, conflicts, left, wrote } = await oneByOne(id, () => inTx(async (conn) => {
      // The row of the workshop first, locked: the saves of one workshop go one after the other from here on, so two requests at the
      // same moment cannot both look at the entries before either has written (and both pass).
      const [[ws]] = await conn.execute('SELECT rev, tidied_rev AS tidied FROM workshops WHERE id = ? FOR UPDATE', [id]);
      // The session once more: it was looked at before the change was read, and a change can be held open for minutes. A device that was
      // signed out meanwhile ("Überall abmelden", a new password) must not finish it. Locked, so the two wait for each other: once the
      // signing out has answered, nothing of that device is stored any more.
      const [[alive]] = await conn.execute('SELECT 1 AS x FROM sessions WHERE token_hash = ? AND user_id = ? AND expires_at > NOW() LOCK IN SHARE MODE', [sha256(cookieOf(req)), u.id]);
      if (!alive) fail(401, 'Nicht angemeldet.', 'auth');
      if (!ws) fail(404, 'Werkstatt nicht gefunden.'); // deleted since the role was read
      if (base > Number(ws.rev)) base = 0; // from before the database was put back: what it has seen says nothing about these entries
      // the role once more: it was read before the change arrived, and a change can be under way for minutes. A member removed or made a
      // reader in the meantime must not finish it.
      const [[now]] = await conn.execute('SELECT role FROM members WHERE workshop_id = ? AND user_id = ? LOCK IN SHARE MODE', [id, u.id]);
      if (!now) fail(404, 'Werkstatt nicht gefunden.');
      if (now.role === 'reader' && role !== 'reader') readOnly();
      const old = clean.filter((o) => o.coll === 'prints' && o.value && o.value.booked !== true); let list = clean; let kept = false; let left = []; // (`left`: which entries of the request are not in the account as sent and are no conflict either; the browser needs it for the grams of a print two people ended)
      if (old.length) {
        const [rows] = await conn.query(`SELECT id, json, rev FROM items WHERE workshop_id = ? AND coll = 'prints' AND deleted = 0 AND id IN (${old.map(() => '?').join(',')}) FOR UPDATE`, [id, ...old.map((o) => o.id)]);
        const booked = new Map(); for (const r of rows) { try { const v = JSON.parse(r.json); if (v && v.booked === true) booked.set(String(r.id), { rev: Number(r.rev), value: v }); } catch { /* unreadable: nothing to protect */ } }
        list = keepBooked(clean, booked, base); left = list.filter((o) => o.held).map((o) => `prints/${o.id}`); if (left.length) kept = true;
      }
      let conflicts = [];
      if (base !== null) {
        // only entries written after `base` can conflict, so only those are read (and locked): mostly none
        // A sender from before the rows of deleted entries went (see dropEmpty): an entry without a row may be one of them. It is named
        // as deleted; the sender then asks for what is new, is told to load anew, and lays both together as with any deletion.
        const early = base > 0 && base < Number(ws.tidied);
        const ask = list.filter((o) => !o.held && o.coll !== 'settings'); const stored = new Map();
        for (const coll of new Set(ask.map((o) => o.coll))) {
          const ids = [...new Set(ask.filter((o) => o.coll === coll).map((o) => o.id))]; const rowOf = sameRow(ids);
          const [rows] = await conn.query(`SELECT id, json, rev, deleted, updated_by FROM items WHERE workshop_id = ? AND coll = ? AND rev > ? AND id IN (${ids.map(() => '?').join(',')}) FOR UPDATE`, [id, coll, early ? 0 : base, ...ids]);
          for (const r of rows) {
            const have = { rev: Number(r.rev), value: null, by: r.updated_by === null || r.updated_by === undefined ? null : Number(r.updated_by) };
            if (!Number(r.deleted) && r.json !== null) { try { have.value = JSON.parse(r.json); } catch { have.broken = true; /* unreadable: nothing to protect */ } }
            // The column compares without case and accents, so the row found for "P-1" may be called "p-1": it is still the row this
            // change would replace.
            for (const x of rowOf(String(r.id))) stored.set(`${coll}/${x}`, have);
          }
          if (early) for (const x of ids) if (!stored.has(`${coll}/${x}`)) stored.set(`${coll}/${x}`, { rev: Number(ws.tidied), value: null, by: null });
        }
        const out = sift(list, stored, base); list = out.write; conflicts = out.conflicts;
        // Left out because it equals the newer stored entry: the server kept its own, as with a booked print, and `kept` tells the
        // sender to load. It has to: that entry was written after its `base`, in a revision it has not seen, and when nothing of
        // the request is stored the revision in the answer alone (base + 1, as after a plain save) would not show that.
        if (out.same) { kept = true; left = [...left, ...out.left]; }
      }
      // nothing left to store (every change conflicted, or is what is stored already): no new revision
      if (!list.length) return { rev: Number(ws.rev), kept, conflicts, left, wrote: false };
      await checkRoom(conn, id, list);
      return { rev: await writeItems(conn, id, u.id, list), kept, conflicts, left, wrote: true };
    }));
    if (wrote) tell(id, { rev, by: u.id, client: kept ? '' : str(req.body?.client, 40) }); // kept: the sender has to load what the server kept as well
    res.json({ ok: true, rev, kept, ...(kept ? { left } : {}), ...(conflicts.length ? { conflicts } : {}) });
  }));

  // live channel: one small message per change, the browser then fetches what is new
  api.get('/workshops/:id/events', wrap(async (req, res) => {
    const { u, id } = await access(req);
    if (res.destroyed) return; // closed while the session was checked: its 'close' is over, nothing may be registered for it
    res.set({ 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache, no-transform', 'X-Accel-Buffering': 'no', Connection: 'keep-alive' }); res.flushHeaders();
    const set = listeners.get(id) ?? new Set(); listeners.set(id, set);
    // one account keeps at most forty channels here (windows and devices; a browser comes back by itself, so a low number makes them push each other out for ever) (the oldest gives way), so nobody can take the 200 of the workshop alone
    const mine = [...set].filter((x) => x.wbUser === Number(u.id)); for (const x of mine.slice(0, Math.max(0, mine.length - 39))) { x.wbStop(); x.end(); }
    // and at most eighty in all its workshops together: every channel is an open connection
    const all = [...listeners.values()].flatMap((x) => [...x]).filter((x) => x.wbUser === Number(u.id)); for (const x of all.slice(0, Math.max(0, all.length - 79))) { x.wbStop(); x.end(); }
    if (set.size >= 200) { res.end(); return; }
    // registered before anything is awaited: a stream that closes (or is ended by hangUp) in the meantime must not stay in the list
    let beat = null; set.add(res); res.wbUser = Number(u.id); res.wbSession = sha256(cookieOf(req));
    res.wbStop = () => { clearInterval(beat); set.delete(res); if (!set.size && listeners.get(id) === set) listeners.delete(id); };
    req.on('close', res.wbStop);
    // asked together with the session and the membership: one that was ended, or a member who was removed, between the check above
    // and `set.add` was not in the list yet when the others were hung up
    const row = await one('SELECT w.rev FROM workshops w JOIN sessions s ON s.token_hash = ? AND s.expires_at > NOW() JOIN members m ON m.workshop_id = w.id AND m.user_id = ? WHERE w.id = ?', [res.wbSession, u.id, id]);
    if (!set.has(res) || res.writableEnded) return;
    if (!row) { res.wbStop(); res.end(); return; }
    const rev = Number(row.rev);
    res.write(`data: ${JSON.stringify({ hello: true, rev })}\n\n`);
    beat = setInterval(() => line(res, ': ping\n\n'), 25_000);
  }));

  api.get('/workshops/:id/members', wrap(async (req, res) => {
    const { id, role } = await access(req);
    const members = await q('SELECT u.id, u.email, u.name, u.avatar_url, m.role FROM members m JOIN users u ON u.id = m.user_id WHERE m.workshop_id = ? ORDER BY FIELD(m.role, \'owner\', \'editor\', \'reader\'), u.name', [id]);
    const invites = role === 'owner' ? await q('SELECT email, role, expires_at FROM invites WHERE workshop_id = ? AND expires_at > NOW() ORDER BY BINARY email, expires_at', [id]) : [];
    res.json({ ok: true, role, members: members.map((m) => ({ id: Number(m.id), email: m.email, name: m.name, avatar: m.avatar_url, role: m.role })), invites: invites.filter((i, n) => i.email !== invites[n + 1]?.email).map((i) => ({ email: i.email, role: i.role })) }); // (while a second mail is on its way an address has two rows: the newer one counts)
  }));

  api.post('/workshops/:id/invites', wrap(async (req, res) => {
    const { u, id } = await access(req, 'owner'); await throttle(req, 'invite', 20);
    const email = str(req.body?.email).trim().toLowerCase(); const role = req.body?.role === 'reader' ? 'reader' : 'editor';
    if (!validEmail(email)) fail(400, 'Bitte eine gültige E-Mail-Adresse angeben.');
    // Private site: an address that is not on the list gets no account and no link, so its invitation would lead nowhere while the page
    // said it was sent. This tells a signed-in owner whether an address is listed; those are themselves on the list, and have to guess it whole.
    if (!allowed(email)) fail(403, 'Diese Seite ist privat, und diese Adresse ist nicht freigegeben. Der Betreiber muss sie zuerst freigeben, dann kannst du sie einladen.', 'private');
    if (!mailReady()) fail(503, 'Einladungen brauchen den Mailversand, der gerade nicht erreichbar ist.', 'no_mail');
    if (await one('SELECT 1 AS x FROM members m JOIN users u ON u.id = m.user_id WHERE m.workshop_id = ? AND u.email = ?', [id, email])) fail(409, 'Diese Person ist schon Mitglied.', 'exists');
    if (!(await mayInvite(u.id, id, email))) fail(429, 'An diese Adresse ging gerade erst eine E-Mail. Bitte in ein paar Minuten noch einmal.', 'rate');
    const token = crypto.randomBytes(32).toString('hex'); let earlier = [];
    // The column `invites.email` compares without accents (`é` as `e`), unlike `users.email`: every question for an address there also
    // asks for its exact letters (`BINARY`), or the invitation of one person ended, was counted as or withdrawn with that of another.
    try {
      await q('DELETE FROM invites WHERE expires_at < NOW()');
      earlier = await inTx(async (conn) => {
        // counted with the workshop's row locked, so invitations sent at the same moment cannot all pass; the address itself is left out: sending again needs no place of its own
        const [[ws]] = await conn.execute('SELECT id FROM workshops WHERE id = ? FOR UPDATE', [id]); if (!ws) fail(404, 'Werkstatt nicht gefunden.');
        const [[have]] = await conn.execute('SELECT (SELECT COUNT(*) FROM members WHERE workshop_id = ?) + (SELECT COUNT(DISTINCT BINARY email) FROM invites WHERE workshop_id = ? AND BINARY email <> ? AND expires_at > NOW()) AS n', [id, id, email]);
        if (Number(have.n) >= 20) fail(400, 'Mehr als 20 Mitglieder und Einladungen sind nicht möglich.');
        const [old] = await conn.execute('SELECT token_hash FROM invites WHERE workshop_id = ? AND email = ? AND BINARY email = ?', [id, email, email]);
        await conn.execute('INSERT INTO invites (token_hash, workshop_id, email, role, invited_by, expires_at) VALUES (?, ?, ?, ?, ?, DATE_ADD(NOW(), INTERVAL 7 DAY))', [sha256(token), id, email, role, u.id]);
        return old.map((x) => x.token_hash);
      });
    } catch (e) { await inviteBack(u.id, id, email); throw e; }
    const ws = await one('SELECT name FROM workshops WHERE id = ?', [id]);
    // what somebody else typed goes into a mail of ours only as a name
    const who = asName(u.name || u.email, u.email); const wsName = asName(ws?.name ?? '', 'Gemeinsame Werkstatt');
    try { await sendMail(email, `3Druckwerkbank: Einladung in die Werkstatt „${wsName}“`, `Hallo,\n\n${who} lädt dich in die Werkstatt „${wsName}“ ein (${role === 'reader' ? 'nur lesen' : 'mitarbeiten'}).\n\nMit diesem Link nimmst du die Einladung an (gültig sieben Tage). Melde dich dafür mit dieser E-Mail-Adresse an oder lege damit ein Konto an:\n${BASE_URL}/#/einladung/${token}\n\nWenn du die Person nicht kennst, ignoriere diese E-Mail.\n`); }
    catch (e) { await q('DELETE FROM invites WHERE token_hash = ?', [sha256(token)]); await inviteBack(u.id, id, email); logError('invite-mail', e); // (the allowance goes back, or the second try would be refused for five minutes)
      fail(502, `Die Einladung konnte nicht verschickt werden.${earlier.length ? ' Die frühere gilt weiter.' : ''}`, 'no_mail'); }
    // The link from before ends only now that the new one is on its way: ended first, one refusal of the mailbox left the person with a dead link and nothing else.
    if (earlier.length) await q(`DELETE FROM invites WHERE token_hash IN (${earlier.map(() => '?').join(',')})`, earlier);
    tell(id, { members: true }); res.json({ ok: true });
  }));

  api.post('/workshops/:id/invites/revoke', wrap(async (req, res) => {
    const { id } = await access(req, 'owner'); const email = str(req.body?.email).trim().toLowerCase();
    const r = await q('DELETE FROM invites WHERE workshop_id = ? AND email = ? AND BINARY email = ?', [id, email, email]);
    // accepted in this very moment: "withdrawn" would be wrong, the person is in
    if (!r.affectedRows && await one('SELECT 1 AS x FROM members m JOIN users u ON u.id = m.user_id WHERE m.workshop_id = ? AND u.email = ?', [id, email])) { tell(id, { members: true }); fail(409, 'Die Einladung wurde gerade schon angenommen. Die Person steht jetzt bei den Mitgliedern.', 'exists'); }
    res.json({ ok: true });
  }));

  // What the link from the invitation leads to, for the page that asks "accept?": the name of the workshop, who invites, and as what.
  // No session: the invited person may have no account yet, the token from the mail is the proof. Nothing is used up and nothing else
  // is told (no id, no members, not the invited address); a wrong, used or expired token is a plain 404.
  api.get('/invite/:token', wrap(async (req, res) => {
    await throttle(req, 'invsee', 30); // (the page asks when it opens and again after the sign-in)
    const token = str(req.params.token, 200);
    const inv = /^[a-f0-9]{64}$/.test(token) ? await one('SELECT w.name AS workshop, COALESCE(NULLIF(u.name, \'\'), u.email) AS inviter, i.role FROM invites i JOIN workshops w ON w.id = i.workshop_id LEFT JOIN users u ON u.id = i.invited_by WHERE i.token_hash = ? AND i.expires_at > NOW()', [sha256(token)]) : null;
    if (!inv) fail(404, 'Die Einladung ist ungültig oder abgelaufen.');
    res.json({ ok: true, workshop: String(inv.workshop), by: inv.inviter == null ? null : String(inv.inviter), role: inv.role === 'reader' ? 'reader' : 'editor' });
  }));

  /** An open invitation to the address of this account, if that address was confirmed: then being signed in proves the same as the link from the mail. */
  const openFor = async (u, id) => await one('SELECT i.token_hash, i.workshop_id, i.email, i.role FROM invites i JOIN users u ON u.email = i.email WHERE u.id = ? AND u.email_verified = 1 AND i.workshop_id = ? AND i.expires_at > NOW() ORDER BY i.expires_at DESC LIMIT 1', [u.id, id]);
  // What waits for the signed-in person, for the sheet "Werkstatt": a mail can end up among the spam, and nobody saw that one was sent.
  api.get('/invites/mine', wrap(async (req, res) => {
    const u = await requireUser(req);
    const rows = await q('SELECT i.workshop_id AS id, w.name AS workshop, COALESCE(NULLIF(f.name, \'\'), f.email) AS inviter, i.role FROM invites i JOIN users u ON u.email = i.email JOIN workshops w ON w.id = i.workshop_id LEFT JOIN users f ON f.id = i.invited_by WHERE u.id = ? AND u.email_verified = 1 AND i.expires_at > NOW() AND NOT EXISTS (SELECT 1 FROM members m WHERE m.workshop_id = i.workshop_id AND m.user_id = u.id) ORDER BY i.expires_at DESC LIMIT 50', [u.id]);
    res.json({ ok: true, invites: rows.filter((r, n) => rows.findIndex((x) => Number(x.id) === Number(r.id)) === n).map((r) => ({ id: Number(r.id), workshop: String(r.workshop), by: r.inviter == null ? null : String(r.inviter), role: r.role === 'reader' ? 'reader' : 'editor' })) });
  }));

  // the link from the invitation, or `workshop` for one of /invites/mine: only the account with the invited address can accept
  api.post('/invites/accept', wrap(async (req, res) => {
    const u = await requireUser(req); await throttle(req, 'accept', 20);
    const token = str(req.body?.token, 200), from = Number(req.body?.workshop);
    const inv = /^[a-f0-9]{64}$/.test(token) ? await one('SELECT token_hash, workshop_id, email, role FROM invites WHERE token_hash = ? AND expires_at > NOW()', [sha256(token)]) : !token && Number.isSafeInteger(from) && from > 0 ? await openFor(u, from) : null;
    if (!inv) fail(400, 'Die Einladung ist ungültig oder abgelaufen.');
    if (inv.email !== String(u.email).toLowerCase()) fail(403, 'Diese Einladung gilt für eine andere E-Mail-Adresse. Melde dich mit der eingeladenen Adresse an.', 'forbidden');
    // The invitation is used up first, and only whoever used it up becomes a member: one withdrawn since it was read above lets nobody in.
    // The workshop's row before both, as in the invitation itself: accepting behind a long save waits without holding anything.
    const there = await inTx(async (conn) => {
      const [[ws]] = await conn.execute('SELECT id FROM workshops WHERE id = ? FOR UPDATE', [inv.workshop_id]);
      const [[me]] = await conn.execute('SELECT role FROM members WHERE workshop_id = ? AND user_id = ?', [inv.workshop_id, u.id]);
      const [{ affectedRows: used }] = await conn.execute('DELETE FROM invites WHERE token_hash = ? AND expires_at > NOW()', [inv.token_hash]);
      if (me) return true; // in already, also by the same link a moment ago (a double click)
      if (!ws || used !== 1) fail(400, 'Die Einladung ist ungültig oder abgelaufen.');
      await conn.execute('INSERT INTO members (workshop_id, user_id, role) VALUES (?, ?, ?)', [inv.workshop_id, u.id, inv.role === 'reader' ? 'reader' : 'editor']);
      await conn.execute('DELETE FROM invites WHERE workshop_id = ? AND email = ? AND BINARY email = ?', [inv.workshop_id, inv.email, inv.email]); // a second mail to the same person: nothing is open any more
      return false;
    });
    tell(Number(inv.workshop_id), { members: true });
    res.json({ ok: true, id: Number(inv.workshop_id) });
    // Its owner gets a line: an invitation sent with a stolen session made a member who stays when all devices are signed out. By the
    // address that was invited, never by the name the person chose.
    if (there) return;
    const w = await one('SELECT w.name, u.email FROM workshops w JOIN users u ON u.id = w.owner_id WHERE w.id = ?', [inv.workshop_id]).catch(() => null);
    if (w) notice(req, String(w.email), 'member', { what: `${inv.email} ist jetzt in „${asName(String(w.name), 'eine deiner Werkstätten')}“ und darf ${inv.role === 'reader' ? 'nur lesen' : 'mitarbeiten'}` });
  }));

  api.post('/workshops/:id/members/:uid', wrap(async (req, res) => {
    const { u, id } = await access(req, 'owner'); const uid = Number(req.params.uid); const role = req.body?.role;
    if (uid === Number(u.id) || !['editor', 'reader'].includes(role)) fail(400, 'Diese Rolle lässt sich so nicht ändern.');
    await q('UPDATE members SET role = ? WHERE workshop_id = ? AND user_id = ? AND role <> \'owner\'', [role, id, uid]); tell(id, { members: true }); res.json({ ok: true });
  }));

  // the owner removes someone, or a member leaves
  api.post('/workshops/:id/members/:uid/remove', wrap(async (req, res) => {
    const { u, id, role } = await access(req); const uid = Number(req.params.uid);
    if (uid !== Number(u.id) && role !== 'owner') fail(403, 'Das darf nur die Eigentümerin oder der Eigentümer.', 'forbidden');
    if ((await roleOf(uid, id)) === 'owner') fail(400, 'Die Eigentümerin oder der Eigentümer kann die Werkstatt nicht verlassen.');
    await q('DELETE FROM members WHERE workshop_id = ? AND user_id = ?', [id, uid]); tell(id, { members: true, removed: uid }); hangUp(id, uid); res.json({ ok: true });
  }));
  const startTidy = () => { const run = () => void tidyDeleted().catch((e) => logError('deleted-entries', e)); setTimeout(() => { run(); setInterval(run, 24 * 60 * 60_000).unref(); }, 40 * 60_000).unref(); };
  return { access, tell, startTidy, tidyDeleted, removeWorkshop, sharedOwned, sharedCount, removeAccount, closeAll, hangUpUser, hangUpSession };
}
