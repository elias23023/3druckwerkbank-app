# 3Druckwerkbank – Arbeitsregeln für alle Chats

Eine Werkstatt-App für den 3D-Druck: Projekte, Drucke, Rollen, Aufgaben und Wetter auf schwebenden Inseln. Deutsche Oberfläche, englischer Code. Vite, React 19, TypeScript, Zustand (Speicher im Browser), Hash-Adressen. `server/` ist ein Node-Server (Express, MariaDB): Er liefert die Oberfläche aus und gleicht gemeinsame Werkstätten ab.

- **Hauptseite:** https://3druckwerkbank.com (privat, echte Daten des Eigentümers)
- **Baustelle:** https://antiquewhite-falcon-428175.hostingersite.com (privat, eigene Datenbank, nie echte Daten)
- Die alte App unter https://snow-salmon-793472.hostingersite.com bleibt unberührt.

## Wer was darf
- **Hauptchat** („3Druckbank“): der einzige, der zusammenführt, einspielt und die Mindmap pflegt.
- **Unterchats** (je Welt, `docs/Unterchats.md`): arbeiten auf ihrem Branch `welt/<name>`, pushen nur dorthin und melden am Ende, dass er bereit ist. Nicht einspielen, keine Zugangsdaten anfordern.
- Jeder ändert nur die Dateien seiner Aufgabe. Gemeinsame Dateien (`src/App.tsx`, `src/store.ts`, `src/types.ts`, `src/scene/*`, `src/styles/global.css`) nur in kleinen, klar begrenzten Schritten.

**Nur auf das ausdrückliche Wort des Eigentümers:**
- auf der Hauptseite einspielen, sie öffnen oder ihre Einstellungen und Daten ändern. Zuerst immer die Baustelle.
- Bilder oder Filme erzeugen. Vorher die Kosten nennen.
- etwas löschen, das nicht im Git liegt, oder etwas an Konten, Mail oder Domain ändern.

**Nie:**
- auf `main` oder `baustelle` pushen, mit Gewalt pushen, fremde Änderungen im Arbeitsordner wegwerfen.
- Passwörter, Schlüssel oder echte private Adressen ins Repo, in Skripte, in Commits oder in diese Dateien schreiben.
- an fremde Adressen mailen, einen Drucker steuern, etwas von selbst buchen.

## Du fasst X an? Lies vorher Y
| Du fasst an | Lies vorher |
|---|---|
| `server/**`, Einspielen, Datenbank, Mail, Dateien | `docs/regeln/server.md` |
| Anmeldung, Tor, Konten, Passwörter, `src/lib/cloud.ts` | `docs/regeln/zugang.md` |
| `src/store.ts`, `src/types.ts`, Abgleich, Speicher, Buchungen, „Rückgängig“ | `docs/regeln/abgleich.md` |
| Drucke: Aktionen, Teile, Korrekturen | `docs/regeln/druckmodell.md` (englisch, genau) |
| Farben, Glas, Knöpfe, Bewegung, `src/wasser/**`, `docs/wasser-look/**` | `docs/regeln/look.md` |
| Bögen, Formulare, Suche, Handy-Hülle, Größen, Leser, installierte App | `docs/regeln/oberflaeche.md` |
| eine Welt (Heute, Projekte, 3D-Druck, Material, Wetter, Archiv) und ihre Rechnungen | `docs/regeln/welten.md` |
| Bambu-Cloud, AMS, Rollen aus Bambu | `docs/regeln/bambu.md` |
| Inseln, Landschaften, Hintergründe, Filme, Symbole | `docs/regeln/bilder.md` |
| Prüfungen, `scripts/**`, GitHub-Lauf | `docs/regeln/pruefen.md` |

`docs/regeln/geschichte.md` ist Archiv: die alte Fassung dieser Datei. Nur lesen, wenn jemand nach dem Warum fragt. Neue Regeln kommen in ihre Datei unter `docs/regeln/`: Gegenwart, kurz, ohne Datum. In diese Datei nur, was jeder Chat wissen muss. Sie bleibt unter 14 kB.

## Harte Regeln
Wer sie nicht kennt, macht etwas kaputt, ohne es zu merken.

