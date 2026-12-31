> Geschichte, gilt nicht mehr. Heutige Regeln: `CLAUDE.md` und `docs/regeln/`.

# 3Druckwerkbank · Abnahme auf baustelle

Stand 16. Dezember 2026. Nur der Zweig `baustelle`. Die nachfolgenden Ergebnisse stammen aus der lokalen Vorschau mit Beispieldaten. Auf der privaten Testseite war von außen nur die Anmeldung zu sehen. Es gab keinen Upload, keinen Zugriff auf eine echte Datenbank und keinen Test mit einem echten Drucker.

## Ausgangspunkt

Der bei GitHub vorgefundene Zweigstand `e18af304cd849b3f0861baeb116567bb2b7bb23e` stimmt mit der Übergabe überein. Alle sieben Prüfsummen des Pakets und alle neun Dateistände der übernommenen Änderungen in `da021a9` stimmen. Die HTML-Studie, der zugehörige Kontrastbericht, der Bildplan und die Entscheidungssammlung dienen als Referenz. Die sechs Hauptinseln bleiben erhalten.

## Was sich ansehen lässt

- Auf Start steht der Wochentag bei ausreichend Höhe unter der Suche. Bei wenig Höhe und am Handy steht er in der Begrüßung. Die Tageskarte zeigt Uhr, Wetterfilm, Sonnenbogen, Countdown und bei passendem Wetter Tropfen. Auch ohne gewählten Ort und Solaranlage bleibt sie verwendbar.
- Die zweite Karte wendet sich zwischen Spruch und Tagwerk. Abends erscheint das Tagwerk. Beide Seiten lassen sich per Tastatur und Touch öffnen. Die Landschaften und Filme stammen aus dem Bestand.
- Die größere Heute-Insel und die fünf übrigen Inseln führen in die vorhandenen Bereiche. Auf dem Handy ergänzt ein seitlich verschiebbares Karussell die Navigation. Helles, dunkles und automatisches Glas sind wählbar. Das Bewegungsskript der Wasserblase ist unverändert. Im Ruhezustand stoppen die Animationen und der Film.
- Die Suche unterstützt Pfeiltasten, Eingabe und Escape. Offene Eingaben bleiben beim Wechsel geschützt. Bei hohem Zoom kann der Bereich zwischen Kopfzeile und Navigation scrollen.
- Bei einer eindeutigen Serverablehnung bleibt der Eintrag lokal sichtbar. Der Rest kann synchronisieren. Das Konto nennt den betroffenen Eintrag und erlaubt einen neuen Versuch. Große Sammeländerungen werden unter Berücksichtigung der UTF-8-Größe aufgeteilt. Die Schutzabfragen für Abmeldung und Aktualisierung sowie das Speichern von Projektentwürfen sind erweitert.
- In Druck beziehungsweise unter Mehr am Handy zeigt die Simulation fünf Zustände ohne Buchungen oder Gerätezugriff. Der MQTT-Empfänger abonniert ausschließlich Berichte, auch beim Wiederverbinden. Bis zur nächsten Meldung können Werte fehlen. Vorhandene lesende Abrufe von Auftragsdaten und Filamenten aus der Bambu-Cloud sind getrennt davon.

## Prüfungen wiederholen

Mit einem aktuellen Node 22 oder neuer und beiden Lockfiles arbeiten. Die Browserprogramme benötigen Playwright mit Chromium und Sharp. Nur die lokale statische Vorschau verwenden. Für die Tests keinen echten API-Server starten.

```sh
npm ci
npm ci --prefix server
npm test
npm audit --omit=dev --prefix server
VITE_API=node npm run build
npm run preview -- --host 127.0.0.1
```

Danach in einer zweiten Shell die Prüfungen nacheinander starten.

```sh
export WASSER_APP=http://127.0.0.1:4173
node scripts/verify.mjs "$WASSER_APP" --testwetter
node scripts/wasser/desktop.mjs pruefen
node scripts/wasser/pruefen.mjs --app
for pruefung in licht abgleich entwurf offline bedienung kontrast-start kontrast-welten
do
  node "scripts/wasser/$pruefung.mjs" || exit 1
done
```

## Lokal geprüft

| Bereich | Ergebnis |
| --- | --- |
| Programm und Abhängigkeiten | Tests mit Node 22.24.0 und 24.22.3 bestanden. TypeScript und der Node-Build sind fehlerfrei. Alle 272 erwarteten Hintergrunddateien sind enthalten. Die Prüfung der Serverabhängigkeiten meldete keine bekannten Sicherheitslücken. |
| Browser | Alle 83 Prüfungen mit lokalem Wetter bestanden. Für die Überschrift wird der tatsächlich sichtbare Titel des gewählten Bereichs geprüft. Der zuvor zu kurze feste Zeitraum von 400 ms reichte unter Last zweimal nicht aus. |
| Wasser | 32 Desktopprüfungen und 68 Prüfungen für die Handyoberfläche. Dazu gehören die Bewegung beim Wechsel, der Ruhezustand und reduzierte Bewegung. |
| Start | 2000 × 993, 1920 × 1080 und 390 × 844. Beide Lieblingsfelder, beide Tönungen, Automatik, Wetterausfall, Abendwechsel, leere Werkstatt, Karussell, Tastatur, Touch und fünf lokale Druckproben. |
| Vergrößerung und Suche | Vier verkleinerte Browserflächen entsprechend 150 und 200 Prozent Zoom, alle sechs Wege, Fokus, Escape und Schutz eines offenen Formulars. |
| Eingaben | Offline-Neustart mit echtem lokalem Service Worker. Eintrag und Entwurf blieben erhalten. Ein simulierter Versionswechsel und eine abgewiesene Speicherung mit anschließender Wiederholung wurden getrennt geprüft. |
| Server | Simulierte An- und Wiederverbindung des Berichtsempfängers. Test des Mail-Zielpfads ohne Mailversand. Test der Datenbanksperre und des unterbundenen Altimports ohne Datenbankverbindung. |

