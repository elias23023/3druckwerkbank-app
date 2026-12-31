import { Modellansicht } from '../ui/Modellansicht';
import { Projektaufgabe } from '../ui/Projektaufgabe';
import { Projekttagebuch } from '../ui/Projekttagebuch';
import { fuell } from '../ui/lichtspur';
import { useEffect, useRef, useState } from 'react';
import { CHECKLISTS, type FileRef, type Project } from '../types';
import { useStore, suggestedProgress, availableGrams } from '../store';
import { weich, leer } from '../ui/gehen';
import { Sheet } from '../ui/Sheet';
import { Check, Progress, Stack } from '../ui/Glass';
import { IPlus, IUp, IDown, IFlag, ICheck, IGit, IPrinter, IFile, ILayers, IHistory, ISkip, ISparkle, IImage, IWrench, ITrash } from '../ui/Icons';
import { fmtDate, fmtDuration, fmtGrams, relTime, id, nowIso, resultLabel } from '../lib/format';
import { tipp } from '../ui/tipp';
import { useNow } from '../lib/time';
import { projektBedarf, bedarfSatz } from '../lib/bedarf';
import { useProjektdrucke } from '../ui/Projektdrucke';
import { projektbilanz, bilanzZeile, druckStunden } from '../lib/buchung';
import { BILANZ_FORMAT } from '../ui/Bilanz';
import { leserJetzt, leserSatz } from '../lib/lesen';
import { useNurLesen } from '../ui/Lesen';

export type DetailTab = 'meilensteine' | 'aufgaben' | 'versionen' | 'drucke' | 'dateien' | 'material' | 'werkzeuge' | 'notizen' | 'historie';
export const TABS: { id: DetailTab; label: string; icon: React.ReactNode }[] = [
  { id: 'meilensteine', label: 'Meilensteine', icon: <IFlag /> }, { id: 'aufgaben', label: 'Aufgaben', icon: <ICheck /> }, { id: 'versionen', label: 'Versionen', icon: <IGit /> }, { id: 'drucke', label: 'Drucke', icon: <IPrinter /> },
  { id: 'dateien', label: 'Dateien', icon: <IFile /> }, { id: 'material', label: 'Material', icon: <ILayers /> }, { id: 'werkzeuge', label: 'Werkzeuge', icon: <IWrench /> }, { id: 'notizen', label: 'Notizen', icon: <ISparkle /> }, { id: 'historie', label: 'Tagebuch', icon: <IHistory /> },
];
export const VSTAT: Record<string, string> = { aktuell: 'pill--on', beste: 'pill--ok', final: 'pill--acc', verworfen: '' };

export function MilestonesFull({ p }: { p: Project }) {
  const s = useStore(); const [newMs, setNewMs] = useState('');
  const sug = suggestedProgress(p); const ms = [...p.milestones].sort((a, b) => a.order - b.order);
  return (
    <>
      <div className="row small"><span className="grow">Fortschritt {p.progress} %{p.progressManual ? ' (manuell)' : ''} · Vorschlag {sug} %</span>{p.progressManual ? <button className="btn btn--sm btn--ghost tippziel" onClick={() => s.setProgress(p.id, sug, false)}>Auto</button> : null}</div>
      <input data-sofort className="range" type="range" style={fuell(p.progress, 0, 100)} min={0} max={100} value={p.progress} onChange={(e) => s.setProgress(p.id, Number(e.target.value))} aria-label="Fortschritt korrigieren" />
      <div className="list">
        {ms.map((m, i) => (
          <div key={m.id} className="item zeile2" style={{ padding: '6px 8px' }}>
            <Check on={m.done} skip={m.skipped} onClick={() => s.setMilestone(p.id, m.id, { done: !m.done, skipped: false })} />
            <span className="grow small zeile2__titel" style={{ textDecoration: m.skipped ? 'line-through' : undefined }}>{m.title}</span>
            <span className="zeile2__taten">
            <button className="btn btn--icon btn--ghost" style={{ width: 24, height: 24 }} title="Überspringen" aria-label="Überspringen" onClick={() => s.setMilestone(p.id, m.id, { skipped: !m.skipped, done: false })}><ISkip width={12} height={12} /></button>
            <button className="btn btn--icon btn--ghost" style={{ width: 24, height: 24 }} disabled={i === 0} aria-label="Nach oben" onClick={() => s.moveMilestone(p.id, m.id, -1)}><IUp width={12} height={12} /></button>
            <button className="btn btn--icon btn--ghost" style={{ width: 24, height: 24 }} disabled={i === ms.length - 1} aria-label="Nach unten" onClick={() => s.moveMilestone(p.id, m.id, 1)}><IDown width={12} height={12} /></button>
            </span>
          </div>
        ))}
      </div>
      <input className="input" placeholder="Neuer Meilenstein … (Enter)" value={newMs} onChange={(e) => setNewMs(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && newMs.trim()) { s.addMilestone(p.id, newMs.trim()); setNewMs(''); } }} />
    </>
  );
}

