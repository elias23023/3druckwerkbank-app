// node scripts/hausregeln-test.mjs [<repo>]   Hard rules of CLAUDE.md that had no guard: 9 (the address is written by navigate()),
// 22 (whoever ends sessions hangs up the live channel), 4 (the time marks of grams and hours come from stempel()), 12 (no component
// inside a component), 19 (every way on which an account leaves empties the private pictures). Static: it reads the source only, so
// it says nothing about behaviour. It fails when somebody breaks one of them at a NEW place. A place that is allowed is told by what
// it does (it keeps the state of the entry, a reload follows), or by a sentence of the rules that names it; never by a list of files.
// Then the run itself (docs/regeln/pruefen.md): `npm test` finds every test, says what it did not look at (NOTE), and can be set to
// another moment (UHR). For that it starts the runner for this one file; the inner run (HAUSREGELN_INNER) only says what it sees.
// <repo>: another copy of the project (to see a guard fail on a copy with a fault built in).
import fs from 'node:fs'; import path from 'node:path'; import { spawnSync } from 'node:child_process';
if (process.env.HAUSREGELN_INNER) { console.log('OK   inner run'); console.log(`NOTE inner run: ${new Date().getFullYear()} ${new Date(Date.now()).getFullYear()} ${new Date('2020-05-05T12:00:00Z').getFullYear()}`); process.exit(0); }
let bad = 0; const ok = (name, good, info = '') => { if (!good) bad += 1; console.log(`${good ? 'OK  ' : 'FAIL'} ${name} ${good ? '' : info}`); };
const root = path.resolve(process.argv[2] ?? path.join(import.meta.dirname, '..')); const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');
const src = fs.readdirSync(path.join(root, 'src'), { recursive: true }).map((f) => `src/${String(f).replace(/\\/g, '/')}`).filter((f) => /\.tsx?$/.test(f)).sort();
/** every line of the files that matches, as { f, i (from 0), z, all (the lines of its file) } */
const lines = (files, re) => files.flatMap((f) => { const all = read(f).split('\n'); return all.map((z, i) => ({ f, i, z, all })).filter((x) => re.test(x.z)); });
const at = (x) => `${x.f}:${x.i + 1}`;
/** is the line inside the function `name` that starts at column 0 of its file? (up to the next line that starts with "}") */
const inside = (x, name) => { let a = x.i; while (a >= 0 && !/^\S/.test(x.all[a])) a -= 1; return a >= 0 && new RegExp(`^(?:export )?(?:async )?function ${name}\\(`).test(x.all[a]); };
ok('the source is where this test looks for it', src.length > 200 && ['src/router.ts', 'src/App.tsx', 'src/store.ts', 'src/lib/cloud.ts', 'src/lib/verlauf.ts', 'src/lib/zurueck.ts'].every((f) => src.includes(f)), `${src.length} files`);

