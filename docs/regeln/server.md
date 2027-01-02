# Server, Datenbank, Mail, Dateien, Einspielen

Lies das, bevor du `server/**`, `scripts/paket.sh`, `scripts/ws-*.sh`, `scripts/mail-test.mjs` anfasst oder etwas einspielst.
Anmeldung, Tor, Konten und Passwörter: `docs/regeln/zugang.md`. Abgleich der Werkstätten im Browser und `/ops`: `docs/regeln/abgleich.md`. Bambu: `docs/regeln/bambu.md`.

## Was läuft wo
- Ein Express-Server (`server/index.js`, ES-Module, mysql2) liefert die gebaute Oberfläche aus `server/public/` und die Schnittstelle unter `/api`. Er läuft als Node.js-Website bei Hostinger. PHP gibt es nicht mehr.
- **Hauptseite** https://3druckwerkbank.com: die Datenbank der Hauptseite (ihr Name steht im hPanel und in `config.php`, nie im Repo). Zugang aus `werkbank-private/config.php` neben `public_html` der Hauptdomain. An dieser Website stehen **keine** `DB_*`-Variablen, sie hätten Vorrang.
- **Baustelle** https://antiquewhite-falcon-428175.hostingersite.com: eigene Datenbank, ihr Name endet auf `_wb_test` (Umgebungsvariablen `DB_*` der Website), eigene Konten, eigene Ablage. Sie arbeitet nie auf echten Daten. `server/staging.js` erkennt sie am Ordner und hält beim Start an, wenn der Name der Datenbank nicht auf `_wb_test` endet oder private Liste und Ablage nicht ihre eigenen sind.
- Die alte PHP-App unter https://snow-salmon-793472.hostingersite.com bleibt unberührt.
- Ihre Sicherung vor dem Umstieg liegt in `reference/backup-vor-node/public_html.zip` (nicht im Git). Die Tabelle `werkstatt` des alten Abgleichs bleibt unverändert stehen; beim ersten Öffnen übernimmt der Server ihren Stand einmal in die persönliche Werkstatt.
- Konfiguration: Umgebungsvariablen, sonst `config.php`. Vorlage `docs/werkbank-config.example.php`, Schlüssel in `docs/Login-Einrichtung.md`. Die Datei hat PHP-Form, der Server liest nur die Paare daraus. Echte Werte nie ins Git, nie in einen anderen Ordner kopieren.
- Es gibt nur einen Build. `VITE_API` wird noch angenommen und schaltet nichts. Neuer Code fragt nie, welcher Build er ist.

| Datei | Aufgabe |
|---|---|
| `server/index.js` | Konfiguration, Datenbank, Sitzungen, Konten, Mail, `/api/health`, Auslieferung |
| `server/tor.js` | Anmeldeseite der privaten Seite |
| `server/zugang.js` | angemeldete Geräte, zweiter Schritt |
| `server/passwoerter.js`, `server/hash-arbeiter.js` | Reihe der Passwort-Berechnungen, eigener Faden |
| `server/workshops.js` | Werkstätten, Mitglieder, Einladungen, Einträge, Live-Kanal |
| `server/files.js` | Fotos und Dateien |
| `server/sicherung.js`, `server/zip.js`, `server/sicherungsseite.js` | „Alles herunterladen“ |
| `server/bambu.js`, `server/bambu-reports.js` | Bambu-Cloud |
| `server/staging.js` | Regeln der Baustelle |
| `server/text.js` | fremder Text als eine saubere Zeile |

