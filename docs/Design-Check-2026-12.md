# Design-Check vom 2. 12. 2026

> Die Wünsche des Eigentümers darin gelten weiter (ruhiger, heller, Glas, Inseln zuerst). „Offen“ unten ist vom Dezember-Anfang und zum größten Teil gebaut. Heutige Regeln: `docs/regeln/look.md`.

Der Nutzer hat 58 Aussagen zum Design beantwortet (Seite zum Durchtippen, Bilder der Beispiel-Werkstatt). Dieses Blatt hält fest, was daraus folgt, damit es nicht wieder verloren geht.

## Am meisten stört
1. Insgesamt zu unruhig: zu viele Formen, Farben und Größen.
2. Insgesamt zu dunkel und schwer. Gewünscht: heller und luftiger.
3. Gemalte Welt gegen dunkles Technik-Glas: Die Bedienung passt im Stil nicht zu den Bildern.

Richtung: **ruhiger** und **heller und luftiger**. Die Kästen bleiben Glas („auf jeden Fall Glas“), nur heller. Die Inseln sind eines der wichtigsten Dinge.

## Umgesetzt am 2. 12.
- Inseln kräftiger (kein Schleier, Winter ohne Farbverlust), Holzschilder statt dunkler Namenskästen, kein „Öffnen“-Knopf, Größen am Start angeglichen, ferne Mini-Inseln ausgeblendet.
- Glas am Desktop und am Handy deutlich heller, Nebentexte und Zustands-Pillen kräftiger.
- Handy: kein zweiter Rahmen um den Projekttitel.

## Umgesetzt am 3. 12.
- Knöpfe als klares Glas (nachts mit warmer Lichtkante), der Hauptknopf als ruhigeres Bernsteinglas.
- Reiter, Umschalter und Filter: kleine Becken, die Wahl ist die Wasserblase der unteren Leiste und wandert hin und her.

## Umgesetzt am 4. 12. (Überarbeitung mit Fable)
- Glasknöpfe mit mehr Körper, die Blase der Reiter als kleine Linse wie in der unteren Leiste.
- Jede Reihe mit genau einer Wahl ist ein Becken, auch Filterreihen. Reihen mit mehreren möglichen (Tags, bevorzugte Materialien, Favoriten) sind lose Marken, jede gewählte mit Blase.
- Anzeigende Schilder sind flach, anklickbare Marken sind kleine Glasknöpfe.
- Neun Reiter im Projekt stehen im Raster. Am Handy springt die Reiterreihe beim Wechsel nicht mehr.
- „Eigenes Bild“ und „Favoriten“ im Archiv zeigen die Wahl. Ein gesetzter Filter im Archiv ist warm umrandet.
- Knöpfe sind überall eine gleichmäßige Pille, auch ohne WebGL. Kein doppelter Rand, ein Druckbild.
- Der Hauptknopf ist klares Glas mit Bernsteinlicht statt deckendem Orange. Löschen und Fehldruck sind rotes Glas. „Abbrechen“ ist überall der leise Knopf, am Handy nicht mehr bloßer Text.
- Gesperrte Knöpfe antworten nicht mehr auf Zeiger und Druck. Der Zeiger wäscht die Schrift nicht mehr aus.
- Die Blase wandert nur auf freiem Weg, sonst schrumpft die alte und die neue quillt auf. Nach schnellem Tippen springt sie nicht mehr. Sie liegt unter der Schrift.
- Reihen bleiben beim Wechsel stehen: Geräteformular und Projektbogen am Handy, Bilder-Kasten im Projekt, Filter unter der Rollenliste. Die Jahreszeiten stehen am Handy in einer Zeile („Auto“ statt „Automatisch“).
- Schlussprüfung (unabhängige Prüfer für Reiter, Knöpfe, Bewegung, Code, Kontrast): Das Gewählte im Becken ist wieder weiß, Anzeige-Schilder am Desktop sind wirklich flach, einzelne Pillen-Knöpfe sind auch in Kästen Glas. Unter dem Zeiger bleibt die Schrift lesbar, die Pfeile neben der Insel werden nicht mehr blass, der leise Textknopf sinkt beim Drücken. Mit „Bewegung reduziert“ blenden die Knöpfe am Desktop nicht mehr. Die anderen Welten im Dock sind heller beschriftet. Am Handy: Reiter in Bögen 34 px hoch, ein Maß im Fuß eines Bogens, Format und Priorität untereinander. Nach dem Bericht zur Bewegung: Lose Marken (Tags im Archiv) fließen nicht mehr, jede hat ihre eigene Blase. Schnelles Tippen über zwei Zeilen lässt die Blase dort schrumpfen, wo sie gerade ist. Die Reiter im Kasten „Eingang“ hüpfen nicht mehr um 3 px (die oberen Kästen einer vollen Spalte geben nicht mehr nach und lassen sich nicht mehr um 2 bis 4 px rollen). Der Fokusrand der Tags im Archiv wird nicht mehr abgeschnitten. Mit „Bewegung reduziert“ stehen am Desktop auch die Wolkenschleier still.