export function TasksFull({ p }: { p: Project }) {
  const s = useStore();
  const tasks = s.tasks.filter((t) => t.projectId === p.id).sort((a, b) => a.order - b.order);
  return (
    <>
      <Projektaufgabe key={p.id} projectId={p.id} />
      <div className="list">
        {tasks.length === 0 ? <p {...leer()} className="muted small">Keine Aufgaben.</p> : tasks.map((t, i) => (
          <div key={t.id} {...weich(t.id)} className="item zeile2" style={{ padding: '6px 8px' }}>
            <Check on={t.done} skip={t.skipped} onClick={() => s.toggleTask(t.id)} />
            <span className={`grow small ellipsis zeile2__titel${t.done || t.skipped ? ' muted' : ''}`}
              style={{ textDecoration: t.skipped ? 'line-through' : undefined }}>
              {t.title}{t.kind !== 'allgemein' ? <span className="xs muted"> · {t.kind}</span> : null}
            </span>
            <span className="zeile2__taten">
            <button className="btn btn--icon btn--ghost" style={{ width: 24, height: 24 }} title="Überspringen" aria-label="Überspringen" onClick={() => s.skipTask(t.id)}><ISkip width={12} height={12} /></button>
            <button className="btn btn--icon btn--ghost" style={{ width: 24, height: 24 }} disabled={i === 0} aria-label="Nach oben" onClick={() => s.moveTask(t.id, -1)}><IUp width={12} height={12} /></button>
            <button className="btn btn--icon btn--ghost" style={{ width: 24, height: 24 }} disabled={i === tasks.length - 1} aria-label="Nach unten" onClick={() => s.moveTask(t.id, 1)}><IDown width={12} height={12} /></button>
            <button className="btn btn--icon btn--ghost" style={{ width: 24, height: 24 }} title="Löschen" aria-label={`Aufgabe „${t.title}“ löschen`} onClick={() => s.deleteTask(t.id)}><ITrash width={12} height={12} /></button>
            </span>
          </div>
        ))}
      </div>
      <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}><span className="xs muted">Checkliste einfügen:</span>{Object.entries(CHECKLISTS).map(([k, items]) => <button key={k} className="pill xs tippziel" onClick={() => { s.addTasks(p.id, items.filter((t) => !tasks.some((x) => x.title === t)), k === 'Nachbearbeitung' ? 'nacharbeit' : 'druck'); s.toast(`Checkliste „${k}“ eingefügt`); }}>+ {k} ({items.length})</button>)}</div>
      <span className="xs faint">Nicht zutreffende Punkte überspringen statt abhaken; eine leere Liste hat keinen Fortschritt.</span>
    </>
  );
}