**Daten**
1. Drucke buchen sich nie selbst. Jede Änderung an einem Druck geht im Store über `setzeDruck`; was er von welcher Rolle nimmt, sagt nur `src/lib/druckteile.ts`.
2. Fremde Daten (Import, Konto, alter Speicher) laufen durch `normalizeState`. Ein neues Feld gehört dort hinein, sonst geht es beim nächsten Laden verloren oder kommt ungeprüft herein.
3. Eine neue Liste im Store gehört an mehrere Stellen, sonst wird sie nicht abgeglichen, nicht gesichert oder gelöscht (Liste in `abgleich.md`).
4. Eine Aktion, die Gramm oder Druckerstunden ändert, setzt ihre Zeitmarke mit `stempel()`, sonst gehen beim Zusammenführen Mengen verloren.
5. Löschen und Buchen sind in `src/store.ts` mit `wrap` angemeldet und bringen „Rückgängig“ mit. Danach keinen eigenen Hinweis setzen.
6. Das Protokoll des Abgleichs steht nie ohne seine Werkstatt im Browser, sonst löscht der nächste Start sie im Konto.
7. Alles läuft in beiden Bereichen: Beispiel-Werkstatt und leere eigene Werkstatt, auch ohne Drucker, Ort und Konto. Nie Ids der Beispieldaten voraussetzen.
8. Materialbedarf nur aus `src/lib/bedarf.ts`, Lagerort einer Rolle nur aus `rollenort()`, Wetter von jetzt nur aus `jetztWerte()`. Ansichten rechnen nie selbst.

**Oberfläche**

9. Immer `navigate()`, nie `location.hash` setzen: Ein offener Bogen ist ein Eintrag im Verlauf.
10. Ein Bogen, der Einträge ändert, steht in `BEARBEITEN` (`src/lib/lesen.ts`), sonst kann ein Leser scheinbar bearbeiten. Schreibt er sofort, braucht er `sofort`.
11. Keine Browser-Dialoge (`confirm`). Eine Frage im Bogen oder „Rückgängig“.
12. Nie eine Komponente innerhalb einer Komponente anlegen: Fokus und Druck gehen verloren.
13. In Ruhe zeichnet nichts. Jede Schleife hängt an `--wa-lauf` und hält bei „Bewegung reduziert“.
14. `src/wasser/` nie von Hand ändern: Vorlage in `docs/wasser-look/vorlage/` ändern, dann `node scripts/wasser/uebernehmen.mjs`.
15. Der Look ändert Farbe, nie Größe. In den Stylesheets der App steht nie `[data-wasser`. Ein spät geladenes Skript importiert kein Stylesheet.
16. Keine Schrift unter 12 px, Kontrast mindestens 4,5 zu 1, im hellen Ton nie abdunkeln.
17. Auf der fließenden Seite bilden `.stage` und `.ui` nie einen eigenen Stapel, sonst schneidet Safari Kopf und Leiste ab.
18. Bild unter `/img` mit gleichem Namen, aber neuem Inhalt: `ASSET_VERSION` in `src/scene/Island.tsx` erhöhen, sonst bleibt das alte im CDN. Schild, Uhr und Schornstein neu messen.
19. `public/sw.js` nie löschen oder umbenennen. Jeder Weg, auf dem ein Konto geht, ruft `clearFileCache` auf.
20. Die App erfindet nichts: keine Gramm, Zeiten, Temperaturen, keine Anleitungen des Herstellers. Unbekanntes bleibt leer.

**Server**

21. Passwörter nur über `hashPw`, `checkPw` und bei der Anmeldung `checkSignIn`, sonst steht der ganze Server. Zur Sitzung führt nur `access.signIn`.
22. Wer Sitzungen beendet, trennt auch den Live-Kanal (`ws.hangUpUser`, `ws.hangUpSession`).
23. Die Baustelle ändert von selbst keine Tabellen. Braucht ein Stand neue, hält sie beim Start an, bis ein Archiv mit `WERKBANK_SCHEMA=anlegen` kommt.
24. Keine `DB_*`-Variablen an der Hauptseite: Sie arbeitete dann auf einer anderen Datenbank. `app_secret` nie ändern: Zweiter Schritt und Bambu-Zugang gingen verloren.
25. Die CSP verbietet `<style>`-Blöcke zur Laufzeit. Neue fremde Adressen stehen in `CSP` (`server/index.js`), neue Cookies auf der Datenschutzseite.

