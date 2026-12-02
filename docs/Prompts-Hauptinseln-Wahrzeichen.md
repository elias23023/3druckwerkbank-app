# Prompts: Hauptinseln mit Wahrzeichen und Schild (2. 12. 2026)

Wunsch des Nutzers nach dem Design-Check: Die Inseln sind eines der wichtigsten Dinge und noch nicht schön genug. Die sechs Hauptinseln vom 14. 11. folgen alle demselben Muster (Baum, Holzhaus, Teich, Wasserfall), weil die Prompts damals alle die Wetterinsel zum Vorbild nahmen. Neu: je Welt **ein Wahrzeichen**, das die Silhouette bestimmt, **eine eigene Farbe** und vorn ein **leeres Holzschild**, auf das die App den Namen schreibt (kein „Öffnen“-Knopf, die Insel öffnet).

**So erzeugen:** die heutige Insel derselben Welt als Stilreferenz anhängen, Format 1536 × 1024 auf reinem Weiß. Die Tafel muss leer und frontal sein. Danach wie gewohnt: fotografische Fassung und Nachtbild (siehe `CLAUDE.md`, Abschnitt Bilder), freistellen, `optimize-island`, Tafel vermessen und den Namen darauf setzen (Maße je Insel neben `FRAME_BOX` in `src/scene/Island.tsx`), `ASSET_VERSION` erhöhen. Heute: nur das Schild ergänzen (Bild bearbeiten), der Ring bleibt, sonst `.portal` neu vermessen.

## Projekte: Wasserrad

Farbe: Blau. Datei: `insel-projekte.png`.

```
Schwebende Felsinsel, fotorealistisch, im Stil des angehängten Bildes: gleiche Kamera von schräg oben, gleiches warmes Nachmittagslicht von rechts oben, gleiche Felsart mit Moos, Farnen und hängenden Wurzeln an der Unterseite. Nur Stil, Licht und Kamera übernehmen, der Aufbau ist neu. Kräftige, satte Farben, klares Licht, nichts Blasses oder Graues. Wenige große, klare Formen statt vieler kleiner Einzelheiten.

Motiv „Werkstatt am Wasserrad“. Das Wahrzeichen ist ein großes hölzernes Wasserrad, fast so hoch wie das Haus, an der linken Giebelseite einer kleinen Werkstatt aus heller Eiche mit dunklem Blechdach. Das Rad steht frei und gut sichtbar, Wasser läuft glitzernd darüber. Ein Bach treibt es an und fällt danach als Wasserfall über die linke Felskante. Das große Tor der Werkstatt steht offen, innen warmes Licht, eine Werkbank und eine Werkzeugwand. Vor dem Tor ein Zeichentisch mit einem blauen Bauplan. Blau ist die Farbe dieser Insel: blaues Tor, blaue Fensterläden, blaue Lupinen im Gras. Rechts eine junge Buche, Trittsteine, saftiges Gras. Auch stark verkleinert erkennt man sofort das Wasserrad.

Vorn an der Felskante, in der Mitte, steht ein Holzschild: zwei kurze Pfosten aus dunklem Holz, darauf eine breite, helle Holztafel im Querformat, etwa ein Fünftel so breit wie die Insel. Die Tafel zeigt genau frontal zur Kamera, ist glatt und völlig leer. Nichts verdeckt sie.

Freigestellt auf reinem Weiß, 1536 × 1024, die Insel füllt etwa 85 % der Bildbreite, nichts angeschnitten. Keine Schrift und keine Zeichen, auch nicht auf der Tafel. Keine Markenzeichen, keine Menschen.
```

## 3D-Druck: Druckturm

Farbe: Orange. Datei: `insel-druck.png`.