export function VersionsFull({ p }: { p: Project }) {
  const s = useStore(); const [cmp, setCmp] = useState<string[]>([]);
  const toggleCmp = (vid: string) => setCmp((c) => (c.includes(vid) ? c.filter((x) => x !== vid) : [...c.slice(-1), vid]));
  const cmpV = cmp.map((vid) => p.versions.find((v) => v.id === vid)!).filter(Boolean);
  return (
    <>
      <div className="list">
        {p.versions.length === 0 ? <p className="muted small">Noch keine Version.</p> : p.versions.map((v) => (
          <div key={v.id} className={`item item--click zeile2${cmp.includes(v.id) ? ' item--on' : ''}`} style={{ padding: '6px 8px' }} {...tipp(() => toggleCmp(v.id))} aria-pressed={cmp.includes(v.id)} aria-label={`${v.label} vergleichen`}>
            <div className="grow col" style={{ gap: 2 }}>
              <div className="row"><b className="small">{v.label}</b><span className="xs faint" style={{ marginLeft: 'auto' }}>{fmtDate(v.createdAt)}</span></div>
              <span className="xs muted">{v.changes.join(' · ')}{v.dims ? ` · ${v.dims}` : ''}{v.material ? ` · ${v.material}` : ''}</span>
            </div>
            <span className="zeile2__taten"><select data-sofort className="select wahl-klein" style={{ width: 'auto' }} value={v.status} onClick={(e) => e.stopPropagation()} onChange={(e) => s.setVersionStatus(p.id, v.id, e.target.value as typeof v.status)} aria-label={`Status von ${v.label}`}><option value="aktuell">aktuell</option><option value="beste">beste</option><option value="final">final</option><option value="verworfen">verworfen</option></select>
            <button className="btn btn--sm btn--ghost" onClick={(e) => { e.stopPropagation(); s.openSheet({ kind: 'version', projectId: p.id, versionId: v.id }); }}>Bearbeiten</button></span>
          </div>
        ))}
      </div>
      <div className="row"><button className="btn btn--sm tippziel" onClick={() => s.openSheet({ kind: 'version', projectId: p.id })}><IPlus width={12} height={12} /> Version anlegen</button><span className="xs faint">{cmp.length === 2 ? 'Vergleich:' : 'Zwei Versionen wählen, um sie zu vergleichen'}</span></div>
      {cmpV.length === 2 ? (
        <div className="grid2 small versionsvergleich">
          {cmpV.map(v => (
            <div key={v.id} className="col">
              <b>{v.label} <span className={`pill xs ${VSTAT[v.status]}`}>{v.status}</span></b>
              <span className="xs muted">Maße: {v.dims ?? '–'}</span>
              <span className="xs muted">Material: {v.material ?? '–'}</span>
              <span className="xs muted">Einstellungen: {v.settings ?? '–'}</span>
              <span className="xs">
                {v.changes.map(c => {
                  const common = cmpV.every(o => o.changes.includes(c));
                  return <span key={c} className={common ? 'pill xs' : 'pill xs versionsunterschied'}>{c}</span>;
                })}
              </span>
              {v.notes ? <span className="xs">{v.notes}</span> : null}
            </div>
          ))}
        </div>
      ) : null}
    </>
  );
}

