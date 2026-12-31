import { useRef, useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { useBambu } from '../lib/bambu';
import { nachgetragen, vorschau, vorschauSaetze, type Ausgang } from '../lib/druckbuchung';
import { belegt, druckstart, feldzeit, formGrund, freieSpulen, knapp, offenerBedarf, vonFeldzeit, type Teilzeile, type Wann } from '../lib/druckform';
import { grundSatz } from '../lib/druckgrund';
import { mitTeilen } from '../lib/druckteile';
import { fmtDuration, fmtGrams, wann as zeitpunkt } from '../lib/format';
import { laeufe } from '../lib/tagwerk';
import { useNow } from '../lib/time';
import { availableGrams, liveProjects, useStore } from '../store';
import type { PrintJob, PrintReason, Spool } from '../types';
import { Ausgangswahl, Dauerfeld, Grundwahl } from '../ui/Druckfelder';
import { Field, Seg } from '../ui/Glass';
import { IPrinter } from '../ui/Icons';
import { Materialfalte } from '../ui/Materialrat';
import { Rollenteile } from '../ui/Rollenteile';
import { Sheet } from '../ui/Sheet';

const WEGE: { v: Wann; l: string; knopf: string }[] = [{ v: 'reihe', l: 'In die Reihe', knopf: 'In die Reihe legen' }, { v: 'jetzt', l: 'Gleich starten', knopf: 'Gleich starten' }, { v: 'fertig', l: 'War schon fertig', knopf: 'Druck eintragen' }];

/**
 * One form for every print a person enters: with or without a project, one spool or several, and at its end the one choice what
 * happens with it. It also changes a waiting print (`aendern`) and plans one again (`vorlage`). What it starts with is reckoned
 * in src/lib/druckform.ts, what the buttons do is the store's.
 */
export function NeuerDruckSheet({ projectId, printerId, vorlage, aendern, wann: zuerst, titel }: { titel?: string; projectId?: string; printerId?: string; vorlage?: string; aendern?: string; wann?: Wann }) {
  const w = useStore(useShallow((s) => ({ projects: s.projects, prints: s.prints, spools: s.spools, devices: s.devices, settings: s.settings })));
  const { closeSheet, openSheet, enqueuePrint, updatePrint, planAndStart, enterPastPrint } = useStore.getState();
  const now = Math.max(useNow('minute').getTime(), Date.now()), meldungen = useBambu().devices;
  const lager = { ...w, defaultPrinterId: w.settings.defaultPrinterId };
  const [d, setD] = useState(() => ({ ...druckstart(lager, { projectId, printerId, vorlage, aendern }), projectId: liveProjects(w.projects).some((x) => x.id === projectId && !x.archivedAt) ? projectId : undefined, ...(titel && !vorlage && !aendern ? { name: titel } : {}) }));
  // what the person set by hand stays when another project or printer brings other start values
  const selbst = useRef(new Set<string>(titel ? ['name'] : [])), setze = <K extends keyof typeof d>(k: K, v: (typeof d)[K]) => { selbst.current.add(k); setD((x) => ({ ...x, [k]: v })); };
  const [weg, setWeg] = useState<Wann>(zuerst ?? 'reihe'), [fehler, setFehler] = useState('');
  const [beginn, setBeginn] = useState<string | null>(null);   // "läuft schon seit": the text of its field, null while it starts now
  const [start] = useState(() => new Date().toISOString()), [ende, setEnde] = useState(() => feldzeit(start));
  const [ergebnis, setErgebnis] = useState<Ausgang | null>(null), [gruende, setGruende] = useState<PrintReason[]>([]), [notiz, setNotiz] = useState('');

  const drucker = w.devices.filter((x) => x.kind === 'drucker');
  if (!drucker.length) return (
    <Sheet title="Druck planen" icon={<IPrinter />} onClose={closeSheet} foot={<><button className="btn btn--primary" onClick={() => openSheet({ kind: 'geraetForm', deviceKind: 'drucker' })}>Drucker anlegen</button><button className="btn btn--ghost" onClick={closeSheet}>Später</button></>}>
      <p className="small">Für einen Druck brauchst du zuerst einen Drucker. Leg ihn mit Name und Modell an, danach kannst du planen und eintragen.</p>
    </Sheet>
  );

  const alt = aendern ? w.prints.find((x) => x.id === aendern && x.status === 'wartend') : undefined, von = vorlage ? w.prints.find((x) => x.id === vorlage) : undefined, damals = von ? grundSatz(von) : '';
  const p = w.projects.find((x) => x.id === d.projectId), projekte = liveProjects(w.projects).filter((x) => !x.archivedAt || x.id === d.projectId);
  const spools = freieSpulen(w.spools, alt), geraet = drucker.find((x) => x.id === d.printerId), fertig = !alt && weg === 'fertig', art: Wann = alt ? 'reihe' : weg;
  const lauf = laeufe(w, now, meldungen), bis = (pr: PrintJob) => { const l = lauf.find((x) => x.printId === pr.id); return !l ? undefined : l.ende !== undefined ? `bis ${zeitpunkt(new Date(l.ende).toISOString(), now).replace(/^heute /, '')}` : 'Ende offen'; };
  const dort = w.prints.find((x) => x.printerId === d.printerId && x.status === 'läuft'), stand = dort ? (bis(dort) ? `druckt ${bis(dort)}` : 'wartet auf ein Ergebnis') : geraet?.status === 'offline' ? 'offline' : geraet?.status === 'wartung' ? 'in Wartung' : 'ist frei';
  const besetzt = geraet ? belegt(geraet.id, w.prints, geraet.name, bis) : undefined;
  const bisIso = fertig ? vonFeldzeit(ende, start) : undefined;
  const grund = formGrund({ ...d, teile: d.teile, ende: bisIso, ergebnis }, art, w.spools, now, besetzt);
  const mangel = fertig ? [] : knapp(d.teile, spools);
  const hinweis = selbst.current.has('teile') ? undefined : d.hinweis;   // (it speaks of the proposed spool: gone with the first choice of one's own)
  const parts = d.teile.map((x) => ({ spoolId: x.spoolId, grams: x.grams ?? 0 }));
  const nachtrag = fertig && !grund && bisIso && d.minutes && ergebnis ? { name: d.name.trim(), kind: d.kind, printerId: d.printerId, projectId: d.projectId, versionId: d.versionId, parts, minutes: d.minutes, endedAt: bisIso, result: ergebnis, ...(ergebnis === 'erfolg' ? {} : { reasons: gruende, note: notiz.trim() || undefined }) } : undefined;
  const folgen = nachtrag ? vorschauSaetze(vorschau(undefined, nachgetragen(nachtrag, 'x'), { spools: w.spools, devices: w.devices, prints: w.prints }), w.spools, w.devices, { grams: fmtGrams, dauer: fmtDuration }) : [];

  /** Another project (or printer) brings its own proposals; what was set by hand stays. */
  const neuFuer = (o: { projectId?: string; printerId?: string }) => setD((x) => {
    const n = druckstart(lager, { projectId: o.projectId, printerId: o.printerId }), s = selbst.current;
    return { ...x, projectId: o.projectId, name: s.has('name') ? x.name : n.name, kind: s.has('kind') && o.projectId ? x.kind : n.kind, versionId: n.versionId, printerId: s.has('printerId') ? x.printerId : n.printerId, teile: s.has('teile') ? x.teile : n.teile, minutes: s.has('minutes') ? x.minutes : n.minutes, zuletzt: n.zuletzt && !(s.has('minutes') && s.has('teile')), hinweis: s.has('teile') ? x.hinweis : n.hinweis };
  });
  /** Another printer: without a project the proposed spool was the one that hangs on it, so it changes with it. */
  const zuDrucker = (id: string) => { const folgt = !von && !alt && !d.projectId && !selbst.current.has('teile'); selbst.current.add('printerId'); setD((x) => ({ ...x, printerId: id, ...(folgt ? { teile: druckstart(lager, { printerId: id }).teile } : {}) })); };
  const speichern = () => {
    if (grund || !d.minutes) return;
    const plan = { projectId: d.projectId, versionId: d.versionId, printerId: d.printerId, name: d.name.trim(), kind: d.kind, estimatedMinutes: d.minutes, ...mitTeilen(parts) };
    if (alt) { updatePrint(alt.id, plan); closeSheet(); return; }
    if (art === 'reihe') { enqueuePrint(plan); closeSheet(); return; }
    const a = art === 'jetzt' ? planAndStart(plan, beginn === null ? undefined : vonFeldzeit(beginn)) : nachtrag ? enterPastPrint(nachtrag) : { ok: false };
    if (a.ok) closeSheet(); else setFehler(a.error ?? 'Das hat nicht geklappt.');
  };
  const unter = (x: Teilzeile, sp?: Spool) => { const s = spools.find((y) => y.id === sp?.id); return !s ? (x.ohne ? 'nichts wird abgezogen' : undefined) : s.emptiedAt ? 'aufgebraucht, wähle eine andere' : `${fmtGrams(fertig ? s.remainingGrams : availableGrams(s))} ${fertig ? 'auf der Rolle' : 'frei'}`; };
  return (
    <Sheet title={alt ? 'Druck ändern' : fertig ? 'Druck nachtragen' : von ? 'Nochmal drucken' : 'Druck planen'} icon={<IPrinter />} onClose={closeSheet}
      foot={<><button className="btn btn--primary" disabled={!!grund} onClick={speichern}>{alt ? 'Speichern' : WEGE.find((x) => x.v === art)?.knopf}</button><button className="btn btn--ghost" onClick={closeSheet}>Abbrechen</button>{grund || fehler ? <span className="xs muted grund" role="status">{grund || fehler}</span> : null}</>}>
      {damals ? <p className="small druck-damals">Beim letzten Mal: {damals}</p> : null}
      {alt ? (p ? <p className="small muted">Projekt: {p.name}</p> : null) : <Field label="Wofür?"><select className="select" value={d.projectId ?? ''} onChange={(e) => { const id = e.target.value || undefined; if (von) setD((x) => ({ ...x, projectId: id, versionId: undefined })); else neuFuer({ projectId: id, printerId }); }}>
        <option value="">ohne Projekt</option>{projekte.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></Field>}
      <Field label="Was druckst du?"><input className="input" value={d.name} maxLength={80} placeholder="z. B. Haken für die Küche" onChange={(e) => setze('name', e.target.value)} /></Field>
      {p ? <div className="druck-art"><Field label="Art"><Seg value={d.kind} options={[{ v: 'test', l: 'Testdruck' }, { v: 'final', l: 'Finaldruck' }]} onChange={(v) => setze('kind', v)} /></Field>
        {p.versions.length ? <Field label="Version"><select className="select" value={d.versionId ?? ''} onChange={(e) => setze('versionId', e.target.value || undefined)}><option value="">keine</option>{p.versions.map((v) => <option key={v.id} value={v.id}>{v.label} ({v.status})</option>)}</select></Field> : null}</div> : null}
      <Field label={d.teile.length > 1 ? 'Rollen' : 'Rolle'}>
        {hinweis ? <p className="small druck-hinweis">{hinweis}</p> : null}
        <Rollenteile teile={d.teile} onTeile={(t) => setze('teile', t)} printerId={d.printerId} spools={spools} unter={unter} warnt={(sp) => !!sp.emptiedAt || mangel.some((m) => m.spool.id === sp.id)} neu={() => offenerBedarf(d.projectId, w, d.teile)} mehrText="weitere Farbe" />
        {mangel.filter((m) => m.ersatz || !hinweis?.includes(m.spool.label)).map((m) => <p key={m.spool.id} className="small druck-hinweis">{m.spool.label} hat {fmtGrams(m.frei)} frei, gebraucht werden {fmtGrams(m.braucht)}.{m.ersatz ? <> <button type="button" className="link" onClick={() => setze('teile', d.teile.map((x) => (x.spoolId === m.spool.id ? { ...x, spoolId: m.ersatz?.id } : x)))}>„{m.ersatz.label}“ nehmen</button></> : null}</p>)}
        {p ? <Materialfalte projekt={p} material={w.spools.find((x) => x.id === d.teile[0]?.spoolId)?.material} onRolle={(id) => setze('teile', d.teile.map((x, i) => (i ? x : { ...x, spoolId: id, ohne: undefined })))} /> : null}
      </Field>
      <div className="grid2">
        <Dauerfeld value={d.minutes} onChange={(n) => setze('minutes', n)} unter={d.zuletzt && !selbst.current.has('minutes') ? 'wie zuletzt' : undefined} />
        <Field label="Drucker"><select className="select" value={d.printerId} onChange={(e) => zuDrucker(e.target.value)}>{drucker.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select>
          {fertig ? null : <span className="xs muted">{stand}</span>}</Field>
      </div>
      {alt ? null : <>
        <Field label="Und dann?"><div className="seg druck-weg">{WEGE.map((x) => <button key={x.v} type="button" aria-pressed={weg === x.v} className={weg === x.v ? 'on' : ''} onClick={() => { setWeg(x.v); setFehler(''); }}>{x.l}</button>)}</div></Field>
        {art === 'jetzt' && !besetzt ? beginn === null ? <p className="small muted">Der Druck läuft ab jetzt. <button type="button" className="link" onClick={() => setBeginn(feldzeit(Date.now()))}>Er läuft schon länger</button></p>
          : <Field label="Gestartet"><input className="input" type="datetime-local" value={beginn} max={feldzeit(now)} onChange={(e) => { setBeginn(e.target.value); setFehler(''); }} /></Field> : null}
        {art === 'reihe' ? <p className="small muted">Das Filament wird vorgemerkt. Abgezogen wird erst, wenn du das Ergebnis buchst.</p> : null}
        {fertig ? <>
          <Field label="Fertig war er"><input className="input" type="datetime-local" value={ende} max={feldzeit(now)} onChange={(e) => setEnde(e.target.value)} /></Field>
          <Ausgangswahl wahl={ergebnis} onWahl={setErgebnis} /><Grundwahl wahl={ergebnis} gruende={gruende} onGruende={setGruende} notiz={notiz} onNotiz={setNotiz} />
          {folgen.length ? <p className="small muted druck-folgen" role="status">{folgen.map((x) => <span key={x}>{x}</span>)}</p> : null}
        </> : null}
      </>}
    </Sheet>
  );
}
