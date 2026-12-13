# Protokoll Prüfer C: Erster Start und Bedienfluss

Stand: Branch `welt/handy-optik`, HEAD 11cf144. Nur gelesen und bedient, nichts im Repository geändert.
Zeit der Prüfung: 12.12.2026 abends bis 13.12.2026 kurz nach Mitternacht. Die Maschine war geteilt (bis zu drei weitere Prüfer).

## So wurde geprüft

- Oberfläche ohne Server: `http://localhost:4173` (Vorschau). Uhr steht auf Freitag, 13.11.2026, 12:40 Uhr und wird von Hand weitergestellt. Wetter ist ein fester Beispielstand der Helfer. Die Ortssuche antwortet mit zwei erfundenen Treffern für „Linz“.
- Desktop: 2000×993, Helfer `scripts/wasser/desktop-lib.mjs` (`openDesktop`, `uhr: 'steht'`). Handy: 390×844 mit Fingertipp, Helfer `scripts/wasser/lib.mjs` (`session().app`).
- Echter Server: `http://localhost:3111` (Testvariante, echte Zeit, 1920×1080 und 390×844).
- Immer nur ein eigener Browser. Jeder Lauf endete mit `errors []` (keine Seitenfehler).
- Eigene Skripte: `w.mjs`, `h.mjs` (Rahmen), `d0.mjs` bis `d10.mjs` (Desktop), `h0.mjs` bis `h6.mjs` (Handy), `s1.mjs` bis `s3.mjs` (Server). Gespeicherte Zustände in `roh/`. Bilder in `bilder/` (JPEG, aus den PNG umgewandelt).
- Keine Befunde, sondern Folgen des Werkzeugs: „gleich“ bei stehender Uhr, Punkt statt Komma in Zahlenfeldern, englische Meldung des Browsers bei Pflichtfeldern, verschobene Bühne nach automatischem Scrollen.

## Zahlen auf einen Blick

| Was | Desktop | Handy |
|---|---|---|
| Weg in „Meine Werkstatt“ | 2 Klicks | 3 Tipps |
| Ort setzen | 3 bis 4 Klicks, 1 Eingabe | 4 bis 5 Tipps, 1 Eingabe, 730 px weit unten im Bogen |
| Drucker anlegen | 3 Klicks, 1 Eingabe | 3 Tipps, 1 Eingabe |
| AMS anlegen | 4 Klicks, 1 Eingabe | 5 Tipps, 1 Eingabe |
| Eine Rolle anlegen | 3 Klicks, 1 Eingabe | 5 Tipps, 1 Eingabe |
| Projekt mit Bild | 9 Klicks, 1 Eingabe (mindestens 7 Klicks ohne Bild) | 10 Tipps, 1 Eingabe |
| Zwei Aufgaben | 2 Klicks, 2 Eingaben, je Enter | 2 Tipps, 2 Eingaben, je Enter |
| Druck planen und starten | 5 Klicks | 4 Tipps |
| Ergebnis buchen | 2 Klicks (Hinweis, „Erfolg“) | 2 Tipps |
| Abschließen und archivieren | 2 Klicks, 1 Pflichteingabe | 2 Tipps, 1 Pflichteingabe |
| Sicherung exportieren | 2 Klicks | 3 Tipps und 990 px Scrollen |
| Bereich wechseln und zurück | 4 Klicks | 6 Tipps |
| **Bis die App lebt** (eigener Inhalt auf Heute, Projekte, Druck, Material) | **etwa 26 Klicks und 5 Eingaben, 7 Bögen, 5 Welten** | **etwa 31 Tipps und 5 Eingaben** |

„Bis die App lebt“ setzt sich so zusammen. Desktop: Bereich 2, Ort 4, Drucker 3, Rolle 3, Projekt 8 mit Dock, Aufgabe 2, Druck planen und starten 4. Handy: Bereich 3, Ort 5, Drucker 3, Rolle 5, Projekt 9, Aufgabe 2, Druck 4.

---

# Teil 1: Desktop 2000×993, leerer Bereich „Meine Werkstatt“

## 0. Erster Start

- Ein frischer Browser landet in der **Beispiel-Werkstatt** (`src/lib/workspace.ts:11`: alles außer `'echt'` ist `'demo'`). Zu sehen: Chip „Beispiel“ oben links, Hinweise (7). Kein Wort dazu, dass das Beispieldaten sind. Bild: `bilder/d0-erster-start-demo.jpg`.
- Weg in den eigenen Bereich: Chip „Beispiel“, dann „Zu „Meine Werkstatt“ wechseln“. 2 Klicks. Die Seite lädt neu und zeigt Start. Keine Rückmeldung außer dem Chip. Bild: `bilder/d0-bereich-bogen.jpg`.
- Die Startseite sieht im leeren Bereich genauso aus wie im Beispiel. Nur der Chip und die Zahl an den Hinweisen sind anders. Bild: `bilder/d0-leer-start.jpg`.
- Gezögert: Ich wusste nicht, dass ich im Beispiel bin, bis ich den kleinen Chip las. Im leeren Bereich sagt mir Start nicht, womit ich anfangen soll.

## 1. Ort für das Wetter

- Weg: Zahnrad oben rechts, im Bogen „Einstellungen“ das Feld „Ort“ (bei y = 644 von 993, ohne Scrollen sichtbar), Name tippen, Enter, Treffer wählen. Rückmeldung: Hinweis „Ort für das Wetter: Linz“. Gespeichert wird „Linz, Linz Stadt“.
- Bilder: `bilder/d1-einstellungen-ort.jpg`, `bilder/d1-ort-treffer.jpg`, `bilder/d1-ort-gewaehlt.jpg`, `bilder/d1-start-nach-ort.jpg`.
- Gezögert: Ich habe den Ort zuerst in der Wetter-Welt und an der Tageskarte gesucht. Dort gibt es keinen Knopf und keinen Link dazu. Der Name des Orts ist nur Text.
- Der leere Bereich ist schon mit einem Ort belegt: „Weitra, Niederösterreich“. Dazu 5 kWp Solaranlage. Quelle: `src/seed.ts:8-9` (`DEFAULT_SETTINGS`), übernommen in `makeEmptySeed` (`src/seed.ts:171-172`). Die Wetter-Welt ist deshalb vom ersten Moment an voll, aber für einen fremden Ort. Heute zeigt „Druckfenster / Morgen gutes Druckfenster / ab 11:00 Uhr · ≈ 5,1 kWh Solar / Schätzung · 5 kWp“, obwohl niemand eine Anlage angegeben hat. Bilder: `bilder/d0-leer-wetter.jpg`, `bilder/d0-leer-heute.jpg`.
- Fehler bei der Suche stehen als Etikett unter dem Feld: „Kein Ort gefunden. Probiere einen anderen Namen oder die Postleitzahl.“ und „Der Standort wurde nicht freigegeben.“ Gut lesbar. Bild: `bilder/d1-ort-nichts.jpg`.
- Mit Solaranlage 0: „Kein Solarfenster in Sicht … Schätzung · 0 kWp“ und in der Wetter-Welt „Frost -0 °C am Dienstag“ (`src/lib/weather.ts:130`, `toFixed(0)` macht aus -0,4 ein „-0“). Bilder: `bilder/d8-start-pv0.jpg`, `bilder/d8-wetter-pv0.jpg`.

