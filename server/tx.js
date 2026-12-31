/**
 * One transaction on a connection of its own, with an end. Test: scripts/tx-test.mjs
 */
export const TX_MS = 60_000; // longer than the database itself lets a statement wait for a lock (50 s)

/**
 * `fn(conn)` between begin and commit; an error rolls back and is passed on. A connection that went silent without closing never
 * answers, and whoever waits for it waits for ever: the line of a workshop (`oneByOne` in workshops.js) stood until the next start.
 * After `ms` it is thrown away and the database is told to end its side too, or that side keeps the rows locked. The caller gets
 * "ask again" (503 `db`), as after any lost connection: whether the last commit got through is not known then either.
 */
export async function inTransaction(pool, fn, ms = TX_MS) {
  let conn = null; let over = false; let late;
  const limit = new Promise((_, reject) => {
    late = setTimeout(() => {
      over = true;
      if (conn) { const id = Number(conn.threadId); try { conn.destroy(); } catch { /* closed */ } if (id > 0) pool.query({ sql: `KILL ${id}`, timeout: 5000 }).catch(() => { /* gone by itself */ }); }
      reject(Object.assign(new Error('transaction timeout'), { code: 'PROTOCOL_SEQUENCE_TIMEOUT' }));
    }, ms);
  });
  const work = (async () => {
    conn = await pool.getConnection();
    if (over) return void conn.release(); // it came after the end: nothing was begun on it
    try { await conn.beginTransaction(); const r = await fn(conn); await conn.commit(); return r; }
    catch (e) { if (!over) { try { await conn.rollback(); } catch { /* closed */ } } throw e; }
    finally { if (!over) conn.release(); }
  })();
  try { return await Promise.race([work, limit]); } finally { clearTimeout(late); }
}
