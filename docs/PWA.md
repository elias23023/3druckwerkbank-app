# Installierbare App (PWA)

Die Werkbank lässt sich als App installieren (Desktop: „App installieren“, Android: „Zum Startbildschirm“, iPhone: Teilen → „Zum Home-Bildschirm“). Sie startet dann ohne Browserleiste und auch ohne Netz, mit den Daten aus dem Browser-Speicher. Auf echten iPhones, iPads und Android-Geräten ist das noch nie ausprobiert worden (siehe letzter Abschnitt).

## Dateien
| Datei | Zweck |
|---|---|
| `public/manifest.webmanifest` | Steckbrief: Name „3Druckwerkbank“, Kurzname „Werkbank“, `display: standalone`, Farben `#0b1220`, Symbole, Kurzbefehle (Heute, Projekte, Material), zwei Bildschirmfotos für den Installationsdialog |
| `public/sw.js` | Service Worker, von Hand geschrieben (kein Workbox). In `public/` liegt nur die Vorlage mit drei Platzhaltern |
| `vite.config.ts` (`pwaBuild`) | trägt nach dem Build in `dist/sw.js` ein: Kennung des Builds, `ASSET_VERSION`, Liste der Dateien |
| `src/lib/pwa.ts` | Anmeldung (nur gebauter Stand, nach dem ersten Bild) und Erkennen einer neuen Version |
| `src/ui/Toast.tsx` | Hinweis „Neue Version verfügbar – Neu laden“ |
| `scripts/optimize-appicon.mjs` | Symbol-Pipeline nach `public/icons/` |
| `index.html` | Manifest, Favicon als Datei, `apple-touch-icon`, Angaben fürs iPhone |
| `docs/pwa-notausgang-sw.js` | Notausgang: wird nur im Notfall als `sw.js` ausgeliefert (siehe unten), liegt bewusst nicht in `public/` |

## App-Symbol
- Das Symbol ist das Bild des Nutzers (schwebende Insel mit Werkbank und 3D-Drucker auf dunkelblauem Grund, neue Fassung seit 15.11.). Es ist auch das Markenzeichen in der Oberfläche: `Logo` in `src/ui/TopBar.tsx` (Kopfzeile am Desktop und am Handy) zeigt `src/assets/logo-96.webp`, das dasselbe Skript schreibt (näher zugeschnitten, runde Ecken, unter 4 kB, damit Vite es ins Skript einbettet und es auch ohne Netz da ist). `favicon-32.png` und `favicon-16.png` nutzen denselben näheren Zuschnitt (`SMALL` im Skript). Fehlt die Quelldatei, rendert das Skript als Ausweg das Sechseck-Logo der App auf dunklem Grund.
- Quelle aus der Bild-KI des Nutzers: `assets-src/app-symbol.png`, quadratisch, mindestens 1024 × 1024, Hintergrund bis zum Rand (keine Transparenz, keine runden Ecken, kein Text), Motiv in der Mitte mit Luft zum Rand.
- Danach: `node scripts/optimize-appicon.mjs` → `icon-192.png`, `icon-512.png` („any“, runde Ecken), `icon-maskable-192.png`, `icon-maskable-512.png` („maskable“: Bild auf 85 % verkleinert, der Rand setzt die Randpixel des Bildes fort; hat das Bild selbst schon genug Rand: `--maskable-scale 1`), `apple-touch-icon.png` (180, ohne Transparenz), `favicon-32.png`, `favicon-16.png`. Das Skript druckt, was es geschrieben hat. `ASSET_VERSION` muss dafür nicht erhöht werden: Die Symbole liegen nicht im Speicher des Service Workers und kommen mit `no-cache` vom Server.
- Bildschirmfotos für den Installationsdialog neu aufnehmen (Beispiel-Werkstatt, feste Uhrzeit, braucht Open-Meteo): `npm run preview`, dann `node scripts/optimize-appicon.mjs --screenshots http://localhost:4173`. Die heutigen Fotos zeigen den Ort der Beispiel-Werkstatt.
- Betriebssysteme merken sich Symbol und Namen beim Installieren. Nach einem neuen Symbol: App am Gerät entfernen und neu installieren (Chrome am Desktop und Android gleichen nach einiger Zeit selbst ab, das iPhone nie).

