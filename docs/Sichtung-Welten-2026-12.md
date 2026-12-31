# Sichtung der Welten (30.12.2026)

Neun Kritiker haben in der Nacht auf den 30.12. die Welten selbst angesehen und nachgemessen: Start und Heute, Projekte und Archiv, 3D-Druck und Material, Wetter, die Handy-Hülle, die Bedienung quer durch die App, „Meine Werkstatt“ vom leeren Zustand bis zur ersten Woche, eine Woche Alltag mit Nachrechnen aller Zahlen, und die Technik der Oberfläche. Stand `1e858b8`, lokaler Server, Chromium, Desktop 1920×1080 und 2000×993, Handy 390×844. Zusammen 123 Funde und 27 Ideen.

Die Berichte sind so wiedergegeben, wie die Kritiker sie geschrieben haben (englisch). Bildpfade zeigen in den Arbeitsordner der Sitzung und sind nicht im Repository. Was davon gebaut ist, steht in `docs/regeln/geschichte.md` („Runde 30.12.“); die Marke hinter jedem Fund sagt, in welche Welle er ging: **A** = Welten (Heute, Projekte/Archiv, 3D-Druck, Material, Wetter, Buchhaltung), **B** = Hülle und Fundament (Handy, Suche und Tasten, Größen und Ton, Technik).

Nicht geprüft: echte Geräte, Safari und Firefox, echte Wetterdaten (Open-Meteo war nicht erreichbar, alle Ansichten liefen mit erfundenem Wetter), ein echter Bambu-Drucker. Zeitmessungen stammen von einer Maschine ohne Grafikkarte, auf der mehrere Kritiker gleichzeitig arbeiteten; Zählungen sind genau.


## Start und Heute (Desktop)

Start is in good shape at both desktop sizes: the eye lands on the Heute island and the day card, nothing is cut, the card never shrinks, and contrast is fine everywhere (lowest mean in panels 5.7 to 1; only the small wooden names on Heute sit at 4.0). Heute, where the daily work happens, is the weaker world: eleven glass fields surround the island, the task list gets 131 px and shows 2.5 of six tasks, a tick or a skip cannot be taken back, and many rows that look tappable do nothing. On the owner's screen (2000x993, panel zoom 0.92) 74 of 114 texts on Heute are under 12 px. The default tone "Automatisch" puts dark glass on a scene as bright as noon at dawn, sunrise, after sunset and on every rainy day. Smaller faults: three neighbour islands tucked under fields, islands sliding under dock and status strip with the pointer, the island sign lagging up to 10 s behind a tick, the top bar jumping 42 px between Start and Heute. The three things most worth doing: (1) give the task list room, an order by due time, a way to add and a way back; (2) let the automatic tone follow the brightness of the picture; (3) bring panel text on the owner's screen to 12 px or more. Full report: (Arbeitsordner)/start-heute/bericht.md (pictures in (Arbeitsordner)/start-heute/bilder/). Nothing in the repository was changed.

### SH1 · Task list on Heute shows 2.5 of 6 tasks, the sixth is unreachable, no way to add one

Schwere 3 von 3, Aufwand M, Welle **A**. Ort: Heute, desktop 1920x1080 and 2000x993, Beispiel-Werkstatt, any hour and tone

- Beleg: Body of 'Aufgaben heute' is 131 px (2000x993) / 143 px (1920x1080); its five rows need 245 / 267 px, the third row is cut in half ((Arbeitsordner)/start-heute/bilder/crop-aufgaben-2000.png). The column splits evenly (PanelColumn even, src/worlds/Heute.tsx:60; .panel-col--gleich, src/styles/global.css:682): 'Aktive Drucke' gets the same 181 px for one row and has 28 px empty plus a foot. open.slice(0,5) (Heute.tsx:84): with six open tasks the sixth is in no list here, the counter says 6, there is no 'Alle'. No control adds a task; the empty state says 'Aufgaben legst du im Projekt an'.
- Vorschlag: Prints panel as high as its content (flex 0 0 auto), tasks take the rest (about 250 px = 5 rows at 2000x993). Remove the slice, let the body scroll. Foot of the task panel: a one-line 'Aufgabe hinzufügen' (store addTask, as src/ui/Projektaufgabe.tsx does for a project; task without project) and 'Alle'.
- Dateien: `src/worlds/Heute.tsx`, `src/styles/global.css`, `src/ui/Projektaufgabe.tsx`

### SH2 · Tick and skip on Heute cannot be taken back; 'Überspringen' removes the task for good without a word

Schwere 3 von 3, Aufwand M, Welle **A**. Ort: Heute, desktop, panel 'Aufgaben heute' (same row on the phone, src/mobile/Mobile.tsx:258)

- Beleg: Clicked every control (klick-heute-2000.json in the scratch folder): the check sets done, the row leaves, no hint, no 'Rückgängig'; done tasks are shown nowhere on Heute. The skip button (title 'Überspringen') sets skipped:true (src/store.ts:379), no hint. Skipped tasks are filtered out of Heute (Heute.tsx:24), the project world (ProjektInnen.tsx:135) and the search (src/lib/search.ts:13); only the sheet Projekt > Aufgaben shows them struck through. wrap() at the end of src/store.ts lists neither toggleTask nor skipTask.
- Vorschlag: On Heute a hint with 'Rückgängig' after tick and after skip (via src/lib/notice.ts from Heute, not wrap(), because the project sheet uses the same toggle and wants no hint). Turn the skip button on Heute into 'Auf morgen' (new store action postponeTask: due = tomorrow 9:00, task stays open); real skipping stays in the project sheet. A quiet foot line 'Heute erledigt: 2' that unfolds the ticked ones for unticking.
- Dateien: `src/worlds/Heute.tsx`, `src/store.ts`, `src/lib/notice.ts`, `src/mobile/Mobile.tsx`

### SH3 · Default tone 'Automatisch' puts dark glass on a bright scene at dawn, sunrise, after sunset and all day in rain

Schwere 3 von 3, Aufwand S, Welle **B**. Ort: Start and Heute, desktop, settings.theme = auto (the default, src/seed.ts:12)

- Beleg: App.tsx:131 takes the dark tone for DARK_LOOKS = blau, nacht, sonnenuntergang, regen, daemmerung, sonnenaufgang (src/scene/looks.ts:5). Measured on Heute 2000x993, mean luma 0-255 of free sky / free clouds / task panel: 06:10 dunkel 168/138; 06:40 dunkel 176/184/62; 07:10 dunkel 176/184/62; 08:00 klar 176/185/199; 12:40 klar 187/193/200; 12:40 rain dunkel 185/179/59; 12:40 overcast (same picture) klar 185/180/193; 16:40 dunkel 171/180/62; 17:20 dunkel 165/145/56; 21:30 dunkel 21/82/43. Pictures: bilder/ton-uebersicht.jpg, bilder/heute-2000-1640-auto.jpg, bilder/start-2000-1640-auto.jpg (all under (Arbeitsordner)/start-heute/).
- Vorschlag: Let the tone follow the picture: dark only for nacht and blau; sonnenuntergang, sonnenaufgang, daemmerung and regen become klar (one line, DARK_LOOKS in src/scene/looks.ts). Afterwards measure small text in klar over the abend, morgen, daemmerung and regen pictures (rule: mean 6 to 1, nothing under 4) and adjust --gl-a for those looks if needed.
- Dateien: `src/scene/looks.ts`, `src/App.tsx`, `docs/wasser-look/vorlage/desktop.css`

### SH4 · On the owner's screen 74 of 114 texts on Heute are under 12 px

Schwere 3 von 3, Aufwand M, Welle **B**. Ort: Heute and Start, desktop 2000x993 (panel zoom --ui-scale 0.919), all hours and tones

- Beleg: mess.json / 'node lies.mjs heute-2000-tag-klar klein' in the scratch folder. Heute 2000x993: task titles 11.0 px, their second line 10.1 px, every .xs line 10.1 px, rain percent 9.2 px, 'Spruch des Tages' 9.2 px. Start: place line of the day card 8.7 px, facts 10.6 px, motto 11 px, island signs 10.2-10.6 px. Under 12 / 11 / 10 px: Heute 74 / 31 / 9 of 114, Start 25 / 14 / 4 of 61. At 1920x1080: Heute 42 / 12 / 2, Start 21 / 6 / 3. Cause: App.tsx:96 (min of width/1920 and height/1080) and global.css:415 (zoom on every panel column). Contrast is fine (lowest panel mean 5.7 to 1).
- Vorschlag: In desktop panels .small 13 px and .xs 12 px (.stage .panel …, block 'Größere Knöpfe am Desktop' in global.css), .hours-mini 12 px with rain percent 11 px; day card: place line 11 px, facts 12 px. The room comes from SH1 (uneven split) and SH12 (strip gone). Renew the numbers of desktop.mjs 'Nichts ist verrückt'.
- Dateien: `src/styles/global.css`, `src/styles/schrift.css`, `src/worlds/Heute.tsx`, `src/ui/Tageskarte.tsx`

### SH5 · Three neighbour islands on Heute are tucked under the quote field, the search field and the date chip

Schwere 2 von 3, Aufwand S, Welle **B**. Ort: Heute, desktop, both sizes, every hour

- Beleg: 3D-Druck island under the quote field by 11 px at 2000x993 (island top 210, field bottom 221) and 12 px at 1920x1080: roof ridge and chimney are cut flat (bilder/crop-druckinsel-2000.png, bilder/crop-druckinsel-1920.png). Archiv island under the search field by 14 px / 10 px, the tree crown is gone (bilder/crop-archivinsel-2000.png). Wetter island overlaps the date chip by 1 px at 1920x1080.
- Vorschlag: HIGH_RING for heute in src/scene/worldLayouts.ts: 3D-Druck about 2 % lower (or the quote field on Heute 14 px lower in height), Archiv 2 % lower or 3 % to the right. Check both sizes with the geometry part of mess.mjs.
- Dateien: `src/scene/worldLayouts.ts`, `src/ui/Felder.tsx`

### SH6 · The pointer pushes islands under the dock (Start) and under the status strip (Heute)

Schwere 2 von 3, Aufwand S, Welle **B**. Ort: Start and Heute, desktop, both sizes, motion not reduced

- Beleg: Parallax moves the islands ±32 px sideways and ±34 px vertically (mehr.mjs, par.mjs). Start, pointer on the dock: the Wetter island ends 22 px behind the dock at 2000x993 (island bottom 936, dock top 914), 14 px at 1920x1080; its sign stops 4 px above the dock; at rest the gap is 2 px (bilder/par-dock.png). Heute, pointer in the lower half: the rock of the Heute island ends 28 px behind the strip 'Tag · 6 offen · 1 Druck läuft' (bottom 604, strip top 576; at rest 3 px).
- Vorschlag: Wetter island on Start about 2.5 % higher (START_POS.wetter in worldLayouts.ts); no downward parallax for the island layer (clamp --py at 0 there, the landscape keeps it; Stage.tsx / the island transform in global.css). The strip: see SH12.
- Dateien: `src/scene/worldLayouts.ts`, `src/scene/Stage.tsx`, `src/styles/global.css`

### SH7 · The sign of the Heute island lags up to 10 s behind a tick

Schwere 2 von 3, Aufwand S, Welle **A**. Ort: Heute and Start, desktop, after ticking or skipping a task

