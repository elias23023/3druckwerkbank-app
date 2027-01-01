# Der Abend des Umstiegs: vom laufenden auf den neuen Stand

**Zweiter Umstieg am 1. Jänner 2027, 23:46 Uhr Wien, von `733f952` auf `a075b45`.** Davor: Baustelle auf demselben Stand geprüft, Probe `umstieg-probe.sh 733f952` (alles gut). Eine frische Sicherung ließ Hostinger nicht zu (eine von Hand je Tag; es gilt die von 17:25 Uhr). Danach: `bereit`, `private` und `mail` wahr, `baustelle-pruefen.mjs --ohne-konto` bestanden samt der zwei Zeilen zur Herkunft, Protokoll ohne Fehler und ohne „note datenbank“, keine gemeldeten Paketlücken.

**Vollzogen am 1. Jänner 2027, 17:30 Uhr Wien, auf `733f952`.** Davor: Probe mit `umstieg-probe.sh e18af30` (alles gut), Sicherung des ganzen Kontos bei Hostinger um 17:25 Uhr (Dateien und beide Datenbanken), Rückweg-Archiv bei Hostinger neben der Seite abgelegt. Danach: `bereit`, `private` und `mail` wahr, `baustelle-pruefen.mjs --ohne-konto` bestanden, Protokoll ohne Fehler, keine gemeldeten Paketlücken. Nicht geprüft: Anmeldung und echte Daten, das macht der Eigentümer. Das Blatt bleibt als Vorlage für den nächsten Umstieg. Der alte Stand ist dann `733f952`, auch für Probe und Rückweg. Bis dahin bleibt `e18af30-rueckweg.zip` der Rückweg von `733f952`.

Die Zahlen und alles mit (G) stammen vom ersten Umstieg. Geprobt am 31.12. auf dieser Maschine: e18af30 mit eigener Datenbank, privatem Modus und Ordnern wie bei Hostinger, darauf 3645ccb.
Vier Konten (eines mit Altbestand), eine große Werkstatt, eine gemeinsame, ein Leser, eine offene Einladung, 7 Sitzungen, 52 Dateien, laufende Drucke.

**(G)** = geprobt. **(–)** = nicht geprobt, weil es nur bei Hostinger geht.
`<neu>` = die Kennung des Archivs, das eingespielt wird. `<alt>` = die Kennung des Stands, der auf der Hauptseite läuft (Feld `stand` in `/api/health`; seit dem 1. Jänner 2027 `733f952`).

**Vor dem Abend die Probe mit dem Stand wiederholen, der wirklich eingespielt wird:** `bash scripts/umstieg-probe.sh <alt>` (etwa eine Minute, eigene Datenbank auf dieser Maschine; ohne Kennung bricht sie ab). Sie füllt den alten Server, stellt um, vergleicht alles, geht zurück und noch einmal vor. Zuletzt am 31.12. von e18af30 auf den Stand nach 3645ccb: alles gut (G). Von `733f952` aus ist sie noch nicht gelaufen.

## Kurz

- Pause: etwa 3 Sekunden, bis der neue Server antwortet (G). Die Bauzeit bei Hostinger davor und ob die Seite dabei weiterläuft: (–).
- Tabellen: 12 Schritte, zusammen 0,04 Sekunden, mit 20 000 Konten und 200 000 Sitzungen 1,3 Sekunden bis bereit (G).
- Nichts ging verloren: alle Einträge gleich, alle 52 Dateien Byte für Byte gleich, alle Sitzungen leben weiter (G).
- Der alte Server läuft auf den geänderten Tabellen. Zurück geht ohne Eingriff in die Datenbank (G).

## Vorher (am Tag davor, etwa 30 Minuten)