Der externe Wetterdienst war in der Cloud-Prüfung wegen eines Zertifikatsfehlers nicht zuverlässig erreichbar. Beim Lauf mit echtem Wetter bestanden 78 von 83 Prüfungen. Am 16. Dezember bestanden in einem weiteren Browserlauf alle 83 Prüfungen mit einer aktuellen Antwort für den Beispielort. Die Prognose mit sieben Tagen und 168 Stunden wurde im Test über curl mit der TLS-Prüfung des Cloud-Systems abgerufen und an den Browser weitergegeben. Der direkte Abruf aus Chromium bleibt offen. Die Wetterdaten im reproduzierbaren Lauf mit `--testwetter` kommen aus der lokalen Testfunktion. Die Zertifikatsprüfung blieb aktiv.

Die Kontrastmessung erfasst ausgewählte sichtbare Texte über dem gerenderten Hintergrund. Auf Start ergaben 168 Kombinationen aus drei Formaten, zwei Tönungen, sieben Lichtphasen und vier Jahreszeiten 4.486 Messwerte ab 5,63 zu 1. Am Handy unterscheiden sich die Hintergrundbilder nach Tag und Nacht. Eine ergänzende Winterprobe mit Automatik, Hell und Dunkel bei Mittag und Nacht ergab 489 Werte ab 5,75 zu 1. Sie lässt sich mit `node scripts/wasser/kontrast-start.mjs --kurz` wiederholen.

Für die sechs Bereiche, Suche und Konto ergaben sich bei Wintermittag über die drei Formate und zwei Tönungen 48 Ansichten mit 1.316 Messwerten ab 5,76 zu 1. Im mobilen Kontofenster wurde nur die Überschrift erfasst. Die Ergebnisse sind Stichproben mit ruhender Szene in Chromium. Sie decken weder alle Formularzustände und bewegten Hintergründe noch reale Geräte ab.

Die allgemeinen Browser- und Wasserprüfungen beziehen sich auf die letzte Änderung der Oberfläche. Den anschließenden Schritt zur Paketgröße beim Abgleich decken die Node-Tests und die erneut ausgeführte simulierte Speicherung im Browser ab.

## Schutz des Baustellenpakets

Auf dem Zweig `baustelle` ergänzt `bash scripts/paket.sh <neue-datei.zip>` die gepackte `package.json` um `werkbankTarget`. Diese Prüfung greift beim Start. Sie ersetzt die Auswahl des richtigen Ziels vor dem Upload nicht. Nur ein Paket mit dem Eintrag für die Testdomain verwenden. Frühere Archive ohne diese Markierung nicht verwenden.

Der Server erwartet unter dem Verzeichnis der Testdomain eine bestehende, beschreibbare Ablage `werkbank-files` und die private Liste `werkbank-private/privat.json` mit mindestens einer Adresse. Abweichende Pfade oder symbolische Links verhindern den Start. Für die Dateien gibt es auf der Baustelle keinen Ausweichordner. Die Prüfung der Testdatenbank und dieser Pfade erfolgt vor dem Laden gemeinsamer Einstellungen. Für Mail und Bambu können anschließend wie bisher gemeinsame Einstellungen gelesen werden. Die tatsächliche Zuordnung muss vor Ort geprüft werden.

## Grenzen vor einer Testveröffentlichung

1. Ausschließlich `antiquewhite-falcon-428175.hostingersite.com` ist freigegeben. Das gespeicherte Hostinger-Ziel verweist auf die Hauptseite. Diese Zuordnung niemals für die Baustelle verwenden. Eine Veröffentlichung setzt einen überprüfbaren Zugriff auf das konkrete Testziel voraus.
2. Den realen Anwendungspfad unter `/domains/antiquewhite-falcon-428175.hostingersite.com/` bestätigen. Davon hängen Mail-Link, Prüfung der eigenen Testdatenbank und die Sperre automatischer Schemaänderungen ab. Stimmt der Pfad nicht, ist die Erkennung nicht belegt. Bei abweichendem Datenbanknamen im erkannten Testpfad bricht der Server absichtlich ab.
3. Getrennte Datenbank, vorhandenes Schema, Dateiablage, privater Zugriff, Sicherungsstand und Rückweg vor Ort bestätigen. Die Baustelle darf keinen alten Werkstattstand importieren. Ein solches Konto erhält vor der Anlage einer neuen persönlichen Werkstatt einen Hinweis. Eingebettete Fotos bleiben auf der Testdomain an ihrem Platz. Die reguläre Anlage privater Testkonten und der passive Empfänger bleiben Teil des Serverstarts. Die automatische Dateibereinigung pausiert auf der Baustelle. Sie würde bei Bedarf eine Hilfstabelle anlegen und alte Dateien löschen.
4. Eine automatische Sicherung und eine isolierte Wiederherstellungsprobe stehen weiterhin aus. Die Vorlage in `docs/Sicherung.md` belegt keine eingerichtete Sicherung der Testseite. Keine Datenmigration. Keine echten Testmails oder aktiven Druckerabfragen. Für den Rückweg keine alte Version mit aktiver Statusanfrage starten.
5. Erst nach geprüfter Bereitstellung den ausgelieferten Build und die private Anmeldung kontrollieren. Danach mit einem isolierten Testkonto beide Glasfarben, die zwei Lieblingsfelder, alle sechs Wege, Wasserblase, Offline-Eingaben und Updates auf realen Geräten nachprüfen.
