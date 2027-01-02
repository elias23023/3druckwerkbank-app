# Oberfläche: Hüllen, Bögen, Suche, Leser, Handy, installierbare App

Lies das, bevor du `src/App.tsx`, `src/router.ts`, `src/ui/**` (Bögen, Kopf, Suche, Hinweise), `src/mobile/**`, `src/forms/**`, `src/scene/Stage.tsx`, `src/styles/**`, `public/sw.js`, `src/lib/pwa.ts` anfasst. Farben und Knöpfe: `docs/regeln/look.md`. Einzelne Welten: `docs/regeln/welten.md`.

## Drei Darstellungen
- **Feste Bühne** ab 1600×906 (Felder rund um die Szene), darunter **fließende Seite**, auf dem Handy die **Handy-Hülle**. Die Zahlen stehen in Media-Queries und in `src/lib/groesse.ts`; `groesse-test` hält sie zusammen.
- Die Bedingung für die Handy-Hülle steht zweimal: `MOBILE_QUERY` (`src/ui/Lazy.tsx`) und `HANDY` (`vite.config.ts`). Beide gemeinsam ändern (`handy-test`).
- Die gemeinsamen Regeln für Bogen, Schleier, Suche und Hinweis am Handy stehen je zweimal (`global.css`, `runde/boegen.css`, `runde/heute.css`): bis 900 px für beide Hüllen, darüber (hochkant bis 1100 px, quer bis 1000 px) mit `:where(.m-shell)` nur für die Handy-Hülle. Beide Blöcke gemeinsam ändern (`handy-test`). Ebenso Kopf und Jahresbild des Jahrbuchs (`runde/archiv.css`). Kein Block der App endet bei 900 px ohne diesen zweiten.
- Layout immer ansehen bei 1920×1080 und 2000×993 (Bildschirm des Eigentümers), Handy bei 390×844 und 360×740, hell und dunkel, mit „Schrift: Groß“, in der leeren Werkstatt und als Leser.
- Kein Feld einer Welt rollt bei 1920×1080 und 2000×993. Inseln werden nie von Texten oder Feldern überdeckt.
- **Raster:** Spalten und Hauptfeld kommen aus `src/ui/spalten.ts` (Seite 22 %, Hauptfeld 46 % ab 27 %, untere Linie `UNTEN` 10,5 %). Felder wachsen von der unteren Linie nach oben. Seitenfelder liegen in `PanelColumn`. Nach Änderungen: `raster.mjs`.
- Regeln für die Höhe einer Spalte stehen nur in der Media-Query der festen Bühne, sonst zerstören sie die fließende Seite.
- In einer vollen Spalte gibt nur das letzte Feld nach (`flex-shrink: 1000`). Der Inhalt eines Feldes hat innen 3 px Luft für den Fokusrand.
- Fließende Seite: Die Szene ist außer am Start ein Streifen, das Hauptfeld kommt zuerst. Am Start ist `.stage` selbst das Raster und `.ui` steht auf `display: contents` (`src/styles/runde/start.css`): Wer über den Inseln etwas ergänzt, erhöht `--kopf`, sonst rutschen die unteren Inseln vom ersten Bildschirm.
- Die weiche Kante unter Kopf und Leiste sind zwei Unschärfestreifen (`.stage::before`, `::after`), nie eine Maske.
- Größen je Thema stehen in `src/styles/runde/<thema>.css`. Eigene Regeln einer Welt gehören in ihre Datei, nicht nach `global.css`.
- Eine Reihe springt nicht, wenn ihre Wahl den Inhalt darunter ändert: `tab-ruhe` hält die Höhe unter Reitern, `feld-wechsel` im Bogen, `grid2 grid2--wahl` legt Optionen am Handy untereinander, `feld-breit` nimmt die ganze Breite.
- Tippflächen am Handy: 40 px auf Seiten, Reiter in Bögen 34 px, Knöpfe im Fuß eines Bogens 42 px.

