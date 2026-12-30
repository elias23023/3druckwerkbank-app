import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { useAuth, useAuthUser as currentAccount, useSyncState, aktuelleWerkstatt } from '../lib/cloud';
import { fmtDate, fmtTime, mehr } from '../lib/format';
import { ueberfaellig } from '../lib/tagwerk';
import { abstandText } from '../lib/wartung';
import {
  beginn, fortschritt, leseSicherung, pflegeLesen, pflegeOrt, sicherung, skip, teilEingabe,
  teilekennung, wartungsplan, type Ersatzteil, type Pflege,
} from '../lib/wartungsplan';
import { isDemo } from '../lib/workspace';
import { storeWriteFailed, useStore } from '../store';
import type { Device, MaintenanceItem } from '../types';
import { Seg } from './Glass';
import { IPlus, ITrash, IWrench } from './Icons';

type Props = { d: Device; now: number };
type Ort = ReturnType<typeof pflegeOrt>;
type Tab = 'plan' | 'gang' | 'teile';

function termin(m: MaintenanceItem, now: number) {
  if (!Number.isFinite(Date.parse(m.due))) return 'Termin offen';
  return [ueberfaellig(m, now) ? 'Überfällig' : '', fmtDate(m.due), fmtTime(m.due), abstandText(m.everyDays)].filter(Boolean).join(' · ');
}

function scope(userId: number | undefined, deviceId: string) {
  return pflegeOrt(isDemo, userId, userId ? aktuelleWerkstatt(userId) : null, deviceId);
}

export const Wartungsbegleiter = memo(function Wartungsbegleiter({ d, now }: Props) {
  const { user } = useAuth();
  useSyncState(); // re-read the confirmed place when the active workshop changes
  const ort = scope(user?.id, d.id);
  return <Begleiter key={ort.identity} d={d} now={now} ort={ort} />;
});