## Was der Service Worker tut
- **Oberfläche** (`/`, Skript, Stylesheet, Schriften als woff2, Manifest; keine PNG-Symbole): beim Installieren in den Speicher `wb-shell-<Kennung>`. Die Kennung ist ein Hash über diese Dateien; jeder Build hat seinen eigenen Speicher, alte werden beim Aktivieren gelöscht.
- **Jede Antwort wird beim Installieren geprüft** (`precache` in `sw.js`): Status 200, keine Umleitung, für `/` HTML, für alles andere kein HTML, und `/` darf nur Skripte und Stylesheets aus der eigenen Liste nennen. Grund: Der Server beantwortet eine fehlende Datei mit der Startseite (200, `text/html`); während eines halb fertigen Einspielens oder wenn ein Zwischenspeicher noch die alte `sw.js` liefert, hätte der Worker sonst die Seite als Skript gespeichert und die App wäre bei jedem Start weiß geblieben. Passt eine Antwort nicht, wird nichts gespeichert, die Installation scheitert, der alte Worker bleibt, und der Browser versucht es bei der nächsten Prüfung erneut. So gehören Seite und Dateien im Speicher zum selben Build.
- Die gehashten Dateien unter `/assets/` lädt der Worker normal (der HTTP-Cache darf sie liefern, sie sind ein Jahr unveränderlich), `/` und das Manifest immer frisch vom Server. Damit kommt die Oberfläche je Build nur einmal über die Leitung.
- **Seitenaufruf**: zuerst Netz (3,5 s Wartezeit). Die gespeicherte Seite kommt ohne Netz, bei einem Serverfehler (5xx), bei 404 (der Server antwortet so nur, solange `index.html` fehlt, also während des Einspielens) und wenn der Server länger als 3,5 s braucht; im letzten Fall läuft für diesen Start noch der gespeicherte Build. Die Antwort aus dem Netz wird nicht in den Speicher gelegt.
- Fehlt nach einem Seitenaufruf die gespeicherte Seite (Speicher von Hand oder von einem Werkzeug geleert, Worker geblieben), lädt der Worker seine Dateien im Hintergrund neu, mit denselben Prüfungen.
- **Dateien des Builds**: zuerst aus dem Speicher.
- **Bilder** `/img/…`: beim ersten Gebrauch in `wb-img-<ASSET_VERSION>`, höchstens 120 Einträge. Ein Treffer rückt einmal je Lauf des Workers ans Ende (der Browser beendet einen unbenutzten Worker nach etwa 30 s, jeder Start der App ist also ein neuer Lauf); hinaus fallen die am längsten nicht gebrauchten. Gespeichert wird nur eine Antwort mit Bildtyp (für `.avif` auch `application/octet-stream`), ohne Umleitung.
- **Hauptinseln ohne Internet.** Bei einem Netzwerkfehler sucht der Worker für die sechs Hauptinseln eine bereits gespeicherte Größe derselben Insel und Bildversion. Er bevorzugt die passende Tageszeit. Fehlt sie, bleibt das vorhandene Tag- oder Nachtbild sichtbar. Beim nächsten Online-Aufruf kann das passende Bild wieder geladen werden. Die Ersatzdatei wird nie unter einem anderen Namen gespeichert. Ohne vorherigen Besuch und bei geleertem Bildspeicher kann die Insel fehlen.
- **Hintergründe ohne Internet.** Auf dem Handy kommt ein vorhandenes Bild derselben Seite infrage. Am Desktop muss das Wolkenmeer zur Jahreszeit und zum Bildformat passen. Ein bereits gespeicherter Hintergrund der gewünschten Tageszeit hat Vorrang. Dieser Rückgriff ändert weder die Uhrzeit noch die Wetterdaten und lädt keine weiteren Bilder auf Vorrat.
- **Ohne Netz gibt es nur Bilder, die vorher mit Netz zu sehen waren**, und zwar in der Breite, die das Gerät damals geladen hat. Eine Welt, die online nie offen war, zeigt offline leere Stellen (am Desktop z. B. 12 fehlende Bilder in Projekte, am Handy die Szenen). Nichts wird vorab geladen: alle Hauptinseln in allen Breiten wären 3 MB, alle Szenen 1,3 MB.
- Eine neue `ASSET_VERSION` leert den Bildspeicher. **Ein Bild, das unter gleichem Namen ersetzt wird, braucht eine neue `ASSET_VERSION`**, auch für die Vorschau am eigenen Rechner (`npm run preview`): Der Worker liefert sonst weiter das alte, sogar bei `fetch(…, { cache: 'reload' })`. Zum bloßen Ansehen reicht ein privates Fenster oder DevTools → Application → Service Workers → Unregister.
- **Nie angefasst** (kein `respondWith`): alles unter `/api/` (Konto, Abgleich, Live-Kanal, Downloads), alle fremden Adressen (Open-Meteo, Google), alles außer `GET`. Einzige Ausnahme unter `/api/`: ein privates Foto, nach dem ein `<img>` fragt (nächster Abschnitt).
- Die gespeicherte Startseite behält die Sicherheits-Kopfzeilen (CSP) vom Tag der Installation. Ändert sich nur die CSP in `server/index.js`, ändert sich die Kennung nicht; Starts aus dem Speicher (kein Netz, 5xx, langsam) laufen mit der alten CSP, bis ein neuer Build der Oberfläche kommt. Nach einer CSP-Änderung, die alle sofort brauchen, die Oberfläche neu bauen und mit einspielen.