// ---- rule 9: „Immer navigate(), nie location.hash setzen: Ein offener Bogen ist ein Eintrag im Verlauf.“ ----
// location.hash is written by navigate() itself; as the way out where the history cannot be written (in the `catch` of a replace); or
// right before a reload (nothing of the page survives it).
let found = lines(src, /\blocation\.hash\s*=(?!=)/);
let wrong = found.filter((x) => !(x.f === 'src/router.ts' && inside(x, 'navigate')) && !/\btry\s*\{[^}]*(?:history\.replaceState|location\.replace)\([^}]*\}\s*catch\s*\{[^}]*\blocation\.hash\s*=/.test(x.z) && !/\blocation\.hash\s*=[^;]*;\s*location\.reload\(\)/.test(x.z));
ok('rule 9: location.hash is set by navigate() only (or where the history cannot be written, or before a reload)', found.some((x) => x.f === 'src/router.ts') && wrong.length === 0, wrong.map(at).join(', ') || 'navigate() no longer sets it: this test reads the wrong lines');
// a new entry is pushed only for an open sheet or the open search (docs/regeln/oberflaeche.md: „Ein offener Bogen und die offene Suche
// sind je ein Eintrag im Verlauf (src/lib/verlauf.ts)“)
found = lines(src, /\bhistory\.pushState\(/); wrong = found.filter((x) => x.f !== 'src/lib/verlauf.ts');
ok('rule 9: only the history of the sheets pushes an entry of its own', found.length >= 1 && wrong.length === 0, wrong.map(at).join(', '));
// an entry is replaced by navigate() (from a sheet) and by the way back (oberflaeche.md: „Zurück-Marken gehen über zurueckZu()
// (src/lib/zurueck.ts), nie über navigate()“); nothing else leaves the page
found = lines(src, /\blocation\.replace\(/); wrong = [...found.filter((x) => !(x.f === 'src/router.ts' && inside(x, 'navigate')) && !(x.f === 'src/lib/zurueck.ts' && inside(x, 'zurueckZu'))), ...lines(src, /\blocation\.assign\(|\blocation\.href\s*=(?!=)/)];
ok('rule 9: location.replace() only in navigate() and zurueckZu(), location.assign() and location.href nowhere', found.length >= 2 && wrong.length === 0, wrong.map(at).join(', '));
// the state of an entry carries the mark of the open sheet (verlauf.ts) and where the entry came from (zurueck.ts). Whoever rewrites
// an entry keeps that state, or reloads the page right after; only the history of the sheets itself takes its own mark away.
found = lines(src, /\bhistory\.replaceState\(/);
wrong = found.filter((x) => x.f !== 'src/lib/verlauf.ts' && !/\bhistory\.replaceState\(\s*(?:history\.state\b|\{\s*\.\.\.\(?history\.state\b)/.test(x.z) && !/\blocation\.reload\(\)/.test(`${x.z}\n${x.all[x.i + 1] ?? ''}`));
ok('rule 9: an entry of the history is rewritten with its state kept, or the page is reloaded right after', found.length >= 4 && wrong.length === 0, wrong.map(at).join(', '));
// the links of the mails (new password, confirmation, invitation): the token leaves the address and the history, the entry is replaced
{ const app = read('src/App.tsx'); const links = ['konto\\/reset', 'konto\\/bestaetigen', 'einladung'].map((name) => app.split('\n').find((z) => z.includes(`/^#\\/${name}\\/`)) ?? '');
  ok('rule 9: each of the three links from a mail replaces its entry before anything opens (linkFort)', /\nfunction linkFort\(\) \{ try \{ history\.replaceState\(history\.state, '', '#\/start'\); \} catch \{ navigate\(\{ world: 'start' \}\); \} \}\n/.test(app) && links.every((z) => /\)\)\) \{ linkFort\(\); (?:st\.openSheet|einladungZeigen)\(/.test(z)), links.map((z) => z.trim().slice(0, 90)).join(' | ')); }

// ---- rule 22: „Wer Sitzungen beendet, trennt auch den Live-Kanal (ws.hangUpUser, ws.hangUpSession).“ ----
// docs/regeln/zugang.md: „… ruft gleich danach …“: within the next lines. Not meant: sessions that ran out by themselves, and the session
// a function has just made itself and takes back (it never had a channel).
{ const server = fs.readdirSync(path.join(root, 'server')).filter((f) => f.endsWith('.js')).sort().map((f) => `server/${f}`);
  found = lines(server, /DELETE FROM sessions\b(?! WHERE expires_at)|DELETE FROM \$\{\w+\}|DELETE FROM users\b/).filter((x) => !/const stepName = /.test(x.z));
  wrong = found.filter((x) => !/hangUp(?:User|Session)\(/.test(x.all.slice(x.i, x.i + 6).join('\n')) && !/INSERT INTO sessions\b/.test(x.all.slice(Math.max(0, x.i - 4), x.i).join('\n')));
  ok('rule 22: every place that deletes sessions or an account hangs up the live channel within the next lines', found.length >= 6 && wrong.length === 0, wrong.map(at).join(', ') || `${found.length} places found`); }

// ---- rule 4: „Eine Aktion, die Gramm oder Druckerstunden ändert, setzt ihre Zeitmarke mit stempel()“ ----
{ const MARKS = 'weighedAt|drawnAt|heldAt|hoursSetAt';
  found = lines(src, new RegExp(`\\b(?:${MARKS})\\s*(?::|=(?!=))`)).flatMap((x) => [...x.z.matchAll(new RegExp(`\\b(?:${MARKS})\\s*(?::|=(?!=))\\s*([^,;})\\n]{0,40})`, 'g'))].map((m) => ({ ...x, value: m[1].trim(), text: m[0] })));
  wrong = found.filter((x) => !/^stempel\b/.test(x.value));
  ok('rule 4: the marks of grams and hours (weighedAt, drawnAt, heldAt, hoursSetAt) are written from stempel() only', found.length >= 5 && wrong.length === 0, wrong.map((x) => `${at(x)} ${x.text}`).slice(0, 8).join(' | ') || `${found.length} places found`);
  // druckbuchung.ts writes the stamp it is given: the store gives it stempel()
  const calls = lines(['src/store.ts'], /\bbuche\(/); ok('rule 4: the store books every print with stempel()', calls.length >= 1 && calls.every((x) => /\bbuche\([^;]*, stempel\(\)\)/.test(x.z)) && /import \{ stempel \} from '\.\/lib\/serverzeit';/.test(read('src/store.ts')), calls.map(at).join(', ')); }

// ---- rule 12: „Nie eine Komponente innerhalb einer Komponente anlegen: Fokus und Druck gehen verloren.“ ----
// An approximation: a function or arrow with a capital name, declared indented (inside another function), and used as <Name …> in the
// same file. (A function that builds a component once, like `lazyPart` in src/ui/Lazy.tsx, returns it and never renders it itself.)
{ const inner = src.filter((f) => f.endsWith('.tsx')).flatMap((f) => { const text = read(f); return text.split('\n').flatMap((z, i) => {
    const m = /^\s+(?:function\s+([A-Z][A-Za-z0-9]*)\s*[(<]|(?:const|let)\s+([A-Z][A-Za-z0-9]*)\s*=\s*(?:\([^)]*\)|[a-z]\w*)\s*(?::[^=]+)?=>|(?:const|let)\s+([A-Z][A-Za-z0-9]*)\s*=\s*(?:memo|forwardRef|React\.memo|React\.forwardRef)\()/.exec(z);
    const name = m?.[1] ?? m?.[2] ?? m?.[3]; return name && new RegExp(`<${name}[\\s/>]`).test(text) ? [`${f}:${i + 1} ${name}`] : []; }); });
  ok('rule 12: no component is declared inside another function and rendered there', inner.length === 0, inner.join(', ')); }

// ---- rule 19: „public/sw.js nie löschen oder umbenennen. Jeder Weg, auf dem ein Konto geht, ruft clearFileCache auf.“ ----
{ ok('rule 19: public/sw.js is there', fs.existsSync(path.join(root, 'public/sw.js')));
  // cloud.ts cut at every declaration that starts at column 0. A part in which the account is taken out of the state (`user: null`)
  // empties the pictures itself (forgetFiles, the one way to clearFileCache there); the ways back to the gate do it before they reload.
  const cloud = read('src/lib/cloud.ts'); const parts = cloud.split(/\n(?=(?:export )?(?:async )?function \w|(?:export )?const \w+ = )/).map((t) => ({ name: /^(?:export )?(?:async )?(?:function|const) (\w+)/.exec(t)?.[1] ?? '(head)', t: t.replace(/^let auth: AuthState = .*$/m, '') }));
  const leaves = parts.filter((p) => /\buser: null\b/.test(p.t)); const without = [...leaves, ...parts.filter((p) => ['leavePrivate', 'backToGate'].includes(p.name))].filter((p) => !/\bforgetFiles\(\)/.test(p.t));
  ok('rule 19: every function of cloud.ts that takes the account out of the state empties the private pictures (forgetFiles)', leaves.length >= 4 && parts.filter((p) => ['leavePrivate', 'backToGate'].includes(p.name)).length === 2 && without.length === 0 && /const forgetFiles = \(\): Promise<void> => clearFileCache\(\);/.test(cloud), without.map((p) => p.name).join(', ') || leaves.map((p) => p.name).join(', ')); }

// ---- the run itself: „npm test findet ihn von selbst“, „Was ein System nicht prüfen kann, meldet er als NOTE“ (docs/regeln/pruefen.md) ----
{ const DIR = import.meta.dirname, runner = path.join(DIR, 'alle-tests.mjs'); // (under `UHR=… npm test` this test runs with the moved clock itself: the runner it starts gets the plain one and sets its own)
  const run = (args, env = {}) => { const r = spawnSync(process.execPath, [runner, ...args], { env: { ...process.env, NODE_OPTIONS: (process.env.NODE_OPTIONS ?? '').replace(/--import \S*uhr-vor\.mjs/g, '').trim(), ...env }, encoding: 'utf8' }); return { code: r.status, out: `${r.stdout}${r.stderr}` }; };
  // (a test in a folder the runner does not read passed for months by never running: scripts/bildwelt/katalog-test.mjs)
  const all = fs.readdirSync(DIR, { recursive: true }).map((f) => String(f).replace(/\\/g, '/')).filter((f) => f.endsWith('-test.mjs')).sort();
  const list = run(['--liste']); const runs = list.out.split('\n').map((z) => z.trim()).filter(Boolean), named = runs.filter((z) => z.startsWith('not run ')).map((z) => /^not run ([^:]+): \S/.exec(z)?.[1]);
  const lost = all.filter((f) => !runs.includes(f) && !named.includes(f));
  ok('the run: every *-test.mjs under scripts/ is run by `npm test`, or named there with the reason why not', list.code === 0 && all.length > 100 && runs.includes('hausregeln-test.mjs') && lost.length === 0, lost.join(', ') || list.out.slice(0, 200));
  const inner = run(['hausregeln-test'], { HAUSREGELN_INNER: '1', UHR: '2031-07-01T12:00:00+02:00' });
  ok('the run: the NOTE of a test that passed is shown before the last line, and the last line counts it', inner.code === 0 && /\n1 note \(not checked here, or a known finding that is still there\):\n {2}hausregeln-test\.mjs: NOTE inner run: /.test(inner.out) && /\n1 of 1 test files passed, 1 checks, 1 note, \d+ s, clock set to 2031-07-01T12:00:00\+02:00, time zone \S+\s*$/.test(inner.out), inner.out.slice(-400));
  ok('the run: with UHR the clock of a test starts at that moment (new Date(), Date.now()); a date that is given stays', /NOTE inner run: 2031 2031 2020\n/.test(inner.out), inner.out.slice(-400));
  const nie = run(['hausregeln-test'], { HAUSREGELN_INNER: '1', UHR: 'morgen' }); ok('the run: a UHR that is no moment stops the run before any test', nie.code === 2 && /is no moment/.test(nie.out) && !/passed/.test(nie.out), nie.out.slice(-200)); }

// ---- the run on GitHub (.github/workflows/pruefen.yml): it checks and never delivers, so it holds no key and keeps none ----
{ const wf = read('.github/workflows/pruefen.yml'); const n = (re) => (wf.match(re) ?? []).length; const schnell = wf.slice(wf.indexOf('\n  schnell:'), wf.indexOf('\n  server:')), server = wf.slice(wf.indexOf('\n  server:'));
  ok('GitHub: read-only, no secret, and no checkout leaves its credentials behind', /\npermissions:\n  contents: read\n(?! )/.test(wf) && n(/\bpermissions:/g) === 1 && !/secrets\.|github\.token|GITHUB_TOKEN/.test(wf) && n(/uses: actions\/checkout@/g) >= 2 && n(/uses: actions\/checkout@\S+\n\s+with:\n\s+persist-credentials: false\n/g) === n(/uses: actions\/checkout@/g), `${n(/uses: actions\/checkout@/g)} checkouts, ${n(/persist-credentials: false/g)} without credentials`);
  // (npm test runs before the build there and can only note that there is none: the packages are read by a step after it)
  const order = ['run: npm test\n', 'run: npm run build\n', 'run: node scripts/csp-test.mjs\n'].map((z) => schnell.indexOf(z));
  ok('GitHub: the tests, then the build, then csp-test once more against the build; every folder of scripts is parsed', order[0] > 0 && order[0] < order[1] && order[1] < order[2] && /for f in scripts\/\*\.mjs scripts\/\*\.cjs scripts\/\*\/\*\.mjs; do node --check "\$f"; done/.test(schnell), order.join());
  ok('GitHub: a failed run with the server shows the end of its log', /\n {6}- name: [^\n]+\n {8}if: failure\(\)\n {8}run: [^\n]*\/tmp\/ws-lokal\/server\.log/.test(server) && /const ende = \(code\) => \{[^\n]*if \(code\) zeigeLogs\(\); fs\.rmSync\(T,/.test(fs.readFileSync(path.join(import.meta.dirname, 'mail-test.mjs'), 'utf8'))); }

console.log(bad ? `${bad} failed` : 'all passed'); process.exit(bad ? 1 : 0);
