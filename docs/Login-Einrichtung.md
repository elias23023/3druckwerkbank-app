# Login mit Google und E-Mail (direkt auf Hostinger)

Konto und Abgleich laufen vollständig im eigenen Hostinger-Paket von 3druckwerkbank.com: der Node.js-Server aus `server/` (er liefert auch die Oberfläche aus) und eine MySQL-Datenbank auf demselben Server. Kein Fremddienst.

Stand 30.12.2026. Bis 10.11. liefen Konto und Abgleich über PHP-Dateien unter `public/api/`; sie sind seit 30.12. aus dem Repo entfernt (siehe „Geschichte“ am Ende). Die Konfigurationsdatei von damals ist geblieben: Der Node-Server liest sie.

## Was läuft wo
- **Code:** `server/index.js` (Konfiguration, Datenbank, Sitzungen, Registrieren, Anmelden, Google, Abmelden, Passwort zurücksetzen, Konto löschen, `/api/health`), `server/zugang.js` (angemeldete Geräte, zweiter Schritt), `server/tor.js` (Anmeldeseite des privaten Modus), `server/workshops.js` (Werkstätten, Mitglieder, Einladungen, Einträge, Live-Kanal), `server/files.js` (Fotos und Dateien), `server/bambu.js` (Bambu-Cloud). Im Browser: `src/lib/cloud.ts` (Konto, Verbindung) und `src/lib/live.ts` (Abgleich je Eintrag). Die App wird nur noch auf eine Art gebaut; ohne Server (Vorschau, statische Kopie) bleibt das Konto aus und alles liegt im Browser.
- **Datenbank:** die Datenbank der Hauptseite (MySQL, Zugriff über 127.0.0.1; der Name steht im hPanel unter „Datenbanken“, nie im Repo). Der Server legt seine Tabellen beim Start selbst an und erweitert sie (wiederholbare Schritte): `users`, `sessions`, `resets`, `pending` (Registrierungen, die auf ihren Link warten), `attempts`, `second_step`, `second_codes`, `second_tickets`, `second_known` (zweiter Schritt), dazu `workshops`, `members`, `invites`, `items`, `files`, `file_orphans`, `bambu`. Die Tabelle `werkstatt` (eine Zeile pro Konto mit dem ganzen Stand als JSON) stammt vom alten Abgleich; ihr Inhalt wird einmalig in die persönliche Werkstatt des Kontos übernommen.
- **Konfiguration:** `werkbank-private/config.php` **neben** `public_html` der Hauptdomain (`domains/3druckwerkbank.com/werkbank-private/config.php`; nicht über das Web erreichbar, nicht im Git). Vorlage: `docs/werkbank-config.example.php`. Die Datei hat die Form eines PHP-Arrays, weil sie vom alten Weg stammt; der Node-Server führt sie nicht aus, er liest nur die Paare `'schlüssel' => 'wert'` (`phpPairs` und `loadConfig` in `server/index.js`, Test `node scripts/config-test.mjs`). Schlüssel: `db_name`, `db_user`, `db_pass`, `app_secret`, `google_client_id`, `mail_from`, `base_url` (Adresse für die Links in den E-Mails), `smtp_host`, `smtp_port`, `smtp_user`, `smtp_pass`, `contact`, `privat` (`true`: Die Seite bleibt zu, auch wenn `privat.json` fehlt). Umgebungsvariablen der Website haben Vorrang (`DB_NAME`, `DB_USER`, `DB_PASS`, `APP_SECRET`, `GOOGLE_CLIENT_ID`, `MAIL_FROM`, `BASE_URL`, `SMTP_*`, `WERKBANK_CONTACT`, `WERKBANK_NUR_PRIVAT`; ein anderer Ort der Datei über `WERKBANK_CONFIG`). Eine Datenbank aus der Umgebung gilt als Ganzes: So arbeitet die Baustelle auf ihrer eigenen Datenbank. An der Hauptseite keine `DB_*`-Variablen setzen.
- **Sitzung:** httpOnly-Cookie `__Host-wb_session`, 30 Tage gleitend, nur über HTTPS; das Token steht nur als SHA-256-Hash in der Datenbank. Passwörter als bcrypt-Hash (dasselbe Format wie früher, alte Konten gelten weiter), mindestens 8 Zeichen. Grenzen je Aktion gegen zu viele Versuche. Fehler kommen als kurze JSON-Antwort, Einzelheiten stehen nur im Server-Log. Näheres: `docs/regeln/zugang.md` und `docs/regeln/server.md`.

## Google-Anmeldung aktivieren (ca. 10 Minuten)
1. https://console.cloud.google.com → Projekt anlegen, z. B. `3Druckwerkbank`.
2. **APIs & Dienste → OAuth-Zustimmungsbildschirm**: Typ „Extern“, App-Name `3Druckwerkbank`, Support-E-Mail, Kontakt-E-Mail, speichern. Unter „Zielgruppe“ auf „In Produktion“ stellen, sonst dürfen sich nur eingetragene Test-Nutzer anmelden.
3. **APIs & Dienste → Anmeldedaten → Anmeldedaten erstellen → OAuth-Client-ID**, Typ „Webanwendung“:
   - Autorisierte JavaScript-Quellen: `https://3druckwerkbank.com`
   - Autorisierte Weiterleitungs-URIs: keine nötig (die App nutzt das Google-ID-Token direkt im Browser).
