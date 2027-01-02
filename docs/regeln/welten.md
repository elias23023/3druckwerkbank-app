# Welten: Heute, Projekte, 3D-Druck, Material, Wetter, Archiv

Lies das, bevor du `src/worlds/**`, eine Handy-Seite `src/mobile/M*.tsx`, `src/lib/**` mit Rechnungen einer Welt oder die passenden Bögen in `src/forms/**` anfasst. Buchungen und Abgleich: `docs/regeln/abgleich.md`. Aussehen und Raster: `docs/regeln/look.md`, `docs/regeln/oberflaeche.md`.

## Für alle Welten
- **Jede Rechnung hat genau eine Stelle** in `src/lib`, rein und mit Test. Ansichten rechnen nie selbst. Handy, Tisch, Suche und Hinweise fragen dieselbe Funktion.
- **Jede Angabe steht an genau einem Platz.** Felder ohne Inhalt entfallen, Leeres wird als leise Reihe angeboten („+ Bild“).
- Eine Tat je Fläche ist der Hauptknopf.
- Jede Ansicht hat einen Zustand ohne Drucker, ohne Ort, ohne Verbindung und mit sehr vielen Einträgen.
- Nie mit festen 24 Stunden über Mitternacht rechnen (`setDate`, nicht `+ 86400000`): Der Tag der Zeitumstellung hat 23 oder 25.
- Was läuft, sagt überall dasselbe: `laeufe()`, `druckzeilen()`, `laufWort()` (`src/lib/tagwerk.ts`). Die Meldung des Druckers zählt vor der Schätzung und gilt 15 Minuten, in Pause 12 Stunden.
- Was als Nächstes kommt: `schrittreihe` (`src/lib/naechste.ts`). Was ausgeht: `gehtAus` und `hatErsatz` (`src/lib/tagwerk.ts`), „fast leer“ heißt überall unter `FAST_LEER_G` (100 g frei). Der Satz unter dem Namen einer Welt: `src/lib/weltsatz.ts`. Der Satz am Start: `src/lib/startsatz.ts`.

## Inseln und Start
- Höchstens zwei Schilder an den Hauptinseln, in dieser Reihenfolge: Ergebnis buchen, Druck läuft, Wartung überfällig, Rolle fast leer, Trockner (`lebenszeichen()`). Den Satz für beide Hüllen gibt `src/lib/inselstand.ts`.
- Ganz ferne Inseln haben Deckkraft 0 und sind nicht anklickbar. Die Insel selbst öffnet, es gibt keinen „Öffnen“-Knopf. Kein Schleier, keine Unschärfe auf hinteren Inseln.
- Die Szene wartet nie: `KAMERA = false` (`src/scene/kamera.ts`, Kamerafahrt beim Weltwechsel) bleibt aus, bis der Eigentümer sie am echten Rechner gesehen hat.
- Die Tageskarte passt am Desktop ohne Verkleinern in ihr Feld (`style.zoom` an `.tk__fit` bleibt 1). Die Zahl 44/60 in `src/styles/runde/tageskarte.css` gehört zu den Maßen der Sonnenkurve in `src/ui/Tageskarte.tsx`.
- Der Spruch steht nur auf der Startseite.
- Erster Tag: `src/ui/Erststart.tsx`, Rechnung `src/lib/erstertag.ts`, Schlüssel `3druckwerkbank:willkommen`. „Erste Schritte“ lässt sich in den Einstellungen wieder zeigen. Der erste gebuchte Druck wird bis 5 Uhr früh gefeiert (`PrintJob.bookedAt`).
- „Erste Schritte“ geht mit Drucker, Rolle und Projekt zum ersten Druck über, auch ohne Ort fürs Wetter; der offene Ort bleibt als Zeile davor und zählt dann nicht mit („Der erste Druck: 0 von 3 erledigt“, `schritteWort`). Planen, Start, Ergebnis sind eine Kette: kein Haken ohne den davor, ein abgebrochener Druck zählt nicht (`schritteStand`).
- Gleich nach dem Anmelden, solange die Werkstatt leer ist und die aus dem Konto noch lädt, zeigen „Erste Schritte“ und der Satz am Start nichts (`kommtNoch`). Ob eine Werkstatt leer ist, sagt `werkstattLeer`; eine neue Liste im Store gehört auch dorthin (`node scripts/erstertag-test.mjs` vergleicht mit `hasData`).
- Die Tour sagt an einer Insel ohne eigene Einträge (kein Drucker, keine Rolle, nichts im Archiv), was dort stehen wird, und fordert nichts zu öffnen auf (`stationsText`, `src/lib/entdeckungsreise.ts`).
- Keine Null, wo nichts gezählt ist: Betriebsstunden eines Geräts nur aus `stundenFeld`, der Bestand im Bogen „Werkstatt wählen“ nur aus `bestand`. Eine Werkstatt ohne einen Eintrag sagt dort „Noch leer.“, die offene wie die gespeicherte andere (`peekWorkspace`, `src/lib/workspace.ts`).

