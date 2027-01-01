# Verbesserungen: Durchsicht vom 12. und 13. Dezember 2026

## Erledigt und offen (Stand 1. Jänner 2027)

Die Liste darunter ist der Stand vom 13. Dezember. Fast alles davon ist gebaut.

**Erledigt:** C1 bis C10, D1 bis D7, D9 bis D12, E1 bis E7, E9, E10, F1 bis F7, F9 (Datei-Eingaben), F11, F12, G1 bis G10, H1, H2 (Hauptseite umgestellt am 1. 1. 2027), H7, dazu die Punkte aus Abschnitt 6.
**Hat sich erledigt:** D8 (es gibt keine Tropfen mehr am Handy), F10 (die App rendert nicht mehr jede Sekunde).

**Gegenprüfung vom 1. Jänner 2027** (ein zweites Modell las die Arbeit der letzten drei Tage): 49 bestätigte Funde, 45 behoben, dazu 21 Verbesserungen aus vier Sichtungen (Sicherheit, Tempo, Bedienung, Datum). Seit 1. 1., 23:46 Uhr auf der Hauptseite (`a075b45`).

**Fragen an den Eigentümer aus der Gegenprüfung:**
- Inselnamen auf der fließenden Startseite fallen in schmalen Fenstern unter 12 px: Glastafel lassen oder dort das Holzschild nehmen?
- Ein eingebettetes Bild in einem unbekannten Format (TIFF, JPEG XL) unter dem Namen PNG nimmt der Server an, ohne seine Maße zu kennen: streng ablehnen oder lassen?
- `.hostinger/site.json` liegt im Git und nennt den Kontonamen bei Hostinger: aus dem Git nehmen?
- Soll die Szene am Schreibtisch hinter einem offenen Bogen ruhen (eine Regel), oder weiterlaufen wie jetzt?
- Hauptskript: 197,5 von 200 kB. Der nächste größere Baustein braucht vorher Platz.

**Offen:**
- F8: ein einziger Lauf des Formatierers, ganz am Ende einer Runde, in einem eigenen Commit.
- F9, zweiter Teil: strengere Schalter für TypeScript.
- H3: alte Zweige auf GitHub löschen. H6: Das Repository wiegt mit seiner Bildgeschichte über 1 GB. Beides nur auf das Wort des Eigentümers.
- Eine regelmäßige Sicherung außerhalb von Hostinger (`docs/Sicherung.md`). Von Hand geht „Alles herunterladen“.
- Aus der Sicherheitsrunde: Datenbank- und Benutzernamen des Hostings stehen in einigen Unterlagen; die Aktionen im GitHub-Lauf sind nicht auf eine feste Fassung gesetzt; sehr tief verschachtelte Daten eines Mitglieds antworten mit 500 statt 400; weicht der Server auf einen anderen Dateiordner aus, steht es nur im Protokoll.
- Ohne Netz in einer Werkstatt, die nicht in den Browser passt: Ein dort gelöschter Eintrag kommt zurück, wenn er schon im Konto war.
- Echte Geräte: Handy, iPhone, ein schwächerer Rechner, der Bambu-Drucker im neuen Aufbau, Mails hinter dem echten Postfach.

---

Auftrag des Nutzers: „Bitte schau, was man noch verbessern könnte“, dazu „auch optisch und technisch“.
Geprüfter Stand: Zweig `welt/handy-optik`, Oberfläche 8204987. Geändert wurde nichts. Diese Datei ist die Liste, über die
der Nutzer entscheidet.

## Wie die Liste entstand

Fünf Prüfer mit je einem Blickwinkel, jeder Fund mit Beleg (Messwert, Bild oder Codezeile):

| Kürzel | Blickwinkel | Funde |
|---|---|---|
| D | Laden, Laufzeit, ohne Netz | 12 |
| F | Code und Wartbarkeit | 12 |
| C | Erster Start und Bedienfluss | 10 |
| E | Zugänglichkeit und Tastatur | 10 |
| G | Server und Betrieb | 10 |
| H | Hauptchat: Sichtung von 94 Bildern, Messungen von außen | 9 |

Die vollen Texte mit allen Zahlen stehen in `docs/verbesserungen-2026-12/funde/<Kürzel>.json`, das Protokoll der
durchgespielten Wege in `funde/C-protokoll.md`. Fertige Vorschlagsdateien (Prüfung bei jedem Push, Lint, Node-Version,
erster Regeltest) liegen in `docs/verbesserungen-2026-12/vorschlag/`, die Messskripte zum Nachmessen in `werkzeug/`.
Die Bilder und Protokolle der Prüfer lagen im Scratch-Ordner der Sitzung und sind nicht im Git.