export function PrintsFull({ p }: { p: Project }) {
  const s = useStore(); const now = useNow(10_000); const t = Math.max(now.getTime(), Date.now());   // (the clock ticks every ten seconds: what was booked since then counts too)
  const drucke = useProjektdrucke(p.id, now);   // (a running print with the numbers its printer reports, as on the page of the project)
  // what the project has cost so far: the same reckoning the report of the closing writes down (src/lib/buchung.ts)
  const kosten = bilanzZeile(projektbilanz(p.id, s.prints, s.spools, s.devices, s.settings), BILANZ_FORMAT);
  return (
    <>
      {kosten ? <p className="small projekt-bilanz" title="Gebuchte Drucke: Material nach dem Preis der Rolle, Strom nach Druckzeit und Leistung des Druckers (Schätzung)">{kosten}</p> : null}
      <div className="list">
        {drucke.length === 0 ? <p className="muted small">Noch kein Druck.</p> : drucke.map(({ pr, pct, stand }) => (
          <div key={pr.id} className="item item--click" style={{ padding: '6px 8px' }} {...tipp(() => s.openSheet({ kind: 'druck', printId: pr.id }))}>
            <div className="grow col" style={{ gap: 2 }}>
              <div className="row"><span className="small ellipsis grow">{pr.name}</span><span className={`pill xs ${pr.status === 'läuft' ? 'pill--acc' : pr.result === 'erfolg' ? 'pill--ok' : pr.result === 'fehldruck' ? 'pill--bad' : pr.result === 'nacharbeit' ? 'pill--warn' : ''}`}>{pr.status === 'fertig' ? resultLabel(pr.result) || 'fertig' : pr.status}</span></div>
              {pr.status === 'läuft' ? <><Progress value={pct ?? 0} /><span className="xs muted">{Math.round(pct ?? 0)} %{stand ? ` · ${stand}` : ''}</span></> : <span className="xs muted">{pr.kind === 'test' ? 'Testdruck' : 'Finaldruck'} · {s.devices.find((d) => d.id === pr.printerId)?.name ?? 'Drucker'} · {fmtDuration(pr.status === 'fertig' || pr.status === 'abgebrochen' ? druckStunden(pr) * 60 : pr.estimatedMinutes)} · {pr.gramsUsed ?? (pr.status === 'abgebrochen' ? 0 : pr.gramsPlanned)} g{pr.finishedAt ? ` · ${relTime(pr.finishedAt, t)}` : ''}{pr.notes ? ` · ${pr.notes}` : ''}</span>}
            </div>
          </div>
        ))}
      </div>
      {p.archivedAt ? <span className="xs muted">Archiviert: Für einen neuen Druck das Projekt wieder öffnen.</span> : <button className="btn btn--sm tippziel" style={{ alignSelf: 'flex-start' }} onClick={() => s.openSheet({ kind: 'neuerDruck', projectId: p.id })}><IPlus width={12} height={12} /> Neuen Druck planen</button>}
    </>
  );
}

/** Mit Konto landen Fotos und Dateien als echte Dateien auf dem Server, sonst als kleines Bild im Browser. */
const upload = async (file: Blob, name: string) => (await import('../lib/live')).uploadFile(file, name);
/** The server is not there (no network, or it is down), as opposed to a server that says no. */
const serverFehlt = (e: unknown) => { const x = e as { kind?: string; status?: number } | null; return x?.kind === 'netz' || e instanceof TypeError || (x?.status ?? 0) >= 500; };
const KIND: Record<string, FileRef['kind']> = { stl: 'stl', '3mf': '3mf', mp4: 'zeitraffer', webm: 'zeitraffer', mov: 'zeitraffer' };

export function useAddPhoto(p: Project) {
  const s = useStore();
  return (file: File) => {
    // (a member who only reads: said before the picture is read and sent, not after the server refused it)
    const nur = leserJetzt(); if (nur) { s.toast(leserSatz(nur)); return; }
    const url = URL.createObjectURL(file); const img = new Image();
    img.onerror = () => { URL.revokeObjectURL(url); s.toast('Das Bild konnte nicht gelesen werden.'); };
    img.onload = async () => {
      const draw = (max: number) => { const c = document.createElement('canvas'); const k = Math.min(1, max / Math.max(img.width, img.height)); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k); c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height); return c; };
      const add = (dataUrl: string, size: number) => { s.addFile(p.id, { id: id('f'), name: file.name, kind: 'foto', createdAt: nowIso(), dataUrl, size }); s.addHistory(p.id, 'notiz', `Foto hinzugefügt: ${file.name}`); };
      try {
        const big = await new Promise<Blob | null>((ok) => draw(2000).toBlob(ok, 'image/jpeg', .86));
        // Without a network the picture is kept in the browser, small, as without an account. The sync makes a file of it later (`moveNext`, src/lib/live.ts).
        let weg = false; const up = big ? await upload(big, file.name).catch((e: unknown) => { if (!serverFehlt(e)) throw e; weg = true; return null; }) : null;
        if (up) add(up.url, up.size); else add(draw(640).toDataURL('image/jpeg', .8), file.size);
        if (weg) s.toast('Keine Verbindung. Das Foto ist verkleinert gespeichert.');
      } catch (e) { s.toast(e instanceof Error ? e.message : 'Das Foto konnte nicht gespeichert werden.'); }
      URL.revokeObjectURL(url);
    };
    img.src = url;
  };
}
export function useAddFile(p: Project) {
  const s = useStore();
  return async (file: File) => {
    const nur = leserJetzt(); if (nur) { s.toast(leserSatz(nur)); return; }   // (as above: before anything is sent)
    if (file.size > 25 * 1024 * 1024) { s.toast('Die Datei ist zu groß (über 25 MB).'); return; }
    try {
      const up = await upload(file, file.name);
      if (!up) { s.toast('Dateien lassen sich nur speichern, wenn du angemeldet und verbunden bist.'); return; }
      const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
      s.addFile(p.id, { id: id('f'), name: file.name, kind: up.image ? 'foto' : KIND[ext] ?? 'sonstiges', createdAt: nowIso(), ...(up.image ? { dataUrl: up.url } : {}), url: up.url, size: up.size });
      s.addHistory(p.id, 'notiz', `Datei hinzugefügt: ${file.name}`);
    } catch (e) { s.toast(serverFehlt(e) ? `Keine Verbindung. „${file.name}“ wurde nicht gespeichert, versuche es später noch einmal.` : e instanceof Error ? e.message : 'Die Datei konnte nicht hochgeladen werden.'); }
  };
}