## Heute
- Aufgaben in der Reihenfolge des Tages: `tagesAufgaben` (`src/lib/heuteplan.ts`: überfällig, heute nach Uhrzeit, ohne Termin, später). Sechs Zeilen, dann „n weitere“. Der Haken merkt sich seine Zeit (`Task.doneAt`), „Heute erledigt“ nimmt ihn zurück; bei einer Trocknung bekommt die Rolle ihr früheres Datum wieder (`hake`, `src/lib/aufgabentat.ts`: was der Store beim Start braucht, steht dort, nicht in `heuteplan.ts`). Gezeigt werden nur `currentTasks` (ohne archivierte und gelöschte Projekte).
- „Auf morgen“ (`postponeTask`) verschiebt nie eine Trocknung: Ihr `due` ist das Ende der Trocknung.
- „Dein Tag“ ist ein Band vom Jetzt bis in die Nacht: `src/lib/tagesband.ts`, `src/ui/Tagesband.tsx`, Klassen `.tb-…`. `.tb` allein gehört dem Sonnenweg der Tageskarte. Material steht dort nur, wenn ein wartender Druck deshalb nicht starten kann.
- Sind alle heutigen Aufgaben erledigt, leuchtet die Hütte bis Mitternacht (`tagGeschafft`). Von Sonntag 18 Uhr bis Montag Mittag erzählt „Tagwerk“ die Woche (`erzaehlteWoche`).
- Einkauf kommt nur aus `src/ui/Einkaufszeilen.tsx`. Warum eine Rolle dort steht, schreibt `bedarfGrund` (`src/lib/einkauf.ts`).
- Der Text einer Aufgabe öffnet ihr Projekt, ohne Projekt ihr Gerät, in beiden Hüllen.

## Projekte
- Der Filter entscheidet, welche Inseln schweben. Er wird nur aufgehoben, wo der Nutzer ein verstecktes Projekt nennt oder eine andere Werkstatt öffnet (`turnTo` in `src/worlds/Projekte.tsx`). Filter erscheinen ab acht Projekten (`FILTER_AB`).
- „Alle Inseln“ (Taste A) ist ein Bogen (`{ kind: 'inseln' }`). Schilder der Nachbarinseln: `projektZustand` (`src/lib/projektreihe.ts`).
- Neues Projekt: Vorschläge für die Insel aus `src/lib/projektwelt.ts`. `projektwelt-test` liest `LIB` aus `src/forms/ProjektForm.tsx` als Text: Wandert `LIB`, wandert der Test mit. „Als Idee speichern“ braucht nur einen Namen.
- **Geöffnetes Projekt:** ein Hauptfeld (Name, Stationen, nächster Schritt mit einem Knopf, Zahlen), dazu Aufgaben, Drucke & Material, Mappe, Bilder. Rechnung: `src/lib/projektweg.ts`, `projektdrucke.ts`, `projektmappe.ts`.
- **Der Hauptknopf kommt aus `naechsterSchritt()`** (`src/lib/naechsterSchritt.ts`), mit `useStartSperre()`. Drucke gehen vorher immer durch `wieGemeldet`.
- Seltene Taten stehen in `src/lib/projekttaten.ts`: Mehrmenü und Suche lesen dieselbe Liste. Neue Taten gehören dorthin.
- Stationen und Meilensteine wandern beim Start und beim guten Ergebnis von selbst mit, im selben Schritt von „Rückgängig“.
- Termine: Bogen `termin`, `src/lib/termin.ts`, Kalenderdatei `src/lib/kalender.ts`. Wo ein Termin erscheint, entscheidet allein `terminLage` (`src/lib/heuteplan.ts`).