## Prüfen
Einzelheiten und „was wann“: `docs/regeln/pruefen.md`.
- Immer: `npm test` und `npm run build`.
- Oberfläche: `npm run preview`, dann nacheinander `node scripts/verify.mjs http://localhost:4173 --testwetter` und mit `WASSER_APP=http://localhost:4173`: `node scripts/wasser/pruefen.mjs --app`, `node scripts/wasser/desktop.mjs pruefen`, `node scripts/wasser/blase.mjs`.
- Server oder Abgleich: `bash scripts/ws-lokal.sh beide`, `node scripts/mail-test.mjs --browser`, `node scripts/geschichten.mjs --bis=2000`.
- Selbst ansehen: 1920×1080 und 2000×993 (Bildschirm des Eigentümers), Handy 390×844, hell und dunkel, leere Werkstatt.
- Gegen einen frischen Build, ein schweres Werkzeug zur Zeit. Ehrlich melden, was nicht geprüft ist.

## Bauen und ausliefern
Nur der Hauptchat. Genau: `docs/regeln/server.md`. Umstieg der Hauptseite: `docs/Umstieg-Hauptseite.md`.
1. Committen, `npm audit` in `server/`, dann `bash scripts/paket.sh <ausgabe.zip>`.
2. Als `app.zip` hochladen, bei Hostinger bauen (express, Node 22, `entry_file: index.js`, `build_script: ""`), danach Cache leeren.
3. `node scripts/baustelle-pruefen.mjs --stand <kennung>` und das Laufzeit-Protokoll lesen. Gestartet ist er erst mit `bereit: true` in `/api/health`.
4. Die Hauptseite erst, wenn der Eigentümer es sagt; geprüft wird sie nur mit `--ohne-konto`.
5. Rückweg: das vorige Archiv aus `reference/pakete/` hochladen, bauen, Cache leeren.

## Stand (1. Jänner 2027)
- Arbeitsbranch: `werkstatt/grosse-runde-claude`.
- Baustelle: `a075b45`, seit 1. 1., 21:35 Uhr Wien: Glas wieder als Glas, Gegenprüfung der letzten Runden, Sicherheit, Tempo, Bedienung, Datum.
- Hauptseite: `a075b45`, seit 1. 1., 23:46 Uhr Wien, privat. Letzte Sicherung des ganzen Kontos bei Hostinger: 1. 1., 17:25 Uhr (eine zweite am selben Tag lässt Hostinger nicht zu). Rückweg: `733f952.zip` in `reference/pakete/`.
- Offen beim Eigentümer: auf der Hauptseite selbst anmelden und ansehen; Glas und hellere Inseln ansehen; vier Fragen aus der Gegenprüfung (`docs/Verbesserungen-2026-12.md`, oben); stündliche Sicherung der Baustelle; ob ein verlorenes Gerät seine Kopie sofort verliert (`KEEP_AFTER_ENDED`, `zugang.md`); Kamerafahrt beim Weltwechsel; ein Ort für Sicherungen außerhalb von Hostinger.
- Offen in der Arbeit: `docs/Verbesserungen-2026-12.md`, oben „Erledigt und offen“.
- Nie geprüft: Anmeldung und echte Daten auf der Hauptseite nach dem Umstieg, echte Handys, Safari auf dem iPhone, ein echter Bambu-Drucker und eine echte `.gcode.3mf` im neuen Aufbau, Mails hinter dem echten Postfach.
- Was die App kann, für den Eigentümer: `docs/Was-die-App-kann.md`. Alte Unterlagen: `docs/archiv/`.
- Der Hauptchat hält diesen Abschnitt nach jedem Einspielen aktuell, höchstens zehn Zeilen.

## Git
- Commits als `Elias Pollak <elias.pollak@gmail.com>`, deutsche Betreffzeile, Trailer `Co-Authored-By: Claude Fable 5.1 <noreply@anthropic.com>`. Gibt die Umgebung dem Chat eigene Zeilen zur Urheberschaft vor, gelten diese.
- `reference/`, `dist/`, `*.zip`, `video-raw/` sind nicht im Git.

## Xmind-Mindmap
- Projekt-Mindmap des Eigentümers: Datei `VtPUHiU1` (https://app.xmind.com/share/VtPUHiU1). Der Hauptchat hält sie nach jedem abgeschlossenen Schritt ohne Nachfrage aktuell: „Stand heute“, „Was noch fehlt“, bei Umbauten auch „Technischer Aufbau“ und „Bilder-Pipeline“ (`xmind_read_mindmap`, `xmind_edit_mindmap`; zeigen nur auf Wunsch). Unterchats melden Änderungen dem Hauptchat.
