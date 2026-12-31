# Design weiterentwickeln: Entwürfe vom 13. Dezember 2026

Wunsch des Nutzers: „Bitte versuche auch eine kreative Weiterentwicklung des Designs zu finden. Ich will es nicht nur
verbessern, sondern auch weiterentwickeln.“

Zwei Entwerfer haben je vier Konzepte ausgearbeitet und als Prototyp auf der laufenden App gezeigt (eingespieltes CSS
und Skript, nichts am Code geändert). Die Bilder liegen in `docs/design-weiter-2026-12/`, die Prototyp-Dateien in
`docs/design-weiter-2026-12/prototyp/`, die vollen Texte des ersten Entwerfers in `prototyp/welt/konzepte.json`.
Als dieses Blatt entstand, war davon nichts gebaut. Inzwischen gebaut: Richtung A (Lebenszeichen, Licht, Tagwerk) und „Messing misst“ (B1).

**Grenzen dieser Runde** (Verbrauchsgrenze): Drei weitere Blickwinkel sind nicht gelaufen (Raum und Bewegung, Daten als
Bild, das Handy als eigenes Erlebnis). Eine Jury gab es nicht, die Auswahl unten stammt vom Hauptchat. Der zweite
Entwerfer wurde vor seinem Bericht gestoppt: Seine Bilder und Prototypen sind fertig, die Beschreibung hier stammt aus
seinen Dateien. Alle Bilder kommen aus Chromium ohne Kopf, nichts ist am echten Gerät geprüft.

## Der Grundgedanke: ein Kanon der Stoffe

Bild: `00-kanon-der-stoffe.jpg`

Heute gibt es Wasser, Glas, den Messingring der Uhr, Holzschilder und Bernsteinlicht als einzelne Erfindungen. Der
Kanon macht daraus eine Sprache. Jeder Stoff hat eine Aufgabe:

| Stoff | Aufgabe | Heute schon | Neu |
|---|---|---|---|
| Holz | zeigt den Weg | Schilder am Inselfuß | |
| Opalglas | trägt Namen | Tafel im Fels der Hauptinseln | das Schild jedes Projekts |
| Messing | misst | Uhr im Giebel | Druckuhr, Thermometer, Hygrometer |
| Klares Glas | wird gedrückt | jeder Knopf | |
| Getöntes Glas | wird gelesen | jedes Feld | mit einer Sonnenseite |
| Wasser | wählt | Blase der Reiter und der Leiste | |
| Bernsteinlicht | heißt „jetzt“ | der Hauptknopf | das Licht in der Werkstatt |

## Die acht Konzepte

### Richtung A: Die Werkstatt zeigt, was läuft

- **A1 Wo gearbeitet wird, brennt Licht.** Bild: `a1-licht-wo-gearbeitet-wird.jpg`. Läuft ein Druck, leuchten am Tag
  die Fenster und Laternen der Druck-Insel. Läuft der Trockner, leuchtet die Material-Insel. Der Kniff: Das eigene
  Nachtbild der Insel liegt über dem Tagbild, und nur das Hellere zeigt sich. Braucht kein neues Bild.
- **A2 Lebenszeichen.** Bilder: `a2-lebenszeichen-start-tag.jpg`, `-start-nacht.jpg`, `-druck.jpg`. Unter dem
  Namensglas hängt ein kleines Holzschild mit einem Satz („46 %, noch 1 h 40“, „ABS Grau fast leer“), aber nur, wenn
  etwas läuft oder die Insel etwas braucht, und höchstens an zwei Inseln zugleich. Dazu warme Luft über dem Drucker.
  Später: Im Fenster der Druck-Insel wächst das Werkstück in der Farbe der Rolle (dafür ein neues Bild mit leerem
  Drucker).
- **A3 Tagwerk.** Bilder: `a3-tagwerk-abend.jpg`, `a3-tagwerk-augenblicke.jpg`. In der blauen Stunde wird aus dem
  Spruch des Tages das Tagwerk: „Ein Druck fertig, einer läuft noch bis 18:52.“ in derselben Handschrift, darunter
  Gramm, Druckzeit, erledigte Aufgaben. Am Morgen steht wieder der Spruch. Die Laternen gehen Insel für Insel an
  statt alle zugleich. Dieselbe Sprache für seltene Augenblicke (Projekt abgeschlossen, hundertster Druck).
- **A4 Böen.** Bilder: `a4-boeen-wetter.jpg`, `a4-boeen-ablauf.jpg`. Die Szene schläft mit dem Wasser. Was sie wach
  bewegt, ist der echte Wind am Ort: Der Windsack der Wetter-Insel hängt, steht oder flattert. Mit einer Böe geht ein
  Windstoß durch die Welt, Blätter und Schneestaub fliegen nur dann. Der erste Schritt behebt zugleich einen Fund der
  Durchsicht (D1, D7: die Szene zeichnet heute dauernd 60 Bilder je Sekunde).

### Richtung B: Eine Sprache der Stoffe

