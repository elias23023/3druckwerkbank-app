import { inTagen } from '../lib/termin';
import { wartungspunkte, wartungsseite } from '../lib/wartung';
import { geraetename, MODELLE, neuesAms, type Bauart } from '../lib/geraeteform';
import { STATUS_COLOR } from '../lib/geraetefarbe';
import { useRef, useState } from 'react';
import { useBambu } from '../lib/bambu';
import { useStore } from '../store';
import { Sheet } from '../ui/Sheet';
import { Sofortwahl } from '../ui/Sofortwahl';
import { Field, Seg } from '../ui/Glass';
import type { Device, DeviceKind } from '../types';
import { id, mehr } from '../lib/format';
import { IPrinter, ILayers, IWrench, ITrash, IPlus, IThermo } from '../ui/Icons';
import { Zahlfeld } from '../ui/Zahlfeld';

export const KIND_LABEL: Record<DeviceKind, string> = { drucker: 'Drucker', ams: 'AMS / Materialwechsler', trockner: 'Trockner', werkzeug: 'Werkzeug' };
export const STATUS_BY_KIND: Record<DeviceKind, Device['status'][]> = {
  drucker: ['bereit', 'wartung', 'offline'], ams: ['bereit', 'wartung', 'offline'], trockner: ['bereit', 'trocknet', 'wartung', 'offline'], werkzeug: ['verfügbar', 'im Einsatz', 'fehlt'],
};
export function DeviceIcon({ kind, ...p }: { kind: DeviceKind; width?: number; height?: number; className?: string }) {
  return kind === 'ams' ? <ILayers {...p} /> : kind === 'werkzeug' ? <IWrench {...p} /> : kind === 'trockner' ? <IThermo {...p} /> : <IPrinter {...p} />;
}

const blank = (kind: DeviceKind): Device => ({
  id: id(kind === 'werkzeug' ? 'w' : 'd'), name: '', model: '', kind, status: kind === 'werkzeug' ? 'verfügbar' : 'bereit', location: '', hoursTotal: 0, maintenance: [],
  nozzle: kind === 'drucker' ? '0,4 mm' : undefined, slots: kind === 'ams' ? [1, 2, 3, 4].map((index) => ({ index })) : undefined,
});
const PLACEHOLDER: Record<DeviceKind, [string, string, string]> = {
  drucker: ['z. B. X1C', 'z. B. Bambu Lab X1 Carbon', 'z. B. Werkbank links'], ams: ['z. B. AMS 1', 'z. B. Bambu AMS', 'z. B. auf dem Drucker'],
  trockner: ['z. B. Trockner', 'z. B. Sunlu S2', 'z. B. Regal C'], werkzeug: ['z. B. Seitenschneider', 'z. B. Knipex 78 61 125', 'z. B. Schublade 1'],
};

/** A small drawing of how a printer is built, so the tiles are told apart at a glance: an open frame, a closed box, two nozzles. */
function Druckerbild({ art }: { art?: Bauart }) {
  return <svg className="druckerbild" viewBox="0 0 56 48" width="56" height="48" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {art === 'offen' ? <><path d="M9 42h38M14 42V8M14 12h28" /><path d="M42 12V8" opacity=".5" /><path d="M24 9h9v9l-3 4h-3l-3-4z" fill="currentColor" fillOpacity=".16" /><path d="M20 36h24l3 6H17z" fill="currentColor" fillOpacity=".12" /></>
      : art ? <><rect x="8" y="4" width="40" height="40" rx="4" /><path d="M13 10h30v28H13z" fill="currentColor" fillOpacity=".08" opacity=".75" />{art === 'doppel' ? <><path d="M18 11h8v6l-2.6 4h-2.8L18 17z" fill="currentColor" fillOpacity=".2" /><path d="M30 11h8v6l-2.6 4h-2.8L30 17z" fill="currentColor" fillOpacity=".2" /></> : <path d="M24 11h8v6l-2.6 4h-2.8L24 17z" fill="currentColor" fillOpacity=".2" />}<path d="M17 34h22" /></>
      : <><rect x="8" y="8" width="40" height="34" rx="4" strokeDasharray="4 5" /><path d="M28 18v14M21 25h14" /></>}
  </svg>;
}