- Beleg: After a tick the strip says '5 offen' at once, the island sign 90 px above (and the island's aria-label) still says '6 Aufgaben offen'. Measured with a running clock: 4.8 s (mehr.mjs); by code up to 10 s. Cause: the memo 'stand' in src/App.tsx:199-213 reads tasks with useStore.getState() but its dependencies are devices, prints, spools, active, weather, location and the ten-second tick, not tasks or projects.
- Vorschlag: Subscribe to tasks (and projects) in App.tsx and add them to the dependencies of 'stand'.
- Dateien: `src/App.tsx`

### SH8 · Tiles that look like buttons do nothing; task rows and other rows lead nowhere

Schwere 2 von 3, Aufwand M, Welle **A**. Ort: Start (day card) and Heute (all panels), desktop

- Beleg: Clicked everything once (klick-start-2000.json, klick-heute-2000.json, klick-heute-2000.log). Start: the tiles 'Herbst / Winter in 17 Tagen' and 'Solarfenster / morgen ab 11:00' are glass pills like every button (bilder/crop-tk-1920-tag-klar.png), cursor auto, no effect; clock, temperature and sun arc are dead; the only control in the card is the 26x11 px place name. Heute: no effect on the task rows (title), both appointment rows, the material row, 'Druckfenster', the six hour cells, all eight panel titles, the date chip in the bar and the status strip.
- Vorschlag: Task row opens the project's task tab (tipp() from src/ui/tipp.ts; openSheet projektDetail tab aufgaben). Temperature and hour cells go to Wetter; 'Solarfenster' and 'Druckfenster' go to Wetter > Sonne & Strom; the material row opens the roll. 'Herbst' loses the button look (flat, not .item).
- Dateien: `src/ui/Tageskarte.tsx`, `src/worlds/Heute.tsx`, `src/styles/global.css`, `src/ui/tipp.ts`

### SH9 · 'Aufgaben heute' is not about today: hand-made order, the overdue task below the fold and unmarked, raw word 'einkauf'

Schwere 2 von 3, Aufwand S, Welle **A**. Ort: Heute, desktop, panel 'Aufgaben heute'

- Beleg: The list is every open task sorted by order (Heute.tsx:24). In the example: row 1 'in 1 h', row 2 'in 4 h', row 3 'morgen', row 4 'vor 2 h' (overdue, not visible without scrolling, no mark), row 5 'in 2 Tagen', row 6 shows the raw kind 'einkauf' as second line (Heute.tsx:89). Picture: bilder/flow-scrolled.png.
- Vorschlag: A pure helper beside currentTasks (with a test): overdue first, then due today by hour, then without date, then later. Overdue in the warn colour (span.pill--warn as in Wartung). Kind as a word ('Einkauf'). Counter '2 heute · 6 offen'.
- Dateien: `src/worlds/Heute.tsx`, `src/store.ts`, `src/lib/format.ts`, `src/mobile/Mobile.tsx`

### SH10 · In a task row the tick is the faintest thing and the skip button the strongest

Schwere 2 von 3, Aufwand S, Welle **A**. Ort: Heute, desktop, light tone most of all

- Beleg: The check is a 21 px pale disc without a visible edge in the light tone; the skip button beside it is a 29 px glass ball with a dark sign (bilder/crop-aufgaben-2000.png, measured sizes in klick-heute-2000.json: button.check 21x21, skip 29x29).
- Vorschlag: Check 26 px with a clear ring (the haken look of the sheets), skip (or 'Auf morgen', SH2) as a quiet ghost sign that shows with pointer or focus on the row.
- Dateien: `src/styles/global.css`, `docs/wasser-look/vorlage/kern.css`, `src/worlds/Heute.tsx`

### SH11 · The top bar jumps 42 px between Start and Heute and the search field leaves the centre axis

Schwere 2 von 3, Aufwand S, Welle **B**. Ort: Desktop, going from Start to any world, both sizes

- Beleg: 2000x993: logo at x 64 on Start, 22 on Heute; search centre 1000 on Start, 955 on Heute; the right group 42 px further out. 1920x1080: 61 to 22, 960 to 915 (mess.json, geometry). On Heute the bar stands 42 px outside the panel columns (x 64) and the search is 45 px off the axis shared by island, strip and dock. Cause: '[data-wasser] .topbar--start { padding-inline: 3.2% }' (docs/wasser-look/vorlage/kopfleiste.css:3) and global.css:373-374 hold only on Start.
- Vorschlag: Use the Start rules in every world: padding-inline 3.2 %, search centred absolutely, the date chip to its right. Then run desktop.mjs pruefen.
- Dateien: `docs/wasser-look/vorlage/kopfleiste.css`, `src/styles/global.css`, `src/ui/TopBar.tsx`

### SH12 · Heute says the same thing three times, and its sentences ignore the hour

Schwere 2 von 3, Aufwand M, Welle **A**. Ort: Heute (strip, greeting) and Start (day card), desktop, most visible at night

- Beleg: '6' stands on the island sign, 54 px below in the strip ('6 offen') and in the panel counter; '1 Druck läuft' in strip and panel; the strip's third word is 'Tag'. Heute shows no time in digits. The greeting's second line is a constant (Heute.tsx:47): at 21:30 'Guten Abend / Heute ist ein guter Tag, etwas zu erschaffen.' The day card at 21:30 still says 'Ein guter Tag für neue Projekte.' and '≈ 7,5 h Sonne' (bilder/crop-tk-1920-nacht-klar.png, bilder/heute-2000-nacht-dunkel.jpg).
- Vorschlag: Drop the strip (the island gains 40 px and SH6 on Heute is gone) or let it carry what is nowhere else: the time and the next event ('12:40 · Druck fertig 14:20'). Greeting line from tagwerk() and the next due task. Motto and sun hours of the card by phase: after sunset tomorrow's first light or nothing.
- Dateien: `src/worlds/Heute.tsx`, `src/ui/Tageskarte.tsx`, `src/lib/tagwerk.ts`, `src/styles/global.css`

### SH13 · 'Alles erledigt' and the empty workshop are boxes of nothing

Schwere 2 von 3, Aufwand M, Welle **A**. Ort: Heute, desktop; all tasks ticked (Beispiel) and Meine Werkstatt empty

- Beleg: All ticked: one 11 px line 'Alles erledigt. Schöner Tag.' top left in a 131 px empty panel (bilder/flow-alldone.jpg). Empty workshop (bilder/leer-heute-2000.jpg, bilder/leer-heute-1920.jpg): six panels with one sentence each, 'Ort wählen' twice, 'Alle' beside 'Drucker anlegen' although there is no printer, three bottom panels 591 px wide for 'Nichts fällig.' and 'Kein Druck geplant.'; free height in the two left panels 85 and 87 px.
- Vorschlag: A panel with nothing to show folds to its head line (as falt--zu in the project world) or is left out (Wartung, Materialhinweis; Druckfenster without a place). 'Alle' only when a printer exists. 'Alles erledigt' as a centred line with the evening-sun mark of the Tagwerk (Abendsonne in src/ui/Tagwerk.tsx).
- Dateien: `src/worlds/Heute.tsx`, `src/styles/global.css`, `src/ui/Tagwerk.tsx`

### SH14 · Small things: tomorrow's appointments lose their hour, '▷ P1S' does not say what starts, empty name plates on small islands, weak wooden names, the wheel hint

Schwere 1 von 3, Aufwand S, Welle **A**. Ort: Heute and Start, desktop

- Beleg: At 21:30 both appointment rows read only 'Morgen' (Heute.tsx:108; bilder/heute-2000-nacht-dunkel.jpg). The button '▷ P1S' books a start with one click ('Start eingetragen: Organizer Probeeinsatz'), its label names only the printer. The five small islands on Heute show an empty white name plate above a wooden sign as wide as the island (130 of 153 px; bilder/crop-druckinsel-2000.png). Small wooden names on Heute measure 4.0-4.2 to 1 at 11-12 px in every state (mess.json). 'Scrollen zum Erkunden': the wheel goes from Start to Heute, then nowhere and not back (tast.mjs).
- Vorschlag: 'Morgen 15:10'. Button label 'Start: <name of the print>'. Cover the empty plate under TAFEL_AB (stone-coloured, in .island__tafel) and make the small sign 15 % narrower. A darker brown under the small names. Hint text 'Weiter zu Heute'.
- Dateien: `src/worlds/Heute.tsx`, `src/scene/Island.tsx`, `src/styles/global.css`, `src/worlds/Start.tsx`

### Ideen

- **Das Tagesband** (Aufwand L): One band of the day across the foot of Heute in place of 'Nächste Termine', 'Wetterentwicklung' and 'Druckfenster': the hours from now into the night from left to right, and on it the end of each running print, appointments, tasks with an hour, sunset, the solar or dry window, rain as a blue wash. Inline SVG like WetterDiagramme.tsx, the reckoning in a pure src/lib/tagesband.ts with a test; an empty state without place and without events. Warum: Answers 'what happens when today' at one glance, frees two panels (room for larger text and the task list), and makes Heute feel like a day instead of eight boxes.
- **Die Hütte feiert** (Aufwand M): The sign of the Heute island counts progress ('2 von 6 erledigt'). When the last task of the day is ticked, the hut turns its lights on by day: the existing night picture blended with 'lighten', the way the Druck island already shows its glow, and the sign reads 'Alles erledigt'. Lights come on softly, not at all with reduced motion. Warum: A reward that lives in the scene instead of an 11 px sentence in an empty panel; uses a picture that already exists.
- **Ein Satz für den Tag** (Aufwand M): The greeting field on Heute and the sign of the Heute island on Start say the next thing instead of a constant sentence and a count: 'Als Nächstes: ASA Weiß aus dem Trockner holen (in 1 h). Der Bewässerungsclip ist um 14:20 fertig.' One pure function over tasks with due times, prints and tagwerk(), with a test; in the evening it hands over to the Tagwerk sentence. Warum: The most prominent place of Heute (top left) and the largest sign on Start would tell the owner what to do next without opening a list.

Nicht geprüft: Safari and Firefox, a real 2:1 monitor and a real GPU (everything ran in Chromium with software graphics). Weather other than clear, except the tone at noon in rain and overcast; seasons other than autumn. Real Open-Meteo data, a signed-in workshop, Bambu live data, the reader role. The first-visit welcome, sheets opened from these worlds, the phone. Start in the empty workshop beyond one look (Erste Schritte was last round). Contrast inside the night name plates (the islands' filter defeats the mask; by eye they read well). Keyboard beyond one pass of Tab on Heute (37 stops, each with a ring; the small islands come before the top bar). Motion timing in milliseconds. desktop.mjs pruefen, blase.mjs and verify.mjs were not run (desktop.mjs is known to abort at this commit). The tone proposal (SH3) was not tried out, so the contrast of the light tone over the evening, dawn and rain pictures is unmeasured.


## Projekte und Archiv (Desktop)

Projekte is beautiful with five projects and stays the very same picture with 20 or 60: five islands, no sign of the others, no place in the row, no overview, no order to choose. The filters count correctly but do not change what floats in the sky. Archiv has the right parts, but its gallery, the one place to look for an old project, shows three pictures and not one name at either desktop size; 30 archived projects are eleven window heights of scrolling inside a 256 px window. Getting out of an opened project does not lead back to where you came from (from the Archiv you land in Projekte on an unrelated project). Speed is fine: two DOM nodes per extra project, 5 to 37 ms from key press to commit with 5 and with 60 projects, nothing runs at rest, no errors in any run. The three things most worth doing: (1) make the archive gallery readable (flat cards with names, filters that stay) and give both worlds an overview of all projects (idea "Alle Inseln"); (2) let the filter really filter the islands, show the place in the row, and let the wooden signs tell the truth (printing, long names); (3) fix the ways back and the silent "Duplizieren". Full report with all pictures: (Arbeitsordner)/projekte-archiv/bericht.md

### PA1 · Archive gallery: not one card fits, no name visible without scrolling; filters scroll away

Schwere 3 von 3, Aufwand M, Welle **A**, war schon als offen bekannt. Ort: Archiv, desktop 1920x1080 and 2000x993, any number of archived projects, day and night

- Beleg: a7.mjs: scrolling part of the gallery 807x256 px (1920) and 844x235 px (2000); one card 260x278 px (picture 195, text 83); fullyVisible 0 and nameVisible 0 at both sizes. 30 projects: scroll height 2754 px (10.8 windows), 100 projects: 9192 px (36 windows); three pictures at a time. The five selects are the first row of the scrolling part and are gone after one wheel notch; the scrollbar is an overlay (0 px). Pictures: (Arbeitsordner)/projekte-archiv/bilder/archiv-n30-d2000-k.jpg, .../bilder/archiv-d1920-tag-k.jpg (names cut in half), .../bilder/archiv-n30-nacht-1920-gerollt-k.jpg. The cut names were noted as a sighting in docs/Verbesserungen-2026-12.md part 6; never measured or fixed.
- Vorschlag: Flat cards: picture 72 px on the left, name, kind and date, result beside it (about 76 px high) in three columns: 9 projects with names fit in the same field. Move search, filters and a count ("12 von 30") into the panel head or make the filter row sticky. Bolder: idea "Alle Inseln" (a sheet with the whole archive).
- Dateien: `src/worlds/Archiv.tsx`, `src/styles/global.css`

### PA2 · Twenty projects look like five: no overview, no place in the row, no sorting

Schwere 3 von 3, Aufwand M, Welle **A**. Ort: Projekte, desktop both sizes, 20 and 60 running projects

- Beleg: a3.mjs/a11.mjs: with 20 projects the screen is the same picture as with 5 (bilder/projekte-n20-1920-k.jpg vs bilder/projekte-d1920-tag-k.jpg); only the 11 px line "20 von 20 · ← → blättern · Enter öffnen" differs, and it is the number of matches, never the place (no "3 von 20" anywhere). The 11th project takes 10 arrow presses. Order = creation, newest first (src/store.ts:285 puts new ones in front); no sorting by name, last change, station or running print. The wheel does nothing over the scene (a10.mjs). Strg+K does find a project by name (bilder/suche-projekt-k.jpg).
- Vorschlag: Small step: the line names the place ("3 von 20", with a filter "2 von 5 Favoriten") and a row of ticks under the arrows up to about 12 projects. Larger step: the overview sheet of idea 1 with sorting. Optionally wheel left/right steps the row.
- Dateien: `src/worlds/Projekte.tsx`, `src/styles/global.css`

### PA3 · A filter counts but does not filter the islands

Schwere 2 von 3, Aufwand M, Welle **A**. Ort: Projekte, desktop, any status or select filter

- Beleg: a4.mjs: with "Favoriten" (5 of 20) beside the favourite "Werkzeug-Organizer" float "ESP32-Wettergehäuse" and "Zahnrad Mixer", neither a favourite; the arrows skip them, so the islands shown as next are passed over. A click on such a neighbour puts an excluded project in the middle while the line still says "5 von 20" (bilder/filter-fav-nachbar-geklickt-k.jpg). With no match the text says "Kein Projekt passt zu diesem Filter" while the middle still shows "Werkzeug-Organizer" with all buttons (bilder/filter-nichts-k.jpg). Cause: projectCarousel(active, carousel) in src/App.tsx:220 gets all running projects, the filter lives only in src/worlds/Projekte.tsx:23.
- Vorschlag: Lift the filter next to `carousel` in App.tsx (or a small store slice), hand the layout only the matching projects (the others opacity 0). No match: no island in the middle, the card "Kein Projekt passt" with "Filter zurücksetzen" in place of the name sign.
- Dateien: `src/App.tsx`, `src/worlds/Projekte.tsx`, `src/scene/worldLayouts.ts`

### PA4 · Long names on the wooden signs run under the name sign and off the screen

Schwere 2 von 3, Aufwand S, Welle **A**. Ort: Projekte, neighbour islands, 1920x1080 (same rule at 2000x993)

- Beleg: a8.mjs, bilder/lang-nachbar-1920-k.jpg: a 76-character name makes a sign whose end ("… zum Geburtstag 2027") lies under the glass sign of the middle project; the far left sign starts outside the screen ("rsatzzahnrad Küchenmaschine Planetengetriebe"). Measured: sign 347 px wide under an island 281 px wide for a 48-character name; signs neither wrap nor shorten (src/styles/global.css:858-861).
- Vorschlag: Limit `.island__label--small.island__label--schild > .island__name` to about 118 % of the island's width, name on at most two centred lines (line-clamp 2); the full name is already in aria-label.
- Dateien: `src/styles/global.css`

### PA5 · "← Projekte" does not lead back to where you came from

Schwere 2 von 3, Aufwand S, Welle **A**. Ort: Leaving an opened project (back button, Esc), desktop

- Beleg: a4b.mjs: (a) Archiv → card → "Projekt ansehen": the archived project shows "← Projekte" and the dock marks Projekte (bilder/archiviertes-projekt-innen-k.jpg); the button lands in Projekte on "Sensorhalter Garten", unrelated. (b) Strg+K → "Gewürzregal Küche" → back: the middle shows "ESP32-Wettergehäuse" (where the row stood before), not the project just left; with 20 projects it is out of sight. Enter on the middle island and back keeps the place.
- Vorschlag: For p.archivedAt the button reads "← Archiv" and goes to the Archiv (Esc the same, src/App.tsx:184). When a running project is opened by any way, set `carousel` to its index (effect on route.projectId in App.tsx).
- Dateien: `src/worlds/ProjektInnen.tsx`, `src/App.tsx`

### PA6 · The neighbour sign of a project that prints right now says "Nacharbeit"

Schwere 2 von 3, Aufwand S, Welle **A**. Ort: Projekte, signs of the neighbour islands, demo, day and night

- Beleg: a10.mjs: the print "Bewässerungsclip ×12" has status läuft. In the middle the project reads "WIRD GEDRUCKT · noch 1 h 40 min" (bilder/filter-fav-nachbar-geklickt-k.jpg), as a neighbour its sign reads "Bewässerungsclip / Nacharbeit" (bilder/projekte-d1920-tag-k.jpg). src/App.tsx:247 knows only station or "Blockiert"; src/worlds/Projekte.tsx:74-77 knows "Wird gedruckt". A print waiting for its result is not shown either.
- Vorschlag: One helper for sign and name sign (Ergebnis buchen > Wird gedruckt · noch … > Blockiert > station); a soft warm or green halo for the printing island (the red halo for blocked exists).
- Dateien: `src/App.tsx`, `src/worlds/Projekte.tsx`, `src/lib/tagwerk.ts`

### PA7 · The middle island is a hole while its large picture loads

Schwere 2 von 3, Aufwand S, Welle **A**. Ort: Entering Projekte, day and night, first visit or slow line

- Beleg: a9.mjs: with the 1254 px island files held back 3.5 s, 1.2 s after entering the name sign, buttons, panels and four neighbours are there and the middle of the sky is empty (bilder/langsam-eintritt-nacht-k.jpg, bilder/langsam-eintritt-tag-k.jpg). Happened once without any delay under machine load (bilder/projekte-d2000-nacht-k.jpg). File sizes: 1254 px 315-318 kB (night 278 kB), 640 px 94 kB, 256 px 21 kB. Stepping with arrows is fine: the 640 px picture stays until the large one arrives (bilder/langsam-pfeil-tag-k.jpg).
- Vorschlag: A large island shows its 256 px file as background of `.island__body` (contain, same frame) until the picture has loaded; or fetch the middle island ahead when the pointer is on the Projekte island or dock entry.
- Dateien: `src/scene/Island.tsx`, `src/styles/global.css`

### PA8 · "Duplizieren" copies at once: no word, no undo

Schwere 2 von 3, Aufwand S, Welle **A**. Ort: Projekte, icon button between "Bearbeiten" and the star

- Beleg: a10.mjs, bilder/klar-nach-duplizieren-k.jpg: one click and the middle shows "Sensorhalter Garten (Kopie)", station Idee, 0 %. No toast (the only live regions were the account notice and the saying), no "Rückgängig"; src/store.ts:280-287 has no wrap. Removing a copy made by a slip takes open, edit, delete. Icon only, directly beside the star.
- Vorschlag: wrap('duplicateProject', () => 'Kopie angelegt') in src/store.ts so the hint with "Rückgängig" appears; or the copy opens the project form with the name selected and is kept only on Speichern.
- Dateien: `src/store.ts`, `src/worlds/Projekte.tsx`

### PA9 · Archive search knows only name, kind, tags, areas; two of five selects are empty

Schwere 2 von 3, Aufwand S, Welle **A**. Ort: Archiv, gallery head and filter row, demo

- Beleg: a7.mjs: "kabel" finds 2, "PETG" 0, "zu schmal" (a lesson printed in the panel beside it) 0, "2026" 0; haystack is `name type tags areas` (src/worlds/Archiv.tsx:32). The selects "Material" and "Drucker" have 0 options in the demo and are shown anyway. A tag chosen in the left panel thins the gallery without a word in the gallery (bilder/archiv-tag-aktiv-k.jpg). Search field 150x27 px, 12 px type; selects 11 px type.
- Vorschlag: Add description, report.result, report.lessons, materials, printers and the year to the haystack; show a select only with two or more values (Projekte does it); show chosen filters as removable marks beside a count.
- Dateien: `src/worlds/Archiv.tsx`

### PA10 · The empty archive is six fields of "noch nichts"

Schwere 2 von 3, Aufwand S, Welle **A**. Ort: Archiv, Meine Werkstatt (empty), both desktop sizes

- Beleg: bilder/leer-archiv-1920-k.jpg, bilder/leer-archiv-2000-k.jpg: gallery is an empty slab of 835x319 px with one line; Zeitreise shows twelve empty bars and 0 / 0 / 0 g / 0 h; "Beliebte Tags" says "Noch keine Tags." and carries the heading "Wiederentdecken" with nothing under it (src/worlds/Archiv.tsx:55); Vorlagen and Erfahrungen one sentence each.
- Vorschlag: With nothing archived show one card under the island (what lands here and when, a button to Projekte) plus the yearbook's opening line; the other panels appear with the first archived project. Never a heading without content.
- Dateien: `src/worlds/Archiv.tsx`

### PA11 · Side panels change height with every step; one project gets five filters and an empty panel

Schwere 1 von 3, Aufwand S, Welle **A**. Ort: Projekte, stepping through the row; state with one project

- Beleg: "Aktuelles im Projekt" has 2 to 4 rows, "Ähnliche Projekte" 0 to 3; both are anchored at the bottom, so their upper edge jumps with each arrow press (compare bilder/projekte-d1920-tag-k.jpg, bilder/filter-fav-nachbar-geklickt-k.jpg, bilder/suche-projekt-k.jpg). One project (bilder/ein-projekt-1920-k.jpg): "Alle 1 · Aktiv 1 · Geplant 0 · Blockiert 0 · Favoriten 1", a select, "1 von 1" and a panel "Keine ähnlichen Projekte."
- Vorschlag: Fixed heights for four and three rows (rule tab-ruhe); filters only from four projects on; no panel "Ähnliche Projekte" when there are none.
- Dateien: `src/worlds/Projekte.tsx`, `src/styles/global.css`

### PA12 · Two statistics with different sums side by side; Zeitreise bars cannot be touched; Wiederentdecken never changes

Schwere 1 von 3, Aufwand M, Welle **A**. Ort: Archiv, panels Werkstattjahrbuch (Statistik), Zeitreise, Beliebte Tags

- Beleg: bilder/jahrbuch-beide.jpg and bilder/archiv-n30-d2000-k.jpg: yearbook "4 Drucke mit Enddatum · 105 g", Zeitreise "4 Drucke laut Berichten · 238 g · 12 h", no hint why they differ; two month bar rows in one world. Zeitreise bars: hover title only ("3 Projekte", would read "1 Projekte"), cursor auto, no click (a7.mjs). "Wiederentdecken" is always the three oldest (src/worlds/Archiv.tsx:39); with two archived projects it repeats the gallery (bilder/archiv-d1920-tag-k.jpg).
- Vorschlag: See idea 2: bars become buttons that filter the gallery by month, Wiederentdecken changes by the day, sums live in one place. Wording through mehr().
- Dateien: `src/worlds/Archiv.tsx`, `src/lib/jahrbuch.ts`

### PA13 · Keyboard: the row moves while the focus sits on a filter; two stops per gallery card; yearbook one page at a time

Schwere 1 von 3, Aufwand M, Welle **A**. Ort: Projekte and Archiv, desktop, keyboard

- Beleg: a11.mjs: focus on the pill "Aktiv", → moves the islands (Sensorhalter Garten → Bewässerungsclip), focus stays on the pill; the handler excludes only input, textarea, select (src/worlds/Projekte.tsx:33). a7.mjs: card and star are two stops each: 60 stops for 30 archived projects, 200 for 100, before the right column. Yearbook: "Erinnerung 1 von 33", one step per click. In order: every stop has a visible ring, islands take Enter, Esc leads out.
- Vorschlag: Arrow keys only when the focus is on the body, an island or the arrow buttons; gallery as one stop with arrow keys inside (roving tabindex); Pos1/Ende in the row; the yearbook counter jumps by month.
- Dateien: `src/worlds/Projekte.tsx`, `src/worlds/Archiv.tsx`, `src/ui/Jahrbuch.tsx`

### Ideen

- **"Alle Inseln": the whole row at one glance** (Aufwand M): A button in the head of Projekte (and the key A) opens a wide sheet: every running project as a small island (the existing 256 px file) with name, station dot, a thin ring of progress and "druckt" where a print runs. Type to narrow, sort by last change, name or station; Enter or a click closes the sheet and the row turns to that island. The same sheet serves the Archiv as "Ganzes Archiv" (9 to 15 per screen instead of 3). Warum: Answers the two strongest findings at once: finding one project among 20 or 60 and seeing the archive with names. Makes the collection of islands itself something to look at.
- **Zeitreise to touch** (Aufwand M): The twelve month bars become buttons: a tap filters the gallery to that month ("Oktober 2026 · 3 Projekte"), the chosen bar carries the amber light, a second tap frees it. "Wiederentdecken" becomes one card that changes with the day: "Heute vor einem Jahr" when there is one, otherwise a project picked by the date, with its lesson as the line. The sums move into the yearbook so that one place counts. Warum: Turns a decoration into the fastest way to an old project (people remember when, not what it was called) and gives the Archiv something new each day without any animation.
- **Signs that tell more** (Aufwand M): Each neighbour sign gets a thin burnt-in scale under the name, filled as far as the project is, and the printing project's sign counts down ("druckt · noch 1 h 40") with a soft warm glow under its island, the way the Druck island glows. The fill is a width, nothing moves at rest. Warum: The sky itself says which project moves and how far each one is, so the owner need not step through the row to know. Continues "Inseln zeigen, was läuft" from the main islands to the project islands.

Nicht geprüft: Real graphics hardware, Safari, Firefox, a real 2:1 screen with a pixel ratio above 1; all timings are coarse (load average 12 to 16 on four cores while measuring, software graphics). The phone; the opened project beyond entering and leaving; the project form; the report sheet beyond its buttons. A signed-in workshop (reader role, live sync). The clear tone beyond two pictures; no contrast measurements. Archived projects with real reports and prints in number: my 30 and 100 archived projects were copies written into the stored demo state, without reports or prints, so the selects Material and Drucker stayed empty for them too and the yearbook showed mostly \"Projekt abgeschlossen\". Own photos as island pictures in the gallery; the panel Vorlagen with templates (the demo has none); more than one year in the yearbook (the year select never appeared in my data). Running projects were also added through the stored state, not through the form.


## 3D-Druck und Material (Desktop)

Both worlds look good and calm at first sight, by day and by night, at 1920x1080 and 2000x993; no page or console error in any run. The Material numbers are true: for all 9 demo spools the bar, the spool drawing and the gram values match the store exactly. The weakness is behind the first sight. The print world points at the wrong print when a second printer needs you: the amber sign says "Ergebnis buchen" while the primary button books the standard printer's print that is still running. Its right column cuts all three panels (Eingang shows 72 of 171 px, the assign buttons are out of sight), and opened statistics appear below the edge. The Material world shows 4 spools at a time whether there are 9, 30 or 100 (23.5 window heights of scrolling at 100), and its search does not know material or state. Booking more than a spool holds empties it silently with no "Rückgängig". Most worth doing: (1) make the print world follow the print that needs you (findings 1, 5, 7; idea B); (2) make spools findable with a dense view and a better search (findings 2, 9; idea A); (3) repair the right column and the hidden statistics (findings 3, 4). Full report with picture paths: (Arbeitsordner)/druck-material/bericht.md

### DM1 · The sign says "Ergebnis buchen", the primary button books the wrong print

Schwere 3 von 3, Aufwand S, Welle **A**. Ort: 3D-Druck, desktop both sizes, demo: standard printer X1C prints (46 %), the P1S's time is up

- Beleg: Picture (Arbeitsordner)/druck-material/b/z-p1s-faellig-k.jpg (script a8.mjs). Island sign and P1S mini island say "Ergebnis buchen"; the main panel still shows the X1C print at 46 % and its primary button "Ergebnis buchen" opens the booking sheet of that running print. The due print is only behind the neutral button "P1S zeigen" or the plan row. src/worlds/Druck.tsx:35 picks pick ?? standard printer ?? first, never the print with resultDue; :113 always labels the button "Ergebnis buchen". The sign under the island has pointer-events: none.
- Vorschlag: Without an explicit pick, main = first running print with resultDue, then the standard printer's. The button of another printer whose result is due reads "<Name> · Ergebnis buchen" and is the primary one. A click on the amber sign under the island opens the booking sheet of the due print.
- Dateien: `src/worlds/Druck.tsx`, `src/scene/Lebenszeichen.tsx`

### DM2 · Material shows 4 spools at a time, with 9 as with 100

Schwere 3 von 3, Aufwand M, Welle **A**. Ort: Material, desktop both sizes, demo plus 21 and 91 spools written into the stored state

- Beleg: a4.mjs: list window 212 px, card 91 px, 4 cards fully visible. 9 spools = 2.5 window heights, 30 = 7.1 (1 515 px), 100 = 23.5 (4 974 px). Pictures b/m-30-1920-k.jpg, b/m-100-2000-k.jpg; at 2000x993 the second row is already cut with the 9 demo spools (b/material-2000-nacht-k.jpg). Panel fixed at top 60 % / bottom 10.5 % (src/worlds/Material.tsx:62), .spool-grid two columns (src/styles/global.css:241).
- Vorschlag: A dense second view in the same panel (idea A, Rollenwand: about 64 spools without scrolling, the card of today as detail under the pointer), switch "Wand / Karten" in the panel head; in card view three columns of lower cards from 20 spools on.
- Dateien: `src/worlds/Material.tsx`, `src/ui/Filamentrolle.tsx`, `src/styles/global.css`, `src/styles/runde/`

### DM3 · The right column of the print world cuts all three panels

Schwere 3 von 3, Aufwand M, Welle **A**. Ort: 3D-Druck, desktop 1920x1080 and 2000x993, demo, default state

- Beleg: a2.mjs, same at both sizes: "Eingang" shows 72 of 171 px (name and one line; suggestion marks, project select, "Neues Projekt", "Ignorieren" are below the edge). "Wartung & Status" 84 of 101 px, third row cut in half. "Druckplan" 217 of 248 px: the cut line is the reason why the third job waits ("Wartung überfällig"). Picture b/f1-gear-1380_400_500_580.jpg. The owner named cut boxes in the design check (docs/Design-Check-2026-12.md); it is still so.
- Vorschlag: Eingang with nothing new is one line without body; with entries one select plus one menu instead of five controls. Wartung & Status shows two rows and "+ n weitere". The Druckplan takes the room left over and shows the reason in the first line in place of "Wartet".
- Dateien: `src/worlds/Druck.tsx`, `src/ui/Druckplan.tsx`, `src/styles/global.css`

### DM4 · "Statistiken (30 Tage)" opens out of sight

Schwere 2 von 3, Aufwand S, Welle **A**. Ort: 3D-Druck, desktop both sizes, while a print is shown

- Beleg: Click on the heading: the arrow turns, the numbers appear below the panel edge (content 326 px, window 255 px, a5.mjs). Picture b/d-stats-520_580_1440_330.jpg shows only a sliver above "Druck abbrechen". Even closed the body is 7 px too long (262 of 255).
- Vorschlag: Opened statistics take the place of the live tiles (toggle), or the block scrolls into view on opening; simplest: scrollIntoView({block:'nearest'}) after opening plus hiding .bl-werte while open.
- Dateien: `src/worlds/Druck.tsx`

### DM5 · An idle printer with a waiting job cannot be started and does not say why; ticking maintenance has no way back

Schwere 2 von 3, Aufwand S, Welle **A**. Ort: 3D-Druck, desktop, demo: P1S "bereit" with a waiting job, X1C printing

- Beleg: a3.out: foot of the main panel is only [Ergebnis buchen, Druck abbrechen]. src/lib/druckplan.ts:99 blocks the start for maintenance one day overdue; src/worlds/Druck.tsx:57 draws no button for a blocked start while another print runs; the reason is the cut line of DM3. After ticking "P1S: Druckbett reinigen" in "Wartung & Status" the button "P1S · Start eintragen" appears, but the tick gives no hint (toast list empty) and no "Rückgängig": toggleMaintenance is not registered with wrap (src/store.ts:456, list at :472-488).
- Vorschlag: Always draw the start button of every printer with a waiting job; blocked = matt with its reason beside it (the pattern exists: span.grund). Overdue maintenance warns instead of blocking ("Trotzdem eintragen"), since the entry only records what happened at the printer. Register toggleMaintenance with wrap so the tick shows "<Punkt> erledigt · Rückgängig".
- Dateien: `src/worlds/Druck.tsx`, `src/lib/druckplan.ts`, `src/store.ts`

### DM6 · Booking more than the spool holds empties it without a word

Schwere 2 von 3, Aufwand S, Welle **A**. Ort: Material, spool sheet, "Verbrauch buchen", desktop, demo

- Beleg: a7.out: spool "ABS Grau" with 90 g, 500 entered: hint "500 g verbucht", store remainingGrams 0, sheet says "0 g von 1,00 kg übrig · Leer · 1,00 kg verbraucht". No warning, no "Rückgängig" (bookConsumption is not in the wrap list). src/forms/SpuleForm.tsx:47, src/store.ts:435 (Math.max(0, …)).
- Vorschlag: More than the rest is refused with the reason beside the button ("Auf der Rolle sind nur 90 g"); register bookConsumption with wrap so the hint carries "Rückgängig" and drop the own toast.
- Dateien: `src/forms/SpuleForm.tsx`, `src/store.ts`

### DM7 · Nothing gets heavier when a print needs you

Schwere 2 von 3, Aufwand S, Welle **A**. Ort: 3D-Druck main panel, desktop, running print against time up

- Beleg: b/druck-1920-tag-k.jpg (46 %) against b/f5-zeit-um-k.jpg (100 %, "Zeit abgelaufen"): the primary button "Ergebnis buchen" is identical in both, "Druck abbrechen" stays, the booking sheet still shows status "läuft" (b/f6-ergebnis-um-k.jpg). The only change is a small label and the ring text.
- Vorschlag: While the print runs: ordinary glass button "Druck ansehen". Time up: amber primary "Ergebnis buchen", ring in amber, status "wartet auf Ergebnis" in panel and sheet, "Druck abbrechen" moves into the sheet.
- Dateien: `src/worlds/Druck.tsx`, `src/forms/ProjektDetail.tsx`, `src/styles/runde/`

### DM8 · The same print twice in one row; the big ring is the app's estimate although the printer reports

Schwere 2 von 3, Aufwand M, Welle **A**. Ort: 3D-Druck, panel "Drucker & Geräte" and main panel, with Bambu live state

- Beleg: Row of the X1C (a2.mjs): "Bewässerungsclip ×12 · 46 % · noch 1 h 40 min" and below "Bambu: druckt · 46 % · noch 1 h 40 min · Bewässerungsclip ×12 · Düse 249 °C". In the demo both agree because the example state is built from the local print (src/lib/bambu.ts:55-60). With a real printer line one and the ring are the time estimate (printProgress, src/worlds/Druck.tsx:41,127-131), line two is the printer's report: two percentages for one print. Read in the code, not seen with a real printer.
- Vorschlag: Where a live state exists for the printer of the shown print, ring, percent and remaining time come from it (small mark "live"), the estimate only without it. The device row shows one line: the live one if there is one.
- Dateien: `src/worlds/Druck.tsx`, `src/lib/bambu.ts`, `src/ui/BambuLive.tsx`

### DM9 · The spool search knows neither material nor state; no filter for low, empty or colour

Schwere 2 von 3, Aufwand S, Welle **A**. Ort: Material, panel "Rollen", desktop, 30 and 100 spools

- Beleg: src/lib/material.ts:16 searches label, brand, colour name, place only. a4.mjs with 30 spools: "PA" gives 3 hits, one is "PETG Transparent"; "leer" gives 0 although empty spools exist; a spool whose name lacks the material is not found by it. "nach Verfügbarkeit" sorts fullest first only (empties are last of 23 window heights). After a filter change the list keeps its scroll position (scrollTop 106). "Nach Name sortieren" sits in the panel "Top Materialien" and repeats the select.
- Vorschlag: Search also over material, notes and the words leer, wenig, reserviert, trockner; whole-word match for terms up to 3 letters. Two more marks in the filter row ("Wenig", "Leer") and a row of colour dots for the colours present. Sort option "wenig zuerst". List to the top on every filter, sort or search change. Remove the stray sort button.
- Dateien: `src/lib/material.ts`, `src/worlds/Material.tsx`, `scripts/`

### DM10 · "Fehlmengen & Einkauf" grows without end; low spools have no action; the re-order link cannot be opened

Schwere 2 von 3, Aufwand S, Welle **A**. Ort: Material, right column, desktop, 30 and 100 spools

- Beleg: a4.mjs: panel content 555 px (30 spools) and 1 623 px (100) in a 345 px window; shopping list and its input are far below (b/m-30-1920-k.jpg). Empty spools are listed as "wenig 0 g". Only "fehlt" rows have "+ Liste", "wenig" rows have none (src/worlds/Material.tsx:86-87). The re-order link is a plain input at the bottom of the spool sheet (src/forms/SpuleForm.tsx:72); it only becomes a link after an entry is on the list. Threshold 150 g here, 100 g on the island sign (known, F5).
- Vorschlag: At most three "wenig" rows, then "+ n weitere" (sets the list filter "Wenig"); every row with "+ Liste" carrying price and link; empty spools as one line ("3 leere Rollen"); in the spool sheet a button "Nachbestellen ↗" beside the link field; one threshold from one place.
- Dateien: `src/worlds/Material.tsx`, `src/forms/SpuleForm.tsx`, `src/lib/tagwerk.ts`

### DM11 · Drying has no state and overwrites the storage place

Schwere 2 von 3, Aufwand M, Welle **A**. Ort: Material, spool sheet "Trocknung starten" and spool card, desktop, demo

- Beleg: a7.out and b/m-nach-trocknung-500_620_900_360.jpg: after "Trocknung starten" on "PETG Schwarz #1" the place "Regal A1" is replaced by "Trockner" for good, the card goes on saying "Getrocknet am 07.11.2026" while it dries, no time left is shown anywhere in the Material world, and the spool was the one of the running X1C print (no question). src/forms/SpuleForm.tsx:51.
- Vorschlag: The open task of kind trocknung is the state: card shows "trocknet · noch 7 h" with a warm bar; location stays, the dryer is shown from the task; ticking the task sets lastDriedAt. A spool of a running print asks first. Optional: the Material island sign says "Trockner läuft noch 7 h" (lebenszeichen).
- Dateien: `src/forms/SpuleForm.tsx`, `src/ui/Filamentrolle.tsx`, `src/store.ts`, `src/lib/tagwerk.ts`

### DM12 · Left-overs in the own and the empty workshop: invented simulation, statistics of zeros, empty panels

Schwere 2 von 3, Aufwand S, Welle **A**. Ort: 3D-Druck and Material, desktop, "Meine Werkstatt" empty and with one printer

- Beleg: b/e-simulation-50_380_480_330.jpg: under the real printer stands "Druckerdaten · nur Empfang / Simulation öffnen" with an invented print "Windlicht · 64 %" (src/ui/Druckprobe.tsx:22-24). b/e-nach-drucker-k.jpg: statistics open by default with "0 · 0 min · – · –", eight empty bars, "Energie: 0,00 kWh gemessen · 0,00 kWh geschätzt · ≈ 0,00 €". b/e-material-leer-k.jpg: "Top Materialien" holds only two buttons, search and sort stand over an empty list.
- Vorschlag: Druckprobe only in the demo. Statistics closed until the first finished print. Panels without content are not drawn (Top Materialien, Wartung & Status, Eingang; search and sort hidden without spools) so the island has the room.
- Dateien: `src/ui/Druckprobe.tsx`, `src/worlds/Druck.tsx`, `src/worlds/Material.tsx`

### DM13 · Numbers, units and small manners are not of one kind

Schwere 1 von 3, Aufwand S, Welle **A**. Ort: 3D-Druck, Material and their sheets, desktop

- Beleg: Seen: "€ 0,08 Strom" (print sheet) against "≈ 0,14 €" (statistics) and "27,90 €" (shopping). "12,8 kg" beside "2,98 kg"; "1 160 g reserviert" where the rest says "1,16 kg" (Material.tsx:52). "Düsenversatz · 3.5 min" (src/types.ts:37, Kleine.tsx:44); price field shows "29.9". "1 Projekte" (Material.tsx:56). "-48 dBm" with a hyphen. Six of eleven materials are the same grey in the donut (MCOL). Four browser confirm dialogs though each action has "Rückgängig": Druck.tsx:119, Druckplan.tsx:21, SpuleForm.tsx:38, GeraetForm.tsx:57 (a7.out shows the dialog). Printer rows open with Enter, not Space (Druck.tsx:85,92).
- Vorschlag: fmtEur and fmtGrams everywhere, fmtNum(x,1) for minutes, mehr() for counts, a real minus sign, a colour derived from the name for unknown materials, the four confirm dialogs away (the hint with "Rückgängig" is the safety), tipp() on the rows.
- Dateien: `src/worlds/Material.tsx`, `src/worlds/Druck.tsx`, `src/ui/Druckplan.tsx`, `src/forms/Kleine.tsx`, `src/forms/SpuleForm.tsx`, `src/forms/GeraetForm.tsx`, `src/ui/BambuLive.tsx`, `src/forms/ProjektDetail.tsx`

### DM14 · The device sheet is two screens long, shows the print three times and maintenance twice

Schwere 2 von 3, Aufwand M, Welle **A**. Ort: 3D-Druck, sheet of a printer (X1C), desktop 2000x993, demo

- Beleg: a5.mjs: 1 746 px of content in an 848 px window. b/s-geraet-x1c-k.jpg: live card with ring and bar, then again "Läuft: Bewässerungsclip ×12 · noch 1 h 40 min" with a second bar and "Ergebnis buchen"; tiles and AMS repeat the world behind the sheet. b/s-geraet-x1c-unten-k.jpg: "Wartungsplan" (Plan, Schritte, Ersatzteile) lists the same two points as "Wartung · Checkliste" below it, then five calibration buttons. The checklist starts on the second screen; the sheet's primary button is "Bearbeiten".
- Vorschlag: Three tabs in the sheet (Stand, Wartung, Verlauf), opened on Wartung when something is due or overdue. One list of maintenance points (the checklist with "Womit?"), the companion as the button "Begleitung starten" above it, calibrations behind "+ Kalibrierung". The running print once.
- Dateien: `src/forms/Kleine.tsx`, `src/ui/Wartung.tsx`, `src/ui/Wartungsbegleiter.tsx`, `src/styles/runde/`

### Ideen

- **Rollenwand** (Aufwand M): The spool list as a wall: every spool is the front face of the drawn spool, 44 px, the ring of filament in its true colour and true by area (the maths is in Filamentrolle), grouped by material with a small heading. About 16 x 4 = 64 spools in the 835x212 px panel without scrolling instead of 4. Nearly empty spools carry an amber rim, reserved grams a hatched arc, a drying spool glows warm. The pointer on a face shows today's card; search and filter dim what does not match instead of removing it. Switch "Wand / Karten" in the panel head. The same face replaces the two small spool drawings of the AMS fields, which today draw 50 % as about 38 % of the area. Warum: The owner's notes already asked for "die Rollen als Wand in ihren echten Farben". It turns the weakest part of Material (4 spools visible of 100) into its picture: the stock at a glance, by colour, as on the shelf of the island.
- **Druckerbank: one tile per printer, one action each** (Aufwand M): The main panel of the print world shows every printer side by side: ring (live where the printer reports), name, what it does in one line, and exactly one button: "Ergebnis buchen" in amber when the time is up, "Start eintragen" when a job is ready, the reason when it is blocked, "Druck planen" when nothing waits. With one printer it is the wide tile of today. The live tiles (Düse, Bett, Kammer) belong to the chosen tile. The order of urgency comes from tagwerk.ts. Warum: Answers "what does each printer do and what needs me" in one look and removes "P1S zeigen" together with findings DM1, DM5 and DM7. Today the second printer is three lines of 11 px text.
- **The plan as a band of the day** (Aufwand M): Above the list of the Druckplan one line per printer from now to +24 h: every job a block in the colour of its spool, the running one filling from the left, a blocked one hatched, the night shaded from sunset to sunrise (the weather has both), "now" as a thin amber line. A block under the pointer lights its row in the list. Inline SVG like WetterDiagramme.tsx, data from druckplan() as it is; it stands still in rest (no loop). Warum: The queue becomes something that fills and empties, as the design notes asked for, and "is it done before I go to bed, does the next one fit" is answered without reading four rows of times.

Nicht geprüft: A real Bambu connection: the demo state is built from the local prints, so DM8 is read in the code, not seen. The Bambu library controls ("Bambu-Bibliothek übernehmen", "laufend abgleichen") never appear in the demo nor without an account (isDemo, b.wid): not seen at all. The AMS field without live data (own workshop with an AMS device), two AMS units, more than two printers. Booking a result to the end, moving jobs in the queue, the history filters beyond one look, the maintenance companion ("Begleitung starten"), spare parts, the QR label. Contrast only roughly (computed colour against the median of the element's box): nothing fully visible was clearly under 4.5 to 1, but the method reads thin 11 px lines too low, so no contrast finding is claimed. The date field in the device sheet showed "11/20/2026": that is the test browser's locale, not judged. Night was looked at in pictures only (both worlds, both sizes), flows were run by day at 1920x1080. Phone, Safari, Firefox, the signed-in state, reader role, keyboard beyond the printer rows, reduced motion. Nothing in the repository was changed; no process is left running.


## Wetter (Desktop und Handy)

The weather world is in better shape than its surroundings suggest: every diagram plots exactly what it is fed (seven kinds of made-up weather, both shells, all lines and bars within 1.3 px, axes, now-line, wind arrows and sun texts correct), the state without a place and without solar is clean, and no view threw an error. What is weak is everything around the diagrams. First: a stored forecast is shown as "now" for hours and days (desktop "8,2 °C, klar" with a sun at night and three days later, the row "Heute" is last Friday, and the desktop never says the service is unreachable). Second: the phone page is five diagrams long and every scroll that starts on one leaves an hour chosen that only a tap on the same 6 to 12 px lets go; on the desktop the curve above the hour tiles runs on a different time scale than the tiles. Third: what the weather means for printing is thin and partly wrong (frost leads to "Filament trocken lagern", fog with 98 % and 35 °C heat lead to nothing, "Außenarbeit" is offered at -6 °C, the storm warning names 89 km/h while the diagram shows 106, warnings sit at the very end and their sign has contrast 1.00 in the light tone). Beside that: rain and solar values are read as "from this hour" although Open-Meteo delivers them for the preceding hour, so tiles and the solar window sit one hour late (rests on the documentation and the code, not on real data). The three things most worth doing: (1) never show old values as current and say plainly when the service is away, (2) tame touch on the phone diagrams and put curve and tiles on one scale, (3) replace the loose hints by answers to workshop questions built on the dew point (idea "Werkstattfragen"). Full report: (Arbeitsordner)/wetter/bericht.md

### wetter-1 · Old forecast is shown as the weather right now; desktop calls last Friday "Heute"

Schwere 3 von 3, Aufwand M, Welle **A**. Ort: Wetter, desktop (both formats) and phone, stored forecast while the weather service is not reachable (2 h, 9 h, 3 days, 8 days later)

- Beleg: 9 h later (21:40): desktop panel "Aktuell 8,2 °C, Überwiegend klar" with a sun, chips "UV 1,8", island sign "8 °C", while the diagram beside it reads 5,0 °C; phone hero shows a sun and 8 °C over the night background (bilder/c-handy-alt.jpg). 3 days later: desktop still 8,2 °C, the only mark is "vor 3 Tagen" in the faint foot and "Stand 12:30" without a date; hour tiles in the same view say "jetzt 7°, bedeckt, 70 %"; panel "7 Tage" labels the first stored day "Heute" (i === 0, Wetter.tsx:168) so on Monday "Heute" is Friday and three past days stay listed (bilder/d1920-alt-3d.k.jpg). 8 days later both shells still show 8 °C big. Desktop never writes that the service is unreachable when a stored forecast exists; the phone does, small. Texts of every state: a7.out, a7h.out.
- Vorschlag: One pure helper in src/lib/weather.ts (jetztWerte(data, now)): when current.time is older than about 90 minutes take the running hour of the forecast (temp, code, wind, humidity, isDay) and label it "laut Vorhersage"; when the forecast no longer reaches now, show no number but one sentence. Desktop "7 Tage": use the filtered list `tage` and compare dates (as the phone's TageZeilen does). A visible line "Stand Fr 12:30 · Wetterdienst nicht erreichbar" in both shells, date included when not today. Add a small test.
- Dateien: `src/lib/weather.ts`, `src/worlds/Wetter.tsx`, `src/mobile/MWetter.tsx`

### wetter-2 · Phone: scrolling over a diagram chooses an hour, and only a tap on the same 6 to 12 px lets it go

Schwere 2 von 3, Aufwand M, Welle **A**. Ort: Wetter, phone 390x844, views 24 h and 48 h (also Sonne & Strom)

- Beleg: A swipe up that begins on the temperature diagram scrolls the page by 225 px and leaves "Sa 01:00" chosen: all four diagrams then read 5,3 °C while the hero says 8 °C. Letting go needs a tap on the same hour (11.9 px wide in 24 h, 6.1 px in 48 h); a tap 9 px beside chooses the neighbour, a tap on the card title does nothing (output of a5.mjs; bilder/handy-touch-24h-nach-scroll.png). The page is five diagrams long (2462 px), so the thumb lands on one almost every time. Cause: onPointerDown chooses at once (WetterDiagramme.tsx:205-211, 236) and touch-action: pan-y lets the scroll run after it.
- Vorschlag: Choose only on a tap (decide at pointerup, moved less than 8 px) or after 8 px of sideways drag; drop a choice made in this gesture on pointercancel. While an hour is chosen show a small "jetzt" button (40 px target) at the end of the reading line that returns to now. Same for Saeulen and Sonnenbogen.
- Dateien: `src/ui/WetterDiagramme.tsx`, `src/styles/global.css`, `src/mobile/mobile.css`

### wetter-3 · Rain and solar values are shown one hour late (Open-Meteo gives them for the preceding hour)

Schwere 2 von 3, Aufwand M, Welle **A**. Ort: Wetter, both shells: hour tiles, solar window and Solarplanung, best hours, day line of the hourly diagrams

- Beleg: Open-Meteo documentation, column "Valid time": shortwave_radiation = preceding hour mean, precipitation = preceding hour sum, precipitation_probability and gusts likewise. The app treats the stamp as the start: solarplan.ts:82 and :105 integrate [t, t+1 h), bestPvWindow says so in its comment, the tile "13:00 · 75 %" and the pill "Sa 11:00 · 1,8 kW" read as "from then". Visible part of the same root: the day line is drawn half an hour before the 00:00 point, so at 23:50 the now-line (x 98.2) stands to the right of the day line (x 88.0), on the Saturday side (bilder/c-2350.jpg; pruef.mjs on mess-d1920-klar-11-132350.json); the bracket "Druckfenster" starts half a band before its time. Not measured against real data (service not reachable here).
- Vorschlag: One convention: instant values (temperature, wind, pressure, humidity) at the stamp; preceding-hour values (rain, risk, radiation, gusts) belong to the hour BEFORE the stamp. In solarplan.ts, bestHours, bestPvWindow and dryWindow take slot [t-1 h, t); tiles show the value of the next stamp for risk, amount and PV; in Verlauf draw the day line at the 00:00 point and bars in the hour before their stamp. scripts/solarplan-test.mjs moves with it.
- Dateien: `src/lib/solarplan.ts`, `src/lib/weather.ts`, `src/ui/WetterDiagramme.tsx`, `src/worlds/Wetter.tsx`, `src/mobile/MWetter.tsx`, `scripts/solarplan-test.mjs`

### wetter-4 · Desktop "Stunden": the temperature curve and the hour tiles under it run on different time scales

Schwere 2 von 3, Aufwand M, Welle **A**. Ort: Wetter, desktop 1920x1080 and 2000x993, tab Stunden

- Beleg: Curve: 25 hours from 11:00 inside its axis margin, one hour = 30.65 px, 12:00 at x 73. Tiles: 24 hours from 12:00 over the full width, 33.4 px each, 12:00 at x 17. The value above a tile belongs to an hour up to 1.7 tiles earlier: the diagram's "jetzt" stands over the tile 14:00, the label "9,5°" (15:00) over 16:00/17:00; pointing at the tile 17:00 puts the reading line 43 px away (a6.mjs; bilder/d1920-klar-stunden.k.jpg, bilder/d1920-sturm-hover-kachel.png).
- Vorschlag: Tiles and curve from the same hours on one grid: give Verlauf an option for fixed side margins (or let it report `links`), and give the tile row the same left margin and the same count (either 25 tiles with the past hour dimmed, or the curve from the running hour with back = 0). Then a tile sits exactly under its point and the hover line meets the tile.
- Dateien: `src/worlds/Wetter.tsx`, `src/ui/WetterDiagramme.tsx`, `src/styles/global.css`

### wetter-5 · What the weather means for printing is thin and partly wrong (frost, fog, heat, "Außenarbeit", Wohlfühlfaktor)

Schwere 2 von 3, Aufwand M, Welle **A**. Ort: Wetter, both shells: hints, time window, panel Aktuell; kinds frost, nebel, hitze

- Beleg: Frost at -13 °C gives "Filament trocken lagern" although frost air is the driest of the year. Fog with 96-100 % humidity and 35 °C heat give no word about printing (only UV -> "ASA für Außenteile"). The chip "Luftfeuchte 98 %" misleads: that air at 2.8 °C is 31 % in a 20 °C room, while the 29 % of the hot day are 69 % in a 20 °C cellar (Magnus formula). "Trocken & windstill für Außenarbeit" is offered at -6 °C, in fog and with wind up to 24 km/h (dryWindow, weather.ts:112 checks only rain, risk, daylight, wind < 25; bilder/c-rechts.jpg, bilder/c-rechts2.jpg). "Wohlfühlfaktor" reads 42 % on a fine day, 6 % in fog, 38 % in heat: a comfort formula around 21 °C applied to outdoor air, drawn as a pill that looks like a button (bilder/c-links.jpg).
- Vorschlag: Add pure taupunkt(temp, hum) and drinnen(temp, hum, 20) to src/lib/weather.ts with a test. Hints from the dew point: above 14 °C "Luft trägt viel Wasser: Rollen geschlossen halten, PETG/TPU/Nylon vor dem Druck trocknen", below 5 °C "Lüften trocknet die Werkstatt"; a heat hint from 30 °C (Drucker nicht in die Sonne, PLA-Teile). Remove the frost-to-filament sentence and the Wohlfühlfaktor (or replace it by the dew point). dryWindow: temperature at least 8 °C, humidity at most 85 %, wind under 15 km/h, or rename to "regenfrei".
- Dateien: `src/lib/weather.ts`, `src/worlds/Wetter.tsx`, `src/mobile/MWetter.tsx`

### wetter-6 · Storm warning names the first gust, not the strongest; today is called by its weekday; decimal point

Schwere 2 von 3, Aufwand S, Welle **A**. Ort: Wetter, both shells, hints from the forecast (storm, heavy rain, frost, heat)

- Beleg: "Sturmböen bis 89 km/h Fr., 13:00" while the wind diagram of the same view shows gusts to 106 km/h: weatherAlerts takes the first hour over 50 km/h (weather.ts:136; bilder/c-sturm.jpg, bilder/d1920-sturm-11-131240-stunden.k.jpg). "Frost -13 °C am Freitag" on Friday and "UV 8 am Mittwoch" on Wednesday (137-138; bilder/c-rechts.jpg, c-rechts2.jpg). "≈ 7.1 mm" and "≈ 10.3 mm" with a decimal point (toFixed, 135); "Fr., 13:00" beside "Fr 13:00" elsewhere.
- Vorschlag: Strongest gust of the next 24 hours with its span ("bis 106 km/h, heute 13 Uhr bis Sa 9 Uhr"); "heute"/"morgen" for the first two days; fmtNum and fmtDayShort for numbers and days. A small test file for weatherAlerts in the npm test chain.
- Dateien: `src/lib/weather.ts`, `package.json`

### wetter-7 · Warnings are the last thing on the page; in the light tone their sign cannot be seen

Schwere 2 von 3, Aufwand M, Welle **A**. Ort: Wetter, phone first screen and views 7 Tage / Sonne; desktop right column; light tone

- Beleg: Storm with gusts of 94 km/h and 46 mm of rain: the phone's first screen shows no warning (bilder/c-handy-erst.jpg); the card "Hinweise aus der Vorhersage" is the seventh card, about 2000 px down (bilder/c-handy-sturm-mitte.jpg), and is absent in the views 7 Tage and Sonne. Desktop: the last rows of the last panel on the right. Light tone: the warning bolt is #ffb547 on (198,195,184), contrast 1.00 to 1, measured from bilder/d2000-sturm-11-131240-hell-stunden.jpg (crop bilder/c-hell-rechts.jpg).
- Vorschlag: Show warnings as one line directly under the current weather in both shells (inside the hero card on the phone, in the panel "Aktuell" on the desktop), in every view; a tap leads to the hour in the diagram. Sign colours through var(--sym-warn, #ffb547) and var(--sym-info, …) set in bogenglas.css for the light tone instead of the inline literals in Wetter.tsx:184 and MWetter.tsx:112.
- Dateien: `src/mobile/MWetter.tsx`, `src/worlds/Wetter.tsx`, `docs/wasser-look/vorlage/bogenglas.css`, `src/styles/global.css`

### wetter-8 · Refresh gives no sign; loading and failure make claims that are not true

Schwere 2 von 3, Aufwand M, Welle **A**. Ort: Wetter, both shells: refresh button, state while loading, state after a failed request

- Beleg: Click on refresh with an answer that takes 4 s: nothing turns, the button is not disabled, no word, in both shells; a refresh that fails changes nothing at all on the desktop (a8.mjs). While loading and when the service was never reached the desktop panel on the right says "Keine geeigneten Stunden (≥ 0,5 kW, ≤ 60 % Regen) in 48 h" and offers "Solarfenster planen"; the phone writes "Keine Vorhersage verfügbar" under "Wetter wird geladen …" (a7.out, a7h.out). Phone, service never reached: the card has no button to try again, the desktop has one (bilder/c-handy-alt.jpg, right).
- Vorschlag: A flag for the running request (set around fetchWeather in App.tsx, kept beside the weather in the store or a small module): the refresh sign turns while it runs, the line then says "Stand gerade eben" or "nicht erreichbar, Stand 12:30". The right panel and the phone's day card say "wird geladen" or stay away without data. A retry button in the phone's error state.
- Dateien: `src/App.tsx`, `src/store.ts`, `src/worlds/Wetter.tsx`, `src/mobile/MWetter.tsx`

### wetter-9 · At 1920x1080 the rain risk in the hour tiles breaks into two lines

Schwere 2 von 3, Aufwand S, Welle **A**. Ort: Wetter, desktop 1920x1080, tab Stunden, any day with a risk of two wide digits

- Beleg: Tile 29.5 px wide: "75 %", "88 %", "92 %" wrap to "75" over "%" in 24 of 24 tiles (storm, snow, heavy rain); "31 %" just fits; at 2000x993 the tile is 31.4 px and nothing wraps (a4.mjs; bilder/c-sturm.jpg, bilder/c-kinds-stunden.jpg).
- Vorschlag: white-space: nowrap on that line and a narrow no-break space before the percent sign, or 10 px type for it inside .wx-haupt .hour; check both formats with a three-digit "100 %".
- Dateien: `src/styles/global.css`, `src/worlds/Wetter.tsx`

### wetter-10 · Right panel: a time without a name beside a sentence that contradicts it; eight pills that say "around noon"

Schwere 2 von 3, Aufwand S, Welle **A**. Ort: Wetter, desktop, panel "Beste Stunden & Zeitfenster"

- Beleg: "Heute 14:20–15:56 Uhr [Solarfenster planen]" does not say that it is the best window for the next print of the queue nor how much sun it gets; in fog and storm the next line reads "Keine geeigneten Stunden (≥ 0,5 kW, ≤ 60 % Regen) in 48 h" (bilder/c-rechts2.jpg, bilder/d1920-sturm-11-131240-stunden.k.jpg). The pills "Sa 11:00 · 1,8 kW, So 11:00 · 1,8 kW, Fr 12:00 · 1,7 kW …" are sorted by a tenth of a kW across three days (bilder/d1920-klar-stunden.k.jpg).
- Vorschlag: Name the line: "Sensorhalter v3 · heute 14:20–15:56 · bis zu 100 % Sonne" (plan.preset.name and the share are already computed). Join the best hours into spans per day, today first ("Fr 12–14 Uhr · bis 1,7 kW"), with a small pure helper beside bestHours; one sentence when there is none.
- Dateien: `src/worlds/Wetter.tsx`, `src/lib/weather.ts`, `src/ui/Solarplan.tsx`

### wetter-11 · Without solar the tab "Sonne" is a single flat UV curve under the title "Sonne & Strom"

Schwere 1 von 3, Aufwand S, Welle **A**. Ort: Wetter, desktop, tab Sonne with 0 kWp (every new workshop)

- Beleg: The tab is labelled "Sonne", the panel title stays "Sonne & Strom" (kopf.title, Wetter.tsx:21 and :117). The view fills the largest panel with one UV curve (in November at most 1,9), while the sun's arc stays 50 px high in the left column (bilder/c-ohne-solar.jpg).
- Vorschlag: Title follows the tab. In this view show the large Sonnenbogen (as the phone does) beside the UV curve, with daylight, change against tomorrow and the next change of light; the small arc in the left column can then give way to the numbers.
- Dateien: `src/worlds/Wetter.tsx`

### wetter-12 · Panel "Jahreszeit · Sommer" is cut at 1920x1080

Schwere 1 von 3, Aufwand S, Welle **A**, war schon als offen bekannt. Ort: Wetter, desktop 1920x1080, left column, season summer (also any season whose tips wrap)

- Beleg: The panel's content is 11 px taller than its place: the last line of the third tip ("… für große Drucke.") is half hidden; at 2000x993 the tips fit on one line each and nothing is cut (a4.mjs: "Jahreszeit · Sommer: cut 11px"; bilder/c-links.jpg, bottom).
- Vorschlag: Give the left column the room: shorten the panel "Aktuell" (it has an empty band above its foot) or lower the arc's stats, or cut each tip to one line with the full text in a title; measure all four seasons at 1920x1080.
- Dateien: `src/worlds/Wetter.tsx`, `src/lib/season.ts`, `src/styles/global.css`

### wetter-13 · Two of the five signs around the island often say nothing; numbers written two ways

Schwere 1 von 3, Aufwand S, Welle **A**. Ort: Wetter, desktop, chips around the island

- Beleg: At night "UV 0,0 · UV-Index", on dry days "0,0 mm · Niederschlag" (bilder/d1920-klar-11-132130-stunden.k.jpg, bilder/d1920-klar-stunden.k.jpg). The chip writes "1 022 hPa", the diagrams and the phone "1022 hPa". The 7-day columns write "10" above a column whose reading says "10,5 kWh".
- Vorschlag: Let the chips choose what is worth a sign: instead of UV at night the next sunrise or tonight's lowest value, instead of 0,0 mm "trocken bis Mo" or the next rain; one way to write hPa (zahl). Column labels with one decimal below 100.
- Dateien: `src/worlds/Wetter.tsx`, `src/ui/WetterDiagramme.tsx`

### wetter-14 · Small touch targets and missing keys in the weather

Schwere 1 von 3, Aufwand S, Welle **A**, war schon als offen bekannt. Ort: Wetter, phone hero card and view tabs; desktop tab row

- Beleg: Phone: the place link under the hero is 126x16 px in 11 px type, the refresh button 34x34 px, the view tabs 34 px high (a9.mjs). Desktop: ArrowRight on the tab row moves nothing (a6.mjs; listed as E8). Escape on a chosen hour lets go and the next Escape leaves the world, as designed.
- Vorschlag: Place link with a 40 px high hit area (padding, negative margin), refresh 40x40; arrow keys in the tablist of .wx-tabs (roving tabindex), in Wetter.tsx and MWetter.tsx.
- Dateien: `src/mobile/MWetter.tsx`, `src/mobile/mobile.css`, `src/worlds/Wetter.tsx`, `src/ui/Ort.tsx`

### Ideen

- **Werkstattfragen: the weather as three answers** (Aufwand L): First thing in the world, three answers instead of loose numbers. "Mit Sonne drucken": which print, which window, how much of it the sun carries. "Lüften & Filament": the dew point now, what the outside air becomes in a 20 °C room, the best hour to air in the next 24 hours, "Rollen zu" above 14 °C dew point. "Draußen lackieren und kleben": the first span that is dry, mild and calm. Pure rules in a new src/lib/werkstattwetter.ts with a test; on the desktop it replaces the panel "Beste Stunden & Zeitfenster", on the phone it is the second card. Warum: The owner's own list names "das Wetter als Antwort auf Werkstattfragen" as not yet explored (docs/Design-Weiter-2026-12.md). Today the world shows the outdoor humidity, which misleads (fog at 3 °C is dry air indoors), and never the one number that matters for filament. All data are already in the one Open-Meteo answer.
- **Wettersatz: one sentence of the day** (Aufwand M): Where "Aktuell. Präzise. Lokal." stands on the desktop and in the phone's hero card: one sentence made from the forecast, for example "Heute bis 10°, trocken, Sonne bis 16:23. In der Nacht Frost." or "Sturm bis Samstag früh, 46 mm Regen." A pure function wettersatz(data, now) from the day's highest and lowest value, the span of rain, the warnings and the next change of light, with a test. Warum: Readable at a glance: today a person collects the day from a panel, five chips, a row of tiles and the first row of "7 Tage". A sentence also carries the warnings to the top and gives the world a voice that changes every day, without any new picture.
- **Himmelsband: the time axis in the colours of the sky** (Aufwand M): Every hourly diagram, and the row of hour tiles, lie on a thin band coloured like the sky of that hour: night blue, dawn, day, dusk from sunrise and sunset, dimmed by cloud cover, with small rain marks. It replaces the grey night rectangles and puts tiles and curve on one visible scale. Warum: The grey night blocks are heavy in the light tone and say little; a band ties the diagrams to the Wolkenmeer behind them and shows "when is it light, when does it rain" before any axis is read. One gradient per plot, no loop, no picture.

Nicht geprüft: Real Open-Meteo data (the finding about values one hour late rests on its documentation and the app's code, not on a measurement); Safari, Firefox and a real phone (touch was sent through Chromium's touch events); tablets and widths between phone and desktop; days when the clocks change; the last two days of a forecast (short hour rows); a signed-in or shared workshop; the workspace "echt" WITH a place (only without); the place search and the sheet "Ort" (geocoding is blocked here); weather outside this world (top bar, Start, Heute, Tageskarte, hints); contrast of small type on the glass (only the warning sign was measured); the look of the line-drawing animations (pictures were taken with reduced motion; only "nothing in the diagrams loops" was checked with motion on); timings. Nothing in the repository was changed; all scripts, outputs and pictures are in (Arbeitsordner)/wetter/ (full screenshots converted to JPG to save disk).


## Die Handy-Hülle

The phone shell is in good shape at its base: no sideways overflow on any page from 320 to 820 px wide, no errors, header and tab bar targets at 44 px or more, safe areas handled, all text fields 16 px, sheets close on browser back, and small text on cards reads well in dark and light by day and night. The weak spots are in how it behaves, not how it looks. The three things most worth doing: (1) the Start tab shows nothing of the workshop on its first screen, because the running print begins one pixel below the fold at 390x844; (2) history is wrong in two places, since search is not a history entry (back leaves the app or moves the page behind it) and the back chips push instead of going back; (3) a tick or skip on Heute cannot be undone there, and rows that look the same are sometimes tappable and sometimes dead with cut text. After that come the larger screens: a tablet in portrait gets the phone layout stretched to one 790 px column, a phone in landscape keeps only 265 px for content, and a tablet in landscape gets the scrolling desktop stage where each world starts below the fold. Smaller items are page-level tabs and pills at 34 px, 11 px secondary text everywhere outside the opened project, add buttons at the end of long lists, and no scroll-to-top on the active tab. Full report: (Arbeitsordner)/handy/bericht.md.

### H1 · Start shows nothing of the workshop on the first screen

Schwere 3 von 3, Aufwand S, Welle **B**. Ort: Phone, Start tab, 390x844 / 360x640 / browser tab 390x664, demo, by day

- Beleg: Measured block positions at 390x844: fold (top of tab bar) y 777; card of the day 72–437, Spruch des Tages 449–635, islands 647–766, 'Läuft gerade' 778–921, 'Als Nächstes' 933–1183. The running print (46 %, done 14:20) starts 1 px below the fold; at 360x640 (fold 573) and 390x664 (fold 597) even the islands are below it. By day the first screen is clock, weather, season tile and a quote; only at night the quote card becomes the Tagwerk. Script (Arbeitsordner)/handy/start.mjs; pictures (Arbeitsordner)/handy/gang/390-dunkel-tag/start-1.png and (Arbeitsordner)/handy/gang/360-dunkel-tag/erste-a.png
- Vorschlag: In MStart order the blocks by state: when a print runs or a result is due, the 'Läuft gerade' card comes directly under the card of the day and the quote card moves under the islands. Smaller variant: the season tile of the card of the day shows the running print while one runs.
- Dateien: `src/mobile/Mobile.tsx`, `src/ui/Tageskarte.tsx`

### H2 · Search is not a history entry: back leaves the app or moves the page behind it

Schwere 3 von 3, Aufwand S, Welle **B**. Ort: Phone, any tab, search drop in the header

- Beleg: Search opened as the first action, then browser back: the page ends on about:blank (an installed app would close). Search opened later, then back: the search stays open and the page behind it changes (#/start became #/druck). Sheets handle the same case correctly. Logs (Arbeitsordner)/handy/zurueck/log.json ('back on search') and (Arbeitsordner)/handy/zurueck/log2.json ('back with search open (fresh)'); picture (Arbeitsordner)/handy/zurueck/suche-nach-zurueck.png
- Vorschlag: Treat ui.commandOpen in src/lib/verlauf.ts like an open sheet: push one marked entry when the search opens, close the search on popstate, take the entry back out when it closes by itself.
- Dateien: `src/lib/verlauf.ts`, `src/ui/CommandBar.tsx`

### H3 · Back chips '← Projekte' and '← Mehr' push a new entry instead of going back

Schwere 2 von 3, Aufwand S, Welle **B**. Ort: Phone, opened project, Material, Archiv

- Beleg: Project list → project → tap '← Projekte' → browser back: the project is open again (history length 4 → 5). Same with '← Mehr' on Material: back returns to Material. Also the Material island on Start leads to a page whose chip says '← Mehr', a page the person never visited. Code: navigate() at src/mobile/Mobile.tsx:324 and :418. Log (Arbeitsordner)/handy/zurueck/log.json
- Vorschlag: Keep a small stack of visited hashes in src/router.ts; the chip calls history.back() when the entry before is the page it names, otherwise location.replace to that page.
- Dateien: `src/mobile/Mobile.tsx`, `src/router.ts`

### H4 · A tick or a skip on Heute cannot be taken back there

Schwere 3 von 3, Aufwand S, Welle **A**. Ort: Phone, Heute tab (same store actions on the desktop)

- Beleg: Ticking a task: the row disappears, count 6 → 5, no toast, no 'Rückgängig'. Skipping: same, 5 → 4. Heute lists no done or skipped tasks. The ticked task can only be found again in the project's task sheet; a task without a project ('ABS Grau nachbestellen · einkauf') has no such place on the phone. toggleTask, skipTask and toggleMaintenance are not in the wrap() list at src/store.ts:472-488. Script (Arbeitsordner)/handy/haken.mjs; pictures in (Arbeitsordner)/handy/haken/
- Vorschlag: Register wrap('toggleTask') for the direction open → done, wrap('skipTask') and wrap('toggleMaintenance') with the texts 'Aufgabe erledigt', 'Aufgabe übersprungen', 'Wartung abgehakt', so the toast with 'Rückgängig' appears. No own toast afterwards.
- Dateien: `src/store.ts`

### H5 · Rows look alike whether they open something or not; dead rows cut their text

Schwere 2 von 3, Aufwand M, Welle **B**. Ort: Phone, Start ('Läuft gerade', 'Als Nächstes'), Heute (tasks, printers, appointments), opened project (prints)

- Beleg: Tappable without any sign: 'Läuft gerade' row on Start, 2 printer rows on Heute, 3 print rows in the project. Tappable with an arrow: Projekte 5, Mehr 12, Material 9, Archiv 2. Same look but dead: 3 'Als Nächstes' rows, 3 appointment rows, and a tap on a task title on Heute does nothing. Two of three 'Als Nächstes' rows and one appointment end in dots ('Überfällig · P1S: Druckbett rein…', 'Garten: Bewässerungshalter …') with no way to read the rest. Numbers in (Arbeitsordner)/handy/fein/log-dunkel-tag.json (keys 'rows …'); picture (Arbeitsordner)/handy/gang/390-dunkel-tag/crop-alsnaechstes.png
- Vorschlag: Every row that opens something gets the IChevR arrow. 'Als Nächstes' rows become tappable (print → print sheet, maintenance → device sheet, task → its project, appointment → Heute) and wrap to two lines instead of cutting. A tap on a task title on Heute opens its project.
- Dateien: `src/mobile/Mobile.tsx`, `src/mobile/mobile.css`

### H6 · Tablet in portrait gets the phone shell stretched to one wide column

Schwere 2 von 3, Aufwand M, Welle **B**. Ort: Tablet portrait 820x1180 and 768x1024, all pages

- Beleg: Both sizes match MOBILE_QUERY (src/ui/Lazy.tsx:83) and show the phone layout at full width: one column 790 px wide, progress bars about 700 px long, buttons about 580 px wide, 11 px secondary text across the whole width, three cards stacked that would fit side by side. Nothing overflows or breaks. Pictures (Arbeitsordner)/handy/gang/tablet-820/erste-a.png and (Arbeitsordner)/handy/gang/tablet-820/erste-b.png
- Vorschlag: From 700 px width .m-main becomes a two-column grid; the card of the day, the islands, the project head and the weather tab row span both columns. New file src/styles/runde/handy-breit.css, loaded through src/styles/runde/index.css.
- Dateien: `src/styles/runde/index.css`, `src/mobile/mobile.css`, `src/mobile/Mobile.tsx`

### H7 · A phone in landscape is hardly usable

Schwere 2 von 3, Aufwand M, Welle **B**. Ort: Phone landscape 844x390, all pages

- Beleg: Header 62 px plus tab bar 67 px leave 265 px (68 %) for content. Start shows the upper half of the card of the day and nothing else. Page lengths in screens: Start 3.9, Heute 3.5, project 6.6, Wetter 7.1, Mehr 6.5, Material 5.3. The manifest allows rotation (public/manifest.webmanifest: "orientation": "any"). Picture (Arbeitsordner)/handy/gang/quer-844/erste.png
- Vorschlag: For (orientation: landscape) and (max-height: 500px): the tab bar becomes a 56 px rail on the left edge with icons, the header scrolls with the page, cards use the two-column grid of H6. Cheapest alternative: set the manifest to portrait, which helps only the installed app.
- Dateien: `src/mobile/mobile.css`, `src/styles/runde/index.css`, `public/manifest.webmanifest`

### H8 · Tablet in landscape: the desktop stage scrolls and each world starts below the fold

Schwere 2 von 3, Aufwand M, Welle **B**. Ort: Tablet landscape 1024x768 and 1180x820 (also any window under 1431x821), Heute, Material, opened project

- Beleg: These sizes get the desktop stage in its narrow form (src/styles/global.css:1035). First screen of Heute: the island, a 'Guten Tag' card and the quote card; tasks start around y 800 (stage 1567/616 px = 2.5 screens). An opened project shows only its island, the head is cut by the dock. The quote card repeats on every world, including inside a project. On the project page 8 of 24 touch targets are under 32 px. Pictures (Arbeitsordner)/handy/tablet-quer/1024.png and (Arbeitsordner)/handy/tablet-quer/gerollt.png
- Vorschlag: In that media block cap the island on worlds other than Start (about 30vh), show the quote card only on Start, and give coarse pointers the 40 px button sizes.
- Dateien: `src/styles/global.css`

### H9 · Tapping the active tab does nothing; a page forgets its scroll position on back

Schwere 2 von 3, Aufwand S, Welle **B**. Ort: Phone, long pages: Wetter (3 screens), Mehr (2.8), opened project (2.9)

- Beleg: Wetter scrolled to 900, tap 'Wetter' again: scrollTop stays 900. Leaving a scrolled page and returning with browser back opens it at 0 (.m-main is remounted with key, src/mobile/Mobile.tsx:191). Closing a sheet keeps the position (1100 stayed 1100). Log (Arbeitsordner)/handy/zurueck/log2.json
- Vorschlag: In go() (Mobile.tsx:177) a tap on the active tab scrolls .m-main to the top (smooth, instant with reduced motion). Remember scrollTop per hash in a Map and restore it on popstate only, not on a tab tap.
- Dateien: `src/mobile/Mobile.tsx`

### H10 · Add buttons stand at the end of their lists

Schwere 2 von 3, Aufwand S, Welle **B**. Ort: Phone, Material ('Neue Rolle'), Mehr ('Gerät hinzufügen', 'Werkzeug anlegen'), Projekte ('Neues Projekt')

- Beleg: With the demo's 9 spools 'Neue Rolle' sits at y ≈ 1260, 1.6 screens down; 'Gerät hinzufügen' at y ≈ 1290 and 'Werkzeug anlegen' at y ≈ 1700 on Mehr. The distance grows with the list. Picture (Arbeitsordner)/handy/gang/390-dunkel-tag/lang-b.png
- Vorschlag: Card (Mobile.tsx:46) gets an onAdd prop that shows a round glass '+' (44 px) in the card head next to the count. The long button at the end stays only while the list is empty.
- Dateien: `src/mobile/Mobile.tsx`, `src/mobile/mobile.css`

### H11 · Page-level tabs, filter pills and head arrows are under 40 px

Schwere 2 von 3, Aufwand S, Welle **B**. Ort: Phone 390x844: Wetter, Material, Mehr, opened project, Start

- Beleg: Weather views '24 h / 48 h / 7 Tage / Sonne & Strom' are 34 px high (src/mobile/mobile.css:101 asks for 40; docs/wasser-look/vorlage/mobil.css:241 sets 34 for every .tabs). Material filter pills 34 (mobil.css:240), 'Plan / Historie' 36 (:239). The 'alles anzeigen' arrow in card heads is 34x34 (8 on a project page; the head is 34 px and not tappable). Skip and bin 36x36, '+ Liste' and 'Start' 35 high, 'Spruch des Tages ⇌' 141x13, 'Ort ändern' 30x14.5 and 126x16. Lists per run under key 'small' in (Arbeitsordner)/handy/gang/390-dunkel-tag/mess.json
- Vorschlag: Sizes in the app's stylesheet, not the look: in src/styles/runde/ set min-height 42px for '.m-shell .m-main .tabs.tabs > button', '.pills > button.pill' and '.seg.seg > button'; make the whole h3 of a card with onMore the button (min-height 44); '.m-row .btn--icon' 40x40; give the flip control a 44 px hit area by padding. Tabs inside sheets keep 34 px.
- Dateien: `src/styles/runde/index.css`, `src/mobile/Mobile.tsx`, `src/mobile/mobile.css`

### H12 · Secondary text is 11 px on every page except the opened project

Schwere 1 von 3, Aufwand S, Welle **B**. Ort: Phone, Heute, Projekte, Wetter, Mehr, Material, tab bar

- Beleg: Characters at 11 px per page: Heute 263 (project and due time under each task), Wetter 581 plus 184 at 10.5 px, Mehr 450, Projekte 90 (stage and percent). Tab labels 11 px, stat labels 10 px. The 12 px floor from the last round applies only to the opened project (src/styles/runde/handy-projekt.css:39). Numbers under key 'sizes' in (Arbeitsordner)/handy/gang/390-dunkel-tag/mess.json
- Vorschlag: Apply the same floor to all of .m-main ('.m-shell .m-main .xs { font-size: 12px }'), stat labels to 11 px; then check rows for new line breaks at 360 px.
- Dateien: `src/styles/runde/handy-projekt.css`, `src/mobile/mobile.css`

### H13 · Cut text at narrow widths and in the empty workshop

Schwere 1 von 3, Aufwand S, Welle **B**. Ort: Phone 390 (empty workshop, Mehr), 360 (Wetter, Mehr), project sheet title

- Beleg: Empty workshop at 390 px: two tiles on Mehr read 'Noch nichts abges…' and 'Noch keines angel…' ((Arbeitsordner)/handy/gang/leer-390/erste-b.png). At 360 px the weather foot ends 'Stand 12:30 · Open-M…' and the print plan cuts 'Sensorhalter v3 (AS…'. The project sheet title is cut: 'Sensorhalter Garten · Tageb…' ((Arbeitsordner)/handy/zurueck/rest.png).
- Vorschlag: Shorter tile words for the empty state ('Noch leer'); let the weather foot wrap or drop the source at narrow widths; let print plan names wrap to two lines; put the tab name first in the sheet title.
- Dateien: `src/mobile/Mobile.tsx`, `src/mobile/MWetter.tsx`, `src/ui/Druckplan.tsx`

### H14 · Small rough edges: hour strip without scroll hint, toast over the shopping field, pale open check in light tone

Schwere 1 von 3, Aufwand S, Welle **B**. Ort: Phone, Wetter, Material, Heute (light)

- Beleg: The hour strip scrolls sideways (1386 of 332 px) with no fade and no half cell at the edge. The toast (y 704–758) covers the 'Was fehlt?' field and 'Dazu' while it shows ((Arbeitsordner)/handy/zurueck/toast.png). In the light tone an open check is a pale dimple without an edge ((Arbeitsordner)/handy/gang/390-klar-tag/crop-aufgaben.png).
- Vorschlag: A mask fade on the right edge of .m-hours; lift the toast above the last field or shorten it on Material; give the open check a 1 px inner ring in the light tone (look file, checks section of kern.css).
- Dateien: `src/mobile/mobile.css`, `docs/wasser-look/vorlage/kern.css`, `src/ui/Toast.tsx`

### Ideen

- **Jetzt-Streifen: the running print on every tab** (Aufwand M): While a print runs, a slim glass strip sits above the tab bar on every tab: printer, name, percent, 'fertig 14:20' and a thin bar. A tap opens the print sheet. When the time is up it turns amber and says 'Ergebnis buchen'. Nothing moves but the bar. Warum: The one live fact of a printing workshop is always one glance away, which also fixes the empty first screen of Start. It feels alive and stays calm.
- **The islands on the phone say what is going on** (Aufwand M): The carousel on Start carries the same wooden status signs as the desktop islands ('6 Aufgaben offen', '46 %, noch 1 h 40', 'ABS Grau fast leer', '9 °C, Überwiegend klar'), and the Druck island lights up while printing. Move the 'stand' computation out of src/App.tsx:200-213 into src/lib/tagwerk.ts and use it with lebenszeichen() in IslandNav. Warum: On the phone the islands are only pretty links that repeat the tab bar. With signs they become a second, living overview, and the phone matches the desktop.
- **Each tab has its island** (Aufwand M): A small island (about 96 px, existing day and night pictures) peeks over the top right corner of the first card on Heute, Projekte, Wetter, Mehr, Material and Archiv; on Heute it carries the real clock (Inseluhr). It overlaps the card's corner, so it costs no height, and scrolls away with the page. Warum: The islands are the app's signature, but on the phone they appear only on Start and inside a project. Every tab would get the identity of its world.

Nicht geprüft: No real phone, no Safari, no Firefox; Chromium headless with software graphics only. Timing and smoothness of tab changes could not be judged (one screenshot took about 400 ms); the frames show no empty or dark state in between. Not checked: the on-screen keyboard, rotation with a sheet open, pull-to-refresh (overscroll-behavior is 'auto' on html, body, .m-shell and .m-main, effect on a device unknown), long press and text selection, reduced motion, larger system text, screen reader order. Not checked: the signed-in state (shared workshop, reader role, Bambu live with a real printer), the first-visit welcome, the private gate. Sheets were only measured in passing (settings, hints, device, project); inside the device sheet two bins are 22x22. Contrast was sampled from pictures by percentiles for 14 texts per tone, not page-wide; dark night was not sampled. Weather diagrams and the content of Material and Archiv were left to other critics. The 'Bilder' card of the demo project shows two placeholder tiles because the demo files carry no picture data; not judged.


## Bedienung quer durch die App

Much of what CLAUDE.md still lists as open is in fact built and works at 1e858b8: the search is a proper combobox (E4), Ctrl+Z and the paused 8 s exist (E5), forced colours show the chosen thing, sliders and progress (E9), and from 150 % zoom a flowing layout takes over (E1). Reduced motion is clean (0 running animations at rest, islands jump instead of flying), and no control is reachable by mouse only. The holes that remain are concrete. Most worth doing: (1) "Rückgängig" is one step deep, so a second deletion inside the 8 s makes the first one final, and with a sheet open the button cannot be reached by keyboard at all. (2) On a 1366×768 laptop, in a 1280×720 window and on the owner's own screen at 125 %, every world opens with scenery, title and quote and 0 to 44 px of content, with no scrollbar or hint; zoom 110/125 % on 1920×1080 changes nothing in the panels, and on 2000×993 63 to 81 % of panel characters render under 12 px. (3) The search finds wrong things (every version matches "final" and "beste"), ranks history above the thing itself, forgives no typo, has no way to Start and knows only eight commands although the chip says "Befehl eingeben". Further: in the light tone the focus ring is white on white on dock, search and islands; the Tab order starts on the islands and ends on the dock; the hint badge never reaches zero. Full report with tables and picture paths: (Arbeitsordner)/bedienung-quer/bericht.md (line numbers refer to the working tree at 58bf9ec).

### BQ1 · "Rückgängig" is one step deep: a second deletion makes the first one final

Schwere 3 von 3, Aufwand S, Welle **B**. Ort: Desktop, Material (shopping list), any world; both workspaces

- Beleg: t18.mjs: remove "ABS Grau 1 kg", then "M3 Einpressmuttern" within 8 s. First Ctrl+Z restores only "M3 Einpressmuttern", second Ctrl+Z does nothing, "ABS Grau 1 kg" is gone (list after 1st and 2nd Ctrl+Z: ['M3 Einpressmuttern']). Tasks, shopping entries and maintenance items have no bin. Cause: a single undoSnap, src/store.ts:186, undo at :210.
- Vorschlag: Chain while the hint is up: if a new undoable action starts from the state the last one left (`after`), keep the OLDER `data` and count; the hint reads "2 entfernt · Rückgängig" and restores both at once. Same all-or-nothing rule, no stack to manage. Add a case to the store tests.
- Dateien: `src/store.ts`, `src/ui/Toast.tsx`

### BQ2 · With a sheet open, "Rückgängig" cannot be reached by keyboard; on the page it is the last Tab stop and Ctrl+Z is named only in a tooltip

Schwere 3 von 3, Aufwand S, Welle **B**, war schon als offen bekannt. Ort: Desktop 1920×1080, opened project → sheet "Aufgaben" (also Dateien, device sheet); Material

- Beleg: t6.mjs: task deleted with Enter inside the sheet, hint appears (bilder/toast-im-bogen-k.jpg). Ctrl+Z does nothing (shortcut is off while a sheet is open, src/App.tsx:169-175), 60 Tab presses never reach the button (focus circle of src/ui/Sheet.tsx:110-116). On the page: 10 Tab presses from the removed row to the button, inside 8 s. Ctrl+Z works there but is only in `title` (src/ui/Toast.tsx:84). E5 is otherwise built: the time stops under pointer and focus (still there after 10 s).
- Vorschlag: (a) Let Ctrl+Z work with an open sheet when the focus is not in a text field and the hint offers undo. (b) Put the hint's button into the sheet's Tab circle after its last control. (c) Show the key in the hint: "Rückgängig" plus a small kbd "Strg Z".
- Dateien: `src/App.tsx`, `src/ui/Sheet.tsx`, `src/ui/Toast.tsx`, `src/styles/global.css`

### BQ3 · Laptop, small window, zoom from 125/150 %: every world opens with scenery, title and quote, and no content

Schwere 3 von 3, Aufwand M, Welle **B**. Ort: Desktop flowing layout: 1366×768, 1280×720 (=150 % on 1920×1080), 1600×794 (=125 % on the owner's 2000×993); all worlds but Start

- Beleg: t22.mjs: room between the bars 625/577/651 px, the scene is fixed at 940×529 px, the first panel with content starts at y 671 to 1054, i.e. 0 to 18 px (1366×768), 0 px (1280×720), 0 to 44 px (1600×794) of content on the first screen. A world is 2.2 to 3.3 screens long, scrollbar width 0, the scroll hint is hidden. Pictures: bilder/zoom-laptop-1366-druck-k.jpg, bilder/zoom-1920-150-heute-k.jpg (scrolled: bilder/zoom-1920-150-heute-unten-k.jpg reads well). Rules: src/styles/global.css:1033-1075 (`.feld-spruch { order: -1 }`, frame `width: min(94vw, 940px)`).
- Vorschlag: Outside Start make the scene a strip (frame at most 40 % of the room, e.g. width: min(94vw, calc((100vh - 152px) * .4 * 16 / 9))), move the quote card to the end (order: 99), bring the world's main panel first, and show a thin scrollbar or the existing scroll hint. One block in global.css; check with scripts/wasser/bedienung.mjs afterwards.
- Dateien: `src/styles/global.css`

### BQ4 · Zoom 110 % and 125 % change nothing in the panels; on the owner's 2000×993 screen most panel text is under 12 px

Schwere 2 von 3, Aufwand M, Welle **B**, war schon als offen bekannt. Ort: Desktop fixed layout, 1920×1080 at 110/125 %, 2000×993 at 100/110 %

- Beleg: zoom.txt: 1920×1080 at 125 % → --ui-scale 0.800, panel text 9.6 CSS px × 1.25 = 12.0 device px, identical to 100 %; only top bar and dock grow (bilder/zoom-1920-125-heute-k.jpg). t20.mjs, share of visible characters in the panels: 2000×993 (scale 0.919) 24 to 39 % under 11 px and 63 to 81 % under 12 px; 1920×1080 4 to 10 % and 27 to 42 %. Smallest 8.5 to 10 px ("noch 1 h 40 min · X1C", AMS percentages, table heads). Formula: src/App.tsx:96, applied as zoom at src/styles/global.css:415. E1 is fixed from 150 % on (flowing layout).
- Vorschlag: (a) When the browser is zoomed (outerWidth / innerWidth ≥ 1.08) switch to the flowing layout instead of shrinking: set an attribute on <html> and let the narrow-desktop block answer to it too. (b) Do not let the scale fall below 0.96 between 940 and 1080 px height; take the missing 40 px from the bottom row. Re-check 1920×1080 and 2000×993 for overlaps.
- Dateien: `src/App.tsx`, `src/styles/global.css`

### BQ5 · Search finds wrong things and ranks the thing itself below its history

Schwere 2 von 3, Aufwand S, Welle **B**. Ort: Desktop, command bar (Strg+K), Beispiel-Werkstatt

- Beleg: suche.json (130 queries, t3.mjs). Every version carries the fixed keywords "beste aktuell final" (src/lib/search.ts:12): "final" lists 8 versions of which 3 are final, "beste" lists a version marked "verworfen". "druck": 1. task "Druckbett P1S reinigen", 2. history line of an archived project, 3. "Drucker anlegen", 4. "Gehe zu 3D-Druck", 5. the running print (bilder/cmd-druck-klar-tag-nah.png). "v2": six history lines before project and versions. Groups come in the order of their best hit, so the order changes with each letter.
- Vorschlag: Drop the fixed words (the status is in the keywords already). Weight by kind (world and action 1.3; project, roll, device, running print 1.2; task 1; version 0.9; history 0.6). Fixed group order. Extend scripts/suche-test.mjs with these cases.
- Dateien: `src/lib/search.ts`, `scripts/suche-test.mjs`

### BQ6 · Search forgives no typo, has no way to Start and knows eight commands

Schwere 2 von 3, Aufwand M, Welle **B**. Ort: Desktop, command bar, both workspaces

- Beleg: suche.json: 0 hits for "wettr", "weter", "gehause", "bewasserung", "schlussel", "x12" (bilder/cmd-nichts-k.jpg); "aufgabe" 6 hits, "aufgaben" 0; "start" and "gehe zu start" 0. The chip says "Befehl eingeben", yet 0 hits for hinweise, standort, weitra, dunkel, hell, erscheinungsbild, sicherung, backup, datenschutz, tastatur, hilfe, druckplan, solar, jahrbuch, etikett, eingang, bereich, meine werkstatt, idee festhalten, rückgängig. Only 8 entries in the group Aktionen (src/lib/search.ts:17-24). Umlaut spellings (ä/ae, ß/ss) work.
- Vorschlag: (a) A word of 4+ letters also matches with one edit at a lower score; ignore a trailing n/en/e/s. (b) Add "Gehe zu Start" and about a dozen actions that only open what exists: Hinweise, Ort ändern, Werkstatt wechseln, Hell/Dunkel/Automatisch (setSettings), Daten sichern, Datenschutz, Idee festhalten, Druckplan, Rückgängig (when offered).
- Dateien: `src/lib/search.ts`, `src/ui/CommandBar.tsx`, `scripts/suche-test.mjs`

### BQ7 · In the light tone the focus ring is white on white: dock, search, islands, "Scrollen zum Erkunden"

Schwere 2 von 3, Aufwand S, Welle **B**. Ort: Desktop 1920×1080, Erscheinungsbild Hell, by day; Start and all worlds

- Beleg: walk-klar-tag-start.txt: changed pixels around the focused control and their median contrast against the resting picture: dock entries 34 to 368 px at 1.3:1 (dark tone 1260 to 1310 px at 2.3:1), Einstellungen 1.3:1, islands 1.4 to 1.65:1. Ring colour there is rgba(255,255,255,.92) (docs/wasser-look/vorlage/desktop.css:298); the petrol ring reaches only the top bar chips and the sheets. Pictures: bilder/fokus-dock-hell-dunkel.jpg (top light, bottom dark), bilder/fokus-b.jpg. On islands the ring is a thin white rectangle around the picture box, weak on the pale sky in the dark tone too (2.1:1).
- Vorschlag: Under [data-wa-ton="klar"] give .dock button, .topbar__search, .scroll-hint and .island the petrol focus ring that bogenglas.css already defines for the light tone; then uebernehmen.mjs and desktop.mjs pruefen. For the islands see the idea "Fokus als Laterne".
- Dateien: `docs/wasser-look/vorlage/bogenglas.css`, `docs/wasser-look/vorlage/desktop.css`

### BQ8 · Tab order starts on the islands and ends on the dock, zigzags in the opened project; the number keys are invisible; one stop shows no focus

Schwere 2 von 3, Aufwand M, Welle **B**. Ort: Desktop 1920×1080, all worlds, keyboard only

- Beleg: walk-dunkel-tag-1920.txt: document order is islands (5 to 6 stops), top bar, panels, quote card, dock; the dock is stop 17 (Start) to 44 (3D-Druck). Opened project, stops 21 to 37: Versionen (left), Material (left), Dateien (right), Drucke (right), Aufgaben (left), Bilder (right). Keys 0 to 6 and the arrows of the project carousel work, but `.dock button kbd { opacity: 0 }` (src/styles/global.css:161), only a tooltip names them. 3D-Druck: the body of "AMS · X1C" overflows by 4 px (145/149), Chromium makes it a Tab stop and its ring is clipped: one Tab with no visible focus (bilder/fokus-c.jpg, t16.mjs).
- Vorschlag: Render the dock right after the top bar and the islands after the panels (both are absolutely placed, nothing moves). In ProjektInnen render the left column, then the right. Show the digits in the dock on :focus-within. Remove the 4 px overflow in the AMS panel and give .panel__body:focus-visible an inner ring (outline-offset: -3px).
- Dateien: `src/App.tsx`, `src/scene/Stage.tsx`, `src/worlds/ProjektInnen.tsx`, `src/styles/global.css`, `src/ui/BambuLive.tsx`

### BQ9 · Hints: the number never goes away, the order is by origin, rows do not say where they lead

Schwere 2 von 3, Aufwand M, Welle **B**. Ort: Desktop, bolt in the top bar and sheet "Hinweise", Beispiel-Werkstatt

- Beleg: t11.mjs, bilder/hinweise-bogen-k.jpg: 7 hints in the order Achtung, Konflikt, Achtung, Hinweis, Hinweis, Hinweis, Achtung. Three are standing states (Abschluss vorschlagen, Rolle fast leer, Druck im Eingang); only printer messages can be put away (`dismiss` only at src/ui/Hinweise.tsx:51), so the badge shows 7 every day. "Material fehlt" and "Fehldruck ohne Folgeaufgabe" open the project top, "Druck im Eingang" the world 3D-Druck, nothing is marked. Quiet hours and the modes work as described.
- Vorschlag: Sort bad → warn → info. "Später" on every row (kept in this browser for 7 days, like the printer marks). The badge counts what is new since the sheet was last opened; the rest is a quiet dot. A chevron and one word per row (Projekt, Rolle, Eingang). "Fehldruck ohne Folgeaufgabe" gets the button "Aufgabe anlegen" (addTasks).
- Dateien: `src/ui/Hinweise.tsx`, `src/lib/hinweiszeiten.ts`, `src/styles/global.css`

### BQ10 · A search result that belongs to a project drops you at the top of the project

Schwere 2 von 3, Aufwand S, Welle **B**. Ort: Desktop, command bar: groups Aufgaben, Versionen, Historie

- Beleg: t4.mjs step 6: "Grat an den Clips entfernen" (task) → #/projekte/p-bewaesserung, no sheet, nothing marked; "v3" (version) and "Finaldruck in ASA Weiß" (history) → #/projekte/p-sensorhalter only; a task without project → #/heute, unmarked. Prints, rolls and devices open world plus sheet. After Enter the focus is on <body>.
- Vorschlag: Open the matching tab of the project sheet: task → Aufgaben, version → Versionen, history → Tagebuch. src/lib/eintragZiel.ts already leads to an entry and can be reused.
- Dateien: `src/lib/search.ts`, `src/lib/eintragZiel.ts`

### BQ11 · Screen reader names: "Offen", "Offen", "Offen"

Schwere 2 von 3, Aufwand S, Welle **A**. Ort: Desktop and phone: Heute, 3D-Druck, opened project, device sheet

- Beleg: walk-dunkel-tag-1920.txt: on Heute five stops named "Offen" and five "Überspringen", in the opened project four "Alles anzeigen". Check falls back to "Offen"/"Erledigt" without a label (src/ui/Glass.tsx:42); 10 of 12 uses pass none: src/worlds/Heute.tsx:86 and :127, src/worlds/Druck.tsx:170, src/ui/Wartung.tsx:31, src/worlds/ProjektInnen.tsx:135, src/forms/ProjektDetail.tsx:34 and :58, src/mobile/Mobile.tsx:270/363/367. "Überspringen" is a title only (src/worlds/Heute.tsx:91), "Alles anzeigen" too (src/worlds/ProjektInnen.tsx:54). Not heard with a real screen reader.
- Vorschlag: Pass label with the task or maintenance title ("<Titel>: als erledigt markieren"), aria-label with the task name on Überspringen and with the panel name on "Alles anzeigen".
- Dateien: `src/worlds/Heute.tsx`, `src/worlds/Druck.tsx`, `src/ui/Wartung.tsx`, `src/worlds/ProjektInnen.tsx`, `src/forms/ProjektDetail.tsx`, `src/mobile/Mobile.tsx`

### BQ12 · Search, small things: ten headings for ten rows, cut placeholder, no line of keys

Schwere 1 von 3, Aufwand S, Welle **B**. Ort: Desktop, command bar, 1920×1080 and 2000×993

- Beleg: t4.mjs step 7, bilder/cmd-ueber-bogen-k.jpg: after a few uses the empty search shows ten groups with one row each, the six "Gehe zu" rows are pushed out, the last row is cut, nothing says these are the last used. t15.mjs: placeholder needs 537 px in a 518 px field ("… oder „Gehe zu Wett"). No legend of keys, no count, no mark of matched letters; Ctrl+K does not close; Home, End, PageUp/Down do nothing in the list; at most 14 rows without "more". The empty workshop starts well (bilder/cmd-leer-echt-k.jpg).
- Vorschlag: One group "Zuletzt" (at most 5) above "Welten" in the empty state; shorter placeholder ("Suchen oder Befehl …"); a foot line "↑ ↓ wählen · Enter öffnen · Esc schließen"; Ctrl+K toggles.
- Dateien: `src/ui/CommandBar.tsx`, `src/styles/global.css`

### BQ13 · Forced colours: the chosen row of the search cannot be seen

Schwere 1 von 3, Aufwand S, Welle **B**, war schon als offen bekannt. Ort: Desktop, forced-colors: active (Chromium emulation, dark and light), command bar

- Beleg: t14.mjs, bilder/fc-dark-cmd.png: after ArrowDown no row is marked; `.cmd__item.on` computes to transparent background, no border, no outline, same as the other rows. Everything else of E9 holds: chosen dock entry, tabs, seg, slider, progress and focus show in system colours (bilder/fc-dark-druck-k.jpg, bilder/fc-dark-einstellungen-k.jpg). Status dots turn black on black, but the state is written out beside them.
- Vorschlag: @media (forced-colors: active) { .cmd__item.on { outline: 2px solid Highlight; outline-offset: -2px; } } in the look's forced-colours block; add the case to scripts/wasser/systemfarben.mjs.
- Dateien: `docs/wasser-look/vorlage/kern.css`, `scripts/wasser/systemfarben.mjs`

### BQ14 · Two safety nets for one step: the browser's own dialog, then "Rückgängig"

Schwere 1 von 3, Aufwand M, Welle **A**. Ort: Desktop, 3D-Druck "Druck abbrechen"; eight more places

- Beleg: t24.mjs: "Druck abbrechen" opens a browser confirm ("Laufenden Druck „Bewässerungsclip ×12“ abbrechen? Es wird kein Material gebucht.") and then the hint "Druck abgebrochen · Rückgängig"; Ctrl+Z restores it. The grey system dialog breaks the look. Places: src/worlds/Druck.tsx:119, src/ui/Druckplan.tsx:21, src/forms/Kleine.tsx:66, src/forms/GeraetForm.tsx:58, src/forms/ProjektForm.tsx:218, src/forms/SpuleForm.tsx:39, src/ui/Wartungsbegleiter.tsx:179 and :220, src/ui/About.tsx:132.
- Vorschlag: Where the action is registered with wrap(...) (cancelPrint, deleteSpool, deleteDevice, deleteProject) drop the dialog. Where it is final (reset, replacing a list) ask inside the sheet as the account sheet does (.konto-frage). Adjust scripts/wasser/rueckgaengig.mjs, which accepts the dialog today.
- Dateien: `src/worlds/Druck.tsx`, `src/ui/Druckplan.tsx`, `src/forms/Kleine.tsx`, `src/forms/GeraetForm.tsx`, `src/forms/ProjektForm.tsx`, `src/forms/SpuleForm.tsx`, `src/ui/About.tsx`, `scripts/wasser/rueckgaengig.mjs`

### Ideen

- **Der Kompass: the empty search answers "what now?"** (Aufwand M): Opened without a query, the search shows first a row "Jetzt" from what the app already reckons (naechsterSchritt, lebenszeichen: "Ergebnis buchen: Bewässerungsclip ×12", "Rolle fast leer: ABS Grau"), then "Zuletzt" (at most 5), then the worlds with their digit key and a foot line of keys. Together with BQ5, BQ6 and BQ12. Warum: Strg+K becomes the one place that leads to the next sensible step in two key presses, instead of a list of favourites. It uses data that exists and makes the app feel as if it thinks along.
- **Tastenschilder: hold Alt and the workshop shows its keys** (Aufwand M): While Alt is held (or after "?"), small brass key caps appear on the wooden signs of the islands and in the dock (1 to 6, 0), "Strg K" on the search chip and "Strg Z" on a hint that offers undo. They use the existing sign styles and go when the key is released; no animation with reduced motion. Warum: The shortcuts exist and work but nothing shows them (the kbd in the dock has opacity 0). This makes them findable without a help page and adds a small moment of delight that fits the world.
- **Fokus als Laterne: a focused island lights up instead of getting a rectangle** (Aufwand S): An island that has the keyboard focus (and, more softly, the pointer) shows its own night picture with `lighten` (the `licht` layer that exists for "work is being done") plus the amber halo, and its sign lifts 2 px. The white rectangle goes; forced colours keep a system outline. Warum: The rectangle around a floating island is the one crude focus mark in the app and is nearly invisible on the pale sky (1.4 to 2.1:1). Light from inside is visible in both tones and makes the islands answer to the hand.

Nicht geprüft: Only Chromium (no Firefox, no Safari). No real screen reader: names were read from the DOM. Forced colours only in Chromium's emulation, not with real Windows contrast themes. Text-only zoom of Firefox was replaced by Chromium's minimum font size of 16 px (nothing overlaps, fixed panels scroll more inside). Not looked at: the signed-in state (reader role, sync hints in the toast, \"Neue Version\"), the phone shell beyond two wide portrait sizes (at 960 to 1100 px portrait it is one column with rows 1000 px wide), sheets and forms in depth. Timings come from software graphics with other critics' browsers running; none is a speed claim (after Escape closes the search a second Escape is swallowed for 0.7 to 1.3 s here, by design). The dock's bead once stayed on \"Start\" after a world change in a first run and could not be repeated in 12 tries; probably load. Line numbers refer to the working tree at 58bf9ec, the app looked at was built from 1e858b8. The repository was not changed; no process is left running.


## Meine Werkstatt, leer und nach der ersten Woche

I played "Meine Werkstatt" from the welcome through the first steps to the end of a first week (two projects with tasks and a milestone, a print planned, started, run out and booked, a second spool, the maintenance checklist with one point ticked), on the desktop at 1920x1080 and 2000x993 and looked at every stage on the phone. No page error or console error in any stage; Start is calm and correct in both formats, "Erste Schritte" ticks itself correctly at every stage, and no desktop panel jumps when its first item arrives. The weak part is what the worlds say once a person is past the card: Heute holds mostly one-line boxes on every day of the first week, Archiv is a wall of five empty panels until the first project is finished, and the empty Projekte world is bare sky. Several things are plainly wrong in the real workshop: an invented print ("Windlicht · 64 %") appears under the owner's own printer, the island sign says "1 Projekt läuft" for an idea, the end date of a project is never shown anywhere, and the energy line stays at 0,00 kWh after a booked print. Two measured layout faults: every empty-state panel with a primary button rolls by 2 to 10 px, and "Wartung & Status" cuts its third row once the manufacturer's checklist is added. The three things most worth doing: (1) take the example simulation out of the real workshop and correct the wrong sentences (findings 1, 5, 8, 9, 11: all small); (2) make Heute and the phone's "Als Nächstes" name the next step and the dates a person entered (findings 2 and 3, idea 2); (3) give the empty Projekte and Archiv worlds something to look at instead of grey boxes (findings 4 and 10, idea 1). Full report with picture paths: (Arbeitsordner)/leere-werkstatt/bericht.md; pictures in (Arbeitsordner)/leere-werkstatt/bilder/.

### LW-1 · The real workshop shows an invented print: "Simulation öffnen" with "Windlicht · 64 %"

Schwere 3 von 3, Aufwand S, Welle **A**. Ort: 3D-Druck, panel "Drucker & Geräte" (desktop, both formats); phone "Mehr", a card of its own. Workspace echt, from the first printer on, for good

- Beleg: Under the owner's own printer stands "Druckerdaten · nur Empfang" and a fold "Simulation öffnen"; opened: "Simulation · keine Verbindung zum Drucker · Windlicht · 64 % · Schicht 128 von 200 · noch 36 Min.", further tabs AMS ("PLA Eisblau · 0 g übrig"), Fehler, Wartung, Fertig. Pictures (Arbeitsordner)/leere-werkstatt/bilder/b-d1920-druck.png and k-b-h390-1.png (4th screen); text in the output of d-rest.mjs. Cause: src/ui/Druckprobe.tsx:22-26 hides the part only while echt has no printer.
- Vorschlag: Render Druckprobe only in the example workshop: in echt always return the hidden mark `<span className="druckprobe-aus" hidden />` (the phone card hides with it already, src/styles/runde/kleine.css).
- Dateien: `src/ui/Druckprobe.tsx`

### LW-2 · Dates a person enters never come back: the project's end date is shown nowhere, "Termine" can never have content

Schwere 3 von 3, Aufwand M, Welle **A**. Ort: Project form (Geplanter Start, Endtermin, Geplante Druckdauer); Heute desktop and phone; Start phone. Workspace echt, day 8

- Beleg: Project "Gewürzregal Einsatz" got the end date 22 Nov. On 20 Nov: phone Start "Als Nächstes: Nichts anstehend.", phone Heute "Termine & Wartung: Nichts anstehend.", desktop Heute has no line, Projekte says "Aktuelles im Projekt: Noch nichts geplant" (bilder/k-c-h390-1.png, c-welten.json). `grep -rn plannedEnd src` finds only ProjektForm.tsx, store.ts (copies), types.ts, seed.ts: nothing reads it. "Termine" are `appointments`, which have no store action and no form; only the demo seed has any (src/worlds/Heute.tsx:39, src/mobile/Mobile.tsx:250).
- Vorschlag: A pure helper projektTermine(projects, now) in src/lib with a test; feed it into `upcoming` (Heute.tsx:39, Mobile.tsx:250) and `events` (Mobile.tsx:219) as "in 2 Tagen · Gewürzregal Einsatz: Endtermin", show the date in the head of the opened project and let naechsterSchritt know it. A form for free appointments is a separate, larger step.
- Dateien: `src/worlds/Heute.tsx`, `src/mobile/Mobile.tsx`, `src/worlds/ProjektInnen.tsx`, `src/lib/naechsterSchritt.ts`, `src/lib/tagwerk.ts`

### LW-3 · Heute says nothing in a young workshop: one-line boxes on every day of the first week, three primary buttons when empty

Schwere 3 von 3, Aufwand M, Welle **A**. Ort: Heute desktop 1920x1080 and 2000x993, Heute and Start on the phone; empty, day 2 and day 8

- Beleg: Measured with e-boxen.mjs at 1920: "Aktive Drucke" uses 20 of 105 px of its body in all three stages, "Wartung" 20 of 31, "Materialhinweis" one sentence "Kein Druck geplant." in all three, "Aufgaben heute" 56 of 143 until tasks exist. Day 2 (bilder/b-d2000-heute.png): five of seven panels hold one grey sentence, nothing names the next step although naechsterSchritt() knows it. Phone Start on day 8: "Läuft gerade 0 · Kein Druck läuft.", "Als Nächstes · Nichts anstehend." with two open tasks and maintenance in 5 days (bilder/k-c-h390-1.png). Empty (bilder/a-d1920-heute.png): six boxes, three primary buttons ("Drucker anlegen", "Ort wählen" twice), "Wartung: Nichts fällig." without a device.
- Vorschlag: (1) "Aktive Drucke" without a running print lists per running project its next step from src/lib/naechsterSchritt.ts with the same button as in the project. (2) Phone "Als Nächstes" takes dated tasks, project end dates and maintenance within 7 days (now 72 h). (3) In the empty workshop Heute keeps one primary button (the first open line of Erste Schritte), the rest plain; "Wartung" says "Noch kein Gerät." there.
- Dateien: `src/worlds/Heute.tsx`, `src/mobile/Mobile.tsx`, `src/lib/naechsterSchritt.ts`

### LW-4 · Archiv is a wall of empty boxes until the first project is finished; bare heading "Wiederentdecken"

Schwere 3 von 3, Aufwand M, Welle **A**. Ort: Archiv, desktop both formats, every stage of the first week, day and night

- Beleg: Seven panels, after a week five still say "Noch …": "Galerie" is the main panel, 835x319 px, with one 20 px sentence; "Zeitreise" an axis without bars and four zeros (0, 0, 0 g, 0 h); "Vorlagen"; "Erfahrungen" (20 of 157 px); "Beliebte Tags: Noch keine Tags." followed by the bold heading "Wiederentdecken" with nothing under it (src/worlds/Archiv.tsx:55 prints it without looking at rediscover.length). Pictures bilder/a-d1920-archiv.png, g-leer-nacht-archiv.png; day 8 text in c-welten.json.
- Vorschlag: While nothing is archived: the gallery shows the running projects as quiet tiles "im Werden" (island picture 256, name, progress, click opens the project) under one sentence; Zeitreise, Vorlagen, Erfahrungen and Beliebte Tags are not rendered until they have an entry (or fold into one panel with three lines); the heading "Wiederentdecken" only with entries.
- Dateien: `src/worlds/Archiv.tsx`, `src/styles/global.css`

### LW-5 · Island sign "1 Projekt läuft" for a project that is only an idea

Schwere 2 von 3, Aufwand S, Welle **A**. Ort: Sign under the Projekte island on Start and in every world, desktop; from the first project on

- Beleg: The only project is in the station "Idee"; the Projekte world counts "Aktiv 0 · Geplant 1" (bilder/b-nach-projekt.png), the sign reads "1 Projekt läuft" (bilder/b-start-4-alle.png), later "2 Projekte laufen" for two ideas (bilder/c-d2000-start.png). Cause: src/App.tsx:206 counts activeProjects (everything not archived).
- Vorschlag: Say what the filter says: "1 Idee" / "2 Ideen", "1 Projekt in Arbeit", mixed "2 Projekte, 1 in Arbeit". Move the sentence into src/lib/tagwerk.ts beside the other signs, with a case in scripts/tagwerk-test.mjs.
- Dateien: `src/App.tsx`, `src/lib/tagwerk.ts`, `scripts/tagwerk-test.mjs`

### LW-6 · Every empty-state panel with a primary button rolls by 2 to 10 px

Schwere 2 von 3, Aufwand S, Welle **B**. Ort: Desktop 1920x1080 and 2000x993, empty workshop: Heute "Wetter" and "Druckfenster", Projekte "Dein erstes Projekt", Material "Rollen", 3D-Druck "Drucker & Geräte", Wetter "Noch kein Ort gewählt"

- Beleg: f-rollt.mjs: .panel__body scrollHeight 131 against clientHeight 121 ("Dein erstes Projekt"), 99/89 ("Noch kein Ort gewählt"), 71/69 for the others; the lowest child is the canvas.w3-drop of the primary button, 2 to 10 px below the body. The wheel over "Dein erstes Projekt" moved its text by 9.8 px (g-erst.mjs, bilder/g-projekte-leer-gerollt.png). A visible scrollbar on systems with classic bars is inferred, not seen.
- Vorschlag: The drop canvas must not make its panel scrollable: clip it at the button's wrapper (overflow: clip with overflow-clip-margin) or give the body bottom padding equal to the overhang where a .btn--primary is the last child. Change the template, run uebernehmen.mjs, then desktop.mjs pruefen.
- Dateien: `docs/wasser-look/vorlage/desktop.css`, `src/styles/global.css`

### LW-7 · "Wartung & Status" cuts its third row as soon as the manufacturer's checklist is added

Schwere 2 von 3, Aufwand S, Welle **A**. Ort: 3D-Druck, right column, desktop both formats, one printer with "Checkliste des Herstellers anlegen (8 Punkte)"

- Beleg: Three rows need 99 px, the body has 84 (f-rollt.mjs, same at 1920 and 2000); the third row is cut in half at the panel's edge: bilder/f-wartung-status-c.png. The panel "Eingang" below holds one sentence in 72 px.
- Vorschlag: Show as many rows as fit whole (two) and a last line "und 6 weitere" that opens the device sheet; or move 15 px from "Eingang" to this panel.
- Dateien: `src/worlds/Druck.tsx`

### LW-8 · Material: "27 g verdruckt · 0 Projekte", a pill "bevorzugt" nobody chose, and an empty panel with two buttons

Schwere 2 von 3, Aufwand S, Welle **A**. Ort: Material, panel "Top Materialien", desktop; empty, day 2, day 8

- Beleg: After the booked print of "Gewürzregal Einsatz": "PLA · 27 g verdruckt · 0 Projekte"; both materials carry "bevorzugt" from the first spool on (bilder/c6-material-2-rollen.png, b-d1920-material.png). Empty: the panel contains only "Neue Rolle" and "Nach Name sortieren" beside "Erste Rolle anlegen" in the main panel (bilder/a-d1920-material.png). Cause: src/worlds/Material.tsx:35 counts only projects with requiredSpools; src/seed.ts:14 gives every new workshop preferredMaterials ['PETG','PLA'].
- Vorschlag: Count the projects of finished prints as well, write it with mehr(n,'Projekt','Projekte') and leave the count out at 0; empty preferredMaterials for makeEmptySeed; do not render "Top Materialien" without spools.
- Dateien: `src/worlds/Material.tsx`, `src/seed.ts`

### LW-9 · Energy: the print's sheet says "≈ 0,18 kWh · € 0,04", the statistics stay at "0,00 kWh … ≈ 0,00 €"

Schwere 2 von 3, Aufwand S, Welle **A**. Ort: 3D-Druck, "Statistiken (30 Tage)", desktop, from the first printer on and after the first booked print

- Beleg: Sheet of the print: "≈ 0,18 kWh · € 0,04 Strom (Schätzung)" (bilder/c5-ergebnis-gewaehlt.png). After booking the line still reads "Energie: 0,00 kWh gemessen · 0,00 kWh geschätzt · ≈ 0,00 €" (bilder/c6-sheet-geraet.png); `energy` in state-c6.json is []. Cause: src/worlds/Druck.tsx:68-70 sums only energy entries, which only the settings form writes (src/ui/About.tsx:113).
- Vorschlag: The estimated part sums the booked prints of the 30 days with the formula of the sheet (minutes × printerWatts); measured stays the entered values; with neither, the line is not shown.
- Dateien: `src/worlds/Druck.tsx`

### LW-10 · Empty desktop worlds: the same button three times in 3D-Druck, bare sky in Projekte

Schwere 2 von 3, Aufwand S, Welle **A**. Ort: 3D-Druck, Projekte, Material; desktop both formats; completely empty workshop

- Beleg: 3D-Druck (bilder/a-d1920-druck.png): "Drucker anlegen" as primary in "Drucker & Geräte", as primary in the main panel, as a wooden sign on a small island, plus "+" and "verwalten"; the main panel is 835x319 px with 54 px of text. Projekte (bilder/a-d1920-projekte.png): no island, only sky, the card "Dein erstes Projekt" at the bottom edge with a second button "Drucker anlegen" that belongs to another world. Material: "Erste Rolle anlegen" and "Neue Rolle" side by side.
- Vorschlag: One call per world. Druck: keep the island sign and the main panel's button, the left panel only says "Noch kein Drucker."; shrink the main panel to its text. Projekte: drop "Drucker anlegen", and see idea "A building site in the empty Projekte world".
- Dateien: `src/worlds/Druck.tsx`, `src/worlds/Projekte.tsx`, `src/worlds/Material.tsx`

### LW-11 · Numbers and thresholds that do not agree: "1 Rollen", "0 Drucke in der Warteschlange" over a running print, 150 g against 100 g

Schwere 2 von 3, Aufwand S, Welle **A**. Ort: Material, 3D-Druck, Archiv (Jahrbuch), phone Material; day 2 and day 8

- Beleg: Count 1 over a plural label from the tile Stat (src/ui/Glass.tsx:62): "1 / Rollen" (bilder/b-d1920-material.png), phone "1 ROLLEN" (b-welten.json), "1 GEDRUCKTE TEILE", "1 PROJEKTE BEGONNEN" (bilder/d-c-jahrbuch-statistik.png). Druckplan headline "0 Drucke in der Warteschlange · Schätzung ohne Autostart" above the running print (bilder/c4-faellig-druck.png, src/ui/Druckplan.tsx:84). "PLA 1 · 1,00 kg" beside "1,0 kg VORHANDEN" in one panel. A spool with 140 g is "wenig" in "Fehlmengen & Einkauf" (src/worlds/Material.tsx:34, below 150 g) but gets no island sign and no hint (fastLeer below 100 g, src/lib/tagwerk.ts). "Bestand reicht für alle geplanten Drucke." with no print planned (Material.tsx:88); "Ähnliche Projekte: Keine ähnlichen Projekte." with one project (Projekte.tsx:121).
- Vorschlag: Stat takes the label as [one, many] where the value is a count; the Druckplan headline is left out at 0; Material uses FAST_LEER_G from tagwerk.ts; "Bestand reicht …" only when a print is planned; "Ähnliche Projekte" only from two projects on.
- Dateien: `src/ui/Glass.tsx`, `src/ui/Druckplan.tsx`, `src/worlds/Material.tsx`, `src/worlds/Projekte.tsx`, `src/ui/Jahrbuch.tsx`, `src/mobile/Mobile.tsx`

### LW-12 · Phone: "Erste Schritte" in its second stage wraps its title and squeezes its badge

Schwere 2 von 3, Aufwand S, Welle **B**. Ort: Start on the phone 390x844, after the four set-up lines (day 2)

- Beleg: h-es.mjs: head 43 px instead of 21, title wraps to "Erste / Schritte", the flag's badge is 12x30 px instead of 30x30, because "Der erste Druck: 0 von 3 erledigt" (170 px) and "Ausblenden" (66 px) share the line. Pictures bilder/h-es-handy-stufe2.png against h-es-handy-stufe1.png.
- Vorschlag: In the phone variant the count stands on its own line under the title, as on the desktop; the badge gets flex: none.
- Dateien: `src/ui/ErsteSchritte.tsx`, `src/styles/runde/erstertag.css`, `src/styles/global.css`

### LW-13 · Phone "Mehr": the tiles cut their own empty sentences

Schwere 1 von 3, Aufwand S, Welle **B**. Ort: Phone 390x844, page "Mehr", tiles Archiv and Geräte; empty workshop, Archiv until the first finished project

- Beleg: "Archiv · Noch nichts abges…", "Geräte · Noch keines angel…" (bilder/k-a-h390-2.png, k-b-h390-1.png); measured 150 and 118 px of text in 114 px (h-es.mjs).
- Vorschlag: Shorter words that fit: "Noch leer", "Noch keines".
- Dateien: `src/mobile/Mobile.tsx`

### LW-14 · "Ersten Druck planen" picks the newest project without saying so; the card's end passes without a word

Schwere 1 von 3, Aufwand S, Welle **B**. Ort: Card "Erste Schritte" on Start, desktop and phone, with two projects; and the moment the first result is booked

- Beleg: With two projects the line opened the planning sheet in "Gewürzregal Einsatz" (the newest) while the tasks were in "Kabelhalter Schreibtisch" (output of c3.mjs; src/ui/ErsteSchritte.tsx:59 takes activeProjects(...)[0]). After "Gebucht: Erfolg, 27 g" the card is simply gone and Start reads "Ein ruhiger Tag zum Planen." as before (bilder/c5-gebucht-start-spaeter.png).
- Vorschlag: With more than one project open the project changed last (updatedAt), or the Projekte world with the notice "Wähle das Projekt für deinen ersten Druck". For the end see idea "The first print is a small feast".
- Dateien: `src/ui/ErsteSchritte.tsx`, `src/lib/erstertag.ts`

### Ideen

- **A building site in the empty Projekte world** (Aufwand M): Where the first project's island will stand, show the library island `ideen` (the picture every idea gets, it exists) as a quiet silhouette: low opacity and desaturated by CSS, a wooden sign "Dein erstes Projekt" under it, the whole island is the button for the form. When the project is saved the same island fades to full colour in place. The card at the bottom edge shrinks to one sentence. Warum: The empty Projekte world is bare sky with a card at the bottom edge (bilder/a-d1920-projekte.png): the one world the owner must use first is the only one without an island. The world would explain itself ("a project is an island") and the first project would arrive as a small event.
- **"Als Nächstes" as the heart of Heute while the workshop is young** (Aufwand M): One panel in the place of "Aktive Drucke" when nothing prints: up to three lines, one per running project, from naechsterSchritt() plus project end dates and maintenance within a week, each with its one button ("Druck planen", "Aufgabe abhaken", "Ergebnis buchen"). The same list feeds the phone card "Als Nächstes" on Start. Warum: On every day of the first week Heute holds mostly one-line boxes and the phone says "Nichts anstehend." with open tasks and a deadline in two days. With this Heute answers "what do I do today" from day 2 on, and the dates a person entered finally matter.
- **The first print is a small feast** (Aufwand M): When the first result is booked the card "Erste Schritte" does not vanish: for the rest of that day it is one line in the same place, "Dein erster Druck ist gebucht. Die Werkstatt läuft.", with a link "Im Jahrbuch ansehen" (the Jahrbuch already writes "Erster gelungener Druck des Jahres"), and the Druck island keeps its warm light on until the evening (the existing day light of Lebenszeichen). The next morning the place is free. Warum: The one moment the app could be glad with the owner passes in silence: the card is gone and Start reads "Ein ruhiger Tag zum Planen." as before. It costs no picture and makes the workshop feel alive at exactly the right second.

Nicht geprüft: Signed in (account, sync, shared workshop, Bambu): everything is the local workspace without an account. Only Chromium with software rendering; no Safari, Firefox or real device, no classic scrollbars (the rolling in LW-6 is measured, a visible bar is inferred). The week was played on the desktop and its state loaded into the phone; on the phone I looked at every stage but did not enter the week there, and did not open a project. Sheets and forms were used, not judged. Weather only "klar"; night only for Heute and Archiv empty and one sheet. Not played: failed print, Nacharbeit, cancelled print, second printer, AMS, dryer, tools, templates, finishing and archiving a project, reopening, deleting with "Rückgängig", import and export, the tour, search beyond one word. Contrast not measured; tablet widths and the dark tone by day not looked at. The place search ran against a made-up answer ("Wien"), "Mein Standort" not at all. Side observations outside my angle, each seen once and not followed up: in the Wetter world at 1920x1080 the small Archiv island sits under the search bar; in the opened project the station select stays "Idee" after the milestone "Idee" is reached; a new spool keeps the default blue whatever its name; the project world "Aufbewahrung" (described as shelf, boxes, pond) shows a chapel with a shed.


## Eine Woche Alltag: stimmen die Zahlen

I played a full week through the desktop UI in both workspaces and read every number back from the stored state; the core bookkeeping is sound, the weak spots are around it. Booking a result is exact (spool, reservation, printer status, task, history), "Rückgängig" restored the state byte for byte in every case, nothing books itself when the time is up, the closing report matches its formula, and export → import gave 0 differences in the demo and in Meine Werkstatt. Around that core the numbers a person reads every day go wrong: the material need is counted twice against the project's own prints and never shrinks, so a project stays "Blockiert" with "fehlen 300 g" after its parts are printed. A result booked the next morning is stamped with the booking time, so the Tagwerk card says "22 h 02 min Druckzeit" for a 2 h print, and printer hours take the full estimate even for a print that failed at 60 %. Cancelling a running print books no filament although the panel shows "55 / 120 g", so the stock is wrong for good. One real data loss: importing a backup wipes the spare-parts list and all drafts, and "Rückgängig" says "Wiederhergestellt" without bringing them back. Daily friction: after a failure all six fields of the print are typed again, a waiting print cannot be given another spool, drying never records itself as done, and a used-up spool can only stay as "Leer" or be deleted together with its history. The three things most worth doing: (1) one honest material reckoning (need minus printed, own reservations not counted against the project, projects on one spool summed); (2) honest ends of a print (end time, hours, grams on cancel and failure, a warning when the spool runs out); (3) a "Nochmal drucken" that carries the failed print over, together with a live cost and filament line per project, for which all data is already in the store. Not checked: the phone, anything behind a sign-in (sync, server files in the ZIP), Bambu.

### alltag-01 · Material need is counted twice against the project's own prints and never shrinks after printing

Schwere 3 von 3, Aufwand M, Welle **A**. Ort: Meine Werkstatt and demo, desktop: opened project (Material panel), Projekte (hero 'Blockiert', 'Aktuelles im Projekt'), Material world (Fehlmengen), bell

- Beleg: Meine Werkstatt: PLA spool 250 g, project needs 300 g → 'fehlen 50 g' (right). I plan the project's own 200 g print from that spool → 'fehlen 250 g' in the project, 'fehlt 250 g' in Material, 'BLOCKIERT · Material fehlt: 250 g' in Projekte (w2.log, w2-02-innen-zwei-drucke.jpg). After 260 g were burnt for it: '0 g verfügbar · 300 g benötigt · fehlen 300 g' (w3-04-innen-nach-fehldruck.jpg). With a fresh spool and 205 g printed successfully the need still reads '300 g benötigt', under a pill 'reserviert für Druck' although reserved = 0 (w5-00-innen-nach-nachdruck.jpg). The demo's 'fehlt 10 g PLA Mat Indigo' is the same effect (need 260, spool 310, own waiting print reserves 60). The other direction is missed: demo ASA 760 g with needs 38 g + 740 g = 778 g shows no shortage anywhere (f2.log). Code: need compared with remaining − reserved in src/lib/material.ts:32, src/store.ts:520, src/worlds/Projekte.tsx:42, src/worlds/ProjektInnen.tsx:107, src/forms/ProjektDetail.tsx:201. Pictures in (Arbeitsordner)/alltag/.
- Vorschlag: One pure function in src/lib/material.ts, e.g. bedarf(p, spools, prints) → per spool { need, printed, open, free, missing }: printed = grams of the project's finished prints on that spool; open = max(0, need − printed); free = remaining − reserved + reservations of this project's own waiting/running prints; missing = max(0, open − free). For the workshop view walk the active projects in order and take each one's open need off the free amount before the next. Use it in fehlmengen, isProjectBlocked, Projekte.tsx, ProjektInnen.tsx, MaterialFull and src/ui/Hinweise.tsx. Show '205 von 300 g gedruckt' in the Material panel and replace the pill 'reserviert für Druck' by what is true ('reicht' / 'x g reserviert'). Test without browser beside scripts/filament-test.mjs.
- Dateien: `src/lib/material.ts`, `src/store.ts`, `src/worlds/Projekte.tsx`, `src/worlds/ProjektInnen.tsx`, `src/forms/ProjektDetail.tsx`, `src/ui/Hinweise.tsx`, `src/lib/tagwerk.ts`

### alltag-02 · A result booked late is stamped with the booking time; printer hours always take the full estimate

Schwere 3 von 3, Aufwand S, Welle **A**. Ort: Meine Werkstatt, desktop: Tagwerk card, print history, weekly bars, device sheet 'Betriebsstunden'

- Beleg: Test print started 28.12. 10:02, estimate 2 h, booked 29.12. 08:04 → stored finishedAt 2026-12-29T07:04Z (w2.log). The Tagwerk card then reads 'Ein Druck fertig. 78 g Filament · 22 h 02 min Druckzeit' (w5-00-innen-nach-nachdruck.jpg; src/lib/tagwerk.ts:152 takes finishedAt − startedAt as the real time). By timestamps the project printed 30,06 h, the report says 12 h (w5.log). Hours: the final print failed at 3 h of 5 h and added 5 h, the A1 shows 10 h after 8 h of printing; a cancelled print adds nothing (demo: 1,4 h printed, X1C stays 1432 h, f2.log). Code: src/store.ts:415 (finishedAt: nowIso(), hoursTotal + estimatedMinutes / 60).
- Vorschlag: In finishPrint: finishedAt = resultDue ? startedAt + estimatedMinutes : now; hours added = min(estimate, elapsed since startedAt). In cancelPrint of a running print add the elapsed hours. Extend scripts/tagwerk-test.mjs and scripts/druckplan-test.mjs with a late booking.
- Dateien: `src/store.ts`, `scripts/tagwerk-test.mjs`

### alltag-03 · Cancelling or failing mid-print leaves the stock wrong: no grams on cancel, full plan as default on failure, silent clamp when the spool runs out

Schwere 3 von 3, Aufwand M, Welle **A**. Ort: Demo and Meine Werkstatt, desktop: 3D-Druck main panel 'Druck abbrechen', result sheet

- Beleg: Demo, cancel at 46 %: the panel shows '55 / 120 g', the browser dialog says 'Es wird kein Material gebucht'; spool 420 g before and after, 0 history entries added to the project, 0 tasks, hours unchanged (f2.log, f2-03-innen-nach-abbruch.jpg). Fehldruck at 60 % in Meine Werkstatt: grams field prefilled with 200 (the plan) while the panel shows 120 / 200 g (w3-00-fehldruck-bogen.jpg; src/forms/Kleine.tsx:62). Booking 260 g from a spool holding 250 g is accepted without a word: print keeps gramsUsed 260, spool goes to 0 (w3b.log; src/store.ts:416 Math.max(0, …)). Code: src/worlds/Druck.tsx:119, src/forms/Kleine.tsx:66, src/store.ts:407.
- Vorschlag: Give the result sheet a fourth choice 'Abgebrochen'; both cancel buttons open the sheet with it chosen instead of confirm(). For Fehldruck and Abgebrochen prefill grams with planned × progress (rounded), for Erfolg/Nacharbeit with the plan; switch the prefill when the choice changes and the field was not typed in. cancelPrint(prid, gramsUsed?) books the grams, the elapsed hours and a history line ('Druck abgebrochen: …, 55 g'). When the typed grams exceed what is on the spool, one line under the field: 'Auf der Rolle waren nur 250 g. Sie gilt danach als leer.' Keep it under wrap('cancelPrint') so 'Rückgängig' still restores everything.
- Dateien: `src/forms/Kleine.tsx`, `src/worlds/Druck.tsx`, `src/store.ts`, `src/lib/naechsterSchritt.ts`

### alltag-04 · Importing a backup deletes the spare-parts list and every draft; 'Rückgängig' says 'Wiederhergestellt' but they stay gone

Schwere 3 von 3, Aufwand S, Welle **A**. Ort: Demo, desktop: device sheet → Wartungsplan → Ersatzteile, then Einstellungen → Daten → JSON importieren

- Beleg: x2.log: spare part 'Düse 0,4 mm gehärtet' stored as ui.drafts['pflege:1:[true,null,null,"d-x1c"]']. Import of the workshop's own export → drafts {}. Click 'Rückgängig' → toast 'Wiederhergestellt', drafts still {}. Picture x2-00-ersatzteil.jpg. Code: src/store.ts:244 (drafts: {} on every import), src/store.ts:222 (same on 'Demodaten zurücksetzen / Werkstatt leeren'), UNDO_KEYS (store.ts:158) hold no ui. The export never contains the parts (the ZIP text says 'lokaler Ersatzteilbestand bleibt separat'). Read in code only: in Meine Werkstatt without an account the parts have no key at all (src/lib/wartungsplan.ts:9-15), the sheet says they last 'nur bis zum Schließen dieser Ansicht'. Small: undo of an import does not restore seededAt.
- Vorschlag: On importJson('ersetzen') and resetDemo keep the drafts whose key starts with 'pflege:' (drop only form drafts); let the undo of importJson and resetDemo put ui.drafts back (remember them in the snapshot of these two actions). Give the local Meine Werkstatt a key like the demo has ('pflege:1:[false,null,null,id]'). Later, as its own step: spare parts as a real list in the state so export and sync carry them.
- Dateien: `src/store.ts`, `src/lib/wartungsplan.ts`, `src/ui/Wartungsbegleiter.tsx`, `scripts/wartungsbegleiter-test.mjs`

### alltag-05 · 'Aktuelles im Projekt' names the wrong spool beside the shortage

Schwere 2 von 3, Aufwand S, Welle **A**. Ort: Meine Werkstatt, desktop 1920x1080: Projekte world, left panel, project with two material needs

- Beleg: w1-08-projekt-innen.jpg and w1.log: 'Material fehlt: 50 g' and below it 'PETG Schwarz – 1,00 kg verfügbar'. The PLA spool is the short one (250 g for 300 g). Later: 'Material fehlt: 250 g | PETG Schwarz – 920 g verfügbar' (w2.log). src/worlds/Projekte.tsx:115 prints needSpool (first requirement, line 41) under the amount of shortage (any requirement, line 42).
- Vorschlag: When there is a shortage, take label and free amount from shortage.sp; with several short spools write 'PLA Weiß und 1 weitere'. The chip of the hero (Projekte.tsx:86) may keep the first material.
- Dateien: `src/worlds/Projekte.tsx`

### alltag-06 · After a failure every field of the print is typed again, and a waiting print cannot be changed

Schwere 2 von 3, Aufwand M, Welle **A**. Ort: Meine Werkstatt, desktop: opened project → 'Druck neu planen'; 3D-Druck → Druckplan gear and sheet of a waiting print

- Beleg: After the failed 'Regalhalter Final' (A1, Finaldruck, 300 min, 200 g, PLA Weiß) the step 'Druck neu planen' opens with name 'Regalhalter Keller', printer MK4, 90 min, 300 g, spool PETG Schwarz (w3b.log 'reprint defaults'; src/forms/Kleine.tsx:106): six fields to redo. The 300 g default is the whole need of the project's first spool. A print planned onto the empty spool shows '200 g fehlen auf der Rolle'; the gear offers only order and a waiting reason, the sheet only start or remove (w4b.log 'gear tools', 'waiting print sheet'): no way to change spool, printer or time. Read in code only: the sheet enables 'Start eintragen' by busy || !first (Kleine.tsx:74), not by the plan's ready, so it can start what the print world locks.
- Vorschlag: SheetKind 'neuerDruck' takes vorlage?: printId. 'Druck neu planen' (naechsterSchritt already knows the failed print) and a button 'Nochmal drucken' in the sheet of a failed or cancelled print pass it: name, kind, printer, version, minutes, grams, spool; if that spool is short, the first of the same material that holds enough. A waiting print opens the same form to edit; new store action updatePrint moves the reservation between spools. Default grams of a fresh print: the open need of the spool (finding 1), at most what is free, else 30. Lock 'Start eintragen' in the sheet with the plan's reason.
- Dateien: `src/forms/Kleine.tsx`, `src/store.ts`, `src/worlds/ProjektInnen.tsx`, `src/ui/Druckplan.tsx`, `src/lib/naechsterSchritt.ts`

### alltag-07 · Drying is two halves that never meet: the spool stays 'noch nie getrocknet' and 'im Trockner' after a finished drying

Schwere 2 von 3, Aufwand M, Welle **A**. Ort: Meine Werkstatt, desktop: Material → spool sheet → 'Trocknung starten', Heute → 'Aufgaben heute'

- Beleg: w4b.log: 'Trocknung starten' on PETG Schwarz → location 'Regal 1' overwritten with 'Trockner', task '… aus dem Trockner holen (65 °C, 12 h)' due in 12 h, dryer device stays 'bereit'. 12,5 h later I tick the task on Heute: spool still at 'Trockner', lastDriedAt still empty, sheet still 'noch nie getrocknet'. Finishing needs the spool sheet again ('Trocknung erfasst') and typing the old shelf back. No 'Rückgängig'; each further tap makes another task (src/forms/SpuleForm.tsx:51). An empty spool still offers 'Trocknung starten' (w6-02-leere-rolle.jpg).
- Vorschlag: Task gets optional spoolId and backTo (src/types.ts, optional so stored data stays valid; normalizeState passes them). 'Trocknung starten' becomes a store action startDrying(spoolId, profile) registered with wrap(); it refuses a second running drying of the same spool. toggleTask of such a task sets lastDriedAt, puts the location back and says so in the toast ('PETG Schwarz ist getrocknet und liegt wieder in Regal 1'). While one is open, the dryer row in the print world reads 'trocknet: PETG Schwarz bis 23:09'. Hide the drying row for a spool with 0 g.
- Dateien: `src/forms/SpuleForm.tsx`, `src/store.ts`, `src/types.ts`, `src/worlds/Druck.tsx`, `src/lib/tagwerk.ts`

### alltag-08 · A used-up spool has no good end: it stays 'Leer' everywhere, or deleting it strips the filament from finished prints

Schwere 2 von 3, Aufwand M, Welle **A**. Ort: Meine Werkstatt, desktop: Material world, spool sheet 'Löschen', Top Materialien, print sheet, closing report

- Beleg: w6.log: before deleting the empty PLA spool 'Top Materialien: PLA 465 g verdruckt', after 'PLA 205 g verdruckt'; prints after delete: 'Regalhalter Final … NO SPOOL'; the sheet of the failed print no longer names a filament; closing the project again would reckon material 12,52 € instead of 11,20 € (price falls back to 25 €/kg, src/store.ts:347). Not deleting leaves the roll as 'Leer' in the grid, in every spool select ('PLA Weiß · 0 g frei') and under 'wenig · 0 g'. Code: deleteSpool sets spoolId undefined on all prints (src/store.ts:434).
- Vorschlag: State 'Rolle aufgebraucht' (Spool.emptiedAt, optional): out of the grid, the selects, the low list and the donut, kept for history, reachable behind a quiet line 'Aufgebraucht (n)' at the end of the Rollen panel. Offer it as the step of the toast when a booking brings a spool to 0 ('PLA Weiß ist leer · Als aufgebraucht ablegen'), and as the main choice in the delete question. When a result is booked, note material, colour and price per kg on the print (PrintJob.material, eurPerKg, optional) so statistics and reports survive a deleted spool; archiveProject and Material 'Top Materialien' read these first.
- Dateien: `src/types.ts`, `src/store.ts`, `src/worlds/Material.tsx`, `src/forms/SpuleForm.tsx`, `src/lib/material.ts`, `src/forms/Kleine.tsx`

### alltag-09 · The project does not move with its prints: three prints later it stands at 'Idee', 0 %

Schwere 2 von 3, Aufwand M, Welle **A**. Ort: Meine Werkstatt, desktop: opened project head and milestones, Start island 'Projekte'

- Beleg: w5.log and w5-00-innen-nach-nachdruck.jpg: after test print (Erfolg), final print (Fehldruck) and reprint (Erfolg) the project reads station 'Idee', progress 0 %, milestones 'Testdruck' and 'Finaldruck' open, head 'Meilenstein „Idee & Maße“ ist offen'; the Start island says '1 Projekt läuft'. Ticking six milestones by hand gave 100 % with the station still 'Idee'.
- Vorschlag: Nothing moves by itself, but the booking is the moment to offer it. After 'Erfolg/Nacharbeit buchen' the hint offers one step: 'Meilenstein „Testdruck“ abhaken' (first open milestone whose title contains 'Testdruck' for kind test; 'Finaldruck', 'Druck' or 'Serie' for kind final). At the first 'Start eintragen' of a project whose station is before 'Druck': 'Station auf Druck stellen'. One tap, through src/lib/notice.ts (a hint with a step, shown after the 'Rückgängig' of the booking). The matching as a pure function beside src/lib/naechsterSchritt.ts with a test.
- Dateien: `src/lib/naechsterSchritt.ts`, `src/lib/notice.ts`, `src/forms/Kleine.tsx`, `src/ui/Toast.tsx`, `src/store.ts`

### alltag-10 · Cost and filament of a project exist only on the day it is closed; the energy line of the print world stays at 0,00

Schwere 2 von 3, Aufwand M, Welle **A**. Ort: Meine Werkstatt, desktop: opened project (Drucke panel), print sheet, 3D-Druck → Statistiken

- Beleg: While the project ran, the Drucke panel showed names and dates only; the first place that says '543 g · 12 h · € 11,51' is the report after 'Bewusst abschließen' (w5.log). After 12 h of printing the print world still reads 'Energie: 0,00 kWh gemessen · 0,00 kWh geschätzt · ≈ 0,00 €' (w3b.log), because it only sums hand-typed entries of the settings sheet (src/worlds/Druck.tsx:69,159), while each print shows its own estimate ('≈ 0,60 kWh'). The report reckons energy with settings.printerWatts (120 W) for every printer although the MK4 is entered with 90 W: 0,317 € against 0,304 € by device (src/store.ts:348). Data in the store: prints.gramsUsed, estimatedMinutes, result; spools.price, initialGrams; devices.wattage; settings.pricePerKwh.
- Vorschlag: Pure projektbilanz(p, prints, spools, devices, settings) in src/lib/ (prints, failed, grams, grams lost to failures, hours, material €, energy € by device wattage), used by archiveProject as well. Show it as one line in the foot of the Drucke panel of the opened project and at the top of the Drucke tab: '3 Drucke · 543 g · 12 h · ≈ 11,51 € · 1 Fehldruck (260 g)'. In the print sheet add '≈ 5,17 € Material' beside the energy. In the print world, when there are no measured entries, show the estimate from the booked prints of the 30 days and name it 'geschätzt aus Druckzeit'.
- Dateien: `src/store.ts`, `src/worlds/ProjektInnen.tsx`, `src/forms/ProjektDetail.tsx`, `src/forms/Kleine.tsx`, `src/worlds/Druck.tsx`

### alltag-11 · Maintenance knows only days; the makers' intervals count spools and hours, which the store already has

Schwere 2 von 3, Aufwand S, Welle **A**. Ort: Meine Werkstatt, desktop: device sheet → Wartung · Checkliste; 3D-Druck → Wartung & Status

- Beleg: w5.log: the A1 checklist creates 'Extruder-Zahnrad reinigen (alle 5 Rollen)' due in 60 days and 'Filamentschneider tauschen (alle 10–15 Rollen)' due in 180 days (src/lib/wartung.ts), whatever is printed. At that moment the store knew: A1 10 h, 465 g since it was set up. Nothing in the checklist shows it; MaintenanceItem carries doneAt and from, prints carry printerId, finishedAt, gramsUsed, estimatedMinutes.
- Vorschlag: Beside each open point a quiet line 'seit dem letzten Mal: 10 h · 465 g (≈ 0,5 Rollen)': since doneAt of the point it came from, else since the first print after the point exists. Reckoning as a pure function in src/lib/wartungsplan.ts (test in scripts/wartungsbegleiter-test.mjs), shown in src/ui/Wartung.tsx and as a tooltip in the print world's panel. No new input and no new rule about when a point is due.
- Dateien: `src/lib/wartungsplan.ts`, `src/ui/Wartung.tsx`, `src/worlds/Druck.tsx`

### alltag-12 · Browser dialogs in the worlds, also where 'Rückgängig' already protects the action

Schwere 2 von 3, Aufwand S, Welle **A**. Ort: Demo and Meine Werkstatt, desktop: 3D-Druck (cancel, remove from queue), spool sheet (delete), Einstellungen (import, reset)

- Beleg: Dialogs caught while playing: 'Laufenden Druck „Bewässerungsclip ×12“ abbrechen? Es wird kein Material gebucht.' (f2.log), '„Regalhalter Final 2“ aus der Warteschlange entfernen?' followed by an 8 s 'Rückgängig' toast for the same action (w4b.log), 'Rolle „PLA Weiß“ löschen? …' plus 'Rolle gelöscht · Rückgängig' (w6.log), 'Import ersetzt alle aktuellen Daten …' (x1 logs). confirm( in code: src/worlds/Druck.tsx:119, src/ui/Druckplan.tsx:21, src/forms/Kleine.tsx:66, src/forms/SpuleForm.tsx:39, src/forms/GeraetForm.tsx:58, src/forms/ProjektForm.tsx:218, src/forms/ProjektDetail.tsx:183, src/ui/About.tsx:130,132,139. The grey system box is the only thing in these worlds that is not glass; the account sheet lost its dialogs last round.
- Vorschlag: Drop the dialog wherever the action is registered with wrap(...) at the end of src/store.ts (cancelPrint, deleteSpool, deleteDevice, removeFile, deleteProject): the 'Rückgängig' is the safety. Keep a question only for import and reset, built as the in-sheet pattern the account sheet uses (.konto-frage). Cancelling a running print goes into the result sheet anyway (finding 3).
- Dateien: `src/worlds/Druck.tsx`, `src/ui/Druckplan.tsx`, `src/forms/Kleine.tsx`, `src/forms/SpuleForm.tsx`, `src/forms/GeraetForm.tsx`, `src/forms/ProjektForm.tsx`, `src/forms/ProjektDetail.tsx`, `src/ui/About.tsx`

### alltag-13 · The reorder list stops one step short, and the spool list shows 4 of 9 rolls

Schwere 2 von 3, Aufwand M, Welle **A**. Ort: Demo and Meine Werkstatt, desktop 1920x1080 and 2000x993: Material world, panels 'Fehlmengen & Einkauf', 'Rollen', 'Top Materialien'

- Beleg: Material world: shortage rows have '+ Liste', the 'wenig' rows (TPU 120 g, ABS 90 g, the empty PLA 0 g) have none (src/worlds/Material.tsx:87; demo-material.jpg, w3-02-material-rolle-leer.jpg). A spool's reorderUrl shows only once the entry is on the list. Ticking a bought entry changes nothing else: the new roll is typed from scratch. Sort 'nach Verfügbarkeit' puts the fullest first (src/lib/material.ts:18). Wording '1 Projekte' (Material.tsx:56; w3b.log 'PLA 260 g verdruckt · 1 Projekte'). g1.log: panel 'Rollen' shows 212 of 527 px at both formats, that is 4 of the demo's 9 spools without scrolling inside the panel.
- Vorschlag: '+ Liste' on the low rows as well, carrying price and reorderUrl; ShoppingItem.spoolId (optional); ticking such an entry offers the step 'Neue Rolle wie diese anlegen' (SpuleForm prefilled from the old spool: material, brand, colour, price, link). Sort by availability ascending (what runs out first on top). mehr(n, 'Projekt', 'Projekte'). The size of the Rollen panel belongs to the layout critics; with finding 8 the empty rolls leave it.
- Dateien: `src/worlds/Material.tsx`, `src/lib/material.ts`, `src/types.ts`, `src/store.ts`, `src/forms/SpuleForm.tsx`

### alltag-14 · Import replaces everything without saying what is in the file; demo and real exports carry the same name

Schwere 2 von 3, Aufwand M, Welle **A**. Ort: Demo and Meine Werkstatt, desktop: Einstellungen → Daten & Konto

- Beleg: x1 logs: the demo export is '3druckwerkbank-export-2026-12-28.json', the export of Meine Werkstatt on the same day gets the same name; the ZIP is 'Werkstatt-<date>.zip'. The file has no field naming its workshop (keys: version, seededAt, projects, …). The only question before replacing is the browser dialog 'Import ersetzt alle aktuellen Daten in diesem Browser. Fortfahren?' (src/ui/About.tsx:130). Picking the demo file in Meine Werkstatt would swap the real workshop for the example. After the import the settings sheet closes; the only trace is the 8 s toast 'Daten importiert'. The ZIP is valid (werkstatt.json identical to the JSON export, zuordnung.json) but the app cannot read it back; the sheet says so.
- Vorschlag: Name the workshop in the file name ('…-beispiel-…', '…-meine-werkstatt-…') and in an optional field of the export (exportJson). Before replacing, show in the sheet what the file holds against what is here: 'Datei: 7 Projekte, 9 Rollen, 7 Drucke, Stand 28.12. · Hier: 1 Projekt, 3 Rollen', with a warning line when a demo file meets Meine Werkstatt; confirm with a button in the sheet. Let 'JSON importieren' accept the ZIP too and read its werkstatt.json (store method 0, the reader is a few lines beside src/lib/werkstattpaket.ts).
- Dateien: `src/ui/About.tsx`, `src/store.ts`, `src/ui/Dateipaket.tsx`, `src/lib/werkstattpaket.ts`

### Ideen

- **Rollenleben: the spool sheet tells the life of the roll** (Aufwand M): At the top of the spool sheet a short life line instead of three numbers: opened on, dried on, then every print that drew from the roll (date, project, grams, result) with the drawn roll emptying step by step along it, and one sentence at the end: 'Reicht noch für etwa drei Drucke wie den letzten.' A tap on a print opens its sheet. All of it comes from prints (spoolId, gramsUsed, finishedAt, projectId, result) and the spool (openedAt, lastDriedAt, remainingGrams); the drawing is the existing Filamentrolle with data-fuellung. Warum: Today the sheet says only '78 g verbraucht'; which prints used a roll is the question behind every 'is this roll still good, how long does it last'. It makes the Material world feel alive from data the person has already entered, and it is the natural home for 'Rolle aufgebraucht'.
- **Druckertagebuch: eight weeks of one printer on a strip** (Aufwand M): In the device sheet of a printer a strip of the last eight weeks: hours and grams per week as bars, failed prints as red ticks, maintenance done as small wrenches on the same axis, and the totals above it ('A1: 10 h · 465 g · 1 von 2 gelungen seit der letzten Wartung'). Inline SVG in the manner of WetterDiagramme, one field per quantity, with a state without values. The print world's row of a printer can carry the short form as its second line when nothing runs. Warum: With two printers the first question is which one is the reliable one and which is due. The store has every print by printerId with result, grams and time, and every maintenance with doneAt; today the sheet lists the last five prints and a number of hours that is not even right (finding 2).
- **Wochenblatt: on Sunday evening the Tagwerk card becomes the week** (Aufwand M): From Sunday evening to Monday noon the card in the place of 'Spruch des Tages / Tagwerk' reads the week: 'Deine Woche: drei Drucke, 543 g, 12 h, ein Fehldruck, etwa 11,50 €', with the project that was closed named and a tap to the yearbook. It is tagwerk() with seit = Monday 0:00 plus the cost line of the project reckoning (finding 10); in a week without prints the card stays what it is today. Warum: The app shows the day and the year, the week is how a hobby is lived. It gives the owner a calm moment of 'this is what I made' without any new input, and it puts the cost question in front of him once a week instead of once per project. It needs the honest end times of finding 2 first.

Nicht geprüft: The phone (my angle was the desktop). Layout was only measured for panel overflow at 1920x1080 and 2000x993; pictures at 2000x993 exist for the demo's Druck, Material and Heute worlds only. Nothing behind a sign-in: live sync, shared workshop, reader role, files on the server; so the ZIP package was checked only without attachments (0 server files) and the spare-parts key of a signed-in Meine Werkstatt was read in code, not played. Bambu cloud (only the demo's example data), solar window, weather. Photos, STL view, versions, tools, templates, duplicate, trash. Two prints running at once, queue order with several waiting prints, AMS slot assignment. Number fields with a comma (Playwright cannot type '24,90' into type=number; I typed points). Three statements come from reading code, not from playing: 'Start eintragen' in the sheet of a waiting print ignores the plan's reason (Kleine.tsx:74); 'Verbrauch buchen' has no undo (store.ts:435); the local Meine Werkstatt keeps spare parts only until the sheet closes (wartungsplan.ts:9-15). No timings measured. Full report: (Arbeitsordner)/alltag/bericht.md; scripts, logs, stored states and 79 pictures (1600 px JPG) are in the same folder; the browser profile of the week was deleted to free the disk, its last state is w6-state.json.


## Technik der Oberfläche, gemessen

The app loads well and rests well; what costs is movement and change. Measured on the build 1e858b8 (demo workshop, desktop 1920x1080 and 2000x993, phone 390x844): a first visit of the Start transfers 1.5 MB on a DPR 1 desktop, 3.1 MB at DPR 2 and 1.7 to 2.8 MB on a phone, a second visit 3 kB; at rest every world uses 29 to 242 ms of main thread in 10 s; 40 rounds through all worlds leave DOM nodes and listeners flat. The three things most worth doing all cut needless whole-page style recalculation. First, every mouse move restyles the whole page because the parallax numbers are written on the stage (Material: 1 472 elements per move, about 290 with the fix tried in the page). Second, any inserted or removed element restyles the whole page because of two rules of the look combined with :has(...:not(...)) rules; rewriting the two rules cut the elements restyled by 40 to 65 % for sheets and world changes. Third, the look measures each new button right after inserting its canvas, which forces 15 whole-page recalculations in one 343 to 357 ms task every time "Einstellungen" opens. After these come island pictures loaded too large or too small (D5, with exact cases and one blurred card in the Archiv), a 183 px jump when a project opens on the phone, and a progress ring that never rests. Line numbers are those of commit 1e858b8; somebody else was changing the working copy while I worked, and two small findings (sign on the Heute island, the "wenig" threshold) are already changed there. Milliseconds come from a loaded machine without a GPU and are rough; counts are exact. Full report: (Arbeitsordner)/technik/bericht.md

### T1 · Every mouse move restyles the whole page (parallax numbers on the stage)

Schwere 3 von 3, Aufwand S, Welle **B**. Ort: all desktop worlds, mouse moving, parallax on (the default)

- Beleg: Stage.tsx:33 writes --px/--py on .stage at every pointer move; custom properties inherit, but only .land img, .clouds and .island read them (global.css:18,19,34). Trace, elements restyled per mouse move: Start 552-556 of 471, Material 1 472-1 511 of 1 411; with parallax off 172-192. Tried in the page (both numbers registered as not inherited, written on .land img, .clouds and each .island): Start 214, Material 290, island transform read back identical. Time per move on the loaded machine with trace: 55-150 ms shipped, 8-14 ms with the fix. Files: maus-zahl.txt, maus.txt, stil-maus.txt in (Arbeitsordner)/technik/
- Vorschlag: In global.css register --px and --py with @property (syntax <number>, inherits false, initial 0). In Stage.tsx write them on the elements that use them (the landscape images, .clouds, every .island) instead of on the stage, and write the last values again after a render so a new island does not start at 0. Check with scripts/wasser/desktop.mjs and by eye that islands and clouds still move.
- Dateien: `src/scene/Stage.tsx`, `src/styles/global.css`

### T2 · Any inserted or removed element restyles the whole page (two look rules plus :has(...:not(...)) rules)

Schwere 3 von 3, Aufwand M, Welle **B**. Ort: desktop and phone, every sheet, world change, ticked task, new row

- Beleg: One <span> appended to a panel on Material: 1 448 elements restyled (page has 1 411), phone 1 165 of 1 156; without the 93 :has() rules: 1. Smallest set that causes it is two rules: one with :not() inside a :has() argument (mobil.css:196 or any of runde/projekt.css:25-31) plus one that reaches every child under a :has() element (kern.css:1332 or desktop.css:269). Rewriting only those two look rules in the page (kern.css:1332 without :has(), desktop.css:269 on an attribute; pause behind a sheet and z-index read back the same) cut elements restyled: open Einstellungen 20 451 -> 12 246, open a roll 11 635 -> 6 120, entering Projekte 4 121 -> 2 091, task ticked 5 486 -> 3 976, phone open a roll 9 162 -> 4 542. Removing only one of the two changes nothing. Files: einfuegen.txt, has2-desktop.txt, has3-desktop.txt, has4-desktop.txt, has4-handy.txt
- Vorschlag: In the template: (1) kern.css:1332 as '[data-wasser] :is(.seg, .tabs) > :not(.on, .pill--on), [data-wasser] .pills:not(.pills--frei) > button.pill:not(.pill--on) { z-index: 1 }'. (2) desktop.css:269: let wasser.js set an attribute on the shell where it already finds the open sheet (line 838) and select on that attribute instead of :has(.sheet, .cmd-back). (3) Replace the seven :has() arguments that contain :not(): mobil.css:196 and runde/projekt.css:25-31 (a class on the row set by the component). Then uebernehmen.mjs, the look checks, and has4.mjs again for the counts.
- Dateien: `docs/wasser-look/vorlage/kern.css`, `docs/wasser-look/vorlage/desktop.css`, `docs/wasser-look/vorlage/wasser.js`, `docs/wasser-look/vorlage/mobil.css`, `src/styles/runde/projekt.css`, `src/worlds/ProjektInnen.tsx`

### T3 · The look forces one whole-page style recalculation per new button

Schwere 3 von 3, Aufwand M, Welle **B**. Ort: every new screen with drops; worst: sheet "Einstellungen" on the desktop, opened project on the phone

- Beleg: wasser.js attach() (741-752) inserts the canvas (748) and calls measure() (750), which reads getComputedStyle; in the loop of scan() (832-847) each read forces a recalculation of the whole page. Trace: open Einstellungen = 15 forced recalculations of 966-975 elements, 325 of 446 ms style work; the task is 343-357 ms long on the 1st, 2nd and 3rd opening. Open a roll: 3 forced (84 of 231 ms). Entering Projekte: 7 forced (66 of 235 ms). Phone opened project: 11 tasks of 77-113 ms with 11 drops. Files: stil-einstellungen-wer.txt, stil-welten.txt, bogen-desktop.txt, lauf-handy.log
- Vorschlag: In scan(): first insert the canvases of all new buttons, then measure them in a second loop (attach() without the measure call, a list of fresh records measured after the loop). One recalculation per scan instead of one per button. Template, then uebernehmen.mjs, pruefen.mjs --app, desktop.mjs pruefen, blase.mjs; stil.mjs shows the count before and after.
- Dateien: `docs/wasser-look/vorlage/wasser.js`

### T4 · Archiv cards are blurred on sharp screens (256 px file in a 260 px card)

Schwere 2 von 3, Aufwand S, Welle **B**. Ort: Archiv, desktop at DPR 2 (and any sharp screen), the grid of finished projects

- Beleg: Archiv.tsx:85 always asks for islandSrc(id, 256); the card picture is 260x195 CSS px, so DPR 2 needs 521 px and gets 256 (x0.49). Side by side with the 640 file: (Arbeitsordner)/technik/archiv-karte-256-gegen-640.png. Same pattern, milder: the opened project on a DPR 3 phone shows the 640 file at 289 CSS px (needs 866, x0.74).
- Vorschlag: Give the card picture srcset with the 256 and 640 files and sizes="260px" (the small 36 px tiles keep 256). For the phone project island add 1254w to a srcset with sizes="min(74vw, 340px)" or accept the mild softness.
- Dateien: `src/worlds/Archiv.tsx`, `src/mobile/MProjektBilder.tsx`

### T5 · Opening a project on the phone: the page jumps 183 px when the island picture arrives

Schwere 2 von 3, Aufwand S, Welle **B**. Ort: phone, #/projekte/<id>, first opening of a project (picture not yet in the cache)

- Beleg: ProjektInselBild (MProjektBilder.tsx:26-31) renders <img> without width and height; mobile.css:58 has height: auto. Frame trace on a 1.6 Mbit line: at 82 ms the picture is 0 px high and the button "Dateien & 3D-Ansicht" is at y=484; at 292 ms the picture is 182 px high and the button at y=667. Layout shift 0.031. Script sprung.mjs.
- Vorschlag: Pass width and height from ISLAND_META to the <img> in ProjektInselBild (the browser then keeps the place free), and check the rule .m-insel img (max-height 34vh, object-fit contain) still frames it.
- Dateien: `src/mobile/MProjektBilder.tsx`, `src/mobile/mobile.css`

### T6 · Island pictures in the worlds are fetched too large (D5, the cases that need only code)

Schwere 2 von 3, Aufwand S, Welle **B**, war schon als offen bekannt. Ort: desktop, Projekte (featured project and its neighbours), DPR 1 and DPR 2

- Beleg: Featured project island: DPR 2 fetches insel-bereich-garten-2048 (682 kB) for 1 152 px because sizes says size x 1.1 vw = 634 px while the island is 576 px wide (Island.tsx:147), so the 1254 file (309 kB) just misses; DPR 1 fetches 1254 (309 kB) for 530 px because the srcset lists only 1254w and 2048w (Island.tsx:106), the 640 file (93 kB) would do. Neighbours: 640 file (85-93 kB each) for 258 px at DPR 1, chosen by size > 9 with no srcset (Island.tsx:90); 256 (22 kB) would do. Files: welten-desktop-tag-lauf1.txt, lauf-desktop2.log
- Vorschlag: Give every island the full srcset (256w, 640w, 1254w, 2048w where the source has it) and the sizes formula of the main islands (Island.tsx:95) instead of the fixed width by size and the 1.1 factor. Saves 373 kB (DPR 2) or 216 kB (DPR 1) on the featured island and about 140 kB on two neighbours at DPR 1.
- Dateien: `src/scene/Island.tsx`

### T7 · The five small islands of the Start have no fitting file: 2.0 of 2.5 MB of pictures at DPR 2

Schwere 2 von 3, Aufwand M, Welle **B**, war schon als offen bekannt. Ort: Start on the desktop, first visit, DPR 1 and DPR 2; also Heute at DPR 1

- Beleg: sizes is right, but there is no file between 256 and 640 or between 640 and 1254. DPR 1: Projekte, Druck, Material, Wetter, Archiv and two night pictures fetch 640 for 345-389 px (x1.65-1.86), 644 kB. DPR 2: 1254 for 750-778 px (x1.6), 2 032 kB; largest insel-archiv-1254 407 kB. Heute at DPR 1 fetches 1254 (235 kB) for 706 px. On a 10 Mbit line the first island picture arrives at 0.81 s at DPR 1 and 1.53 s at DPR 2. Files: laden.txt, laden-netz10000.txt
- Vorschlag: Let scripts/optimize-island.mjs also write about 420 and about 840 px for the six main islands and their night pictures (existing sources, no new pictures), add both to variants() in Island.tsx (96-104) and raise ASSET_VERSION. Estimated from the existing file sizes: about 300 kB less at DPR 1, about 0.9-1.0 MB less at DPR 2.
- Dateien: `scripts/optimize-island.mjs`, `src/scene/Island.tsx`

### T8 · The sign on the Heute island lags up to 10 s behind a ticked task

Schwere 2 von 3, Aufwand S, Welle **A**. Ort: Heute on the desktop, after ticking a task

- Beleg: App.tsx:199 builds the quiet island signs in a useMemo that reads tasks and projects with useStore.getState(), but neither is a dependency. Ticked a task: the panel said 5 at once, the island still said "6 Aufgaben offen" and changed 3.5 s later (next ten-second tick). Picture fehler-heute-schild-nach-haken.png. Already changed in the uncommitted working copy I saw at 01:26 (tasks taken from the store with a hook).
- Vorschlag: Subscribe to tasks (and use the projects already subscribed) and put both in the dependency list. Check that the working-copy change covers projects too.
- Dateien: `src/App.tsx`

### T9 · Druck never comes to rest; six worlds render every second

Schwere 2 von 3, Aufwand S, Welle **B**. Ort: Druck with a running print (at rest); Start, Heute, Projekte, opened project, Wetter, Druck and the phone shell

- Beleg: Druck.tsx:135: the ring has transition: stroke-dashoffset 1s and gets a new value every second (183.326 px -> 183.294 px), so one transition always runs: 117 style recalculations in 10 s while the water sleeps (every other world: 0-11). useNow(1000) in Start.tsx:19, Heute.tsx:18, Projekte.tsx:19, ProjektInnen.tsx:25, Wetter.tsx:26, Druck.tsx:21, Mobile.tsx:170: 10 React passes per 10 s with 312-1 128 component runs (Wetter 113 per second); none of them shows seconds. Script time is small (11-46 ms per 10 s). Files: fehler.mjs output, welten-desktop-tag-start+heute+druck+wetter-schlaf.txt
- Vorschlag: Druck: drop the transition on the ring or feed it a value that changes at most every 10 s (useNow(10_000) for the progress). The other worlds: useNow('minute'), with useNow(10_000) where a percent or a rest time of a print is shown.
- Dateien: `src/worlds/Druck.tsx`, `src/worlds/Start.tsx`, `src/worlds/Heute.tsx`, `src/worlds/Projekte.tsx`, `src/worlds/ProjektInnen.tsx`, `src/worlds/Wetter.tsx`, `src/mobile/Mobile.tsx`

### T10 · Phone, first visit: the Start jumps 120 px when the forecast arrives

Schwere 2 von 3, Aufwand S, Welle **B**. Ort: phone Start, first visit or a new place (no forecast stored yet)

- Beleg: On a 10 Mbit line with the weather answer 300 ms late: layout shift 0.128 at 879 ms (the quote and the island row move from y=300/546 to y=420/665 as the card of the day grows), then 0.063 at 1 383 ms (a block grows from 85 to 186 px). Sum 0.15-0.19; the second visit has 0, the desktop has 0. Script start-sprung.mjs, numbers in laden-netz10000.txt (CLS 0.1455).
- Vorschlag: While a place is set and no forecast is there yet, let the weather block of the card of the day (Tageskarte.tsx:166 and the rows below it) keep the height it will have (a min-height or a quiet placeholder row), and give the block that grows afterwards its final height from the start.
- Dateien: `src/ui/Tageskarte.tsx`, `src/mobile/mobile.css`

### T11 · "wenig" below 150 g beside "fast leer" below 100 g; "+ Liste" answers nothing on the desktop

Schwere 1 von 3, Aufwand S, Welle **B**. Ort: Material on the desktop, panel "Fehlmengen & Einkauf"

- Beleg: Material.tsx:34 lists rolls with less than 150 g free as "wenig"; the island sign and the hint use 100 g (tagwerk.ts:22). Demo: the island says "ABS Grau fast leer", the panel lists two rolls (TPU Schwarz 120 g, ABS Grau 90 g); visible in welt-paar.png. The phone has no such list. "+ Liste": the phone disables the button and writes "Auf der Liste" (Mobile.tsx:393); the desktop button (Material.tsx:86) stays as it is and a second click does nothing (the store refuses the duplicate, store.ts:468). CLAUDE.md still says the two thresholds stand twice in tagwerk.ts and Hinweise.tsx: no longer true, Hinweise.tsx:1 imports them. The 150 g threshold is already changed in the uncommitted working copy.
- Vorschlag: One threshold (FAST_LEER_G) for sign, hint and panel; the desktop button shows "Auf der Liste" and is disabled like on the phone; remove the stale sentence from CLAUDE.md.
- Dateien: `src/worlds/Material.tsx`, `src/lib/tagwerk.ts`, `CLAUDE.md`

### T12 · Closing a sheet forces three to four more whole-page recalculations

Schwere 1 von 3, Aufwand S, Welle **B**. Ort: desktop and phone, closing any sheet

- Beleg: Trace of closing "Einstellungen" and a roll: forced by src/ui/gehen.ts (reads getComputedStyle and getAnimations after writing classes and styles) and src/ui/Sheet.tsx (focus and scroll positions), each over 984-1 750 elements, 22-34 ms each here; long tasks of 80-145 ms on every close in bogen-desktop.txt. Most of the size comes from finding T2.
- Vorschlag: After T2 measure again with stil.mjs; if the forced passes are still large, read first and write afterwards in gehen.ts (one read of the leave time and the animations before the classes are set).
- Dateien: `src/ui/gehen.ts`, `src/ui/Sheet.tsx`

### Ideen

- **Glass that floats** (Aufwand S): Once the parallax is cheap (T1), give the panels a very small counter-move of 2 to 4 px against the islands, with one transform on one element. Warum: The glass then hangs in front of the landscape instead of being stuck to the window: more depth, alive and calm, at almost no cost.
- **Islands arrive** (Aufwand M): On the first picture of a visit let each island rise and fade in over about 400 ms as its file is ready, the near ones first; the component already knows when its picture has loaded. Warum: Today the islands pop in as their files land, which looks patchy on the slow DPR 2 load (first island at 1.5 s on a 10 Mbit line). A composed arrival turns the wait into part of the scene.
- **The world change as a camera move** (Aufwand L): Move the islands with transform only (measure old and new place, animate the difference) instead of changing left, top and width; same flight, no layout and repaint of the pictures on every frame. Prototype first, the look's drops must follow. Warum: The flight to a world is the app's signature move; on weak machines it stutters because the browser lays out six pictures per frame (reported as layout shift 0.02 to 0.13 on every world change).

Nicht geprüft: No real GPU, no real phone, no Safari or Firefox: the cost of the water while awake (11 to 22 % of the main thread in software rendering) and of backdrop-filter cannot be judged here. Milliseconds were taken on a machine eight other critics used at the same time and were not repeated on a quiet one; counts are exact. The fixes for T1 and T2 were tried by changing the page at run time, not by building, and the look's own checks (pruefen.mjs, desktop.mjs, blase.mjs) were not run against them; T3 was only counted, not tried. The service worker was blocked in every run; what an installed app stores was read from sw.js (46 files, 1 614 kB), not measured. Not measured: signed-in state, live sync, Bambu cards with real data, the empty workshop. The heap grows 18 to 37 kB per round through all worlds with flat DOM nodes and listeners; I did not trace what holds it or whether it levels off. Unused CSS (55 % of rules matched on the desktop, 44 % on the phone, 66 % in either) is an estimate from one session per shell; the saving from new island widths is an estimate from existing file sizes. The working copy was being changed by somebody else while I worked: line numbers are those of commit 1e858b8, and I checked the uncommitted state only for T1 to T9 and T11, not for T10 and T12.
