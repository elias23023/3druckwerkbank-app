import { useEffect, useState } from 'react';
import { useStore } from '../store';
import { Field, Progress } from './Glass';
import { internals } from '../lib/cloud';
import { fmtNum } from '../lib/format';
import { ITrash } from './Icons';
import { useBambu, bambuLogin, bambuSendCode, bambuLogout, bambuLine, bambuDiagnose, STATUS_TEXT } from '../lib/bambu';
import { useLive, switchWorkshop, createWorkshop, renameWorkshop, deleteWorkshop, invite, revokeInvite, setRole, removeMember, ROLE_LABEL, type Role } from '../lib/live';

/** Gemeinsame Werkstatt im Konto-Panel: Werkstatt wählen oder anlegen, Mitglieder einladen, Rollen vergeben. */
export function WerkstattFeld({ userId }: { userId: number }) {
  const live = useLive(); const toast = useStore((s) => s.toast);
  const [name, setName] = useState(''); const [mail, setMail] = useState(''); const [role, setRoleNew] = useState<Role>('editor'); const [busy, setBusy] = useState(false); const [err, setErr] = useState('');
  const active = live.workshops.find((w) => w.id === live.activeId);
  const run = async (fn: () => Promise<unknown>, done?: string) => { setBusy(true); setErr(''); try { await fn(); if (done) toast(done); } catch (e) { setErr((e as Error).message || 'Das hat nicht geklappt.'); } finally { setBusy(false); } };
  if (!live.on || !active) return null;
  const owner = live.role === 'owner';
  return (
    <>
      <Field label="Werkstatt">
        <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
          <select className="select grow" value={active.id} disabled={busy} aria-label="Werkstatt wählen" onChange={(e) => void run(() => switchWorkshop(Number(e.target.value)))}>
            {live.workshops.map((w) => <option key={w.id} value={w.id}>{w.name}{w.personal ? ' (persönlich)' : ''} · {ROLE_LABEL[w.role]}{w.members > 1 ? ` · ${w.members} Mitglieder` : ''}</option>)}
          </select>
          <span className={`pill xs ${live.online ? 'pill--ok' : 'pill--warn'}`} title={live.online ? 'Änderungen anderer erscheinen sofort' : 'Keine Live-Verbindung, es wird erneut versucht'}>{live.online ? 'live' : 'getrennt'}</span>
        </div>
        {live.role === 'reader' ? <span className="pill pill--warn xs" style={{ alignSelf: 'flex-start' }}>Du kannst hier nur lesen. Änderungen werden nicht gespeichert.</span> : null}
        <div className="row" style={{ gap: 6 }}>
          <input className="input grow" value={name} maxLength={80} placeholder="Neue gemeinsame Werkstatt, z. B. Vereinswerkstatt" aria-label="Name der neuen Werkstatt" onChange={(e) => setName(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && name.trim()) void run(async () => { await createWorkshop(name.trim()); setName(''); }, 'Werkstatt angelegt'); }} />
          <button className="btn btn--sm" disabled={busy || !name.trim()} onClick={() => void run(async () => { await createWorkshop(name.trim()); setName(''); }, 'Werkstatt angelegt')}>Anlegen</button>
        </div>
        {owner && !active.personal ? <div className="row xs" style={{ gap: 12 }}><button className="link" type="button" onClick={() => { const n = prompt('Neuer Name der Werkstatt', active.name); if (n && n.trim()) void run(() => renameWorkshop(n.trim()), 'Umbenannt'); }}>Umbenennen</button><button className="link" type="button" onClick={() => { if (confirm(`Werkstatt „${active.name}“ mit allen Inhalten für alle Mitglieder löschen? Das lässt sich nicht rückgängig machen.`)) void run(() => deleteWorkshop(), 'Werkstatt gelöscht'); }}>Werkstatt löschen</button></div> : null}
        <span className="xs muted">{active.personal ? 'Deine persönliche Werkstatt. Für die Zusammenarbeit kannst du Personen einladen oder eine eigene gemeinsame Werkstatt anlegen.' : 'Eine gemeinsame Werkstatt: Alle Mitglieder sehen dieselben Projekte, Rollen, Geräte und Drucke. Einstellungen bleiben persönlich.'}</span>
      </Field>
      <Field label={`Mitglieder (${live.members.length})`}>
        {live.members.map((m) => (
          <div key={m.id} className="row small" style={{ gap: 8 }}>
            <span className="konto-avatar" style={{ width: 26, height: 26, fontSize: 12, flex: 'none' }}>{(m.name || m.email).slice(0, 1).toUpperCase()}</span>
            <div className="col grow" style={{ gap: 0, minWidth: 0 }}><b className="ellipsis">{m.name || m.email}{m.id === userId ? ' (du)' : ''}</b><span className="xs muted ellipsis">{m.email}</span></div>
            {owner && m.role !== 'owner' ? <select className="select" style={{ width: 'auto', padding: '2px 6px', fontSize: 12 }} value={m.role} disabled={busy} aria-label={`Rolle von ${m.email}`} onChange={(e) => void run(() => setRole(m.id, e.target.value as Role))}><option value="editor">Bearbeiter</option><option value="reader">Leser</option></select> : <span className="pill xs">{ROLE_LABEL[m.role]}</span>}
            {owner && m.role !== 'owner' ? <button className="btn btn--icon btn--ghost" style={{ width: 24, height: 24 }} title="Entfernen" aria-label={`${m.email} entfernen`} disabled={busy} onClick={() => { if (confirm(`${m.email} aus der Werkstatt entfernen?`)) void run(() => removeMember(m.id), 'Mitglied entfernt'); }}><ITrash width={12} height={12} /></button> : null}
            {!owner && m.id === userId ? <button className="btn btn--sm btn--ghost" disabled={busy} onClick={() => { if (confirm('Diese Werkstatt verlassen? Du siehst ihre Inhalte dann nicht mehr.')) void run(() => removeMember(m.id), 'Werkstatt verlassen'); }}>Verlassen</button> : null}
          </div>
        ))}
        {live.invites.map((i) => <div key={i.email} className="row small" style={{ gap: 8 }}><span className="pill xs pill--warn">eingeladen</span><span className="grow ellipsis">{i.email}</span><span className="xs muted">{ROLE_LABEL[i.role]}</span><button className="link" type="button" onClick={() => void run(() => revokeInvite(i.email), 'Einladung zurückgezogen')}>zurückziehen</button></div>)}
        {owner ? (
          <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
            <input className="input grow" type="email" value={mail} maxLength={190} placeholder="E-Mail der Person" aria-label="E-Mail für die Einladung" onChange={(e) => setMail(e.target.value)} />
            <select className="select" style={{ width: 'auto' }} value={role} aria-label="Rolle" onChange={(e) => setRoleNew(e.target.value as Role)}><option value="editor">Bearbeiter</option><option value="reader">Leser</option></select>
            <button className="btn btn--sm btn--primary" disabled={busy || !/^\S+@\S+\.\S+$/.test(mail.trim())} onClick={() => void run(async () => { await invite(mail.trim(), role); setMail(''); }, 'Einladung verschickt')}>Einladen</button>
          </div>
        ) : null}
        {err ? <span className="pill pill--bad xs" style={{ alignSelf: 'flex-start', whiteSpace: 'normal' }}>{err}</span> : null}
        {owner ? <span className="xs muted">Die Person bekommt einen Link per E-Mail, gültig sieben Tage. Bearbeiter dürfen alles ändern, Leser nur ansehen.</span> : null}
      </Field>
      <SpeicherFeld wid={active.id} />
      <BambuFeld />
    </>
  );
}