## 3D-Druck
- Das Hauptfeld folgt dem Druck, der dich braucht (`hauptdruck`). Je Drucker eine Kachel mit Uhr, einer Zeile und genau einer Tat: `src/lib/werkbank.ts`. Die Reihenfolge der Kacheln ist fest.
- Die Seite rechnet mit einem gemeinsamen Zeitpunkt (`jetzt` in `src/worlds/Druck.tsx`), sonst steht „22:59“ neben „23:00“.
- Sätze neben der Druckerbank rechnet nur `src/lib/druckecke.ts`. Der Plan: `druckplan()`, das Band: `src/lib/druckband.ts`.
- Gramm und Strom des gewählten Drucks schreiben `verbrauchWort` und `stromWort` (`src/lib/druckecke.ts`), die Kilowattstunden kommen aus `druckKwh` (`src/lib/buchung.ts`). Ein Druck ohne geplante Gramm nennt keine.
- Der Druckplan mit dem Verlauf steht in beiden Hüllen, sobald es Drucke gibt, auch ohne Drucker. Eine fertige Trocknung hakt „Herausgenommen“ am Trockner ab, in beiden Hüllen (`offeneTrocknung`).
- **„Start eintragen“ ruft immer `starteDruck(printId)`** (`src/ui/druckStarten.ts`): ein Tipp, wenn nichts dagegen spricht, sonst der Druck-Bogen mit dem Grund.
- Überfällige Wartung sperrt nichts, sie warnt. Fehlendes Material und eine abgelegte Rolle sperren den Start (`isProjectBlocked`, `rolleWaehlen`).
- **Drucke buchen sich nie selbst.** Ist die Zeit um, steht nur `resultDue`; das Ergebnis bestätigt der Nutzer. Ein laufender Druck endet über `{ kind: 'druck', printId, wahl: 'abgebrochen' }`.
- „Druck planen“ (`src/forms/NeuerDruckSheet.tsx`, Startwerte `src/lib/druckform.ts`) erfindet keine Gramm und keine Dauer. Eine nicht gewählte Rolle ist etwas anderes als „ohne Rolle“. Der Bogen kennt `wann`: geplant, jetzt gestartet, war schon fertig.
- Importierte Drucke warten im Bogen `eingang`, bis sie zugeordnet oder ignoriert werden (`PrintJob.ignored`).
- Druckermodelle stehen in `MODELLE` (`src/lib/geraeteform.ts`) nur mit gesicherten Angaben, die Leistung bleibt leer.
- Die Simulation (`src/ui/Druckprobe.tsx`) gibt es nur in der Beispiel-Werkstatt.
- Anker der Prüfwerkzeuge nicht umbenennen: `.druck-haupt .bank__oeffnen`, `.panel--haupt .druck-oeffnen.btn--primary`, `.dp-panel`, `.dp-eingang`, `.wx-jetztfeld .wx-uhr`.

## Wartung
- Eine Checkliste je Gerät (`src/ui/Wartung.tsx`): Haken, freies Feld „Womit?“, Link zum Hersteller. Abgehaktes bleibt als Protokoll, ein wiederkehrender Punkt (`everyDays`) bekommt seinen nächsten Termin.
- **Keine eigenen Anleitungen schreiben.** Das Wie steht beim Hersteller. Bekannte Seiten: `src/lib/wartung.ts`; `Device.maintenanceUrl` hat Vorrang.
- Druckstunden und Gramm seit der letzten Wartung zeigt `src/lib/wartungsplan.ts`. Der Geräte-Bogen entscheidet seinen Reiter einmal beim Öffnen (`geraetReiter`).

