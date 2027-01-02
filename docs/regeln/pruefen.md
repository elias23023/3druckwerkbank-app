# Prüfen

Lies das, bevor du prüfst, Prüfungen schreibst oder etwas an `scripts/**` und `.github/**` änderst.

## Grundregeln
- **Immer gegen einen frischen Build** (`npm run build`, dann `npm run preview`), nie gegen den Entwicklungsserver und nie gegen eine Vorschau, die schon Stunden läuft. Vite erlaubt je Projekt nur eine Vorschau und einen Build zugleich: Für einen zweiten Stand `--bypass-lock` oder ein kleiner Dateiserver, der unbekannte Wege mit `index.html` beantwortet.
- **Ein schweres Werkzeug zur Zeit.** Unter Last fallen Zeitprüfungen durch und bestehen allein. Dann allein wiederholen, bevor man einen Fehler sucht.
- `scripts/wasser/*` lesen die Adresse aus `WASSER_APP=<adresse>`. Jede Datei erklärt sich in ihrem Kopf.
- `verify.mjs` und die Wasser-Werkzeuge laufen nur lokal. Live und Baustelle sind privat.
- Die Zahl der Prüfungen steht in der letzten Zeile des Laufs. Hier stehen keine Zahlen, sie veralten.
- Fehler im Netz (Wetterdienst antwortet nicht oder sperrt mit 429) sind keine Fehler im Code: `verify.mjs --testwetter`.
- Eine Prüfung, die eine alte Fassung beschreibt, wird mit der Änderung zusammen angepasst, nicht übersprungen.

## Was wann läuft
| Geändert | Dann laufen lassen |
|---|---|
| irgendetwas | `npm test` (alle `scripts/*-test.mjs`, ohne Browser), `npm run build` |
| Oberfläche | `node scripts/verify.mjs http://localhost:4173 --testwetter` |
| Aussehen, Knöpfe, Glas | `pruefen.mjs --app` (Handy), `desktop.mjs pruefen` (Desktop), `blase.mjs` (Reiter), `ungesehen.mjs` (kein WebGL), `lesbar.mjs` (jede Schrift: Größe und Kontrast), `lesbar-licht.mjs` (dasselbe in zehn Lichtstimmungen und vier Jahreszeiten, nach Änderungen am hellen Glas) |
| Spalten, Felder, Größen | `raster.mjs`, `viel.mjs` (viele Drucke, lange Namen, ohne Wetterdienst), dann `lesbar.mjs` auch mit „Schrift: Groß“ |
| Bögen und Formulare | `runde-2912.mjs`, `bogen.mjs`; Druck-Bögen: `druckbogen.mjs` (liest nach jedem Schritt den gespeicherten Stand); Druckdatei öffnen, hineinziehen, Platten: `druckdatei.mjs`; unbekannter Bambu-Druck: `druckfrage.mjs` |
| Bericht eines Projekts | `album.mjs` |
| Start | `licht.mjs`; Last in Ruhe: `tempo.mjs` |
| Druck, Buchung, Abgleich | `node scripts/geschichten.mjs --bis=2000 --nur=book,weigh,plan,begin,finish,cancel,change,colours,swap,correct,remove,past,clock,undo`, dazu `ws-lokal.sh beide` |
| Server, Konten, Mail | `bash scripts/ws-lokal.sh beide`, `node scripts/mail-test.mjs --browser --public <gebaute Oberfläche>`, `node scripts/tor-test.mjs`; vor dem Einspielen `npm audit` in `server/` |
| Service Worker | `offline.mjs`, `offline-inseln.mjs`, `entwurf.mjs` |
| Bilder | `node scripts/inselbild-test.mjs`, `node scripts/bildwelt/katalog-test.mjs`, `inselbilder.mjs` |
| etwas für Safari oder Firefox | `node scripts/webkit/pruefen.mjs <ordner des Builds> --mit webkit,firefox` (ein Ordner, keine Adresse; WebKitGTK ist kein echtes iPhone) |

