import { useState } from 'react';
import { useStore, activeProjects } from '../store';
import { navigate } from '../router';
import { Sheet } from '../ui/Sheet';
import { Field, Seg } from '../ui/Glass';
import { ICal, ICheck, IDownload } from '../ui/Icons';
import { fmtLongDate, id } from '../lib/format';
import { useNow } from '../lib/time';
import { tagwahl, terminFelder, terminStart, terminZeit, vorbei } from '../lib/termin';
import { ERINNERT_TAGE, tagAbstand } from '../lib/heuteplan';
import { kalenderdatei, kalendername } from '../lib/kalender';
import type { Appointment } from '../types';

const ARTEN: { v: Appointment['kind']; l: string }[] = [{ v: 'termin', l: 'Termin' }, { v: 'erinnerung', l: 'Erinnerung' }];

/** Hands the browser a file it opens or saves (the calendar of the computer or phone takes it from there). */
function speichereDatei(name: string, inhalt: string) {
  const url = URL.createObjectURL(new Blob([inhalt], { type: 'text/calendar;charset=utf-8' })); const a = document.createElement('a');
  a.href = url; a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/**
 * An appointment or a reminder: new (from the band of the day, its hour is the one that was tapped; from the search; from the
 * phone), or one that exists. Saving, deleting and „Erledigt“ carry „Rückgängig“ (src/store.ts). Day and hour: src/lib/termin.ts,
 * where it then shows: src/lib/heuteplan.ts (`terminLage`), the calendar file: src/lib/kalender.ts.
 */
export function TerminSheet({ terminId, at }: { terminId?: string; at?: number }) {
  const s = useStore(); const now = useNow('minute');
  const alt = terminId ? s.appointments.find((x) => x.id === terminId) : undefined;
  const [d, setD] = useState(() => ({ title: alt?.title ?? '', kind: alt?.kind ?? ('termin' as Appointment['kind']), projectId: alt?.projectId ?? '', ...(alt ? terminFelder(alt) : terminStart(new Date(), at)) }));
  if (terminId && !alt) return <Sheet title="Termin" icon={<ICal />} onClose={s.closeSheet}><p className="small">Diesen Termin gibt es nicht mehr.</p></Sheet>;
  const zeit = terminZeit(d), wort = d.kind === 'erinnerung' ? 'Erinnerung' : 'Termin';
  const projekte = activeProjects(s.projects).filter((p) => !p.isTemplate || p.id === d.projectId), projekt = s.projects.find((p) => p.id === d.projectId && !p.deletedAt);
  const verschoben = !alt || (!!zeit && (zeit.at !== alt.at || !!zeit.allDay !== !!alt.allDay));
  const grund = !d.title.trim() ? 'Titel fehlt' : !zeit ? 'Tag fehlt' : verschoben && vorbei(d, now) ? 'Die Zeit ist schon vorbei' : '';
  const tag = zeit ? new Date(`${d.tag}T12:00:00`) : undefined;
  const speichern = () => {
    if (grund || !zeit) return;
    // (moved to a new time a reminder that was ticked is open again)
    s.upsertTermin({ ...(alt ?? { id: id('a') }), title: d.title.trim(), kind: d.kind, projectId: d.projectId || undefined, ...zeit, doneAt: verschoben ? undefined : alt?.doneAt });
    s.closeSheet();
  };
  return (
    <Sheet title={alt ? `${wort} ändern` : `${wort} eintragen`} icon={<ICal />} onClose={s.closeSheet}
      foot={<><button className="btn btn--primary" disabled={!!grund} onClick={speichern}>Speichern</button><button className="btn btn--ghost" onClick={s.closeSheet}>Abbrechen</button>{grund ? <span className="xs muted grund" role="status">{grund}</span> : null}</>}>
      <Field label="Titel"><input className="input" value={d.title} maxLength={120} autoFocus={!alt} enterKeyHint="done" placeholder="z. B. Paket abholen" onChange={(e) => setD({ ...d, title: e.target.value })} onKeyDown={(e) => { if (e.key === 'Enter' && !e.nativeEvent.isComposing && !e.repeat) { e.preventDefault(); speichern(); } }} /></Field>
      <Field label="Art"><Seg value={d.kind} options={ARTEN} onChange={(kind) => setD({ ...d, kind })} /></Field>
      <div className="field" role="group" aria-label="Tag wählen">
        <div className="pills pills--frei termin-tage">{tagwahl(now).map((w) => <button key={w.tag} type="button" className={`pill${d.tag === w.tag ? ' pill--on' : ''}`} aria-pressed={d.tag === w.tag} onClick={() => setD({ ...d, tag: w.tag })}>{w.wort}</button>)}</div>
      </div>
      <div className="grid2 termin-wann">
        <Field label="Tag"><input className="input" type="date" value={d.tag} onChange={(e) => setD({ ...d, tag: e.target.value })} /></Field>
        <div className="field"><label htmlFor="termin-zeit">Uhrzeit</label><div className="termin-zeit"><input id="termin-zeit" className="input" type="time" value={d.zeit} onChange={(e) => setD({ ...d, zeit: e.target.value })} /><button type="button" className={`pill${d.zeit ? '' : ' pill--on'}`} aria-pressed={!d.zeit} onClick={() => setD({ ...d, zeit: d.zeit ? '' : terminStart(new Date()).zeit })}>Ganzer Tag</button></div></div>
      </div>
      <p className="small muted termin-satz" role="status">{tag ? `${tagAbstand(new Date(tag.getFullYear(), tag.getMonth(), tag.getDate()).getTime(), now).replace(/^./, (c) => c.toUpperCase())}, ${fmtLongDate(tag)}${d.zeit ? `, ${d.zeit} Uhr` : ''}.` : 'Wähl einen Tag.'}{d.kind === 'erinnerung' ? ` Bleibt auf Heute, bis du sie abhakst, höchstens ${ERINNERT_TAGE} Tage.` : ''}</p>
      {projekte.length || projekt ? <Field label="Projekt"><select className="select" value={projekt ? d.projectId : ''} onChange={(e) => setD({ ...d, projectId: e.target.value })}><option value="">ohne Projekt</option>{projekte.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}{projekt && !projekte.includes(projekt) ? <option value={projekt.id}>{projekt.name}</option> : null}</select></Field> : null}
      {alt ? (
        <div className="termin-taten">
          {alt.kind === 'erinnerung' && !alt.doneAt ? <button type="button" className="btn btn--sm" onClick={() => { s.tickTermin(alt.id); s.closeSheet(); }}><ICheck width={14} height={14} aria-hidden /> Erledigt</button> : null}
          <button type="button" className="btn btn--sm" data-lesen="frei" title="Eine Kalenderdatei (.ics) mit dem gespeicherten Termin" onClick={() => speichereDatei(kalendername(alt.title), kalenderdatei({ ...alt, erinnerung: alt.kind === 'erinnerung', notiz: s.projects.find((p) => p.id === alt.projectId)?.name }, Date.now()))}><IDownload width={14} height={14} aria-hidden /> In den Kalender</button>
          {projekt && alt.projectId === projekt.id ? <button type="button" className="btn btn--sm" data-lesen="frei" onClick={() => { s.closeSheet(); navigate({ world: projekt.archivedAt ? 'archiv' : 'projekte', projectId: projekt.id }); }}>Projekt öffnen</button> : null}
          <button type="button" className="btn btn--sm btn--ghost btn--danger" onClick={() => { s.deleteTermin(alt.id); s.closeSheet(); }}>Löschen</button>
        </div>
      ) : null}
    </Sheet>
  );
}