## 2. Drucker anlegen

- Weg: Heute oder 3D-Druck, „Drucker anlegen“, Name tippen, „Speichern“. 3 Klicks, 1 Eingabe. Rückmeldung: Hinweis „Drucker „Bambu P1S Keller“ angelegt“. Der erste Drucker wird Standarddrucker.
- Bilder: `bilder/d2-geraetform-leer.jpg`, `bilder/d2-nach-drucker.jpg`.
- Prüfung der Eingabe: „Speichern“ ist gesperrt, bis ein Name da ist. Kein Stern am Feld, kein Text am Knopf (`title` leer).
- Verlorene Eingabe: Escape schließt das Formular ohne Frage. Ein Klick neben den Bogen auch. Beim nächsten Öffnen ist der getippte Name weg. Ursache: `src/ui/Sheet.tsx:20` (Escape) und `src/ui/Sheet.tsx:34` (Klick auf den Grund) rufen direkt `onClose`.
- Sackgasse danach: Die Druck-Welt zeigt „Kein Druck läuft / Plane einen Druck aus einem Projekt heraus: Projekt öffnen, dann „Neuen Druck planen“.“ Der einzige Hauptknopf heißt „Bambu P1S Keller starten“ und ist gesperrt, ohne Erklärung. Es gibt noch kein Projekt und keinen Knopf dorthin. Bild: `bilder/d2-druck-mit-drucker.jpg`. Quelle: `src/worlds/Druck.tsx:104` und `:122`.

## 3. AMS und zwei Rollen

- AMS: „+“ bei den Geräten, Art „AMS“, Name, „Speichern“. Hinweis „AMS „AMS 1“ angelegt“. Bilder: `bilder/d3-ams-form.jpg`, `bilder/d3-druck-mit-ams.jpg`.
- Die Fächer des AMS füllt man nur über „verwalten“ (Auswahlfelder „Rolle in Slot 1“ bis 4). Keine Rückmeldung nach der Wahl. Im Formular der Rolle gibt es keinen Weg ins Fach. Bilder: `bilder/d8-ams-verwalten.jpg`, `bilder/d8-druck-ams-belegt.jpg`.
- Rolle: Material, „Erste Rolle anlegen“, Bezeichnung tippen, „Speichern“. Hinweis „Rolle gespeichert“ (derselbe Text beim Anlegen und beim Ändern). Bilder: `bilder/d3-rolle-form-leer.jpg`, `bilder/d3-nach-rolle1.jpg`, `bilder/d3-material-zwei-rollen.jpg`.
- Prüfung der Eingabe: „Speichern“ gesperrt ohne „Bezeichnung“, kein Hinweis warum.
- Verlorene Eingabe: Escape verwirft die getippte Bezeichnung ohne Frage.

## 4. Projekt mit Bild und zwei Aufgaben

- Weg: Projekte, „Neues Projekt“, fünf Schritte: Idee, Projektart, Einsatzbereiche, Projektwelt, Details. Mit Bild und einem Einsatzbereich 9 Klicks und 1 Eingabe. Ohne Bild mindestens 7 Klicks und der Name. Rückmeldung: Hinweis „Projekt „Halter für Gartenschlauch“ angelegt“, die Insel erscheint. Bilder: `bilder/d4-projekt-s1.jpg` bis `bilder/d4-projekt-s5.jpg`, `bilder/d4-projekt-s1-bild.jpg`, `bilder/d4-projekt-angelegt.jpg`.
- Der Text der leeren Projektseite sagt „Eine Idee und ein Name reichen für den Anfang.“ (`src/worlds/Projekte.tsx:103`). Tatsächlich ist auch die Projektart Pflicht, und es sind fünf Schritte.
- Prüfung der Eingabe: „Weiter“ ist in Schritt 1 ohne Name und in Schritt 2 ohne Art gesperrt. Kein Hinweis, was fehlt.
- Verlorene Eingabe: Escape in Schritt 2 schließt den Bogen. Beim Wiederöffnen sind Name und Beschreibung noch da (Entwurf, `src/forms/ProjektForm.tsx:67` und `:74`), das Bild ist weg und der Bogen beginnt ohne Hinweis wieder bei Schritt 1. Bild: `bilder/d4-projekt-wieder-offen.jpg`. Das Projektformular ist das einzige Formular mit Entwurf (`setDraft` kommt nur in `ProjektForm.tsx` vor).
- Das Bild liegt danach als Datei „Idee.jpg“ (Art `skizze`) im Feld „Bilder“. Das Feld „Dateien“ zeigt trotzdem „0“.
- In der Projektwelt ist „Abschließen“ der einzige Hauptknopf eines frisch angelegten Projekts. Bild: `bilder/d4-innen-neu.jpg`.
- Vier Zeichenknöpfe haben keinen Namen für Vorleseprogramme (nur `title` „Alles anzeigen“).
- Aufgaben: Feld „Aufgabe hinzufügen … (Enter)“, tippen, Enter. Zweimal. Kein Hinweis nötig, die Aufgabe steht sofort in der Liste. Bild: `bilder/d4-innen-aufgaben.jpg`.

## 5. Druck planen, starten, Zeit ablaufen lassen, Ergebnis buchen

