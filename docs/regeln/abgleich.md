# Abgleich, Speicher, Zusammenführen, Buchungen

Lies das, bevor du `src/store.ts`, `src/types.ts`, `src/lib/live.ts`, `src/lib/syncBatch.ts`, `src/lib/zusammenfuehren.ts`, `src/lib/abgleich*.ts`, `src/lib/speicher.ts`, `src/lib/druckbuchung.ts`, `src/lib/druckteile.ts`, `src/lib/rueckgaengig.ts` oder `/ops` in `server/workshops.js` anfasst.

## Zwei Bereiche
- `demo` = Beispiel-Werkstatt (Schlüssel `3druckwerkbank:v1`), `echt` = Meine Werkstatt (`3druckwerkbank:echt:v1`, beginnt mit `makeEmptySeed()`, auch ohne Geräte). Umschalten im Chip der Kopfzeile. **Abgleich gibt es nur in `echt`.**
- Jede neue Funktion läuft in beiden Bereichen, besonders mit leeren Listen. Nie Ids der Beispieldaten (`d-x1c`, `d-p1s`) voraussetzen. Jede Ansicht hat einen Zustand ohne Drucker.
- Die leere Werkstatt wird beim Start nicht sofort in den Browser geschrieben.

## Fremde Daten
- Import, Konto und alter Speicher laufen immer durch `normalizeState` (`src/store.ts`). Ein neues Feld gehört dort hinein, sonst kommt Ungeprüftes in die App.
- Ein neues Feld, das selbst ein Objekt ist, steht bei seinem Teil in `behalte` (`teil()`). Werte mit fester Auswahl laufen durch `oneOf`. Adressen nur mit http(s), Farben nur als Hex.
- `normalizeState(j, geraete?)`: Das zweite Argument nennt alle Geräte, wenn `j` nur geänderte Einträge hält.
- Ein Eintrag hat höchstens 32 Ebenen aus Listen und Objekten (die App schreibt 4). Tiefer lehnt `checkItem` ihn mit 400 und seinem Namen ab (`tooDeep`, `server/workshops.js`), `normalizeState` lässt ihn aus, und eine Sicherung mit einem solchen Eintrag liest sich nicht ein (`zuTief`, `src/lib/sicherung.ts`). Die Grenze ist an allen drei Stellen dieselbe; `node scripts/sicherung-test.mjs` vergleicht Browser und Server.
- **Eine neue Liste des Stores** gehört an alle diese Stellen: `LISTEN` in `src/store.ts` (`normalizeOver`), `COLLS` in `src/lib/live.ts` und `src/lib/abgleichBasisWacht.ts`, `LISTEN` in `src/lib/verbindung.ts` und `src/lib/dateiadressen.ts` (von `sicherung.ts` benutzt), `hasData` in `src/lib/cloud.ts` (sonst gilt eine Werkstatt, die nur diese Liste füllt, als leer und wird beim Anmelden ohne Frage ersetzt), dazu `COLLECTIONS` in `server/workshops.js`. `node scripts/abgleich-test.mjs` vergleicht sie. Auch `LISTEN` in `src/lib/erstertag.ts` (`werkstattLeer`: sonst heißt eine Werkstatt, die nur diese Liste füllt, im Bogen „Werkstatt wählen“ „Noch leer.“); das vergleicht `node scripts/erstertag-test.mjs` mit `hasData`.
- **Was `normalizeState` beim Lesen umschreibt, ist keine Änderung dieses Browsers.** Nach jedem Lesen der gespeicherten Werkstatt trägt `belegNachLesen` (`src/store.ts`) ins Abgleich-Protokoll die Prüfsumme des Eintrags ein, wie er gelesen wurde, wenn der gespeicherte Text noch die vereinbarte hatte; ein Eintrag, den das Lesen verwirft, verlässt das Protokoll. Sonst bliebe er als Ganzes gegen neuere Stände aus dem Konto stehen. Die Prüfsumme kommt nur aus `pruefsumme` (`src/store.ts`).
- `normalizeState` füllt kein Feld auf, das keine Aktion schreibt (`season` bleibt leer, gelesen wird mit `resolveSeason`): Ein Eintrag liest sich nach dem Neuladen so, wie er gespeichert wurde. `node scripts/geschichten-test.mjs reload` prüft das über alle Aktionen.