1. [ ] Nachsehen, welcher Stand wirklich live ist: `https://3druckwerkbank.com/api/health`, Feld `stand`. Erwartet: `<alt>`. Steht dort etwas anderes oder kein `stand`, **anhalten**: Die Probe gilt nur für den Stand, mit dem sie lief. (–)
2. [ ] Archiv für den Rückweg bauen (G, etwa eine Minute; am Arbeitsordner ändert sich nichts):
   ```
   bash scripts/paket.sh --rueckweg <alt> /pfad/<alt>.zip
   ```
   Etwa 120 MB. Meldet `paket.sh` bekannte Lücken in den Paketen des alten Stands (bei e18af30: `ws`), geht das für einen Abend als Rückweg. Eine Kopie liegt als `reference/pakete/<alt>-rueckweg.zip` und wird nicht weggeräumt. **Das Archiv zusätzlich an einen Ort legen, der den Abend überlebt**, nicht nur in den Ordner einer Cloud-Sitzung.
3. [ ] Neues Archiv bereitlegen. Nicht auf dem Zweig `baustelle` bauen: So ein Archiv startet auf der Hauptseite nicht (G). `paket.sh` sagt am Ende „passt für: Hauptseite“, und Archive für die Baustelle tragen `-baustelle` im Namen. Probe: `unzip -p <neu>.zip package.json | grep werkbankTarget` muss leer bleiben. `werkbankSchema` darf darin stehen, es stört nicht (G).
4. [ ] `npm audit` in `server/` und bei Hostinger `hosting_nodejs_list-vulnerabilities`. (–)
5. [ ] Am Server nachsehen, dass diese Dinge da sind. Sie sind **nicht** im Archiv (nur Namen, keine Werte weitergeben): (–)
   - `domains/3druckwerkbank.com/werkbank-private/config.php` mit `db_name`, `db_user`, `db_pass`, `mail_from`, `base_url`, `smtp_host`, `smtp_port`, `smtp_user`, `smtp_pass`, `app_secret`; `google_client_id`, falls genutzt. Neu und freiwillig: `contact` (eine Zeile für die Datenschutzseite). **Neu und dringend empfohlen: `'privat' => true`.** Damit bleibt die Seite zu, auch wenn `privat.json` fehlt oder am falschen Ort liegt (G).
   - `domains/3druckwerkbank.com/werkbank-private/privat.json`. **Fehlt sie beim Start und steht `'privat' => true` nicht in `config.php`, ist die Seite offen (G).**
   - `domains/3druckwerkbank.com/werkbank-files/`
6. [ ] Umgebungsvariablen der Website: `DB_NAME`, `DB_USER`, `DB_PASS`, `DB_PASSWORD` dürfen **nicht** gesetzt sein, sie hätten Vorrang vor `config.php`. Auch nicht: `WERKBANK_SCHEMA`, `WB_MAX_ENTRIES`, `WB_MAX_ROWS`. `PORT` setzt Hostinger. (–)
7. [ ] Der Datenbank-Nutzer muss Tabellen ändern dürfen (`ALTER`, `CREATE`, `INDEX`). Ohne `ALTER` startet der Server, aber für Angemeldete kommt nur 503 (G).
8. [ ] Den Nutzern Bescheid geben (Text unten).

## Am Abend

Nicht um 2 Uhr UTC (3 Uhr in Wien): Da sichert Hostinger. Hält etwas die Tabelle `users` oder `sessions` fest, bleibt die ganze Seite so lange bei 503 (G, mit 25 s Sperre; danach kam sie nach 5 s von selbst). Wer in dieser Zeit die Seite öffnet, liest „Wir bauen kurz um“, die Seite fragt alle fünf Sekunden von selbst nach. Steht dort nach zwei Minuten „Das dauert länger“, passt etwas an den Tabellen nicht: Laufzeit-Protokoll lesen.

