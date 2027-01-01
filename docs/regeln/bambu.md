# Bambu: Drucker, AMS und Rollen aus der Cloud

Lies das, bevor du `server/bambu.js`, `server/bambu-reports.js`, `src/lib/bambu.ts`, `src/lib/bambuRollen.ts`, `src/ui/BambuLive.tsx` oder `src/ui/AmsFeld.tsx` anfasst. Wo eine Rolle liegt und was ein Druck ist: `docs/regeln/welten.md`, `docs/regeln/abgleich.md`.

## Was es ist
- Die Schnittstelle ist **nicht offiziell**. Die Feldnamen stammen aus Beschreibungen Dritter und sind am echten Drucker nur zum Teil bestätigt. Was fehlt oder anders aussieht, fehlt in der Oberfläche, es bricht nichts.
- **Nur lesen:** Die App steuert keinen Drucker, bucht nichts und legt nichts von selbst an. Ausnahme ist der Rollenabgleich, den ein Mitglied für sich einschaltet.
- Der Eigentümer einer Werkstatt meldet das Bambu-Konto einmal an (`BambuFeld` in `src/ui/Werkstatt.tsx`). Eine Anmeldung mit zwei Schritten bei Bambu wird nicht unterstützt. Codes: höchstens drei je Adresse in 15 Minuten.

## Server
- Gespeichert wird nur der Zugangstoken, verschlüsselt mit `app_secret` (Tabelle `bambu`). Das Passwort geht einmal durch und bleibt nirgends.
- Je Werkstatt eine MQTT-Verbindung (Port 8883). Änderungen melden sich im Live-Kanal als `{ printers: true }`.
- `mergeReport` hält je Drucker das volle Bild: Teilmeldungen werden eingemischt, AMS-Fächer nach `id`; ein Fach, das nur seine `id` nennt, ist leer. Höchstens 400 Namen je Objekt, dazu eine Grenze für das Ganze.
- `liveOf` macht daraus die Kurzform für die Oberfläche, `taskOut` die Druckaufträge (`loadJob`, höchstens einmal je Minute und Drucker), `filamentOut` die Bibliothek (Seiten zu 100, höchstens alle fünf Minuten).
- **Was ein Drucker meldet, ist fremd:** `report()` läuft im `try`, nie `String()` auf einen fremden Wert. Ein kaputter Bericht darf den Server nicht anhalten.
- Vorschaubilder holt der Server und reicht sie durch (`GET …/bambu/cover/:task`, nur https und nur Bambus Speicher, `coverOk`). Der Browser ruft nie eine fremde Adresse auf.
- Die Marke einer Rolle verlässt den Server nie: Hinaus geht ein Hash (`spoolMark`).
- Wer ein Konto oder eine Werkstatt löscht, ruft `bambu.stop`.

## Oberfläche
- `useBambu()` (`src/lib/bambu.ts`) ist die eine Quelle. In der Beispiel-Werkstatt liefert es einen Beispiel-Stand.
- Zuordnung über `Device.bambuId`. Drucker der Cloud erscheinen auch ohne Zuordnung; „Übernehmen“ legt das Gerät an oder verknüpft ein gleichnamiges.
- Eine Meldung gilt 15 Minuten, in Pause 12 Stunden. Ihr Ende rechnet ab dem Zeitpunkt der Meldung (`laeufe()` in `src/lib/tagwerk.ts`).
- Ein fertiger Auftrag kommt mit einem Tipp in den Eingang (`importPrint`).
- Messwerte zeigen die Instrumente aus `src/ui/Messing.tsx`.

## Rollen
- `src/lib/bambuRollen.ts` rechnet ohne Store und React: `bibliothekAbgleich` (alle Rollen des Kontos) und `rollenAbgleich` (nur die Fächer, wenn die Bibliothek fehlt).
- Wiedererkannt wird an `Spool.bambuUid`: der Hash der Marke, sonst die Nummer in der Bibliothek. Von Hand angelegte Rollen gleichen Materials und gleicher Farbe werden übernommen statt verdoppelt, ihr Name bleibt.
- Der Abgleich schreibt nur `Spool.tray`, nie den Lagerort (`Spool.location`). Der Rest folgt erst ab einem Prozentschritt Unterschied.
- Eine aufgebrauchte Rolle kommt nur zurück, wenn sie mit Filament in einem Drucker steckt.
- Laufend abgleichen: `settings.bambuSpoolSync`, je Mitglied.

