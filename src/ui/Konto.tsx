import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useStore } from '../store';
import { Sheet } from './Sheet';
import { Field } from './Glass';
import { IUser, IRefresh } from './Icons';
import { useAuth, useSyncState, signInWithEmail, signUpWithEmail, signInWithGoogleCredential, sendPasswordReset, resetPassword, signOut, signOutEverywhere, canSignOutEverywhere, syncNow, takeRemote, renderGoogleButton, readBackup, restoreBackup, liveMode, type SyncCounts } from '../lib/cloud';
import { fmtTime, fmtDate, mehr } from '../lib/format';
import { isDemo, switchWorkspace } from '../lib/workspace';
import { WerkstattFeld } from './Werkstatt';
import { deleteAccount, clearDeviceCopy, deviceCopy, isPrivateSite, signOutNote, type CloudUser } from '../lib/cloud';
import { loeschSatz, kannLoeschen, type LoeschSatz } from '../lib/kontoLoeschen';

/**
 * Konto: Anmelden mit Google oder E-Mail, Registrieren, Passwort vergessen / zurücksetzen; angemeldet: Stand der Synchronisation,
 * Konfliktauflösung, jetzt speichern, abmelden. Backend: /api auf derselben Domain (Hostinger; live der Node-Server aus `server/`, im PHP-Build die Dateien in `public/api/`).
 */
const describe = (c?: SyncCounts) => (c ? `${mehr(c.projects, 'Projekt', 'Projekte')} · ${mehr(c.spools, 'Rolle', 'Rollen')} · ${mehr(c.devices, 'Gerät', 'Geräte')}${c.updatedAt ? ` · gespeichert ${fmtDate(c.updatedAt)} ${fmtTime(c.updatedAt)}` : ''}` : 'Stand unbekannt');

