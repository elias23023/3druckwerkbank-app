> Geschichte, gilt nicht mehr. Heutige Regeln: `CLAUDE.md` und `docs/regeln/`.

# Prompt: Heute-Insel mit Holzgestell für den Ring

Ziel: dieselbe Heute-Insel wie bisher („Schwebende Insel mit Eiche und Werkstatt“), aber auf dem Steinsockel steht ein niedriges Holzgestell, auf dem die App später den Ring zeichnet. Der Ring selbst darf **nicht** im Bild sein.

## Prompt (zum Kopieren)

```
Dieselbe schwebende Felsinsel wie im angehängten Bild, exakt gleiche Kamera, gleicher Bildausschnitt, gleiches warmes Nachmittagslicht von rechts oben, gleicher Stil (malerisch-realistischer 3D-Look, klare Kanten): große knorrige Eiche links, Holzwerkstatt mit Glasfront rechts, Bank, Holztisch mit Hocker, Laterne, Lupinen und Farne, Steinterrasse mit rundem Steinsockel in der Mitte.

Neu: Auf dem runden Steinsockel steht ein niedriges Gestell aus heller Eiche, wie ein kleiner Zimmermannsbock: unten eine flache Schwelle, die genau auf dem Sockel aufliegt, darauf zwei leicht nach außen geneigte Pfosten, ein waagrechter Querriegel zwischen den Pfosten, oben ein waagrechter Tragbalken mit einer flachen, runden Mulde in der Mitte, in die ein großer Ring gestellt werden könnte. Sichtbare Holzmaserung, leicht abgerundete Kanten, kleine Messingbolzen an den Verbindungen. Das Gestell ist etwa so hoch wie der Sockel selbst und etwas breiter als der Sockel. Es steht frontal zum Betrachter.

Kein Ring, kein Kreis, keine Uhr, kein Glas auf dem Gestell. Über dem Tragbalken bleibt der Himmel frei. Keine Schrift, keine Menschen.

Freigestellt auf transparentem Hintergrund (oder reinem Weiß), 1536 × 1024, die Insel füllt etwa 85 % der Bildbreite, Baumkrone und Schornstein vollständig im Bild mit Abstand zum Rand.
```

## Hinweise für die Erzeugung
- Das aktuelle Inselbild (`assets-src/insel-heute.png`) als Referenz anhängen, damit Kamera und Stil gleich bleiben.
- Wenn das Werkzeug „Bild bearbeiten“ oder „Inpainting“ kann: nur den Bereich über dem Steinsockel maskieren und dort das Gestell einfügen. Dann bleibt der Rest pixelgleich.
- Nach dem Einbau zeichnet die App nur noch den Ring; die Position des Tragbalkens messe ich im neuen Bild aus und setze den Ring exakt darauf.