## Start und Zustand
- **Gestartet ist der Server erst, wenn `/api/health` `bereit: true` meldet.** Werkzeuge und Tests warten darauf, nie auf `db`, `configured` oder `private`. Bis dahin antwortet die Schnittstelle mit 503 (`kind: "db"`) und die Seite mit „Wir bauen kurz um“, nach zwei Minuten mit „Das dauert länger“.
- 503 mit `kind: "db"` heißt „noch einmal fragen“, nie „abgemeldet“.
- `/api/health` sagt auf einer privaten Seite ohne Sitzung nur `ok, db, configured, stand, private, mail, bereit`. Mit Sitzung kommen unter anderem `started`, `sweep`, `bambuLinks` und `contact` dazu. Fehlende Spalten zeigt es Fremden nicht: nach jedem Einspielen das Laufzeit-Protokoll lesen.
- `www.` leitet mit 301 auf die Hauptadresse um.
- Der Server legt seine Tabellen auf der Hauptseite beim Start selbst an und erweitert sie in wiederholbaren Schritten (`migrate…` je Datei). `migrate(q)` liest nur mit `SELECT`: Damit rechnet `pendingSchema`, was fehlt.
- **Auf der Baustelle ändert der Server von selbst keine Tabellen.** Braucht ein Stand neue Tabellen oder Spalten, hält er dort an und nennt die Schritte im Protokoll. Einmal mit `WERKBANK_SCHEMA=anlegen bash scripts/paket.sh <zip>` packen und einspielen, danach wieder ohne.
- Auf der Baustelle laufen auch das Aufräumen der Dateien und der leeren Zeilen nicht.
- SQL muss auf MariaDB laufen: `LOCK IN SHARE MODE`, nicht `FOR SHARE`.
- Alle Fristen und Sperren rechnen mit der Uhr der Datenbank (`NOW()`). Rechnet sie nicht in UTC, steht nach dem Start eine Zeile `note datenbank` im Protokoll: Zur Zeitumstellung können Fristen dann um eine Stunde verrutschen. Der Server fragt nur und stellt nichts um.

## Bauen und ausliefern
Eine Kurzfassung steht in `CLAUDE.md`. Der Umstieg der Hauptseite hat ein eigenes Blatt: `docs/Umstieg-Hauptseite.md`.
1. Committen. Der Build schreibt die Kennung des Stands (kurzer Commit, mit `+` bei offenen Änderungen) als `<meta name="wb-stand">` in die Seite, nie in die Skripte.
2. `cd server && npm audit`. Zusätzlich bei Hostinger nachsehen (`hosting_nodejs_list-vulnerabilities`): `npm audit` kennt nicht alles.
3. `bash scripts/paket.sh <ausgabe.zip>`: baut, legt `dist/` nach `server/public/`, lässt das ungenutzte Landschafts-Set weg, prüft die Hintergründe, sperrt PHP, `.env` und Maps, packt alle `server/*.js`. Rund 120 MB. Am Ende steht, zu welcher Seite das Archiv passt. Mit `WERKBANK_NOTAUSGANG=1` davor trägt es den Notausgang statt des Service Workers (`docs/PWA.md`) und sagt das in der letzten Zeile.
4. Ein Archiv vom Zweig `baustelle` startet nur auf der Baustelle (Name endet auf `-baustelle`). Für die Hauptseite von einem anderen Zweig packen.
5. Das Archiv als `app.zip` per TUS hochladen, dann `hosting_nodejs_start-build`: express, Node 22, `entry_file: index.js`, `root_directory: "."`, `output_directory: "."`, `build_script: ""` (leer, nicht „none“), Quelle Archiv. Ein fehlgeschlagener Bauversuch verbraucht das Archiv: noch einmal hochladen.
6. `hosting_cache_clear` (CDN).
7. `NODE_USE_ENV_PROXY=1 WBUSER=<Testkonto> WBPW=<Passwort> node scripts/baustelle-pruefen.mjs [<adresse>] [--stand <kennung>]`: Kennung, fremde Herkunft abgelehnt und die eigene nicht, Tag und Nacht ohne Fehler, falsches Passwort, Datei hochladen, lesen, löschen. Eine Antwort der eigenen Schnittstelle ab 500 zählt immer, auch wenn zugleich der Wetterdienst ausfällt. Gegen die Hauptseite nur mit `https://3druckwerkbank.com --ohne-konto --stand <kennung>`: ohne Browser, und eine private Seite muss Seite, Skript und Bild der App ohne Anmeldung mit 401 ablehnen.
8. `hosting_nodejs_runtime-logs` lesen.
9. Nur Hauptseite: `bash scripts/paket.sh --live <kennung>` hält das laufende Archiv fest. In `reference/pakete/` bleiben die letzten drei, das laufende (`LIVE`) und jedes `-rueckweg`.
- Rückweg: das vorige Archiv hochladen, bauen, Cache leeren. Für einen älteren Stand baut `bash scripts/paket.sh --rueckweg <commit>` ein eigenes Archiv.
- Vor dem Umstieg der Hauptseite und nach jeder neuen Tabelle oder Spalte läuft `bash scripts/umstieg-probe.sh <Stand der Hauptseite>`: füllt den alten Server, stellt um, vergleicht, geht zurück und wieder vor. Ohne die Kennung bricht sie ab; sie steht als `stand` in `/api/health` der Hauptseite.
- Die Hostinger-Werkzeuge heißen `search`, `execute-read`, `execute-write` (Operation und Parameter).
- Testvarianten nie auf die Hauptadresse. `WB_MAX_ENTRIES` und `WB_MAX_ROWS` nur in Tests, nie an einer echten Website.
- Hostinger sichert täglich um 2 Uhr UTC. Was gesichert ist und wie man zurückspielt: `docs/Sicherung.md`.

