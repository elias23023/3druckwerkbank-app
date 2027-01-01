import { Fragment, useLayoutEffect, useRef, useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { useBambu } from '../lib/bambu';
import { druckEnde, druckerVon, druckKwh, druckMaterialEur, druckzeitFrage, hatPreis, rolleLeerSatz, verbrauchTeile } from '../lib/buchung';
import { abgebucht, druckMinuten, ergebnisVon, korrigiert, vorschau, vorschauSaetze, wechselVorschlag, type Ausgang } from '../lib/druckbuchung';
import { feldzeit, teileGrund, teilzeile, vonFeldzeit, type Teilzeile } from '../lib/druckform';
import { grundSatz, notizVon } from '../lib/druckgrund';
import { druckplan, rolleWaehlen, startknopf } from '../lib/druckplan';
import { jetzigeTeile, teileVon } from '../lib/druckteile';
import { fmtDuration, fmtEur, fmtGrams, fmtNum, wann } from '../lib/format';
import { druckzeilen, laeufe, laufWort } from '../lib/tagwerk';
import { useNow } from '../lib/time';
import { zuLang } from '../lib/zahl';
import { navigate } from '../router';
import { useStore } from '../store';
import type { PrintJob, PrintReason } from '../types';
import { Ausgangswahl, AUSGANG_WORT, Dauerfeld, Grundwahl } from '../ui/Druckfelder';
import { starteDruck } from '../ui/druckStarten';
import { Field } from '../ui/Glass';
import { IPrinter } from '../ui/Icons';
import { Druckuhr } from '../ui/Messing';
import { Rollenbild, Rollenkacheln, Rollenteile, teilName } from '../ui/Rollenteile';
import { Sheet } from '../ui/Sheet';
import { Zahlfeld } from '../ui/Zahlfeld';
import { Eingangstaten } from './EingangBogen';

/** lesen: what the print is. buchen: how it came out. wechsel: another spool while it runs. start: when it began, how long it takes. aendern: a booking said right. */
type Modus = 'lesen' | 'buchen' | 'wechsel' | 'start' | 'aendern';
interface Felder { wahl: Ausgang | null; /** the moment the grams were proposed for: they must not tick on under the hand */ am: number; /** undefined: the proposal stands */ teile?: Teilzeile[]; gruende: PrintReason[]; notiz: string; /** the print really was that short (druckzeitFrage) */ kurz: boolean; minuten?: number; start: string; ende: string; name: string; printerId: string; von?: string; zu?: string; /** typed over the proposal (`gramm` is undefined while the field is empty) */ eigen?: boolean; gramm?: number; /** a print from outside: take it off the spools after all */ abziehen?: boolean }
const felder = (p: PrintJob, wahl: Ausgang | null = null): Felder => ({ wahl, am: Date.now(), gruende: p.reasons ?? [], notiz: notizVon(p), kurz: false, start: feldzeit(p.startedAt), ende: feldzeit(p.finishedAt), name: p.name, printerId: p.printerId });

/** The sheet of one print, whatever became of it: first what it is now, then the one thing that can be done with it. */
export function DruckSheet({ printId, wahl }: { printId: string; wahl?: 'abgebrochen' }) {
  const p = useStore((s) => s.prints.find((x) => x.id === printId));
  return p ? <Druckbogen p={p} zuerst={p.status === 'läuft' ? wahl : undefined} /> : null;   // (a print that is gone never gets here: the host says so, src/lib/bogenfort.ts)
}

function Druckbogen({ p, zuerst }: { p: PrintJob; zuerst?: 'abgebrochen' }) {
  const w = useStore(useShallow((s) => ({ projects: s.projects, prints: s.prints, spools: s.spools, devices: s.devices, settings: s.settings, tasks: s.tasks }))), a = useStore.getState(), { closeSheet, openSheet } = a;
  const now = Math.max(useNow(10_000).getTime(), Date.now()), meldungen = useBambu().devices;
  const [gewaehlt, setModus] = useState<Modus>(zuerst ? 'buchen' : 'lesen'), [f, setF] = useState(() => felder(p, zuerst ?? null)), [stand, setStand] = useState(0), [fehler, setFehler] = useState('');
  const setze = (x: Partial<Felder>) => { setFehler(''); setF((y) => ({ ...y, ...x })); };
  const geh = (m: Modus, x: Partial<Felder> = {}) => { setF({ ...felder(p), ...x }); setFehler(''); setModus(m); setStand((n) => n + 1); wahlfokus.current = m === 'buchen'; };
  // ("Vorzeitig beenden …" turns into a locked "Ergebnis buchen" under the finger: the focus goes to the first answer, not to the page behind)
  const wahlfokus = useRef(false); useLayoutEffect(() => { if (wahlfokus.current) { wahlfokus.current = false; document.querySelector<HTMLElement>('.sheet .ergebniswahl button')?.focus({ preventScroll: true }); } });
  const fertig = (r: { ok: boolean; error?: string }) => { if (r.ok) geh('lesen'); else setFehler(r.error ?? 'Das hat nicht geklappt.'); };

  const laeuft = p.status === 'läuft', wartet = p.status === 'wartend' || p.status === 'geplant', vorbei = !laeuft && !wartet, nieGestartet = p.status === 'abgebrochen' && !p.startedAt;
  // While it runs: the numbers of every other row of this print (druckzeilen). What the printer reports counts before the estimate, also when the estimated time is over.
  const zeile = laeuft ? druckzeilen(w, now, meldungen).find((x) => x.print?.id === p.id) : undefined, lauf = laeufe(w, now, meldungen).find((l) => l.printId === p.id), nurZeit = laeufe(w, now).find((l) => l.printId === p.id);
  const vomDrucker = !!lauf && (lauf.zustand !== 'druckt' || lauf.anteil !== nurZeit?.anteil || lauf.restMin !== nurZeit?.restMin);
  // the time is up: the four results stand open. Someone else booked it meanwhile: every form of a running print closes by itself
  const modus: Modus = laeuft ? (gewaehlt === 'aendern' ? 'lesen' : gewaehlt === 'lesen' && !lauf ? 'buchen' : gewaehlt) : gewaehlt === 'aendern' && vorbei ? 'aendern' : 'lesen';
  // the start follows the plan of the print world (src/lib/druckplan.ts): what is locked there is locked here, with the same reason
  const platz = p.status === 'wartend' ? druckplan({ ...w, laeufe: laeufe(w, now, meldungen) }, now).queue.find((x) => x.job.id === p.id) : undefined, sperre = !wartet || platz?.ready ? undefined : platz?.reason ?? 'Noch nicht an der Reihe';

  const projekt = w.projects.find((x) => x.id === p.projectId), offen = !projekt || (!projekt.archivedAt && !projekt.deletedAt), dev = w.devices.find((x) => x.id === p.printerId), auf = dev ? `auf ${dev.name}` : 'auf einem gelöschten Drucker', drucker = w.devices.filter((x) => x.kind === 'drucker');
  const parts = teileVon(p), spool = (id?: string) => w.spools.find((s) => s.id === id), minuten = vorbei ? druckMinuten(p) : p.estimatedMinutes, eingang = !!p.imported && !p.projectId;

  // ---- booking ----
  // (a print without planned grams, as a printer reports one: nobody knows them, so the field stays empty and asks; „0 g“ would be a claim)
  const mitGramm = p.gramsPlanned > 0, plan = verbrauchTeile(p, f.wahl, f.am), teile = f.teile ?? parts.map((x, i) => teilzeile(x, modus === 'aendern' ? x.used ?? 0 : mitGramm || modus !== 'buchen' ? plan[i] : undefined));
  const frage = laeuft ? druckzeitFrage(p, f.wahl, f.am) : undefined, ohneTeil = teileGrund(teile, w.spools, true);
  const buche = () => {
    if (!f.wahl || ohneTeil) return;
    const used = teile.map((x) => ({ spoolId: x.spoolId, grams: x.grams ?? 0 })), extra = { ...(f.wahl === 'erfolg' ? {} : { reasons: f.gruende, note: f.notiz.trim() || undefined }), ...(frage && !f.kurz ? { minutes: frage.minuten } : {}) };
    if (f.wahl === 'abgebrochen') a.cancelPrint(p.id, used, extra); else a.finishPrint(p.id, f.wahl, used, extra);
    closeSheet();
  };
  const leer = f.wahl && modus === 'buchen' ? teile.map((x) => rolleLeerSatz(x.grams ?? 0, spool(x.spoolId), fmtGrams)).find(Boolean) : undefined;
  // (booked the morning after, and the spool was weighed in between: the grams go into the print, not off the rest once more)
  const gewogen = f.wahl && modus === 'buchen' ? teile.map((x) => spool(x.spoolId)).find((sp) => sp?.weighedAt && sp.weighedAt > druckEnde(p, f.am).finishedAt) : undefined;
  const folge = gewogen ? `${gewogen.label} bleibt, wie sie ist: Der Rest wurde nach dem Druck neu eingetragen.` : leer ?? (mitGramm && (f.wahl === 'abgebrochen' || f.wahl === 'fehldruck') ? 'Die Menge ist nach der bisherigen Druckzeit geschätzt.' : '');

  // ---- a correction ----
  const angaben = modus === 'aendern' ? { result: f.wahl ?? undefined, parts: teile.map((x) => ({ spoolId: x.spoolId, grams: x.grams ?? 0 })), ...(f.minuten === undefined || f.minuten === minuten ? {} : { minutes: f.minuten }), ...(vonFeldzeit(f.ende, p.finishedAt) === p.finishedAt ? {} : { endedAt: vonFeldzeit(f.ende) }), name: f.name, printerId: f.printerId, ...(f.abziehen ? { abziehen: true } : {}), ...(f.wahl === 'erfolg' ? {} : { reasons: f.gruende }), note: f.notiz.trim() } : undefined;
  const aenderGrund = !angaben ? '' : !f.name.trim() ? 'Bezeichnung fehlt' : ohneTeil || (f.minuten === undefined && minuten ? 'Dauer fehlt' : zuLang(f.minuten) ? 'Dauer zu lang' : !vonFeldzeit(f.ende, p.finishedAt) ? 'Wann war er fertig?' : Date.parse(vonFeldzeit(f.ende, p.finishedAt) as string) > now + 60_000 ? 'Das Ende liegt in der Zukunft' : '');
  const folgen = angaben && !aenderGrund && (abgebucht(p) || f.abziehen) ? vorschauSaetze(vorschau(p, korrigiert(p, angaben), w), w.spools, w.devices, { grams: fmtGrams, dauer: fmtDuration }) : [];

  // ---- another spool ----
  const jetzt = jetzigeTeile(p), alt = jetzt.length === 1 ? jetzt[0] : jetzt.find((x) => x.spoolId === f.von), vorschlag = modus === 'wechsel' && alt ? wechselVorschlag(p, alt.spoolId, w.spools, f.am) : undefined, genutzt = f.eigen ? f.gramm : vorschlag?.genutzt;
  const wechselGrund = !alt ? 'Welche Rolle ist raus?' : genutzt === undefined || genutzt < 0 ? 'Gramm fehlen' : !f.zu ? 'Neue Rolle wählen' : '';

  const beginn = vonFeldzeit(f.start, p.startedAt), startGrund = !beginn ? 'Wann hat er begonnen?' : Date.parse(beginn) > now + 60_000 ? 'Der Start liegt in der Zukunft' : f.minuten === undefined ? 'Dauer fehlt' : zuLang(f.minuten) ? 'Dauer zu lang' : '';
  const nochmal = vorbei && offen && !eingang, misslungen = vorbei && (ergebnisVon(p) === 'fehldruck' || ergebnisVon(p) === 'abgebrochen');
  const zurueck = <button className="btn btn--ghost" onClick={() => geh('lesen')}>Zurück</button>, schliessen = <button className="btn btn--ghost" onClick={closeSheet}>Schließen</button>, grund = (t: string) => (t ? <span className="xs muted grund" role="status">{t}</span> : null);

  const fuss = modus === 'buchen' ? <><button className={`btn ${f.wahl === 'abgebrochen' ? 'btn--danger' : 'btn--primary'}`} disabled={!f.wahl || !!ohneTeil} onClick={buche}>{f.wahl === 'abgebrochen' ? 'Abbruch buchen' : f.wahl ? `${AUSGANG_WORT[f.wahl]} buchen` : 'Ergebnis buchen'}</button>{lauf ? zurueck : schliessen}{grund(!f.wahl ? 'Ergebnis wählen' : ohneTeil)}</>
    : modus === 'aendern' ? <><button className="btn btn--primary" disabled={!!aenderGrund} onClick={() => angaben && fertig(a.correctPrint(p.id, angaben))}>Speichern</button>{zurueck}{grund(aenderGrund || fehler)}</>
    : modus === 'wechsel' ? <><button className="btn btn--primary" disabled={!!wechselGrund} onClick={() => fertig(a.switchSpool(p.id, { from: alt?.spoolId, to: f.zu, grams: genutzt }))}>Wechsel eintragen</button>{zurueck}{grund(wechselGrund || fehler)}</>
    : modus === 'start' ? <><button className="btn btn--primary" disabled={!!startGrund} onClick={() => fertig(a.correctStart(p.id, { startedAt: beginn, minutes: f.minuten }))}>Speichern</button>{zurueck}{grund(startGrund || fehler)}</>
    : laeuft ? <><button className="btn" onClick={() => geh('buchen')}>Vorzeitig beenden …</button>{schliessen}</>
    : wartet ? <>
      {/* (another spool solves it: that is the one step here, not a locked start) */}
      {offen && rolleWaehlen(sperre) ? <button className="btn btn--primary" onClick={() => openSheet({ kind: 'neuerDruck', projectId: p.projectId, aendern: p.id })}>Andere Rolle wählen</button> : <>
        {dev && p.status === 'wartend' ? <button className={`btn${platz?.reason ? '' : ' btn--primary'}`} disabled={!!sperre} onClick={() => { if (starteDruck(p.id, true)) closeSheet(); }}>{platz ? startknopf(platz).text : 'Start eintragen'}</button> : null}
        {offen && p.status === 'wartend' ? <button className="btn" onClick={() => openSheet({ kind: 'neuerDruck', projectId: p.projectId, aendern: p.id })}>Ändern</button> : null}</>}
      {schliessen}{grund(sperre ?? platz?.reason ?? '')}</>
    : <>{nochmal ? <button className={`btn${misslungen ? ' btn--primary' : ''}`} onClick={() => openSheet({ kind: 'neuerDruck', projectId: p.projectId, vorlage: p.id })}>Nochmal drucken</button> : null}{schliessen}</>;

  // ---- the head: what the print is right now, with the brass dial ----
  const aus = vorbei ? ergebnisVon(p) : undefined;
  const gross = laeuft ? (lauf ? laufWort(lauf) : 'Zeit ist um') : wartet ? (sperre ? 'In der Reihe' : 'Kann starten') : nieGestartet ? 'Nicht gedruckt' : p.result || p.status !== 'fertig' ? AUSGANG_WORT[aus as Ausgang] : 'Fertig';
  const ende = lauf?.ende !== undefined ? new Date(lauf.ende).toISOString() : laeuft && p.startedAt ? new Date(Date.parse(p.startedAt) + p.estimatedMinutes * 60_000).toISOString() : p.finishedAt;
  const satz = laeuft ? (lauf ? (lauf.ende === undefined ? 'Das Ende steht noch nicht fest.' : `fertig ${wann(ende, now)}`) : `fertig etwa ${wann(ende, now)}`) : wartet ? (platz?.window && !platz.ready ? `frühestens ${wann(new Date(platz.window.start).toISOString(), now)}` : `dauert ${fmtDuration(p.estimatedMinutes)}`) : `${nieGestartet ? 'aus der Reihe genommen ' : ''}${wann(p.finishedAt, now)}`;
  const uhr = laeuft ? { pct: zeile?.pct ?? 100, ton: lauf ? 'lauf' as const : 'faellig' as const } : wartet ? { pct: 0, ton: 'ruhe' as const, wort: 'wartet' } : aus === 'erfolg' || aus === 'nacharbeit' ? { pct: 100, ton: aus === 'erfolg' ? 'fertig' as const : 'faellig' as const, wort: 'fertig' } : { pct: 0, ton: 'ruhe' as const, wort: aus === 'fehldruck' ? 'misslungen' : 'Abbruch' };
  const klein = !(modus === 'lesen' || (modus === 'buchen' && !lauf));   // (a form about the print: the dial steps back)

  const kwh = druckKwh(minuten / 60, druckerVon(p, w.devices), w.settings), eur = parts.reduce((n, x) => n + druckMaterialEur(vorbei ? x.used ?? 0 : x.grams, x, spool(x.spoolId)), 0), preis = (vorbei || mitGramm) && parts.some((x) => hatPreis(x, spool(x.spoolId))), teuer = vorbei || mitGramm ? parts.map((x) => spool(x.spoolId)).find((sp) => sp && !hatPreis({}, sp)) : undefined, ungebucht = vorbei && p.imported !== undefined && !abgebucht(p), warum = vorbei && !/^Vom Drucker importiert/.test(notizVon(p)) ? grundSatz(p) : '';   // (the note of the example's import: no reason, and untrue once the print has its project)
  const bisher = laeuft ? verbrauchTeile(p, 'abgebrochen', now) : [], zeigen = vorbei ? parts.filter((x, i) => i === 0 || x.used) : parts;
  return (
    <Sheet title={p.name} icon={<IPrinter />} onClose={closeSheet} sofort={modus === 'lesen'} stand={stand} foot={<Fragment key={modus}>{fuss}</Fragment>}>
      <div className={`druckkopf${klein ? ' druckkopf--klein' : ''}`}>
        <span className="druckkopf__uhr"><Druckuhr {...uhr} label={laeuft && lauf ? `${Math.round(uhr.pct)} Prozent gedruckt` : undefined} /></span>
        <div className="druckkopf__text">
          <b>{gross}</b><span>{satz}</span>
          <span className="muted">{laeuft ? `Start ${wann(p.startedAt, now)} ${auf}` : nieGestartet || wartet ? `${auf[0].toUpperCase()}${auf.slice(1)}` : `${minuten ? `${fmtDuration(minuten)} ` : ''}${auf}`}</span>
          {lauf && modus === 'lesen' ? <span className="xs muted">{vomDrucker ? 'So meldet es der Drucker.' : 'Geschätzt aus der Druckzeit.'} <button type="button" className="link" onClick={() => geh('start', { minuten: p.estimatedMinutes })}>Start oder Dauer ändern</button></span> : null}
          {warum && modus === 'lesen' ? <span className="druckkopf__grund">{warum}</span> : null}
        </div>
      </div>

      {eingang && modus === 'lesen' ? <Field label={p.ignored ? 'Ignoriert' : 'Wohin gehört er?'} className="druck-eingang"><p className="small muted">{abgebucht(p) ? 'Der Druck gehört noch zu keinem Projekt.' : 'Der Druck kam von außen. Von deinen Rollen wurde nichts abgezogen.'}</p><Eingangstaten p={p} /></Field> : null}

      {modus === 'buchen' ? <>
        <Ausgangswahl wahl={f.wahl} onWahl={(r) => setze({ wahl: r, am: Date.now() })} label="Wie ist er geworden?" />
        <Grundwahl wahl={f.wahl} gruende={f.gruende} onGruende={(g) => setze({ gruende: g })} notiz={f.notiz} onNotiz={(t) => setze({ notiz: t })} />
        {frage ? <Field label="Wie lange hat er gedruckt?"><div className="seg druck-weg"><button type="button" aria-pressed={!f.kurz} className={f.kurz ? '' : 'on'} onClick={() => setze({ kurz: false })}>{fmtDuration(frage.minuten)} wie geplant</button><button type="button" aria-pressed={f.kurz} className={f.kurz ? 'on' : ''} onClick={() => setze({ kurz: true })}>{frage.vergangen < 1 ? 'keine Minute' : `nur ${fmtDuration(frage.vergangen)}`}</button></div></Field> : null}
        <Field label="Verbraucht"><Rollenteile teile={teile} onTeile={(t) => setze({ teile: t })} printerId={p.printerId} spools={w.spools} fest={parts.length} mehrText="noch eine Rolle"
          unter={(_, sp, i) => [i < parts.length && parts[i].grams > 0 ? `geplant ${fmtGrams(parts[i].grams)}` : '', sp ? `${fmtGrams(sp.remainingGrams)} auf der Rolle` : ''].filter(Boolean).join(' · ')} /></Field>
        {folge ? <p className="small muted" role="status">{folge}</p> : null}
      </> : null}

      {modus === 'aendern' ? <>
        <Ausgangswahl wahl={f.wahl} onWahl={(r) => setze({ wahl: r })} />
        <Grundwahl wahl={f.wahl} gruende={f.gruende} onGruende={(g) => setze({ gruende: g })} notiz={f.notiz} onNotiz={(t) => setze({ notiz: t })} />
        <Field label="Verbraucht"><Rollenteile teile={teile} onTeile={(t) => setze({ teile: t })} printerId={f.printerId} spools={w.spools} mehrText="noch eine Rolle" unter={(_, sp) => (sp ? `${fmtGrams(sp.remainingGrams)} auf der Rolle` : undefined)} /></Field>
        <div className="grid2 dauer-ende"><Dauerfeld value={f.minuten} leer={minuten ? undefined : '0 min'} onChange={(n) => setze({ minuten: n })} /><Field label="Fertig war er"><input className="input" type="datetime-local" value={f.ende} max={feldzeit(now)} onChange={(e) => setze({ ende: e.target.value })} /></Field></div>
        <Field label="Bezeichnung"><input className="input" value={f.name} maxLength={80} onChange={(e) => setze({ name: e.target.value })} /></Field>
        {drucker.length > 1 || !dev ? <Field label="Drucker"><select className="select" value={f.printerId} onChange={(e) => setze({ printerId: e.target.value })}>{dev ? null : <option value={p.printerId}>gelöschter Drucker</option>}{drucker.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></Field> : null}
        {abgebucht(p) ? null : <label className="row small" style={{ cursor: 'pointer' }}><input type="checkbox" checked={!!f.abziehen} onChange={(e) => setze({ abziehen: e.target.checked || undefined })} /> Von der Rolle abziehen</label>}
        <p className="small muted druck-folgen" role="status">{folgen.length ? folgen.map((x) => <span key={x}>{x}</span>) : <span>{abgebucht(p) || f.abziehen ? 'An Rollen und Stunden ändert sich nichts.' : 'Der Druck kam von außen. Von deinen Rollen wird nichts abgezogen.'}</span>}</p>
      </> : null}

      {modus === 'wechsel' ? <>
        {jetzt.length > 1 ? <Field label="Welche Rolle ist raus?"><div className="fachwahl__kacheln">{jetzt.filter((x) => x.spoolId).map((x) => <button key={x.spoolId} type="button" className="fachkachel" aria-pressed={f.von === x.spoolId} onClick={() => setze({ von: x.spoolId, eigen: false, zu: f.zu === x.spoolId ? undefined : f.zu })}><Rollenbild spool={spool(x.spoolId)} /><b>{teilName(x, w.spools)}</b></button>)}</div></Field> : null}
        {alt ? <Field label="So viel kam von der alten Rolle"><div className="druckrolle"><div className="druckrolle__zeile"><span className="druckrolle__rolle"><Rollenbild spool={spool(alt.spoolId)} colorHex={alt.colorHex} ohne={!alt.spoolId} /><span className="druckrolle__text"><b>{teilName(alt, w.spools)}</b><span>geplant {fmtGrams(alt.grams)}</span></span></span><span className="druckrolle__menge"><Zahlfeld key={alt.spoolId ?? ''} min={0} inputMode="decimal" aria-label="Gramm von der alten Rolle" value={genutzt} onChange={(n) => setze({ gramm: n, eigen: true })} /><span aria-hidden="true">g</span></span></div></div></Field> : null}
        <Field label="Welche Rolle ist jetzt drin?"><Rollenkacheln printerId={p.printerId} gewaehlt={f.zu} nicht={alt?.spoolId ? [alt.spoolId] : undefined} onWahl={(id) => setze({ zu: id })} /></Field>
        {alt && genutzt !== undefined && genutzt >= 0 ? <p className="small muted" role="status">Von der neuen Rolle kommen noch {fmtGrams(Math.max(0, alt.grams - genutzt))}.</p> : null}
      </> : null}

      {modus === 'start' ? <>
        <Field label="Gestartet"><input className="input" type="datetime-local" value={f.start} max={feldzeit(now)} onChange={(e) => setze({ start: e.target.value })} /></Field>
        <Dauerfeld value={f.minuten} onChange={(n) => setze({ minuten: n })} />
        {beginn && f.minuten ? <p className="small muted" role="status">Dann ist er {wann(new Date(Date.parse(beginn) + f.minuten * 60_000).toISOString(), now)} fertig.</p> : null}
      </> : null}

      {modus === 'lesen' ? <>
        <Field label={zeigen.length > 1 ? 'Rollen' : 'Rolle'}><div className="druckrollen">
          {zeigen.map((x, i) => { const sp = spool(x.spoolId), menge = vorbei ? fmtGrams(x.used ?? 0) : laeuft && !mitGramm ? 'Gramm unbekannt' : laeuft && !x.until ? `etwa ${fmtNum(bisher[parts.indexOf(x)] ?? 0)} von ${fmtGrams(x.grams)}` : fmtGrams(x.grams), inhalt = <><Rollenbild spool={sp} colorHex={x.colorHex} ohne={!x.spoolId && !x.material} /><span className="druckrolle__text"><b>{teilName(x, w.spools)}</b><span>{menge}{x.until ? ', dann gewechselt' : ungebucht && sp ? ', nicht abgezogen' : ''}</span></span></>;
            return <div key={i} className="druckrolle">{sp ? <button type="button" className="druckrolle__rolle druckrolle__rolle--wahl" data-lesen="frei" onClick={() => openSheet({ kind: 'spule', spoolId: sp.id })} aria-label={`${sp.label} öffnen`}>{inhalt}</button> : <span className="druckrolle__rolle">{inhalt}</span>}</div>; })}
          {laeuft ? <div className="row druckrollen__fuss"><button type="button" className="btn btn--sm tippziel" onClick={() => geh('wechsel')}>Rolle gewechselt</button></div> : null}
        </div></Field>
        <dl className="druckliste">
          {projekt ? <><dt>Projekt</dt><dd><button type="button" className="link" data-lesen="frei" onClick={() => { closeSheet(); navigate({ world: 'projekte', projectId: projekt.id }); }}>{projekt.name}</button>{[projekt.versions.find((v) => v.id === p.versionId)?.label, p.kind === 'test' ? 'Testdruck' : 'Finaldruck'].filter(Boolean).map((x) => ` · ${x}`)}</dd></> : null}
          {nieGestartet ? null : <><dt>Kosten</dt><dd>{[preis ? `${fmtEur(eur)} Material` : '', `${fmtEur(kwh * w.settings.pricePerKwh)} Strom`].filter(Boolean).join(' · ')} <span className="muted">geschätzt</span>{teuer ? <> · <button type="button" className="link" data-lesen="frei" onClick={() => openSheet({ kind: 'spule', spoolId: teuer.id })}>Preis der Rolle fehlt</button></> : null}</dd></>}
          {!vorbei && notizVon(p) ? <><dt>Notiz</dt><dd>{notizVon(p)}</dd></> : null}
                  </dl>
        {laeuft ? null : <div className="row druck-taten">
          {vorbei && !nieGestartet ? <button type="button" className="btn btn--sm tippziel" onClick={() => geh('aendern', { wahl: ergebnisVon(p), minuten: druckMinuten(p) || undefined })}>Buchung ändern</button> : null}
          <button type="button" className="btn btn--sm btn--ghost btn--danger tippziel" onClick={() => { if (wartet) { a.cancelPrint(p.id); closeSheet(); } else { const r = a.removePrint(p.id); if (r.ok) closeSheet(); else setFehler(r.error ?? ''); } }}>{wartet ? 'Aus der Reihe nehmen' : 'Druck entfernen'}</button>
          {fehler ? <span className="xs muted" role="status">{fehler}</span> : null}
        </div>}
      </> : null}
    </Sheet>
  );
}
