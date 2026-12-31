# Unterchats: ein Chat je Bereich

Ein Unterchat bekommt einen Bereich, einen Branch und die Dateien, die er ändern darf. Einspielen und Zusammenführen macht nur der Hauptchat. Vor der Arbeit `CLAUDE.md` lesen und dort in der Tabelle nachsehen, welche Regeln zum Bereich gehören.

| Bereich | Branch | Dateien | Regeln |
|---|---|---|---|
| Start und Tageskarte | `welt/start` | `src/worlds/Start.tsx`, `src/ui/Tageskarte.tsx`, `src/mobile/MStart.tsx`, `src/styles/runde/start.css`, `tageskarte.css` | `welten.md` |
| Heute | `welt/heute` | `src/worlds/Heute.tsx`, `src/ui/Tagesband.tsx`, `src/mobile/MHeute.tsx`, `src/lib/heuteplan.ts`, `tagesband.ts`, `src/styles/runde/heute.css` | `welten.md` |
| Projekte und geöffnetes Projekt | `welt/projekte` | `src/worlds/Projekte.tsx`, `ProjektInnen.tsx`, `src/ui/Projekt*.tsx`, `src/forms/Projekt*.tsx`, `src/mobile/MProjekt*.tsx`, `src/lib/projekt*.ts`, `src/styles/runde/projekt*.css` | `welten.md`, `oberflaeche.md` |
| 3D-Druck und Druck-Bögen | `welt/druck` | `src/worlds/Druck.tsx`, `src/ui/Druck*.tsx`, `src/forms/DruckSheet.tsx`, `NeuerDruckSheet.tsx`, `Geraet*.tsx`, `src/mobile/MDruck.tsx`, `src/lib/druck*.ts` | `welten.md`, `druckmodell.md`, `abgleich.md` |
| Material und Rollen | `welt/material` | `src/worlds/Material.tsx`, `src/ui/Regal.tsx`, `Fachwahl.tsx`, `src/forms/SpuleForm.tsx`, `src/mobile/MMaterial.tsx`, `src/lib/rollen*.ts`, `regal.ts`, `bedarf.ts` | `welten.md`, `bambu.md` |
| Wetter | `welt/wetter` | `src/worlds/Wetter.tsx`, `src/ui/WetterDiagramme.tsx`, `src/mobile/MWetter.tsx`, `src/lib/weather.ts`, `wetterlage.ts`, `werkstattwetter.ts` | `welten.md` |
| Archiv, Jahrbuch, Album | `welt/archiv` | `src/worlds/Archiv.tsx`, `src/ui/Werkschau.tsx`, `Jahrbuch.tsx`, `Jahresbild.tsx`, `src/forms/BerichtSheet.tsx`, `src/mobile/MArchiv.tsx` | `welten.md` |
| Handy-Hülle | `welt/handy` | `src/mobile/Mobile.tsx`, `Karte.tsx`, `NeuBogen.tsx`, `Szene.tsx`, `src/lib/handy.ts`, `src/styles/runde/handy.css` | `oberflaeche.md` |
| Look | `welt/look` | `docs/wasser-look/vorlage/*`, dann `uebernehmen.mjs` | `look.md` |
| Szene und Bilder | `welt/szene` | `src/scene/*`, `assets-src/`, `public/img/`, Bildwerkzeuge in `scripts/` | `bilder.md` |
| Server und Zugang | `welt/server` | `server/*`, `src/lib/cloud.ts` | `server.md`, `zugang.md` |

Beim Hauptchat bleiben: Kopfzeile, Suche, Hinweise, Einstellungen, `src/store.ts`, `src/types.ts`, der Abgleich, `src/styles/global.css`. Braucht ein Unterchat dort etwas, macht er die Änderung klein und nennt sie am Ende.

## Ablauf in einem Unterchat
1. Vom Arbeitsbranch, den der Hauptchat nennt: `git checkout -b welt/<name>`, `npm ci`, `npm run build`.
2. Ändern. Rechnungen als reine Funktion nach `src/lib` mit Test.
3. Prüfen: `npm test`, `npm run build`, die passenden Zeilen in `docs/regeln/pruefen.md`. Ansehen bei 1920×1080, 2000×993 und 390×844, hell und dunkel.
4. Committen, `git push -u origin welt/<name>`.
5. Dem Eigentümer die Bilder zeigen, neue Regeln und offene Punkte nennen und sagen: „Branch `welt/<name>` ist bereit zum Zusammenführen im Hauptchat.“ Nicht einspielen.

## Ablauf im Hauptchat
Branch holen und ansehen, in den Arbeitsbranch zusammenführen, voller Prüflauf, neue Regeln in ihre Datei unter `docs/regeln/`, auf der Baustelle einspielen (`docs/regeln/server.md`), Abschnitt „Stand“ in `CLAUDE.md` und die Mindmap nachziehen. Die Hauptseite nur auf das Wort des Eigentümers.

## Bildstil (für Prompts)
Die App zeigt fotografische Felsinseln in den Alpen, hoch über einem Wolkenmeer. Oben Bergwiese, Latschen, Moos und eine kleine Hütte oder Werkstatt aus Lärche, Schindeln und Kalkstein, unten rauer Fels mit Gras, bei manchen ein Wasserfall. Helles, weiches Tageslicht, natürliche Farben, echte Materialien mit Gebrauchsspuren. Nachts dieselbe Insel mit warmen Laternen, hell genug zum Arbeiten, ohne Blau- oder Lilastich.
- Keine Kreuze, keine Schrift, keine Menschen. Die gerahmte Glastafel im Fels bleibt leer, den Namen schreibt die App.
- Die Insel steht frei auf reinem Weiß, mit Rand ringsum, nichts angeschnitten.
- Vorlage ist immer das heutige Bild derselben Insel: „jedes Teil bleibt an seinem Platz“. Sonst sitzen Schild, Uhr und Rauch falsch.
- Das Nachtbild entsteht aus dem Tagbild, gleicher Ausschnitt.
- Landschaft: dasselbe Foto, derselbe Ort, nur Licht oder Jahreszeit wechseln.
- Fertige englische Texte je Motiv: `scripts/bildwelt/katalog.mjs`. Schritte und Dateinamen: `docs/regeln/bilder.md`.
- Bilder gibt es nur auf Wunsch des Eigentümers, mit den Kosten vorher genannt.