- Planen: „Neuen Druck planen“. Der Bogen ist vorbelegt (Name = Projektname, 90 min, 30 g, erste Rolle). Einziger Knopf: „In Warteschlange“. Hinweis „Druck in die Warteschlange gelegt“, 30 g sind reserviert. Bilder: `bilder/d5-druck-planen.jpg`, `bilder/d5-innen-nach-planen.jpg`.
- Starten: Zeile des Drucks anklicken, im Bogen „Jetzt starten“. **Kein Hinweis.** Zusammen 5 Klicks, davon einer zum erneuten Öffnen. Bilder: `bilder/d5-drucksheet-wartend.jpg`, `bilder/d5-druck-laeuft.jpg`.
- Ohne Drucker: Der Bogen sagt „Für einen Druck brauchst du zuerst einen Drucker. …“ mit „Drucker anlegen“ und „Später“. Nach dem Speichern des Druckers steht man wieder auf dem Projekt und muss „Neuen Druck planen“ noch einmal drücken. Bilder: `bilder/d9-druck-ohne-drucker.jpg`, `bilder/d9-nach-drucker.jpg`.
- Uhr auf 13:25: „50 % noch 45 min“. Bild: `bilder/d5-druck-halb.jpg`.
- Uhr auf 14:12: Hinweis „Druckzeit abgelaufen: Halter v1 Testdruck. Bitte Ergebnis buchen.“, Hinweise (1), Feld „100 % Zeit abgelaufen“. Im Speicher `resultDue: true`, Status weiter „läuft“. So ist es gewollt. Bilder: `bilder/d5-zeit-um.jpg`, `bilder/d5-heute-zeit-um.jpg`, `bilder/d5-hinweise.jpg`.
- Ergebnis: Hinweis anklicken, im Bogen „Erfolg“. **Ein Klick bucht sofort und endgültig.** Gezählt: 0 Rückfragen, 0 Hinweise. Der Bogen geht zu. Die Rolle hat 970 statt 1000 g, reserviert 0. Bilder: `bilder/d5-ergebnis-bogen.jpg`, `bilder/d5-gebucht.jpg`.
- Quelle: `src/forms/Kleine.tsx:62` (`s.finishPrint(p.id, 'erfolg', used); s.closeSheet();`, ebenso für „Nacharbeit nötig“ und „Fehldruck“). `finishPrint` (`src/store.ts:335-347`) steht nicht in der Liste für „Rückgängig“ (`src/store.ts:395-407`) und lehnt einen gebuchten Druck ab (`p.booked`). Die drei Knöpfe stehen bei jedem laufenden Druck, auch vor Ablauf der Zeit. „Druck abbrechen“ daneben fragt nach.
- Das Zahlenfeld „30“ links neben den Knöpfen hat keine sichtbare Beschriftung (nur `title` „tatsächlich verbrauchte Gramm“).
- Der Bogen eines fertigen Drucks hat keine Aktion mehr außer „Schließen“ und dem Projekt. Ein falsches Ergebnis lässt sich nicht mehr ändern. Bild: `bilder/d6-druck-fertig-bogen.jpg`.
- Der Status zeigt den rohen Wert „erfolg“ (`src/forms/Kleine.tsx:66`), ebenso im Reiter „Drucke“ (`src/worlds/Druck.tsx:158`). Bild: `bilder/d5-detail-drucke.jpg`.

## 6. Historie

- Projektwelt, Feld „Historie“, und im Bogen der Reiter „Historie“. Einträge: „Druck erfolgreich: … / 30 g verbraucht“, „Projekt angelegt“. Bilder: `bilder/d5-innen-historie.jpg`, `bilder/d5-detail-historie.jpg`.
- Jeder Eintrag zeigt nur das Datum („13.11.“, dreimal). Keine Uhrzeit. Der Start eines Drucks steht nicht in der Historie, nur das Ergebnis.

## 7. Abschließen und archivieren

- Weg: „Abschließen“, Feld „Ergebnis in einem Satz“ ausfüllen, „Bewusst abschließen“. Rückmeldung: Hinweis „Projekt abgeschlossen und archiviert“ mit „Rückgängig“ (8 Sekunden). Die Ansicht springt ins Archiv. Bilder: `bilder/d6-abschliessen.jpg`, `bilder/d6-archiviert.jpg`, `bilder/d6-archiv.jpg`.
- Prüfung der Eingabe: „Bewusst abschließen“ ist gesperrt, solange „Ergebnis in einem Satz“ leer ist (`src/forms/Kleine.tsx:146`). Das Feld hat keinen Stern, der Knopf keinen Text dazu. Ich habe erst nach dem zweiten Versuch verstanden, warum nichts geht.
- Wortlaut im Bogen: „2 offene Aufgabe(n) bleiben offen“ (`src/forms/Kleine.tsx:148`), „… Kosten und 1 Dateien.“ (`:153`). Im Bericht: „1 DRUCKE (0 FEHLDRUCK)“ (`:166`).
- Verlorene Eingabe: Escape verwirft die getippten „Erfahrungen“.
- Danach in der Projekte-Welt wieder die Karte „Dein erstes Projekt“ (`src/worlds/Projekte.tsx:103`), obwohl schon ein Projekt im Archiv liegt. Bild: `bilder/d6-projekte-nach-archiv.jpg`.
- **Kein Weg zurück.** Nach den 8 Sekunden gibt es kein „Wieder öffnen“. Suche im Quelltext nach `Wieder öffnen|reaktiv|unarchive|reopen`: kein Treffer. Das archivierte Projekt bietet „Bearbeiten“, „Duplizieren“, „Als Vorlage“ und weiter „Neuen Druck planen“. Die Karte im Archiv bietet „Als Ausgangspunkt für neues Projekt“ und „Projekt ansehen“. Bilder: `bilder/d10-innen-archiviert.jpg`, `bilder/d10-archiv-karte.jpg`.
- Die Station lässt sich am archivierten Projekt weiter umstellen (`src/worlds/ProjektInnen.tsx:53`). Ergebnis im Speicher: Station „Druck“, weiter archiviert, Fortschritt 100. Keine Rückmeldung. Bild: `bilder/d7-archiviert-station-druck.jpg`.
- Die zwei offenen Aufgaben des archivierten Projekts stehen weiter in „Aufgaben heute 2“ (`src/worlds/Heute.tsx:20` filtert nur nach erledigt und übersprungen). Bild: `bilder/d10-heute-nach-archiv.jpg`.

## 8. Wiederfinden mit der Suche

- Weg: Suchfeld oder Strg K, „Gartenschlauch“ tippen, Enter. Treffer in den Gruppen ARCHIV, AUFGABEN, DRUCKE, HISTORIE. Enter öffnet die Projektwelt mit „Archiviert 13.11.2026“. Bilder: `bilder/d6-suche.jpg`, `bilder/d6-suche-ziel.jpg`.
- Wortlaut der Treffer: „fertig · erfolg“ (`src/lib/search.ts:14`), „Halter für Gartenschlauch · druck“ und „· angelegt“ (`src/lib/search.ts:17`, roher Typ, wenn kein Detail da ist).
- Ohne Treffer: „Nichts gefunden. Natürliche Sprache („beste Version des Sensorhalters“) kommt später; probiere Stichwörter.“ (`src/ui/CommandBar.tsx:24`). Der „Sensorhalter“ ist ein Projekt aus dem Beispiel und steht auch im leeren Bereich. Bild: `bilder/d6-suche-nichts.jpg`.