Vor dem Zusammenführen laufen `npm test`, `npm run build`, `verify.mjs`, `pruefen.mjs --app`, `desktop.mjs pruefen` und `blase.mjs`.

## Ansehen
- `node scripts/shot.mjs <url> <aus.png> 1920 1080`, mit fester Uhrzeit `node scripts/shot-day.mjs <url> <aus.png> 2026-11-06T13:40:00+01:00`, Handy `node scripts/shot-mobile.mjs <base> <ordner>`.
- Formate, die immer angesehen werden: `docs/regeln/oberflaeche.md`.
- Zwei Stände der App Punkt für Punkt: `sollist.mjs` (`--soll git:<commit>` oder `baum`; `--erwartet` nennt, was sich ändern soll). Zwei Looks: `scripts/wasser/vergleich.mjs`. Vorher und nachher mit Schieberegler: `scripts/vergleich.mjs`.
- Große Werkstatt: `scripts/daten-gross.mjs`.

## Server lokal
- `bash scripts/ws-lokal.sh [api|e2e|beide|server|stopp]` startet eine Testvariante mit eigener MariaDB. `server` lässt sie zum Ansehen stehen (Port 3111). Braucht `server/public` und `server/node_modules`. Einrichten: `apt-get update && apt-get install -y --no-install-recommends mariadb-server`.
- `mail-test.mjs` startet den echten Server mit eigenem Postausgang, nichts verlässt die Maschine. `--module <ordner>` probiert neue Pakete.
- Mehrere Konten gegen eine echte Website: `scripts/ws-testvariante.sh <ordner>` baut eine Testvariante nach `<ordner>/tv` (Registrierung ohne Mail, Einladung in der Antwort), nur für die Baustelle. Der Ordner darf relativ sein und Leerzeichen tragen. Danach sofort wieder die saubere Fassung einspielen.
- Kopien der Testvariante verkürzen Grenzen (`WB_MAX_ENTRIES`, `WB_MAX_ROWS`): nie an einer echten Website setzen.
- Nie an fremde echte Adressen mailen. Die Registrierung ist auf 10 Versuche in 15 Minuten begrenzt: nicht in einer Schleife registrieren.
- Privaten Modus lokal testen: `WERKBANK_PRIVAT=<datei>`.

## Nach dem Einspielen
- Baustelle: `NODE_USE_ENV_PROXY=1 WBUSER=<Testkonto> WBPW=<Passwort> node scripts/baustelle-pruefen.mjs --stand <kennung>`. Ohne Konto und gegen die Hauptseite: `--ohne-konto` (ohne Browser; eine private Seite muss Seite, Skript und Bild der App mit 401 ablehnen). Was im Browser-Teil gegen die Seite zählt, steht in `scripts/baustelle-fehler.mjs`.
- Danach das Laufzeit-Protokoll bei Hostinger lesen (`docs/regeln/server.md`).

## Prüfungen schreiben
- Eine Regel in `src/lib` bekommt `scripts/<name>-test.mjs`. `npm test` findet ihn von selbst, `*-test.mjs` braucht kein Eintragen. Ein Test, der echte Zeit misst, steht in `ALONE` (`scripts/alle-tests.mjs`).
- `npm test` rechnet in Wiener Zeit, auch auf GitHub; eine andere Zone mit `TZ=<zone> npm test`. Ein einzeln gestarteter Test läuft in der Zone der Maschine, außer er setzt sie selbst.
- Fehlt einem Test etwas (Pakete des Servers, ein Werkzeug), endet er mit Fehler und sagt, was fehlt. Nie „übersprungen“ mit Code 0: Der Lauf zählt das als bestanden. Was ein System nicht prüfen kann, meldet er als `NOTE`.
- Playwright liegt unter `/opt/node-tools/node_modules/playwright/index.js`.
- Prüfungen, die einen Druck buchen, machen den laufenden Beispiel-Druck zuerst fällig (`faellig()` in `desktop.mjs` und `bogen.mjs`).
- Werkzeuge, die nicht den ersten Besuch prüfen, setzen `3druckwerkbank:willkommen`.
- Messungen, die Dateien ersetzen oder zählen, brauchen `serviceWorkers: 'block'`.
- Anker in der Oberfläche, die Werkzeuge brauchen: `docs/regeln/welten.md`, Abschnitt 3D-Druck.
- `NOTE` in der Ausgabe eines Tests heißt: bekannte Schwäche, noch da, oder hier nicht prüfbar.
- Die Vorschau sendet keine CSP. `scripts/csp-test.mjs` liest sie deshalb aus `server/index.js` und meldet im Quelltext und in den Seiten, die der Server selbst baut, was der Browser der echten Seite blockieren würde (Stil-Block oder Skript zur Laufzeit, `eval`, Rahmen, eine Adresse, die dort nicht steht); eine Adresse, die Menschen nur antippen, steht im Test in `ONLY_LINK`. Die Pakete liest er nur im Build: nach `npm run build` läuft er noch einmal.

