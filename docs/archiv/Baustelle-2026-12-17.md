> Geschichte, gilt nicht mehr. Heutige Regeln: `CLAUDE.md` und `docs/regeln/`. Bilder: `docs/regeln/bilder.md`.

# Die Werkbank am 17. Dezember 2026

Diese Fassung gehört ausschließlich zur privaten Testseite. Die Serverdateien bleiben auf dem geprüften Stand von 913eaa3. Der Paketbau muss die Zielbindung an die Testdomain setzen.

## Die Startwelt

Die sechs Hauptinseln haben verschiedene Silhouetten. Die 38 Projektinseln behalten ihre Kennungen. Bestehende Projekte brauchen keine Neuzuordnung. Die Tageskarte zeigt das Licht über einem Tal. Das zweite Fenster öffnet den Blick auf eine kleine Werkstatt. Die zwei Seiten Spruch und Tagwerk sowie die Aktion „Idee festhalten“ bleiben unabhängig bedienbar. Der neue Glasstil steht in `docs/wasser-look/vorlage/kristall.css`. Änderungen an den Vorlagen mit `node scripts/wasser/uebernehmen.mjs` einspielen. Der animierte Wasserindikator bleibt bestehen.

Das Designstudio lässt drei Profile auf diesem Gerät zu. Die Wahl der Lieblingsinsel entfernt kein anderes Ziel. Leise Zeiten unterdrücken nur die Zahl. Alle Hinweise bleiben abrufbar. Die Entdeckungsreise lässt sich jederzeit beenden.

## Neue Bildquellen

Higgsfield hat die 44 Inselpaare, 28 Panoramen, 16 Handyansichten und vier Kartenmotive geliefert. Bei künftigen Bildern keine Kreuze auf Bergen, Dächern oder im Hintergrund. Vor jedem Import auf einem hellen und dunklen Untergrund nachsehen. Die Bilder im Ordner `assets-src` sind bereits für die App zugeschnitten. Sie sind unabhängig von der lokalen Rohbildsammlung nutzbar.

- `scripts/bildwelt/katalog.mjs` beschreibt die nächste Erzeugung anhand der zuletzt gemessenen Konturen und Einbaupositionen. Die ursprünglichen Aufträge und Anbieter-URLs gehören nicht ins Repository.
- `scripts/bildwelt/freistellen.mjs` enthält ausschließlich für diese Serie vermessene Freistellpfade. Für eine andere Serie die Masken neu bestimmen. Der Import erwartet die zugehörigen lokalen PNG-Originale unter `../bildstudio`.
- `node scripts/bildwelt/inseln.mjs` bereitet Paare in `konturen` vor. Die Tagkontur wird beiden Lichtvarianten zugewiesen. Die markierte Nachtkontur wird vorher auf ausreichende Übereinstimmung geprüft. Ein bereits verarbeitetes Paar wird übersprungen.
- `node scripts/bildwelt/kulissen.mjs --check` prüft den separaten Ausgabeordner der Panoramen und Handyansichten. Ohne `--check` werden fehlende Ausgaben erstellt.
- `node scripts/bildwelt/einsetzen.mjs welt` und `node scripts/bildwelt/einsetzen.mjs inseln` überschreiben die Arbeitskopie auf dem Zweig `baustelle`. Bei einem künftigen Wechsel Bildversion, Schildpositionen, Uhr, Kamin, Fotoflächen und Kartenlichter neu prüfen. Die aktuelle Version ist 20261217a.
- `node scripts/bildwelt/katalog-test.mjs` vergleicht Kennungen, Maße, Anker und die 138 ausgelieferten Maskenpaare. Die beiden Fronten bleiben beim Lichtwechsel deckungsgleich. Das garantiert keine identische Zeichnung jedes Details im Inneren.

## Bedienwege und Grenzen

- Im Projekt zeigt „Tagebuch“ den Verlauf mit Filtern und neuen Notizen. Der Reiter zur 3D-Ansicht liest STL lokal. Er lädt die gewählte Datei nicht hoch.
- Die Druckplanung zeigt zeitliche Konflikte, Warteschlange und Verlauf. Sie startet und bucht keine Drucke. Reservierungen und QR-Etiketten liegen bei den Rollen. Der QR-Code verweist auf diese Installation.
- Der Wartungsbegleiter ordnet bestehende Prüfpunkte. Bestätigte Arbeiten gehen in die bestehende Checkliste ein. Ersatzteile bleiben lokal und haben eine eigene Sicherung.
- Die Solarplanung nutzt vorhandene Wetterdaten und eigene Angaben. Sie steuert keine Anlage. Verbrauchswerte aus Messungen und Schätzungen werden getrennt ausgewertet.
- Das Archiv enthält das Jahrbuch. Die Statistik nutzt die vorhandenen Werkstattdaten für persönliche Meilensteine.
- Das ZIP in den Einstellungen enthält die bisherigen JSON-Daten und abrufbare Serverdateien. Es bricht bei unvollständigem Abruf ab. Der JSON-Import lädt separate Dateien nicht erneut hoch. Einträge mit bloßem Dateinamen haben keinen Dateiinhalt. Das Paket ist privat zu verwahren. Lokale Entwürfe und Ersatzteile gehören nicht zum Werkstattexport.

## Abnahme

`npm test` und `npm run build` mit `VITE_API=node` ausführen. Die Browserprüfungen in `scripts/wasser` laufen gegen eine lokale Vorschau mit Beispieldaten. Weder ein echter Drucker noch ein reales Benutzerkonto werden dafür benötigt. Die Kontrastprüfung der Startseite hat je 168 Kombinationen pro Kontraststufe. Es sind Stichproben unter den gerenderten Buchstaben. Der Test ersetzt keine vollständige Prüfung aller beliebigen Benutzertexte.

Die Hauptseite, externe Geräteanbindungen, Datenmigration und eine Wiederherstellung auf dem Server sind kein Teil dieses Pakets.
