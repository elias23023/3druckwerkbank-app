# Bilder: Inseln, Landschaften, Handy-Hintergründe, Filme

Lies das, bevor du `assets-src/**`, `public/img/**`, `public/icons/**`, `src/scene/Island.tsx`, `src/scene/looks.ts`, `src/mobile/Szene.tsx`, `src/lib/inselbild.ts` oder ein Bildwerkzeug in `scripts/` anfasst.

## Wer Bilder macht
- **Der Eigentümer entscheidet über jedes Bild.** Wir schreiben Prompts. Selbst erzeugen (über sein Higgsfield-Konto) nur auf sein ausdrückliches Wort und mit den Kosten vorher genannt: ein Bild kostet je nach Modell etwa 2 bis 8 Credits, ein Film 15 bis 42.
- Nie aus den 17 Referenz-Mockups ausschneiden.
- **Keine Kreuze** auf Gipfeln, Dächern oder im Hintergrund.
- Bildstil in Worten: `docs/Unterchats.md`, Abschnitt „Bildstil“. Fertige englische Aufträge und die vermessenen Stellen für alle 132 Motive: `scripts/bildwelt/katalog.mjs`.
- Aufträge, Rohbilder und Adressen des Anbieters gehören nicht ins Repo.

## Was es heute gibt
- 6 Hauptinseln und 38 Bibliotheksinseln, jede bei Tag und Nacht. Dazu das Wolkenmeer (4 Jahreszeiten, je 7 Bilder), 8 Handy-Hintergründe bei Tag und Nacht, 9 Himmel-Filme.
- Nachtbilder sind hell beleuchtet und in natürlichen Farben: kein Blau- oder Lilastich, warme Lichter, der Arbeitsplatz ist gut zu sehen (Vorgabe des Eigentümers). Tag- und Nachtbild einer Insel liegen deckungsgleich.
- Kräftigung per Filter: Tagbilder `--kraft`, Nachtbilder `.island__img--nacht` (`src/styles/global.css`). Am Tag sind Inseln und Landschaft heller und farbiger als ihre Dateien (`--kraft` der neuen Inseln, `.land img`; am Handy `--insel-kraft` und `.m-bg img` in `src/mobile/mobile.css`). Der Filter sitzt auf dem Bild, nie auf `.stage`. Unter der tiefen Sonne (abends, bei Sonnenaufgang) sind die Inseln etwas wärmer (`sepia` in `--kraft` und `--insel-kraft`). Die Nacht bleibt, wie sie ist. Der Winter nimmt keine Farbe weg. Nachts blendet `src/scene/nacht.ts` um (Looks `blau` und `nacht`).
- Die Bilder des Alpensees bleiben im Repo und unter `/img` (`LANDSCHAFT` in `src/scene/looks.ts` schaltet um; Eingang: `scripts/prepare-alpensee.mjs`).
- Einige Bilder zeigt die App heute nicht mehr (Ideeninsel, Tageslicht, Sonnenuhr samt Quellen). Vor dem Löschen im Code suchen und den Eigentümer fragen.

## Die eine Regel nach jedem neuen Bild
- **Gleicher Name, neuer Inhalt unter `/img`: `ASSET_VERSION` erhöhen** (`src/scene/Island.tsx`), sonst zeigt das CDN das alte Bild. Der Bildspeicher der installierten App hängt auch daran. Bilder, die ein Stylesheet nennt, tragen dort dieselbe Version (`bildversion-test`).
- Danach: `node scripts/inselbild-test.mjs`, `node scripts/bildwelt/katalog-test.mjs`, `npm run build` (prüft mit `check-hintergruende.mjs`, dass jeder Himmel in jeder Jahreszeit sein Bild hat), Bilder auf hellem und dunklem Grund ansehen.

## Neue Insel
1. Bild auf Weiß oder Grau, mit Rand ringsum. Freistellen:
   - auf Weiß: `node scripts/cutout-islands.mjs <ordner>` (Wasserfall bis zum Bildrand: `--waterfall`; eckige Kerben im Schaum: zusätzlich `--mist`), dann `node scripts/cutout-holes.mjs --umfeld assets-src/insel-<name>.png` **zweimal**;
   - auf grauem Verlauf: `node scripts/cutout-grau.cjs <bild> <aus> 14`, dann `node scripts/trim-insel.cjs <aus> <trim>`;
   - schon durchsichtig, aber mit Schleier: `node scripts/cutout-alpha.mjs <ordner>`;
   - heller Grund scheint durch Laub: `node scripts/cutout-glow.mjs assets-src/insel-<name>.png` mit Kästen in `scripts/cutout-glow.json`, in denen kein echtes Weiß liegt.