## 9. Löschen und zurückholen

- Rolle: Rückfrage, dann Hinweis „Rolle gelöscht“ mit „Rückgängig“. Ein Klick darauf: „Wiederhergestellt“. Funktioniert. Bilder: `bilder/d7-rolle-bogen.jpg`, `bilder/d7-rolle-geloescht.jpg`.
- Projekt: Rückfrage „„Halter für Gartenschlauch“ in den Papierkorb verschieben?“, Hinweis mit „Rückgängig“. Der Papierkorb liegt in den Einstellungen („Wiederherstellen“, „Endgültig“). Wiederherstellen dort gibt keinen Hinweis. Bilder: `bilder/d7-nach-projekt-loeschen.jpg`, `bilder/d7-papierkorb.jpg`.
- Ohne Rückfrage und ohne Rückweg nach 8 Sekunden: das Druckergebnis (Abschnitt 5) und das Archivieren (Abschnitt 7).

## 10. Sicherung exportieren und wieder einlesen

- Export: Einstellungen, „JSON exportieren“. Die Datei `3druckwerkbank-export-2026-11-13.json` kommt (88 027 Bytes). **Kein Hinweis** in der App. Bild: `bilder/d7-export.jpg`.
- „Werkstatt leeren“: Rückfrage, Hinweis „Werkstatt geleert“ mit „Rückgängig“, der Bogen schließt. Geräte und Einstellungen bleiben. Bild: `bilder/d7-geleert.jpg`.
- Falsche Datei (`{"hallo":1}`): Zuerst kommt die Rückfrage „Import ersetzt alle aktuellen Daten in diesem Browser. Fortfahren?“. Erst nach „OK“ erscheint „Keine gültige 3Druckwerkbank-Datei (version 1 erwartet).“ (`src/ui/About.tsx:109`, `src/store.ts:192`). Bild: `bilder/d7-import-falsch-ausschnitt.jpg`.
- Kaputte Datei (kein JSON): englischer Text „Unexpected token 'd', "das ist kein json" is not valid JSON“ (`src/store.ts:202` gibt `(e as Error).message` weiter).
- Echter Import: Hinweis „Daten importiert“ mit „Rückgängig“. Alle Zahlen und das Bild (81 355 Bytes) sind wieder da, der Ort bleibt. Der Bogen schließt. Bild: `bilder/d7-import-ok.jpg`.
- „Aus Datei hinzufügen“ mit derselben Datei: Zahlen vorher [1, 2, 2, 1, 1, 2] gleich nachher. Trotzdem Hinweis „Daten importiert“ mit „Rückgängig“. Die Zahl der hinzugefügten Einträge (`added`, `src/store.ts:198`) wird nie gezeigt (`src/ui/About.tsx:111`). Bild: `bilder/d7-hinzufuegen.jpg`.

## 11. Bereich wechseln und zurück

- 4 Klicks hin und zurück. Kein Hinweis. Daten unverändert.
- Der Bogen zeigt „1 Projekte · 2 Rollen“ (`src/ui/Bereich.tsx:16`). Bild: `bilder/d7-bereich-demo-ausschnitt.jpg`.
- Die Zahl hängt davon ab, von wo man schaut: Der aktive Bereich zählt nur laufende Projekte (`src/ui/Bereich.tsx:26`, `activeProjects`), der andere alle nicht gelöschten samt Archiv (`src/lib/workspace.ts:34`). Gesehen: „Meine Werkstatt“ aktiv mit einem archivierten Projekt: „0 Projekte“. Vom Beispiel aus: „1 Projekte“. Das Beispiel: aktiv „5 Projekte“, von drüben „7 Projekte“. Bilder: `bilder/d7-bereich-echt.jpg`, `bilder/d7-bereich-demo.jpg`.

---

# Teil 2: Handy 390×844, leerer Bereich

## 0. Erster Start

- Frischer Browser landet im Beispiel. Die Kopfzeile zeigt Marke, Suche, Hinweise (7), „Konto und Einstellungen“. **Kein Zeichen, in welchem Bereich man ist.** Der kleine Chip steht im Quelltext (`src/mobile/Mobile.tsx:142`), wird aber von `src/mobile/mobile.css:14` (`.m-head .brand span { display: none; }`) ausgeblendet. Bilder: `bilder/h0-erster-start-demo.jpg`, Ausschnitt `bilder/h0-erster-start-demo-kopf.jpg`, im eigenen Bereich `bilder/h0-leer-start-kopf.jpg`.
- Weg in den eigenen Bereich: Menü, „Bereich / Aktiv: Beispiel-Werkstatt“, wechseln. 3 Tipps. Bilder: `bilder/h0-menue.jpg`, `bilder/h0-bereich.jpg`.
- Alle leeren Seiten auf einen Blick: `bilder/h0-bogen-leer-a.jpg`, `bilder/h0-bogen-leer-b.jpg`.

## 1. Ort, Drucker, AMS

- Ort: Menü, Einstellungen, 730 px nach unten (der Bogen zeigt 618 px), Feld, Treffer. 4 bis 5 Tipps und 1 Eingabe. Die Ortszeile in der Wetter-Seite ist nur Text. Bilder: `bilder/h1-einstellungen-oben.jpg`, `bilder/h1-einstellungen-ort.jpg`, `bilder/h1-ort-treffer.jpg`, `bilder/h1-ort-gewaehlt.jpg`.
- Drucker: Heute, „Drucker anlegen“, Name, Enter oder „Speichern“. 3 Tipps. AMS: 5 Tipps. Bilder: `bilder/h1-geraet-form.jpg`, `bilder/h1-heute-mit-drucker.jpg`, `bilder/h1-ams-form.jpg`, `bilder/h1-mehr-mit-geraeten.jpg`.
- Verlorene Eingabe: Ein Tipp über dem Bogen schließt ihn. Der getippte Name des Druckers ist weg.
- Zurück-Taste bei offenem Bogen: Der Bogen bleibt offen, aber die Seite dahinter wechselt (`#/wetter` wird `#/start`, `#/heute` wird `#/start`). Bilder: `bilder/h1-zurueck-einstellungen.jpg`, `bilder/h1-zurueck-formular.jpg`.

## 2. Rollen, Projekt, Aufgaben