## Wenn etwas fehlt
- Im Konto-Panel „Diagnose kopieren“ (nur Eigentümer, `GET …/bambu/diagnose`). Das liefert das wirklich Gemeldete ohne Namen, Seriennummern und Adressen (`scrub`). Damit `liveOf` oder `taskOut` anpassen und den Fall in den Test aufnehmen.
- Tests ohne Drucker: `node scripts/bambu-test.mjs`, `node scripts/rollen-test.mjs`, `node scripts/reports-test.mjs`.
- Am echten Drucker nie geprüft: Uhr eines laufenden Drucks, eine Zeile je Drucker, Fachwechsel im Druck.

## Neu (noch einzuordnen)
- Druckt ein übernommener Drucker etwas, das die Werkstatt nicht kennt, fragt `Druckfrage` (`src/ui/Druckfrage.tsx`: Heute, Druckerbank, Handy) nach dem Projekt, zuerst nach dem passenden geplanten Druck. Die Regeln stehen in `src/lib/unbekannterDruck.ts`, nie in der Ansicht. Ohne Antwort wird nichts eingetragen.
- Gefragt wird erst, wenn der Drucker eine Dauer meldet, und nie, solange dort ein Druck der Werkstatt läuft oder auf sein Ergebnis wartet. Leser und die Beispiel-Werkstatt sehen keine Frage.
- Ein Druck aus der Cloud bekommt seine Id aus der Auftragsnummer (`auftragId`, `druckId`), nie aus `id('pr')`: Sonst entstehen zwei, wenn zwei Leute zugleich antworten oder übernehmen.
- Die Auftragsnummern stehen als eigene Zeilen in `PrintJob.notes`. Lesen und Schreiben nur über `auftraegeVon` und `mitAuftraegen` (`druckgrund.ts`), nie mit `includes` (77 steckt in 771).
- Ob ein fertiger Auftrag schon eingetragen ist, sagt nur `druckZumAuftrag`: nach Nummer, sonst nach Drucker und Zeit.
- Fehlende Gramm bleiben 0 im Druck und leer im Feld beim Buchen. Ein unbekannter Start zählt ab der Antwort, und die Zeile sagt das.
- „Nicht fragen“ liegt je Mitglied in `settings.bambuStumm` (höchstens 20 Marken, ohne Dateinamen).
- `live.nr` und `live.start` kommen aus `task_id`, `job_id` und `gcode_start_time`. Diese Namen sind am echten Drucker nicht bestätigt; fehlen sie, gelten Drucker, Datei und Zeit.
- Was ein Zustand bedeutet (`isBusy`, `bambuEnde`, `bambuPhase`), steht ohne React in `src/lib/bambuStand.ts`; `bambu.ts` reicht es weiter. Tests: `bambu-stand-test.mjs`, `unbekannter-druck-test.mjs`, `druckfrage-abgleich-test.mjs`.
- `Frage.plaene` nennt alle geplanten Drucke, die es sein können. Unterschieden werden sie durch ihr Projekt (`planwort`); „Nein“ führt zum nächsten.
- Zeiten des Druckers zählen ab seiner Meldung, nie ab der Uhr des Geräts allein: Geht die nach, läge der Start in der Zukunft. Solange er pausiert, steht die Restdauer da, keine Uhrzeit.
- Steht bei mehreren Druckern eine Frage offen, wählt `gewaehlterPlatz` diesen Drucker zuerst; die andere Kachel sagt „Eintragen“.
- Texte aus der Cloud gehen am Server durch `text()` (`bambu.js`): eine Zeile, keine unsichtbaren Zeichen.
