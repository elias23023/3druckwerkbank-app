# Look: Farben, Glas, Knöpfe, Bewegung

Lies das, bevor du `docs/wasser-look/vorlage/**`, `src/wasser/**`, `src/lib/schriftgroesse.ts`, `src/ui/lichtspur.ts`, `src/ui/gehen.ts` oder eine Farbe in `src/styles/**` anfasst.
Bausteine im Einzelnen: `docs/Wasser-Look.md` (lang; Kopf und Abschnitt 4 und 9 genügen meist). Entscheidungen des Eigentümers: `docs/wasser-look/entwurf/entscheidungen.md`, sie gehen allem vor.

## Quelle und Kopie
- **Die Kopien in `src/wasser/` nie von Hand ändern.** Vorlage in `docs/wasser-look/vorlage/` ändern, dann `node scripts/wasser/uebernehmen.mjs`.
- Der Look sind 18 Stylesheets und ein Skript. Liste und Reihenfolge stehen allein in `scripts/wasser/dateien.mjs`; `kontrast.css` ist die letzte. Eine neue Look-Datei: Eintrag dort **und** Import in `src/wasser/wasser.ts` an derselben Stelle.
- Jede Regel des Looks nennt `[data-wasser` oder `data-wa-ton`. `uebernehmen.mjs` lehnt andere ab.
- **Im Stylesheet der App steht nie `[data-wasser`**: Die Prüfwerkzeuge brechen sonst ab, weil der Look nicht zuletzt kommt.
- Ein spät geladenes Skript importiert nie ein Stylesheet: Der Look muss zuletzt stehen.

## Farbe hier, Größe dort
- **Neue Größen stehen nie im Look.** Linien sind innere Schatten. Was Platz braucht, steht in der App: `src/styles/runde/*.css` (je Thema), `src/styles/teile/*.css` (letzte App-Dateien vor dem Look), `src/styles/global.css`. Bei gleichem Gewicht gewinnt der Look.
- Altbestand: Kopfleiste, Namensschild und Knöpfe eines Projekts, Tageskarte und einige Bauteile legt der Look noch selbst aus (`kopfleiste.css`, `werkglas.css`, `kern.css`). Die Liste mit ihren Grenzen steht in `VOM_LOOK` (`scripts/wasser/desktop.mjs`, „Nichts ist verrückt“) und wird nur kürzer. Auch sonst nennt der Look noch einzelne alte Schriftgrößen und Abstände: Bleibt eine Größe in der App ohne Wirkung, im Look nach ihr suchen.
- Farben je Welt und Bauteil stehen in `bogenglas.css` in benannten Blöcken. Zeichen haben Namen: Wetter `--wx-*`, Status `--sym-*`, Himmelsband `--hb-*`. Ein festes Farbliteral an einem Zeichen heißt `var(--sym-…, #alt)`.
- Anzeigen und Tun sind getrennt: Ein Zustand (`span.pill--ok`, `--warn`, `--bad`, `--acc`, `.chip`) ist ein flaches Etikett mit Punkt. Nur Knöpfe sind Pillen.

