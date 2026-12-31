#!/usr/bin/env bash
# scripts/paket.sh [<ausgabe.zip>]
#   Builds the app and packs the archive for Hostinger (CLAUDE.md, „Bauen und ausliefern“). One command instead of
#   the steps by hand: build (there is one build only since the PHP way is gone; VITE_API switches nothing any more), copy
#   dist/ to server/public/, leave out the pictures of the
#   landscape set that is not in use (about 15 MB), check that every needed picture is there, npm audit, a look for files
#   that must never ship, then zip. Prints what to upload. It uploads nothing and touches no site. A copy of the archive
#   stays under reference/pakete/<build id>.zip (the newest three) as the way back to an earlier build.
set -euo pipefail
cd "$(dirname "$0")/.."
OUT="$(realpath -m "${1:-app.zip}")"
[ -z "$(git status --porcelain)" ] || echo "Hinweis: Es gibt Änderungen ohne Commit; die Kennung im Paket endet auf +." >&2
npm run build
rm -rf server/public && cp -r dist server/public
# the other landscape set (src/scene/looks.ts, LANDSCHAFT): its files are in public/img, but this build never asks for them
if grep -q "= 'wolken';" src/scene/looks.ts; then find server/public/img -maxdepth 1 -regextype posix-extended -regex '.*/landschaft-(fruehling|sommer|herbst|winter)-[^/]*' -delete
else find server/public/img -maxdepth 1 -name 'landschaft-wolken-*' -delete; fi
node scripts/check-hintergruende.mjs server/public
# no PHP (the old way is gone from the tree; the look stays as a guard), no settings, no maps (public/.htaccess has always been in the archive and stays: what the web
# server in front makes of it on Hostinger is not known, so nothing changes there)
BAD="$(find server/public \( -name '*.php' -o -name '.env*' -o -name '*.map' \) | head -5)"
[ -z "$BAD" ] || { echo "Abbruch: diese Dateien dürfen nicht ins Paket:" >&2; echo "$BAD" >&2; exit 1; }
(cd server && npm audit --omit=dev)
for f in server/*.js; do node --check "$f"; done
# Only the packaged metadata is marked. No change to the installed package or its lockfile.
META="$(mktemp -d)"
trap 'rm -f "$META/package.json"; rmdir "$META"' EXIT
if [ "$(git branch --show-current)" = baustelle ]; then
  node --input-type=module > "$META/package.json" <<'NODE'
import { readFileSync } from 'node:fs';
import { stagingDomain } from './server/staging.js';
const manifest = JSON.parse(readFileSync('server/package.json', 'utf8'));
console.log(JSON.stringify({ ...manifest, werkbankTarget: stagingDomain }, null, 2));
NODE
  echo "Baustellenpaket mit fester Zielprüfung"
else
  cp server/package.json "$META/package.json"
fi
# WERKBANK_SCHEMA=anlegen bash scripts/paket.sh …: this one archive may bring the tables of the test database up to date (server/staging.js; the main site always does)
if [ "${WERKBANK_SCHEMA:-}" = anlegen ]; then
  node -e "const fs = require('fs'), f = process.argv[1]; fs.writeFileSync(f, JSON.stringify({ ...JSON.parse(fs.readFileSync(f, 'utf8')), werkbankSchema: 'anlegen' }, null, 2))" "$META/package.json"
  echo "Dieses Paket bringt die Tabellen der Baustelle auf seinen Stand"
fi
rm -f "$OUT"
(cd "$META" && zip -q "$OUT" package.json)
(cd server && zip -q -r "$OUT" package-lock.json ./*.js public)
STAND="$(grep -o 'name="wb-stand" content="[^"]*"' server/public/index.html | cut -d'"' -f4 || true)"
echo "Paket: $OUT ($(du -h "$OUT" | cut -f1)), Stand $STAND, Programm $(ls server/public/assets | grep -o 'index-[A-Za-z0-9_-]*\.js' | head -1)"
# The way back after a bad deploy: a copy of every finished archive stays under reference/pakete/<build id>.zip (reference/ is
# not in git), the newest three. Upload the previous one, build, clear the cache: no need to find the commit and build it again.
if [[ "$STAND" =~ ^[A-Za-z0-9._+-]+$ ]]; then
  mkdir -p reference/pakete; KOPIE="$PWD/reference/pakete/$STAND.zip"
  [ "$OUT" -ef "$KOPIE" ] || cp -f "$OUT" "$KOPIE"
  ls -1t reference/pakete/*.zip | tail -n +4 | while IFS= read -r ALT; do rm -f -- "$ALT"; done
  echo "Kopie für den Rückweg: reference/pakete/$STAND.zip (aufbewahrt: $(ls -1t reference/pakete/*.zip | sed 's|.*/||' | tr '\n' ' '))"
else echo "Hinweis: keine Kennung in server/public/index.html, deshalb keine Kopie unter reference/pakete." >&2; fi