## Material
- **Wo eine Rolle liegt, wird gerechnet:** `rollenort()` (`src/lib/rollenort.ts`: Meldung des Druckers `Spool.tray`, dann Slot, dann Lagerort). In `Spool.location` steht nur der Lagerort des Nutzers. Kopien aus `mitOrt()` werden nie gespeichert.
- Eine Rolle für einen Slot wählt man nur mit `src/ui/Fachwahl.tsx`.
- **Der Materialbedarf kommt nur aus `src/lib/bedarf.ts`**, nie „Rest minus reserviert“ von Hand.
- Aufgebraucht ablegen (`retireSpool`, `Spool.emptiedAt`): Eine abgelegte Rolle erscheint in keiner Auswahl (`waehlbar`), hält keinen Bedarf, geht in kein Fach und wird vom Abgleich mit Bambu nicht übernommen. Sie kommt zurück, wenn sie mit Filament in einem Drucker steckt.
- Wird eine Rolle gelöscht, behalten ihre Drucke Material und Preis (`PrintJob.material`, `eurPerKg`).
- Eine Buchung, die mehr nimmt, als auf der Rolle ist, wird abgelehnt (`rolleLeer`).
- Trocknen ist ein Zustand der Rolle (`startDrying`, Aufgabe mit `spoolId`). Profile nur zur Materialfamilie (`src/lib/rollenform.ts`); eigene Temperaturen erfindet die App nicht.
- Regal: bis 10 Rollen ein Brett ohne Bedienung (`EIN_BRETT`), darüber mit Suche und Farben (`src/lib/regal.ts`). `materialrat.ts` ist allgemeines Wissen, keine Herstellerangabe, und sagt das.
- Lebenslinie: `src/lib/rollenleben.ts` rechnet rückwärts vom heutigen Rest. Was keinem Druck gehört, ist gestrichelt.
- Der gedruckte Code einer Rolle öffnet `#/material/<24 Zeichen>`.

## Wetter
- **Nie `weather.data.current` lesen:** `jetztWerte(data, now)` und `jetztCode(data, now)` (`src/lib/wetterlage.ts`). Ist die Vorhersage zu alt, sagt die App das.
- `src/lib/weather.ts` und `src/lib/wetterlage.ts` gehören zum Hauptskript: Abruf, Ort, Code und das Wetter von jetzt. Was nur die Wetterseiten rechnen und sagen (Ortssuche, Arbeit draußen, Taupunkt, Hinweise, Diagramme, Satz des Tages), steht in `src/lib/wetterrechnen.ts` und `src/lib/wettersatz.ts` und lädt erst mit ihnen. Die beiden frühen Dateien importieren von dort nichts (`node scripts/erstes-bild-test.mjs`).
- **Zeiten von Open-Meteo gehen immer durch `nachUhr()`** (`src/lib/weather.ts`): Eine Antwort kennt nur einen festen Zeitversatz.
- Regen, Regenrisiko, Strahlung und Böen gelten bei Open-Meteo für die Stunde davor. `readHourly` legt sie auf ihre Stunde.
- Neue Felder der Anfrage: in `types.ts` optional, `WEATHER_FIELDS` erhöhen **und** `aufStand()` beibringen, den vorigen Stand umzurechnen.
- Ohne Ort gibt es kein Wetter: vorher `hasPlace(settings.location)` fragen, Bausteine `KeinOrt` und `OrtKnopf`, Bogen `ort`. Ein Ort ändert sich nur über `setLocation` (leert das alte Wetter), gesucht wird mit `searchPlaces`. Nie einen Ort fest im Text nennen.
- Der Abruf der Vorhersage hat eine eigene Frist (`WETTER_FRIST_MS`, 20 Sekunden, bis zum Ende der Antwort): Danach steht „der Wetterdienst antwortet nicht“, die alte Vorhersage bleibt, und der nächste Versuch wartet wie nach jedem Fehlversuch. Ein Abbruch durch den Aufrufer bleibt ein `AbortError`.
- Was bei „Mein Standort“ schiefging, sagt `standortSatz()` (`src/lib/wetterrechnen.ts`) nach dem Code des Browsers. Jede Meldung der Ortswahl nennt den nächsten Schritt.
- „Für die Werkstatt“: drei Antworten nur aus `src/lib/werkstattwetter.ts`. Die Schwellen sind Faustregeln der App und stehen so da: Jede Schwelle von `DRAUSSEN` (auch Regenrisiko und Böen) steht im Text der Regel und in der sichtbaren Zeile „Faustregeln“, beide aus `DRAUSSEN_REGEL`. `draussenGrund()` ist die eine Regel für draußen, `dryWindow` braucht die Tage der Vorhersage. Regen und Schnee sagt überall `regenAussicht`.
- Schnee heißt nie Regen: Was Schnee ist, sagt nur `schneit()` (`src/lib/weather.ts`), das Wort eines nassen Stücks `nassWort()` (`src/lib/wettersatz.ts`). Was fällt oder kommt, nennt eine Ansicht nie selbst „Regen“.
- Hinweise (`weatherAlerts`): Frost, Hitze und UV nennen für heute nur die Stunden, die noch kommen; die folgenden Tage ihre Tageswerte. Starker Niederschlag beginnt mit seiner ersten nassen Stunde und heißt nach dem, was fällt: „Starkregen“ nur, wenn es auch im nassen Stück danach nicht schneit.
- Diagramme sind Inline-SVG ohne Bibliothek (`src/ui/WetterDiagramme.tsx`). Je Feld eine Achse, nie zwei Skalen. Jedes Diagramm hat einen Zustand ohne seine Werte.
- Solarplan: Er empfiehlt nur, er steuert nichts.
- Tage bis zur nächsten Jahreszeit: `daysUntilNextSeason` von Mitternacht zu Mitternacht. Tipps der Jahreszeit höchstens 58 Zeichen.

