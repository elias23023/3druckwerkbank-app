#!/usr/bin/env bash
# scripts/ws-lokal.sh [api|e2e|beide|server|stopp]
#   Runs the tests of shared workshops (ws-api.mjs: the interface with three accounts, ws-e2e.mjs: two browsers) against a
#   LOCAL test variant of the server with its own MariaDB. They need neither the Baustelle nor an open site, and no mail
#   server. What is NOT covered here: mail, the Bambu cloud, the CDN in front of the real sites.
#   "server" starts the same variant with a fresh database and the test account and leaves it running (for a look at the
#   signed-in app: http://localhost:3111, account werkbank-test2@example.com, password WBPW in the scratch file "env");
#   "stopp" ends it.
#
#   Needs: mariadbd (apt-get update && apt-get install -y --no-install-recommends mariadb-server), server/node_modules
#   (npm ci in server/), and the built surface in server/public (bash scripts/paket.sh <zip> makes it).
#   Everything else lives in a scratch folder (WS_LOKAL, default /tmp/ws-lokal): passwords made up for this run, uploaded
#   files, logs. The database wb_lokal is dropped and made new on every run.
set -euo pipefail
cd "$(dirname "$0")/.."
WAS="${1:-beide}"; T="${WS_LOKAL:-/tmp/ws-lokal}"; PORT="${WS_PORT:-3111}"; H="http://localhost:$PORT"
[ -f server/public/index.html ] || { echo "Abbruch: server/public fehlt. Erst: bash scripts/paket.sh /tmp/app.zip" >&2; exit 1; }
[ -d server/node_modules ] || { echo "Abbruch: server/node_modules fehlt. Erst: (cd server && npm ci)" >&2; exit 1; }
command -v mariadbd >/dev/null || { echo "Abbruch: mariadbd fehlt. Erst: apt-get update && apt-get install -y --no-install-recommends mariadb-server" >&2; exit 1; }
mkdir -p "$T"; chmod 700 "$T"
stopp() { local p; p="$(cat "$T/server.pid" 2>/dev/null || true)"; [ -n "$p" ] && kill "$p" 2>/dev/null || true; rm -f "$T/server.pid"; }
if [ "$WAS" = stopp ]; then stopp; echo "Testserver beendet"; exit 0; fi
case "$WAS" in api|e2e|beide|server) ;; *) echo "Aufruf: bash scripts/ws-lokal.sh [api|e2e|beide|server|stopp]" >&2; exit 1 ;; esac
stopp
for _ in $(seq 1 20); do curl -s -o /dev/null "$H/api/health" 2>/dev/null || break; sleep 0.25; done
if curl -s -o /dev/null "$H/api/health" 2>/dev/null; then echo "Abbruch: auf Port $PORT antwortet schon ein anderer Server" >&2; exit 1; fi

# the database server: use a running one, or start one for this machine only
if ! mariadb -uroot -e 'select 1' >/dev/null 2>&1; then
  mkdir -p /run/mysqld; chown mysql:mysql /run/mysqld 2>/dev/null || true
  nohup mariadbd --user=mysql --bind-address=127.0.0.1 --port=3306 > "$T/mariadb.log" 2>&1 &
  for _ in $(seq 1 40); do mariadb -uroot -e 'select 1' >/dev/null 2>&1 && break; sleep 0.5; done
  mariadb -uroot -e 'select 1' >/dev/null 2>&1 || { echo "Abbruch: MariaDB startet nicht (siehe $T/mariadb.log)" >&2; exit 1; }
fi