**Was diese Runde nicht geleistet hat** (Verbrauchsgrenze des Nutzers, 80 Prozent):

- Keine Gegenprüfung durch zweite Prüfer. Am Code nachgelesen hat der Hauptchat: D1, D2, D4, D5, D6, F3, F6, F7, F9,
  F11, F12. E10 bestätigt D6 unabhängig. Alles andere ist der Befund eines einzelnen Prüfers.
- Nicht gelaufen: eigene Prüfer für die Optik am Desktop und am Handy, Wachstum und Robustheit der Daten, fehlende
  Funktionen, die Mail-Wege von Hand.
- C, E und G wurden einmal unterbrochen. Ein zweiter Prüfer hat ihr Material ausgewertet und am Code nachgelesen,
  aber nicht neu gemessen.
- Alles lief in Chromium ohne Kopf mit Software-Grafik. Kein echtes Handy, kein Safari, kein Firefox.

## 1. Zuerst: klein und sofort wirksam

1. **C1 Druckergebnis lässt sich nicht zurücknehmen.** Ein Klick auf „Erfolg“, „Nacharbeit nötig“ oder „Fehldruck“
   bucht endgültig: Material geht von der Rolle, die Historie ist geschrieben. Keine Rückfrage, kein „Rückgängig“,
   keine spätere Korrektur. `finishPrint` fehlt in der `wrap`-Liste (`src/store.ts:395-407`). Am Handy liegen die
   Knöpfe 10 px auseinander. Vorschlag: `wrap('finishPrint', …)` mit Hinweis „Gebucht: Erfolg, 30 g“, sichtbares
   Etikett „Verbraucht (g)“, Abstand am Handy. Später „Ergebnis ändern“ am fertigen Druck.
2. **D1 Wetterbilder ruhen nie.** Die Pausenregel `.wb *` und `.tb *` (`src/styles/global.css:469`, `:533`) wird von
   den Regeln danach überschrieben, weil die Kurzform `animation:` den Zustand zurücksetzt. Am Handy zeichnen Start
   und Wetter in Ruhe 60 Bilder je Sekunde. Mit berichtigter Regel gemessen: Hauptthread 102 statt 791 ms je 10 s.
   Vorschlag: `.wb *, .tb * { animation-play-state: var(--wa-lauf, running) !important; }` ans Ende der Blöcke.
3. **D6 und E10 Himmel-Film läuft bei „Bewegung reduziert“ weiter.** `src/ui/Tageskarte.tsx:23` setzt `autoPlay` und
   `loop`, eine Regel für reduzierte Bewegung gibt es nicht. Vorschlag: dann nur das Standbild als `<img>`.
4. **D4 Nachts lädt jede Insel Tagbild und Nachtbild.** Je Welt 460 bis 680 kB, die nie zu sehen sind
   (`src/scene/Island.tsx:93-94`). Vorschlag: Ist es beim ersten Zeichnen Nacht, nur das Nachtbild laden.
5. **D2 140 kB Schrift ohne Nutzen, und zwar zuerst.** `src/main.tsx:4-15` lädt Inter auch als `latin-ext`. In der
   Oberfläche kommt kein Zeichen daraus vor. Vorschlag: eigene `@font-face` mit `unicode-range`, nur woff2, die zwei
   Schnitte des ersten Bildes vorladen.
6. **D3 Jedes Einspielen benennt 17 von 23 Skripten um.** Die Kennung des Stands steht im Bündel (`vite.config.ts:48`).
   Jeder Besucher lädt danach 214 kB neu, auch ohne Änderung am Code. Vorschlag: Kennung zur Laufzeit aus
   `<meta name="wb-stand">` lesen.
7. **F3 Ladefehler und Abstürze bleiben ohne Meldung.** Lädt ein Teil der App nicht, bleibt die Welt leer, am Handy
   bleibt die ganze Seite dunkel. Wirft eine Welt einen Fehler, ersetzt die Fehlerseite die ganze App. Es gibt genau
   eine Fehlergrenze (`src/main.tsx:29`) und keinen Fänger für `error` und `unhandledrejection`. Vorschlag:
   Fehlergrenze je Teil in `src/ui/Lazy.tsx`, Feld „konnte nicht geladen werden“ mit „Noch einmal“, zwei Fänger.