```
Schwebende Felsinsel, fotorealistisch, im Stil des angehängten Bildes: gleiche Kamera von schräg oben, gleiches warmes Nachmittagslicht von rechts oben, gleiche Felsart mit Moos, Farnen und hängenden Wurzeln an der Unterseite. Nur Stil, Licht und Kamera übernehmen, der Aufbau ist neu. Kräftige, satte Farben, klares Licht, nichts Blasses oder Graues. Wenige große, klare Formen statt vieler kleiner Einzelheiten.

Motiv „Druckturm“. Das Wahrzeichen ist ein einziger, übergroßer 3D-Drucker als gläserner Turm in der Mitte der Insel: schwarzer Metallrahmen, Glaswände, ein flaches Kupferdach, deutlich höher als alles andere auf der Insel. Darin entsteht Schicht für Schicht eine große, leuchtend orange Vase, sie glimmt warm. Der Druckkopf sitzt sichtbar darüber. Neben dem Turm ein Ständer mit drei großen Filamentrollen in Orange. Orange ist die Farbe dieser Insel: rechts ein Fächerahorn mit orangerotem Laub, orange Ringelblumen im Gras. Links eine kleine Bank, Trittsteine führen zum Turm. Vorn rechts ein stiller, runder Teich mit Seerosen, kein Wasserfall. Auch stark verkleinert erkennt man sofort den Glasturm mit dem orangen Teil.

Vorn an der Felskante, in der Mitte, steht ein Holzschild: zwei kurze Pfosten aus dunklem Holz, darauf eine breite, helle Holztafel im Querformat, etwa ein Fünftel so breit wie die Insel. Die Tafel zeigt genau frontal zur Kamera, ist glatt und völlig leer. Nichts verdeckt sie.

Freigestellt auf reinem Weiß, 1536 × 1024, die Insel füllt etwa 85 % der Bildbreite, nichts angeschnitten. Keine Schrift und keine Zeichen, auch nicht auf der Tafel. Keine Markenzeichen, keine Menschen.
```

## Material: Rollenturm

Farbe: Regenbogen. Datei: `insel-material.png`.

```
Schwebende Felsinsel, fotorealistisch, im Stil des angehängten Bildes: gleiche Kamera von schräg oben, gleiches warmes Nachmittagslicht von rechts oben, gleiche Felsart mit Moos, Farnen und hängenden Wurzeln an der Unterseite. Nur Stil, Licht und Kamera übernehmen, der Aufbau ist neu. Kräftige, satte Farben, klares Licht, nichts Blasses oder Graues. Wenige große, klare Formen statt vieler kleiner Einzelheiten.

Motiv „Rollenturm“. Das Wahrzeichen ist ein hoher, runder, offener Regalturm aus Eiche mit einem kleinen Spitzdach aus Kupfer, wie ein Karussell. Auf vier Ebenen stehen große Filamentrollen dicht an dicht, nach Farben geordnet wie ein Regenbogen: Rot, Orange, Gelb, Grün, Türkis, Blau, Violett. Die bunten Rollen sind das Auffälligste im ganzen Bild. Neben dem Turm ein kleines Glashaus mit schwarzem Rahmen als Trockenkammer und ein Handwagen mit zwei Rollen. Links eine helle Birke. Ein Bach läuft in drei flachen Steinstufen nach rechts vorn und fällt über die rechte Felskante. Trittsteine, saftiges Gras, wenige Wildblumen. Auch stark verkleinert erkennt man sofort den bunten Turm.

Vorn an der Felskante, in der Mitte, steht ein Holzschild: zwei kurze Pfosten aus dunklem Holz, darauf eine breite, helle Holztafel im Querformat, etwa ein Fünftel so breit wie die Insel. Die Tafel zeigt genau frontal zur Kamera, ist glatt und völlig leer. Nichts verdeckt sie.

Freigestellt auf reinem Weiß, 1536 × 1024, die Insel füllt etwa 85 % der Bildbreite, nichts angeschnitten. Keine Schrift und keine Zeichen, auch nicht auf der Tafel. Keine Markenzeichen, keine Menschen.
```

## Wetter: Wetterwarte

Farbe: Himmelblau und Messing. Datei: `insel-wetter.png`.