4. Die **Client-ID** (endet auf `.apps.googleusercontent.com`) dem Hauptchat schicken. Ein Client-Secret wird nicht gebraucht. Der Hauptchat trägt die ID als `google_client_id` in `werkbank-private/config.php` ein und spielt den Server neu ein (er liest die Datei nur beim Start); danach erscheint der Google-Knopf im Konto-Bogen.

Prüfung im Server: Das Google-ID-Token wird gegen Googles öffentliche Schlüssel geprüft (Signatur, Aussteller, Ablauf, Client-ID), erst dann wird das Konto angelegt oder verknüpft. Gleiche Adresse heißt gleiches Konto, die Werkstatt bleibt erhalten.

## E-Mail-Anmeldung
Registrieren mit E-Mail und Passwort, Anmelden, Abmelden, „Überall abmelden“, „Konto löschen“. Für eine Adresse, zu der es schon ein Konto gibt, lässt sich kein zweites anlegen; ein Passwort setzt man dort über „Passwort vergessen“.

E-Mails verschickt der Server über das Postfach der Domain (SMTP, `smtp_*` in der Konfiguration; Absender `mail_from`). Mit eingerichtetem Postfach antwortet die Registrierung immer gleich und legt das Konto erst über den Link aus der Bestätigungs-Mail an (`#/konto/bestaetigen/<token>`), zusammen mit dem Passwort, das bei der Registrierung gewählt wurde. Der Link allein genügt nicht: Sonst könnte jemand eine fremde Adresse mit dem eigenen Passwort registrieren, und ein Klick des Besitzers legte ihm das Konto an. „Passwort vergessen“ schickt einen Link `#/konto/reset/<token>`. Ohne Postfach bleibt die direkte Registrierung, und es gibt keinen Link für ein neues Passwort. Im privaten Modus (`werkbank-private/privat.json`, siehe `CLAUDE.md`) können sich nur die gelisteten Adressen anmelden.

## Erstes Mal auf der privaten Seite
Ist die Seite privat, steht auf der Anmeldeseite „Erstes Mal hier?“. Wer dort seine Adresse eingibt, bekommt eine Mail mit einem Link (eine Stunde gültig, einmal), wählt dahinter ein Passwort und ist angemeldet. Voraussetzung ist nur, dass die Adresse in `emails` in `privat.json` steht und das Postfach eingerichtet ist; ein Eintrag unter `accounts` ist dafür nicht nötig. Die Seite antwortet auf jede Adresse gleich. „Passwort vergessen?“ führt zum selben Ergebnis: Der Server schickt, was zur Adresse passt (neues Passwort oder erster Zugang). So lädst du jemanden ein: Adresse in `privat.json` ergänzen, Server neu starten, der Person die Adresse der Seite nennen. Erst danach lässt sich die Person in der App auch in eine Werkstatt einladen: Eine Einladung an eine Adresse, die nicht auf der Liste steht, lehnt der Server mit einem Satz ab.

## Angemeldete Geräte
Im Konto unter „Sicherheit“ steht jede Sitzung mit Browser und Art des Geräts („Chrome auf Windows“), dem Tag der Anmeldung und dem Tag der letzten Nutzung (geschrieben höchstens einmal je Stunde). Jede andere als die eigene lässt sich einzeln beenden, ihr Live-Kanal endet mit. Gespeichert wird nur dieser kurze Name (`sessions.label`), nie die ganze Browserkennung und keine Internetadresse. Sitzungen von vor dem 30.12. heißen „Unbekanntes Gerät“, bis sie wieder benutzt werden.

