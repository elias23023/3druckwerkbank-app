# Zugang: Tor, Konten, Passwörter, Sitzungen

Lies das, bevor du `server/tor.js`, `server/zugang.js`, `server/passwoerter.js`, die Wege unter `/auth/` in `server/index.js`, `src/lib/cloud.ts`, `src/lib/verbindung.ts`, `src/ui/Konto.tsx`, `src/ui/KontoSicherheit.tsx`, `src/ui/Datenschutz.tsx`, `src/ui/Einladung.tsx` anfasst.
Einrichten der Anmeldung (Google, Mail, Schlüssel): `docs/Login-Einrichtung.md`.

## Privater Modus
- **Hauptseite und Baustelle sind privat.** Schalter ist eine Datei, kein Code: `werkbank-private/privat.json` neben dem `public_html` der jeweiligen Website: `{ "emails": ["…"], "accounts": [{ "email": "…", "password_hash": "$2b$12$…" }] }`. Der Server liest sie nur beim Start.
- **Fehlt die Datei auf der Hauptseite, ist die Seite offen**, außer in `config.php` steht `'privat' => true` (`WERKBANK_NUR_PRIVAT`; auch `1` oder ein Wert, den niemand lesen kann, schließt, nur `false`, `0`, `null` und `'nein'` lassen offen). Ist sie da, aber unlesbar oder leer, bleibt die Seite zu. Die Baustelle startet ohne eigene Liste gar nicht.
- **Ohne eine lesbare Adresse (Datei kaputt, leer oder verloren) kommt niemand hinein, aber niemand gilt als abgemeldet:** Wer eine Sitzung hat, bekommt auf jedem Weg 503 (`kind: "db"`: Seite, `/sw.js`, `/api/health`, jede Anfrage). Cookie und Werkstatt im Browser bleiben, die Seite sagt „Gerade geschlossen“ und fragt von selbst wieder. Ohne Sitzung ist es die Anmeldeseite. Das Protokoll sagt es beim Start (`note privat.json`). Eine geleerte Liste meldet also niemanden ab: Sitzungen warten, bis der Server mit einer Adresse darin neu startet.
- Öffnen: Datei löschen, die Zeile `'privat' => true` entfernen, neu einspielen. Nur auf das Wort des Eigentümers.
- Nur gelistete Adressen können sich anmelden; eine Sitzung einer anderen Adresse zählt als abgemeldet.
- `accounts` sind Testkonten ohne Postfach. Der Server legt sie beim Start an, wenn es sie nicht gibt. Löscht der Besitzer ein solches Konto, kommt es nicht zurück (Tabelle `dropped`), erst ein neuer Hash in der Datei legt es neu an.
- Testkonten der Baustelle: ein eigenes Konto unter unserer Adresse, `werkbank-test2@example.com`. Passwörter stehen nicht im Repo.
- Lokal testen: Server mit `WERKBANK_PRIVAT=<datei>` starten. **Keine Passwörter und keine echten privaten Adressen ins Repo, in Skripte oder in diese Dateien.**

## Tor (`server/tor.js`, `makeGate`)
- Ohne Sitzung gibt der Server nur: die Seite, `/privat.css`, `/privat.js`, `/warten.js` (fragt auf den Warteseiten nach), `/sw.js` (ein Wächter, der alte Zwischenspeicher der installierten App leert), vier Symbole und genau 24 Dateien unter `/tor/` (Wolkenmeer je Jahreszeit bei Tag und Nacht, Heute-Insel, vier Schriften). Alles andere mit Dateiendung antwortet 401.
- Neue Datei fürs Tor: in `pictures()` oder `FONTS` eintragen, nie ein Muster über einen Ordner.
- Das Formular hat `method=post` und einen gesperrten Knopf, bis das Skript läuft: Das Passwort darf nie in der Adresse landen.
- Keine Größe springt zwischen den Modi (`an`, `erst`, `weg`, `neu`): Meldungen ersetzen den Vorspann im festen Platz.
- Hell oder dunkel folgt dem System, die Jahreszeit dem Monat.
- Marken in der Adresse: `#abgemeldet` (hier abgemeldet), `#sitzung` (die Sitzung endete woanders). `leavePrivate(mark)` in `src/lib/cloud.ts` setzt sie.
- `POST /tor/link` und `/auth/reset-who` sagen, ob ein Rücksetz-Link noch lebt und wem er gehört.
- „Erstes Mal hier?“: `/auth/reset-request` schickt einer gelisteten Adresse ohne Konto einen ersten Link (Zeile in `pending` mit leerem `password_hash`), `/auth/reset` legt damit das Konto an. Wem ein Link gehört, sagt allein `linkOwner`. Wer `pending` für eine Bestätigung liest, schließt leere Hashes aus.
- Solange die Seite privat ist, nimmt das Tor nur den Rücksetz-Link entgegen, keinen Bestätigungslink.
- Die Anmeldeseite löscht das Sitzungs-Cookie nur, wenn der Server die Sitzung nachgesehen hat und sie zu Ende ist. Kann er das nicht sagen (Datenbank weg, Tabellen noch nicht da, Konfiguration fehlt, oder die Sitzung lebt und die Liste ist unlesbar), bekommt der Browser auf jedem Weg 503 mit einer Warteseite, nie die Anmeldeseite und nie den Wächter. Die Warteseite sagt, was stimmt: „Kurze Störung“ (Datenbank), „Wir bauen kurz um“ und nach zwei Minuten „Das dauert länger“ (Tabellen), „Gerade geschlossen“ (Konfiguration oder Liste, `GATE.closed`).
- Keine Schrift unter 12 px. Das Schild auf der Insel ist Schrift im Bild, wie `island__tafel` in der App.
- Prüfen: `node scripts/tor-test.mjs`. Entwurf: `docs/tor-vorschlag/bau.mjs`.