function Begleiter({ d, now, ort }: Props & { ort: Ort }) {
  const raw = useStore(s => ort.key ? s.ui.drafts[ort.key] : undefined);
  const [temporary, setTemporary] = useState<Pflege>({ teile: [] });
  const saved = useMemo(() => pflegeLesen(raw), [raw]);
  const data = ort.key ? saved : temporary;
  const [tab, setTab] = useState<Tab>(data?.gang ? 'gang' : 'plan');
  const { offen, ueber, bald } = wartungsplan(d.maintenance, now);
  if (!data) return <p className="small" role="status">Die lokalen Wartungsdaten sind nicht lesbar. Sie bleiben unverändert.</p>;
  const { teile, gang } = data;
  const shortage = teile.filter(t => t.anzahl < t.minimum).length;
  const current = () => scope(currentAccount()?.id, d.id).identity === ort.identity &&
    useStore.getState().devices.some(device => device.id === d.id);
  function write(next: Pflege) {
    if (!current()) return;
    if (!ort.key) { setTemporary(next); return; }
    const state = useStore.getState();
    if (!next.gang && !next.teile.length) state.clearDraft(ort.key);
    else state.setDraft(ort.key, next);
  }
  const start = () => {
    if (!gang && offen.length) write({ teile, gang: beginn(offen) });
    setTab('gang');
  };
  const steps = gang ? fortschritt(d.maintenance, gang) : null;
  const item = steps?.aktuell;
  function complete(id: string) {
    if (!current()) return;
    const state = useStore.getState();
    const point = state.devices.find(device => device.id === d.id)?.maintenance.find(m => m.id === id);
    // The existing checkbox handles the log and recurring maintenance. A skipped item never reaches it.
    if (point && !point.done) state.toggleMaintenance(d.id, id);
  }

  return <section className="pflegeplan" aria-label="Wartungsplan">
    <div className="pflegeplan__kopf"><IWrench width={16} height={16} />
      <b>Wartungsplan</b><span>{offen.length} offen</span>
    </div>
    {/* (data-lesen: these three only change the view; a reader keeps them in the sheet, src/lib/lesen.ts) */}
    <div data-lesen="frei" style={{ display: 'contents' }}><Seg value={tab} onChange={setTab} options={[
      { v: 'plan', l: 'Plan' }, { v: 'gang', l: 'Schritte' }, { v: 'teile', l: 'Ersatzteile' },
    ]} /></div>
    {tab === 'plan' ? <>
      {offen.length ? <>
        <div className="pflegeplan__zahlen">
          <span><b>{ueber}</b> überfällig</span><span><b>{bald}</b> nächste 7 Tage</span>
        </div>
        {/* (round 3) ONE list of the points: the checklist below, with „Womit?“. Here stand only the two numbers and the way into the companion. */}
      </> : <p>{d.maintenance.length ? 'Alle Wartungspunkte sind erledigt.' : 'Lege den ersten Wartungspunkt unten in der Checkliste an.'}</p>}
      {offen.length || gang ? <button className="btn btn--sm" onClick={start}>
        {gang ? 'Begleitung fortsetzen' : 'Begleitung starten'}
      </button> : null}
      {shortage ? <button className="link" onClick={() => setTab('teile')}>
        {mehr(shortage, 'Ersatzteil', 'Ersatzteile')} unter Mindestbestand
      </button> : null}
    </> : null}

    {tab === 'gang' ? <>
      {!steps || !gang ? <>
        <p>Gehe deine offenen Wartungspunkte in Terminfolge durch. Übersprungene Punkte bleiben offen.</p>
        {offen.length ? <button className="btn btn--sm" onClick={start}>Begleitung starten</button> : <b>Keine offenen Punkte.</b>}
      </> : <>
        <div className="pflegeplan__schritt" aria-live="polite">
          <span>{steps.erledigt} von {steps.gesamt} erledigt · {steps.uebersprungen.length} übersprungen</span>
          <progress aria-label="Durchgegangene Wartungspunkte" max={steps.gesamt || 1}
            value={steps.erledigt + steps.uebersprungen.length} />
          {item ? <>
            <strong>{item.title}</strong>
            <span>{termin(item, now)}</span>
            {item.note ? <p>{item.note}</p> : null}
          </> : <strong>{steps.uebersprungen.length ? 'Noch offene Punkte' : 'Durchgang abgeschlossen'}</strong>}
        </div>
        {item ? <>
          <p>Das Abhaken trägt die Wartung in die Checkliste ein.{item.everyDays ? ' Der nächste Termin folgt automatisch.' : ''}</p>
          <div className="pflegeplan__aktionen">
            <button type="button" className="btn btn--sm btn--primary" onClick={e => { if (e.detail < 2) complete(item.id); }}>Abhaken</button>
            <button type="button" className="btn btn--sm" onClick={e => {
              if (e.detail < 2) write({ teile, gang: skip(gang, item.id) });
            }}>Überspringen</button>
          </div>
        </> : steps.uebersprungen.length ? <>
          <p>{steps.uebersprungen.map(m => m.title).join(' · ')}</p>
          <button className="btn btn--sm" onClick={() => write({ teile, gang: beginn(steps.uebersprungen) })}>
            Übersprungene durchgehen
          </button>
        </> : null}
        <button className="link" onClick={() => { write({ teile }); setTab('plan'); }}>Begleitung beenden</button>
      </>}
    </> : null}

    <div hidden={tab !== 'teile'}>
      <Teile teile={teile} update={next => write({ teile: next, gang })} />
    </div>
    {tab !== 'plan' ? <p className="pflegeplan__ort">
      {ort.personal ? 'Begleitung und Ersatzteile bleiben nur in diesem Browser für dieses Konto und Gerät. Sichere die Teile vor der Abmeldung separat.' :
        ort.key ? 'Beispielwerkstatt · Begleitung und Ersatzteile bleiben in diesem Browser.' :
          'Vorschau · Begleitung und Ersatzteile bleiben nur bis zum Schließen dieser Ansicht.'}
    </p> : null}
    {ort.key && storeWriteFailed ? <b role="status">Browser konnte nicht speichern. Sichere deine Ersatzteile als Datei.</b> : null}
  </section>;
}