## Private Fotos ohne Netz (`/api/files/…`, seit 1.12.)
Fotos liegen im Node-Build als Dateien auf dem Server (`/api/files/<id>`, nur für Mitglieder). Damit ein einmal gesehenes Foto auch ohne Netz da ist, hält der Service Worker sie in einem eigenen Speicher.
- **Was er beantwortet:** `GET /api/files/<32 Hex-Zeichen>`, wenn ein `<img>` danach fragt (`destination: image`), ohne Abfrage-Teil und ohne `Range`. Zuerst aus dem Speicher `wb-files-1`, sonst vom Server. Alles andere unter `/api/` bleibt unberührt, auch ein `fetch()` auf dieselbe Adresse (Kontrolle beim Umzug alter Fotos) und der Download einer Datei.
- **Was er speichert** (beim ersten Gebrauch): Status 200, eigener Server (`type: basic`), keine Umleitung, Typ `image/jpeg|png|gif|webp|avif`, höchstens 4 MB (Länge aus der Kopfzeile, zusätzlich nachgemessen, falls sie unterwegs fehlt). Höchstens 120 Einträge; hinaus fallen die am längsten nicht gebrauchten, wie bei `/img`. Der Speicher trägt keine Build-Kennung und bleibt bei einem neuen Build (`activate` löscht ihn nicht).
- **Am HTTP-Cache vorbei** (`cache: 'no-store'`): Der Server erlaubt dem Browser, diese Antworten ein Jahr zu behalten (`private, max-age=31536000, immutable` in `server/files.js`). Eine Kopie von dort käme nach dem Abmelden wie eine frische Antwort zurück und würde wieder gespeichert.
- **Wem der Speicher gehört:** Er kennt nur Adressen, kein Konto. Deshalb legt ihn allein die Seite an (`src/lib/pwa.ts`): Nennt der Server das angemeldete Konto (`setAuth` in `src/lib/cloud.ts`), prüft `keepFileCacheFor` den Eintrag `/wb-files-owner` im Speicher (die Konto-Id). Passt er nicht, wird der Speicher gelöscht und für dieses Konto neu angelegt. Ohne diesen Eintrag speichert der Worker nichts; gibt es keinen Speicher, fragt er nur den Server.
- **Wann die Seite den Speicher löscht** (`clearFileCache`, `caches.delete`): Abmelden und „Überall abmelden“; Sitzung weg (401 im Abgleich: `signedOut`; beim Start: der Server antwortet und nennt kein Konto); ein anderes Konto ist angemeldet; das Konto verliert die geöffnete Werkstatt (gelöscht, entfernt, verlassen: `dropPictures` in `src/lib/live.ts`). Im privaten Modus löscht `leavePrivate` den Speicher, bevor es neu lädt (wartet höchstens 1,5 s); danach entfernt der Worker des Tors (`GATE_SW` in `server/index.js`) ohnehin alle Speicher. **Jeder neue Weg, auf dem ein Konto geht, muss `clearFileCache` aufrufen.**
- **Warum eine Antwort, die gerade unterwegs ist, nicht zurückbleibt:** Der Worker öffnet den Speicher je Anfrage einmal, vor der Netzanfrage. Löscht die Seite ihn inzwischen, schreibt der Worker in den gelöschten Speicher, der unter dem Namen nicht mehr erreichbar ist. Zusätzlich meldet die Seite das Löschen (`wb-files-clear`), danach legt der Worker laufende Antworten nicht mehr ab.
- Eine Datei, die über `POST /api/files/:id/delete` gelöscht wird, verlässt auch den Speicher (der Worker sieht die Anfrage, fasst sie aber nicht an). Ein Foto, das nur aus dem Projekt entfernt wird, bleibt, bis es hinausfällt oder das Konto geht.
- Ohne Netz gibt es nur Fotos, die mit Netz schon einmal über den Worker kamen. Nach dem Anlegen des Speichers (Anmeldung, erster Start mit dieser Fassung) zählt ein Foto erst ab der nächsten echten Anfrage: Was der Browser im selben Tab noch im Arbeitsspeicher hat, fragt er nicht neu an.
- Solange die Seite beim Start noch keine Antwort des Servers hat, und ohne Netz, zeigt die App die lokale Kopie der Werkstatt samt gespeicherten Fotos. Das ist dieselbe Lage wie bei den Daten im Browser-Speicher.
- Nach dem Abmelden (nicht privat) bleiben die Daten im Browser, die Fotos als Dateien aber nicht: Sie zeigen sich erst nach der nächsten Anmeldung wieder.
- Browser ohne Service Worker: unverändert, private Fotos kommen dort immer vom Server.