## Rendern
- **Nie eine Komponente innerhalb einer Komponente anlegen:** Sie wird bei jedem Durchlauf ersetzt, Fokus und gehaltener Druck gehen verloren.
- Eine gemeinsame Uhr: `useNow('second' | 'minute' | ms)`, `onClock()` (`src/lib/time.ts`). Welten laufen mit `'minute'` oder `10_000`, nur die Inseluhr mit `'second'`. Für gerade Gebuchtes `Math.max(now, Date.now())`. Im verdeckten Tab steht die Uhr.
- Die App lädt in Teilen (`src/ui/Lazy.tsx`): Welten, Hüllen, Bögen. Ein Ladefehler wird neu versucht, jeder Teil hat seine Fehlergrenze.
- Den Titel des Tabs schreibt nur `src/App.tsx`; den Namen der offenen Werkstatt gibt `useOffenerName()` (`src/ui/Bereich.tsx`).
- `--px` und `--py` (Parallaxe) werden nicht vererbt: Wer sie liest, steht in `MOVED` (`src/scene/Stage.tsx`).

## Bögen (`src/ui/Sheet.tsx`)
- **Immer über `navigate()` gehen, nie `location.hash` setzen.** Ein offener Bogen und die offene Suche sind je ein Eintrag im Verlauf (`src/lib/verlauf.ts`).
- Ein Bogen mit Feldern fragt vor dem Schließen „Eingaben verwerfen?“. Schreibt er sofort in den Store, braucht er `sofort` (einzelne Felder `data-sofort`). Bleibt er nach dem Speichern offen, zählt er `stand` hoch, sonst fragt er nach längst Gespeichertem. Zeigt er etwas nur einmal (Wiederherstellungscodes), bekommt er `haelt`; die Frage stellt dann sein `onClose`.
- Höhe am Desktop: so hoch wie der Inhalt, mit Reitern oder Schritten fest 640 px (`--bogen-fest`), offen nie niedriger. Am Handy mit Reitern fest.
- **Am Handy ergänzt der Bogen selbst „Fertig“**, wenn kein Knopf im Fuß ein Wort aus `SCHLIESST` trägt. Keinen eigenen Schließen-Knopf dafür bauen.
- Der Schleier `.sheet-back` steht vor dem Bogen im Dokument, sonst rutscht die Bühne. Der Fokus kehrt zum Öffner zurück, sonst zum nächsten vorhandenen Elternteil. Über der Bildschirmtastatur hebt sich der Bogen.
- Solange ein Bogen oder die Suche offen ist, wechselt die Hülle nicht (`useHeld`): Drehen verliert keine Eingabe.
- **Keine Browser-Dialoge** (`confirm`): der Hinweis mit „Rückgängig“ oder eine Frage im Bogen (`.import-frage`, `.konto-frage`). `buchung-test` prüft das.
- Eine neue Bogenart: Eintrag in `SheetKind` (`src/store.ts`), Fall in `src/ui/SheetHost.tsx`, Entscheidung in `src/lib/lesen.ts`.
- Ein offener Bogen zeichnet immer etwas. Fehlt sein Eintrag („Rückgängig“, ein anderes Gerät), zeigt `SheetHost` einen Bogen mit einem Satz und „Schließen“ (`src/lib/bogenfort.ts`). Ein Bogen, der ohne seinen Eintrag nichts zeichnen könnte, steht dort. „Druck ändern“ an einem Druck, der nicht mehr wartet, sagt das selbst (`nichtMehrZuAendern`) und wird nie zu „Druck planen“.
- Zeilen mit Bedienteilen im Bogen: `zeile2` mit `zeile2__taten`, im Rollen-Bogen `.rollenzeile`. Eine versteckte Datei-Eingabe trägt `datei-leise` statt `hidden`.
- Einstellungen haben Abschnitte mit Sprungleiste (`src/ui/Sprungleiste.tsx`).

