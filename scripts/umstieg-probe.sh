#!/usr/bin/env bash
# scripts/umstieg-probe.sh <commit, der heute live läuft>        (what /api/health of the live site names as "stand"; no default:
#   a default would rehearse the move from a state that is no longer live, and say "all good")
#   Rehearses the evening on which the live site changes to the state of this folder (docs/Umstieg-Hauptseite.md): the OLD server with
#   a filled database, the NEW one on top of it, everything compared, then the way back to the old one, then forward again. Folders
#   and settings are laid out as at Hostinger (config.php, privat.json, werkbank-files). Run it again whenever a table or a column is added.
#   Not covered: uploading and building at Hostinger, the CDN, the real mailbox, the Bambu cloud, the real data.
#
#   Needs: a running MariaDB with root access (scripts/ws-lokal.sh starts one), server/node_modules, and npm for the packages of the
#   old commit. Everything lies in a folder of its own that goes away at the end (UMSTIEG_BEHALTEN=1 keeps it), the database is
#   UMSTIEG_DB (default wb_umstieg_probe), the port UMSTIEG_PORT (default 3151).
set -euo pipefail
cd "$(dirname "$0")/.."
[ -n "${1:-}" ] || { echo "Abbruch: Der Stand der Hauptseite fehlt (Feld „stand“ in ihrem /api/health), z. B. bash scripts/umstieg-probe.sh 733f952" >&2; exit 1; }
ALT="$(git rev-parse --verify --short "$1^{commit}")"; export REPO="$PWD" ALT DB="${UMSTIEG_DB:-wb_umstieg_probe}" PORT="${UMSTIEG_PORT:-3151}"
[[ "$DB" =~ ^[a-z0-9_]{3,30}$ ]] || { echo "Abbruch: UMSTIEG_DB nur aus Kleinbuchstaben, Ziffern und _" >&2; exit 1; }
mariadb -uroot -e 'select 1' >/dev/null 2>&1 || { echo "Abbruch: Es läuft keine MariaDB mit root-Zugang (bash scripts/ws-lokal.sh startet eine)." >&2; exit 1; }
export T; T="$(mktemp -d)"; chmod 700 "$T"; DOM="$T/host/domains/3druckwerkbank.com"
weg() { for f in "$T"/pid-*; do [ -f "$f" ] && kill "$(cat "$f")" 2>/dev/null || true; done; mariadb -uroot -e "DROP DATABASE IF EXISTS $DB; DROP USER IF EXISTS '$DB'@'127.0.0.1'; DROP USER IF EXISTS '$DB'@'localhost'" || true; [ -n "${UMSTIEG_BEHALTEN:-}" ] && echo "Ordner bleibt: $T" || rm -rf "$T"; }
trap weg EXIT
mkdir -p "$DOM/nodejs-alt" "$DOM/nodejs-neu" "$DOM/werkbank-private"
git archive "$ALT" server | tar -x -C "$DOM/nodejs-alt" --strip-components=1
cp server/*.js server/package.json server/package-lock.json "$DOM/nodejs-neu/"; ln -s "$PWD/server/node_modules" "$DOM/nodejs-neu/node_modules"
if cmp -s "$DOM/nodejs-alt/package-lock.json" server/package-lock.json; then ln -s "$PWD/server/node_modules" "$DOM/nodejs-alt/node_modules"; else (cd "$DOM/nodejs-alt" && npm ci --omit=dev --no-audit --no-fund --loglevel=error); fi
# the surface plays no part here: one page with a build id is enough for both
for w in alt neu; do rm -rf "$DOM/nodejs-$w/public"; mkdir -p "$DOM/nodejs-$w/public"; echo "<!doctype html><meta name=\"wb-stand\" content=\"$w\">" > "$DOM/nodejs-$w/public/index.html"; done
echo "Probe: $ALT, darauf der Stand dieses Ordners ($(git rev-parse --short HEAD)$([ -z "$(git status --porcelain -- server)" ] || echo +))"
cat > "$T/probe.mjs" <<'NODE'
import fs from 'node:fs'; import path from 'node:path'; import crypto from 'node:crypto'; import { spawn, execFileSync } from 'node:child_process'; import { createRequire } from 'node:module';
const { REPO, T, DB, PORT } = process.env; const DOM = `${T}/host/domains/3druckwerkbank.com`, H = `http://localhost:${PORT}`;
const { grosseWerkstatt } = await import(`${REPO}/scripts/daten-gross.mjs`); const wait = (ms) => new Promise((r) => { setTimeout(r, ms); }); const sha = (b) => crypto.createHash('sha256').update(b).digest('hex'); const zahl = () => crypto.randomBytes(32).toString('hex');
const sql = (s, db = DB) => execFileSync('mariadb', ['-uroot', '-N', '-B', ...(db ? [db] : [])], { input: s, maxBuffer: 1 << 30 }).toString().trim();
let bad = 0; const ok = (name, good, info = '') => { if (!good) bad += 1; console.log(`${good ? 'ok  ' : 'FAIL'} ${name}${info && !good ? `   ${info}` : ''}`); return good; };
// ---- the site as it is laid out at Hostinger, with made-up secrets ----
const pw = `Probe-${crypto.randomBytes(9).toString('base64url')}`, dbPass = crypto.randomBytes(18).toString('hex'); const hash = createRequire(`${REPO}/server/index.js`)('bcryptjs').hashSync(pw, 12); const wer = (n) => `${n}@example.com`; const namen = ['inhaber', 'mara', 'leser', 'alt'];
fs.writeFileSync(`${DOM}/werkbank-private/config.php`, `<?php\nreturn [\n 'db_name' => '${DB}', 'db_user' => '${DB}', 'db_pass' => '${dbPass}',\n 'base_url' => 'https://werkbank.example', 'app_secret' => '${zahl()}',\n];\n`, { mode: 0o600 });
fs.writeFileSync(`${DOM}/werkbank-private/privat.json`, JSON.stringify({ emails: [...namen, 'neu'].map(wer), accounts: namen.map((n) => ({ email: wer(n), password_hash: hash })) }), { mode: 0o600 });
sql(`DROP DATABASE IF EXISTS ${DB}; CREATE DATABASE ${DB} CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci; ${['127.0.0.1', 'localhost'].map((h) => `CREATE USER IF NOT EXISTS '${DB}'@'${h}' IDENTIFIED BY '${dbPass}'; ALTER USER '${DB}'@'${h}' IDENTIFIED BY '${dbPass}'; GRANT ALL ON ${DB}.* TO '${DB}'@'${h}';`).join(' ')}`, '');
let kid = null; const start = (w) => { const fd = fs.openSync(`${T}/log-${w}.txt`, 'a'); kid = spawn(process.execPath, ['index.js'], { cwd: `${DOM}/nodejs-${w}`, env: { PATH: process.env.PATH, HOME: `${T}/host`, PORT }, stdio: ['ignore', fd, fd] }); fs.writeFileSync(`${T}/pid-server`, String(kid.pid)); };
const stop = async () => { const k = kid; kid = null; if (k && k.exitCode === null) { const over = new Promise((r) => { k.on('exit', r); }); k.kill(); await over; } };
const mk = (cookie = '') => { const f = async (p, { json, raw, name } = {}) => { const r = await fetch(`${H}/api${p}`, { method: json || raw ? 'POST' : 'GET', headers: { Origin: H, ...(json ? { 'Content-Type': 'application/json' } : {}), ...(raw ? { 'Content-Type': 'application/octet-stream', 'X-File-Name': name } : {}), ...(cookie ? { Cookie: cookie } : {}) }, body: raw ?? (json ? JSON.stringify(json) : undefined) });
  for (const c of r.headers.getSetCookie()) { const [n, v] = c.split(';')[0].split('='); const m = new Map(cookie.split('; ').filter(Boolean).map((x) => x.split('='))); if (v) m.set(n, v); else m.delete(n); cookie = [...m].map((x) => x.join('=')).join('; '); }
  const b = Buffer.from(await r.arrayBuffer()); let j = null; try { j = JSON.parse(b.toString()); } catch { /* a file */ } return { s: r.status, j, b }; }; f.cookie = () => cookie; return f; };