## Glas
- **Das Glas geht vor.** Eine Fläche ist eine Scheibe: Die Landschaft scheint durch, die Kante fängt Licht. Nie eine Fläche mit Weiß oder Dunkel zudecken, um Kontrast zu holen.
- **Heller Ton: Alle Flächen nehmen einen einzigen Filter** (`--k-filter`, über `--gl-filter`). Er dunkelt nie ab, also kein `brightness` unter 1. Die Füllung ist dünn (`--wg-glas` etwa ein Drittel, nachts knapp die Hälfte); den hellen Grund holt der Filter (`contrast` unter 1 hebt das Dunkle, `brightness` über 1). Werte: Block „glass again“ am Ende von `bogenglas.css`. Kante und Glanz: `--wg-schale` und `--wg-spiegelung` im hellen Block von `weltglas.css`. `helles-glas-test` wacht.
- Das helle Glas ist dünn, also entscheidet das Bild dahinter. Wer `--wg-glas`, `--k-filter` oder ein Bild der Landschaft ändert, misst in jedem Licht: `node scripts/wasser/lesbar-licht.mjs desktop winter,fruehling,sommer,herbst`, dasselbe mit `handy`. Dämmerung und tiefe Sonne haben am Schreibtisch eigene Werte.
- Auch was in oder neben einer Scheibe liegt, ist im hellen Ton am Tag dünnes Glas: Tageskarte, Spruchkarte, Kacheln, Becken der Reiter, Etiketten, Fuß eines Bogens, Kopfleiste, Uhr, Hinweise, am Handy Jetzt-Streifen, Plus und die Kacheln von „Mehr“ (Block „holes in the glass“ am Ende von `bogenglas.css`). Eine neue Fläche bekommt dort ihren Wert, keine eigene weiße Platte. Ein Knopf frei über der Szene nimmt im hellen Ton denselben hellen Filter (`--gk-blur: var(--k-filter)`).
- Kante und Glanz einer Scheibe tragen im hellen Ton das Licht der Stunde: abends warm von links, bei Sonnenaufgang rosig von rechts (Block „the light of the hour“ in `bogenglas.css`). Das ändert nur Farben von `--wg-schale` und `--wg-spiegelung`, nie Füllung oder Filter.
- Wird eine Schrift auf dem hellen Glas zu schwach, wird ihre Farbe dunkler oder der Filter heller, nie die Füllung dichter.
- Dunkler Ton: Die Füllung von Feldern, Karten, Dock und Reiterleiste ist `--wg-nebel` mit `--wg-glas` (oberster Block von `weltglas.css`). Bögen und Suche stehen dichter: `max(.81, --k-feld)` statt `--wg-glas` (`weltglas.css`, Regel an `.glass.sheet` und `.glass.cmd`). Die Füllung folgt nicht der Tageszeit. Den Filter hinter Feldern, Bögen und Suche setzt am Desktop `--gl-filter` mit `--gl-dunkel` (`desktop.css`, Teil 11); hinter Dock und Suchfeld der Kopfleiste und am Handy hinter allen diesen Flächen gilt `--k-filter` (`kristall.css`). `--gl-tint` und `--gl-a` erreichen diese Flächen nicht: Sie tönen nur noch Etiketten und Knöpfe frei über der Szene, dort folgt die Tönung der Tageszeit. Das Namensschild eines Projekts hat eine eigene (`--gl-schild`), weil es den Hintergrund nicht abdunkeln kann.
- Wer eine Tönung ändert, misst danach die kleine Schrift: `WASSER_APP=<build> node scripts/wasser/lesbar.mjs`. Ziel im Mittel 6 zu 1, nichts Sichtbares unter 4,5.
- „Automatisch“ ist nur bei den Looks `blau` und `nacht` dunkel.
- „Mehr Kontrast“ (`data-mehr-kontrast`, Farben `--kn-*`) und „Karten-Kontrast“ behalten eigene Werte: geschlossene Flächen, kein Filter.
- Wer `background-image` eines Feldes überschreibt, nennt Größe und Lage aller Lagen mit, sonst verschwindet der Pfeil der Auswahlfelder.

## Knöpfe
- Knöpfe sind klares Glas in gleichmäßiger Pillenform. Kein Knopf zeigt Wasser, weder am Handy noch am Desktop: Es startet kein WebGL. `ungesehen.mjs` verlangt null Kontexte. Die Prüfwerkzeuge verlangen mit `window.WASSER_ALLE` trotzdem alle Tropfen.
- **Hauptknopf** (`btn--primary`): deckendes Glas in `--wg-aktion` (heller Eiston im dunklen, tiefes Petrol im hellen Ton), eine Tat je Fläche. `btn--danger`: rotes Glas (`--gk-red-*`). `btn--ghost`: das schwächste Glas; „Abbrechen“ in Bögen ist immer `btn btn--ghost`.
- Knöpfe mit Schrift sinken beim Drücken ein, ohne kleiner zu werden. Nur runde Zeichenknöpfe und die Pfeile neben der Insel werden kleiner.
- Die Ecken stehen in `--wa-r-*` und sind überall gleichmäßig; nur die Wasserblase der Reiter hat eine unruhige Form.
- Die Werte `--gk-amber-*` gibt es noch in `kern.css`, bei Hauptknöpfen gewinnt aber `--wg-aktion` aus `werkglas.css`. Kein deckendes Orange.
- Gesperrte Knöpfe sind matt und antworten nicht auf Zeiger und Druck.
- Unter dem Zeiger bleibt der Grund hinter der Schrift gleich (`--gk-fill-hover`).
- Unter der Maus liegt ein weiches Licht: `src/ui/lichtspur.ts` schreibt nur den Ort (`--lx`, `--ly`), die Stärke ist die angemeldete Zahl `--lo`. Ein Regler braucht `style={fuell(wert, min, max)}`, sonst bleibt seine Spur leer.

## Reihen zum Wählen
- **Genau eines gewählt** (`.tabs`, `.seg`, `.pills`): ein Becken, die Blase wandert. **Mehrere oder keines gewählt**: `pills pills--frei`, jede gewählte Marke mit eigener Blase. Viele Reiter: `tabs tabs--raster`. Gewählte Knöpfe tragen `aria-pressed`.
- Ein `button.pill` außerhalb einer Gruppe ist eine Aktion.
- Die Blase wandert nur auf freiem Weg (gleiche Zeile, direkt darüber oder darunter), sonst schrumpft die alte und die neue quillt auf. Zwischen losen Marken wandert nie etwas. Prüfung: `blase.mjs`.
- In einem Becken gilt die leisere Schrift nur mit `:not(.on, .pill--on)`.