- Zwei Rollen: 10 Tipps. Bilder: `bilder/h2-rolle-form.jpg`, `bilder/h2-material-zwei.jpg`.
- Projekt mit Bild: 10 Tipps, fünf Schritte wie am Desktop. Bilder: `bilder/h2-projekt-s1.jpg` bis `bilder/h2-projekt-s5.jpg`, `bilder/h2-projekt-angelegt.jpg`, Übersicht `bilder/h2-bogen-a.jpg`, `bilder/h2-bogen-b.jpg`.
- Die Projektseite am Handy hat die Karten Meilensteine, Aufgaben, Drucke, Material, Notizen. **Keine Karte für Bilder oder Dateien.** Das eben gewählte Bild sieht man dort nicht. Bild: `bilder/h2-innen-oben.jpg`.
- Aufgabe: Feld „Aufgabe hinzufügen …“ (`src/mobile/Mobile.tsx:260`). Es gibt keinen Knopf zum Hinzufügen, nur die Enter-Taste der Bildschirmtastatur. Der Hinweis „(Enter)“ fehlt hier (am Desktop steht er, `src/worlds/ProjektInnen.tsx:111`). `enterkeyhint` ist nicht gesetzt. Bilder: `bilder/h2-aufgabe-tippen.jpg`, `bilder/h2-innen-aufgaben.jpg`.

## 3. Druck, Zeit, Ergebnis

- Das Bild „Idee.jpg“ und „Foto hinzufügen“ gibt es nur im großen Bogen des Projekts im Reiter „Dateien“ (einer von neun Reitern), erreichbar über ein Zeichen „alles anzeigen“. Bild: `bilder/h3-detail-dateien.jpg`.
- Planen 2 Tipps, Starten 2 weitere. Kein Hinweis nach dem Start. Bilder: `bilder/h3-druck-planen.jpg`, `bilder/h3-drucksheet-wartend.jpg`, `bilder/h3-start-laeuft.jpg`, `bilder/h3-heute-laeuft.jpg`.
- Zeit um: Hinweis, Start zeigt „Läuft gerade … 100 % Zeit abgelaufen, Ergebnis buchen“ und „Als Nächstes: Jetzt Ergebnis buchen: …“. Bild: `bilder/h3-zeit-um.jpg`.
- Ergebnis: Die Knöpfe sind 35 px hoch. „Erfolg“ und „Nacharbeit nötig“ liegen nebeneinander, „Fehldruck“ und „Druck abbrechen“ in der Zeile darunter. Ein Tipp auf „Nacharbeit nötig“: 0 Rückfragen, 0 Hinweise, eine Aufgabe „Nacharbeit: …“ entsteht still. Bilder: `bilder/h3-ergebnis-bogen.jpg`, `bilder/h3-gebucht.jpg`.
- Die Zeile des Drucks zeigt den rohen Wert „nacharbeit · 13.11.2026“ (`src/mobile/Mobile.tsx:263`). Bild: `bilder/h3-innen-nach-druck.jpg`.

## 4. Abschließen, Suche, Löschen, Sicherung, Bereich

- Abschließen: „3 offene Aufgabe(n) bleiben offen“, „1 Dateien“. Bericht: „1 DRUCKE (0 FEHLDRUCK)“. Bilder: `bilder/h4-abschliessen.jpg`, `bilder/h4-archiviert.jpg`, `bilder/h4-bericht.jpg`.
- Nach dem Archivieren: Heute zeigt „Aufgaben 3 offen“ mit allen Aufgaben des archivierten Projekts. Projekte zeigt „Noch kein Projekt. Leg dein erstes Projekt an: …“. Die Seite des archivierten Projekts bietet „Bearbeiten“ und „Druck planen“, aber kein „Wieder öffnen“. Bilder: `bilder/h6-heute-nach-archiv.jpg`, `bilder/h6-projekte-nach-archiv.jpg`, `bilder/h6-innen-archiviert.jpg`.
- Suche: 2 Tipps, findet das archivierte Projekt. Bilder: `bilder/h4-suche.jpg`, `bilder/h4-suche-ziel.jpg`.
- Aufgabe löschen (im großen Bogen): keine Rückfrage, Hinweis „Aufgabe gelöscht“ mit „Rückgängig“, danach „Wiederhergestellt“. Der Knopf „Rückgängig“ misst 83×23 px. Die Zeichen in der Aufgabenzeile messen 24×24 px. Bild: `bilder/h4-aufgabe-geloescht.jpg`.
- Export: 3 Tipps und 990 px Scrollen, kein Hinweis. Import: Rückfrage und Hinweis. Bilder: `bilder/h4-daten.jpg`, `bilder/h4-import.jpg`.
- Bereich wechseln und zurück: 6 Tipps. Zum Beispiel bleibt die Seite, zurück geht es auf Start. Bilder: `bilder/h4-bereich.jpg`, `bilder/h4-demo.jpg`.

## 5. Zurück-Taste

- Frischer Tab auf `#/material`, „Neue Rolle“, Bezeichnung getippt, Zurück: Der Browser verlässt die App (`about:blank`), ohne Warnung. Vorwärts: Bogen zu, nichts gespeichert. Bilder: `bilder/h5-vor-zurueck.jpg`, `bilder/h5-nach-zurueck.jpg`.
- Mitten in der App: Zurück wechselt die Seite hinter dem Bogen (`#/material` wird `#/projekte`). Bogen und Text bleiben. Nach dem Speichern steht man auf der anderen Seite. Bild: `bilder/h5-zurueck-innen.jpg`.
- Einschränkung: gemessen in Chromium ohne Kopf mit `page.goBack()`. Auf einem echten Handy nicht geprüft.

---

# Teil 3: Echter Server `http://localhost:3111`

Echte Zeit, Maschine geteilt. Zeiten sind Einzelmessungen.

## Anmelden, Konto, Werkstatt (Desktop 1920×1080)

- Konto-Bogen ohne Anmeldung: E-Mail, Passwort, „Anmelden“, „Konto anlegen“, „Passwort vergessen“. Darunter: „Konto und Daten liegen auf deinem Hostinger-Server (3druckwerkbank.com), nirgendwo sonst. …“ (`src/ui/Konto.tsx:93`). Bild: `bilder/s1-konto-abgemeldet.jpg`.
- Falsches Passwort: Etikett „E-Mail oder Passwort stimmen nicht.“ Bild: `bilder/s1-falsches-passwort.jpg`.
- Anmelden im Beispiel: Hinweis „Angemeldet“. Der Bogen sagt: „Die Beispiel-Werkstatt wird nicht synchronisiert. Wechsle zu „Meine Werkstatt“ (Chip oben links), dort landen deine echten Daten im Konto.“ (`src/ui/Konto.tsx:58`). „Jetzt speichern“ ist gesperrt. Bild: `bilder/s1-konto-beispiel.jpg`.
- In „Meine Werkstatt“: Synchronisation „Gespeichert, zuletzt …“, Werkstatt „Meine Werkstatt (persönlich) · Eigentümer“, Etikett „live“, Mitglieder (1), Zeile zum Einladen, „Fotos und Dateien: 0 MB von 500 MB“, „Bambu-Drucker (Versuch)“. Der Bogen passt ohne Scrollen (940 von 940 px). Bilder: `bilder/s1-konto-angemeldet.jpg`, `bilder/s1-konto-angemeldet-unten.jpg`.