- **B1 Messing misst.** Bilder: `b1-messing-misst-druck.jpg`, `b1-messing-misst-handy.jpg`. Der Fortschritt des
  Drucks wird eine Messinguhr wie die Uhr im Giebel. Düse, Bett und Kammer bekommen kleine Zeigerinstrumente, das AMS
  ein Hygrometer mit dem Wort „trocken“. Die Kacheln behalten ihre Größe.
- **B2 Namen auf Opalglas.** Bild: `b2-opalglas-schild.jpg`. Das Schild eines Projekts wird warmes Opalglas im
  Lärchenrahmen, dieselbe Tafel wie im Fels der Hauptinseln. Nachts beleuchtet es eine kleine Lampe. Die Titel der
  Felder wirken ins getönte Glas geätzt.
- **B3 Das Licht hat eine Richtung.** Bild: `b3-licht-mit-richtung.jpg`. Die Kante eines Felds, die zur Sonne zeigt,
  ist hell, die ferne Kante glimmt. Die Seite folgt der echten Tageszeit. Die Wirkung ist leise.

### Richtung C: Projekte wachsen sichtbar

- **C1 Schicht für Schicht.** Bilder: `c1-schicht-fuer-schicht-projekte.jpg`, `-handy.jpg`, `-innen.jpg`. Jede
  Projekt-Insel ist so weit „gedruckt“, wie das Projekt ist. Unten steht das Foto, darüber ein Rohdruck mit feinen
  Schichtlinien in der Farbe der Rolle, dazwischen eine Linie aus Bernsteinlicht. Mit jedem Meilenstein steigt die
  Linie. Bei 100 Prozent ist die Insel ganz. Braucht kein neues Bild (dasselbe Inselbild zweimal, geteilt mit
  `clip-path`, ein SVG-Filter je Farbe).

## Einschätzung des Hauptchats

1. **Zuerst Richtung A.** Sie bringt am meisten für den geringsten Aufwand und braucht für den Anfang kein neues
   Bild. Schritt für einen Tag: die Szene schläft mit dem Wasser (A4, Schritt 1), die Druck-Insel leuchtet bei
   laufendem Druck (A1), die Nachbarinseln sagen ihren Satz auf dem Holzschild (A2, die Eigenschaft `status` der
   `Island` gibt es schon). Danach das Tagwerk (A3), es ist klein und persönlich.
2. **Dann B1.** Mit den Live-Daten der Bambu-Drucker sind die Instrumente jeden Tag nützlich, und sie setzen die Uhr
   im Giebel fort. B2 und B3 sind Geschmack: schön, aber ohne neuen Nutzen. B2 ändert das Projektschild deutlich
   (hell statt dunkel), das sollte der Nutzer am eigenen Bildschirm sehen, bevor er entscheidet.
3. **C1 ist die mutigste Idee** und die, die es nur in dieser App geben kann. Risiko: Ein neues Projekt ist fast
   ganz Rohdruck, und blasse Inseln hat der Nutzer schon einmal als störend empfunden. Vorschlag: zuerst nur in der
   Projektliste am Handy ausprobieren, mit einem Schalter in den Einstellungen.

Alle Konzepte halten die Regel ein, dass in Ruhe nichts zeichnet. Für A2, A4 und C1 hat der Entwerfer das gemessen
(0 gezeichnete Bilder je Sekunde in Ruhe, Software-Grafik).

## Fragen an den Nutzer

- A1, A2: Welche Ereignisse dürfen ein Zeichen tragen (Druck läuft, Ergebnis buchen, Rolle fast leer, Wartung
  überfällig, Trockner fertig)? Schilder immer oder erst beim Zeigen auf die Insel? Warme Luft über dem Dach oder
  nur Licht im Fenster?
- A3: Wendet sich das Blatt mit der blauen Stunde am Ort oder zu einer festen Zeit? Was gehört ins Tagwerk?
- A4: Sollen Blätter, Blüten und Schneestaub nur noch mit einer Böe fliegen? Darf die schlafende Welt alle paar
  Minuten einen Atemzug tun?
- B2: Helles Opalglas für das Projektschild, ja oder nein?
- C1: Rohdruck in der Farbe der Rolle oder immer im selben hellen Sandton? Überall oder zuerst nur am Handy?

## Noch nicht erkundet

- **Raum und Bewegung:** der Weg zwischen den Welten (Flug über die Wolken, Kamerafahrt), eine Karte des Archipels
  als Navigation, woher ein Bogen kommt und wohin er geht.
- **Daten als Bild:** die Rollen als Wand in ihren echten Farben, der Tag als Weg, die Warteschlange als etwas, das
  sich füllt und leert, das Wetter als Antwort auf Werkstattfragen (drucken, trocknen, draußen lackieren).
- **Das Handy als eigenes Erlebnis:** ein laufender Druck als Kapsel, die auf jeder Seite sichtbar bleibt, der Daumen
  im unteren Drittel, der Blick im Vorbeigehen am Drucker.
- **Erste Schritte als Teil der Welt:** vier Wegweiser auf der Start-Insel statt einer Karte (passt zu C2 in
  `docs/Verbesserungen-2026-12.md`).