8. **E2 Zeilen der Handy-Hülle sind keine Knöpfe.** `div.m-row--click` hat nur `onClick` (12 Stellen in
   `src/mobile/Mobile.tsx`). Mit Tastatur und Screenreader öffnet sich kein Projekt, keine Rolle, kein Drucker.
   Das trifft auch schmale Fenster und starken Zoom am Desktop. Vorschlag: ein gemeinsames Bauteil mit Rolle,
   `tabIndex`, Enter und Leertaste.
9. **C7 Rückmeldungen fehlen oder führen in die Irre.** „Jetzt starten“ und „JSON exportieren“ sagen nichts.
   „Daten importiert“ erscheint auch bei null neuen Einträgen. Eine kaputte Datei meldet sich englisch
   („Unexpected token …“). Gesperrte Knöpfe nennen keinen Grund. Vorschlag: Hinweise ergänzen, Datei vor der
   Rückfrage prüfen, deutsche Fehlertexte, Grund unter dem gesperrten Knopf.
10. **H1 `www.3druckwerkbank.com` leitet nicht um.** Die Adresse antwortet mit derselben Seite. Für den Browser sind
    das zwei getrennte Apps mit eigenem Speicher und eigener Anmeldung. Vorschlag: 301 auf die Adresse ohne `www`,
    im Server oder bei Hostinger.
11. **E6 Drei Texte unter dem Mindestkontrast.** Zähler am Hinweis-Knopf 2,98 zu 1. Temperatur der Tageskarte 2,3
    bis 2,5 zu 1. Namen auf den kleinen Holzschildern 3,9 bis 4,2 zu 1. Der Rest der Schrift besteht.
12. **C10 Wortlaut.** „1 Projekte“, „2 offene Aufgabe(n)“, „1 Dateien“, rohe Werte „erfolg“ und „nacharbeit“,
    „Frost -0 °C“, zwei Zähler im Bereichs-Bogen, die sich widersprechen. Vorschlag: eine Hilfsfunktion für die
    Mehrzahl und eine Tabelle für die Namen der Ergebnisse.
13. **E3 Beschriftungen sind nicht mit ihren Feldern verbunden.** `Field` in `src/ui/Glass.tsx:29-33`. Ein Klick auf
    die Beschriftung setzt den Cursor nicht ins Feld, 19 Felder in drei Bögen haben keinen eigenen Namen.
14. **E7 Jede Seite heißt „3Druckwerkbank“.** `document.title` wird nie gesetzt. Am Desktop fehlt `main`,
    Überschriften springen von h1 auf h3.
15. **F9 Drei Datei-Eingaben tragen noch `hidden`** statt `datei-leise` (`src/ui/About.tsx:109`, `:111`,
    `src/worlds/ProjektInnen.tsx:119`).
16. **G5 Ein auskommentiertes altes Passwort in `config.php` gewinnt.** Der Leser nimmt die erste Fundstelle
    (`server/index.js:39`). Wer ein Passwort wechselt und die alte Zeile als Kommentar stehen lässt, legt die
    Anmeldung lahm.
17. **F11 Zwei npm-Befehle laufen nicht** (`shots`, `images`). `scripts/grade-regen.mjs` liegt startbereit da und
    würde die Regenbilder überschreiben. Die Node-Version ist nirgends festgelegt.
18. **D12 App-Symbole wiegen 930 kB.** Neu gepackt wären es 263 kB.

## 2. Wichtig, mittlerer Aufwand

1. **C2, C5, C6 Erste Schritte in der leeren Werkstatt.** Bis „Meine Werkstatt“ lebt, sind es etwa 26 Klicks in
   7 Bögen und 5 Welten, keine Seite nennt die Reihenfolge. Vier leere Zustände sind Sackgassen („Alles erledigt.
   Schöner Tag.“ ohne je eine Aufgabe, „Keine Termine.“ ohne Weg, einen anzulegen). Der erste Start landet ohne ein
   Wort in der Beispiel-Werkstatt, am Handy zeigt nichts den Bereich. Die leere Werkstatt ist mit einem festen Ort
   und 5 kWp Solaranlage vorbelegt (`src/seed.ts:8-9`). Vorschlag: Karte „Erste Schritte“ auf Start (Ort wählen,
   Drucker anlegen, erste Rolle, erstes Projekt, jede Zeile hakt sich selbst ab), ein Satz beim allerersten Start,
   der Ortsname als Knopf „Ort ändern“.
