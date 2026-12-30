# 3Druckwerkbank

Persönliche digitale Werkstatt für 3D-Druck-Projekte als räumliche Inselwelt: Projekte, Drucker, Filamentrollen, Wartung, Wetter und Archiv. Deutsche Oberfläche, englischer Code.

- **Oberfläche** (`src/`): Vite, React, TypeScript, Zustand. Läuft auch ganz ohne Server, dann liegt alles im Browser.
- **Server** (`server/`): Node.js mit Express und MySQL. Er liefert die gebaute Oberfläche aus und bringt Konto, gemeinsame Werkstätten mit Live-Abgleich, Dateien und die Bambu-Anbindung (nur lesen).
- **Arbeitsregeln, Entscheidungen und offene Punkte** stehen in `CLAUDE.md`. Wer etwas ändert, liest sie zuerst.

## Entwickeln

```bash
npm install
npm run dev        # http://localhost:5173, ohne Server
npm run build      # Typen, Build nach dist/, Prüfung der Hintergrundbilder
npm run preview    # http://localhost:4173, der gebaute Stand
```

Es gibt genau einen Build. Mit Server ausprobieren: `bash scripts/ws-lokal.sh server` startet eine Testvariante mit eigener MariaDB auf Port 3111 (Voraussetzungen im Kopf des Skripts).

## Prüfen

```bash
npm test                                        # alle Tests ohne Browser
npm run preview &  node scripts/verify.mjs      # Playwright-Prüfungen gegen den gebauten Stand
bash scripts/ws-lokal.sh beide                  # Schnittstelle und zwei Browser gegen einen lokalen Server
```

Die Prüfungen des Aussehens liegen in `scripts/wasser/` (Übersicht in `CLAUDE.md`, „Wasser-Look“ und „Prüfen“). Bei jedem Push laufen Typen, Tests ohne Browser, Build und `npm audit` als GitHub-Workflow (`.github/workflows/pruefen.yml`).

## Aufbau

| Ort | Inhalt |
|---|---|
| `src/worlds/` | die Welten am Desktop: Start, Heute, Projekte, 3D-Druck, Material, Wetter, Archiv |
| `src/mobile/` | die Handy-Hülle mit eigenen Seiten, derselbe Store und dieselben Bögen |
| `src/scene/` | Himmel, Inseln, Jahreszeit und Wetter der Szene |
| `src/ui/`, `src/forms/` | Bausteine, Bögen und Formulare |
| `src/lib/` | Rechnen und Regeln, möglichst als reine Funktionen mit Test in `scripts/*-test.mjs` |
| `src/store.ts`, `src/types.ts` | Zustand und Datenmodell |
| `docs/wasser-look/vorlage/` | Vorlage des Aussehens; `src/wasser/` sind Kopien (`node scripts/wasser/uebernehmen.mjs`) |
| `server/` | `index.js` (Konto, Auslieferung), `tor.js` (Anmeldeseite der privaten Seite), `workshops.js`, `files.js`, `bambu.js` |

## Zwei Bereiche

**Beispiel-Werkstatt** zeigt erfundene Daten zum Ausprobieren. **Meine Werkstatt** startet leer und gehört dem Nutzer; nur sie wird mit dem Konto abgeglichen. Beide haben getrennten Speicher (`src/lib/workspace.ts`), umgeschaltet wird über den Chip neben dem Logo.

## Einspielen

Die Seite läuft unter https://3druckwerkbank.com, die Baustelle zum Testen auf einer eigenen Adresse mit eigener Datenbank. `bash scripts/paket.sh <ausgabe.zip>` baut das fertige Archiv; der ganze Ablauf samt Rückweg steht in `CLAUDE.md`, „Node.js-Server“. Zugangsdaten liegen nur auf dem Server außerhalb des Webroots (Vorlage `docs/werkbank-config.example.php`, Einrichtung `docs/Login-Einrichtung.md`), nie im Repository.

## Weitere Dokumente

- `docs/PWA.md`: installierbare App, Aktualisierung, Notausgang
- `docs/Sicherung.md`: Sicherung der Datenbank und Dateien
- `docs/Wasser-Look.md`: das Aussehen und seine Werkzeuge
- `docs/Sichtung-Zugang-2026-12.md`, `docs/Sichtung-Welten-2026-12.md`, `docs/Verbesserungen-2026-12.md`: Durchsichten mit Belegen
- Bilder erzeugen und einbauen: `CLAUDE.md`, „Bilder“
