/**
 * "Sicherung" in the settings ("Daten & Konto"): everything of the workshop as one ZIP for its owner (server/sicherung.js), the plain
 * JSON file for everyone, and the way back from either. A chosen file is only looked at first; what it holds stands against what is
 * here, and nothing changes before a button of that question. Pictures and files of a ZIP that the open workshop does not hold are
 * stored again before the entries go in (src/lib/sicherung.ts reads the archive piece by piece).
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { useStore } from '../store';
import { aktuelleWerkstatt, ladeSicherungStand, legeDateiAb, starteSicherung, useAuth, useAuthUser as konto, vorhandeneDateien, type SicherungStand } from '../lib/cloud';
import { isDemo } from '../lib/workspace';
import { fmtDate, fmtNum, mehr } from '../lib/format';
import { genannteDateien, inhalt, inhaltSatz, mitNeuenAdressen, oeffneSicherung, sicherungFehler, sicherungStand, warnung, type Inhalt, type Sicherungsdatei } from '../lib/sicherung';
import { offeneWerkstatt, useWerkstaetten } from './Bereich';
import { IArchive, IDownload, IUpload } from './Icons';

const tagKurz = (iso: string) => fmtDate(iso).slice(0, 6);
const groesse = (bytes: number) => (bytes < 52_429 ? 'unter 0,1 MB' : `${fmtNum(bytes / 1048576, bytes < 10_485_760 ? 1 : 0)} MB`);
const fehlerSatz = (e: unknown) => (e instanceof Error && e.name === 'Error' && e.message ? e.message : 'Das hat nicht geklappt. Bitte prüfe die Verbindung.');
const warte = (ms: number, signal: AbortSignal) => new Promise<void>((ok, bad) => { const t = setTimeout(ok, ms); signal.addEventListener('abort', () => { clearTimeout(t); bad(new DOMException('', 'AbortError')); }, { once: true }); });
type Wahl = Sicherungsdatei & { name: string; was: Inhalt; ids: string[] };

export function Sicherung({ exportJson, leise }: { /** the JSON export of the settings */ exportJson: () => void; /** a file is being asked about: other questions of the sheet close */ leise: () => void }) {
  const s = useStore(); const auth = useAuth(); const ws = useWerkstaetten(); const offen = ws ? offeneWerkstatt(ws.live) : undefined;
  const wid = !isDemo && auth.user && offen?.role === 'owner' ? offen.id : null; const schreibt = !isDemo && !!auth.user && !!offen && offen.role !== 'reader';
  const [stand, setStand] = useState<SicherungStand | null>(null); const [wahl, setWahl] = useState<Wahl | null>(null);
  const [err, setErr] = useState(''); const [lauf, setLauf] = useState(''); const [laedt, setLaedt] = useState(false);
  const abbruch = useRef<AbortController | null>(null); const zeig = useCallback((el: HTMLElement | null) => { el?.scrollIntoView?.({ block: 'nearest' }); }, []);
  useEffect(() => () => abbruch.current?.abort(), []);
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
    setErr(''); setWahl(null); leise();
    try { const d = await oeffneSicherung(f); const bad = sicherungFehler(d.text); if (bad) setErr(bad); else setWahl({ ...d, name: f.name, was: inhalt(JSON.parse(d.text)), ids: genannteDateien(d.text) }); }
    catch (e) { setErr(e instanceof Error && e.name === 'Error' && e.message ? e.message : 'Die Datei konnte nicht gelesen werden.'); }
  };
  /** First the files, then the entries: if anything stops on the way, the workshop is as it was. */
  const einlesen = async (w: Wahl, art: 'ersetzen' | 'hinzufuegen') => {
    const ctrl = new AbortController(); const wer = konto()?.id; const wo = wer ? aktuelleWerkstatt(wer) : null; const gleich = () => { if (konto()?.id !== wer || (wer ? aktuelleWerkstatt(wer) : null) !== wo) throw new Error('Die Werkstatt wurde gewechselt. Es wurde nichts eingelesen.'); };
    abbruch.current = ctrl; setErr(''); let text = w.text; const mit = schreibt && wo !== null && w.ids.some((x) => w.dateien.has(x));
    try {
      if (mit && wo !== null) {
        setLauf('Dateien werden geprüft …'); const da = await vorhandeneDateien(wo); const fehlt = w.ids.filter((x) => !da.has(x) && w.dateien.has(x)); const neu = new Map<string, string>();
        for (const id of fehlt) {
          setLauf(`Datei ${neu.size + 1} von ${fehlt.length} wird hochgeladen`); const b = w.dateien.get(id)!; const blob = await b.lies(); if (!blob.size) continue; let url: string | null = null;
          while (!(url = await legeDateiAb(wo, blob, b.name, ctrl.signal))) { setLauf(`${neu.size} von ${fehlt.length} Dateien, gleich geht es weiter`); await warte(10_000, ctrl.signal); gleich(); }
          neu.set(id, url); gleich();
        }
        text = mitNeuenAdressen(text, neu);
      }
      if (ctrl.signal.aborted) return; const r = s.importJson(text, art); if (r.ok) setWahl(null); else setErr(r.error ?? 'Die Datei konnte nicht eingelesen werden.');
      if (r.ok && art === 'hinzufuegen' && !r.added) s.toast('Nichts Neues in der Datei');
    } catch (e) { if (!ctrl.signal.aborted) setErr(fehlerSatz(e)); } finally { abbruch.current = null; setLauf(''); }
  };

  const zeile = wid !== null && stand ? sicherungStand(stand.last?.at, !s.projects.length && !s.spools.length && !s.prints.length, Date.now(), fmtDate) : null; const dabei = wahl ? wahl.ids.filter((x) => wahl.dateien.has(x)).length : 0; const leerHier = !s.projects.length && !s.spools.length && !s.prints.length && !s.devices.length && !s.tasks.length; const fremd = wahl ? warnung(wahl.was.bereich, isDemo ? 'demo' : 'echt') : undefined;
  return (
    <div className="sicherung" data-lesen="zu">
      {wid !== null ? <div className="sicherung__alles">
        <span className="grow col">
          <b className="small" role="status">{laedt ? 'Die Sicherung wird heruntergeladen …' : zeile?.satz ?? 'Alles in einer Datei'}</b>
          <span className="xs muted">{stand && !laedt && zeile?.faellig && stand.last ? 'Zeit für eine neue. ' : ''}Einträge, Bilder und Dateien in einem ZIP{stand?.bytes ? `, rund ${groesse(stand.bytes)}` : ''}. Darin ist auch eine Seite, die deine Projekte ohne die App zeigt.</span>
        </span>
        <button type="button" className={`btn btn--sm${zeile?.faellig ? ' btn--primary' : ''}`} data-lesen="frei" disabled={laedt} onClick={() => void alles()}><IArchive width={13} height={13} aria-hidden /> Alles herunterladen</button>
      </div> : null}
      <div className="row sicherung__reihe">
        <button type="button" className="btn btn--sm" data-lesen="frei" onClick={exportJson}><IDownload width={13} height={13} aria-hidden /> JSON exportieren</button>
        <label className="btn btn--sm" title="Ein ZIP oder eine JSON-Datei der Werkbank. Du siehst zuerst, was darin ist."><IUpload width={13} height={13} aria-hidden /> Sicherung einlesen<input type="file" accept="application/json,.json,application/zip,.zip" className="datei-leise" aria-label="Sicherung einlesen" disabled={!!lauf} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); e.currentTarget.click(); } }} onChange={(e) => { const f = e.target.files?.[0]; if (f) void waehle(f); e.currentTarget.value = ''; }} /></label>
      </div>
      {wid === null ? <span className="xs muted">{isDemo || !auth.user ? 'Die JSON-Datei enthält alle Einträge und die Bilder aus diesem Browser.' : 'Die JSON-Datei enthält alle Einträge. Alles samt Bildern und Dateien kann der Eigentümer der Werkstatt herunterladen.'}</span> : null}
      {err ? <span className="pill pill--bad xs hinweis-lang" role="alert">{err}</span> : null}
      {wahl ? (
        <div className="import-frage" ref={zeig} role="group" aria-label="Import bestätigen">
          <b className="small ellipsis">„{wahl.name}“ einlesen?</b>
          <span className="small import-frage__zeile"><span className="muted">Datei</span> {inhaltSatz(wahl.was, tagKurz)}{dabei ? `, dazu ${mehr(dabei, 'Bild oder Datei', 'Bilder und Dateien')}` : ''}</span>
          <span className="small import-frage__zeile"><span className="muted">Hier</span> {inhaltSatz(inhalt(s), tagKurz)}</span>
          {fremd ? <span className="pill pill--warn xs hinweis-lang">{fremd}</span> : null}
          {dabei && !schreibt ? <span className="pill pill--warn xs hinweis-lang">Bilder und Dateien kommen nur mit, wenn du in „Meine Werkstatt“ angemeldet und verbunden bist. So kommen nur die Einträge zurück.</span> : null}
          {wahl.ids.length > dabei ? <span className="xs muted">{mehr(wahl.ids.length - dabei, 'Bild oder Datei liegt', 'Bilder und Dateien liegen')} nur auf dem Server und nicht in dieser Datei.</span> : null}
          <span className="xs muted" role="status">{lauf || (leerHier ? 'Danach kannst du es einige Sekunden lang rückgängig machen.' : 'Ersetzen tauscht alles aus, was hier ist; Ersatzteile der Geräte bleiben. Beides kannst du danach einige Sekunden lang rückgängig machen.')}</span>
          <div className="row sicherung__reihe">{lauf
            ? <button type="button" className="btn btn--sm btn--ghost" onClick={() => abbruch.current?.abort()}>Abbrechen</button>
            : <>{leerHier ? <button type="button" className="btn btn--sm btn--primary" onClick={() => void einlesen(wahl, 'ersetzen')}>Einlesen</button>
              : <><button type="button" className="btn btn--sm btn--danger" onClick={() => void einlesen(wahl, 'ersetzen')}>Ersetzen</button><button type="button" className="btn btn--sm" onClick={() => void einlesen(wahl, 'hinzufuegen')}>Nur hinzufügen</button></>}<button type="button" className="btn btn--sm btn--ghost" onClick={() => setWahl(null)}>Abbrechen</button></>}</div>
        </div>
      ) : null}
    </div>
  );
}
