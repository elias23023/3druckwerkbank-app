# Druckmodell: ein Druck, mehrere Rollen

Lies das, bevor du eine Druck-Aktion, einen Druck-Bogen oder `src/lib/druckbuchung.ts` änderst. Die Kurzfassung steht in `docs/regeln/abgleich.md`. Dies ist der Vertrag des Erbauers (englisch); alle Pfade liegen unter `src/`. Dateien in `src/lib`, die andere Dateien dort laden, nennen im Import die Endung `.ts` (die Tests laden sie ohne Bündler).

## 1. The shape of a print
`PrintJob.parts?: PrintPart[]`, `PrintPart = { spoolId?, grams, used?, over?, since?, until?, material?, colorHex?, eurPerKg? }`
- `grams`: planned from this spool. `used`: what it really took (only once the print is over). `over`: booked, but the spool never had it.
- `since` / `until`: put in / taken out while it printed ("Rolle gewechselt").
- `spoolId` of the PRINT stays the main spool, `gramsPlanned` / `gramsUsed` stay the SUM. `parts` only stands where one spool does not tell it.
- **Never read `pr.parts` directly and never pair `pr.spoolId` with `pr.gramsUsed`.** Ask `lib/druckteile`:

| function | answers |
|---|---|
| `teileVon(pr)` | `PrintPart[]`, always at least one, also for an old print |
| `jetzigeTeile(pr)` | the parts in the print now (without those taken out): the choice at "Rolle gewechselt" |
| `rollenVon(pr)` / `rollenImDruck(pr)` | spool ids: all / now |
| `jetzigeRolle(pr)` | one spool id, for a place that names one |
| `nutztRolle(pr, id)` | boolean |
| `materialVon(pr, spools)` | `string[]` materials, also of deleted spools |
| `verteilt(parts, sum)` | `number[]`: a sum shared out as planned (for a "zusammen" field) |
| `TEILE_HOECHSTENS` | 24 |

`PrintJob.reasons?: PrintReason[]` and the note in `PrintJob.notes` (see 5). `PrintJob.moved?` is internal (what the print moved in its project); do not touch.

## 2. Store actions (all with "Rückgängig" and their own notice: set NO toast afterwards)
`Druckplan = Omit<PrintJob, 'id'|'status'|'queueOrder'>`: `{ projectId?, printerId, versionId?, name, kind, estimatedMinutes, spoolId?, gramsPlanned, parts? }`.
**Give either `parts` (for several spools) or `spoolId` + `gramsPlanned`.** With `parts`, spread the result of `mitTeilen(parts)` (`lib/druckteile`) into the
plan: it fills `spoolId`, `gramsPlanned` and `parts` consistently and merges the same spool named twice. Parts that do not fit the sum are dropped.
`Antwort = { ok: boolean; error?: string; id?: string }`: on `ok: false` show `error` in the sheet and keep it open. Nothing was changed then.

| choice / button | action | returns |
|---|---|---|
| In die Reihe | `enqueuePrint(plan)` | id of the print (`''` for a reader) |
| Gleich starten | `planAndStart(plan, startedAt?)` | Antwort (id). `startedAt` ISO, missing = now |
| War schon fertig | `enterPastPrint(n)` | Antwort (id) |
| change a waiting print | `updatePrint(id, { name, kind, printerId, versionId, spoolId, estimatedMinutes, gramsPlanned, parts })` | nothing |
| Start eintragen (head of the queue) | `startNextPrint(printerId)` | nothing (does nothing where the printer runs or the spool was put away) |
| start time / duration of a running print | `correctStart(id, { startedAt?, minutes? })` | Antwort |
| Rolle gewechselt | `switchSpool(id, { from?, to?, grams? })` | Antwort |
| the three results | `finishPrint(id, 'erfolg'|'nacharbeit'|'fehldruck', used?, extra?)` | nothing |
| Vorzeitig beenden / abgebrochen | `cancelPrint(id, used?, extra?)` | nothing. A waiting print only leaves the queue |
| Buchung ändern | `correctPrint(id, a)` | Antwort |
| Druck entfernen | `removePrint(id)` | Antwort |
| imported print to a project | `assignPrint(id, projectId)` (moves the station to "Druck", undoable) ; `projectFromPrint(id)` ; `ignorePrint(id)` | as before |

