/**
 * "Sicherung" in the settings ("Daten & Konto"): everything of the workshop as one ZIP for its owner (server/sicherung.js), the plain
 * JSON file for everyone, and the way back from either. A chosen file is only looked at first; what it holds stands against what is
 * here, and nothing changes before a button of that question. Pictures and files of a ZIP that the open workshop does not hold are
 * stored again before the entries go in (src/lib/sicherung.ts reads the archive piece by piece, src/lib/dateienZurueck.ts stores them
 * and goes on where an earlier attempt stopped).
 */
import { useEffect, useRef, useState } from 'react';
import { useStore } from '../store';
import { bringeDateien, merk, raeumeAuf, verwendet } from '../lib/dateienZurueck';
import { aktuelleWerkstatt, entferneDatei, ladeSicherungStand, legeDateiAb, starteSicherung, useAuth, useAuthUser as konto, useSyncState, vorhandeneDateien, type SicherungStand } from '../lib/cloud';
import { isDemo, storageName } from '../lib/workspace';
import { einlesenPasst, GRENZE } from '../lib/speicher';
import { mb, schluessel } from './speicherlage';
import { fmtDate, fmtNum, kurzTag, mehr } from '../lib/format';
import { gebrauchteDateien, genannteDateien, inhalt, inhaltSatz, leer, mitNeuenAdressen, oeffneSicherung, sicherungFehler, sicherungStand, warnung, type Inhalt, type Sicherungsdatei } from '../lib/sicherung';
import { offeneWerkstatt, useWerkstaetten } from './Bereich';
import { IArchive, IDownload, IUpload } from './Icons';

const tagKurz = (iso: string) => kurzTag(iso);
const groesse = (bytes: number) => (bytes < 52_429 ? 'unter 0,1 MB' : `rund ${fmtNum(bytes / 1048576, bytes < 10_485_760 ? 1 : 0)} MB`);
const fehlerSatz = (e: unknown) => (e instanceof DOMException && /^Not(Readable|Found)Error$/.test(e.name) ? 'Die gewählte Datei lässt sich nicht mehr lesen. Bitte wähle sie noch einmal.' : e instanceof Error && e.name === 'Error' && e.message ? e.message : 'Das hat nicht geklappt. Bitte prüfe die Verbindung.');
const warte = (ms: number, signal: AbortSignal) => new Promise<void>((ok, bad) => { const t = setTimeout(ok, ms); signal.addEventListener('abort', () => { clearTimeout(t); bad(new DOMException('', 'AbortError')); }, { once: true }); });
type Wahl = Sicherungsdatei & { name: string; was: Inhalt; ids: string[] };
type Art = 'ersetzen' | 'hinzufuegen';
const NICHT_DA = 'Die Werkstatt ist noch nicht geladen. Sobald sie da ist, geht es hier weiter.';