## Einladen, annehmen, live, Foto, abmelden

- Gemeinsame Werkstatt anlegen: Feld nach 308 ms da. Hinweise „Werkstatt: Audit C …“ und „Werkstatt angelegt“. Bild: `bilder/s2-werkstatt-neu.jpg`.
- Einladen: „Einladen“ ist bei ungültiger Adresse gesperrt, ohne Hinweis. Mit gültiger Adresse: Antwort 200 mit `testToken`, Hinweis „Einladung verschickt“, Zeile „eingeladen … zurückziehen“. Bild: `bilder/s2-eingeladen.jpg`.
- Ein neuer Drucker steht nach 323 ms auf dem Server.
- Zweites Konto (einzige Registrierung): über den Konto-Bogen, Hinweis „Konto angelegt“. Ein zu kurzes Passwort fängt nur die Meldung des Browsers ab. Das Feld heißt beim Anlegen nur „Passwort“ (`src/ui/Konto.tsx:84`), die Mindestlänge von 8 Zeichen steht nur beim Zurücksetzen. Bilder: `bilder/s2-b-registrieren.jpg`, `bilder/s2-b-registriert.jpg`.
- Einladung im zweiten Browser: Der Link wechselt nach „Meine Werkstatt“, Hinweis „Einladung angenommen.“, der Drucker ist sofort da. Bild: `bilder/s2-b-einladung.jpg`.
- Im Konto-Bogen des Mitglieds: „Audit C … · Bearbeiter · 2 Mitglieder“, „Verlassen“. **Der Chip oben links sagt weiter „Meine Werkstatt“**, obwohl die Werkstatt einer anderen Person offen ist. Bild: `bilder/s2-b-konto.jpg`.
- Beim Eigentümer: „Mitglieder (2)“ ohne Neuladen. Bild: `bilder/s2-a-mitglieder.jpg`.
- Live: Ein neues Werkzeug des Mitglieds war 918 ms nach dem Senden im Speicher des Eigentümers (1818 ms nach dem Klick). Beim Eigentümer kein Hinweis, die Zeile erscheint einfach. Bild: `bilder/s2-a-live.jpg`.
- Foto: 615 ms nach der Wahl als `/api/files/<32 Hex>` gespeichert. Beim Mitglied lädt es mit 1254 px Breite. Speicher „0,2 MB von 500 MB“. Bild: `bilder/s2-a-foto.jpg`.
- Mitglied meldet sich ab: Hinweis „Abgemeldet. Die Daten bleiben in diesem Browser.“ Geräte und Projekt der fremden Werkstatt bleiben im Browser sichtbar. Das Foto lädt nicht mehr (Breite 0). Bilder: `bilder/s2-b-abgemeldet.jpg`, `bilder/s2-b-nach-abmelden.jpg`.
- Handy, im Beispiel angemeldet: Der Text nennt „(Chip oben links)“, am Handy ist dort kein Chip zu sehen. Bilder: `bilder/s3-konto-handy-beispiel.jpg`, Ausschnitt `bilder/s3-konto-handy-beispiel-kopf.jpg`.

## Was auf dem Server bleibt

- Die Werkstatt „Audit C mxl19zan“ ist wieder gelöscht (Antwort 200, beim Eigentümer Hinweis „Diese Werkstatt wurde gelöscht.“). Die persönliche Werkstatt des Testkontos ist unverändert leer.
- Ein von mir angelegtes Konto bleibt in `wb_lokal`: `audit-c-mxl19zan@example.com` (abgemeldet, eigene Werkstatt leer). Registrierungen: 1 von 2.
- Die hochgeladene Datei (0,2 MB) kann bis zum Aufräumen des Servers liegen bleiben.
- Beide Konten sind abgemeldet. Die Sitzungsdatei ist gelöscht.

---

# Teil 4: Leere Zustände, heutiger Text und Vorschlag

## Was heute dort steht (Desktop)

| Seite | Heutiger Text | Urteil |
|---|---|---|
| Start | Tageskarte, Spruch, Inseln. Kein Wort zum Anfang. | Sieht aus wie das Beispiel. Kein nächster Schritt. |
| Heute, „Aktive Drucke 0“ | „Noch kein Drucker angelegt.“ mit „Drucker anlegen“, „Alle“ | Gut. |
| Heute, „Aufgaben heute 0“ | „Alles erledigt. Schöner Tag.“ (`src/worlds/Heute.tsx:64`) | Falsch. Es gab nie eine Aufgabe. Das Handy sagt es richtig (`src/mobile/Mobile.tsx:202`). |
| Heute, „Nächste Termine“ | „Keine Termine.“ (`src/worlds/Heute.tsx:98`) | Sackgasse. Im ganzen Quelltext legt nichts einen Termin an (nur `src/seed.ts:146` und der Import). |
| Heute, „Materialhinweis“ | „Kein Druck geplant.“ mit „Material ansehen“ | In Ordnung. |
| Heute, „Wartung“ | „Nichts fällig.“ | In Ordnung. |
| Heute, „Druckfenster“ | „Morgen gutes Druckfenster / ab 11:00 Uhr · ≈ 5,1 kWh Solar / Schätzung · 5 kWp“ | Rechnet mit einer Anlage, die niemand angegeben hat. |
| Projekte | „Dein erstes Projekt / Jedes Projekt bekommt eine eigene Insel: … Eine Idee und ein Name reichen für den Anfang.“ mit „Neues Projekt“, „Drucker anlegen“ | Gut. Erscheint aber auch, wenn schon ein Projekt im Archiv liegt. |
| 3D-Druck ohne Drucker | „Richte deine Druckecke ein / Leg zuerst deinen Drucker an. …“ mit „Drucker anlegen“ | Gut. |
| 3D-Druck mit Drucker | „Kein Druck läuft / Plane einen Druck aus einem Projekt heraus: Projekt öffnen, dann „Neuen Druck planen“.“ und gesperrter Knopf „… starten“ | Sackgasse. Nur Text, kein Knopf zum Projekt. |
| Material | „Noch keine Rolle angelegt. Mit deinen Rollen siehst du Bestand, Reservierungen und Verbrauch auf einen Blick.“ mit „Erste Rolle anlegen“ | Gut. |
| Wetter | Volle Daten für „Weitra, Niederösterreich“, „Solarstrom-Schätzung (5 kWp)“ | Fremder Ort, kein Weg zum Ändern. |
| Archiv | „0 ARCHIVIERT …“, „Beliebte Tags / Noch keine Tags.“, „Galerie“ mit Filtern und „Nichts gefunden. Schließe ein Projekt bewusst ab, dann landet es hier mit Bericht.“ | „Nichts gefunden“ klingt nach einer Suche. Die Filter haben nichts zu filtern. |

