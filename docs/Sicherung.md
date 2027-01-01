# Sicherung und Wiederherstellen

Stand 13.12. Die Vorlage für das Skript liegt in `docs/werkbank-sichern.example.sh`. Auf dem Server ist davon noch **nichts
eingerichtet**. Das Skript ist hier an einer lokalen MariaDB mit erfundenen Ordnern geprüft (sichern, zurückspielen, vergleichen,
Abbruch bei falschem Passwort). Auf Hostinger ist es noch nicht gelaufen. Was dort offen ist, steht am Ende.

## Was Hostinger von selbst sichert (nachgesehen am 30.12.)

Das Paket hat eine tägliche Sicherung des ganzen Kontos (kurz nach 2 Uhr UTC): alle Datenbanken einzeln und alle Dateien,
also auch `werkbank-files` und `werkbank-private`. Abrufbar waren die letzten 30 Tage täglich und davor je eine pro Woche
bis Mitte November. Zurückspielen geht im hPanel unter „Backups“, auch nur eine Datenbank oder ein einzelner Ordner.
Noch nie ausprobiert: ein Zurückspielen.

Was damit **nicht** abgedeckt ist: ein Verlust des Hostinger-Kontos selbst (die Sicherungen liegen im selben Konto) und
Änderungen seit der letzten Nacht. Das Skript unten hilft gegen das Zweite, wenn es öfter läuft; gegen das Erste hilft nur
eine Kopie außerhalb: „Alles herunterladen“ in den Einstellungen der App (nächster Abschnitt) oder ein Download aus dem hPanel.

## „Alles herunterladen“: die Kopie außerhalb von Hostinger

Einstellungen, „Daten & Konto“, „Sicherung“. Nur der Eigentümer einer Werkstatt sieht den Knopf. Er bekommt ein ZIP mit:

- `werkstatt.json`: alle Einträge, dasselbe Format wie „JSON exportieren“ (die Einstellungen sind die des Eigentümers)
- `Bilder und Dateien/<Projekt>/…`: alle Dateien der Werkstatt und die eingebetteten Bilder unter lesbaren Namen. Was beim Anklicken
  etwas starten könnte (Seiten, SVG, Skripte, Programme), endet auf `.bin`
- `Übersicht.html`: die Projekte mit Bildern, zum Ansehen ohne App, Server und Internet (zuerst das ganze ZIP entpacken)
- `zuordnung.json`: welche Datei der Werkstatt unter welchem Namen liegt; die App braucht sie beim Einlesen

Der Zeitpunkt der letzten vollständig angekommenen Sicherung steht in der Tabelle `backups`. Ist sie älter als 30 Tage, sagt die
Zeile in den Einstellungen das. Grenzen: eine zugleich je Konto, zwei zugleich auf dem Server, fünf am Tag je Konto. Das ZIP
entsteht beim Senden (`server/sicherung.js`, `server/zip.js`), auf dem Server bleibt keine Kopie.

Zurück: in einer leeren Werkstatt anmelden, „Sicherung einlesen“, das ZIP wählen. Zuerst werden die Bilder und Dateien
hochgeladen, die der Werkstatt fehlen (höchstens 60 in der Minute, bei vielen Bildern dauert es also), dann erst kommen die
Einträge. Bricht es dazwischen ab, ist die Werkstatt unverändert; mit derselben Sicherung geht es im selben Browser dort
weiter, wo es stand (`src/lib/dateienZurueck.ts`). „Nur hinzufügen“ legt auch Bilder zurück, die bei vorhandenen Einträgen
fehlen. Ein entpacktes und neu gepacktes ZIP geht ebenso, auch mit einem Ordner darum. Nicht im ZIP: Konten, Mitglieder, der Bambu-Zugang und was nur
in einem Browser liegt (Entwürfe, Ersatzteilbestand).

Auf der Baustelle gibt es einen stündlichen Cron-Auftrag `baustelle-sichern.js`. Er gehört zu einem Stand von Codex, der
nicht in diesem Repository liegt. Seit dem Einspielen vom 29.12. fehlt das Skript auf dem Server, der Auftrag läuft seither
jede Stunde ins Leere. Zu entscheiden: Skript ins Repository aufnehmen (dann kommt es mit jedem Einspielen mit) oder den
Auftrag entfernen.

## Was gesichert wird

| Teil | Wo es liegt | Warum es zählt |
| --- | --- | --- |
| Datenbank | MySQL im Paket, Name steht als `db_name` in `werkbank-private/config.php` | Konten, Sitzungen, Werkstätten, alle Einträge, die Liste der Dateien, die verschlüsselten Bambu-Zugänge |
| `werkbank-files` | `domains/<Domain>/werkbank-files/` | Fotos und Dateien der Werkstätten. Die Datenbank kennt nur ihre Namen |
| `werkbank-private` | `domains/<Domain>/werkbank-private/` | `config.php` mit dem Datenbank-Zugang, dem Mail-Zugang und `app_secret`. `privat.json` mit dem Schalter für den privaten Modus |