/** Up, and its start is through (asked with a session: a private site tells a stranger less). */
const bereit = async (cookie, ms = 40_000) => { const from = Date.now(); let first = 0; while (Date.now() - from < ms) { try { const r = await mk(cookie)('/health'); if (!first) first = Date.now() - from; if (r.s === 200 && (r.j.started === true || (!cookie && r.j.db !== false))) return { first, all: Date.now() - from, j: r.j }; } catch { /* not yet */ } await wait(40); } throw new Error(`not ready:\n${fs.readdirSync(T).filter((x) => x.startsWith('log-')).map((x) => fs.readFileSync(`${T}/${x}`, 'utf8').slice(-1500)).join('\n')}`); };
const login = async (n) => { for (let i = 0; ; i += 1) { const f = mk(); const r = await f('/auth/login', { json: { email: wer(n), password: pw } }).catch(() => ({ s: 0 })); if (r.s === 200) return f; if (i > 60) throw new Error(`sign-in ${n}: ${r.s} ${r.b}`); await wait(250); } };

// ---- the old server is filled ----
start('alt'); await bereit(''); const I = await login('inhaber'), I2 = await login('inhaber'), M = await login('mara'), L = await login('leser'); await login('alt'); const LISTEN = ['projects', 'devices', 'spools', 'tasks', 'prints', 'reports', 'appointments', 'shopping', 'energy'];
const fill = async (w, st) => { const ops = LISTEN.flatMap((c) => (st[c] ?? []).map((v) => ({ coll: c, id: v.id, value: v }))); for (let i = 0; i < ops.length; i += 400) { const r = await I(`/workshops/${w}/ops`, { json: { client: 'probe', ops: ops.slice(i, i + 400) } }); if (r.s !== 200) throw new Error(`filling: ${r.s} ${r.b}`); } return ops.length; };
const muster = grosseWerkstatt({ jahre: 1, jetzt: new Date() }); for (const s of muster.spools) { delete s.emptiedAt; delete s.handBookings; }
const W = (await I('/workshops')).j.workshops[0].id, V = (await I('/workshops', { json: { name: 'Verein' } })).j.id; await M('/workshops'); await L('/workshops'); const files = [];
for (const w of [W, V]) for (let i = 0; i < 4; i += 1) { const raw = crypto.randomBytes(40_000 + i); const r = await I(`/workshops/${w}/files`, { raw, name: `teil-${i}.stl` }); files.push([r.j.url, sha(raw)]); if (w === W) (muster.projects[i].files ??= []).push({ id: `fx${i}`, name: `teil-${i}.stl`, kind: 'stl', url: r.j.url }); }
const n = await fill(W, muster) + await fill(V, { projects: muster.projects.slice(4, 8).map((p) => ({ ...p, id: `v-${p.id}` })), spools: muster.spools.slice(0, 5) }); const id = (m) => sql(`SELECT id FROM users WHERE email='${wer(m)}'`); const einl = (t, w, m, role) => sql(`INSERT INTO invites (token_hash,workshop_id,email,role,invited_by,expires_at) VALUES ('${sha(t)}',${w},'${wer(m)}','${role}',${id('inhaber')},NOW()+INTERVAL 7 DAY)`);
for (const [f, m, role] of [[M, 'mara', 'editor'], [L, 'leser', 'reader']]) { const t = zahl(); einl(t, V, m, role); await f('/invites/accept', { json: { token: t } }); } const offen = zahl(), reset = zahl(); einl(offen, V, 'neu', 'editor'); sql(`INSERT INTO resets (token_hash,user_id,expires_at) VALUES ('${sha(reset)}',${id('leser')},NOW()+INTERVAL 1 HOUR)`);
// a state from before the shared workshops that was never moved
if (sql("SHOW TABLES LIKE 'werkstatt'")) sql(`INSERT INTO werkstatt (user_id,state,updated_at) VALUES (${id('alt')}, '${JSON.stringify({ ...muster, projects: muster.projects.slice(0, 3) }).replace(/\\/g, '\\\\').replace(/'/g, "\\'")}', NOW(3))`);
const KONTEN = { inhaber: I, 'inhaber (zweites Gerät)': I2, mara: M, leser: L }; const lies = async (f, w) => JSON.stringify((await f(`/workshops/${w}/items?since=0`)).j.items.map((x) => [x.coll, x.id, x.value]).sort((a, b) => (`${a[0]}/${a[1]}` < `${b[0]}/${b[1]}` ? -1 : 1))); const vor = { W: await lies(I, W), V: await lies(L, V) };
// every column the old server knows, except what a sign-in or a sweep changes on its own
const spalten = () => sql("SELECT CONCAT(table_name,' ',column_name) FROM information_schema.columns WHERE table_schema=DATABASE() ORDER BY table_name, ordinal_position").split('\n'); const alteSpalten = spalten(); const tafeln = {}; for (const x of alteSpalten) { const [t, c] = x.split(' '); if (!/^(attempts|file_orphans)$/.test(t) && !/last_|seen|expires_at/.test(c)) (tafeln[t] ??= []).push(c); }
const bild = () => { const o = {}; for (const [t, c] of Object.entries(tafeln)) { const x = sql(`SELECT ${c.map((y) => `\`${y}\``).join(',')} FROM \`${t}\``); o[t] = `${x ? x.split('\n').length : 0} Zeilen ${sha(x.split('\n').sort().join('\n')).slice(0, 12)}`; } const dir = `${DOM}/werkbank-files`; const l = fs.readdirSync(dir, { recursive: true }).filter((f) => fs.statSync(path.join(dir, f)).isFile()).sort(); o['Dateien auf der Platte'] = `${l.length} ${sha(l.map((f) => f + sha(fs.readFileSync(path.join(dir, f)))).join())}`; return o; };
const b0 = bild(); console.log(`     gefüllt: ${n} Einträge, ${files.length} Dateien, ${sql('SELECT COUNT(*) FROM sessions')} Sitzungen, ${Object.keys(tafeln).length} Tabellen`);