/** Megabyte für die Anzeige: unter 10 MB mit einer Stelle, damit die ersten Fotos nicht als 0 MB dastehen. */
const mb = (bytes: number) => { const v = bytes / (1024 * 1024); return `${fmtNum(v, v > 0 && v < 10 ? 1 : 0)} MB`; };
/** Wie voll der Dateispeicher der geöffneten Werkstatt ist (der Server zählt, jedes Mitglied darf es sehen). Ohne Antwort steht hier nichts. */
function SpeicherFeld({ wid }: { wid: number }) {
  const [stand, setStand] = useState<{ wid: number; used: number; quota: number } | null>(null);
  useEffect(() => {
    let alive = true;
    internals.call<{ used: number; quota: number }>(`/workshops/${wid}/files/usage`).then((r) => { if (alive && Number.isFinite(r.used) && r.quota > 0) setStand({ wid, used: Math.max(0, r.used), quota: r.quota }); }).catch(() => { /* older server or no connection: no number */ });
    return () => { alive = false; };
  }, [wid]);
  if (!stand || stand.wid !== wid) return null;
  return (
    <Field label="Speicher">
      <span className="small">Fotos und Dateien: {mb(stand.used)} von {mb(stand.quota)}</span>
      <Progress value={(stand.used / stand.quota) * 100} />
    </Field>
  );
}