export function KontoSheet({ resetToken }: { resetToken?: string }) {
  const close = useStore((s) => s.closeSheet);
  const toast = useStore((s) => s.toast);
  const open = useStore((s) => s.openSheet);
  const auth = useAuth();
  const sync = useSyncState();
  const [mode, setMode] = useState<'anmelden' | 'registrieren' | 'passwort' | 'neuesPasswort'>(resetToken ? 'neuesPasswort' : 'anmelden');
  const [email, setEmail] = useState(''); const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false); const [err, setErr] = useState(''); const [info, setInfo] = useState('');
  const gref = useRef<HTMLDivElement>(null);
  const weg = useKontoLoeschen(auth.user);

  useEffect(() => {
    if (auth.user || !auth.google || !auth.googleClientId || !gref.current || mode === 'neuesPasswort') return;
    return renderGoogleButton(gref.current, auth.googleClientId, async (credential) => { setErr(''); setBusy(true); try { await signInWithGoogleCredential(credential); toast('Angemeldet'); } catch (e) { setErr((e as Error).message); } finally { setBusy(false); } });
  }, [auth.user, auth.google, auth.googleClientId, mode, toast]);

  const submit = async (e: FormEvent) => {
    e.preventDefault(); setErr(''); setInfo(''); setBusy(true);
    try {
      if (mode === 'anmelden') { await signInWithEmail(email.trim(), password); toast('Angemeldet'); }
      else if (mode === 'registrieren') { const u = await signUpWithEmail(email.trim(), password); if (u) toast('Konto angelegt'); else { setPassword(''); setInfo('Fast fertig: Wir haben dir eine E-Mail geschickt. Öffne den Link darin, um dein Konto zu bestätigen (gültig eine Stunde). Schau auch im Spam-Ordner nach.'); } }
      else if (mode === 'passwort') { await sendPasswordReset(email.trim()); setInfo('Wenn ein Konto zu dieser E-Mail existiert, ist ein Link zum Zurücksetzen unterwegs (gültig eine Stunde).'); }
      else if (mode === 'neuesPasswort' && resetToken) { await resetPassword(resetToken, password); toast('Neues Passwort gesetzt'); window.location.hash = '#/start'; }
    } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  };

  if (weg.zeigt) return <Sheet title={weg.stand === 'fertig' ? 'Konto gelöscht' : 'Konto löschen'} icon={<IUser />} onClose={close} sofort foot={<LoeschFuss weg={weg} close={close} />}><LoeschInhalt weg={weg} /></Sheet>;

  if (!auth.ready) return <Sheet title="Konto" icon={<IUser />} onClose={close} sofort><p className="small muted">Verbinde …</p></Sheet>;

  if (!auth.configured) {
    return (
      <Sheet title="Konto" icon={<IUser />} onClose={close} sofort>
        <p className="small">Deine Werkstatt liegt derzeit nur in diesem Browser. Mit einem Konto kannst du dich mit Google oder E-Mail anmelden und deine Daten auf allen Geräten nutzen.</p>
        <p className="small muted">Der Konto-Dienst ist auf diesem Server noch nicht eingerichtet (Anleitung: <code>docs/Login-Einrichtung.md</code>). Lokal im Vorschau-Modus gibt es keinen Server, die Anmeldung geht nur auf 3druckwerkbank.com.</p>
        <div className="row xs konto-leise"><button className="link" type="button" onClick={() => open({ kind: 'datenschutz' })}>Datenschutz</button></div>
      </Sheet>
    );
  }

  if (auth.user) {
    const u = auth.user; const name = u.name || u.email; const backup = isDemo ? null : readBackup();
    return (
      <Sheet title="Konto" icon={<IUser />} onClose={close} sofort foot={<><button className="btn btn--sm" disabled={isDemo || sync.status === 'konflikt' || sync.status === 'lädt'} onClick={() => { void syncNow(); }}><IRefresh width={13} height={13} /> Jetzt speichern</button><button className="btn btn--sm btn--ghost" style={{ marginLeft: 'auto' }} onClick={async () => { try { if (await signOut()) toast(signOutNote()); } catch (e) { toast(e instanceof Error ? e.message : 'Abmelden nicht möglich.'); } }}>Abmelden</button>{canSignOutEverywhere ? <button className="btn btn--sm btn--ghost" title="Beendet die Anmeldung auf allen Geräten" onClick={async () => { if (!confirm('Auf allen Geräten abmelden? Du musst dich überall neu anmelden.')) return; try { if (await signOutEverywhere()) toast(signOutNote(true)); } catch (e) { toast(e instanceof Error ? e.message : 'Abmelden nicht möglich.'); } }}>Überall abmelden</button> : null}</>}>
        <div className="konto-user">{u.avatar ? <img src={u.avatar} alt="" referrerPolicy="no-referrer" /> : <span className="konto-avatar">{name.slice(0, 1).toUpperCase()}</span>}<div className="col" style={{ gap: 2 }}><b className="small">{name}</b><span className="xs muted">{u.email}{u.provider === 'google' ? ' · Google' : ' · E-Mail'}</span></div></div>
        {isDemo ? <Field label="Synchronisation"><span className="small">Die Beispiel-Werkstatt wird nicht synchronisiert. In „Meine Werkstatt“ landen deine echten Daten im Konto.</span><button className="btn btn--sm" style={{ alignSelf: 'flex-start' }} onClick={() => switchWorkspace('echt')}>Zu „Meine Werkstatt“ wechseln</button></Field> : (
          <Field label="Synchronisation">
            <div className="row small" role="status" style={{ gap: 8 }}>
              <i className="dot" style={{ background: sync.status === 'fehler' || sync.status === 'konflikt' ? '#ff6b6b' : sync.status === 'bereit' ? '#4ccf7a' : '#ffd36e' }} />
              <span>{sync.status === 'lädt' ? 'Lade deinen Stand …' : sync.status === 'speichert' ? 'Speichere …' : sync.status === 'fehler' ? `Fehler: ${sync.error}` : sync.status === 'konflikt' ? (sync.error ?? 'Im Konto liegt ein anderer Stand als in diesem Browser.') : sync.lastSyncAt ? `Gespeichert, zuletzt ${fmtDate(sync.lastSyncAt)} ${fmtTime(sync.lastSyncAt)}` : 'Bereit'}</span>
            </div>
            {sync.status === 'konflikt' ? <div className="col" style={{ gap: 8 }}>
              <div className="grid2 small"><div className="konto-side"><b>Dieser Browser</b><span className="xs muted">{describe(sync.local)}</span><button className="btn btn--sm" onClick={() => { if (confirm('Diesen Stand ins Konto schreiben? Der Stand im Konto wird ersetzt.')) void syncNow(true); }}>Diesen Stand behalten</button></div><div className="konto-side"><b>Konto</b><span className="xs muted">{describe(sync.remote)}</span><button className="btn btn--sm" onClick={() => { void takeRemote(); }}>Stand aus dem Konto übernehmen</button></div></div>
              <span className="xs muted">Solange du nicht gewählt hast, wird nichts überschrieben. Beim Übernehmen aus dem Konto wird der Stand dieses Browsers vorher gesichert.</span>
            </div> : null}
            {sync.status === 'fehler' ? <button className="btn btn--sm" style={{ alignSelf: 'flex-start' }} onClick={() => { void syncNow(); }}>Noch einmal versuchen</button> : null}
            {backup ? <div className="row xs" style={{ gap: 8, flexWrap: 'wrap' }}><span className="muted">Sicherung vom {fmtDate(backup.at)} {fmtTime(backup.at)} ({backup.reason}).</span><button className="link" type="button" onClick={() => { if (confirm('Die Sicherung zurückholen? Der aktuelle Stand wird dabei selbst gesichert.')) { if (restoreBackup()) toast('Sicherung wiederhergestellt'); } }}>Wiederherstellen</button></div> : null}
            <span className="xs muted">{liveMode ? 'Jede Änderung wird sofort je Eintrag gespeichert und erscheint live bei allen Mitgliedern. ' : 'Jede Änderung wird kurz danach in deinem Konto gespeichert. '}Auf einem anderen Gerät genügt dort die Anmeldung, der neueste Stand wird geladen. Eigene Fotos zählen mit; große Fotos machen das Speichern langsamer.</span>
          </Field>
        )}
        {!isDemo && liveMode ? <WerkstattFeld userId={u.id} /> : null}
        <div className="row xs konto-leise"><button className="link" type="button" onClick={() => open({ kind: 'datenschutz' })}>Datenschutz</button>{liveMode ? <button className="link" type="button" onClick={weg.oeffnen}>Konto löschen</button> : null}</div>
      </Sheet>
    );
  }

  return (
    <Sheet title="Konto" icon={<IUser />} onClose={close} sofort>
      {mode === 'neuesPasswort' ? <p className="small">Wähle ein neues Passwort für dein Konto.</p> : <p className="small">Melde dich an, um deine Werkstatt auf allen Geräten zu nutzen. Ist dein Konto noch leer, wird „Meine Werkstatt“ aus diesem Browser dorthin übernommen. Liegen auf beiden Seiten Daten, entscheidest du, welcher Stand gilt.</p>}
      {mode !== 'neuesPasswort' && auth.google ? <><div ref={gref} className="konto-google-slot" /><div className="konto-oder"><span>oder mit E-Mail</span></div></> : null}
      <form onSubmit={submit} className="col" style={{ gap: 10 }}>
        {mode !== 'neuesPasswort' ? <Field label="E-Mail"><input className="input" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></Field> : null}
        {mode !== 'passwort' ? <Field label={mode === 'neuesPasswort' ? 'Neues Passwort (mindestens 8 Zeichen)' : mode === 'registrieren' ? 'Passwort (mindestens 8 Zeichen)' : 'Passwort'}><input className="input" type="password" autoComplete={mode === 'anmelden' ? 'current-password' : 'new-password'} required minLength={mode === 'anmelden' ? 1 : 8} value={password} onChange={(e) => setPassword(e.target.value)} /></Field> : null}
        {err ? <span className="pill pill--bad xs">{err}</span> : null}
        {info ? <span className="pill xs" style={{ whiteSpace: 'normal', borderRadius: 10, lineHeight: 1.4 }}>{info}</span> : null}
        <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
          <button className="btn btn--primary" type="submit" disabled={busy}>{mode === 'anmelden' ? 'Anmelden' : mode === 'registrieren' ? 'Konto anlegen' : mode === 'passwort' ? 'Link senden' : 'Passwort setzen'}</button>
          {mode !== 'anmelden' ? <button className="btn btn--ghost" type="button" onClick={() => { setMode('anmelden'); setErr(''); setInfo(''); }}>Zurück zur Anmeldung</button> : null}
        </div>
      </form>
      {mode === 'anmelden' ? <div className="row xs" style={{ gap: 14, marginTop: 10 }}><button className="link" type="button" onClick={() => { setMode('registrieren'); setErr(''); setInfo(''); }}>Neues Konto anlegen</button><button className="link" type="button" onClick={() => { setMode('passwort'); setErr(''); setInfo(''); }}>Passwort vergessen</button></div> : null}
      <span className="xs faint" style={{ display: 'block', marginTop: 12 }}>Konto und Daten liegen auf dem Server dieser Werkstatt, nirgendwo sonst. Du kannst dich jederzeit abmelden; die Daten bleiben dann in diesem Browser. <button className="link konto-leise__im-text" type="button" onClick={() => open({ kind: 'datenschutz' })}>Datenschutz</button></span>
    </Sheet>
  );
}