## Umgesetzt am 11./12. 12.
- Der Spruch des Tages ist ein kleines Blatt: großes Anführungszeichen in Bernstein, die Zeile in der Schreibschrift, leise Unterzeile „Spruch des Tages“ (Desktop-Feld und Tageskarte am Handy).
- Knöpfe am Desktop haben Mindestgrößen (28 bis 30 px statt 20 bis 26 px). Die Regeln stehen im Stylesheet der App (`/* ---- Größere Knöpfe am Desktop ---- */`), nicht im Look.
- Status-Schilder, die nur anzeigen, sind flache Etiketten mit farbigem Punkt (kein goldener Rand mehr).
- Kopfzeile: Uhr, Datum und Wetter stehen in einer Marke. In „Heute“ ohne Uhr (die Insel zeigt sie), in „Wetter“ ohne Wetter.
- 3D-Druck: Die Statistik ist eingeklappt, solange ein Druck gezeigt wird. Die Pfeile der Warteschlange stehen nebeneinander.
- Wichtige Zahlen größer: Prozent des laufenden Drucks in „Heute“, Werte-Kacheln des Druckers.
- Blätter und Blüten: 8 statt 26, kleiner, langsamer, blasser.
- Handy: Leiste 56 statt 62 px hoch. „Mehr“ beginnt mit vier Kacheln (Material, Archiv, Geräte, Einstellungen).

## Umgesetzt am 12. 12. (Reste aus dem Design-Check)
- Geöffnetes Projekt am Desktop: Offen bleiben Meilensteine, Material, Drucke, Aufgaben und Bilder. Versionen, Dateien, Werkzeuge und Historie sind eine Kopfzeile mit Zahl und klappen auf (Knopf mit `aria-expanded`, gemerkt für die Sitzung, `sessionStorage`). Die Seitenspalten stehen auf der unteren Reihe und wachsen nach oben. Gemessen bei 1920×1080 und 2000×993, zu und alle offen: kein Kasten über der Insel, keiner über einem anderen, nichts rollt.
- Handy, „Drucker live“ unter „Mehr“: je Drucker zuerst Zustand und Zeit, darunter die Zeile „Werte und Rollen“ mit Kurzfassung (Düse, Bett, Kammer, Zahl der Rollen). Ein Tipp zeigt die Werte-Kacheln und die Rollen. Zwischen zwei Druckern eine Linie und mehr Abstand.
- Tastatur-Rand: Die helle Linie sitzt auf einem dunklen Grund, der 1,5 px über sie hinausreicht (`--wa-focus-sitz`, Schluss von `kern.css`). Nur Farbe und Schatten. Solange der Rand da ist, weicht der eigene Schatten des Elements; Glasknöpfe behalten ihren Rand.
- Gesperrte Knöpfe sind matt: keine Lichtkante, kein Schatten, gestrichelte Linie, blasse Schrift. Der leise Knopf behält den feinen geschlossenen Rand und weiße Schrift.
- Kontrast kleiner Schrift auf Glas, mittags über dem Wolkenmeer (bis 13,5 px, Schrift ohne Schatten gerechnet, ganzes Bild fotografiert und ausgeschnitten): Desktop 1920×1080 im Mittel 7,4 bis 8,4 zu 1, tiefster Wert 4,5 („(niedrig)“ im 3D-Druck). Handy im Mittel 6,8 bis 13,5 zu 1, tiefster Wert 4,8. Nichts unter 4. Die Tönung blieb, wie sie war.
- Für den Hauptchat: `scripts/verify.mjs` Zeile 213 muss den Kasten „Werkzeuge“ erst aufklappen (Klick auf `.falt__kopf`).

## Offen (stört ihn)
- Knöpfe: zu viele Arten (etwa 20 anklickbare Formen), am Desktop zu klein (viele unter 26 px). Die gewählte Blase und ein Glasknopf sehen sich in Lesegröße ähnlich.
- Knöpfe, aus der Schlussprüfung offen gelassen: Goldgeränderte Status-Schilder („Standard“, „überfällig“, „Beste Stunden“) wirken wie Wahlmöglichkeiten. Der Statusfilter der Projekte steht am Desktop in zwei Zeilen (drei und zwei). Im Projektformular steht die neu gewählte Kachel (Projektart, Projektwelt) etwa 0,2 s ohne Grund da, bis die Blase ankommt (älter als der Umbau). Die Blase ändert ihre Form sichtbar, wenn zwei Marken sehr verschieden breit sind. Der Fokusrand ist in den verkleinerten Welten am Desktop nur 1 Bildpunkt dick. In der Innenwelt lassen sich zwei Kästen noch um 1 px rollen.
- Formular rechts: große leere Fläche. Eingabefelder zu dunkel.
- 3D-Druck überladen. Kästen unten abgeschnitten.
- Heute: Wichtiges (laufender Druck, nächste Aufgabe) sticht nicht heraus. Leere Fläche in Kästen.
- Wichtige Zahlen (Prozent, Restzeit, Temperatur) zu klein.
- Kopfzeile zu voll. Uhrzeit, Datum und Wetter stehen doppelt.
- Handy: Karten wie Blasen (sehr runde Ecken), Leiste unten zu hoch, Projektliste: Inselbildchen sehen gleich aus, „Mehr“ ist ein Sammelbecken.
- Nachts ist das Bild noch zu dunkel. Die fliegenden Blätter lenken ab.
- „Ich finde Dinge nicht dort, wo ich sie erwarte“: noch nachfragen, was genau.
- Der Spruch soll bleiben und schöner werden (ihm wichtig).
- Neue Hauptinseln: Prompts in `docs/archiv/Prompts-Hauptinseln-2026-12.md`.

## Passt so (nicht anfassen)
Die Karte links oben am Start, der Spruch, die Zahl der Kästen und ihr Raster auf „Heute“, die Schriftgröße in den Kästen, die kleinen Nachbar-Inseln, die Pfeil-Knöpfe in den Kastenecken, die Werte-Kacheln, der Farbwechsel der Kästen mit der Tageszeit, die Zustandsfarben, die drei Schriften samt Schreibschrift und Großbuchstaben, die Suche in der Mitte, die Leiste unten am Desktop mit dem Wassertropfen, die Länge der Handy-Karten, der Unterschied zwischen Handy und Desktop, der orange markierte Reiter, die Bewegung insgesamt. Es wirkt für ihn nicht wie ein Spiel.