2. `node scripts/optimize-island.mjs --quelle 2048 --webp <name>` schreibt 256, 640, 1254 und 2048 und druckt die Maße. Hauptinseln brauchen bei Tag und Nacht zusätzlich `--nur 840,420`.
3. Eintragen: Id in `src/types.ts`, Maße in `ISLAND_META` (`src/scene/Island.tsx`), Eintrag in `LIB` (`src/forms/ProjektForm.tsx`). Gibt es `-2048.webp` für den Tag: Name in `MIT_2048` (`src/lib/inselbild.ts`).
4. Nachtbild: `node scripts/island-nacht.mjs vorlage <ordner> <name>` legt die Insel mit Rand in einen Rahmen (`--rand`, `--format`), nach dem Umleuchten `… einbauen …`. Heller Saum an Gräsern: `node scripts/nacht-saum.mjs <name>` (Kästen `KEEP` und `FREI` in der Datei gelten je Bild). Ohne Nachtbild: Name in `OHNE_NACHT`, die Insel wird nachts nur abgedunkelt.
5. `ASSET_VERSION` erhöhen.
- Viele Bilder auf einmal ansehen: `node scripts/contact-sheet.mjs <ordner> <ausgabe>`.
- `scripts/cutout-holes-keep.json` ist leer. Schutzkästen gelten nur für das Bild, für das sie gemessen sind.

## Was an einem Inselbild vermessen ist
Ein neues Bild derselben Insel verlangt neues Messen, sonst sitzt die App daneben:
- **Namenstafel:** `SCHILD_BOX` (`src/scene/Island.tsx`). Den Namen schreibt die App auf das Glas, auf allen gleich groß. Wird die Tafel zu klein, übernimmt das gezeichnete Holzschild.
- **Uhr der Heute-Insel:** `UHR_BOX`. Das Zifferblatt legt die App darüber (`src/ui/Inseluhr.tsx`), leicht elliptisch wie im Bild.
- **Schornstein der Druck-Insel:** `LUFT_BOX` (`src/scene/Lebenszeichen.tsx`). Das Licht am Tag ist das Nachtbild mit `lighten`: Beide müssen genau passen.
- **Bildfläche** bei `rahmen` und `staffelei`: `FRAME_BOX`.

## Welche Datei geladen wird
- Allein `src/lib/inselbild.ts` entscheidet nach Gerätepixeln, es gibt kein `srcset`. `decoding="sync"` ist Absicht. Bis die große Datei da ist, steht die mit 256 px.

## Landschaften (Desktop)
- Quelle `assets-src/landschaft-wolken-<jahreszeit>-<daemmerung|morgen|mittag|abend|blau|nacht|regen>.jpg` (3840 px) → `node scripts/optimize-landscapes.mjs wolken-<jahreszeit>` (AVIF und WebP in 1280, 1672, 2560, 3840).
- Danach `node scripts/optimize-sonnenpfad.mjs` (Streifen hinter dem Sonnenweg der Tageskarte), dann `ASSET_VERSION`.
- Zuordnung Himmel → Bild: `LOOK_PHASE` in `src/scene/looks.ts`.
- **`scripts/grade-regen.mjs` nicht laufen lassen:** Es überschreibt die echten Regenbilder.
- Eine neue Tageszeit desselben Orts entsteht aus dem Bild daneben als Vorlage („same photograph, same place“).

## Handy-Hintergründe
- Quelle `assets-src/szenen/seite-<start|heute|projekte|innen|druck|material|wetter|archiv>[-nacht].jpg`, hochkant. `innen` ist das geöffnete Projekt. → `node scripts/optimize-scenes.mjs` (1290, 830, 540).
- Das Motiv liegt oben (`--m-bg-pos: 50% 0%`). `src/mobile/Szene.tsx` blendet beim Seitenwechsel weich über und lädt die anderen Reiter vor. In der Dämmerung liegt ein halber, nachts ein ganzer Schleier darüber (`--wa-night-*`, Vorlage `mobil.css`).

## Himmel-Filme der Tageskarte
- Quelle `assets-src/wetter/himmel-<lage>.mp4` (4:3, etwa 6 s, Motiv oben rechts) → `node scripts/optimize-himmel.mjs` (480 px, nahtlos, mit Standbild). Lagen: `HIMMEL` in `src/ui/Tageskarte.tsx`. Fehlt ein Film, zeichnet `src/ui/WetterBild.tsx`.

## App-Symbol
- Quelle `assets-src/app-symbol.png` → `node scripts/optimize-appicon.mjs` → `public/icons/`.
- Das CDN rechnet `.jpg` und `.png` um, `.webp` und `.avif` nicht. Bilder, deren Größe im Manifest steht, höchstens 1600 px breit liefern.
- Die Symbole sind PNG mit Palette, die zwei Vorschaubilder JPEG mit Güte 80; `optimize-appicon.mjs` schreibt beides so.

## Werkzeuge der letzten Bildserie (`scripts/bildwelt/`)
- `freistellen.mjs` und `inseln.mjs` passen nur zu dieser Serie. `einsetzen.mjs` läuft nur auf dem Branch `baustelle` und braucht die Originale in `../bildstudio`, die nicht im Repo liegen.
- Bewährt: `nano_banana_pro` in 4K für „nur Licht oder Jahreszeit wechseln“, `gpt_image_2_6` in 4K für ein neues Motiv nach Vorlage. Vorlagen holt Higgsfield am einfachsten über die öffentliche Rohadresse eines Hilfsbranchs (`media_import_url`); den Branch danach löschen lassen.
- Die Platte einer Cloud-Sitzung läuft bei Bildläufen voll: Zwischendateien im Scratchpad löschen.