// ---- Konto löschen ----
// The flow lives inside the account sheet (same sheet, other content): what goes, what stays, the password, one red button.
// Nothing is sent before that button; every answer of the server has its own sentence (src/lib/kontoLoeschen.ts).
let gleichLoeschen = false;
/** Opens the account sheet directly on „Konto löschen“ (the privacy page, src/ui/Datenschutz.tsx). */
export function kontoLoeschenOeffnen() { gleichLoeschen = true; useStore.getState().openSheet({ kind: 'konto' }); }
/** The same file as „JSON exportieren“ in the settings (src/ui/About.tsx). */
export function exportDatei() {
  const s = useStore.getState(); const blob = new Blob([s.exportJson()], { type: 'application/json' }); const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = `3druckwerkbank-export-${new Date().toISOString().slice(0, 10)}.json`; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000); s.toast(`Download angefordert für ${a.download}`);
}

type Weg = ReturnType<typeof useKontoLoeschen>;
/** `stand`: zu (the account as usual), offen (the flow), laeuft (the request), fertig (deleted, signed out). */
function useKontoLoeschen(user: CloudUser | null) {
  const toast = useStore((s) => s.toast);
  const [stand, setStand] = useState<'zu' | 'offen' | 'laeuft' | 'fertig'>(() => (gleichLoeschen && user ? 'offen' : 'zu'));
  const [fuer, setFuer] = useState<CloudUser | null>(user);          // the account the flow was opened for
  const [passwort, setPasswort] = useState('');
  const [fehler, setFehler] = useState<LoeschSatz | null>(null);
  const [kopie, setKopie] = useState<SyncCounts | null>(null);        // what still lies on this device afterwards
  const [fremd, setFremd] = useState(false);                          // the copy of somebody else's workshop was removed
  const feld = useRef<HTMLInputElement>(null);
  const unterwegs = useRef(false);                                    // one request at a time, also for two clicks before the next render
  useEffect(() => { gleichLoeschen = false; }, []);
  const id = user?.id; const wartet = fehler?.art === 'frisch' || fehler?.art === 'abgemeldet';
  // The account left or changed while the flow was open: the flow ends. Only „melde dich ab und wieder an“ keeps it: it goes on
  // after the new sign-in with the same account.
  useEffect(() => {
    if (stand !== 'offen') return;
    if (id === undefined) { if (!wartet) setStand('zu'); }
    else if (id !== fuer?.id) setStand('zu');
    else if (wartet) setFehler(null);
  }, [id]); // eslint-disable-line react-hooks/exhaustive-deps
  // a wrong password: the field is empty again and has the focus (after the commit: while the request ran it was locked)
  useEffect(() => { if (fehler?.art === 'passwort') feld.current?.focus(); }, [fehler]);
  const hatPasswort = fuer?.hasPassword !== false;
  const oeffnen = () => { if (!user) return; setFuer(user); setPasswort(''); setFehler(null); setStand('offen'); };
  const zurueck = () => { setPasswort(''); setFehler(null); setStand('zu'); };
  const loeschen = async () => {
    if (unterwegs.current || stand !== 'offen' || !kannLoeschen({ hatPasswort, passwort, laeuft: false })) return;
    unterwegs.current = true; setFehler(null); setStand('laeuft');
    try {
      const r = await deleteAccount(hatPasswort ? passwort : '');
      setPasswort('');
      if (r.private) { toast('Dein Konto ist gelöscht. Gleich erscheint die Anmeldeseite.'); return; } // the page reloads (private site)
      setFremd(r.foreign); setKopie(deviceCopy()); setStand('fertig');
    } catch (e) {
      const satz = loeschSatz(e as { status?: number; kind?: string; message?: string });
      setFehler(satz); setStand('offen');
      if (satz.art === 'passwort') setPasswort('');
      if (satz.art === 'abgemeldet') toast(satz.text); // the sheet shows the sign-in now
    } finally { unterwegs.current = false; }
  };
  const abmelden = async () => { try { await signOut(); } catch (e) { toast(e instanceof Error ? e.message : 'Abmelden nicht möglich.'); } };
  const kopieLoeschen = async () => {
    if (!confirm('Die Kopie von „Meine Werkstatt“ in diesem Browser löschen? Das lässt sich nicht zurücknehmen.')) return;
    if (await clearDeviceCopy()) { setKopie(null); toast('Die Kopie auf diesem Gerät ist gelöscht.'); }
  };
  const zeigt = stand === 'fertig' || stand === 'laeuft' || (stand !== 'zu' && !!user && user.id === fuer?.id);
  return { stand, zeigt, konto: fuer, hatPasswort, passwort, setPasswort, fehler, kopie, fremd, feld, oeffnen, zurueck, loeschen, abmelden, kopieLoeschen, kann: stand === 'offen' && kannLoeschen({ hatPasswort, passwort, laeuft: false }) };
}