## Passwörter
- **Nur über `hashPw(req, …)` und `checkPw(req, …)`.** Sie rechnen in einem eigenen Faden, eine nach der anderen: höchstens 40 warten, 4 je Anschluss, 12 je Netz, die letzten 10 Plätze gehören bekannten Browsern. Ist die Reihe voll: 429 `rate`.
- Fehlversuche nur über `guess(key, max, ok)`: Zeile zuerst schreiben, bei Treffer oder Ablehnung zurücknehmen.
- Mindestens 8 Zeichen, höchstens 72 Byte, keines der häufigsten Passwörter, kein Allerweltswort mit nur Ziffern und Zeichen davor oder dahinter („Werkbank2027!“), nicht die eigene Adresse und nicht ihr Name mit Ziffern, auch zusammengeschrieben („EvaMuster99“ zu eva.muster@…) (`tooCommon`, `nearAddress`). Geprüft nur beim Setzen (Registrierung, erster Zugang, neues Passwort über den Link), nie beim Anmelden: Bestehende Passwörter gelten weiter. Kein Satz dazu enthält das Wort „Link“, sonst hält ihn das Tor für einen toten Link.
- Registrierung: 10 Versuche je Anschluss in 15 Minuten. In Tests nicht in einer Schleife registrieren.

## Sitzungen und Browser
- Cookie `__Host-wb_session`, 30 Tage gleitend, in der Datenbank nur als Hash.
- Cookie `__Host-wb_geraet` (ein Jahr, bleibt beim Abmelden, geht mit dem Konto, bis zu fünf Konten, ungültig nach einem neuen Passwort): öffnet nichts, entsteht nur bei einer Anmeldung und nie aus einer Sitzung allein, gibt dem Browser nur seinen eigenen Zähler, damit niemand den Besitzer aussperrt. **Ein neues Cookie gehört auf die Datenschutzseite.**
- **Von Passwort, Google oder Rücksetz-Link zur Sitzung führt nur `access.signIn`** (`server/zugang.js`). `setSession` rufen sonst nur die direkte Registrierung und der zweite Schritt. `zugang-test` prüft das.
- Wer nach einer Passwortprüfung eine Sitzung oder ein Ticket schreibt, gibt `proof` (den geprüften Hash) mit, sonst überlebt eine alte Anmeldung das neue Passwort.
- Jeder Weg, der Sitzungen beendet, ruft gleich danach `ws.hangUpUser(id)` oder `ws.hangUpSession(hash)` (Live-Kanal), vor dem nächsten Schritt, der scheitern kann.
- Eine Anmeldung, die während „Überall abmelden“ läuft, bekommt 409 `ended`. Das gilt für einen Prozess; so läuft die Seite.
- Abmelden leert den Zwischenspeicher des Browsers (`Clear-Site-Data`).
- Angemeldete Geräte: gespeichert wird nur ein Name aus fester Liste („Chrome auf Windows“), kein User-Agent, keine Adresse.

## Zweiter Schritt (Code aus einer App, freiwillig je Konto)
- Die Anmeldung antwortet 401 mit `kind: "second"` und einem Ticket (5 Minuten, einmal). **Ein 401 mit `second` oder `code` heißt nie „abgemeldet“.**
- Falsche Codes zählen je Browser erst für sich, wenn er den zweiten Schritt schon einmal geschafft hat (`second_known`). Ein neues Passwort gibt den Tageszähler einmal am Tag frei.
- `app_secret` nie ändern, solange jemand den zweiten Schritt hat oder ein Bambu-Konto verbunden ist. Handy und Codes weg: die SQL-Zeile in `docs/Login-Einrichtung.md`.