// ---- the new one on top ----
const gleich = async (titel) => { const b = bild(); const anders = Object.keys(b0).filter((k) => b[k] !== b0[k]); ok(`${titel}: keine Zeile verändert`, anders.length === 0, anders.map((k) => `${k}: ${b0[k]} -> ${b[k]}`).join(' | ')); };
const alles = async (titel) => { const s = []; for (const [k, f] of Object.entries(KONTEN)) if ((await f('/auth/me')).j?.user == null) s.push(k); ok(`${titel}: alle Sitzungen gelten weiter`, !s.length, s.join()); ok(`${titel}: alle Einträge gleich, auch für den Leser`, await lies(I, W) === vor.W && await lies(L, V) === vor.V);
  let g = 0; for (const [u, h] of files) { const r = await I(u.replace(/^\/api/, '')); if (r.s === 200 && sha(r.b) === h) g += 1; } ok(`${titel}: alle Dateien gleich`, g === files.length, `${g} von ${files.length}`); ok(`${titel}: ohne Anmeldung nichts`, (await mk()('/workshops')).s === 401 && (await mk()(files[0][0].replace(/^\/api/, ''))).s >= 401); };
const schreibt = async (f, w, t) => { const v = { id: `t-${t}`, title: t }; const r = await f(`/workshops/${w}/ops`, { json: { client: t, ops: [{ coll: 'tasks', id: v.id, value: v }] } }); const da = JSON.stringify(JSON.parse(await lies(f, w)).find((x) => x[1] === v.id)?.[2]) === JSON.stringify(v); await f(`/workshops/${w}/ops`, { json: { client: t, ops: [{ coll: 'tasks', id: v.id, value: null }] } }); return r.s === 200 && da; };
// somebody holds the tables for a few seconds (a backup): the start waits, and whoever opens the page reads that something is being rebuilt
await stop(); const halt = spawn('mariadb', ['-uroot', DB, '-e', 'START TRANSACTION; SELECT COUNT(*) FROM users; SELECT COUNT(*) FROM sessions; SELECT SLEEP(6); COMMIT;'], { stdio: 'ignore' }); await wait(400); start('neu'); let bau = null; for (let i = 0; i < 100 && !bau; i += 1) { await wait(50); const x = await fetch(`${H}/`, { headers: { Cookie: I.cookie() } }).catch(() => null); if (x) bau = { s: x.status, t: await x.text(), api: await I('/workshops') }; }
ok('neu: während die Tabellen warten, steht da eine ruhige Seite und keine Fehlermeldung', bau?.s === 503 && /Wir bauen kurz um/.test(bau.t) && bau.api.s === 503 && bau.api.j?.kind === 'db', JSON.stringify([bau?.s, bau?.api?.s])); await new Promise((r) => { if (halt.exitCode !== null) r(); else halt.on('exit', r); });
let r = await bereit(I.cookie()); console.log(`     neuer Server: fertig ${r.all} ms, nachdem die Tabellen frei waren; neu: ${spalten().filter((x) => !alteSpalten.includes(x)).map((x) => x.replace(' ', '.')).join(', ') || 'keine Spalten'}`);
ok('neu: Seite ist privat, der Start ist durch', r.j.private === true && r.j.started === true && r.j.bereit === true, JSON.stringify(r.j)); await gleich('neu'); await alles('neu');
ok('neu: die offene Einladung und der Link für ein neues Passwort gelten noch', (await mk()(`/invite/${offen}`)).s === 200 && (await mk()('/auth/reset-who', { json: { token: reset } })).s === 200); ok('neu: anmelden, schreiben, lesen', (await login('mara')).cookie() !== '' && await schreibt(M, V, 'neu')); const A = await login('alt'); const wa = (await A('/workshops')).j.workshops[0].id; ok('neu: der nie übernommene alte Stand ist da', JSON.parse(await lies(A, wa)).filter((x) => x[0] === 'projects').length === 3);