- `used`: `number` (a sum, shared out as planned) **or** `{ spoolId?, grams }[]`, one per entry of `teileVon(pr)` in that order. Use the list where `teileVon(pr).length > 1`.
- `extra: { reasons?: PrintReason[]; note?: string; minutes?: number; endedAt?: string }`. `minutes` = how long it really printed (answer to `druckzeitFrage`).
- `enterPastPrint(n)`: `{ name, kind, printerId, projectId?, versionId?, parts: { spoolId?, grams }[], minutes, endedAt (ISO), result: 'erfolg'|'nacharbeit'|'fehldruck'|'abgebrochen', reasons?, note? }`. `parts` always, also for one spool.
- `correctPrint(id, a)`: `{ result?, parts?, minutes?, endedAt?, name?, kind?, printerId?, versionId?, reasons?, note? }`, missing = stays. `parts` is the WHOLE new list of `{ spoolId?, grams }`; the spool may change too. `minutes` alone keeps the end, `endedAt` alone keeps the duration.
- `switchSpool`: `from` is only needed with several spools; `to` undefined = "ohne Rolle"; `grams` = what the old spool gave, missing = the proposal.
- A spool weighed, or printer hours typed in, AFTER the print are statements and stay as they are at a correction, a removal and a print entered afterwards. Say it with `vorschauSaetze`.
- Station and milestones move by themselves inside the action, "Rückgängig" takes them back. There is nothing to offer or ask any more (`src/ui/fortschritt.ts` is gone).
- `removePrint` also takes its lines out of the diary and the milestones it alone had reached. It works for finished, cancelled, waiting and imported prints, not for a running one.
- "Aufgebraucht ablegen?" is still offered by the store after a booking.

### Refusals (`error`)
Die Dauer ist zu lang. Höchstens 30 Tage. /
Diesen Drucker gibt es nicht mehr. / Auf „X“ läuft schon ein Druck. / „X“ ist als aufgebraucht abgelegt. Wähle eine andere Rolle. / Der Start liegt in der Zukunft. /
Wann war der Druck fertig? / Das Ende liegt in der Zukunft. / Wie lange hat der Druck gedauert? / Der Druck läuft nicht mehr. / Wann hat der Druck begonnen? /
Wie lange dauert der Druck? / Welche Rolle hast du gewechselt? / Diese Rolle ist nicht im Druck. / Diese Rolle gibt es nicht mehr. / Diese Rolle ist schon eingelegt. /
Diesen Druck gibt es nicht mehr. / Dieser Druck ist noch nicht fertig. / Dieser Druck ist nie gestartet. / Der Druck läuft noch. Trag zuerst ein, wie er ausgegangen ist.
A reader gets the reader's sentence as `error`.
Whether a start is WISE (spool short, maintenance) is not refused: the reason is `druckplan()` / `useStartSperre()`, which know parts now.

## 3. Proposals for the fields (`lib/buchung`)
- `verbrauchTeile(pr, ausgang | null, now)` → `number[]` per part (planned, or the elapsed share for `fehldruck`/`abgebrochen`); `verbrauchVorschlag(…)` → the sum.
- `druckzeitFrage(pr, ausgang, now)` → `{ minuten, vergangen } | undefined`: a good result long before the time is up. Ask "Druckzeit 2 h übernehmen?"; yes → `extra.minutes = minuten`, no → leave it out.
- `rolleLeerSatz(used, spool, fmtGrams)` → sentence or undefined, per spool.
- `nochmal(pr, spools, printerIds)` → `Druckvorlage { name, kind, printerId?, versionId?, spoolId?, minutes, grams, parts?, hinweis? }`. **Show `hinweis`**: it says why the spool is another one, or that the old one does not hold enough. The colour never changes by itself.
- A failure entered afterwards is no template for grams and minutes (`ohnePlan`): `gutesVorbild` finds the last good one, else the fields stay empty.
- `wieZuletzt(projectId | undefined, prints, spools, printerIds)` → the same, or undefined. For a new print of a project ("wie zuletzt", with `undefined` the last print without one).
- `materialVonDruck(pr, spools)` → euros of the filament, all parts. `druckStunden(pr)` as before.
- `lib/druckbuchung`: `wechselVorschlag(pr, vonSpoolId, spools, now)` → `{ genutzt, rest }` grams for the sheet "Rolle gewechselt".