# made-up secrets for this folder (never printed, never in the repository)
[ -f "$T/env" ] || (umask 077; node -e "const c=require('crypto');process.stdout.write(['DB_NAME=wb_lokal','DB_USER=wb_lokal','DB_PASS='+c.randomBytes(18).toString('hex'),'APP_SECRET='+c.randomBytes(32).toString('hex'),'WBPW='+c.randomBytes(12).toString('base64url')+'aA1!'].join('\n')+'\n')" > "$T/env")
set -a; . "$T/env"; set +a
mariadb -uroot -e "DROP DATABASE IF EXISTS wb_lokal; CREATE DATABASE wb_lokal CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
  CREATE USER IF NOT EXISTS 'wb_lokal'@'127.0.0.1' IDENTIFIED BY '$DB_PASS'; ALTER USER 'wb_lokal'@'127.0.0.1' IDENTIFIED BY '$DB_PASS';
  CREATE USER IF NOT EXISTS 'wb_lokal'@'localhost' IDENTIFIED BY '$DB_PASS'; ALTER USER 'wb_lokal'@'localhost' IDENTIFIED BY '$DB_PASS';
  GRANT ALL ON wb_lokal.* TO 'wb_lokal'@'127.0.0.1'; GRANT ALL ON wb_lokal.* TO 'wb_lokal'@'localhost'; FLUSH PRIVILEGES;"

# a small limit of entries per workshop, so ws-api.mjs can reach it (server/workshops.js, LIMITS; the real one is 50 000)
if [ "$WAS" != server ]; then export WB_MAX_ENTRIES="${WB_MAX_ENTRIES:-300}" WB_MAX_ROWS="${WB_MAX_ROWS:-1200}"; fi

# the test variant of the server (direct registration, invitation token in the answer, clean-up of files at once)
bash scripts/ws-testvariante.sh "$T" >/dev/null
ln -sfn "$PWD/server/node_modules" "$T/tv/node_modules"
rm -rf "$T/files"; mkdir -p "$T/files"
(cd "$T/tv" && PORT="$PORT" FILES_DIR="$T/files" exec nohup node index.js > "$T/server.log" 2>&1) &
echo $! > "$T/server.pid"   # (exec: the recorded process is the server itself, not a shell around it)
[ "$WAS" = server ] || trap stopp EXIT
for _ in $(seq 1 40); do curl -s "$H/api/health" 2>/dev/null | grep -q '"configured":true' && break; sleep 0.5; done
curl -s "$H/api/health" | grep -q '"configured":true' || { echo "Abbruch: der Server antwortet nicht (siehe $T/server.log)" >&2; exit 1; }

# the account the tests sign in with
WBHOST="$H" node -e "fetch(process.env.WBHOST+'/api/auth/register',{method:'POST',headers:{'Content-Type':'application/json',Origin:process.env.WBHOST},body:JSON.stringify({email:'werkbank-test2@example.com',password:process.env.WBPW})}).then((r)=>{if(r.status!==200){console.error('Testkonto: '+r.status);process.exit(1)}})"

if [ "$WAS" = server ]; then echo "Testserver läuft: $H (Konto werkbank-test2@example.com, Passwort WBPW in $T/env; beenden: bash scripts/ws-lokal.sh stopp)"; exit 0; fi

FEHLER=0
if [ "$WAS" = api ] || [ "$WAS" = beide ]; then echo "--- ws-api (Schnittstelle)"; WBHOST="$H" node scripts/ws-api.mjs | grep -E '^FAIL|passed' || FEHLER=1; [ "${PIPESTATUS[0]}" = 0 ] || FEHLER=1; fi
if [ "$WAS" = e2e ] || [ "$WAS" = beide ]; then
  mariadb -uroot wb_lokal -e "DELETE FROM attempts"   # (the first suite has used part of the registrations allowed per quarter of an hour)
  echo "--- ws-e2e (zwei Browser)"; WBHOST="$H" node scripts/ws-e2e.mjs | grep -E '^FAIL|passed' || FEHLER=1; [ "${PIPESTATUS[0]}" = 0 ] || FEHLER=1
fi
[ "$FEHLER" = 0 ] && echo "alle Server-Tests bestanden (Stand der Oberfläche: $(grep -o 'name="wb-stand" content="[^"]*"' server/public/index.html | cut -d'"' -f4 || true))" || { echo "Server-Tests: Fehler, siehe oben und $T/server.log" >&2; exit 1; }