## Auslieferung und Zwischenspeicher
- Text (html, js, css, JSON, svg, Manifest) geht gepackt hinaus (Brotli, sonst gzip): Dateien des Builds einmal je Start, Antworten der Schnittstelle ab 1 kB. Nie Bilder, Filme, Schriften, gespeicherte Dateien und der Live-Kanal.
- Fehlende Dateien unter `/assets`, `/img`, `/icons` bekommen 404, nie die Startseite. `sw.js` geht mit `no-cache` hinaus.
- Private Dateien tragen `no-store`, auf einer privaten Seite trägt alles `Cache-Control: private`: Das CDN hält nichts für Fremde vor.
- Das CDN bearbeitet `.jpg` und `.png` (größer als 1600 px kommt verkleinert an), `.webp` und `.avif` bleiben unverändert.
- CSP steht in `CSP` (`server/index.js`). Neue fremde Adressen dort eintragen, sonst blockiert der Browser sie. `style-src` ist `'self'`: **keine `<style>`-Blöcke zur Laufzeit einfügen**, `style=`-Attribute gehen. Nur mit eingerichteter Google-Anmeldung ist sie lockerer.
- `trust proxy` steht auf 1 und ist an der Kette von Hostinger geprüft.
- WebSocket, Server-Sent Events und die ausgehende Verbindung zur Bambu-Cloud (MQTT 8883) gehen bei Hostinger.

## Anfragen
- Die Schnittstelle nimmt einen Aufruf nur von der eigenen Seite an (`Falsche Herkunft`, 403): Der Kopf `Origin` nennt denselben Namen wie die Anfrage und dazu `https` ohne Port. Nur unter `localhost` und `127.0.0.1` gelten jedes Schema und jeder Port (Entwicklung, Tests). Gelesen wird allein `Origin`, nie `X-Forwarded-Proto`. Test ohne Datenbank, auch für die Schutz-Kopfzeilen: `node scripts/herkunft-test.mjs`.
- Kleine Grenze für alle Anfragen, eine große nur dort, wo sie nötig ist, und erst nach der Prüfung der Sitzung. Große Körper: `inflate: false`, `oneMoreBody` (sechs je Konto).
- Wer nach dem Lesen eines großen Körpers schreibt, fragt die Rolle **noch einmal** (`/ops` in der Transaktion, Dateien vor dem Schreiben).
- Der Live-Kanal fragt nach dem Eintragen in die Liste noch einmal nach Sitzung **und** Mitgliedschaft: Wer in diesem Moment abgemeldet oder entfernt wird, hört nichts.
- Grenzen je Aktion über `throttle`, `hit`, `count`; der Schlüssel kommt aus `keyOf` (passt in die Spalte). Wer über der Grenze weiterklopft, schreibt keine Zeilen mehr (`over`).
- Wer in einer Sperre etwas zählt, prüft vorher `res.destroyed`.
- Fehler gehen als kurze JSON-Antwort mit `kind` hinaus, ohne Stack-Trace. Arten, die der Browser kennt: `db` (503), `reload` (404), `rate` (429), `ended` (409), `no_space` (507), `name` (400), `credentials`, `fresh` (403), `second`, `code` (401).
- Fremder Text (Namen von Werkstätten, Personen, Dateien) geht immer durch `oneLine` aus `server/text.js`.
- `/api/state` gibt es nicht mehr.