## Archiv
- Werkschau: `src/ui/Werkschau.tsx`, `src/lib/werkschau.ts`. Gezählt wird überall wie im Jahrbuch: jeder Druck, der im Jahr geendet hat.
- Von welchem Jahr das Archiv spricht, entscheidet allein `buchJahr` (`src/lib/jahresbild.ts`). Der Januar gehört dem alten Jahr.
- „… davon in diesem Jahr“ im Kopf des Archivs und in der Suche schreibt `fertigWann()` (`src/lib/weltsatz.ts`). Hat das laufende Jahr noch kein fertiges Projekt, nennt es das Jahr davor („… davon im letzten Jahr“).
- Material und Drucker eines fertigen Projekts rechnet `archivStoff()` (`src/lib/projektreihe.ts`) aus seinen Drucken: für Suche und Auswahlfelder im Archiv am Schreibtisch, für die Suche im Archiv am Handy und für die Suche in „Alle Inseln“ und „Ganzes Archiv“ (`src/ui/AlleInseln.tsx`).
- Der Satz am Start kündigt das Jahresbild vom 27. Dezember bis 6. Jänner an, bis das Buch dieses Jahres in diesen Tagen auf dem Gerät offen war. Nur dann merkt sich das Gerät das Jahr (`merktBild`, `src/lib/startsatz.ts`); das Buch eines anderen Jahres oder an einem anderen Tag merkt nichts. Ein Merker für ein Jahr, dessen Rückblick noch nicht begonnen hat, zählt am Start nicht und wird dort gelöscht (`merkerGilt`).
- Der Bericht eines Projekts ist ein Album (`src/forms/BerichtSheet.tsx`, `src/lib/album.ts`), geprüft mit `album.mjs`. Das Jahresbild zeichnet der Browser (2160×2700).
- Zurückholen: `reopenProject`, mit „Rückgängig“.
- Zahlen eines Drucks nur über `druckStunden`, `druckerVon`, `bilanz` (`src/lib/buchung.ts`).

## Messinstrumente
- Instrumente stehen in `src/ui/Messing.tsx` (`Druckuhr`, `Zeigerblatt`, `AmsKlima`), dieselbe Familie wie die Inseluhr. **Neue Messwerte bekommen ein Instrument daraus, keinen neuen Ring.** Die Zahl steht immer als Text dabei. Skalen in `SKALA`. Ihre Farben stehen im Bauteil, weil Messing in beiden Tönen gleich ist. Die Feuchtegrenzen 20 und 40 % sind eine Faustregel der App.