2. **C3 Getippte Eingaben gehen verloren.** Escape, ein Klick neben den Bogen und die Zurück-Taste schließen ohne
   Frage (`src/ui/Sheet.tsx:20`, `:34`). Nur das Projektformular hält einen Entwurf. Vorschlag: Schutz für geänderte
   Formulare, ein offener Bogen als Eintrag im Verlauf.
3. **F2 Ein abgelehnter Eintrag hält den ganzen Abgleich an.** Am lokalen Server nachgestellt: Ein Projekt mit
   3,2 MB eingebetteten Fotos bekommt 413, danach kommt keine Änderung mehr im Konto an, auch keine an anderen
   Einträgen. Das sagt nur der Konto-Bogen. Vorschlag: Der Server nennt den Eintrag, der Browser stellt ihn zurück,
   sendet den Rest und zeigt einen Hinweis mit dem Namen des Projekts.
4. **C4 Archivieren hat keinen Rückweg.** Nach 8 Sekunden „Rückgängig“ bleibt nur Duplizieren. Aufgaben
   archivierter Projekte stehen weiter auf Heute. Vorschlag: `reopenProject` und der Knopf „Wieder öffnen“.
5. **E1 Browser-Zoom wirkt am Desktop kaum.** `--ui-scale` (`src/App.tsx:56`) rechnet mit der Fensterbreite und
   hebt den Zoom auf. Ab 150 Prozent liegt das Dock über Feldern, bei 200 Prozent zerfällt das Layout.
6. **D5 Inselbilder sind am Desktop doppelt bis viermal zu groß.** Die Breite folgt nur dem Anteil an der Bühne
   (`src/scene/Island.tsx:73`). Je Welt 250 bis 450 kB zu viel bei einfacher Pixeldichte. Vorschlag: volles
   `srcset` mit `sizes`.
7. **E4, E5 Suche und „Rückgängig“ mit der Tastatur.** Die Suche sagt einem Screenreader nichts, Tab verlässt den
   Dialog. Nach dem Löschen sind es 11 Tab bis „Rückgängig“, die Frist von 8 Sekunden hält nicht an. Vorschlag:
   Suche als `combobox`, Strg+Z, Frist ruht bei Fokus.
8. **C8 Projektseite am Handy.** Das Projektbild fehlt dort, Fotos liegen im neunten Reiter eines Bogens. Eine
   Aufgabe lässt sich nur mit der Enter-Taste anlegen. „Rückgängig“ ist 23 px hoch.
9. **D9 Ohne Netz.** Der Himmel verschwindet ganz, obwohl das Standbild da ist. Hauptinseln fehlen in Welten, die
   man nur klein gesehen hat.
10. **F1, F5, F6 Sicherheitsnetz für den Code.** Keine Prüfung läuft von selbst. Die Rechenregeln (`normalizeState`,
    Wetterfenster, Jahreszeit) haben keine Tests. Dieselben Fachregeln stehen bis zu zehnmal im Code und weichen ab
    (Rolle „fast leer“ unter 100 g im Hinweis, unter 150 g im Material). Vorschlag: die fertigen Dateien aus
    `vorschlag/` übernehmen (zusammen unter 20 Sekunden Laufzeit), eine Datei `src/lib/regeln.ts`, Tests dazu.
11. **G1, G3, G4 Störung der Datenbank.** Ist die Datenbank kurz weg, zeigt das Tor im privaten Modus die
    Anmeldeseite statt „Störung“. Eine installierte App, die in diesem Moment lädt, leert ihren Speicher. Startet
    der Server vor der Datenbank, bleiben Aufräumen und Bambu bis zum nächsten Neustart aus. `/api/health` fragt
    die Datenbank nicht, es gibt keinen Alarm. Vorschlag: 503 statt Tor, Startkette mit Wiederholung, `health` mit
    Datenbankprobe, ein äußerer Wächter alle fünf Minuten.

## 3. Betrieb

- **G2 Es gibt keine eigene Sicherung** von Datenbank, Dateiordner und `werkbank-private`, und keinen beschriebenen
  Weg zurück. Vorschlag: täglicher Cron-Auftrag bei Hostinger (Dump, Archiv der Ordner, 14 Tage aufheben). Ob
  Hostinger selbst sichert, ist nicht geprüft.
- **G6 Einspielen ohne Rückweg.** 97 Prozent des Archivs sind Bilder (118 von 121 MB). Vorschlag: `paket.sh` hebt
  die letzten drei Archive auf, nach jedem Einspielen eine Git-Marke. Später Bilder vom Code trennen.