## Mail
- Postfach `no-reply@3druckwerkbank.com` über `smtp.hostinger.com:465`, Zugang als `smtp_*` in `config.php`.
- **Mails gehen nur über `mailWithin`**: Scheitert der Versand, gibt es den Platz im Kontingent zurück. Neue Passwörter haben ein eigenes Kontingent (`'mailreset'`). Eine wichtige Mail kann nicht an einer unwichtigen scheitern.
- Links und Host kommen nur aus `BASE_URL`, nie aus der Anfrage. Fremder Text steht in Mails nur als Name.
- Nachrichten zur Sicherheit stehen in `NOTICES` (`server/index.js`) **und** auf der Datenschutzseite.
- Nach einem Fehlschlag fragt der Server das Postfach nach 30, 60, 120 und 300 s wieder.
- Mails lassen sich hier nicht lesen. Nie an fremde echte Adressen mailen. Zum Prüfen: `node scripts/mail-test.mjs --browser --public <gebaute Oberfläche>` (eigener Postausgang, nichts verlässt die Maschine). `--module <ordner>` probiert neue Pakete. Jeder Fall braucht eine eigene Adresse.

## Fotos und Dateien (`server/files.js`)
- Ablage außerhalb des Webroots: `domains/<Domain>/werkbank-files/<Werkstatt-Id>/` (oder `FILES_DIR`), Tabelle `files`.
- `POST /api/workshops/:id/files` (ab Bearbeiter, Rohdaten bis 25 MB, Name im Kopf `X-File-Name`), `GET /api/files/:id` (nur Mitglieder), `POST /api/files/:id/delete`. Grenzen: 500 MB und 20 000 Dateien je Werkstatt, nach dem Schreiben nachgezählt.
- Sofort löschen (`POST /api/files/:id/delete`) geht nur für eine Datei, die dasselbe Konto in den letzten 24 Stunden selbst hochgeladen hat und die kein Eintrag nennt (die App räumt so ein abgebrochenes Einlesen auf). Jede andere Datei wartet auf das Aufräumen, auch für Eigentümer: Die Antwort ist 404.
- Bilder erkennt der Server am Inhalt und zeigt sie; alles andere gibt es nur als Download. Jede Antwort mit einer Datei trägt `nosniff`, `Content-Security-Policy: default-src 'none'; sandbox` und `no-store`. Ein Dateiname steht in einer Kopfzeile nur über `fileStar` (`server/text.js`). Test ohne Datenbank: `node scripts/server-schutz-test.mjs`.
- In Einträgen sind als Bild nur eingebettete Bilddaten oder genau diese Adressen erlaubt (`checkItem`, `normalizeState`).
- Entfernte Dateien bleiben zunächst liegen (wegen „Rückgängig“ und Browsern mit Ungesendetem). Einmal am Tag je Prozess (erstmals 10 bis 30 Minuten nach dem Start) geht eine Datei, wenn kein Eintrag sie nennt, sie mindestens 30 Tage alt ist und seit 30 Tagen ohne Verweis gesehen wurde (`file_orphans`, `pickOrphans`, Frist `FILES_SWEEP_DAYS`, höchstens 200 je Werkstatt und 1000 je Lauf). Eine alte Sicherung zeigt danach entfernte Bilder nicht mehr.
- Volle Platte: 507 `no_space`, keine halbe Datei. Dateien ohne Zeile räumt der Lauf erst weg, wenn er sie vor 30 Tagen schon einmal ohne Zeile gesehen hat (Marke in `file_orphans`; das Alter der Datei allein zählt nicht). Sind es mehr als ein Zehntel der Zeilen oder gibt es gar keine Zeile, passt die Datenbank nicht zum Ordner: Dann bleibt alles liegen, und das Protokoll sagt es.
- Wie der Browser Fotos hochlädt und alte eingebettete umzieht: `docs/regeln/abgleich.md`.

