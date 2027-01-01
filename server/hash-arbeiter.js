/**
 * The worker thread that computes password hashes (started by passwoerter.js). One hash takes about 0.3 s of pure arithmetic; on the
 * main thread every other request of the server waited for it. Only `bcryptjs`, no database, no file.
 */
import { parentPort } from 'node:worker_threads';
import bcrypt from 'bcryptjs';

parentPort?.on('message', ({ n, what, pw, arg }) => {
  try { parentPort.postMessage({ n, out: what === 'hash' ? bcrypt.hashSync(pw, arg) : bcrypt.compareSync(pw, arg) }); }
  catch { parentPort.postMessage({ n, bad: true }); } // no message text: it could carry the input
});
// loaded and listening: from here on a fault of this thread belongs to the input it computes (see makeHasher)
parentPort?.postMessage({ ready: true });