## Aktualisierung
- Nächster Start mit Netz: Die Seite kommt aus dem Netz, also läuft sofort der neue Build. Der neue Service Worker lädt im Hintergrund, die Seite erkennt „das ist mein Build“ und lässt ihn still übernehmen. Kein Hinweis, kein Neuladen.
- App läuft gerade (alter Build): Der neue Service Worker wartet. Unten erscheint „Neue Version verfügbar – Neu laden“ und bleibt stehen, bis der Nutzer tippt. Andere Hinweise (z. B. „Rückgängig“) haben Vorrang. Nichts lädt von selbst neu.
- Bei sichtbarer App mit Internet prüft die Werkbank nach 15 Minuten auf eine neue Version. Der Zeitgeber läuft alle fünf Minuten. Bei Rückkehr in die App reicht eine fünf Minuten alte Prüfung, bei erneuter Internetverbindung eine Minute. Eine laufende Prüfung oder ein bereits angezeigtes Update verhindert weitere Abrufe. Nur erfolgreiche Prüfungen setzen die Wartezeit zurück.

## Server
- `server/index.js`: `sw.js` bekommt `no-cache` (die Regel „`.js` = ein Jahr, unveränderlich“ gilt für sie nicht). Manifest und Symbole fallen ohnehin unter `no-cache`. **`sw.js` darf nie lange im CDN liegen**, sonst bekommt niemand mehr einen neuen Build angekündigt. `sw.js` nie löschen oder umbenennen (dann behalten Browser den alten Worker; zum Abschalten den Notausgang nehmen).
- `.avif` bekommt dort den Typ `image/avif` (Express 4 kennt die Endung nicht und schickte `application/octet-stream`; live am 14.11. noch so). Ohne das kamen die Landschaften am Desktop nie in den Bildspeicher.
- Fehlende Dateien unter `/assets`, `/img` und `/icons` beantwortet der Server mit 404, nie mit der Startseite (seit 14.11.). Der Worker prüft den Typ trotzdem.
- Die CSP braucht keine Änderung (`default-src 'self'` deckt Service Worker und Manifest; mit der echten CSP-Zeile im Browser geprüft).
- `public/.htaccess` gehört zum früheren statischen Weg (bis 10.11.) und setzt für jede `.js`-Datei ein Jahr. Der Node-Server wertet sie nicht aus. Sollte die Seite je wieder statisch laufen, dort `sw.js` ausnehmen.
- Vor dem Hochladen: `grep -c __WB_ server/public/sw.js` gibt `0`.
- Nach dem Einspielen `hosting_cache_clear` wie immer; danach prüfen:
  - `curl -sI https://3druckwerkbank.com/sw.js` zeigt `content-type: application/javascript` und `cache-control: no-cache`.
  - `curl -sI https://3druckwerkbank.com/img/landschaft-herbst-mittag-1672.avif` zeigt `content-type: image/avif`, und `curl -s … | md5sum` stimmt mit der Datei in `server/public/img/` überein.
  - Das Hostinger-CDN schickt `.png` und `.jpg` durch einen eigenen Bilddienst (eine unbekannte `.png` gibt dort 422 „Invalid source image“). Auf der Baustelle jede Datei in `public/icons/` einmal so und einmal mit `-H 'Accept: image/avif,image/webp,*/*'` abfragen: erwartet 200, `image/png` bzw. `image/jpeg`, Länge wie die Datei. Ergebnis hier eintragen. Die PNG-Symbole stehen deshalb nicht mehr in der Liste des Workers; eine falsche Antwort dort würde nur die Symbole treffen, nicht die Installation des Service Workers.