## Vollständige Sicherung („Alles herunterladen“)
- Nur für Eigentümer. Das ZIP entsteht beim Senden (`server/zip.js`). Inhalt: `werkstatt.json`, eine Übersicht ohne App (jeder fremde Text durch `esc`), die Dateien. Tabelle `backups` merkt die letzte vollständig angekommene.
- SVG-Dateien heißen darin `.svg.bin`. In der Übersicht enden Texte bei 20 000 Zeichen, ganz stehen sie in `werkstatt.json`.
- Test-ZIPs brauchen eine richtige CRC-32.
- Eine zugleich je Konto, zwei auf dem Server. Der Platz wird immer frei: Die Einträge liest `entriesOf` als einen Stand über `inTransaction` mit eigener Frist (`SNAPSHOT_MS`, fünf Minuten), und eine Antwort, die im letzten Moment schließt, gilt als abgebrochen. Test: `node scripts/sicherung-platz-test.mjs`.

## Neu (noch einzuordnen)
- Eine Transaktion läuft nur über `inTransaction(pool, fn)` aus `server/tx.js` (in `workshops.js`: `inTx`), nie über ein eigenes `beginTransaction`: Eine stumme Verbindung hielte sonst Sperre und Reihe für immer.
- Die Spalte `invites.email` vergleicht ohne Akzente (`é` wie `e`), anders als `users.email`. Jede Abfrage, die dort nach einer Adresse fragt, zählt oder sortiert, verlangt auch die genauen Buchstaben (`BINARY email`). Tests: `node scripts/einladung-adresse-test.mjs`, mit Datenbank `ws-api.mjs`.
- Dateien ohne Zeile löscht der tägliche Lauf nur mit einer 30 Tage alten Marke in `file_orphans`. Meldet das Protokoll `left alone`, passt die Datenbank nicht zum Ordner der Dateien.
- Eine Seite, die von selbst neu laden soll, nutzt nie nur `meta refresh`: Mit `#` in der Adresse fragt das den Server nicht. Die Warteseiten des Tors fragen über `/warten.js`.
- Die Bytes eines Bildes sagen nichts über seinen Platz im Speicher: `server/bildmasse.js` liest die Maße aus dem Kopf. Über 52 Millionen Punkten ist eine Datei nur zum Herunterladen, und ein eingebettetes Bild lehnt `checkItem` mit seinem Eintrag ab.
- Was keine eigene Fehlerart ist, aber ein Fehler der Anfrage (abgebrochen, falsch gepackt, unlesbarer Name), antwortet mit 400 bis 499 und steht nicht im Protokoll. Sonst füllt es jeder Fremde.
- Der Server nennt beim Start den Ordner der Dateien und die Zahl der freigegebenen Adressen. Steht dort ein anderer Ordner als `werkbank-files` bei der Domain, fehlt er in der Sicherung.
- Nach dem Zurückspielen einer Datenbank gehören die zwei SQL-Zeilen aus `docs/Sicherung.md` dazu. Ein Browser, der weiter ist als die Datenbank, bekommt 404 `reload`.