## Formulare
- Zahlen über `Zahlfeld` (`src/ui/Zahlfeld.tsx`, Regeln `src/lib/zahl.ts`): Das Feld hält Text, gespeichert werden Zahlen. Dauer versteht `3h24`, `3:24`, `204`, `45s`. Eine Einstellung schreibt ein geleertes Feld nicht als 0.
- **Ein gesperrter Hauptknopf nennt seinen Grund.**
- Die App erfindet nichts: keine Gramm, keine Dauer, keine Temperatur, keine Leistung. Unbekanntes bleibt leer. Ein geleertes „Gewicht neu“ einer Rolle sperrt das Speichern (`gewichtGrund`, `rollengewicht` in `src/lib/rollenform.ts`), es wird nie zu 1000 g.
- Adressen von Modellen nur mit http(s) (`Project.modelUrl`, `modellAdresse`).

## Suche und Tasten
- Strg+K öffnet und schließt die Suche. Zahlen 0 bis 6 wechseln die Welt, `A` zeigt „Alle Inseln“.
- Neuer Befehl: in `buildIndex` (`src/lib/search.ts`) mit `a(...)`. Neues Feld einer Welt: ein Wort in `INHALT`. Die leere Suche beginnt mit „Jetzt“ (`src/lib/kompass.ts`). Fragen beantworten `src/lib/suchfragen.ts` und `src/lib/zeitsuche.ts`.
- Wer nach einem Weltwechsel den Fokus setzt, nimmt `fokusNach()`, nie sofort: Der schließende Bogen gibt ihn sonst zurück.
- Zeilen, die man tippen kann, bekommen `tipp()` (`src/ui/tipp.ts`).
- Die Suche sagt einem Vorleser, wie viele Treffer es gibt (`src/lib/suchansage.ts`). Ist die Liste abgeschnitten, steht das auch am Handy, als ihre letzte Zeile.

## Hinweise
- Löschen und Buchen bringen ihren Hinweis mit „Rückgängig“ selbst mit (`docs/regeln/abgleich.md`): danach keinen eigenen Toast.
- `Ansage` in `src/ui/Toast.tsx` spricht die Hinweise; `.toast` bekommt keine Rolle. Ein Feld ist ein benannter Bereich mit Überschrift 2.
- Die Liste am Blitz kommt aus `src/lib/hinweisliste.ts` („Später“ 7 Tage, die Zahl zählt nur Neues). Leise Zeiten unterdrücken nur die Zahl.
- Geht die Uhr des Geräts um fünf Minuten oder mehr falsch, steht das als Hinweis am Blitz (`uhrSatz`, `src/lib/serverzeit.ts`): gemessen an der Uhr des Servers, erst wenn zwei Antworten im Abstand von 10 Sekunden dasselbe sagen. Steht er, nimmt ihn nur eine Antwort weg, die die Uhr richtig findet oder um mehr als eine Minute anders misst. Er warnt nur, sperrt nichts und speichert nichts. Eine falsche Zeitzone bei richtiger Weltzeit erkennt er nicht.

## Wer nur liest
- Allein `src/lib/lesen.ts` sagt, ob jemand nur liest; Hooks in `src/ui/Lesen.tsx`. Am Store sperrt der Wächter (`docs/regeln/abgleich.md`).
- **Ein Bogen, der Einträge ändert, gehört in `BEARBEITEN`**, `Sheet.tsx` sperrt darin von selbst. Bögen nur zum Schreiben stehen in `bogenNurZumSchreiben`. `lesen-test` verlangt für jede Bogenart eine Entscheidung.
- `data-lesen="frei"` an Knöpfen, die nur zeigen, `data-lesen="zu"` an schreibenden Teilen in freien Bögen. Datei-Eingabe außerhalb eines Bogens: `onClick={haltLeser}`.