## iPhone und iPad
- Statusleiste: `apple-mobile-web-app-status-bar-style` ist `black` (schwarze Leiste, helle Schrift, die App beginnt darunter). Mit `black-translucent` lag die App unter Uhr und Akku; die Handy-Ansicht hält mit `env(safe-area-inset-top)` Abstand, die Desktop-Kopfzeile (iPad, großes Handy quer) nicht. Ob iOS die Angabe ohne `apple-mobile-web-app-capable` überhaupt beachtet, ist nicht geprüft.
- Links und rechts (Handy quer, Aussparung der Kamera) kennt die Desktop-Ansicht keine `safe-area-inset`; das gab es schon vor diesem Zweig (`viewport-fit=cover` ist älter) und steht in `src/styles/global.css` (`.topbar`).
- iOS baut aus dem Manifest kein Startbild (dafür bräuchte es `apple-touch-startup-image`-Bilder vom Nutzer); Kurzbefehle und Bildschirmfotos im Manifest nutzt nur Chromium.
- **Speicher (wichtig für Werkstätten ohne Konto):** Safari löscht, was eine Seite im Browser ablegt, wenn sie sieben Tage lang nicht benutzt wurde. Das trifft den Tab, nicht die App auf dem Home-Bildschirm. Wer die Werkbank am iPhone ohne Konto nutzt, legt sie also auf den Home-Bildschirm oder sichert regelmäßig. Installiert bittet die App den Browser zusätzlich, den Speicher auch bei voller Platte zu behalten (`keepStorage` in `src/lib/pwa.ts`, ohne Rückfrage an den Nutzer).
- **Tastatur:** Sie legt sich über die Seite, ohne sie zu kürzen. Bögen heben sich selbst (`Sheet.tsx`); für alles andere steht die verdeckte Höhe als `--tastatur` an der Wurzel (`src/lib/tastatur.ts`, Test `scripts/tastatur-test.mjs`). Suche und Hinweise am Handy richten sich danach. Neues, das unten steht und Eingaben hat, nimmt denselben Wert.
- **Kleine Regeln** stehen im Block „iPhone and iPad“ am Ende von `src/styles/runde/handy.css`: kein Zoom bei zwei schnellen Tipps, keine vergrößerten Absätze im Querformat, das Ziehen am Ende eines Bogens bewegt die Seite dahinter nicht, Datumsfelder linksbündig, Trennung nur bei langen Wörtern. Felder am Handy haben mindestens 16 px Schrift, sonst zoomt Safari beim Antippen hinein (`pruefen.mjs` misst es).
- **In die Zwischenablage** nie nach einem `await` schreiben: Safari erlaubt es nur, solange der Tipp gilt. Wer erst etwas holt, gibt das Versprechen mit: `navigator.clipboard.write([new ClipboardItem({ 'text/plain': versprechen })])`.

### In der Engine von Safari ansehen (`scripts/webkit/`, seit 30.12.)
- `node scripts/webkit/pruefen.mjs <build>` (ein bis zwei Minuten) öffnet jede Welt am Handy, Suche, Bogen, Formular, eine nachgestellte Tastatur, den Service Worker und vier Welten am Laptop bei Nacht. `node scripts/webkit/bilder.mjs <build> <ordner>` legt dieselben Ansichten aus Chromium und WebKit nebeneinander. Was dafür installiert sein muss, steht im Kopf von `pruefen.mjs`; mit `--mit firefox` und `FIREFOX=<pfad>` läuft beides auch in Firefox.
- WebKitGTK ist nicht iOS. Nur hier so, am iPhone nicht: kein AVIF (Ubuntu baut es ohne), Pfeile in Zahlenfeldern, hellblaue Ziffern in Datumsfeldern, 1 bis 3 px andere Höhen, keine Fokusringe auf den Bildern (das Fenster ist nicht vorn), sehr langsames Zeichnen ohne Grafikkarte. Nur am Gerät zu sehen: Ränder um Kamera und Balken, echte Tastatur, Gesten, Stromsparmodus, das installierte Fenster.