## Speicher im Browser
- Ab 200 kB schreibt der Store höchstens einmal je Sekunde. Wer die Werkstatt direkt aus `localStorage` liest oder den Schlüssel wechselt, ruft vorher `flushStore()`.
- `src/lib/speicher.ts`: `getItem` liest den Stand eines anderen Fensters und legt die eigenen Änderungen darüber. Nie zuerst schreiben.
- **Werkstatt und Abgleich-Protokoll sind je Fenster ein Paar.** Das Protokoll (`3druckwerkbank:live`) liest und schreibt nur `abgleichBeleg` (`src/store.ts`: `lies`, `setze`, `kopie`, `verdraengt`, `geschrieben`), nie `localStorage` direkt. Sonst löscht ein zweites Fenster Einträge im Konto. Nur `src/ui/Bereich.tsx` liest es zur Anzeige.
- Das Protokoll darf nur neben einer vorhandenen Werkstatt stehen, sonst löscht der nächste Start sie im Konto. „Bereich zurücksetzen“ entfernt deshalb zuerst das Protokoll (`recordsOf` in `src/ui/ErrorBoundary.tsx`).
- Was ein geschlossenes Fenster nicht mehr senden konnte, liegt unter `3druckwerkbank:offen:<Kennung>` (`src/lib/abgleichNotiz.ts`). Ein anderes Fenster übernimmt eine solche Notiz erst, wenn ihr Fenster wirklich weg ist (`isGone`, Web Locks): Auch ein Tab im Hintergrund schreibt eine, lebt aber weiter und ändert vielleicht noch etwas. Was für eine andere Werkstatt des Kontos wartet, sagt ein Hinweis nach dem Öffnen. Das sind Werkstattdaten: Weg nur über `dropSyncMarks(<Konto>)` (`src/lib/cloud.ts`) oder `dropNotes()`. Geht ein Konto, gehen nur seine Notizen; die eines anderen Kontos warten auf dessen Anmeldung. Alle gehen nur mit „Kopie löschen“.
- Die gespeicherte Werkstatt trägt `gehoert` (Konto und Werkstatt). Sicherungen und Exporte enthalten es nicht (`ohneMarke`).
- Die App warnt ab 80 % des Browser-Speichers (Bogen `einstellungen` mit `focus: 'speicher'`). Große Beispieldaten: `scripts/daten-gross.mjs`.

## So läuft der Abgleich
- Der Store ist die lokale Kopie der gewählten Werkstatt. Etwa 0,7 s nach der Eingabe gehen geänderte Einträge einzeln an `POST /api/workshops/:id/ops`; Fremdes kommt über den Live-Kanal (`GET …/events`) und wird mit `GET …/items?since=<Revision>` geholt.
- Die Kopie einer anderen Werkstatt wird nie in die geöffnete geschrieben. Wer den Store durch eine andere Werkstatt ersetzt, ruft `applyLive(stand, true)` oder `applyCloudState`, sonst bringt „Rückgängig“ Einträge in die falsche.
- Einstellungen sind je Mitglied getrennt (`settings/u<Konto-Id>`).
- Rollen: `owner`, `editor`, `reader`. Ein Leser schreibt über `/ops` nur seinen eigenen Einstellungs-Eintrag (unverpackt, unter 64 kB). Welche Werkstatt offen ist und welche Rolle gilt, sagt die Liste (`offeneWerkstatt()` in `src/ui/Bereich.tsx`), nie `live.role`.
- **Eine neue Store-Aktion ist für Leser gesperrt**, bis sie in `FREE` steht (Wächter am Ende von `src/store.ts`).
- Der Abgleich hört auf `online` und auf das Zurückkehren in den Tab.
- Abgelehnte Einträge stehen in `live.rejected`, wartende in `live.waiting`; „Ansehen“ führt zum Eintrag (`src/lib/eintragZiel.ts`).
- Fremde Änderungen sagt ein leiser Hinweis, höchstens einer je 10 s, nie über einem „Rückgängig“ (`HintQueue` in `src/lib/syncBatch.ts`, `src/lib/notice.ts`).