/** Bambu-Cloud verbinden: nur die Eigentümerin oder der Eigentümer meldet an, alle Mitglieder sehen den Stand. */
function BambuFeld() {
  const b = useBambu(); const toast = useStore((s) => s.toast);
  const [account, setAccount] = useState(''); const [password, setPassword] = useState(''); const [code, setCode] = useState(''); const [needCode, setNeedCode] = useState(false); const [busy, setBusy] = useState(false); const [err, setErr] = useState('');
  if (!b.available) return null;
  const run = async (fn: () => Promise<unknown>) => { setBusy(true); setErr(''); try { await fn(); } catch (e) { setErr((e as Error).message || 'Das hat nicht geklappt.'); } finally { setBusy(false); } };
  const login = () => run(async () => { const r = await bambuLogin(account.trim(), password, code.trim()); if (r.need === 'code') { setNeedCode(true); return; } setPassword(''); setCode(''); setNeedCode(false); toast(`Bambu verbunden: ${r.devices ?? 0} Drucker gefunden`); });
  return (
    <Field label="Bambu-Drucker (Versuch)">
      {b.linked ? (
        <>
          <div className="row small" style={{ gap: 8, flexWrap: 'wrap' }}><span className={`pill xs ${b.status === 'verbunden' ? 'pill--ok' : 'pill--warn'}`}>{STATUS_TEXT[b.status]}</span><span className="grow ellipsis muted">{b.account}</span>{b.canManage ? <button className="link" type="button" disabled={busy} onClick={() => { if (confirm('Bambu-Konto von dieser Werkstatt trennen?')) void run(bambuLogout); }}>Trennen</button> : null}</div>
          {b.devices.map((d) => <div key={d.id} className="row small" style={{ gap: 8 }}><span className="dot" style={{ background: d.online ? '#4ccf7a' : '#8a8f98' }} /><b className="ellipsis">{d.name}</b><span className="xs muted grow ellipsis">{[d.model, bambuLine(d)].filter(Boolean).join(' · ')}</span></div>)}
          {b.status === 'verbunden' && b.devices.length === 0 ? <span className="xs muted">In diesem Bambu-Konto ist kein Drucker angemeldet.</span> : null}
          {b.devices.length ? <span className="xs muted">Live-Stand, Rollen im AMS und die letzten Aufträge stehen in der Druckwelt und am Gerät.{b.canManage ? <> Fehlt dort etwas? <button className="link" type="button" onClick={() => void bambuDiagnose().then((t) => navigator.clipboard.writeText(t)).then(() => toast('Diagnose kopiert (ohne Namen und Seriennummern). Du kannst sie in den Chat einfügen.'), () => toast('Die Diagnose ließ sich nicht kopieren.'))}>Diagnose kopieren</button></> : null}</span> : null}
        </>
      ) : !b.canManage ? <span className="xs muted">Noch nicht verbunden. Das Bambu-Konto verbindet die Eigentümerin oder der Eigentümer der Werkstatt.</span> : null}
      {b.canManage && (!b.linked || b.status === 'anmeldung') ? (
        <>
          <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
            <input className="input grow" type="email" autoComplete="off" value={account} maxLength={190} placeholder="E-Mail des Bambu-Kontos" aria-label="E-Mail des Bambu-Kontos" onChange={(e) => setAccount(e.target.value)} />
            {needCode ? <input className="input" style={{ width: 130 }} inputMode="numeric" autoComplete="one-time-code" value={code} maxLength={12} placeholder="Code aus der Mail" aria-label="Code aus der Bambu-Mail" onChange={(e) => setCode(e.target.value)} />
              : <input className="input grow" type="password" autoComplete="off" value={password} maxLength={200} placeholder="Bambu-Passwort" aria-label="Bambu-Passwort" onChange={(e) => setPassword(e.target.value)} />}
            <button className="btn btn--sm btn--primary" disabled={busy || !/^\S+@\S+\.\S+$/.test(account.trim()) || !(needCode ? code.trim() : password)} onClick={() => void login()}>Verbinden</button>
          </div>
          <div className="row xs" style={{ gap: 12 }}>
            <button className="link" type="button" disabled={busy || !/^\S+@\S+\.\S+$/.test(account.trim())} onClick={() => void run(async () => { await bambuSendCode(account.trim()); setNeedCode(true); toast('Bambu schickt dir einen Code per E-Mail'); })}>{needCode ? 'Code erneut schicken' : 'Lieber mit Code aus der Mail anmelden'}</button>
            {needCode ? <button className="link" type="button" onClick={() => { setNeedCode(false); setCode(''); }}>Mit Passwort</button> : null}
          </div>
          {needCode ? <span className="xs muted">Bambu hat einen Code an deine Adresse geschickt. Trag ihn hier ein.</span> : null}
          <span className="xs muted">Dein Passwort wird nur einmal an Bambu weitergereicht und nicht gespeichert. Auf dem Server liegt nur der verschlüsselte Zugang zum Lesen des Druckerstands. Gesteuert wird nichts, gebucht wird weiter von Hand. Die Schnittstelle ist von Bambu nicht offiziell freigegeben und kann sich ändern.</span>
        </>
      ) : null}
      {err ? <span className="pill pill--bad xs" style={{ alignSelf: 'flex-start', whiteSpace: 'normal' }}>{err}</span> : null}
    </Field>
  );
}