## Zweiter Schritt beim Anmelden (freiwillig)
Wer ihn unter „Sicherheit“ einschaltet, gibt nach dem Passwort noch den Code einer Authenticator-App ein (TOTP nach RFC 6238: sechs Ziffern, 30 Sekunden, SHA-1; ein Schritt Abweichung nach beiden Seiten; jeder Code gilt einmal). Konten ohne zweiten Schritt merken nichts davon.
- **Einschalten:** Passwort, dann der erste richtige Code. Danach zeigt die App einmal acht Wiederherstellungscodes. Neue gibt es durch Aus- und wieder Einschalten.
- **Ausschalten:** nur mit Passwort und Code (oder Wiederherstellungscode). Ein neues Passwort per Mail schaltet ihn nicht aus: Nach dem Zurücksetzen wird der Code verlangt.
- **Google:** Auch nach der Anmeldung mit Google wird der Code verlangt. Ein Google-Konto wird nicht mehr über die gleiche Adresse mit einem Konto verknüpft, das den zweiten Schritt hat (sonst wäre die Adresse allein ein Weg daran vorbei). Konten ohne Passwort brauchen zum Ein- und Ausschalten eine Anmeldung, die jünger als zehn Minuten ist.
- **In der Datenbank:** der Schlüssel verschlüsselt mit `app_secret` (AES-256-GCM, an das Konto gebunden), die Wiederherstellungscodes nur als Prüfsumme. **Wird `app_secret` geändert, gelten Schlüssel und Codes nicht mehr:** Dann hilft nur die Zeile unten. Ohne `app_secret` wird der zweite Schritt nicht angeboten.
- **Handy weg und keine Codes mehr:** Das kann nur der Betreiber lösen. Erst auf einem anderen Weg sicherstellen, dass wirklich der Besitzer fragt (eine Mail allein genügt nicht, wer das Postfach hat, könnte auch der Angreifer sein), dann in phpMyAdmin:

  ```sql
  DELETE FROM second_step WHERE user_id = (SELECT id FROM users WHERE email = 'adresse@beispiel.at');
  ```

  Die Codes und offenen Anmeldungen gehen von selbst mit. Danach genügt das Passwort, und der zweite Schritt lässt sich neu einrichten.

## Mails zur Sicherheit
Ist ein Postfach eingerichtet, bekommt die Adresse des Kontos eine kurze Mail bei: neuem Passwort, zweitem Schritt ein oder aus, Anmeldung mit einem Browser, den der Server für dieses Konto nicht wiedererkennt, benutztem Wiederherstellungscode, mehreren falschen Codes (ab dem fünften am Tag, höchstens eine Mail am Tag). Darin steht kein Link außer der Adresse der Seite. Jede Sorte hat ihr eigenes kleines Kontingent, die Anmeldung wartet nie auf die Mail.

## Adressen in der Datenbank
Seit 30.12. vergleicht die Spalte `email` in `users` und `pending` Zeichen für Zeichen (`utf8mb4_bin`; vorher zählten `é` und `e` gleich, eine ähnliche Adresse ließ sich daneben nicht anlegen). Der Server stellt das beim ersten Start einmal um. Der Vergleich ist strenger als der alte, deshalb kann keine vorhandene Zeile im Weg sein.

## Was abgeglichen wird
Nur „Meine Werkstatt“: Projekte, Geräte, Rollen, Aufgaben, Drucke, Berichte, Termine, Einkaufsliste, Energiewerte, dazu je Mitglied die eigenen Einstellungen. Wetter-Cache und Entwürfe bleiben im Browser. Abgeglichen wird je Eintrag (kurz nach der Eingabe), fremde Änderungen kommen über den Live-Kanal; jedes Konto hat eine persönliche Werkstatt und kann Mitglied in weiteren sein. Es wird nie still ersetzt:
- Liegen bei der ersten Anmeldung in einem Browser auf beiden Seiten unterschiedliche Stände, zeigt der Konto-Bogen beide, und der Nutzer wählt „Diesen Stand behalten“ oder „Stand aus dem Konto übernehmen“.
- Vor jedem Ersetzen wird die unterlegene Seite als Sicherung in den Browser geschrieben und zurückgelesen (`3druckwerkbank:echt:sicherung`); sie lässt sich im Konto-Bogen zurückholen, solange dieselbe Werkstatt offen ist.
- Ohne Verbindung bleiben Änderungen im Browser und werden gesendet, sobald der Server wieder antwortet.

## Pflege
- Neue Konfiguration hochladen: TUS-Upload nach `werkbank-private/config.php` (Pfad relativ zum Domain-Ordner, wie `public_html`), danach den Server neu einspielen oder neu starten.
- Tabellen ansehen: hPanel → Datenbanken → phpMyAdmin für die Datenbank der Hauptseite.
- Die Baustelle hat eine eigene Datenbank und eigene Testkonten (siehe `docs/regeln/zugang.md`).

## Geschichte: der alte PHP-Weg (bis 10.11. live, seit 30.12. nicht mehr im Repo)
Bis zum Umstieg auf den Node-Server lagen unter `public/api/` vier PHP-Dateien (`_lib.php`, `auth.php`, `state.php`, `health.php`), und die Oberfläche wurde in zwei Arten gebaut (mit und ohne `VITE_API=node`). Der alte Abgleich speicherte einen ganzen Stand je Konto in der Tabelle `werkstatt` und verlangte beim Schreiben `ifUpdatedAt` oder `force`; die Sitzung hieß `wb_session` (60 Tage), E-Mails gingen über PHP `mail()`. Seit 13.12. hat der Server die Adresse `/api/state` nicht mehr, seit 30.12. gibt es nur noch einen Build (die Variable `VITE_API` schaltet nichts mehr). Wer den alten Stand braucht: Git-Verlauf vor dem 30.12., und die Sicherung der statischen Seite samt PHP vom 10.11. unter `reference/backup-vor-node/public_html.zip` (nicht im Git).