## Gleichzeitig bearbeiten
- `/ops` nimmt `base` (die geladene Revision). Hat inzwischen jemand anders den Eintrag geändert, speichert der Server ihn nicht und nennt ihn in `conflicts`. Gleiche Werte lässt er aus. `kept` heißt: Der Server behielt etwas Eigenes; was, steht in `left`: dann laden. Er entscheidet in `sift` (`server/workshops.js`).
- Der Browser führt Feld für Feld zusammen (`merge3`): nur von ihnen geändert = ihres, nur von mir = meins, beide verschieden = meins, und es wird gesagt. Listen mit `id` je Element. Papierkorb zählt als Löschen; gelöscht gegen geändert: der geänderte Eintrag bleibt. Höchstens `MERGE_ROUNDS` (6) Runden je Eintrag. Alle Regeln stehen im Kopf von `src/lib/zusammenfuehren.ts`.
- **Mengen werden zusammengezählt**, nicht überschrieben (`AMOUNTS`: Rest, Reserviert, Druckerstunden; 500 − 40 − 60 = 400). Eine von Hand gesetzte Zahl ist eine Meinung und gewinnt.
- Eine Store-Aktion, die `remainingGrams`, `reservedGrams` oder `hoursTotal` ändert, setzt deshalb ihre Marke (`weighedAt`, `drawnAt`, `heldAt`, `hoursSetAt`). **Neue Zeitpunkte für Mengen und Buchungen kommen aus `stempel()`** (`src/lib/serverzeit.ts`), nie aus der Uhr des Geräts.
- Jede Buchung braucht ihren eigenen Zeitpunkt (`handBookings[].at`, `PrintJob.takenAt`). `bookedAt` gehört der Feier des ersten Drucks.
- Eine Rolle behält ihre letzten 200 Handbuchungen (`HAND_MAX` in `src/lib/zusammenfuehren.ts`), auch nach dem Zusammenführen. Was nur aus der vollen Liste gefallen ist, gilt nie als zurückgenommen.
- `reservedGrams` und „druckt“ werden nach dem Zusammenführen aus den Drucken gerechnet (`reckoned`), nie addiert.
- Die Basis je Eintrag steht im Protokoll (`bases`, bis 150 kB je Eintrag) und wird auch ohne laufenden Abgleich gemerkt (`src/lib/abgleichBasis.ts`).
- Eine Löschung legt am Server nie eine Zeile an. Leere Zeilen gelöschter Einträge gehen nach 180 Tagen; `/items?since=` antwortet dann 404 mit `kind: "reload"`, der Browser lädt neu.
- Grenzen je Werkstatt: 50 000 Einträge, 200 000 Zeilen, 40 MB.
- Beim ersten Abgleich mit Daten auf beiden Seiten entscheidet der Nutzer. Die unterlegene Seite wird zuerst als Sicherung geschrieben und zurückgelesen, dann erst ersetzt. Passt sie nicht in den Browser, ist nichts ersetzt, und der Bogen bietet die Datei an (`keinPlatz`, `Eng` in `src/ui/Konto.tsx`).

