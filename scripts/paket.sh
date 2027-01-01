#!/usr/bin/env bash
# scripts/paket.sh [<ausgabe.zip>]                        packs the state of this folder
# scripts/paket.sh --rueckweg <commit> [<ausgabe.zip>]    packs an OLDER commit, as the way back after a deploy (see below)
# scripts/paket.sh --live <kennung>                       notes which kept archive runs on the live site; it is never tidied away
#   Builds the app and packs the archive for Hostinger (CLAUDE.md, „Bauen und ausliefern“). One command instead of
#   the steps by hand: build (VITE_API=node only counts for commits from before 30 December), copy dist/ to server/public/, leave
#   out the pictures of the landscape set that is not in use (about 15 MB), check that every needed picture is there, npm audit,
#   a look for files that must never ship, then zip. Prints what to upload and which site the archive fits. It uploads nothing and
#   touches no site. A copy of the archive stays under reference/pakete/<build id>.zip as the way back to an earlier build: the
#   newest three, the one named in reference/pakete/LIVE, and every archive made with --rueckweg.
#   --rueckweg: the old commit is taken into a folder of its own (nothing changes here) and packed with THIS script. Two things
#   differ: a known hole in an old package is a warning, not a stop (an old commit always has some, and the evening something is
#   broken is no time to repair a script), and the version of the pictures is raised, so browsers that already hold the newer
#   pictures under the old address fetch the right ones.
#   WERKBANK_NOTAUSGANG=1 in front: the archive carries docs/pwa-notausgang-sw.js in place of the built sw.js (docs/PWA.md,
#   „Notausgang“: a service worker that holds visitors on a broken state). Its copy is kept as <build id>-notausgang.zip.
set -euo pipefail
cd "$(dirname "$0")/.."
REPO="$PWD"; PAKETE="${WB_PAKETE:-$REPO/reference/pakete}"; WEG=''; TMP=''; META=''
trap 'rm -rf ${META:+"$META"} ${TMP:+"$TMP"}' EXIT
if [ "${1:-}" = --live ]; then
  NAME="${2:?Kennung fehlt, z. B. --live 3645ccb}"; NAME="${NAME%.zip}.zip"
  [ -f "$PAKETE/$NAME" ] || { echo "Abbruch: reference/pakete/$NAME gibt es nicht. Ein Paket für einen alten Stand baut --rueckweg <commit>." >&2; exit 1; }
  echo "$NAME" > "$PAKETE/LIVE"; echo "Auf der Hauptseite läuft: $NAME (bleibt aufbewahrt)"; exit 0
fi
if [ "${1:-}" = --rueckweg ]; then
  WEG="$(git rev-parse --verify --short "${2:?Commit fehlt, z. B. --rueckweg 733f952}^{commit}")"; shift 2
  TMP="$(mktemp -d)"; git clone -q --shared --no-checkout "$REPO" "$TMP/repo"; git -C "$TMP/repo" -c advice.detachedHead=false checkout -q "$WEG"
fi
OUT="$(realpath -m "${1:-app.zip}")"
if [ -n "$WEG" ]; then
  cd "$TMP/repo"; echo "Rückweg: Stand $WEG in einem eigenen Ordner"
  echo node_modules >> .git/info/exclude
  if cmp -s package-lock.json "$REPO/package-lock.json" && [ -d "$REPO/node_modules" ]; then ln -s "$REPO/node_modules" node_modules; else npm ci --no-audit --no-fund --loglevel=error; fi
  BILDER="$(sed -n "s/.*ASSET_VERSION = '\([^']*\)'.*/\1/p" src/scene/Island.tsx | head -1)"
  grep -rlF -- "$BILDER" src | while IFS= read -r F; do sed -i "s/$BILDER/$BILDER-r/g" "$F"; git update-index --assume-unchanged "$F"; done # the archive is this commit: no "+" behind its name for the raised version