/** Gerät oder Werkzeug anlegen und bearbeiten. A new printer is three taps: its model, "AMS dabei", save. */
export function GeraetForm({ deviceId, deviceKind, projectId, returnTo, danach }: { deviceId?: string; deviceKind?: DeviceKind; projectId?: string; returnTo?: 'geraete' | 'werkzeuge'; /** a sheet shows this form in its own place and goes on once a new printer is saved ("Druck planen" without a printer): called instead of closing */ danach?: () => void }) {
  const s = useStore();
  const existing = deviceId ? s.devices.find((x) => x.id === deviceId) : undefined;
  const neuesGeraet = (kind: DeviceKind): Device => (kind === 'ams' ? neuesAms(id('d'), s.devices) : blank(kind));
  const [d, setD] = useState<Device>(() => existing ?? neuesGeraet(deviceKind ?? 'drucker')); const [stunden] = useState(existing?.hoursTotal);
  const printers = s.devices.filter((x) => x.kind === 'drucker' && x.id !== d.id);
  const bambu = useBambu();
  const [mitAms, setMitAms] = useState(false), [mitListe, setMitListe] = useState(false), [frage, setFrage] = useState(false);   // „AMS dabei“, the maker's list of points; the question before deleting
  const nameFeld = useRef<HTMLDivElement>(null);
  const [isDefault, setIsDefault] = useState(existing ? s.settings.defaultPrinterId === existing.id : s.devices.every((x) => x.kind !== 'drucker'));
  const upd = (p: Partial<Device>) => setD((cur) => ({ ...cur, ...p }));
  const back = () => { if (projectId) s.openSheet({ kind: 'projektDetail', projectId, tab: 'werkzeuge' }); else if (returnTo) s.openSheet({ kind: 'geraete', tab: returnTo }); else if (existing && existing.kind !== 'werkzeug') s.openSheet({ kind: 'geraet', deviceId: existing.id }); else s.closeSheet(); };
  // another kind keeps what was typed, never what the form itself had filled in
  const setKind = (kind: DeviceKind) => setD((cur) => { const neu = neuesGeraet(kind), vonHand = cur.name && cur.name !== 'AMS' && !MODELLE.some((m) => m.model === cur.model); return { ...neu, id: cur.id, name: vonHand ? cur.name : neu.name, model: MODELLE.some((m) => m.model === cur.model) ? '' : cur.model, location: cur.location, notes: cur.notes }; });
  const waehle = (m?: (typeof MODELLE)[number]) => { upd({ name: m ? geraetename(m.name, s.devices, d.id) : '', model: m?.model ?? '' }); if (!m) nameFeld.current?.querySelector('input')?.focus(); };
  const punkte = !existing && d.kind === 'drucker' ? wartungspunkte(d) : [];
  const setSlotCount = (n: number) => { const count = Math.max(1, Math.min(16, Math.round(n) || 1)); upd({ slots: Array.from({ length: count }, (_, i) => (d.slots ?? []).find((sl) => sl.index === i + 1) ?? { index: i + 1 }) }); };
  const name = d.name.trim();
  const save = () => {
    if (!name) return;
    if (!existing && s.devices.some((x) => x.id === d.id)) return;   // (a second tap)
    const hours = Number.isFinite(d.hoursTotal) && d.hoursTotal >= 0 ? d.hoursTotal : 0;
    // der Speicher kann sich geändert haben, während das Formular offen war: Belegung, Wartung und Druckstatus kommen frisch aus dem Store
    const fresh = useStore.getState().devices.find((x) => x.id === d.id), belegt = fresh?.status === 'druckt' && useStore.getState().prints.some((p) => p.printerId === d.id && p.status === 'läuft');
    const hoursTotal = fresh && hours === stunden ? fresh.hoursTotal : hours;   // (not typed here: a print booked while the form was open keeps its hours)
    const slots = d.kind === 'ams' ? (d.slots ?? []).map((sl) => ({ index: sl.index, spoolId: fresh?.slots?.find((x) => x.index === sl.index)?.spoolId })) : undefined;
    s.upsertDevice({ ...d, maintenanceUrl: ((u) => (!u ? undefined : /^https?:\/\//i.test(u) ? u : `https://${u}`))(d.maintenanceUrl?.trim()), name, model: d.model.trim(), location: d.location.trim(), hoursTotal, slots, maintenance: fresh?.maintenance ?? d.maintenance, status: belegt ? 'druckt' : d.status !== 'druckt' ? d.status : fresh && fresh.status !== 'druckt' ? fresh.status : 'bereit', notes: d.notes?.trim() || undefined, parentId: d.kind === 'ams' ? d.parentId || undefined : undefined });
    if (d.kind === 'drucker') { if (isDefault) s.setSettings({ defaultPrinterId: d.id }); else if (s.settings.defaultPrinterId === d.id) s.setSettings({ defaultPrinterId: undefined }); }
    if (!existing && projectId && d.kind === 'werkzeug') { const pr = useStore.getState().projects.find((x) => x.id === projectId); if (pr) s.setProjectTools(projectId, [...(pr.toolIds ?? []), d.id]); }
    if (!existing && d.kind === 'drucker') {
      if (mitListe) { const seite = wartungsseite(d); for (const p of punkte) s.addMaintenance(d.id, p.title, inTagen(p.days), { everyDays: p.days, url: p.url ?? seite?.url }); }
      if (mitAms) s.upsertDevice(neuesAms(id('d'), useStore.getState().devices, d.id));
    }
    s.toast(existing ? `„${name}“ gespeichert` : `${KIND_LABEL[d.kind].split(' ')[0]} „${name}“${mitAms && d.kind === 'drucker' ? ' mit AMS' : ''} angelegt`);
    if (!existing && d.kind === 'ams' && s.spools.some((x) => !x.emptiedAt)) s.openSheet({ kind: 'geraet', deviceId: d.id });   // (its slots wait to be filled)
    else if (!existing && d.kind === 'drucker' && danach) danach();   // (the sheet that waited for a printer stays open and goes on)
    else back();
  };
  const wartend = existing ? s.prints.filter((p) => p.printerId === existing.id && p.status === 'wartend').length : 0;
  const remove = () => {
    if (!existing) return;
    if (wartend && !frage) { setFrage(true); return; }   // (else the hint with „Rückgängig“ is enough)
    const r = s.deleteDevice(existing.id);
    if (!r.ok) { s.toast(r.error ?? 'Löschen nicht möglich'); return; }
    if (projectId) s.openSheet({ kind: 'projektDetail', projectId, tab: 'werkzeuge' }); else if (returnTo) s.openSheet({ kind: 'geraete', tab: returnTo }); else s.closeSheet();
  };
  const ph = PLACEHOLDER[d.kind];
  // locked only while a print really runs on it: a printer that says "druckt" without one would otherwise stay so for ever
  const druckt = d.status === 'druckt' && s.prints.some((p) => p.printerId === d.id && p.status === 'läuft');
  const statuses: Device['status'][] = druckt ? ['druckt'] : [...(d.status === 'druckt' ? (['druckt'] as const) : []), ...STATUS_BY_KIND[d.kind]];
  const modell = <Field label={d.kind === 'werkzeug' ? 'Typ / Hersteller' : 'Modell'}><input className="input" value={d.model} maxLength={80} onChange={(e) => upd({ model: e.target.value })} placeholder={ph[1]} /></Field>;
  const ort = <Field label={d.kind === 'werkzeug' ? 'Aufbewahrungsort' : 'Standort'}><input className="input" value={d.location} maxLength={80} onChange={(e) => upd({ location: e.target.value })} placeholder={ph[2]} /></Field>;
  const status = <Field label="Status"><select className="select" value={d.status} disabled={druckt} onChange={(e) => upd({ status: e.target.value as Device['status'] })}>{statuses.map((x) => <option key={x} value={x}>{x}</option>)}</select></Field>;
  const notizen = <Field label="Notizen"><textarea className="textarea" value={d.notes ?? ''} maxLength={500} onChange={(e) => upd({ notes: e.target.value })} placeholder={d.kind === 'werkzeug' ? 'z. B. verliehen an …' : 'Besonderheiten, Umbauten, Seriennummer …'} /></Field>;
  return (
    <Sheet title={existing ? `${existing.name} bearbeiten` : `${KIND_LABEL[d.kind].split(' ')[0]} anlegen`} icon={<DeviceIcon kind={d.kind} />} onClose={s.closeSheet}
      foot={<><button className="btn btn--primary" onClick={save} disabled={!name}>Speichern</button><button className="btn btn--ghost" onClick={back}>Abbrechen</button>{!name ? <span className="xs muted grund" role="status">{!existing && d.kind === 'drucker' ? 'Tippe dein Modell an.' : 'Name fehlt'}</span> : null}{existing ? <button className="btn btn--ghost btn--danger" style={{ marginLeft: 'auto' }} onClick={remove} aria-label="Löschen" title="Löschen"><ITrash width={13} height={13} /> Löschen</button> : null}</>}>
      {frage ? <div className="rollenfrage" role="alertdialog" aria-label="Gerät löschen"><p>{mehr(wartend, 'wartender Druck ist', 'wartende Drucke sind')} für „{existing?.name}“ geplant und {wartend === 1 ? 'wird' : 'werden'} mit abgebrochen.</p><button className="btn btn--sm btn--danger tippziel" onClick={remove}>Trotzdem löschen</button><button className="btn btn--sm btn--ghost tippziel" onClick={() => setFrage(false)}>Behalten</button></div> : null}
      {!existing ? <Field label="Art" className="feld-wechsel"><Seg value={d.kind} options={[{ v: 'drucker', l: 'Drucker' }, { v: 'ams', l: 'AMS' }, { v: 'trockner', l: 'Trockner' }, { v: 'werkzeug', l: 'Werkzeug' }]} onChange={setKind} /></Field> : null}
      {!existing && d.kind === 'drucker' ? <Field label="Welcher Drucker?"><div className="modellkacheln" role="group" aria-label="Modell">{MODELLE.map((m) => <button key={m.name} type="button" className="modellkachel" aria-pressed={d.model === m.model} onClick={() => waehle(m)}><Druckerbild art={m.bauart} /><b>{m.name}</b></button>)}<button type="button" className="modellkachel" onClick={() => waehle()}><Druckerbild /><b>Anderer</b></button></div></Field> : null}
      <div ref={nameFeld}><Field label="Name"><input className="input" value={d.name} maxLength={60} onChange={(e) => upd({ name: e.target.value })} placeholder={ph[0]} autoFocus={!existing && d.kind === 'werkzeug'} onKeyDown={(e) => { if (e.key === 'Enter') save(); }} /></Field></div>
      {!existing && d.kind === 'drucker' ? <div className="geraet-dazu">
        <label className="geraet-dabei"><input type="checkbox" checked={mitAms} onChange={(e) => setMitAms(e.target.checked)} /><span><b>AMS dabei</b><small>mit vier Slots</small></span></label>
        {punkte.length ? <label className="geraet-dabei"><input type="checkbox" checked={mitListe} onChange={(e) => setMitListe(e.target.checked)} /><span><b>Wartungsliste</b><small>{mehr(punkte.length, 'Punkt', 'Punkte')} des Herstellers, mit Terminen</small></span></label> : null}
      </div> : null}
      {d.kind === 'ams' ? <div className="grid2"><Field label="Gehört zu Drucker"><select className="select" value={d.parentId ?? ''} onChange={(e) => upd({ parentId: e.target.value || undefined })}><option value="">kein Drucker</option>{printers.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></Field><Field label="Anzahl Slots"><Zahlfeld min={1} max={16} value={d.slots?.length ?? 4} onChange={(n) => { if (n !== undefined) setSlotCount(n); }} /></Field></div> : null}
      {d.kind === 'werkzeug' || d.kind === 'trockner' ? <div className="grid2">{modell}{ort}</div> : null}
      {d.kind === 'werkzeug' ? <>{status}{notizen}</> : <details className="rollenetikett rolle-mehr" open={existing ? true : undefined}><summary>Mehr Angaben</summary><div className="rolle-mehr__innen">
        <div className="grid2">
          {d.kind === 'trockner' ? null : <>{modell}{ort}</>}
          {status}
          {d.kind === 'drucker' ? <Field label="Düse"><input className="input" value={d.nozzle ?? ''} maxLength={40} onChange={(e) => upd({ nozzle: e.target.value || undefined })} placeholder="0,4 mm" /></Field> : null}
          {d.kind === 'drucker' ? <Field label="Leistung im Druck (W)"><Zahlfeld min={0} step={10} value={d.wattage} placeholder={`leer: ${s.settings.printerWatts} W`} onChange={(n) => upd({ wattage: n === undefined ? undefined : Math.max(0, n) })} /></Field> : null}
          <Field label="Betriebsstunden"><Zahlfeld min={0} step={1} leer={0} stellen={1} value={Number.isFinite(d.hoursTotal) ? d.hoursTotal : 0} onChange={(n) => upd({ hoursTotal: Math.max(0, n ?? 0) })} /></Field>
          {d.kind === 'drucker' && (bambu.devices.length > 0 || d.bambuId) ? <Field label="Drucker bei Bambu"><select className="select" value={d.bambuId ?? ''} onChange={(e) => upd({ bambuId: e.target.value || undefined })}><option value="">nicht verknüpft</option>{d.bambuId && !bambu.devices.some((x) => x.id === d.bambuId) ? <option value={d.bambuId}>verknüpft (gerade nicht erreichbar)</option> : null}{bambu.devices.map((x) => <option key={x.id} value={x.id}>{x.name}{x.model ? ` · ${x.model}` : ''}</option>)}</select></Field> : null}
        </div>
        <Field label="Wartungsseite des Herstellers"><input className="input" type="url" inputMode="url" value={d.maintenanceUrl ?? ''} maxLength={500} placeholder={wartungsseite({ name: d.name, model: d.model })?.url ?? 'https://…'} onChange={(e) => upd({ maintenanceUrl: e.target.value || undefined })} /></Field>
        {d.kind === 'drucker' ? <label className="row small" style={{ cursor: 'pointer' }}><input type="checkbox" checked={isDefault} onChange={(e) => setIsDefault(e.target.checked)} /> Standarddrucker für neue Drucke</label> : null}
        {d.status === 'druckt' && !druckt ? <span className="xs muted">Auf diesem Drucker läuft kein eingetragener Druck. Stell ihn auf „bereit“, dann lässt sich der nächste starten.</span> : null}
        {druckt ? <span className="xs muted">Der Status wechselt automatisch zurück, sobald das Ergebnis des laufenden Drucks gebucht ist.</span> : null}
        {notizen}
      </div></details>}
    </Sheet>
  );
}

/** Übersicht aller Geräte und Werkzeuge: anlegen, bearbeiten, Status setzen. */
export function GeraeteSheet({ tab: initial }: { tab?: 'geraete' | 'werkzeuge' }) {
  const s = useStore();
  const [tab, setTab] = useState<'geraete' | 'werkzeuge'>(initial ?? 'geraete');
  const machines = s.devices.filter((d) => d.kind !== 'werkzeug').sort((a, b) => ['drucker', 'ams', 'trockner'].indexOf(a.kind) - ['drucker', 'ams', 'trockner'].indexOf(b.kind) || a.name.localeCompare(b.name, 'de'));
  const tools = s.devices.filter((d) => d.kind === 'werkzeug').sort((a, b) => a.name.localeCompare(b.name, 'de'));
  const add = (deviceKind: DeviceKind) => s.openSheet({ kind: 'geraetForm', deviceKind, returnTo: tab });
  return (
    <Sheet title="Geräte & Werkzeuge" icon={<IPrinter />} onClose={s.closeSheet} sofort
      foot={tab === 'geraete' ? <><button className="btn btn--primary" onClick={() => add('drucker')}><IPlus width={13} height={13} /> Drucker</button><button className="btn" onClick={() => add('ams')}><IPlus width={13} height={13} /> AMS</button><button className="btn" onClick={() => add('trockner')}><IPlus width={13} height={13} /> Trockner</button></> : <button className="btn btn--primary" onClick={() => add('werkzeug')}><IPlus width={13} height={13} /> Werkzeug anlegen</button>}>
      <div className="tabs"><button aria-pressed={tab === 'geraete'} className={tab === 'geraete' ? 'on' : ''} onClick={() => setTab('geraete')}>Drucker &amp; Geräte ({machines.length})</button><button aria-pressed={tab === 'werkzeuge'} className={tab === 'werkzeuge' ? 'on' : ''} onClick={() => setTab('werkzeuge')}>Werkzeuge ({tools.length})</button></div>
      {tab === 'geraete' ? (
        <div className="list">
          {machines.length === 0 ? <p className="muted small">Noch kein Gerät angelegt. Leg zuerst deinen Drucker an, danach kannst du Drucke planen.</p> : machines.map((d) => (
            <div key={d.id} className="item" style={{ padding: '6px 8px' }}>
              <span className="dot" style={{ background: STATUS_COLOR[d.status] ?? '#8a8f96' }} />
              <button className="grow col dev-row" style={{ gap: 0 }} onClick={() => s.openSheet({ kind: 'geraet', deviceId: d.id })}>
                <span className="row" style={{ gap: 6 }}><b className="small">{d.name}</b>{d.name === KIND_LABEL[d.kind].split(' ')[0] ? null : <span className="pill xs">{KIND_LABEL[d.kind].split(' ')[0]}</span>}{s.settings.defaultPrinterId === d.id ? <span className="pill xs pill--acc">Standard</span> : null}</span>
                <span className="xs muted ellipsis">{[d.model, d.location, d.status].filter(Boolean).join(' · ')}</span>
              </button>
              <button className="btn btn--sm btn--ghost tippziel" onClick={() => s.openSheet({ kind: 'geraetForm', deviceId: d.id, returnTo: 'geraete' })}>Bearbeiten</button>
            </div>
          ))}
        </div>
      ) : (
        <div className="list">
          {tools.length === 0 ? <p className="muted small">Noch kein Werkzeug angelegt. Werkzeuge kannst du danach in jedem Projekt zuordnen.</p> : tools.map((t) => (
            <div key={t.id} className="item zeile2" style={{ padding: '6px 8px' }}>
              <span className="dot" style={{ background: STATUS_COLOR[t.status] ?? '#8a8f96' }} />
              <button className="grow col dev-row" style={{ gap: 0 }} onClick={() => s.openSheet({ kind: 'geraetForm', deviceId: t.id, returnTo: 'werkzeuge' })}>
                <b className="small">{t.name}</b><span className="xs muted ellipsis">{[t.model, t.location, t.notes].filter((x) => x && x !== '–').join(' · ') || 'ohne Angaben'}</span>
              </button>
              <span className="zeile2__taten"><Sofortwahl className="select wahl-klein" style={{ width: 'auto' }} value={t.status} aria-label={`Status ${t.name}`} onWahl={(x) => s.setToolStatus(t.id, x as Device['status'])}>{STATUS_BY_KIND.werkzeug.map((x) => <option key={x} value={x}>{x}</option>)}</Sofortwahl>
              <button className="btn btn--sm btn--ghost" onClick={() => s.openSheet({ kind: 'geraetForm', deviceId: t.id, returnTo: 'werkzeuge' })}>Bearbeiten</button></span>
            </div>
          ))}
        </div>
      )}
      <span className="xs faint">Geräte und Werkzeuge gehören zu dieser Werkstatt. Bist du angemeldet, stehen sie auf allen deinen Geräten.</span>
    </Sheet>
  );
}