## Neu (noch einzuordnen)
- Das Sonnenfenster kommt auf Start, Heute und Wetter nur aus `src/ui/sonnenfenster.ts`, die Reihenfolge laufender Drucke nur aus `druckzeilen()`.
- Ein Start mit überfälliger Wartung nennt seinen Grund: Steht er nicht sichtbar neben dem Knopf, öffnet der Knopf den Druck-Bogen, und erst dort wird gestartet (`starteDruck(printId, gesagt)`).
- „Druck planen“ aus einer Druckdatei (`src/forms/useDruckdatei.ts`): Die Datei füllt nur Felder, die niemand von Hand gesetzt hat, auch beim Wechsel der Platte. Jede Platte wird ein eigener Druck. Warum eine Rolle vorgeschlagen ist, steht in `Teilzeile.grund` und wird nie gespeichert.
- `FileRef.geschnitten` sagt, dass eine `.3mf` am Projekt geschnitten ist. Es wird nur beim Ablegen festgestellt; ob „Druck daraus planen“ erscheint, sagt nur `planbar()`.
- Heute: Der nächste Druck steht als Zeile unter den laufenden, mit Grund und „Starten“. Erst ab drei Zeilen zieht der Knopf in den Kopf.
- Den Namen eines Drucks, den nur der Drucker kennt, kürzt `ohneEndung()` (`src/lib/format.ts`), damit derselbe Druck überall gleich heißt.
- Liegt die Rolle noch im Trockner, sagt der Druckplan „… trocknet noch bis …“ und rechnet den Beginn danach. Es warnt und sperrt nicht („Start trotzdem eintragen“). Wer `druckplan()` oder `startSperre()` ruft, gibt deshalb `tasks` mit. Die Zeiten kommen nur aus `imTrockner()`.
- Der Druckplan steht nach der Uhr. „Nach vorne“ stellt vor den nächsten Druck, der denselben Drucker oder dieselbe Rolle braucht (`tauschpartner`, `src/lib/reihe.ts`), an allen anderen dazwischen vorbei.
- Eine Rolle ohne Preis kostet nichts: Die App setzt keinen Schätzwert ein. Summen sagen dazu, wie viel Gramm ohne Preis sind (`ohnePreis`, `kostenWort`), der Druck führt zur Rolle. Eurobeträge schreibt nur `fmtEur`.
- Wie lange ein Druck gedauert hat, sagt überall `druckStunden()`.
- Was auf einer Rolle ist, schreibt nur `restWort()` (`src/lib/rollensuche.ts`): das Gewicht, und sobald Drucke etwas reservieren „… frei“. So steht im Regal, am AMS und in jeder Auswahl dieselbe Zahl.
- Spricht etwas gegen einen Start, sagt es auch der nächste Schritt eines Projekts (`warnung` in `src/lib/naechsterSchritt.ts`), und sein Knopf ist dann nicht der betonte.
- Eine neue Rolle übernimmt Marke und Preis nur von der letzten Rolle desselben Materials, sichtbar als „wie zuletzt“.
- Die Zeile eines Drucks im Tagebuch schreibt `verlaufszeile`. Wer gespeicherte Zeilen vergleicht oder zeigt, liest sie durch `zeilentitel`, denn ältere heißen „Druck Fehldruck: …“.
- Ob ein Druck in einer Jahreszahl zählt, sagt nur `zaehltMit()` (`src/lib/jahrbuch.ts`), für Jahrbuch und Suche gleich. Abgebrochene nennt die Suche getrennt.
- Die Zeile über den Strom schreibt nur `stromzeile()` (`src/lib/druckplan.ts`): Geschätztes und am Zähler Gemessenes stehen getrennt, nie in einer Summe als „gemessen“. Die Summen des Verbrauchsprotokolls in den Einstellungen rechnet `stromsummen()` daneben: gemessen und geschätzt je für sich, ein Eintrag ohne Quelle zählt als geschätzt.
- „In n Tagen“ rechnet nur `inTagen()` (`src/lib/termin.ts`): Kalendertage, damit die Uhrzeit über die Zeitumstellung gleich bleibt.
- Die Drucke oder Aufgaben eines Projekts in einer Schleife über Projekte holt `jeProjekt()` (`src/lib/jeProjekt.ts`), sonst läuft jede Liste je Projekt einmal durch.