export function Sicherung({ exportJson, leise, halt }: { /** the JSON export of the settings */ exportJson: () => void; /** a file is being asked about: other questions of the sheet close */ leise: () => void; /** while a file is read in, leaving the sheet has to ask here (`haelt` in Sheet.tsx) */ halt: (frage: (() => void) | null) => void }) {
  const s = useStore(); const auth = useAuth(); const ws = useWerkstaetten(); useSyncState(); /* (says when the workshop has loaded: `ort` below is read anew) */ const offen = ws ? offeneWerkstatt(ws.live) : undefined;
  const wid = !isDemo && auth.user && offen?.role === 'owner' ? offen.id : null; const schreibt = !isDemo && !!auth.user && !!offen && offen.role !== 'reader';
  // where the files of an archive go: nowhere before the open workshop has loaded, although its role is known by then
  const uid = isDemo ? undefined : auth.user?.id; const ortWid = uid ? aktuelleWerkstatt(uid) : null; const ort = schreibt && ortWid !== null ? `${uid}/${ortWid}` : null; const laedtNoch = !!uid && offen?.role !== 'reader' && ortWid === null;
  const [stand, setStand] = useState<SicherungStand | null>(null); const [wahl, setWahl] = useState<Wahl | null>(null);
  const [err, setErr] = useState(''); const [lauf, setLauf] = useState(''); const [laedt, setLaedt] = useState(false); const [geht, setGeht] = useState(false); const [raeumt, setRaeumt] = useState(false); const [kaputt, setKaputt] = useState<{ art: Art; namen: string[] } | null>(null);
  const abbruch = useRef<AbortController | null>(null);
  // (another sheet takes the place of the settings: then the reading ends here, and that is said)
  useEffect(() => () => { if (!abbruch.current) return; abbruch.current.abort(); if (lesend.current) useStore.getState().toast('Einlesen abgebrochen, an den Einträgen wurde nichts geändert.'); }, []);
  const liest = !!lauf && !!wahl && !raeumt; const lesend = useRef(false); lesend.current = liest; useEffect(() => { setGeht(false); halt(liest ? () => setGeht(true) : null); return () => halt(null); }, [liest]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { setStand(null); if (wid === null) return; let da = true; ladeSicherungStand(wid).then((x) => { if (da) setStand(x); }, () => { /* no line then */ }); return () => { da = false; }; }, [wid]);
  // while an archive is on its way the server is asked now and then whether it has arrived: only then the date moves
  useEffect(() => { if (!laedt || wid === null) return; const vorher = stand?.last?.at; let n = 0;
    const t = setInterval(() => { n += 1; ladeSicherungStand(wid).then((x) => { if (x.last?.at !== vorher) { setStand(x); setLaedt(false); } else if (!x.running && n > 3) { setLaedt(false); setErr('Die Sicherung ist nicht vollständig angekommen. Bitte noch einmal herunterladen.'); } }, () => { /* asked again */ }); }, 2500);
    return () => clearInterval(t); }, [laedt, wid]); // eslint-disable-line react-hooks/exhaustive-deps

  const alles = async () => {
    if (wid === null || laedt) return; setErr(''); setLaedt(true);
    try { const url = await starteSicherung(wid); const a = document.createElement('a'); a.href = url; a.download = ''; a.click(); } catch (e) { setLaedt(false); setErr(fehlerSatz(e)); }
  };
  const waehle = async (f: File) => {
    setErr(''); setWahl(null); setKaputt(null); leise();
    try { const d = await oeffneSicherung(f); const bad = sicherungFehler(d.text); if (bad) setErr(bad); else setWahl({ ...d, name: f.name, was: inhalt(JSON.parse(d.text)), ids: genannteDateien(d.text) }); }
    catch (e) { setErr(e instanceof Error && e.name === 'Error' && e.message ? e.message : 'Die Datei konnte nicht gelesen werden.'); }
  };
  /** One thing at a time that talks to the server and can be stopped. */
  const arbeite = async (was: (signal: AbortSignal) => Promise<void>) => {
    const ctrl = new AbortController(); abbruch.current = ctrl; setErr('');
    try { await was(ctrl.signal); } catch (e) { if (!ctrl.signal.aborted) setErr(fehlerSatz(e)); } finally { abbruch.current = null; setLauf(''); }
  };
  /** First the files, then the entries: if anything stops on the way, the workshop is as it was. `ohne`: damaged files have been named, go on without them. */
  const einlesen = (w: Wahl, art: Art, ohne = false) => arbeite(async (signal) => {
    const wer = konto()?.id; const wo = wer && !isDemo ? aktuelleWerkstatt(wer) : null; let text = w.text; let neu = new Map<string, string>();
    if (laedtNoch && dabei) throw new Error(NICHT_DA);
    if (art === 'ersetzen' && (!wer || isDemo) && !einlesenPasst(schluessel(), storageName, text)) throw new Error(`Diese Sicherung passt nicht in den Speicher dieses Browsers (rund ${mb(GRENZE)}) und wäre nach dem Schließen wieder weg. Es wurde nichts ersetzt.${isDemo ? '' : ' Melde dich zuerst an, dann liegt sie in deinem Konto.'}`);
    if (ort !== null && wo !== null && dabei) {
      const gleich = () => { const jetzt = konto()?.id === wer ? aktuelleWerkstatt(wer!) : 0; if (jetzt === null) throw new Error('Die Verbindung zur Werkstatt ist abgerissen. Bitte gleich noch einmal, es geht dann dort weiter.'); if (jetzt !== wo) throw new Error('Die Werkstatt wurde gewechselt. Es wurde nichts eingelesen.'); };
      setLauf('Dateien werden geprüft …'); const da = await vorhandeneDateien(wo);
      const r = await bringeDateien(gebrauchteDateien(text, art === 'hinzufuegen' ? useStore.getState() : undefined), w.dateien, { ort, da, signal, gleich, warte, sagt: setLauf, lege: (f, name) => legeDateiAb(wo, f, name, signal) });
      if (r.kaputt.length && !ohne) { setKaputt({ art, namen: r.kaputt }); return; }
      neu = r.neu; text = mitNeuenAdressen(text, neu);
    }
    signal.throwIfAborted(); abbruch.current = null; /* (from here on nothing can be stopped, and replacing closes the sheet) */
    const r = s.importJson(text, art, neu); if (!r.ok) throw new Error(r.error ?? 'Die Datei konnte nicht eingelesen werden.');
    if (ort !== null) verwendet(ort, neu); setWahl(null); setKaputt(null); if (art === 'hinzufuegen' && !r.added) s.toast('Nichts Neues in der Datei');
  });

  const zeile = wid !== null && stand ? sicherungStand(stand.last?.at, !s.projects.length && !s.spools.length && !s.prints.length, Date.now(), fmtDate) : null; const dabei = wahl ? wahl.ids.filter((x) => wahl.dateien.has(x)).length : 0; const hier = inhalt(s); const leerHier = leer(hier); const uebrig = ort !== null && !lauf && !kaputt ? merk(ort).offen.length : 0; const verschollen = wahl ? wahl.ids.filter((x) => wahl.fehlt.includes(x)).length : 0; const zu = !!dabei && laedtNoch; const fremd = wahl ? warnung(wahl.was.bereich, isDemo ? 'demo' : 'echt') : undefined;
  // the question grows with what it has to say: its buttons stay in view
  const unten = useRef<HTMLDivElement>(null); useEffect(() => { if (wahl || err) unten.current?.scrollIntoView?.({ block: 'nearest' }); }, [wahl, kaputt, err, geht, uebrig]);
  return (
    <div className="sicherung" data-lesen="zu" ref={unten}>
      {wid !== null ? <div className="sicherung__alles">
        <span className="grow col">
          <b className="small" role="status">{laedt ? 'Die Sicherung wird heruntergeladen …' : zeile?.satz ?? 'Alles in einer Datei'}</b>
          <span className="xs muted">{stand && !laedt && zeile?.faellig && stand.last ? 'Zeit für eine neue. ' : ''}Einträge, Bilder und Dateien in einem ZIP{stand?.bytes ? `, ${groesse(stand.bytes)}` : ''}. Darin ist auch eine Seite, die deine Projekte ohne die App zeigt.</span>
        </span>
        <button type="button" className={`btn btn--sm${zeile?.faellig ? ' btn--primary' : ''}`} data-lesen="frei" disabled={laedt} onClick={() => void alles()}><IArchive width={13} height={13} aria-hidden /> Alles herunterladen</button>
      </div> : null}
      <div className="row sicherung__reihe">
        <button type="button" className="btn btn--sm" data-lesen="frei" onClick={exportJson}><IDownload width={13} height={13} aria-hidden /> Sicherung speichern</button>
        <label className="btn btn--sm" title="Eine Sicherungsdatei der Werkbank (JSON oder ZIP). Du siehst zuerst, was darin ist."><IUpload width={13} height={13} aria-hidden /> Sicherung einlesen<input type="file" accept="application/json,.json,application/zip,.zip" className="datei-leise" aria-label="Sicherung einlesen" disabled={!!lauf} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); e.currentTarget.click(); } }} onChange={(e) => { const f = e.target.files?.[0]; if (f) void waehle(f); e.currentTarget.value = ''; }} /></label>
      </div>
      {wid === null ? <span className="xs muted">{isDemo || !auth.user ? 'Die Sicherungsdatei enthält alle Einträge und die Bilder aus diesem Browser.' : 'Die Sicherungsdatei enthält alle Einträge. Alles samt Bildern und Dateien kann der Eigentümer der Werkstatt herunterladen.'}</span> : null}
      {err ? <span className="pill pill--bad xs hinweis-lang" role="alert">{err}</span> : null}
      {wahl ? (
        <div className="import-frage" role="group" aria-label="Import bestätigen">
          <b className="small ellipsis">„{wahl.name}“ einlesen?</b>
          <span className="small import-frage__zeile"><span className="muted">Datei</span> {inhaltSatz(wahl.was, tagKurz)}{dabei ? `, dazu ${mehr(dabei, 'Bild oder Datei', 'Bilder und Dateien')}` : ''}</span>
          <span className="small import-frage__zeile"><span className="muted">Hier</span> {inhaltSatz(hier, tagKurz)}</span>
          {fremd ? <span className="pill pill--warn xs hinweis-lang">{fremd}</span> : null}
          {dabei && !schreibt && !laedtNoch ? <span className="pill pill--warn xs hinweis-lang">Bilder und Dateien kommen nur mit, wenn du in „Meine Werkstatt“ angemeldet und verbunden bist. So kommen nur die Einträge zurück.</span> : null}
          {verschollen ? <span className="pill pill--warn xs hinweis-lang">{mehr(verschollen, 'Bild oder Datei steht', 'Bilder und Dateien stehen')} in der Liste dieses ZIP, {verschollen === 1 ? 'liegt' : 'liegen'} aber nicht darin.</span> : null}
          {kaputt ? <span className="pill pill--bad xs hinweis-lang" role="alert">{mehr(kaputt.namen.length, 'Datei in diesem ZIP ist beschädigt', 'Dateien in diesem ZIP sind beschädigt')}: {kaputt.namen.slice(0, 5).join(', ')}{kaputt.namen.length > 5 ? ' …' : ''}. Hast du eine andere Sicherung, nimm besser die.</span> : null}
          {wahl.ids.length > dabei + verschollen ? <span className="xs muted">{mehr(wahl.ids.length - dabei - verschollen, 'Bild oder Datei liegt', 'Bilder und Dateien liegen')} nur auf dem Server und nicht in dieser Datei.</span> : null}
          <span className="xs muted" role="status">{lauf || (zu ? NICHT_DA : leerHier ? 'Danach kannst du es einige Sekunden lang rückgängig machen.' : 'Ersetzen tauscht alles aus, was hier ist; Ersatzteile der Geräte bleiben. Beides kannst du danach einige Sekunden lang rückgängig machen.')}</span>
          <div className="row sicherung__reihe">{lauf
            ? geht ? <><b className="small sicherung__frage">Das Einlesen läuft noch.</b><button type="button" className="btn btn--sm btn--primary" autoFocus onClick={() => setGeht(false)}>Weiter einlesen</button><button type="button" className="btn btn--sm btn--ghost" onClick={() => { abbruch.current?.abort(); s.closeSheet(); }}>Abbrechen und schließen</button></>
              : <button type="button" className="btn btn--sm btn--ghost" onClick={() => abbruch.current?.abort()}>Abbrechen</button>
            : <>{kaputt ? <button type="button" className={`btn btn--sm${kaputt.art === 'ersetzen' && !leerHier ? ' btn--danger' : ''}`} onClick={() => void einlesen(wahl, kaputt.art, true)}>{kaputt.art === 'ersetzen' && !leerHier ? 'Trotzdem ersetzen' : 'Trotzdem einlesen'}</button>
              : leerHier ? <button type="button" className="btn btn--sm btn--primary" disabled={zu} onClick={() => void einlesen(wahl, 'ersetzen')}>Einlesen</button>
              : <><button type="button" className="btn btn--sm btn--danger" disabled={zu} onClick={() => void einlesen(wahl, 'ersetzen')}>Ersetzen</button><button type="button" className="btn btn--sm" disabled={zu} onClick={() => void einlesen(wahl, 'hinzufuegen')}>Nur hinzufügen</button></>}<button type="button" className="btn btn--sm btn--ghost" onClick={() => { setWahl(null); setKaputt(null); }}>Abbrechen</button></>}</div>
        </div>
      ) : null}
      {uebrig || (lauf && !wahl) ? (
        <div className="row sicherung__reihe"><span className="grow xs muted" role="status">{lauf || `Von einem abgebrochenen Einlesen ${uebrig === 1 ? 'liegt noch 1 Datei' : `liegen noch ${uebrig} Dateien`} auf dem Server. Mit derselben Sicherung geht es dort weiter.`}</span>
          {lauf ? <button type="button" className="btn btn--sm btn--ghost" onClick={() => abbruch.current?.abort()}>Abbrechen</button> : <button type="button" className="btn btn--sm btn--ghost" onClick={() => { setRaeumt(true); void arbeite((signal) => raeumeAuf(ort!, entferneDatei, { signal, warte, sagt: setLauf })).finally(() => setRaeumt(false)); }}>Entfernen</button>}</div>
      ) : null}
    </div>
  );
}