## Drucke buchen
- **Drucke buchen sich nie selbst.** Ist die Zeit um, setzt `tickPrints` nur `resultDue`; das Ergebnis bestätigt der Nutzer.
- **Ein Druck kann aus mehreren Rollen kommen** (`PrintJob.parts`). Was er von welcher Rolle nimmt, sagt nur `src/lib/druckteile.ts` (`teileVon`, `jetzigeTeile`, `rollenVon`, `jetzigeRolle`; bauen mit `mitTeilen`). Nie `pr.parts` direkt lesen, nie `pr.spoolId` neben `pr.gramsUsed`: Diese Felder gelten dem ganzen Druck und halten ältere Fassungen der App richtig.
- **Jede Store-Aktion, die einen Druck ändert, geht über `setzeDruck(vorher, nachher)`** und damit durch `buche` (`src/lib/druckbuchung.ts`). Dort entstehen Reservierung, Rest, Druckerstunden und Marken.
- Aktionen: `enqueuePrint`, `planAndStart`, `enterPastPrint`, `updatePrint` (wartend), `startNextPrint`, `correctStart`, `switchSpool`, `finishPrint(id, ergebnis, used?, extra?)`, `cancelPrint(id, used?, extra?)`, `correctPrint`, `removePrint`, `assignPrint`, `projectFromPrint`, `ignorePrint`. `used` ist eine Summe oder eine Liste je Teil, `extra` ist `{ reasons, note, minutes, endedAt }`.
- `planAndStart`, `enterPastPrint`, `correctStart`, `switchSpool`, `correctPrint`, `removePrint` antworten `{ ok, error?, id? }`: bei `ok: false` den Satz im Bogen zeigen und ihn offen lassen.
- Station und Meilensteine wandern beim Start und beim guten Ergebnis von selbst mit (`PrintJob.moved`). Nicht extra fragen.
- Die Notiz eines Drucks liest man mit `notizVon(pr)` (`src/lib/druckgrund.ts`), nie aus `pr.notes`: Bei übernommenen Drucken steht dort die Nummer der Cloud.
- Vor dem Speichern einer Korrektur sagt `vorschau`/`vorschauSaetze`, was sich an Rollen und Stunden ändert. Eine danach gewogene Rolle bleibt, wie sie ist.
- Ein spät gebuchtes Ergebnis trägt die Endzeit des Drucks, nicht die der Buchung.
- Stunden eines Drucks nur über `druckStunden`, sein Drucker über `druckerVon`, das Wort zum Ergebnis über `resultLabel()`.
- Ausführlich mit Absagen und Vorschlägen für die Felder: `docs/regeln/druckmodell.md`.

## „Rückgängig“
- Löschende und buchende Aktionen sind am Ende von `src/store.ts` mit `wrap('<aktion>', …)` angemeldet und bringen ihren Hinweis mit. **Neue Lösch-Aktionen dort eintragen und danach keinen eigenen Toast setzen.**
- Es ist ein Stapel (`src/lib/rueckgaengig.ts`, höchstens 8 Schritte, solange der Hinweis steht). Jeder Schritt nimmt nur seine eigenen Einträge zurück.
- `importJson` ist mit angemeldet; der Import behält Ersatzteile und Entwürfe.
- Gehört zu einer angemeldeten Aktion ein zweiter Schritt, bekommt sie ihn als Parameter (`archiveProject(…, alsVorlage)`): ein Schritt, ein Hinweis. Eine zweite Aktion mit eigenem Hinweis danach nähme „Rückgängig“ weg.

## Fotos
- Mit Konto lädt `useAddPhoto` Fotos hoch (bis 2000 px) und speichert die Adresse in `dataUrl`; andere Dateien (STL, 3MF) stehen in `url`. Ohne Konto bleibt das kleine eingebettete Bild.
- Alte eingebettete Fotos ziehen von selbst um (`moveNext` in `src/lib/live.ts`): nur in `echt`, ab Bearbeiter, 25 bis 40 s nach dem Öffnen, einzeln, nur wenn alles gesendet ist. Die Datei wird zurückgelesen, dann ersetzt `moveFilePicture` die Bilddaten. Jeder Fehler beendet den Umzug bis zum nächsten Start.
- Das Inselbild (`island.photoDataUrl`) bleibt eingebettet, damit es ohne Verbindung da ist.

## Sicherung einlesen
- `src/ui/Sicherung.tsx` liest mit `oeffneSicherung` stückweise: zuerst die Dateien, dann die Einträge. `3druckwerkbank:einlesen` merkt ein begonnenes Einlesen. Sicherungen heißen nach der Werkstatt (`sicherungName`). Ältere ZIPs lassen sich weiter einlesen.

## Prüfen
- Nach **jeder** Änderung am Abgleich, an den Mengen oder an Druck-Aktionen: `node scripts/geschichten.mjs --bis=2000`, auch mit `--fenster` und `--traege=8`. Nur Drucke: `--nur=book,weigh,plan,begin,finish,cancel,change,colours,swap,correct,remove,past,clock,undo`.
- Zwei weitere Schalter: `--tabs` (Tabs gehen nach hinten und kommen wieder), `--dunkel` (der Browser weiß, dass er kein Netz hat).
- Bekannte Reste (seit Runde 5 höchstens 1 von 1000, vor allem zwei Fenster an langsamer Leitung) sind kein Freibrief für neue. Einen Fall ansehen: `--von=<n> --bis=<n> --zeig`.
- Eine neue Mengen- oder Buchungsaktion bekommt eine eigene Aktion in `scripts/geschichten/stories.mjs`, eine neue Regel beim Zusammenführen einen Fall in `scripts/zwei-browser-test.mjs`.
- Mit Server: `bash scripts/ws-lokal.sh beide`.

