/**
 * Passwords: who may have one computed next (the line), the thread that computes them, and the short list of passwords nobody may
 * choose. No request object, no database: server/index.js brings those. Test: scripts/passwoerter-test.mjs
 */
import { Worker } from 'node:worker_threads';
import bcrypt from 'bcryptjs';

/**
 * bcrypt in a thread of its own. If the thread cannot start or dies (a host that allows no more threads), the hash is computed on
 * the main thread as before: slower for the others, but nobody is kept from signing in. After three such faults it is not tried again.
 * One that neither answers nor ends within `ms` counts as dead too: the line behind it would stand for ever.
 */
export function makeHasher(file = new URL('./hash-arbeiter.js', import.meta.url), onFault = () => {}, ms = 30_000) {
  let worker = null; let faults = 0; let n = 0; const open = new Map(); // n -> { what, pw, arg, resolve, reject }
  // A half character (a lone surrogate, "\ud800" in JSON) sends bcryptjs into an endless array: seconds of standstill and gigabytes for one
  // request without an account. Every password passes here, so here it becomes the replacement character, the same when set and when asked.
  const whole = (pw) => String(pw).toWellFormed();
  const here = (j) => { (j.what === 'hash' ? bcrypt.hash(j.pw, j.arg) : bcrypt.compare(j.pw, j.arg)).then(j.resolve, j.reject); };
  const fault = (e, w) => {
    if (w && w !== worker) return; // the exit that follows an error is the same fault
    worker = null; faults += 1; onFault(e); const left = [...open.values()]; open.clear(); left.forEach((j) => { clearTimeout(j.late); here(j); });
  };
  const start = () => {
    if (worker || faults >= 3) return worker;
    try {
      const w = new Worker(file); worker = w;
      w.on('message', ({ n: k, out, bad }) => { const j = open.get(k); if (!j) return; open.delete(k); clearTimeout(j.late); if (!open.size) w.unref(); if (bad) j.reject(new Error('hash')); else j.resolve(out); }); // (what the thread could not compute is not tried again here, where everybody would wait)
      w.on('error', (e) => fault(e, w)); w.on('exit', () => fault(new Error('exit'), w));
      w.unref(); // after the listeners (they take it back): an idle thread never keeps the process alive
    } catch (e) { fault(e, null); }
    return worker;
  };
  const run = (what, pw, arg) => new Promise((resolve, reject) => {
    const j = { what, pw: whole(pw), arg, resolve, reject }; const w = start(); if (!w) return here(j);
    n += 1; open.set(n, j); w.ref(); w.postMessage({ n, what, pw: j.pw, arg });
    j.late = setTimeout(() => { void w.terminate(); fault(new Error('silent'), w); }, ms);
  });
  return { hash: (pw, cost) => run('hash', pw, cost), compare: (pw, hash) => run('compare', pw, hash), threaded: () => !!worker };
}

export const LINE_MAX = 40; const LINE_KEPT = 10; const LINE_EACH = 4; const LINE_NET = 12;
/**
 * Hashes are computed one at a time, in the order of the line. At most forty wait, four per connection and twelve per wider network
 * (an IPv6 customer has a /48 full of /64 networks, each looked like a connection of its own).
 * `known`: a browser that has signed in to this address before, or somebody already signed in. The last ten places are kept for
 * them and they stand in front, or a stranger who types wrong passwords from many connections keeps the owner outside.
 * `turn` throws `refuse()` when there is no place.
 */
export function makeLine(refuse) {
  const line = []; let busy = false;
  const next = () => { if (busy || !line.length) return; busy = true; line[0].go(); };
  return {
    size: () => line.length,
    async turn({ key, net = key, known = false }, fn) {
      if (line.length >= (known ? LINE_MAX : LINE_MAX - LINE_KEPT) || line.filter((x) => x.key === key).length >= LINE_EACH || line.filter((x) => x.net === net).length >= LINE_NET) refuse();
      const me = { key, net, known }; const turn = new Promise((go) => { me.go = go; });
      // behind the one being computed and behind the known ones already waiting
      let at = line.length; if (known) { at = busy ? 1 : 0; while (at < line.length && line[at].known) at += 1; }
      line.splice(at, 0, me); next(); await turn;
      try { return await fn(); } finally { line.splice(line.indexOf(me), 1); busy = false; next(); }
    },
  };
}