interface Eingabe { name: string; ort: string; anzahl: string; minimum: string; index: number }
function Teile({ teile, update }: { teile: Ersatzteil[]; update: (next: Ersatzteil[]) => void }) {
  const [draft, setDraft] = useState<Eingabe | null>(null);
  const [weg, setWeg] = useState(false);   // (round 3) the question stands in the sheet, not in a browser dialog: spare parts have no "Rückgängig"
  const candidate = draft?.anzahl.trim() && draft.minimum.trim() ?
    teilEingabe({ ...draft, anzahl: Number(draft.anzahl), minimum: Number(draft.minimum) }) : null;
  const duplicate = candidate && teile.some((t, i) => i !== draft?.index && teilekennung(t) === teilekennung(candidate));
  const edit = (index: number) => {
    const t = teile[index] ?? { name: '', ort: '', anzahl: 1, minimum: 1 };
    setDraft({ ...t, anzahl: String(t.anzahl), minimum: String(t.minimum), index });
    setWeg(false);
  };
  const save = () => {
    if (!candidate || !draft || duplicate) return;
    const next = [...teile];
    next[draft.index] = candidate;
    update(next);
    setDraft(null);
  };
  const count = (index: number, delta: number) => update(teile.map((t, i) => i === index ? { ...t, anzahl: t.anzahl + delta } : t));
  return <div className="pflegeplan__teile">
    {draft ? <>
      <div className="grid2">
        <label>Bezeichnung<input className="input" placeholder="z. B. Düse" maxLength={80}
          value={draft.name} onChange={e => setDraft({ ...draft, name: e.target.value })} /></label>
        <label>Lagerort<input className="input" placeholder="z. B. Fach 2" maxLength={80}
          value={draft.ort} onChange={e => setDraft({ ...draft, ort: e.target.value })} /></label>
        <label>Stück<input className="input" type="number" inputMode="numeric" min={0} max={99999}
          value={draft.anzahl} onChange={e => setDraft({ ...draft, anzahl: e.target.value })} /></label>
        <label>Mindestbestand<input className="input" type="number" inputMode="numeric" min={0} max={99999}
          value={draft.minimum} onChange={e => setDraft({ ...draft, minimum: e.target.value })} /></label>
      </div>
      {duplicate ? <span role="status">Dieses Teil ist am Lagerort bereits eingetragen.</span> : null}
      <div className="pflegeplan__aktionen">
        <button className="btn btn--primary btn--sm" disabled={!candidate || !!duplicate} onClick={save}>Teil speichern</button>
        <button className="btn btn--sm" onClick={() => setDraft(null)}>Zurück</button>
        {teile[draft.index] && !weg ? <button className="btn btn--icon btn--danger" aria-label="Ersatzteil entfernen" onClick={() => setWeg(true)}><ITrash width={15} height={15} /></button> : null}
      </div>
      {teile[draft.index] && weg ? <div className="pflegeplan__aktionen pflegeplan__frage" role="alertdialog" aria-label="Ersatzteil entfernen">
        <span>„{teile[draft.index].name}“ aus der Ersatzteilliste entfernen?</span>
        <button className="btn btn--sm btn--danger" onClick={() => { update(teile.filter((_, i) => i !== draft.index)); setDraft(null); setWeg(false); }}>Entfernen</button>
        <button className="btn btn--sm btn--ghost" onClick={() => setWeg(false)}>Abbrechen</button>
      </div> : null}
    </> : <>
      {!teile.length ? <p>Lege für dieses Gerät Ersatzteile mit Lagerort und Mindestbestand an.</p> : null}
      {teile.map((t, i) => <div className="pflegeplan__teil" key={teilekennung(t)}>
        <button className="pflegeplan__name" aria-label={'Ersatzteil bearbeiten · ' + t.name} onClick={() => edit(i)}>
          <b>{t.name}</b>
          <span>{[t.ort, 'Minimum ' + t.minimum].filter(Boolean).join(' · ')}</span>
          {t.anzahl < t.minimum ? <strong>{t.minimum - t.anzahl} Stück nachlegen</strong> : null}
        </button>
        <button className="btn btn--icon" aria-label={t.name + ' · ein Stück entnehmen'} disabled={!t.anzahl}
          onClick={() => count(i, -1)}>−</button>
        <b>{t.anzahl}</b>
        <button className="btn btn--icon" aria-label={t.name + ' · ein Stück hinzufügen'} disabled={t.anzahl >= 99999}
          onClick={() => count(i, 1)}>+</button>
      </div>)}
      {teile.length < 200 ? <button className="btn btn--sm" onClick={() => edit(teile.length)}>
        <IPlus width={14} height={14} /> Ersatzteil anlegen
      </button> : null}
      <Teilesicherung teile={teile} update={update} />
    </>}
  </div>;
}