export function FilesFull({ p }: { p: Project }) {
  const addPhoto = useAddPhoto(p); const addFile = useAddFile(p); const removeFile = useStore((st) => st.removeFile);
  return (
    <>
      <Modellansicht key={p.id} />
      {p.files.length === 0 ? <p className="muted small">Noch keine Dateien.</p> : (
        <div className="grid3">
          {p.files.map((f) => <div key={f.id} {...weich(f.id)} className="col" style={{ alignItems: 'center', gap: 3 }} title={f.name}><div className="thumb" style={{ width: '100%', height: 64, borderRadius: 8 }}>{f.dataUrl ? <img src={f.dataUrl} alt="" /> : <span className="col xs muted datei-art"><IFile width={18} height={18} />{f.kind}</span>}</div>{f.url ? <a className="xs ellipsis" style={{ maxWidth: '100%' }} href={f.url} download={f.name} title="Herunterladen">{f.name}</a> : <span className="xs ellipsis" style={{ maxWidth: '100%' }}>{f.name}</span>}<span className="row xs faint" style={{ gap: 4 }}>{f.size ? `${(f.size / 1e6).toFixed(1)} MB` : fmtDate(f.createdAt)}<button className="btn btn--icon btn--ghost datei-weg" style={{ width: 20, height: 20 }} title="Datei entfernen" aria-label={`${f.name} entfernen`} onClick={() => removeFile(p.id, f.id)}><ITrash width={11} height={11} /></button></span></div>)}
        </div>
      )}
      <div className="row" style={{ flexWrap: 'wrap' }}>
        <label className="btn btn--sm"><IImage width={12} height={12} /> Foto hinzufügen<input type="file" accept="image/*" className="datei-leise" aria-label="Foto hinzufügen" onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); e.currentTarget.click(); } }} onChange={(e) => { const f = e.target.files?.[0]; if (f) addPhoto(f); e.currentTarget.value = ''; }} /></label>
        <label className="btn btn--sm"><IFile width={12} height={12} /> Datei hinzufügen<input type="file" aria-label="Datei hinzufügen" className="datei-leise" onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); e.currentTarget.click(); } }} onChange={(e) => { const f = e.target.files?.[0]; if (f) void addFile(f); e.currentTarget.value = ''; }} /></label>
      </div>
      <p className="xs faint">Mit Konto liegen hochgeladene Fotos und Dateien (STL, 3MF, bis 25 MB) auf dem Server.</p>
    </>
  );
}