1. [ ] Sicherung der Datenbank von Hand anstoßen oder im hPanel nachsehen, von wann die letzte ist. Dauer hier 0,2 s (G), bei Hostinger (–).
2. [ ] Jede Person: offene Eingaben fertig machen, Dateien nicht gerade jetzt hochladen. Ein Foto, das genau in der Pause gewählt wird, muss man noch einmal wählen (G). Haken und Texte warten von selbst (G).
3. [ ] `<neu>.zip` als `app.zip` hochladen. (–)
4. [ ] Bauen: express, Node 22, `entry_file: index.js`, `build_script: ""`, `root_directory: "."`, `output_directory: "."`. Schlägt es fehl, ist das Archiv verbraucht: noch einmal hochladen. (–)
5. [ ] `hosting_cache_clear`. (–)

Wird der Start mittendrin abgebrochen, einfach noch einmal starten. 24 Abbrüche zu verschiedenen Zeiten und alle 12 Zwischenstände geprobt: Der neue Server macht fertig, der alte läuft auf jedem Zwischenstand (G). Zwei neue Prozesse zugleich: geht auch (G).

## Danach (10 Minuten)

1. [ ] `/api/health`: `stand` ist `<neu>`, `private` ist `true`, `bereit` ist `true`, `mail` ist `true` (`mail` darf eine Minute brauchen). **Ist `private` nicht `true`: sofort `privat.json` prüfen.** (G)
2. [ ] `NODE_USE_ENV_PROXY=1 node scripts/baustelle-pruefen.mjs https://3druckwerkbank.com --ohne-konto --stand <neu>` (G). Es wartet bis zu einer Minute, bis der Start durch ist, und fällt durch, wenn die Tabellen nicht passen oder ein anderer Stand läuft.
3. [ ] Selbst anmelden. Eine Aufgabe abhaken, neu laden, der Haken ist noch da. Ein Foto öffnen.
4. [ ] Protokoll lesen (`hosting_nodejs_runtime-logs`): (–)
   - Ein paar Zeilen `ER_BAD_FIELD_ERROR` in der ersten Sekunde sind harmlos (G).
   - `start-migrate …` mehrmals hintereinander heißt: Die Tabellen sind nicht fertig. `ER_LOCK_WAIT_TIMEOUT` = warten. `ER_TABLEACCESS_DENIED_ERROR` = Rechte fehlen, zurück oder Rechte geben.
5. [ ] Bambu: Zeigt die Druckwelt den Drucker? Die Zugänge sind gleich verschlüsselt (im Code verglichen), am echten Drucker (–).
6. [ ] `bash scripts/paket.sh --live <neu>`: So bleibt dieses Archiv liegen, bis das nächste live geht.
7. [ ] Nach einem Tag noch einmal ins Protokoll sehen.

## Was die Leute merken

- **Offener Tab:** läuft weiter, auch mit ungesendeten Haken; sie kamen 4 Sekunden nach dem Start an (G). Bis zum Neuladen stimmen die Bilder nicht: „Heute“ steht über der Tafel statt darauf, und es sind zwei Uhren zu sehen (G). Nach etwa einer halben Stunde, solange der Tab zu sehen ist: „Neue Version verfügbar“, „Neu laden“ (G). Neu laden geht sofort und behebt alles. **Vor dem ersten Arbeiten in der neuen Fassung jeden alten Tab auf jedem Gerät neu laden oder schließen:** Ein alter Tab kennt die neue Fassung nicht und schreibt beim nächsten Handgriff seinen alten Stand über die Werkstatt im Browser. Das Konto bleibt dabei heil (seit den Korrekturen der Runde 5, in Chromium mit altem und neuem Build geprüft): Der nächste Start nimmt den Stand aus dem Konto und sagt es. Was nur im alten Tab stand, liegt dann als Sicherung im Konto-Bogen.
- **Neuer Aufruf:** gleich die neue Oberfläche, weiter angemeldet (G).
- **Zwei Tabs, alt und neu, im selben Browser:** vier Haken abwechselnd gesetzt, alle vier im Konto (G).
- **Eine Mail „Anmeldung mit einem neuen Gerät“** bekommt nur, wer sich neu anmeldet und vorher in diesem Browser nicht angemeldet war. Wer angemeldet ist und die Seite einmal öffnet, dessen Browser gilt danach als bekannt (G).
- **Bestätigungslink aus der Zeit davor** (neues Konto): verlangt jetzt auch das Passwort von der Registrierung (G). Rücksetz-Links und Einladungen von vorher gelten weiter (G).