## Konten und Adressen
- Ein Konto zählt nur bei genau gleicher Adresse (`sameEmail`; `users.email` und `pending.email` sind `utf8mb4_bin`). Adressen klein schreiben, bevor sie verglichen werden. Erlaubt ist nur, was `validEmail` annimmt.
- Registrieren mit Mail: Die Antwort ist immer gleich, das Konto entsteht erst über den Link (`/auth/confirm`, Route `#/konto/bestaetigen/<token>`). `/auth/confirm` braucht Link **und** Passwort und meldet niemanden an. Ohne Mail bleibt die direkte Registrierung.
- Ein neuer Rücksetz-Link löscht frühere nicht.
- **Was sich nicht zurücknehmen lässt, fragt am Server vorher `reauth(req, u, …)`** und meldet sich danach über `NOTICES`. Die Nachricht geht gleich nach dem Commit hinaus: Was danach noch an der Datenbank wartet (`codesAgain`, `passedNow`), hält weder sie noch die Antwort mit den Wiederherstellungscodes auf. Eine Werkstatt löscht nur, wer Namen und Passwort mitschickt (`POST /workshops/:id/delete`: 400 `name`, 403 `credentials`, 403 `fresh` für Konten ohne Passwort, deren Sitzung älter als zehn Minuten ist).
- „Überall abmelden“ nennt vorher, wie viele Mitglieder und offene Einladungen bleiben (`bleibtSatz` in `src/lib/geraete.ts`).
- Konto löschen: `POST /api/auth/delete`, im Browser `deleteAccount`, Sätze je Antwort in `src/lib/kontoLoeschen.ts`. Die Kopie im Browser bleibt, bis der Nutzer sie eigens löscht.
- Die Datenschutzseite (`src/ui/Datenschutz.tsx`) sagt nur, was der Code tut. `KONTAKT` ist leer und gehört dem Betreiber; er kann die Zeile auch als `contact` in `config.php` setzen.

## Im Browser (`src/lib/cloud.ts`, `src/lib/verbindung.ts`)
- `AuthState.reach` (`ok`, `weg`, `ohne`) trennt „Server nicht erreichbar“ von „abgemeldet“. Bei `weg` bleibt `user`, wie er war.
- Jeder Aufruf läuft über `call()`, ein 401 nur über `sessionEnded()`. `askHealth()` fragt nach 3 s, 10 s, dann alle 30 s, sofort bei `online` und beim Zurückkehren in den Tab. Ein versteckter Tab fragt nicht von selbst nach; er fragt sofort, wenn er wieder gesehen wird (`seenAgain`, Test: `node scripts/serverfrage-test.mjs`).
- **Jeder Weg, auf dem ein Konto geht, ruft `clearFileCache` (private Bilder) und `dropSyncMarks(<Konto>)` (Abgleich-Protokoll und die Notizen dieses Kontos; die eines anderen Kontos bleiben).** Mit der Kopie einer fremden Werkstatt geht auch, was „Bereich zurücksetzen“ von diesem Konto beiseitegelegt hat (`…:defekt`). „Kopie löschen“ nimmt alles.
- Bevor jemand als angemeldet gilt, räumt `setAuth` auf der privaten Seite die Kopie eines **anderen** Kontos weg (`fremdeKopie`). Wann die Kopie nach einer beendeten Sitzung oder nach „Abmelden“ geht, sagen `kopieNachSitzung` und `kopieNachAbmelden` (`src/lib/verbindung.ts`). Abmelden fragt einmal `/workshops` und entfernt sonst nur die Kopie einer fremden Werkstatt. „Abmelden“ auf der privaten Seite lässt nichts zurück.
- **Offene Entscheidung des Eigentümers:** `KEEP_AFTER_ENDED` steht auf `false`: Endet auf der privaten Seite eine Sitzung ohne „Abmelden“ hier, wird die Werkstatt aus dem Browser entfernt, samt Ungesendetem. `true` ließe sie liegen; ein verlorenes Gerät behielte dann die Kopie. Der Zwilling steht in `server/tor.js`: beide gemeinsam ändern.
- Beim Abmelden auf der privaten Seite gehen alle Browser-Schlüssel der App, außer den Ansichts-Einstellungen, die `wipePrivate` samt `istGrafikwahl` (`src/lib/cloud.ts`) und `STAYS` (`server/tor.js`) nennen: beide Listen gemeinsam ändern, `tor-test` vergleicht sie.
- `3druckwerkbank:konto` merkt das zuletzt angemeldete Konto (`last`) und geht bei „Abmelden“ und „Konto löschen“. `3druckwerkbank:werkstatt-hinweis` hält den Satz, der nach dem Verlust einer Werkstatt stehen bleibt, an sein Konto gebunden.
- Das Zeichen am Konto-Knopf rechnet `zeichen()` in `src/lib/verbindung.ts` (abgemeldet, gespeichert, speichert, getrennt, „braucht dich“).
- Fragen stehen im Bogen (`.konto-frage`, `useFrage` und `Frage` aus `src/ui/Konto.tsx`), nie als Browser-Dialog. Ihr Bestätigen-Knopf nimmt erst 0,5 s nach dem Erscheinen einen Klick. `signOut` und `signOutEverywhere` verlangen die Frage des Bogens als Argument.

