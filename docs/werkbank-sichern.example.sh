#!/bin/bash
# Vorlage: tägliche Sicherung der 3Druckwerkbank im geteilten Hostinger-Paket. Anleitung: docs/Sicherung.md.
# Kopieren nach <Zuhause>/werkbank-sicherung/sichern.sh (außerhalb jedes public_html), die fünf Platzhalter unten ersetzen,
# Rechte 700. Einmal von Hand starten, danach als täglichen Cron-Auftrag im hPanel eintragen.
# In dieser Datei stehen keine Passwörter: Das Datenbank-Passwort liegt allein in der Datei DB_CNF (Rechte 600).
# Die Sicherungen enthalten werkbank-private (Zugangsdaten). Der Ordner ZIEL darf deshalb nie unter public_html liegen.
set -euo pipefail
umask 077

# ---- Platzhalter: ersetzen, nichts davon mit echten Werten ins Git ----
ZUHAUSE="/home/uXXXXXXXXX"                        # Heimatordner des Hosting-Kontos
SEITE="$ZUHAUSE/domains/DEINE-DOMAIN.example"     # hier liegen public_html, werkbank-private und werkbank-files
ZIEL="$ZUHAUSE/werkbank-sicherung"                # Ablage der Sicherungen, außerhalb von public_html
DB_NAME="uXXXXXXXXX_DATENBANK"                    # Name der Datenbank (steht als db_name in werkbank-private/config.php)
DB_CNF="$ZIEL/datenbank.cnf"                      # Zugang für den Dump, Aufbau siehe docs/Sicherung.md, Rechte 600
TAGE=14                                           # so viele Tage bleiben Sicherungen liegen

sag() { echo "$(date -u +%Y-%m-%dT%H:%M:%SZ) sicherung: $*"; }
ende() { sag "ABBRUCH: $*" >&2; exit 1; }

case "$ZUHAUSE$SEITE$DB_NAME" in *XXXXXXXXX*|*DEINE-DOMAIN*) ende "Die Platzhalter am Anfang der Datei sind noch nicht ersetzt." ;; esac
[ -d "$SEITE" ] || ende "Ordner der Seite nicht gefunden."
case "$ZIEL/" in "$SEITE"/public_html/*|*/public_html/*) ende "Das Ziel liegt unter public_html. Dort wären die Sicherungen von außen abrufbar." ;; esac
mkdir -p "$ZIEL"; chmod 700 "$ZIEL"
[ -f "$DB_CNF" ] || ende "Die Datei mit dem Datenbank-Zugang fehlt (DB_CNF)."
[ "$(stat -c %a "$DB_CNF")" = 600 ] || ende "Die Datei mit dem Datenbank-Zugang braucht die Rechte 600."

# nie zwei Läufe zugleich (ein hängender Lauf vom Vortag)
if command -v flock >/dev/null 2>&1; then exec 9>"$ZIEL/.laeuft"; flock -n 9 || ende "Es läuft schon eine Sicherung."; fi

DUMP="$(command -v mariadb-dump || command -v mysqldump || true)"
[ -n "$DUMP" ] || ende "Weder mariadb-dump noch mysqldump gefunden."
STEMPEL="$(date -u +%Y-%m-%d_%H%M)"
DB_DATEI="$ZIEL/db-$STEMPEL.sql.gz"; ORDNER_DATEI="$ZIEL/dateien-$STEMPEL.tar.gz"
rm -f "$ZIEL"/*.teil   # Reste eines abgebrochenen Laufs
# scheitert ein Schritt (falsches Passwort, Platte voll), bleibt kein halbes Stück liegen und der Cron-Auftrag meldet einen Fehler
trap 'sag "ABBRUCH: Ein Schritt ist gescheitert (Zeile $LINENO). Die früheren Sicherungen sind unberührt." >&2; rm -f "$ZIEL"/*.teil' ERR

# 1. Datenbank zuerst. --single-transaction: ein in sich stimmiger Stand, ohne die Seite anzuhalten (alle Tabellen sind InnoDB).
#    --defaults-extra-file muss die erste Option sein.
"$DUMP" --defaults-extra-file="$DB_CNF" --single-transaction --quick --no-tablespaces --skip-lock-tables --default-character-set=utf8mb4 "$DB_NAME" | gzip > "$DB_DATEI.teil"
# ein Dump, der unterwegs abbrach, endet nicht mit dieser Zeile
gzip -dc "$DB_DATEI.teil" | tail -n 1 | grep -q 'Dump completed' || ende "Der Dump ist unvollständig."
mv "$DB_DATEI.teil" "$DB_DATEI"

# 2. Danach die Ordner. Diese Reihenfolge reicht: Der Server löscht eine Datei frühestens 30 Tage nach ihrem letzten Verweis,
#    also ist jede Datei da, auf die der Dump zeigt. Eine Datei, die nach dem Dump dazukam, schadet nicht.
TEILE=""; for d in werkbank-files werkbank-private; do [ -d "$SEITE/$d" ] && TEILE="$TEILE $d" || sag "Hinweis: $d gibt es hier nicht."; done
[ -n "$TEILE" ] || ende "Weder werkbank-files noch werkbank-private gefunden."
RC=0
# shellcheck disable=SC2086
tar -czf "$ORDNER_DATEI.teil" -C "$SEITE" $TEILE || RC=$?
# 1 heißt bei tar: Eine Datei hat sich beim Lesen geändert (jemand lädt gerade hoch). Die Sicherung ist trotzdem brauchbar.
[ "$RC" -le 1 ] || ende "tar ist gescheitert (Code $RC)."
mv "$ORDNER_DATEI.teil" "$ORDNER_DATEI"

# 3. Erst jetzt, nach einer gelungenen Sicherung, die alten löschen. Scheitert ein Lauf, bleiben alle früheren liegen.
find "$ZIEL" -maxdepth 1 -type f \( -name 'db-*.sql.gz' -o -name 'dateien-*.tar.gz' \) -mtime +"$TAGE" -delete

sag "fertig: Datenbank $(du -h "$DB_DATEI" | cut -f1), Ordner $(du -h "$ORDNER_DATEI" | cut -f1), jetzt $(find "$ZIEL" -maxdepth 1 -name 'db-*.sql.gz' | wc -l) Sicherungen im Ordner"