## Handy (`src/mobile/`, eine Datei je Seite)
- Leiste: Start, Heute, Projekte, Wetter, Mehr. `#/mehr` ist eine eigene Seite; 3D-Druck (`#/druck`), Material und Archiv liegen dahinter, mit Zurück-Marke. Am Schreibtisch läuft jede Adresse über `amSchreibtisch()` (`src/router.ts`), dort gibt es keine Welt „mehr“.
- Kopf: Suche, Hinweise, Menü (Bogen `menue` in `src/ui/Bereich.tsx`).
- Zurück-Marken gehen über `zurueckZu()` (`src/lib/zurueck.ts`), nie über `navigate()`. Ein archiviertes Projekt führt zurück ins Archiv.
- Das runde Plus steht neben der Leiste, nie über dem Inhalt. Was es anbietet, steht nur im Bogen `neu` (`src/mobile/NeuBogen.tsx`).
- Karten: `Card` (`src/mobile/Karte.tsx`) kennt `onMore` (ganzer Kopf tippbar) und `onAdd` mit `addLabel`. `onAdd` schreibt immer, deshalb blendet `Karte.tsx` es für Leser aus. Eine Karte mit Titel ist ein benannter Bereich mit Überschrift 2; ihr Name ist der Titel allein.
- Ob ein Wisch zählt und was er tut, entscheiden allein `wischt` und `wischZiel` (`src/lib/handy.ts`). Jede wischbare Zeile behält ihre Knöpfe, der Bildschirmrand gehört der Zurück-Geste.
- Jetzt-Streifen über der Leiste: `src/lib/jetzt.ts` mit `laeufe()`.
- Seiteninseln: `SEITENINSEL` in `src/mobile/Inselbilder.tsx` (Material, Archiv, Wetter), „Mehr“ in Kacheln; Heute und Projekte bewusst ohne.
- Hintergrundbilder je Seite: `docs/regeln/bilder.md`.

## Installierbare App
- `public/manifest.webmanifest`, `public/sw.js` (nur die Vorlage, der Build füllt sie in `vite.config.ts`), `src/lib/pwa.ts`. Beschreibung und Notausgang: `docs/PWA.md`. **`sw.js` nie löschen oder umbenennen.**
- Alle Skripte stehen im Vorrat des Service Workers. Bilder kommen bei Gebrauch dazu, ihr Speicher hängt an `ASSET_VERSION`.
- Private Fotos ohne Netz: `GET /api/files/<id>` für ein `<img>` kommt zuerst aus `wb-files-1` (bis 4 MB, höchstens 120). Der Speicher gehört dem angemeldeten Konto; jeder neue Weg, auf dem ein Konto geht, ruft `clearFileCache` auf. Alles andere unter `/api/` fasst der Worker nicht an.
- Messungen, die Dateien ersetzen oder zählen, brauchen `serviceWorkers: 'block'` im Kontext von Playwright.
- Nach einem Vite-Update: „PWA: service worker controls the page“ in `verify.mjs` ansehen. Ändert sich die Schreibweise in `index.html`, scheitert die Installation still.

## Kleine Helfer
- `mehr()` und `resultLabel()`, `wann()` (`src/lib/format.ts`): Einzahl und Mehrzahl, Ergebniswort, Zeitpunkte, die nicht heute sein müssen.
- In die Zwischenablage nie nach einem `await` schreiben (Safari): `src/lib/kopieren.ts`.
- Die Kennung des Stands steht nur in der Seite (`wb-stand`, `wb-stand-datum`), nie im Bündel.
- Dateien in `src/lib`, die ein Test ohne Bündler lädt, importieren nur Typen oder nennen die Endung `.ts`. Deshalb hat `weather.ts` eigene Kopien von `fmtNum` und `fmtDayShort` und `projektreihe.ts` eine von `STAGES`: gemeinsam ändern.
- Reine Regeln gehören nach `src/lib` mit einem Test `scripts/<name>-test.mjs`.