- **G7 Große Werkstätten liegen ganz im Arbeitsspeicher** (Spitze 846 MB bei fünf Anfragen auf 78 MB Bilddaten).
  Vorschlag: Einträge in Seiten liefern, Uploads als Strom schreiben.
- **G9 Kein geordnetes Beenden, keine Zeitgrenzen** für Abfragen. Hängt die Datenbank, hängen alle Anfragen.
- **G8 Das Aufräumen liest für jede Datei alle Einträge neu** (42 ms je Datei im großen Bestand).
- **D10 Der Node-Server komprimiert nicht.** Von außen geprüft: Das CDN liefert die Anmeldeseite und
  `/api/health` mit Brotli. Für Antworten mit Sitzung im privaten Modus ist es nicht geprüft.
- **H2 Live liegt 74 Commits hinter dem Arbeitsstand** (Stand vom 22.11.).
- **H3 46 Zweige liegen am Server**, viele davon alt.
- **H4 Mail-Einträge der Domain sind vollständig** (SPF, DKIM, DMARC). DMARC steht auf „nur beobachten“ (`p=none`).
- **H5 Kopfzeilen der Live-Seite sind in Ordnung** (HTTP/2, HSTS, CSP). HSTS ohne `includeSubDomains`.
- **H6 Das Repository wiegt 1 GB** (Bildgeschichte).

## 4. Entscheidungen des Nutzers

**Entschieden am 13.12. (Auftrag: „alles fertig machen“):**
- F7: der alte Abgleich über PHP wird entfernt.
- C9: Beim Abmelden wird die lokale Kopie einer fremden Werkstatt entfernt, die eigene bleibt.
- C6: Eine neue Werkstatt startet ohne Ort und ohne Solar. Bestehende behalten ihren Ort.
- G10: Konto löschen und eine kurze Seite zum Datenschutz werden jetzt gebaut.
- H7: Hell und Dunkel bleiben zwei Modi, der helle ist heller (gebaut, siehe unten).
- D7: Die Szene ruht mit dem Wasser (gebaut in Stufe 1, Teil von Design-Richtung A).
- D11 und E9: Der Hinweis auf eine neue Fassung kommt früher und größer, der Kontrastmodus bekommt einen Block
  („Entscheide du“).
- F1: eine automatische Prüfung bei jedem Hochladen wird eingerichtet. F8: der Formatierer läuft einmal, ganz am Ende.
- Einspielen: nur auf die Baustelle. Live erst auf sein Wort.
- Design: Richtung A und aus B die Messgeräte. Schilder nur, wenn etwas los ist (höchstens zwei). Zeichen für: Druck
  läuft, Ergebnis buchen, Rolle fast leer, Wartung überfällig. Licht und warme Luft an der Druck-Insel. Das Tagwerk
  wendet sich mit der blauen Stunde am Ort.
- Offen bleibt nur D8 (Tropfen am echten Handy messen).

Die Punkte darunter sind der Stand vor diesen Entscheidungen.

- **D7 Die Szene am Desktop ruht nie.** Wolken, Schnee, schwebende Inseln und der Film zeichnen dauernd 60 Bilder
  je Sekunde, auch unter einem offenen Bogen und im versteckten Fenster. Soll die Szene mit dem Wasser ruhen?
- **F7 Der alte Abgleich lebt weiter** (`/state` am Node-Server mit lockereren Regeln, PHP-Dateien in jedem Build,
  `npm run build` baut die PHP-Fassung). Rückweg behalten oder aufgeben?
- **C9 Nach dem Abmelden bleiben die Daten einer fremden gemeinsamen Werkstatt im Browser sichtbar.** Entfernen?
- **C6 Der vorbelegte Ort** in jeder neuen Werkstatt und bei jedem neuen Mitglied.
- **G10 Ein Konto lässt sich nicht löschen, eine Seite zum Datenschutz fehlt.** Vor dem Öffnen für andere klären.
- **D11 Neue Fassung:** Eine offene App erfährt davon erst nach bis zu 30 Minuten, der Knopf im Hinweis ist 23 px hoch.
- **F8 Lange Zeilen:** einmaliger Lauf mit Prettier (353 Zeilen ab 300 Zeichen werden 15). Probe auf einer Kopie
  bestanden, die Typprüfung bleibt fehlerfrei.