## Bewegung und Ruhe
- **In Ruhe zeichnet nichts.** Jede neue Schleife braucht `animation-play-state: var(--wa-lauf, running) !important` und läuft bei `data-motion="reduziert"` nicht. `ruhe-test` liest alle Stylesheets nach dem Schalter; „Bewegung reduziert“ prüft er nicht.
- `data-wa-hinten` am Wurzelelement heißt: Ein Bogen oder die Suche ist offen. Am Handy ruht dahinter alles. Am Desktop ruhen die Felder (`.ui`); die Szene läuft neben dem Bogen weiter, darum hat der Schleier dort keinen Weichzeichner.
- Weiches Verschwinden: Zeilen in Listen bekommen `{...weich(id)}`, leere Texte `leer()` (`src/ui/gehen.ts`). Das hängt an der Reihenfolge, in der React entfernt. Nach einem React-Update zusätzlich `rennen.mjs`, `spaet.mjs` und `sonde.mjs` in `docs/wasser-look/entwurf/gehen/` laufen lassen.
- In `scan()` von `wasser.js` erst schreiben, dann messen.

## Fallen in CSS
- `:is()` wiegt so viel wie sein schwerstes Argument, auch ein `:not(:disabled)` zählt als Klasse. Nach jeder erweiterten Liste nachmessen: das Gewählte, die Schilder, Ruhe, Zeiger, gedrückt.
- Nie `:not()` in `:has()` (`has-regeln-test`).
- Auf der fließenden Seite bilden `.stage` und `.ui` nie einen eigenen Stapel (keine Maske, kein Filter, keine Transformation): Safari schneidet sonst Kopf und Leiste ab.
- In einer skalierten Spalte nie `cqw`, `vw`, `vh`, sondern Prozent mal `--ui-scale`. `--szene-b` und `--szene-h` sind dort die Maße der 16:9-Szene. Safari und Firefox rechnen sonst anders.
- Klassen und Werte am Wurzelelement setzt `src/lib/wurzel.ts` vor dem ersten Bild.

## Schrift
- Kleine Schrift nur über `--g-12` und `--g-13`, **nie eine Zahl unter 12 px**, auch nicht als kleinste Zahl in `min()` (`schriftgroesse-test`).
- Buchstaben in einem Bild sind ausgenommen (`BILD` im Test, `FEST` in `schriftgroesse.ts`). Die Namen auf den Glastafeln am Start begrenzt das Glas: In einem Fenster schmäler als etwa 1350 px liegen sie unter 12 px. `bedienung.mjs` verlangt sie auch dort auf dem Glas.
- „Schrift: Groß“ (`src/lib/schriftgroesse.ts`) schreibt die Schriftregeln zur Laufzeit um. Was zu einem Bild gehört, steht dort in `FEST`. Der Desktop fließt dann. Die Einstellung gilt je Gerät, wie „Mehr Kontrast“.
- Eigene Schriften in `src/styles/schrift.css`: nur woff2, aus dem eigenen Build, kein `preload`. Namen von Welten und Inseln in Fraunces, Text in Inter, Handschrift in Caveat.

## Prüfen
- Nach jeder Änderung an Oberfläche oder Look, nacheinander, immer gegen einen frischen Build: `pruefen.mjs --app`, `desktop.mjs pruefen`, `blase.mjs`, `lesbar.mjs`. Welche Prüfung wofür da ist: `docs/regeln/pruefen.md`.
- Zwei Stände vergleichen: `sollist.mjs`. Bilder vorher und nachher: `glas-bilder.mjs`, `scripts/vergleich.mjs`.
- Kontrast einer einzelnen Stelle: `kontrast.mjs --app`. Ein Foto mit `clip` verliert den Hintergrundfilter und liest den Kontrast zu niedrig: aus dem ganzen Bild ausschneiden.

## Neu (noch einzuordnen)
- Das Skript des Looks kommt nach dem ersten Bild (`wasserskript` in `src/ui/Lazy.tsx`). `window.Wasser` kann fehlen: immer `window.Wasser?.`. Starten nur mit `useWasser('handy')` oder `useWasser('desktop', an)`; was schon beim ersten Bild stimmen muss, gehört in die Stylesheets.
- Die App trägt immer `data-theme="dunkel"`, hell und dunkel macht `data-wa-ton`. Keine Regel für `data-theme="hell"` schreiben.
- Kleine Kacheln in einem Feld nehmen `--wg-platte` (Grund) und `--wg-innen` (Rand) aus dem Look. Nie ein Schleier aus `currentColor`: Im hellen Ton ist er ein grauer Fleck.
- Tag und Nacht in einem Streifen sind überall `--hb-tag` und `--hb-nacht`.
- Kein Glas unter ein Elternteil mit einer Animation, die `opacity` ändert und ihr Ende hält (`both`). Das Glas sieht dann nur dieses Elternteil, und der Hintergrund steht scharf hinter der Schrift. Jede Scheibe steigt für sich.