## GitHub
- `.github/workflows/pruefen.yml` läuft bei jedem Push auf `main`, `baustelle`, `welt/**`, `werkstatt/**`: ein Lauf mit Tests, Build und Audit, einer mit dem echten Server (`ws-lokal.sh api`, `mail-test`). Er liefert nichts aus. Die Prüfungen im Browser macht der Hauptchat.

## Bekannte Lücken
- Nie geprüft: echte Geräte, ein echter iPhone-Browser, ein echter Bambu-Drucker, Mails hinter dem echten Postfach.

## Neu (noch einzuordnen)
- Nach Änderungen an Feldern, Schildern oder Bögen laufen `viel.mjs` (viele Drucke, lange Namen, ohne Wetterdienst), `handy.mjs` und `lesbar.mjs --nur bogenbreite`.
- `mail-test.mjs --port <n>` belegt auch die Ports n+1 bis n+6. Läuft dort ein anderer Server, fallen Prüfungen ohne erkennbaren Grund durch.
- `npm run build` wiegt am Ende die App, wie sie verschickt wird (`scripts/check-gewicht.mjs`), und bricht über der Grenze ab. Zuerst den neuen festen Import suchen und nach `src/ui/Lazy.tsx` verlegen; die Grenze nur heben, wenn es beim Start wirklich gebraucht wird.
- Eine Welt und die Handy-Hülle importieren nie fest aus einem Bogen, auch keine Konstante: Sonst kommt der Bogen samt Rahmen (`src/ui/Sheet.tsx`) vor das erste Bild. Gemeinsames liegt in einer Datei ohne Oberfläche oder in einer kleinen Datei neben dem Bogen (`src/lib/geraetefarbe.ts`, `src/ui/Jahresfeld.tsx`). `scripts/erstes-bild-test.mjs` nennt die Kette der Importe.
- Nach Änderungen an `Lazy.tsx`, Suche oder am Start des Looks: `WASSER_APP=<build> node scripts/wasser/nachladen.mjs` (Tippen und Enter, bevor die Suche da ist, abgerissene Dateien, ein einziges Stylesheet), dann `offline.mjs`.
- Den Ordner eines Builds nicht neu bauen, solange eine Messung daraus liest: Fehlende Dateien sehen aus wie ein Fehler der App.
- Nach Änderungen an Bögen, Auswahlfeldern, Druckplan oder Suche: `handgriffe.mjs` (doppeltes Enter, doppeltes Tippen, Pfeiltasten, Fokus nach dem Abhaken, Reihe verschieben, Befehle der Suche).
- `npm ci` nie in einem Ordner, dessen `node_modules` ein Verweis auf das Repo ist: Es leert das Ziel, und alle Prüfungen im Repo brechen ab.
- Nach Änderungen an `App.tsx`, `Mobile.tsx`, `Lazy.tsx` oder `Netz.tsx`: `node scripts/wasser/netz.mjs` (ein Eintrag, der nicht darstellbar ist, nimmt nur seinen Teil mit).