## Neu (noch einzuordnen)
- **Nie glauben, dass eine unbeantwortete Fassung angekommen ist, nur weil die letzte Änderung auch dort steht** (`agreedAfter`): Es darf auch nichts von dem fehlen, was davor geschickt wurde. Ein Abruf kann schneller sein als die Antwort auf das eigene Speichern: Was er in der Zwischenzeit gebracht hat (`landed` in `src/lib/live.ts`), überschreibt die Antwort nicht mehr.
- Das Protokoll trägt `"marke":1` gleich nach `rev`, die Werkstatt daneben `gehoert`. Protokoll mit und Werkstatt ohne Marke heißt: Ein Tab einer alten Fassung hat darübergeschrieben (`verdeckt`, `src/lib/speicher.ts`). Dann gilt der Stand aus dem Konto, der andere wird gesichert, und es wird gesagt. Die Reihenfolge der ersten vier Felder im Protokoll nie ändern.
- Ein neues optionales Feld an Rolle, Druck, Projekt, Aufgabe, Einkauf oder Strom gehört mit seinem Typ in `FELDER` (`src/store.ts`), sonst kommt ein falscher Wert aus einer Sicherung bis in die Bögen.
- `ortLesen` läuft bei jedem Laden und löscht nur den genauen Text eines vorhandenen Slots: Getippte Lagerorte bleiben stehen. Ein getippter Slotname wird erst im Formular über `fachAusText` zum Slot.
- Reserviert und der Zustand eines Druckers folgen aus den Drucken: `heal` (`src/lib/live.ts`) rechnet beides nach jedem Laden neu. Ein von Hand gesetzter Wert hält dort nicht.
- Ein Datum aus fremden Daten liest nur `datumLesen` (`src/lib/format.ts`): vier Stellen für das Jahr, und es gibt den Tag. Ein Datumsfeld steht in `FELDER` unter `zeit`, nie unter `text`. Sagt es mehr als wann (archiviert, gelöscht, aufgebraucht), nimmt `seit` ein Ersatzdatum, damit der Zustand bleibt. Ein einziger Druck am Ende des Kalenders hat allen Mitgliedern jede Seite genommen.
- Teile eines Projekts ohne Kennung (Verlauf, Version, Schritt, Datei) bekommen sie aus Projekt und Platz (`teilId`), nie eine zufällige: Jeder Browser muss dieselbe bilden.
- Einstellungen werden nach Typ geprüft wie jeder Eintrag (`FELDER.einstellung`). Prüfen: `node scripts/boese-werte-test.mjs`.
- Wechselt das Konto im selben Browser, bleibt das nicht Gesendete des vorigen als Notiz liegen (`keepUnsent`, `src/lib/live.ts`) und geht bei dessen nächster Anmeldung ins Konto. Kennt niemand den Stand, wird die ganze Kopie gesichert. Passt beides nicht, steht der Abgleich (`platz`), bis der Nutzer weitergeht (`goOn`). Nie still ersetzen. Die Einstellungen des vorigen Kontos gehen nicht mit: In eine Werkstatt ohne eigenen Einstellungs-Eintrag kommen sie nur aus einer Kopie, die diesem Konto oder keinem gehört. Prüfen: `node scripts/kontowechsel-test.mjs`.
- Eine Sicherung im Browser überschreibt nie eine andere (`keepBackup`): Die erste heißt `3druckwerkbank:echt:sicherung`, weitere tragen ihre Zeit. Lesen nur mit `readBackups()`, zurückholen nur, wenn `backupFits` sagt, dass sie zur offenen Werkstatt gehört.
- Passt die Werkstatt nicht in den Browser, steht `3druckwerkbank:nur-im-konto`: Ohne Server ist sie dort leer und die App sagt es (`workshopAway`). Was darin geschrieben wird, kommt zum Konto dazu (`writtenAway`), ohne Frage nach zwei Ständen. Nur setzen, wenn im Browser keine ältere Kopie steht, sonst kommt Gelöschtes zurück.