export function MaterialFull({ p }: { p: Project }) {
  const s = useStore();
  return (
    <>
      {p.requiredSpools.length === 0 ? <p className="muted small">Kein Materialbedarf hinterlegt.</p> : projektBedarf(p.id, s.projects, s.spools, s.prints).map((b) => {
        // (src/lib/bedarf.ts: what is still to be printed against what the spool holds for this project)
        const sp = b.sp, avail = availableGrams(sp), short = b.missing > 0, satz = bedarfSatz(b, fmtGrams);
        return (
          <div key={sp.id} className="col" style={{ gap: 3 }}>
            <div className="row small"><span className="swatch" style={{ background: sp.colorHex, width: 16, height: 16 }} /><span className="grow ellipsis">{sp.label}{sp.emptiedAt ? ' (aufgebraucht)' : ''}</span><b>{b.printed > 0 ? `${fmtGrams(b.printed)} von ${fmtGrams(b.need)} gedruckt` : fmtGrams(b.need)}</b></div>
            <Stack parts={[{ value: avail, color: '#4ccf7a', title: 'verfügbar' }, { value: sp.reservedGrams, color: '#ffb547', title: 'reserviert' }, { value: sp.initialGrams - sp.remainingGrams, color: 'rgba(255,255,255,.15)', title: 'verbraucht' }]} />
            <span className={`xs ${short ? 'pill pill--bad hinweis-lang' : 'muted'}`} style={{ alignSelf: 'flex-start' }}>{short ? `Fehlen ${fmtGrams(b.missing)} – Alternative: ${s.spools.find((x) => !x.emptiedAt && x.material === sp.material && x.id !== sp.id && availableGrams(x) >= b.open)?.label ?? 'keine'}` : `${b.open <= 0 ? 'Gedruckt' : satz.text === 'reicht' ? 'Reicht' : satz.text} · ${fmtGrams(b.free)} auf der Rolle frei${sp.location ? ` · ${sp.location}` : ''}`}</span>
          </div>
        );
      })}
      <button className="btn btn--sm tippziel" style={{ alignSelf: 'flex-start' }} onClick={() => s.openSheet({ kind: 'projektForm', projectId: p.id })}>Bedarf bearbeiten</button>
    </>
  );
}

export function ToolsFull({ p }: { p: Project }) {
  const s = useStore();
  const tools = s.devices.filter((d) => d.kind === 'werkzeug').sort((a, b) => a.name.localeCompare(b.name, 'de'));
  const ids = p.toolIds ?? [];
  const col: Record<string, string> = { 'verfügbar': 'pill--ok', 'im Einsatz': 'pill--warn', fehlt: 'pill--bad' };
  return (
    <>
      {tools.length === 0 ? <p className="muted small">Noch kein Werkzeug angelegt. Leg dein erstes Werkzeug an, es wird diesem Projekt gleich zugeordnet.</p> : (
        <div className="list">
          {tools.map((t) => (
            <div key={t.id} className="item zeile2" style={{ padding: '6px 8px' }}>
              <label className="row grow" style={{ cursor: 'pointer', minWidth: 0 }}>
                <input data-sofort type="checkbox" checked={ids.includes(t.id)} onChange={(e) => s.setProjectTools(p.id, e.target.checked ? [...ids, t.id] : ids.filter((x) => x !== t.id))} />
                <div className="grow col" style={{ gap: 0, minWidth: 0 }}><b className="small">{t.name}</b><span className="xs muted ellipsis">{[t.model, t.location, t.notes].filter(Boolean).join(' · ') || 'ohne Angaben'}</span></div>
              </label>
              <span className="zeile2__taten"><select data-sofort className={`select wahl-klein pill ${col[t.status] ?? ''}`} style={{ width: 'auto' }} value={t.status} aria-label={`Status ${t.name}`} onChange={(e) => s.setToolStatus(t.id, e.target.value as typeof t.status)}><option value="verfügbar">verfügbar</option><option value="im Einsatz">im Einsatz</option><option value="fehlt">fehlt</option></select>
              <button className="btn btn--sm btn--ghost" onClick={() => s.openSheet({ kind: 'geraetForm', deviceId: t.id, projectId: p.id })}>Bearbeiten</button></span>
            </div>
          ))}
        </div>
      )}
      <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}><button className="btn btn--sm btn--primary tippziel" onClick={() => s.openSheet({ kind: 'geraetForm', deviceKind: 'werkzeug', projectId: p.id })}><IPlus width={12} height={12} /> Neues Werkzeug</button><button className="btn btn--sm tippziel" onClick={() => s.openSheet({ kind: 'geraete', tab: 'werkzeuge' })}>Alle Werkzeuge verwalten</button></div>
      <p className="xs faint">Haken setzen, um ein Werkzeug diesem Projekt zuzuordnen. Werkzeuge sind wiederverwendbar und werden nicht wie Material verbraucht.</p>
    </>
  );
}