// ---- the way back, and forward again ----
await stop(); start('alt'); await bereit(I.cookie()); await alles('zurück'); ok('zurück: anmelden, schreiben, lesen', (await login('mara')).cookie() !== '' && await schreibt(M, V, 'alt'));
await stop(); start('neu'); r = await bereit(I.cookie()); await alles('wieder vor'); ok('wieder vor: anmelden, schreiben, lesen', (await login('mara')).cookie() !== '' && await schreibt(M, V, 'wieder'));
await stop(); const log = fs.readFileSync(`${T}/log-neu.txt`, 'utf8').split('\n').filter((l) => !/start-migrate \S+\.\S+ ER_LOCK_WAIT_TIMEOUT/.test(l)).join('\n'); ok('Protokoll des neuen Servers: kein Schritt des Starts schlug fehl (das Warten oben zählt nicht), keine Adresse, kein Geheimnis', !/start-|@example\.com/.test(log) && !log.includes(dbPass), log.split('\n').filter((l) => /start-|@example/.test(l)).slice(0, 3).join(' | ').slice(0, 300));
console.log(bad ? `${bad} Prüfung(en) fehlgeschlagen` : 'Umstieg, Rückweg und noch einmal vor: alles gut'); process.exit(bad ? 1 : 0);
NODE
node "$T/probe.mjs"