## Einladungen
- `GET /api/invite/<token>` nennt Werkstatt, Einladenden und Rolle, ohne Sitzung und ohne die Einladung zu verbrauchen. Angenommen wird erst nach „Annehmen“ (`src/ui/Einladung.tsx`, Link `#/einladung/<token>`).

## Prüfen
- Ohne Server: `tor-test`, `zugang-test`, `passwoerter-test`, `verbindung-test`, `kontoloeschen-test`, `server-schutz-test`.
- Mit Server und Datenbank: `node scripts/mail-test.mjs --browser --public <gebaute Oberfläche>`. Die Angriffe stehen in `scripts/zugang-angriff.mjs`, `scripts/zugang-faelle.mjs` und `scripts/zugang-haerte.mjs`, Ausfälle mitten in einem Schritt, eine unlesbare Liste und eine fehlende Konfiguration in `scripts/zugang-tuer.mjs`; Adressen dürfen sich dort nicht wiederholen.
- Die Browserprüfungen (`verify.mjs`, `scripts/wasser/*`) laufen nur lokal, weil beide Seiten privat sind.

## Neu (noch einzuordnen)
- Eine Marke im Cookie `__Host-wb_geraet` entsteht nur bei einer Anmeldung und endet mit einem neuen Passwort. Wer `password_hash` ändert, ohne dass sich das Passwort ändert, erneuert sie mit `markDevice`. `knownDevice` und `markDevice` immer mit `await`.
- Das Passwort einer Anmeldung prüft `checkSignIn`, nicht `checkPw`: Eine Ablehnung kostet dort immer dieselbe Rechenarbeit, sonst verrät die Dauer, ob es das Konto gibt.
- Wer nach dem Lesen eines großen Körpers schreibt, fragt nicht nur die Rolle, sondern auch die **Sitzung** noch einmal, gesperrt in derselben Transaktion (`/ops`). Sonst schließt ein abgemeldetes Gerät eine offen gehaltene Änderung noch ab.
- Einladungen ändern (verschicken, annehmen) sperrt zuerst die Zeile der Werkstatt. Angenommen ist nur, wer die Einladung dabei selbst verbraucht hat. Grenzen (zehn Werkstätten, zwanzig Plätze) zählen innerhalb dieser Sperre.
- „Erneut senden“ beendet die frühere Einladung erst, wenn die neue E-Mail hinaus ist.
- Auf der privaten Seite lehnt der Server eine Einladung an eine nicht gelistete Adresse ab (403 `private`). Das verrät Angemeldeten, ob eine Adresse auf der Liste steht; das ist in Kauf genommen, am Tor bleibt jede Antwort gleich.
- Das Kontingent der Einladungen zählt je Werkstatt, je einladendem Konto und je Adresse (`mayInvite`), nie nur je Adresse: Sonst hält ein fremdes Konto die Einladungen anderer auf.
- Jede Nachricht aus `NOTICES` wartet in `gather`, bis sie hinaus ist, auch die zu Passwort und zweitem Schritt. Ihr Text bekommt eine Liste mit Zeitpunkten (`fresh`, `lines`): „gerade eben“ steht nur in einer, die sofort hinausging. „Konto gelöscht“ (`deleted`) geht als Einzige auch ohne Konto hinaus.
- Wer über eine Einladung ans Tor kommt und erst einen Link für ein Passwort braucht, findet danach zurück: Das Tor schickt die Einladung mit, der Link aus der E-Mail heißt dann `#/konto/reset/<token>/einladung/<token>`. Der Server hängt sie nur an, wenn sie genau dieser Adresse gilt; sonst sagt die E-Mail, dass der erste Link noch einmal zu öffnen ist.
- Was auf eine angemeldete Person wartet, sagt `GET /invites/mine`, angenommen wird es mit `{ workshop }` statt des Links. Beides gilt nur für eine bestätigte Adresse (`email_verified`), und der Schlüssel des Links wird nie genannt.
- Jedes Passwort geht durch `makeHasher` und dort durch `toWellFormed()`: Ein halbes Zeichen (`\ud800`) ließ `bcryptjs` Sekunden rechnen und Gigabyte belegen. Woran ein Faden scheitert, der schon bereit war (er meldet einen Fehler, stirbt oder schweigt 30 s), das lehnt der Server ab und rechnet es nie auf dem Hauptthread nach. Nur wenn der Faden gar nicht startet, rechnet der Hauptthread.