function Teilesicherung({ teile, update }: { teile: Ersatzteil[]; update: (next: Ersatzteil[]) => void }) {
  const [message, setMessage] = useState('');
  const [neu, setNeu] = useState<Ersatzteil[] | null>(null);   // a list read from a file that waits for the answer "Ersetzen"
  const file = useRef<HTMLInputElement>(null);
  const revision = useRef(0);
  useEffect(() => () => { revision.current++; }, [teile, update]);
  async function restore(input: HTMLInputElement) {
    const selected = input.files?.[0];
    if (!selected) return;
    input.value = '';
    setNeu(null);   // (fix) a question of an earlier file never outlives the next read: "Ersetzen" must not take the first file's parts
    const at = ++revision.current;
    const text = selected.size <= 256 * 1024 ? await selected.text().catch(() => '') : '';
    if (revision.current !== at) return;
    const parts = leseSicherung(text);
    if (!parts?.length) { setMessage('Keine gültige Ersatzteilliste. Der Bestand bleibt unverändert.'); return; }
    if (teile.length) { setMessage(''); setNeu(parts); return; }
    update(parts);
    setMessage('Liste übernommen.');
  }
  return <details>
    <summary>Liste sichern oder einlesen</summary>
    <p>Die Datei enthält die Teile, Lagerorte und Mengen für dieses Gerät. Die normale Werkstattsicherung enthält sie nicht.</p>
    <div className="pflegeplan__aktionen">
      {teile.length ? <a className="btn btn--sm" href={'data:application/json;charset=utf-8,' + encodeURIComponent(sicherung(teile))}
        download="Ersatzteile.json">Liste sichern</a> : null}
      <button className="btn btn--sm" onClick={() => file.current?.click()}>Liste einlesen</button>
      <input hidden ref={file} type="file" accept=".json,application/json" aria-label="Ersatzteilliste einlesen" onChange={e => void restore(e.currentTarget)} />
    </div>
    {neu ? <div className="pflegeplan__aktionen pflegeplan__frage" role="alertdialog" aria-label="Ersatzteilliste ersetzen">
      <span>Diese Ersatzteilliste durch {mehr(neu.length, 'Teil', 'Teile')} aus der Datei ersetzen?</span>
      <button className="btn btn--sm btn--danger" onClick={() => { update(neu); setNeu(null); setMessage('Liste übernommen.'); }}>Ersetzen</button>
      <button className="btn btn--sm btn--ghost" onClick={() => setNeu(null)}>Abbrechen</button>
    </div> : null}
    {message ? <span role="status">{message}</span> : null}
  </details>;
}