Bilder: `bilder/d0-leer-start.jpg`, `bilder/d0-leer-heute.jpg`, `bilder/d0-leer-projekte.jpg`, `bilder/d0-leer-druck.jpg`, `bilder/d0-leer-material.jpg`, `bilder/d0-leer-wetter.jpg`, `bilder/d0-leer-archiv.jpg`.

## Was heute dort steht (Handy)

| Seite | Heutiger Text |
|---|---|
| Start | „Läuft gerade 0 / Kein Druck läuft.“, „Als Nächstes / Nichts anstehend.“ |
| Heute | „Aufgaben 0 offen / Noch keine Aufgaben. Aufgaben legst du im Projekt an.“, „Drucker / Noch kein Drucker angelegt. / Drucker anlegen“, „Solarfenster 11:00 Uhr, ≈ 5,1 kWh (Schätzung)“, „Termine & Wartung / Nichts anstehend.“ |
| Projekte | „Noch kein Projekt. Leg dein erstes Projekt an: eine Idee und ein Name reichen für den Anfang.“ mit „Neues Projekt“ |
| Wetter | Volle Daten für Weitra |
| Mehr | Kacheln „Material / Noch keine Rolle“, „Archiv / Noch nichts abges…“ (abgeschnitten), „Geräte / Noch keines angel…“ (abgeschnitten), „Einstellungen / Ort, Ansicht, Daten“. Darunter „Drucker & Warteschlange / Noch kein Gerät angelegt. / Gerät hinzufügen“, „Werkzeuge / Noch kein Werkzeug angelegt. / Werkzeug anlegen“ |
| Material | „0 ROLLEN 0 g VERFÜGBAR / Noch keine Rolle angelegt. Mit deinen Rollen behältst du Bestand und Verbrauch im Blick.“ mit „Neue Rolle“, „Einkaufsliste 0 / Noch nichts auf der Liste.“ |
| Archiv | „Noch nichts abgeschlossen. Fertige Projekte landen mit Bericht hier.“ |

Bilder: `bilder/h0-leer-start.jpg`, `bilder/h0-leer-heute.jpg`, `bilder/h0-leer-projekte.jpg`, `bilder/h0-leer-wetter.jpg`, `bilder/h0-leer-mehr.jpg`, `bilder/h0-leer-material.jpg`, `bilder/h0-leer-archiv.jpg`.

## Vorschlag: Karte „Erste Schritte“

Ort: auf Start. Am Desktop links unter der Tageskarte (dort ist heute frei). Am Handy als erste Karte über „Läuft gerade“. Nur in „Meine Werkstatt“. Jede Zeile hakt sich selbst ab. Ein Knopf „Ausblenden“ blendet die Karte für immer aus (`settings`).

Titel: „Erste Schritte“. Untertitel: „0 von 4 erledigt“.

1. **„Ort für das Wetter wählen“**. Führt zum Feld „Ort“ in den Einstellungen (Bogen `einstellungen`, auf das Feld gescrollt). Erledigt, sobald `setLocation` einmal gelaufen ist. Zuerst, weil es die kleinste Aufgabe ist und sofort Start, Heute und Wetter richtig macht.
2. **„Drucker anlegen“**. Öffnet `geraetForm` mit `deviceKind: 'drucker'`. Erledigt, sobald es ein Gerät der Art `drucker` gibt. Vor dem Projekt, weil ein Druck ohne Drucker nicht planbar ist.
3. **„Erste Rolle anlegen“**. Öffnet das Formular der Rolle. Erledigt, sobald `spools.length > 0`. Vor dem Druck, weil der Plan eine Rolle vorschlägt.
4. **„Erstes Projekt anlegen“**. Öffnet den Bogen „Neues Projekt“. Erledigt, sobald es ein Projekt gibt (auch archiviert).

Sind alle vier erledigt, bleibt eine Zeile: „Nächster Schritt: Ersten Druck planen“. Sie öffnet das Projekt mit dem Bogen „Druck planen“. Nach dem ersten gebuchten Druck verschwindet die Karte.

Dazu beim allerersten Start im Beispiel ein Satz mit zwei Knöpfen: „Das ist die Beispiel-Werkstatt mit erfundenen Daten.“ Knöpfe: „Umsehen“ und „Mit meiner Werkstatt anfangen“.

Texte der leeren Seiten dazu:

- Heute, „Aufgaben heute“: „Noch keine Aufgaben. Aufgaben legst du im Projekt an.“ mit Knopf „Neues Projekt“ (ohne Projekt) oder „Zum Projekt“.
- Heute, „Nächste Termine“: im eigenen Bereich weglassen, bis es einen Knopf „Termin anlegen“ gibt.
- 3D-Druck mit Drucker, ohne Projekt: Knopf „Neues Projekt“. Mit Projekt: Knopf „Druck planen“.
- Projekte, wenn nur Archiviertes da ist: „Kein laufendes Projekt. 1 Projekt liegt im Archiv.“ mit „Neues Projekt“ und „Zum Archiv“.
- Wetter: neben dem Ortsnamen ein Knopf „Ort ändern“.
- Archiv ohne Einträge: „Noch nichts abgeschlossen. Fertige Projekte landen mit Bericht hier.“ (der Text vom Handy), Filter erst zeigen, wenn es etwas gibt.

Geschätzte Wirkung: Mit der Karte liegen die vier Schritte je einen Klick von Start entfernt. Der Weg bis zum eigenen Projekt sinkt von etwa 20 auf etwa 14 Klicks. Wichtiger: Das Suchen entfällt. Das ist eine Schätzung, kein Messwert.

---

# Teil 5: Wortlaut, Mehrzahl, rohe Werte