Zwei Dinge in `werkbank-private` sind durch nichts zu ersetzen:

- `app_secret`: Damit sind die Bambu-Zugänge verschlüsselt. Ohne den Wert müssen alle Bambu-Konten neu verbunden werden.
- `privat.json`: Fehlt die Datei beim Start, ist die Seite **offen**. Nach jedem Zurückspielen zuerst nachsehen, ob sie da ist.

Nicht gesichert wird das Programm selbst. Es kommt aus dem Git und aus `reference/pakete/` (dort legt `scripts/paket.sh` die
letzten drei Archive ab). Auch nicht gesichert: was nur im Browser eines Geräts liegt.

Die Sicherungen enthalten Zugangsdaten und private Fotos. Sie gehören in einen Ordner außerhalb von `public_html`, mit Rechten
nur für das eigene Konto. Wer eine Sicherung hat, hat alles.

## Was das Skript tut

1. `mysqldump` (oder `mariadb-dump`) mit `--single-transaction --quick --no-tablespaces`, gepackt mit gzip. Die Seite läuft dabei
   weiter. Das Passwort steht in einer eigenen Datei, nicht im Skript und nicht in der Befehlszeile.
2. Prüfung, ob der Dump vollständig ist (letzte Zeile „Dump completed“).
3. Danach `tar` über `werkbank-files` und `werkbank-private`. Die Reihenfolge reicht aus: Der Server löscht eine Datei frühestens
   30 Tage nach ihrem letzten Verweis. Jede Datei, auf die der Dump zeigt, ist also im Archiv.
4. Erst nach einer gelungenen Sicherung löscht es, was älter als 14 Tage ist. Scheitert ein Lauf, bleibt alles Frühere liegen und
   der Lauf endet mit einem Fehler.

Größe zur Orientierung, gemessen an einer großen Testdatenbank (304 MB Daten): 6 Sekunden, 84 MB gepackt. Der echte Bestand ist
heute viel kleiner. 14 Tage brauchen 14-mal diesen Platz im Paket.

## Einrichten

Alles per SSH oder im Dateimanager des hPanel. `<Zuhause>` ist der Heimatordner des Kontos (`/home/u…`).

1. Ordner anlegen: `mkdir -p <Zuhause>/werkbank-sicherung && chmod 700 <Zuhause>/werkbank-sicherung`
2. Datei `<Zuhause>/werkbank-sicherung/datenbank.cnf` anlegen, Rechte 600. Die Werte stehen in `werkbank-private/config.php`
   (`db_user`, `db_pass`):

   ```ini
   [client]
   user=NAME-DES-DATENBANK-NUTZERS
   password=DAS-DATENBANK-PASSWORT
   host=127.0.0.1
   ```

   `chmod 600 <Zuhause>/werkbank-sicherung/datenbank.cnf`
3. `docs/werkbank-sichern.example.sh` als `<Zuhause>/werkbank-sicherung/sichern.sh` hochladen. Am Anfang die Platzhalter
   ersetzen: Heimatordner, Ordner der Seite, Name der Datenbank. `chmod 700 sichern.sh`. Die Datei mit den echten Werten nicht
   ins Git legen.
4. Einmal von Hand starten: `bash <Zuhause>/werkbank-sicherung/sichern.sh`. Es muss eine Zeile „fertig“ erscheinen, und im
   Ordner liegen `db-<Datum>.sql.gz` und `dateien-<Datum>.tar.gz`.
5. Cron-Auftrag im hPanel anlegen: Bereich „Erweitert“, dort „Cron-Jobs“. Art „Benutzerdefiniert“, Befehl
   `/bin/bash <Zuhause>/werkbank-sicherung/sichern.sh`, einmal am Tag zu einer ruhigen Zeit, zum Beispiel 3:17 Uhr
   (Minute 17, Stunde 3, sonst überall `*`). Die Namen der Menüpunkte sind aus dem Gedächtnis und können im hPanel anders heißen.
6. Am nächsten Tag nachsehen, ob zwei neue Dateien mit dem Datum von heute da sind. Das hPanel zeigt bei den Cron-Jobs auch die
   Ausgabe des letzten Laufs.
7. Einmal in der Woche die beiden neuesten Dateien aus dem Paket herausholen (SFTP oder Dateimanager) und woanders ablegen. Eine
   Sicherung, die nur im selben Paket liegt, hilft nicht, wenn das Paket selbst weg ist.

Zusätzlich im hPanel nachsehen, ob und wie oft Hostinger selbst sichert (Bereich „Dateien“, „Backups“). Das ersetzt die eigene
Sicherung nicht, ist aber ein zweites Netz.