- **E9 Kontrastmodus von Windows:** Gewähltes, Regler und Fortschritt sind dort nicht zu erkennen.
- **H7 „Erscheinungsbild: Hell“ sieht fast aus wie „Dunkel“.** Das alte helle Thema wird nie mehr gesetzt
  (`src/App.tsx:92`, 19 tote Regeln). Was soll „Hell“ sein?
  **Antwort des Nutzers (13.12.): Die App ist ihm noch zu dunkel. „Hell“ soll deutlich heller werden.** Offen ist nur
  noch das Wie (helles Milchglas mit dunkler Schrift oder hellere Tönung mit weißer Schrift).
  **Zweite Antwort (13.12.): „Grundlegend sind mir die Felder zu dunkel.“ Gewählt: „eher Mitte“** aus dem Bild
  `docs/design-weiter-2026-12/d1-felder-heller-drei-stufen.jpg` (oben heute, Mitte heller mit weißer Schrift, unten
  Milchglas). Die Mitte war im Bild: `--gl-a: .20` statt .38 und im Hintergrundfilter der Felder `brightness(.9)` statt
  .54 (Vorlage `desktop.css`, Teil 11, Zeilen um 310 bis 316). **Noch nicht gebaut.** Beim Bau: in der Vorlage ändern,
  `uebernehmen.mjs`, dieselbe Richtung am Handy (`mobil.css`), danach den Kontrast kleiner Schrift über hellen Wolken
  von Hand messen (Ziel im Mittel 6 zu 1, nichts unter 4; sonst Schatten der Schrift verstärken oder etwas weniger
  hell). **Gebaut am 13.12.:** Hell und Dunkel bleiben zwei Modi, heller wird nur der helle (`data-wa-ton="klar"`).
  Die genaue Mitte war am Tag zu schwach lesbar (3,6 bis 4,5 zu 1), gebaut ist eine Spur dunkler: Desktop `--gl-a: .24`,
  `--gl-dunkel: .72` (kleine Schrift am Tag 4,6 bis 5,1 zu 1, nachts 5,3 bis 6,5), Handy `.2` und `.82` (6,4 zu 1).
- **D8 Tropfen am Handy:** In der Software-Grafik gehört die Skriptzeit beim Start fast ganz den Tropfen
  (Lighthouse 71, ohne WebGL 87). Das ist eine Obergrenze. Erst am echten Handy messen.

## 5. Pflege, kann warten

- **F4** README und drei Dokumente beschreiben die statische Seite vom November. `.hostinger/site.json` nennt die
  Seite „static“.
- **F10** Alles rendert jede Sekunde (kostet heute rund 3 ms je Sekunde). Jede Änderung schreibt den ganzen Stand.
- **F12** Totes Gewicht ist klein (83 Prozent der Stilregeln in Gebrauch). Reste: helles Thema,
  `.island__label--feld`, `.progress--acc`, zwei Sonnenuhr-Bilder.
- **E8** Tastaturmuster uneinheitlich: Reiter im Wetter ohne Pfeiltasten, Ziffern-Kürzel nicht abschaltbar.
- **F9** Strengere TypeScript-Schalter fänden 95 Stellen. Der Server wird gar nicht geprüft.

## 6. Aus der Sichtung der Bilder (Hauptchat, nicht gemessen)

- Archiv-Galerie am Desktop: Die Namen der Karten sind am unteren Rand abgeschnitten (1920×1080), bei 2000×993 nicht
  zu sehen.
- Bögen am Desktop haben große leere Flächen (Konto, Drucker anlegen, Druck).
- Handy, „Mehr“: lang, die Drucker stehen zweimal („Drucker live“ und „Drucker & Warteschlange“).
- Handy, Start, „Als Nächstes“: Eine vergangene Uhrzeit steht zuerst, ohne Zeichen für „überfällig“.
- Wetter-Welt bei 1920×1080: linke Spalte und mittleres Feld reichen knapp an das Dock.

## 7. Für die nächste Runde

- Die vier nicht gelaufenen Blickwinkel und die Gegenprüfung.
- Echtes Handy, Safari, Firefox. Die Mail-Wege (Bestätigung, Passwort vergessen, Einladung, privater Modus) von
  Hand, lokal mit einem Mail-Auffang (`scripts/ws-lokal.sh server` als Grundlage).
- Kein Leck gefunden: 30 Runden durch alle Welten mit 90 Bögen, der Speicher bleibt stabil. Lighthouse am Desktop
  99 von 100. Diese Werte nach größeren Umbauten nachmessen (`werkzeug/`).
