import { useEffect, useRef, useState } from 'react';
import { useAuthUser as currentAccount, aktuelleWerkstatt } from '../lib/cloud';
import { isDemo } from '../lib/workspace';
import { useStore } from '../store';
import { IDownload } from './Icons';
import { sicherungName } from '../lib/sicherung';

export function Dateipaket() {
  const running = useRef<AbortController | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  useEffect(() => () => running.current?.abort(), []);
  async function save() {
    if (running.current) return;
    const user = currentAccount()?.id;
    const place = user ? aktuelleWerkstatt(user) : null;
    const json = useStore.getState().exportJson();
    const ctrl = new AbortController();
    running.current = ctrl;
    setBusy(true);
    setMessage('Sicherung wird vorbereitet …');
    const same = () => currentAccount()?.id === user && (!user || aktuelleWerkstatt(user) === place);
    try {
      const { werkstattpaket } = await import('../lib/werkstattpaket');
      const result = await werkstattpaket(json, ctrl.signal, () => !isDemo && !!place && same(),
        (n, total) => { if (!ctrl.signal.aborted) setMessage(`${n} von ${total} Dateien gelesen`); });
      if (ctrl.signal.aborted || !same()) return;
      const link = document.createElement('a');
      link.href = URL.createObjectURL(result.blob);
      link.download = sicherungName(isDemo ? 'demo' : 'echt', new Date(), 'zip');
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 30000);
      setMessage(`Download angefordert. Werkstattdaten und ${result.count} Serverdateien.` +
        (result.labels ? ` Bei ${result.labels} Einträgen ist nur der Dateiname hinterlegt.` : ''));
    } catch (e) {
      setMessage(ctrl.signal.aborted ? 'Sicherung abgebrochen.' :
        e instanceof Error && e.name === 'Error' ? e.message : 'Sicherung nicht möglich. Bitte Verbindung prüfen.');
    } finally {
      running.current = null;
      setBusy(false);
    }
  }
  return <div className="col" style={{ gap: 6 }}>
    <div className="row" style={{ flexWrap: 'wrap' }}>
      {busy ? <button className="btn" onClick={() => running.current?.abort()}>Sicherung abbrechen</button> :
        <button className="btn" onClick={() => void save()}><IDownload /> ZIP mit Projektdateien</button>}
      <span className="xs" role="status">{message}</span>
    </div>
    <p className="xs muted">Enthält die JSON-Daten und verknüpfte Serverdateien. Bitte privat aufbewahren.
      „JSON importieren“ liest auch dieses ZIP; die Serverdateien darin werden dabei nicht neu hochgeladen. Entwürfe und lokaler Ersatzteilbestand bleiben separat.</p>
  </div>;
}