## Neu (noch einzuordnen)
- Handy: Eine Seite oder ein Bogen darf nie breiter sein als der Bildschirm, auch nicht mit langen Dateinamen und auf 320 px mit großer Schrift. `overflow-x: hidden` in `runde/handy.css` ist nur das Netz darunter: Rasterspalten heißen `minmax(0, 1fr)`, Namen dürfen umbrechen. Prüfen: `WASSER_APP=<build> node scripts/wasser/handy.mjs`.
- Handy: Wo der Hinweis mit „Rückgängig“ steht, solange ein Bogen offen ist, rechnet `platzFuerHinweis` in `Sheet.tsx` (über dem Bogen oder über seinem Fuß, nie auf Knöpfen). Keine feste Lage für `.toast` am Handy setzen.
- Bögen, die aus „Neu“ aufgehen, nehmen die schon getippten Worte als `titel` mit.
- „Druck planen“ ohne Drucker bleibt derselbe Bogen: „Drucker anlegen“ zeigt `GeraetForm` an seiner Stelle (`danach`), nach dem Speichern steht das Formular des Drucks mit Titel, Projekt und Datei da. Dafür keinen zweiten Bogen öffnen: Der schließt nach dem Speichern, und alles Mitgebrachte ist fort.
- Gibt es keine wählbare Rolle, sagt „Druck planen“ das und bietet „Ohne Rolle planen“ an (`src/lib/ersterdruck.ts`); von selbst wird „ohne Rolle“ nie gesetzt. Im Bogen „Neu“ am Handy ist dann keine Kachel gesperrt: Ohne Rolle führt sie zur neuen Rolle, ohne Drucker fragt „Druckdatei öffnen“ nach keiner Datei und sagt, was fehlt.
- Tablet quer (Desktop-Hülle mit Finger): Zeilen, die etwas öffnen, sind 40 px hoch; eine neue gehört in den letzten Block von `runde/handy-breit.css`.
- Den Namen eines AMS oder Slots schreiben nur `amsWort` und `fachName` samt der ganzen Geräteliste, denn zwei AMS können gleich heißen. Im Text heißt es Slot, nie Fach.
- Dateien, die über die App gezogen werden, nimmt nur `src/ui/Dateiablage.tsx` an (Regeln: `src/lib/dateiablage.ts`). Keine eigenen `drop`-Zuhörer: Ohne ihr `preventDefault` verlässt der Browser die App. Ein Bogen, der Dateien nimmt, meldet sich mit `nimmtDateien()`.
- Wo eine Druckdatei schon liegt, merkt sich „Druck planen“ mit dem Projekt (`dateiLiegt` in `src/lib/druckform.ts`): Ein anderes Projekt unter „Wofür?“ bekommt das Ablegen wieder angeboten.
- Eine Datei kommt nur über `src/forms/dateiAblegen.ts` zu einem Projekt. Gehört sie zu einem Druck, liegt sie dort, bevor er gebucht wird, sonst verweigert „Rückgängig“ den Druck.
- `src/lib/druckdatei.ts` und `druckdateiform.ts` nur mit `import()` laden, nie fest (`dateiablage-test.mjs` prüft es).
- Ein Dateifeld auf dem Handy bekommt kein `accept` mit eigenen Endungen (`.3mf`, `.gcode`): iOS macht solche Dateien grau.
- Was vor dem ersten Bild steht, ist gewogen: App, Hüllen, Startwelt und Store holen nichts Großes fest herein, auch nicht über eine kleine Datei (`live.ts`, `search.ts`, `sicherung.ts`, Bögen). Solches kommt als Teil aus `src/ui/Lazy.tsx`. Braucht eine frühe Datei nur eine Kleinigkeit daraus, steht die in einer eigenen Datei (`gehe.ts`, `dateiadressen.ts`, `ruhezeit.ts`, `speicherlage.ts`). Der Build bricht sonst bei `check-gewicht.mjs` ab.
- Was die Suche findet (`src/lib/search.ts`), kommt spät: Ihr Feld steht sofort, `suchwerk.jetzt()` kann noch leer sein. Nur `CommandBar.tsx` fragt danach; Getipptes und Enter bleiben so lange stehen.
- Die Nummer der offenen Werkstatt liest eine frühe Datei mit `useWerkstattNr()` (`Bereich.tsx`), nicht mit `useLive()`.
- Ein Bogen ist mindestens 230 px hoch (`runde/boegen.css`). Im Assistenten steht „Abbrechen“ ganz links, „Zurück“ daneben.
- Eine Kopfzeile, die im Bogen stehen bleibt, braucht einen Grund (wie `.sprung`), sonst laufen Bilder durch ihre Schrift.
- Was eine Datei einträgt, gilt nur, solange sie dasteht: Eine andere, unlesbare Datei oder Platte nimmt es mit, Getipptes bleibt. Ändert sich der Bestand der Rollen (Platte davor eingetragen, „Rückgängig“, anderes Gerät), macht `useDruckdatei` seine Vorschläge neu.
- Dateinamen zeigt und speichert die App nur durch `klarname()` (`format.ts`): eine Zeile, keine Zeichen, die die Leserichtung drehen.
- Bleibt ein Bogen nach dem Speichern offen und bringt das Nächste, zählt ein zweiter Tipp innerhalb einer halben Sekunde nicht. Dauert das Speichern (Hochladen), bekommt `Sheet` das Feld `ruht`.
- Lässt sich ein später Teil nicht laden, fragt `standWeg()` (`pwa.ts`), ob die App inzwischen erneuert wurde. Einen Satz über die Verbindung baut man mit `warumNicht()`. Neu geladen wird nur über `neuLaden()` (`src/ui/neuLaden.ts`).
- Ein Auswahlfeld, das sofort speichert, ist immer `Sofortwahl` (`src/ui/Sofortwahl.tsx`), nie ein bloßes `<select onChange>`: Mit den Pfeiltasten ist jeder Schritt eine Änderung, gespeichert wird erst mit Enter oder beim Verlassen. Bucht oder ordnet die Wahl etwas zu, wählt das Feld nur, und der Knopf daneben führt aus.
- Die Station eines Projekts setzt nur `waehleStation` (`src/ui/stationWahl.ts`): „Abgeschlossen“ öffnet den Abschluss.
- Nach dem Schließen eines Bogens durch Enter oder Tippen zählt derselbe Druck kurz nicht (`src/lib/doppeltipp.ts`, hängt an `Sheet.tsx`). Tauscht ein Bogen seinen Fuß, bekommt dieser einen eigenen `key`, sonst wandert der Fokus auf einen anderen Knopf. Bei den Designprofilen hat jeder Knopf der Reihe seinen `key`, die Frage stellt die Tastatur auf „Abbrechen“, ihre Antwort zählt erst nach einer halben Sekunde (gemessen mit `performance.now()`, nie mit der Uhr des Geräts), und nach jedem Druck bleibt die Tastatur in der Reihe. Eine neue Reihe, die ihre Knöpfe tauscht, hält es ebenso.
- Geht eine Zeile (`weich`), wandert der Fokus von selbst zur nächsten (`weiter` in `gehen.ts`). Dafür nichts Eigenes bauen. Der Hinweis nennt, was abgehakt wurde. Zeigt eine Liste nur einen Teil ihrer Einträge, gibt sie `weich` eine Probe mit, ob der Eintrag wirklich fort ist, am Schreibtisch und am Handy (`handy-test`).
- Wörter: Drucke warten in der „Reihe“, ein Druck ist „abgebrochen“, gewechselt wird die „Werkstatt“ (nie „Bereich“). Es heißt „Abgleich“ (nie „Synchronisation“), „Tagebuch“ im Projekt, „Verlauf“ am Gerät und im Druckplan. Bekommt ein Knopf ein neues Wort, findet die Suche ihn unter dem neuen und weiter unter dem alten (`src/lib/search.ts`). In Texten keine Gedankenstriche und keine Wörter aus der Entwicklung (Entwurf, Demodaten, JSON, Soll).
- Ein Haken (`Check`) und ein Knopf, der nur ein Zeichen zeigt, nennen ihre Zeile („Gehäuse: als erledigt markieren“). Ein Feld, das mit Enter anlegt, hat daneben einen Knopf (`.projektaufgabe` mit Plus). `namen-test` prüft es.
- Ein Befehl der Suche öffnet die Stelle selbst. Mit `fokus` geht die Tastatur ins Feld, mit `druecken` wird der Knopf dort auch gedrückt.
- Jede Welt, jede Seite am Handy, jeder Bogen, jede Karte (`Panel`, `Card`), die Suche und der Kopf liegen in einem eigenen Netz (`src/ui/Netz.tsx`): Wirft ein Teil beim Zeichnen, sagt er einen Satz, der Rest bleibt bedienbar. Was neu neben den Seiten steht oder über alle Einträge rechnet (Streifen, Zeichen), bekommt `<Netz text="">`. Was `App()` selbst rechnet, läuft durch `sicher()` (`src/lib/sicher.ts`), denn dort fiele die ganze App aus.