/**
 * The passwords every list of tried passwords begins with, from eight letters up, German ones and the name of this app included.
 * Asked only when a password is SET: whoever has one of them today still gets in.
 */
const COMMON = new Set(`12345678 123456789 1234567890 12345678910 0123456789 0987654321 987654321 9876543210 87654321 11111111 111111111 1111111111 00000000 000000000 0000000000 22222222 33333333 44444444 55555555 66666666 77777777 88888888 99999999
11223344 1122334455 12341234 12344321 123123123 123321123 147258369 159753456 101010101 123454321 789456123 741852963 112233445566 121212121 12121212 13131313 69696969 10203040 1234554321 123456781 123456123 123456654321 11112222 19871987 19901990 20202020 20242024 20252025 20262026 20272027
password password1 password12 password123 password1234 password! password1! passw0rd p@ssword p@ssw0rd passwort passwort1 passwort12 passwort123 passwort1234 passwort! passwort1! passw0rt passwörter meinpasswort neuespasswort geheimnis geheim12 geheim123 geheim1234 geheimpasswort kennwort kennwort1 kennwort123
qwertyui qwertyuiop qwerty12 qwerty123 qwerty1234 qwerty12345 qwerty123456 qwertzui qwertzuiop qwertz12 qwertz123 qwertz1234 qwertzuiopü 1q2w3e4r 1q2w3e4r5t 1qaz2wsx 1qay2wsx q1w2e3r4 q1w2e3r4t5 q2w3e4r5 qazwsxedc qaywsxedc zaq12wsx asdfghjk asdfghjkl asdfghjklö asdf1234 asdfasdf 1234qwer qwer1234 qwerqwer 123qweasd yxcvbnm1 yxcvbnm123 zxcvbnm1 zxcvbnm123 zxcvbnm, abcdefgh abcdefghi abcdefg1 abcd1234 abc12345 abc123456 abc123abc a1b2c3d4 aa123456 aa12345678 a12345678 a123456789 aaaaaaaa
iloveyou iloveyou1 iloveyou2 ichliebedich ichliebedich1 ichliebedich123 iloveyou123 princess princess1 sunshine sunshine1 football football1 baseball basketball fussball fussball1 fussball123 superman superman1 batman123 starwars starwars1 pokemon1 pokemon123 dragon123 monkey123 michelle michael1 jennifer jessica1 jonathan alexander alexandra christian sebastian stefanie stephanie benjamin maximilian elisabeth katharina charlotte victoria samantha veronica dominik1 daniel123 thomas123 andreas1 patricia
schatz123 schatzi1 schatzi123 hallo123 hallo1234 hallo12345 hallohallo halloduda hallowelt helloworld hello123 hello1234 sommer123 sommer2024 sommer2025 sommer2026 winter123 winter2024 winter2025 winter2026 frühling herbst123 summer123 welcome1 welcome123 willkommen willkommen1 willkommen123 letmein1 letmein123 trustno1 whatever changeme changeme1 changeme123 administrator admin123 admin1234 admin12345 adminadmin master123 computer computer1 internet internet1 internet123 samsung1 samsung123 test1234 test12345 test123456 testtest testtest1 testpasswort default1 access14 mustang1 corvette mercedes mercedes1 porsche1 porsche911 ferrari1 bayern123 bayernmuenchen fcbayern schalke04 borussia borussia09 deutschland deutschland1 österreich oesterreich schweiz1 hamburg1 berlin123 muenchen marlboro liverpool liverpool1 arsenal1 chelsea1 butterfly chocolate schokolade spiderman nintendo minecraft minecraft1 blink182 metallica slipknot1 lovelove
werkbank werkbank1 werkbank123 werkstatt werkstatt1 werkstatt123 3druckwerkbank druckwerkbank 3dprinter 3dprinting 3ddrucker 3ddrucker1 3ddruck123 bambulab bambulab1 bambulab123`.split(/\s+/).filter(Boolean));
/** Capitals do not save it ("Passwort123" is tried right after "passwort123"), nor one sign over and over. */
export const tooCommon = (pw) => { const p = String(pw).normalize('NFC').toLowerCase(); return COMMON.has(p) || /^(.)\1*$/su.test(p); };
export const COMMON_COUNT = COMMON.size;