Vorschlag für die Nachricht:

> Heute Abend bekommt die Werkstatt eine neue Oberfläche. Sie ist kurz weg, höchstens ein paar Minuten. Lade die Seite danach einmal neu. Musst du dich dabei neu anmelden, kommt eine Mail über ein „neues Gerät“. Das ist dann deine eigene Anmeldung.

## Zurück auf `<alt>`

Wann: Anmelden geht nicht, Einträge fehlen, oder `bereit` ist nach 5 Minuten nicht `true`.

1. [ ] `<alt>.zip` hochladen, bauen wie oben, Cache leeren. **Die Datenbank bleibt, wie sie ist.** Start auf den geänderten Tabellen (G), Hochladen (–).
2. [ ] Prüfen: anmelden, eine Aufgabe abhaken. `stand` ist dann `<alt>`, und `baustelle-pruefen.mjs https://3druckwerkbank.com --ohne-konto --stand <alt>` läuft durch. (Nur e18af30 kannte `bereit` nicht und fiel dort durch.)
3. [ ] Offene Tabs: Sie zeigen nach einer Weile wieder „Neue Version verfügbar“, nach dem Neuladen steht die alte Oberfläche (G).

Was dabei anders ist (festgestellt beim Rückweg auf e18af30; für `<alt>` sagt es die Probe neu):

- Neue Angaben (aufgebraucht abgelegt, Handbuchungen, ganztägig) bleiben gespeichert, die alte Oberfläche zeigt sie nur nicht (G). Eine abgelegte Rolle steht dort wieder unter den anderen.
- **Der zweite Schritt beim Anmelden gilt nicht mehr**, das Passwort allein genügt (G). Wer ihn eingeschaltet hat, muss das wissen. Nach dem nächsten Umstieg gilt er wieder.
- **Ein Konto aus `accounts` in `privat.json`, das jemand inzwischen gelöscht hat, ist wieder da** (leer) (G). Vorher aus der Datei nehmen.
- **Inselbilder:** Wer in der neuen Zeit mit einem alten Tab weitergearbeitet hat, hätte die neuen Bilder unter der alten Adresse behalten (G: 18 von 20). `--rueckweg` erhöht deshalb die Bildnummer im alten Archiv, die Browser holen die richtigen Bilder neu.

Die Datenbank zurückspielen nur, wenn Einträge falsch sind. Dann fehlt alles seit der Sicherung. Hier geprobt: Danach laufen beide Fassungen (G); im hPanel (–). Die neuen Tabellen bleiben dabei stehen. Wer danach wieder vorwärts geht, leert vorher `second_step`, sonst fragt die Anmeldung nach einem Code (G).

## Wie lange

| Teil | Dauer | |
| --- | --- | --- |
| Rückweg-Archiv bauen | 1 Minute, dazu die Pakete | G |
| Hochladen, etwa 120 MB | unbekannt | – |
| Bauen bei Hostinger | unbekannt | – |
| Pause für die Leute | 3 Sekunden nach dem Umschalten | G |
| Prüfen | 10 Minuten | G |

Für den Abend eine Stunde einplanen, den Rückweg eingerechnet. Das ist geschätzt. Hochladen und Bauen lassen sich beim nächsten Einspielen auf der Baustelle mitstoppen.

## Was hier nicht nachgestellt werden konnte

Hochladen und Bauen bei Hostinger, CDN, die Datenbank-Version dort (hier MariaDB 10.11.14), Zurückspielen im hPanel, das echte Postfach, die Anmeldung über Google, Bambu-Cloud, Safari und Firefox, die installierte App auf einem echten Handy, die echten Daten.