function LoeschInhalt({ weg }: { weg: Weg }) {
  if (weg.stand === 'fertig') {
    return (
      <>
        <p className="small" role="status"><b>Dein Konto ist gelöscht.</b> Auf diesem Gerät bist du abgemeldet.</p>
        {weg.fremd ? <p className="small">Die Kopie der fremden Werkstatt, die hier geöffnet war, ist von diesem Gerät entfernt.</p> : null}
        {weg.kopie ? (
          <Field label="Auf diesem Gerät">
            <span className="small">In diesem Browser liegt noch die Kopie von „Meine Werkstatt“: {describe(weg.kopie)}. Sie gehört jetzt nur noch diesem Gerät. Fotos, die als Datei auf dem Server lagen, fehlen darin.</span>
            <button className="btn btn--sm btn--danger" style={{ alignSelf: 'flex-start' }} onClick={() => { void weg.kopieLoeschen(); }}>Kopie auf diesem Gerät löschen</button>
          </Field>
        ) : <p className="small muted">Von deinen Einträgen liegt nichts mehr auf diesem Gerät. Name, Ort, Aussehen und eine Sicherungskopie, falls es eine gibt, bleiben in diesem Browser, bis du die Websitedaten dieser Seite löschst.</p>}
      </>
    );
  }
  const laeuft = weg.stand === 'laeuft';
  return (
    <>
      <p className="small">Das Konto <b>{weg.konto?.email}</b> wird endgültig gelöscht. Das lässt sich nicht zurücknehmen.</p>
      <Field label="Das wird gelöscht">
        <ul className="konto-liste small">
          <li>das Konto: E-Mail-Adresse, Passwort und die Anmeldung auf allen Geräten</li>
          <li>deine Werkstätten auf dem Server mit allen Einträgen, Fotos und Dateien</li>
          <li>die Verbindung zur Bambu-Cloud, falls du eine eingerichtet hast</li>
          <li>deine Mitgliedschaft in den Werkstätten anderer</li>
        </ul>
      </Field>
      <Field label="Das bleibt">
        <ul className="konto-liste small">
          <li>die Werkstätten anderer, samt dem, was du dort eingetragen hast: Sie gehören ihren Eigentümern.</li>
          {isPrivateSite()
            ? <li>Auf diesem Gerät bleibt nichts: Diese Seite ist privat, mit dem Konto verschwindet auch die Kopie in diesem Browser.</li>
            : <li>die Kopie deiner eigenen Werkstatt auf diesem Gerät: Sie bleibt in diesem Browser, bis du sie entfernst. Den Knopf dafür siehst du gleich nach dem Löschen. Fotos, die als Datei auf dem Server liegen, fehlen dann darin. Die Kopie der Werkstatt von jemand anderem wird mit dem Konto von diesem Gerät entfernt, samt Entwürfen und Änderungen, die noch nicht gesendet sind.</li>}
        </ul>
        {isDemo ? null : <span className="xs muted">Was du behalten willst, sichere vorher: <button className="link" type="button" onClick={exportDatei}>JSON exportieren</button></span>}
      </Field>
      {weg.hatPasswort
        ? <Field label="Dein Passwort, zur Bestätigung"><input ref={weg.feld} className="input" type="password" autoComplete="current-password" maxLength={1000} disabled={laeuft} value={weg.passwort} onChange={(e) => weg.setPasswort(e.target.value)} /></Field>
        : <p className="small">Dieses Konto hat kein Passwort. Der Server löscht es nur, wenn deine Anmeldung jünger als zehn Minuten ist.</p>}
      <div className="konto-meldung" role="alert">{weg.fehler ? <span className="pill pill--bad xs"><span>{weg.fehler.text}{weg.fehler.art === 'frisch' ? <> <button className="link" type="button" onClick={() => { void weg.abmelden(); }}>Jetzt abmelden</button></> : null}</span></span> : null}</div>
    </>
  );
}

function LoeschFuss({ weg, close }: { weg: Weg; close: () => void }) {
  if (weg.stand === 'fertig') return <button className="btn" style={{ marginLeft: 'auto' }} onClick={close}>{weg.kopie ? 'Kopie behalten und schließen' : 'Schließen'}</button>;
  return (
    <>
      <button className="btn btn--ghost" disabled={weg.stand === 'laeuft'} onClick={weg.zurueck}>Abbrechen</button>
      <button className="btn btn--danger" style={{ marginLeft: 'auto' }} disabled={!weg.kann} onClick={() => { void weg.loeschen(); }}>{weg.stand === 'laeuft' ? 'Lösche …' : 'Konto endgültig löschen'}</button>
    </>
  );
}