## Wiederherstellen

Alles, was nach der Sicherung gespeichert wurde, ist danach weg. Vorher überlegen, ob wirklich der ganze Stand zurück muss.
Geht es nur um ein fehlerhaftes Programm, reicht der Rückweg über das vorige Archiv aus `reference/pakete/` (hochladen, bauen,
Cache leeren). Die Datenbank bleibt dann, wie sie ist.

1. Die Sicherung wählen: ein Paar `db-<Datum>.sql.gz` und `dateien-<Datum>.tar.gz` mit demselben Datum.
2. Den Node-Server anhalten (im hPanel bei der Website), damit während des Zurückspielens niemand schreibt.
3. Den heutigen Stand zur Seite legen, falls noch etwas davon gebraucht wird: einmal `sichern.sh` laufen lassen oder die Ordner
   umbenennen.
4. Ordner zurückspielen:
   `tar -xzf <Zuhause>/werkbank-sicherung/dateien-<Datum>.tar.gz -C <Zuhause>/domains/<Domain>/`
5. **`privat.json` prüfen**: `ls -l <Zuhause>/domains/<Domain>/werkbank-private/privat.json`. Soll die Seite privat bleiben, muss
   die Datei da sein, bevor der Server startet.
6. Datenbank zurückspielen. Der Dump legt jede Tabelle neu an und ersetzt die vorhandene:
   `gunzip -c <Zuhause>/werkbank-sicherung/db-<Datum>.sql.gz | mysql --defaults-extra-file=<Zuhause>/werkbank-sicherung/datenbank.cnf NAME-DER-DATENBANK`
7. In derselben Datenbank, vor dem Start:
   ```sql
   DELETE FROM sessions; DELETE FROM resets; DELETE FROM pending; DELETE FROM second_tickets;
   UPDATE workshops SET tidied_rev = rev + 1000000, rev = rev + 1000000;
   ```
   Die erste Zeile beendet Anmeldungen und Links, die mit der Sicherung wiederkämen, auch solche, die inzwischen abgemeldet
   waren. Die zweite sagt jedem offenen Browser, dass er alles neu laden muss. Ein Passwort, das nach der Sicherung geändert
   wurde, gilt wieder in der alten Fassung: neu setzen.
8. Server starten.

## Danach prüfen

- `https://<Domain>/api/health` antwortet 200 mit `"db":true` und `"bereit":true`. `stand` nennt die Kennung des Programms.
  (`started` zeigt eine private Seite nur mit Sitzung, und Schritt 7 hat alle Sitzungen beendet.)
- `node scripts/baustelle-pruefen.mjs https://3druckwerkbank.com --ohne-konto --stand <Kennung des laufenden Archivs>` läuft
  durch. Die Kennung ist der Stand, der laufen soll (`reference/pakete/LIVE`, sonst `CLAUDE.md`, Abschnitt „Stand“). Ohne
  `--stand` vergleicht das Werkzeug mit dem Commit des Arbeitsordners und fällt durch, sobald dort mehr liegt als eingespielt
  ist. Im privaten Modus prüft es auch, dass Seite, Skript und Bild der App ohne Anmeldung 401 bekommen.
- Im privaten Modus: Ein Fenster ohne Anmeldung zeigt nur die Anmeldeseite.
- Anmelden. Die Werkstatt ist da, ein Projekt mit Fotos zeigt seine Fotos.
- Die Bambu-Anbindung im Konto-Bogen zeigt wieder die Drucker. Verlangt sie eine neue Anmeldung, passt `app_secret` nicht zur
  Datenbank, oder der Zugang bei Bambu ist inzwischen abgelaufen.
- Auf jedem Gerät neu anmelden.

## Noch offen

- Ob `mysqldump` im Cron von Hostinger aufrufbar ist, ist nicht geprüft. Schritt 4 beim Einrichten zeigt es. Geht es nicht,
  wäre der Ausweg derselbe Ablauf als täglicher Auftrag im Node-Server. Das ist nicht gebaut.
- Der ganze Weg ist auf Hostinger noch nie durchgespielt. Einmal auf der Baustelle üben: Sicherung der Testdatenbank ziehen, in
  dieselbe Datenbank zurückspielen, prüfen.
- Wie sich ein Browser verhält, dessen lokaler Stand neuer ist als die zurückgespielte Sicherung, ist nicht geprüft. Der Abgleich
  rechnet mit Revisionen, die nur steigen. Deshalb der letzte Punkt unter „Danach prüfen“.
- Ein Wächter von außen fehlt noch: ein Dienst, der alle fünf Minuten `/api/health` aufruft und bei 503 eine Mail schickt. Das
  geht auch im privaten Modus. Welcher Dienst es wird, entscheidet der Eigentümer.