/** Notizfeld, das beim Verlassen des Felds und beim Schließen speichert (kein Verlust bei Esc oder Klick daneben). */
function NotesEditor({ p, minHeight }: { p: Project; minHeight?: number }) {
  const [notes, setNotes] = useState(p.notes); const nurLesen = useNurLesen();
  const ref = useRef(notes); ref.current = notes;
  const dirty = useRef(false);   // only what was typed here is written back: an untouched field must not overwrite newer notes (sheet, other member)
  const save = () => { if (!dirty.current) return; dirty.current = false; const cur = useStore.getState().projects.find((x) => x.id === p.id); if (cur && cur.notes !== ref.current) useStore.getState().setNotes(p.id, ref.current); };
  useEffect(() => save, [p.id]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (!dirty.current) setNotes(p.notes); }, [p.notes]);   // follow the store while nothing is typed here
  return <textarea data-sofort className="textarea" value={notes} readOnly={nurLesen} placeholder={nurLesen ? 'Noch keine Notizen' : 'Notizen zum Projekt …'} onChange={(e) => { dirty.current = true; setNotes(e.target.value); }} onBlur={save} style={minHeight ? { minHeight } : undefined} />;
}

export function NotesFull({ p }: { p: Project }) {
  const s = useStore(); const [exp, setExp] = useState('');
  return (
    <>
      <NotesEditor p={p} key={p.id} minHeight={90} />
      <b className="small">Erfahrungen</b>
      {p.experiences.length === 0 ? <p className="muted small">Noch keine festgehalten.</p> : p.experiences.map((x, i) => <div key={i} className="row small"><ISparkle width={13} height={13} style={{ color: '#ffe29a', flex: 'none' }} /><span>{x}</span></div>)}
      <input className="input" placeholder="Erfahrung festhalten … (Enter)" value={exp} onChange={(e) => setExp(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && exp.trim()) { s.addExperience(p.id, exp.trim()); setExp(''); } }} />
    </>
  );
}

/** `anlass`: the request that opened it (a new object each time): a search hit that names the tab again leads there, though the sheet stays the same. */
export function ProjektDetailSheet({ projectId, tab: initial, anlass }: { projectId: string; tab: DetailTab; anlass?: unknown }) {
  const s = useStore(); const p = s.projects.find((x) => x.id === projectId); const [tab, setTab] = useState<DetailTab>(initial); useEffect(() => { setTab(initial); }, [anlass, initial]);
  if (!p) return null;
  const t = TABS.find((x) => x.id === tab)!;
  return (
    <Sheet title={`${t.label} · ${p.name}`} icon={t.icon} onClose={s.closeSheet}>
      <div className="tabs tabs--raster">{TABS.map((x) => <button key={x.id} aria-pressed={x.id === tab} className={x.id === tab ? 'on' : ''} onClick={() => setTab(x.id)}>{x.label}</button>)}</div>
      {tab === 'meilensteine' ? <MilestonesFull p={p} /> : tab === 'aufgaben' ? <TasksFull p={p} /> : tab === 'versionen' ? <VersionsFull p={p} /> : tab === 'drucke' ? <PrintsFull p={p} /> : tab === 'dateien' ? <FilesFull p={p} /> : tab === 'material' ? <MaterialFull p={p} /> : tab === 'werkzeuge' ? <ToolsFull p={p} /> : tab === 'notizen' ? <NotesFull p={p} /> : <Projekttagebuch key={p.id} p={p} />}
    </Sheet>
  );
}