| Gesehen | Quelle | Besser |
|---|---|---|
| „1 Projekte · 2 Rollen“ | `src/ui/Bereich.tsx:16`, `src/ui/Konto.tsx:15` | „1 Projekt · 2 Rollen“ |
| „2 offene Aufgabe(n) bleiben offen“ | `src/forms/Kleine.tsx:148` | „2 offene Aufgaben bleiben offen“, „1 offene Aufgabe bleibt offen“ |
| „… Kosten und 1 Dateien.“ | `src/forms/Kleine.tsx:153` | „1 Datei“ |
| „1 DRUCKE (0 FEHLDRUCK)“ | `src/forms/Kleine.tsx:166` | „1 Druck, kein Fehldruck“ |
| Status „erfolg“, „nacharbeit“ | `src/forms/Kleine.tsx:66`, `src/worlds/Druck.tsx:158`, `src/mobile/Mobile.tsx:263` | „Erfolg“, „Nacharbeit nötig“, „Fehldruck“ |
| Suche „fertig · erfolg“ | `src/lib/search.ts:14` | „Fertig · Erfolg“ |
| Suche „… · druck“, „… · angelegt“ | `src/lib/search.ts:17` | Datum des Eintrags statt des rohen Typs |
| „Frost -0 °C am Dienstag“ | `src/lib/weather.ts:130` | „Frost um 0 °C“ |
| „Natürliche Sprache („beste Version des Sensorhalters“) kommt später“ | `src/ui/CommandBar.tsx:24` | „Nichts gefunden. Probiere ein anderes Stichwort.“ |
| „Alles erledigt. Schöner Tag.“ bei 0 Aufgaben | `src/worlds/Heute.tsx:64` | Text vom Handy |
| „(Chip oben links)“ am Handy | `src/ui/Konto.tsx:58` | am Handy: „(Menü, Bereich)“ |
| „deinem Hostinger-Server (3druckwerkbank.com)“ für jedes Mitglied | `src/ui/Konto.tsx:93` | „auf dem Server dieser Werkstatt“ |
| „Rolle gespeichert“ beim Anlegen | Formular der Rolle | „Rolle „…“ angelegt“ wie beim Drucker |
| Englisch: „Unexpected token …“ | `src/store.ts:202` | „Die Datei ist kein gültiges JSON.“ |
| „(version 1 erwartet)“ | `src/store.ts:192` | „Das ist keine Sicherung der 3Druckwerkbank.“ |
| Historie nur „13.11.“ | Projektwelt, Feld „Historie“ | am selben Tag die Uhrzeit dazu |

---

# Teil 6: Erwartet und nicht gefunden

- Ein Satz beim ersten Start, dass ich im Beispiel bin, und ein Knopf in die eigene Werkstatt.
- Am Handy ein Zeichen, in welchem Bereich ich bin.
- Vom Wetter aus ein Weg zum Ort.
- In der Druck-Welt ein Knopf „Druck planen“.
- Ein Weg, einen Termin anzulegen.
- Eine Rückfrage oder ein „Rückgängig“ beim Buchen des Druckergebnisses, und ein Weg, ein falsches Ergebnis zu ändern.
- „Wieder öffnen“ für ein archiviertes Projekt.
- Schutz für getippte Eingaben, wenn ein Bogen aus Versehen zugeht.
- Am Handy: das Projektbild auf der Projektseite, ein Knopf zum Hinzufügen einer Aufgabe.
- Eine Rückmeldung nach dem Export und nach „Jetzt starten“.
- Der Start eines Drucks in der Historie, Uhrzeiten in der Historie.
- Im Konto: der Name der offenen Werkstatt am Chip.

# Teil 7: Nicht geprüft

- Echtes Handy, Safari, Firefox. Alles lief in Chromium ohne Kopf.
- Links aus Mails, Anmeldung mit Google, „Passwort vergessen“ bis zum Ende.
- Bambu-Anbindung, Rolle „Leser“.
- Die Rückfrage beim ersten Anmelden, wenn Browser und Konto beide Daten haben.
- Punkt 17 der Liste („Rückgängig“ wird abgelehnt) habe ich nicht nachgestellt.
- Die Handy-Abläufe gegen den echten Server, außer dem Hinweis im Konto-Bogen.
- Zeiten sind Einzelmessungen auf einer geteilten Maschine.

---

# Teil 8: Nachprüfung durch den zweiten Prüfer C (12.12.2026, kurz vor Mitternacht)

Der erste Prüfer wurde vor dem Bericht gestoppt. Ich habe sein Material ausgewertet und nur billig nachgeprüft. Keine neuen Läufe, keine neuen Bilder.

- Rund 45 zitierte Codezeilen nachgelesen (Stand 11cf144). Alle stimmen mit dem Protokoll überein.
- Vier Suchen im Quelltext: `archivedAt` wird nur in `archiveProject` gesetzt (`src/store.ts:291`) und nur in Kopien geleert (`:237`, `:295`). Der Router hört nur auf `hashchange` (`src/router.ts:29`, `src/App.tsx:87`), kein `popstate`, kein `pushState`. `enterKeyHint` kommt in `src` nicht vor. Für `appointments` gibt es keine Aktion im Store.
- „Jetzt starten“ ruft `s.startNextPrint(p.printerId); s.closeSheet();` ohne Hinweis (`src/forms/Kleine.tsx:63`). „Rolle gespeichert“ steht in `src/forms/SpuleForm.tsx:27`. „Einladen“ ist per Muster gesperrt (`src/ui/Werkstatt.tsx:50`).
- Acht Belegbilder angesehen: `bilder/h3-ergebnis-bogen.jpg`, `bilder/d2-druck-mit-drucker.jpg`, `bilder/h0-erster-start-demo-kopf.jpg`, `bilder/s2-b-konto.jpg`, `bilder/h4-aufgabe-geloescht.jpg`, `bilder/d0-leer-heute.jpg`, `bilder/d6-abschliessen-ausschnitt.jpg`, `bilder/s2-b-nach-abmelden.jpg`. Sie zeigen, was das Protokoll sagt.
- Das Projekt „Fotoprojekt C“ im Bild nach dem Abmelden hat der Eigentümer angelegt (`s2.mjs`, Zeile 66). Es ist also eine fremde Kopie, die im Browser des Mitglieds bleibt.
- Berichtigung zur Tabelle oben: „Druck planen und starten“ steht dort mit 5 Klicks, in der Summe „bis die App lebt“ mit 4. Die Summe am Desktop liegt also bei 26 bis 27 Klicks.
- Reste: keine eigene Server-Instanz (Ports 3112 bis 3114 frei), keine Datenbank `wb_audit_*`, kein Browser offen. In `wb_lokal` bleibt das Konto `audit-c-mxl19zan@example.com` (abgemeldet, eigene Werkstatt leer). Die Test-Werkstatt „Audit C …“ ist gelöscht.
- Der Bericht steht in `funde.json` (zehn Funde, C1 bis C10).