## 4. A finished print
- `ergebnisVon(pr)` → `'erfolg'|'nacharbeit'|'fehldruck'|'abgebrochen'`; `druckMinuten(pr)` → minutes (0 = nobody knows); grams per spool: `teileVon(pr).map((x) => x.used)`.
- Before saving: `vorschau(pr, korrigiert(pr, a), { spools, devices })`, for removing `vorschau(pr, undefined, { spools, devices })`, for a past print `vorschau(undefined, nachgetragen(n, 'x'), lager)`;
  then `vorschauSaetze(v, spools, devices, { grams: fmtGrams, dauer: (m) => fmtDuration(m) })` → `string[]` ("PLA Rot: 40 g zurück", "PLA Rot bleibt, wie sie ist: Der Rest wurde nach dem Druck neu eingetragen."). Empty = no spool and no hours move.
- A job of the Bambu cloud becomes an imported print only through `druckAusAuftrag` (`lib/unbekannterDruck`): end and time as the cloud names them (the time else end minus start), a result only where the cloud says one. Nothing is made up; a job without an end or a time is not taken over.
- `abgebucht(pr)`: did it take grams and hours? An imported print did not, until somebody ticks "Von der Rolle abziehen" (`correctPrint(id, { abziehen: true })`); until then the life of the spool shows it without counting it (`nichtAbgezogen`), the need of the project counts it (the thing is printed).
- **When grams left a spool** says `wegAm(pr, part)` (`druckteile`): the change of the spool, else the END of the print, never the moment of the booking. A rest weighed after that contains them already, also when the print is booked the morning after.
- A rest set WHILE the print runs does not contain it: the booking takes all its grams off that number. So the Bambu sync leaves the rest of a spool alone while a running print takes from it (`imDruck`, `lib/bambuRollen`).
- **What a print gave its printer** says `gutschrift(pr)`: with `takenAt` end minus start, for a print of the old version its estimate (its `finishedAt` is the moment of the booking). Never subtract `finishedAt − startedAt` by hand.
- `over` is a debt of the print that found the spool empty: grams that come back to the spool pay it first (`Buchung.andere` holds those prints; `setzeDruck` writes them).
- A step of the project falls back only if no other print stands for it (`zurueckNach` in `lib/buchung`).
- After every pull the reservations of all spools and the state of all printers are derived from the prints once more (`heal` in `lib/live`): two devices never have to agree on them by adding.

## 5. Reasons (`lib/druckgrund`)
`GRUENDE: { grund, wort }[]` in the order of the marks (Haftung, Ecken hoch, Fäden, Düse zu, Filament leer, anderes); several may be chosen: `pills pills--frei`.
`NOTIZ_HOECHSTENS` 300. **Read the note with `notizVon(pr)`, never `pr.notes`** (an imported print keeps the number of its cloud job there; the store keeps it when the note changes).
`grundWorte(pr)` "Haftung, Düse zu"; `grundSatz(pr)` with the note, '' if nothing. `lehren(prints, spools)` counts them per material (no page shows it yet).
With reasons given the store leaves no task "Ursache prüfen".

## 6. Input and words
- `lib/zahl`: `dauer(text)` → minutes or undefined; understands `3h24`, `3:24`, `204`, `3 h 24 min`, `1,5 h`, `3 24`, `3.24`, `½ h`, `3 h und 24 min`, `45s`; `1,5` alone is an hour and a half. A number without a unit is minutes and stands at the end; seconds alone are seconds (at least one minute), never minutes. More than `DAUER_HOECHSTENS` (30 days) is `zuLang(min)`: say it, never store it (the store refuses it, `normalizeState` cuts it). `dauerText(min)` → "3 h 24 min" (into the field on blur).
- `lib/format`: `wann(iso, now)` → "heute 14:05", "gestern 22:00", "am 28.12. um 22:00", '–'. For every moment that may not be today ("Start gestern 22:00").

## 7. Rules
- A print without a project is normal everywhere. Only `pr.imported === true` belongs into the inbox.
- `parts` in a draft: keep `{ spoolId?, grams }[]` (JSON).
- Tests that show all of it in use: `scripts/druckbuchung-test.mjs`, `scripts/druckteile-test.mjs`.
