import { ueberfaellig } from '../lib/tagwerk';
/**
 * Wartung eines Geräts als Checkliste: abhaken, dazuschreiben womit (Mittel, Werkzeug), und für das Wie auf die Seite des Herstellers
 * gehen (src/lib/wartung.ts). Abgehakte Punkte bleiben als Protokoll stehen; ein wiederkehrender Punkt bekommt beim Abhaken seinen
 * nächsten Termin (Store: `toggleMaintenance`).
 */
import { useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { useStore } from '../store';
import { useNow } from '../lib/time';
import { fmtDate, relTime } from '../lib/format';
import { tagText } from '../lib/termin';
import { wartungsseite, wartungspunkte, ABSTAND, abstandText } from '../lib/wartung';
import { seitText, seitWartung } from '../lib/wartungsplan';
import { Check, Field } from './Glass';
import { Wartungsbegleiter } from './Wartungsbegleiter';
import { ITrash } from './Icons';
import type { Device, MaintenanceItem } from '../types';

const inDays = (n: number) => new Date(Date.now() + n * 86400_000).toISOString();
/** The day a week from now as the calendar on the wall has it (its UTC day was yesterday's until one o'clock at night). */
const inEinerWoche = () => { const d = new Date(); return tagText(new Date(d.getFullYear(), d.getMonth(), d.getDate() + 7)); };

export function WartungFeld({ d }: { d: Device }) {
  const a = useStore(useShallow((s) => ({ add: s.addMaintenance, set: s.setMaintenance, toggle: s.toggleMaintenance, del: s.deleteMaintenance, toast: s.toast })));
  const now = useNow(60_000).getTime();
  const prints = useStore((s) => s.prints);
  const [title, setTitle] = useState(''); const [due, setDue] = useState(inEinerWoche); const [every, setEvery] = useState(0); const [alle, setAlle] = useState(false);
  const seite = wartungsseite(d); const vorlage = wartungspunkte(d).filter((p) => !d.maintenance.some((m) => m.title === p.title));
  const offen = d.maintenance.filter((m) => !m.done).sort((x, y) => x.due.localeCompare(y.due));
  const fertig = d.maintenance.filter((m) => m.done).sort((x, y) => (y.doneAt ?? y.due).localeCompare(x.doneAt ?? x.due));
  const add = () => { const t = title.trim(); if (!t) return; a.add(d.id, t, new Date(`${due || inEinerWoche()}T12:00:00`).toISOString(), { everyDays: every || undefined }); setTitle(''); };
  // (round 3) the makers count spools and hours, the app knows only days: beside an open point of a printer stands what it printed since
  const seit = (m: MaintenanceItem) => (m.done || d.kind !== 'drucker' ? undefined : seitText(seitWartung(m, d.maintenance, prints, d.id, now)));
  const punkt = (m: MaintenanceItem) => (
    <div key={m.id} className="wartung__punkt">
      <div className="row small" style={{ gap: 8 }}>
        <Check on={m.done} label={`${m.title}: ${m.done ? 'wieder öffnen' : 'als erledigt markieren'}`} onClick={() => a.toggle(d.id, m.id)} />
        <span className="grow" style={{ minWidth: 0 }}>{m.title}{m.url ? <> <a className="link xs" href={m.url} target="_blank" rel="noreferrer noopener" title="Anleitung des Herstellers in einem neuen Fenster">Anleitung ↗</a></> : null}</span>
        {m.everyDays ? <span className="xs muted" title="Beim Abhaken entsteht der nächste Termin">{abstandText(m.everyDays)}</span> : null}
        <span className={`xs ${ueberfaellig(m, now) ? 'pill pill--warn' : 'muted'}`}>{m.done ? `erledigt ${m.doneAt ? `am ${fmtDate(m.doneAt)}` : ''}` : relTime(m.due, now)}</span>
        <button className="btn btn--icon btn--ghost" style={{ width: 22, height: 22 }} aria-label={`Wartung „${m.title}“ löschen`} title="Löschen" onClick={() => a.del(d.id, m.id)}><ITrash width={11} height={11} /></button>
      </div>
      {seit(m) ? <span className="xs muted wartung__seit">{seit(m)}</span> : null}
      <input className="input wartung__womit" value={m.note ?? ''} maxLength={200} placeholder="Womit? z. B. Ölspray, Fett, Werkzeug" aria-label={`Womit „${m.title}“ erledigt wurde`} onChange={(e) => a.set(d.id, m.id, { note: e.target.value || undefined })} />
    </div>
  );
  return (
    <>
    <Field label="Was ansteht">
      {seite ? <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}><a className="btn btn--sm" href={seite.url} target="_blank" rel="noreferrer noopener">Wartungsseite des Herstellers ↗</a><span className="xs muted ellipsis" style={{ minWidth: 0 }}>{seite.seite}{seite.eigen ? '' : ' (englisch)'}</span></div>
        : <span className="xs muted">Zu diesem Modell ist keine Wartungsseite hinterlegt. Unter „Bearbeiten“ kannst du den Link des Herstellers eintragen.</span>}
      {offen.length === 0 ? <span className="xs muted">{fertig.length ? 'Alles erledigt.' : 'Noch keine Punkte auf der Liste.'}</span> : offen.map(punkt)}
      {vorlage.length && seite && !seite.eigen ? <div className="col" style={{ gap: 4 }}><button className="btn btn--sm" style={{ alignSelf: 'flex-start' }} onClick={() => { for (const p of vorlage) a.add(d.id, p.title, inDays(p.days), { everyDays: p.days, url: p.url ?? seite.url }); a.toast(`${vorlage.length} Punkte angelegt`); }}>Liste des Herstellers übernehmen ({vorlage.length} Punkte)</button><span className="xs muted">Nur die Punkte und ihr Abstand. Wie es geht und womit, steht auf der Seite des Herstellers; dort bitte auch die Abstände gegenlesen.</span></div> : null}
      <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
        <input className="input grow" style={{ minWidth: 160 }} placeholder="Eigener Punkt, z. B. Düse prüfen" value={title} maxLength={80} onChange={(e) => setTitle(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') add(); }} />
        <input className="input" type="date" style={{ width: 140 }} value={due} aria-label="Fällig am" onChange={(e) => setDue(e.target.value)} />
        <select className="select" style={{ width: 150 }} value={every} aria-label="Wiederholung" onChange={(e) => setEvery(Number(e.target.value))}>{ABSTAND.map(([n, t]) => <option key={n} value={n}>{t}</option>)}</select>
        <button className="btn btn--sm" disabled={!title.trim()} onClick={add}>Hinzufügen</button>
      </div>
      {fertig.length ? <div className="col" style={{ gap: 2 }}>
        <button className="link xs" type="button" style={{ alignSelf: 'flex-start' }} aria-expanded={alle} onClick={() => setAlle(!alle)}>{alle ? 'Protokoll ausblenden' : `Protokoll: ${fertig.length} erledigt`}</button>
        {alle ? fertig.slice(0, 30).map(punkt) : null}
      </div> : null}
    </Field>
    {/* one block: the list first, what one needs now and then (step by step, spare parts) behind one line below it */}
    <Wartungsbegleiter d={d} now={now} />
    </>
  );
}