fi
[ -z "$(git status --porcelain)" ] || echo "Hinweis: Es gibt Änderungen ohne Commit; die Kennung im Paket endet auf +." >&2
export VITE_API=node
npm run build
rm -rf server/public && cp -r dist server/public && rm -rf server/public/api # (api: the PHP files of commits before 30 December)
# the other landscape set (src/scene/looks.ts, LANDSCHAFT): its files are in public/img, but this build never asks for them
if grep -q "= 'wolken';" src/scene/looks.ts; then find server/public/img -maxdepth 1 -regextype posix-extended -regex '.*/landschaft-(fruehling|sommer|herbst|winter)-[^/]*' -delete
else find server/public/img -maxdepth 1 -name 'landschaft-wolken-*' -delete; fi
node scripts/check-hintergruende.mjs server/public
# the emergency exit of the service worker, from THIS folder (an older commit taken with --rueckweg may not have it). It has to
# happen here: the copy of dist/ above replaces whatever was laid into server/public by hand. The server reads the version of the
# pictures out of sw.js (server/index.js, IMG_V; without it a picture asked for with an old version would be kept for a year):
# that one line of the built worker goes along as a comment. A build without it (an old commit) gets none.
NOT=''; if [ "${WERKBANK_NOTAUSGANG:-}" = 1 ]; then NOT=-notausgang; cp "$REPO/docs/pwa-notausgang-sw.js" server/public/sw.js
  { grep -o "const IMG_VERSION = '[^']*'" dist/sw.js || true; } | head -1 | sed 's|^|// |' >> server/public/sw.js; fi
# no PHP (the old way is gone from the tree; the look stays as a guard), no settings, no maps (public/.htaccess has always been in the archive and stays: what the web
# server in front makes of it on Hostinger is not known, so nothing changes there)
BAD="$(find server/public \( -name '*.php' -o -name '.env*' -o -name '*.map' \) | head -5)"
[ -z "$BAD" ] || { echo "Abbruch: diese Dateien dürfen nicht ins Paket:" >&2; echo "$BAD" >&2; exit 1; }
if [ -n "$WEG" ]; then (cd server && npm audit --omit=dev) || echo "Achtung: bekannte Lücken in den Paketen dieses alten Stands (siehe oben). Als Rückweg für kurze Zeit brauchbar, nicht als Dauerzustand." >&2
else (cd server && npm audit --omit=dev); fi
for f in server/*.js; do node --check "$f"; done
# Only the packaged metadata is marked. No change to the installed package or its lockfile.
META="$(mktemp -d)"
ZIEL=Hauptseite; ENDUNG=''
if [ -z "$WEG" ] && [ "$(git branch --show-current)" = baustelle ]; then
  ZIEL=Baustelle; ENDUNG=-baustelle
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
# The way back after a bad deploy: a copy of every finished archive stays under reference/pakete/ (not in git). Upload the previous
# one, build, clear the cache: no need to find the commit and build it again. The name says when an archive only starts on the staging site.
[ -z "$WEG" ] || ENDUNG=-rueckweg
ENDUNG="$NOT$ENDUNG" # never under the name of the ordinary archive of the same build
if [[ "$STAND" =~ ^[A-Za-z0-9._+-]+$ ]]; then
  mkdir -p "$PAKETE"; KOPIE="$PAKETE/$STAND$ENDUNG.zip"
  [ "$OUT" -ef "$KOPIE" ] || cp -f "$OUT" "$KOPIE"
  LIVE="$(cat "$PAKETE/LIVE" 2>/dev/null || true)"
  find "$PAKETE" -maxdepth 1 -name '*.zip' ! -name '*-rueckweg.zip' ! -name "${LIVE:-kein-name}" -printf '%T@ %p\n' | sort -rn | tail -n +4 | cut -d' ' -f2- | while IFS= read -r ALT; do rm -f -- "$ALT"; done
  echo "Kopie für den Rückweg: reference/pakete/$STAND$ENDUNG.zip (aufbewahrt: $(ls -1t "$PAKETE"/*.zip | sed 's|.*/||' | tr '\n' ' '))"
  [ -n "$LIVE" ] || echo "Hinweis: Welches Paket auf der Hauptseite läuft, ist nicht vermerkt (bash scripts/paket.sh --live <kennung>); ohne den Vermerk kann es hier verschwinden." >&2
else echo "Hinweis: keine Kennung in server/public/index.html, deshalb keine Kopie unter reference/pakete." >&2; fi
echo "passt für: $ZIEL$([ "$ZIEL" = Baustelle ] && echo ' (auf der Hauptseite startet dieses Paket nicht)' || true)"
[ -z "$NOT" ] || echo "ACHTUNG: Dieses Paket trägt den Notausgang statt des Service Workers (docs/PWA.md). Danach wieder ein Paket ohne WERKBANK_NOTAUSGANG einspielen."