```
Schwebende Felsinsel, fotorealistisch, im Stil des angehängten Bildes: gleiche Kamera von schräg oben, gleiches warmes Nachmittagslicht von rechts oben, gleiche Felsart mit Moos, Farnen und hängenden Wurzeln an der Unterseite. Nur Stil, Licht und Kamera übernehmen, der Aufbau ist neu. Kräftige, satte Farben, klares Licht, nichts Blasses oder Graues. Wenige große, klare Formen statt vieler kleiner Einzelheiten.

Motiv „Wetterwarte“. Das Wahrzeichen ist ein runder Steinturm mit einer Kuppel aus Messing und Glas. Daneben steht ein hoher Mast mit Windfahne, Schalenkreuz und einem rot-weiß gestreiften Windsack, der waagrecht im Wind steht. Mast und Kuppel ragen klar über alles andere hinaus und sind vollständig im Bild. Am Fuß des Turms eine weiße Wetterhütte mit Lamellen und zwei kleine Solarmodule. Himmelblau und Messing sind die Farben dieser Insel: blaue Glockenblumen, ein Teich, in dem sich der blaue Himmel spiegelt. Links eine windschiefe Kiefer. Die Insel ist etwas höher und felsiger als sonst, wie ein kleiner Gipfel. Kein Wasserfall. Auch stark verkleinert erkennt man sofort Kuppel, Mast und Windsack.

Vorn an der Felskante, in der Mitte, steht ein Holzschild: zwei kurze Pfosten aus dunklem Holz, darauf eine breite, helle Holztafel im Querformat, etwa ein Fünftel so breit wie die Insel. Die Tafel zeigt genau frontal zur Kamera, ist glatt und völlig leer. Nichts verdeckt sie.

Freigestellt auf reinem Weiß, 1536 × 1024, die Insel füllt etwa 85 % der Bildbreite, nichts angeschnitten. Keine Schrift und keine Zeichen, auch nicht auf der Tafel. Keine Markenzeichen, keine Menschen.
```

## Archiv: Baumbibliothek

Farbe: Tiefgrün und Gold. Datei: `insel-archiv.png`.

```
Schwebende Felsinsel, fotorealistisch, im Stil des angehängten Bildes: gleiche Kamera von schräg oben, gleiches warmes Nachmittagslicht von rechts oben, gleiche Felsart mit Moos, Farnen und hängenden Wurzeln an der Unterseite. Nur Stil, Licht und Kamera übernehmen, der Aufbau ist neu. Kräftige, satte Farben, klares Licht, nichts Blasses oder Graues. Wenige große, klare Formen statt vieler kleiner Einzelheiten.

Motiv „Baumbibliothek“. Das Wahrzeichen ist ein uralter, riesiger Baum mit mächtigem Stamm, dessen Krone fast die ganze Insel überspannt. In den Stamm ist eine kleine Bibliothek gebaut: eine runde Holztür, runde Fenster mit warmem Licht, dahinter Regale mit Büchern, Schachteln und fertigen Modellen. Eine hölzerne Wendeltreppe führt außen um den Stamm zu einer kleinen Plattform in der Krone, dort hängen goldene Laternen. Tiefes Grün und Gold sind die Farben dieser Insel. Vorn ein stiller Teich, Trittsteine, eine Steinbank, Farne. Kein Wasserfall, kein weiteres Gebäude. Auch stark verkleinert erkennt man sofort den großen Baum mit den leuchtenden Fenstern.

Vorn an der Felskante, in der Mitte, steht ein Holzschild: zwei kurze Pfosten aus dunklem Holz, darauf eine breite, helle Holztafel im Querformat, etwa ein Fünftel so breit wie die Insel. Die Tafel zeigt genau frontal zur Kamera, ist glatt und völlig leer. Nichts verdeckt sie.

Freigestellt auf reinem Weiß, 1536 × 1024, die Insel füllt etwa 85 % der Bildbreite, nichts angeschnitten. Keine Schrift und keine Zeichen, auch nicht auf der Tafel. Keine Markenzeichen, keine Menschen.
```

## Heute: Holzring (bleibt)

Farbe: bleibt. Datei: `insel-heute.png`. Als Bearbeitung des heutigen Bildes, nicht neu erzeugen.

```
Dasselbe Bild wie angehängt. Nichts verändern: gleiche Insel, gleicher großer Holzring, gleiche Eiche, gleiche Werkstatt, gleiche Kamera, gleiches Licht, gleicher Bildausschnitt. Das Innere des Rings bleibt leer und weiß.

Einzige Änderung: Vorn an der Felskante, unterhalb der Steinterrasse, steht ein Holzschild: zwei kurze Pfosten aus dunklem Holz, darauf eine breite, helle Holztafel im Querformat, etwa ein Fünftel so breit wie die Insel. Die Tafel zeigt genau frontal zur Kamera, ist glatt und völlig leer. Nichts verdeckt sie.

Freigestellt auf reinem Weiß, 1536 × 1024, die Insel füllt etwa 85 % der Bildbreite, nichts angeschnitten. Keine Schrift und keine Zeichen, auch nicht auf der Tafel. Keine Markenzeichen, keine Menschen.
```