## Prüfen
- Private Fotos: am 1.12. mit eigenem Server, MariaDB und Chromium mit erlaubtem Service Worker geprüft (Speichern, ohne Netz, Abmelden, anderes Konto, verlorene Sitzung, verlorene Werkstatt, neuer Build, Grenze, privater Modus); die Skripte liegen nicht im Repository. Achtung bei solchen Messungen: Ein Tab reicht ein Bild des vorigen Dokuments einige Sekunden lang aus dem Arbeitsspeicher weiter, ohne Anfrage (für die Messung mit CDP `Network.setCacheDisabled` abschalten), und innerhalb eines Dokuments wird ein geladenes Bild nie neu angefragt.
- `scripts/verify.mjs`: sechs Prüfungen „PWA: …“ (Manifest, Größen der Symbole, Service Worker steuert die Seite, nichts unter `/api/` im Speicher, Start ohne Netz, `/api` ohne Netz nicht aus dem Speicher). Scheitert der Start ohne Netz, meldet der Block FAIL statt abzubrechen.
- Was `vite preview` nicht nachstellen kann (halb fertiges Einspielen, fehlende Datei, alte `sw.js` aus einem Zwischenspeicher, Server weg), ist am 14.11. mit eigenen Testservern geprüft worden; diese Skripte liegen nicht im Repository.
- **Playwright-Skripte, die Anfragen der App abfangen (`page.route`) oder zwei Builds bzw. zwei Looks vergleichen, öffnen ihren Kontext mit `serviceWorkers: 'block'`**; sonst liefert der Worker Stylesheet, Skript und `/img/` aus seinem Speicher, an `page.route` vorbei. Die Werkzeuge in `scripts/wasser/` und `scripts/optimize-appicon.mjs` tun das schon.
- Von Hand in Chromium: DevTools → Application → Manifest / Service Workers / Cache Storage.

## Notausgang
Wenn ein Service Worker Besucher auf einem kaputten oder alten Stand festhält:
1. `cp docs/pwa-notausgang-sw.js server/public/sw.js` (statt der gebauten `sw.js`), am besten zugleich `registerServiceWorker()` in `src/main.tsx` entfernen und neu bauen. Die Datei muss weiter `sw.js` heißen und mit `no-cache` kommen (das tut der Server schon).
2. Einspielen wie immer, danach `hosting_cache_clear`.
3. Was dann passiert (am 14.11. in Chromium geprüft, mit einem Worker, der die Startseite als Skript gespeichert hatte, und mit einem gesunden): Beim nächsten Start lädt der Browser die neue `sw.js`, sie übernimmt sofort (`skipWaiting`), löscht alle Speicher, meldet sich ab und lädt offene Fenster einmal neu; diese kommen dann direkt vom Server. Beim ersten Start ist also noch ein kurzes Neuladen zu sehen, ab dem zweiten nicht mehr. Bleibt die Anmeldung in `src/main.tsx` stehen, wird der Notausgang bei jedem Start erneut angemeldet und meldet sich wieder ab (eine Anfrage, kein Neuladen, keine Schleife).
4. `sw.js` nicht einfach löschen: Browser behalten den alten Service Worker sonst.

## Was nie geprüft wurde
- Echte Geräte: installieren, ohne Netz starten, einen zweiten Build einspielen; Statusleiste `black` auf iPhone und iPad; der Notausgang in Safari. In WebKitGTK und Firefox läuft die App.
- Hinter dem CDN von Hostinger: die Symbole mit `Accept: image/avif` (Abschnitt „Server“) und private Fotos aus `/api/files/`.
- Ob es beim Einspielen einen Moment gibt, in dem `index.html` neu ist und `/assets` noch fehlt. Der Worker ist dagegen geschützt, ein Besucher ohne Worker nicht.
- 120 Einträge und 4 MB für private Fotos sind gewählt, nicht gemessen.

## Was man wissen muss
- Nach jedem Vite-Update „PWA: service worker controls the page“ in `verify.mjs` ansehen: `sw.js` sucht in der Startseite nach `src="/assets/…"` und `href="/assets/…"`. Ändert sich die Schreibweise, scheitert die Installation still.
- Ohne Netz gibt es nur Bilder, die schon einmal zu sehen waren. Das ist Absicht (Datenmenge).
- Meldet `/api/health` einen Fehler der Datenbank ohne Konto, leert die Seite den Foto-Speicher; die Fotos kommen beim nächsten Ansehen neu.
- App-Symbol: `assets-src/app-symbol.png` → `node scripts/optimize-appicon.mjs` → `public/icons/`.

Die 25 Punkte der ersten Durchsicht (November) liegen in `docs/archiv/PWA-Durchsicht-2026-11.md`.
