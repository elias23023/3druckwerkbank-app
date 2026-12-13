#!/usr/bin/env bash
# scripts/paket.sh [<ausgabe.zip>]
#   Builds the Node variant and packs the archive for Hostinger (CLAUDE.md, „Bauen und ausliefern“). One command instead of
#   the steps by hand: build with VITE_API=node, copy dist/ to server/public/ without api/, leave out the pictures of the
#   landscape set that is not in use (about 15 MB), check that every needed picture is there, npm audit, a look for files
#   that must never ship, then zip. Prints what to upload. It uploads nothing and touches no site. A copy of the archive
#   stays under reference/pakete/<build id>.zip (the newest three) as the way back to an earlier build.
set -euo pipefail
cd "$(dirname "$0")/.."
OUT="$(realpath -m "${1:-app.zip}")"
[ -z "$(git status --porcelain)" ] || echo "Hinweis: Es gibt Änderungen ohne Commit; die Kennung im Paket endet auf +." >&2
VITE_API=node npm run build
rm -rf server/public && cp -r dist server/public && rm -rf server/public/api
# the other landscape set (src/scene/looks.ts, LANDSCHAFT): its files are in public/img, but this build never asks for them
if grep -q "= 'wolken';" src/scene/looks.ts; then find server/public/img -maxdepth 1 -regextype posix-extended -regex '.*/landschaft-(fruehling|sommer|herbst|winter)-[^/]*' -delete
else find server/public/img -maxdepth 1 -name 'landschaft-wolken-*' -delete; fi
node scripts/check-hintergruende.mjs server/public
# nothing of the old PHP way, no settings, no maps (public/.htaccess has always been in the archive and stays: what the web
# server in front makes of it on Hostinger is not known, so nothing changes there)
BAD="$(find server/public \( -name '*.php' -o -name '.env*' -o -name '*.map' \) | head -5)"
[ -z "$BAD" ] || { echo "Abbruch: diese Dateien dürfen nicht ins Paket:" >&2; echo "$BAD" >&2; exit 1; }
(cd server && npm audit --omit=dev)
for f in server/*.js; do node --check "$f"; done
rm -f "$OUT"; (cd server && zip -q -r "$OUT" package.json package-lock.json ./*.js public)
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
