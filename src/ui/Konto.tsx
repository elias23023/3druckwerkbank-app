import { useEffect, useId, useLayoutEffect, useRef, useState, type FormEvent, type ReactNode, type RefObject } from 'react';
import { useStore } from '../store';
import { Sheet } from './Sheet';
import { Field, Seg } from './Glass';
import { IUser, IRefresh, IChevR } from './Icons';
import { useAuth, useSyncState, signInWithEmail, signUpWithEmail, signInWithGoogleCredential, sendPasswordReset, resetPassword, resetWho, confirmEmail, confirmWho, signInWithCode, signOut, signOutEverywhere, syncNow, takeRemote, renderGoogleButton, readBackups, restoreBackup, backupFits, dropBackup, remoteStand, goOn, workshopAway, conflictSides, askHealth, forgetAccount, internals, type Backup, type SyncCounts, type AuthState, type SyncState } from '../lib/cloud';
import { fmtTime, fmtDate, mehr } from '../lib/format';
import { isDemo, switchWorkspace } from '../lib/workspace';
import { sicherungName } from '../lib/sicherung';
import { tagText } from '../lib/termin';
import { useLive } from '../lib/live';
import { waitingForOthers } from '../lib/abgleichNotiz';
import { deleteAccount, clearDeviceCopy, deviceCopy, isPrivateSite, ladeZugang, signOutNote, type CloudUser } from '../lib/cloud';
import { loeschSatz, kannLoeschen, type LoeschSatz } from '../lib/kontoLoeschen';
import { fehlerSatz, abgleichSatz, zeichen, vergleich, unterschiedSatz, folgeSatz, zahlenSatz, eintraege, type Fehler, type Vergleich } from '../lib/verbindung';
import { entryTarget } from '../lib/eintragZiel';
import { KontoZeichenBild } from './KontoZeichen';
import { werkstattName } from './Bereich';
import { useSicherheit, sicherTitel, SicherheitInhalt, SicherheitFuss } from './KontoSicherheit';
import { bleibtSatz, codeGanz, restSatz } from '../lib/geraete';
import { navigate, parseHash } from '../router';

/**
 * Konto: Anmelden mit Google oder E-Mail, Registrieren, Passwort vergessen / zurücksetzen; angemeldet: wer, welche Werkstatt, der
 * Stand des Abgleichs in einer Zeile, die Wahl zwischen zwei Ständen, abmelden. Backend: /api auf derselben Domain (Hostinger; live
 * der Node-Server aus `server/`). Die gemeinsamen Werkstätten haben ihren eigenen Bogen
 * (src/ui/WerkstattBogen.tsx); hier steht nur die Zeile, die dorthin führt.
 */
const describe = (c?: SyncCounts) => (c ? `${mehr(c.projects, 'Projekt', 'Projekte')} · ${mehr(c.spools, 'Rolle', 'Rollen')} · ${mehr(c.devices, 'Gerät', 'Geräte')}${c.updatedAt ? ` · gespeichert ${fmtDate(c.updatedAt)} ${fmtTime(c.updatedAt)}` : ''}` : 'Stand unbekannt');

// ---- a question inside the sheet ----
// The questions with the heaviest consequences (replace a stand, sign out everywhere, delete the copy) were dialogs of the
// browser: no sentence of the app's own, no button that names the deed, and on the phone far from the thumb. They are asked the
// way the sheet asks „Eingaben verwerfen?“ (src/ui/Sheet.tsx): a bar at the foot of the sheet, „Abbrechen“ holds the focus.
interface FrageText { text: string; /** the button that does it, named after the deed */ ja: string; /** it destroys something: the button is red */ gefahr?: boolean }
type OffeneFrage = FrageText & { antwort: (ja: boolean) => void };
// The bar lies over the foot of the sheet, and some questions appear a moment after a press (a sign-out asks the server first):
// the second click of a double click on „Abmelden“ would land on the button that confirms. A yes in the first half second after
// the bar came onto the page does not count (counted from there, not from the asking: drawing it takes its time on a slow device).
const FRAGE_RUHE = 500;
type Fragen = (f: FrageText) => Promise<boolean>;
export function useFrage(): { frage: OffeneFrage | null; fragen: Fragen } {
  const [frage, setFrage] = useState<OffeneFrage | null>(null);
  const offen = useRef<OffeneFrage | null>(null);
  const fragen = useRef<Fragen>((f) => new Promise<boolean>((resolve) => {
    offen.current?.antwort(false); // a question that still stood: not confirmed
    const von = document.activeElement instanceof HTMLElement ? document.activeElement : null; // the button that asked gets the focus back
    const q: OffeneFrage = { ...f, antwort: (ja) => { if (offen.current !== q) return; offen.current = null; setFrage(null); resolve(ja); if (von?.isConnected) setTimeout(() => { if (!offen.current && von.isConnected && !von.matches(':disabled')) von.focus({ preventScroll: true }); }, 0); } };
    offen.current = q; setFrage(q);
  }));
  useEffect(() => () => { offen.current?.antwort(false); }, []); // the sheet closed under the question: nothing was confirmed
  return { frage, fragen: fragen.current };
}
export function Frage({ f }: { f: OffeneFrage | null }) {
  const id = useId();
  // which question stands on the page, and since when (an effect runs once the bar is drawn)
  const da = useRef<{ f: OffeneFrage | null; seit: number }>({ f: null, seit: 0 });
  useEffect(() => { da.current = { f, seit: performance.now() }; }, [f]);
  if (!f) return null;
  const ja = () => { if (da.current.f === f && performance.now() - da.current.seit >= FRAGE_RUHE) f.antwort(true); };
  return (
    // (Escape answers the question, not the sheet: the sheet's own listener sits on the window and would close it)
    <div className="sheet__frage konto-frage" role="alertdialog" aria-label={f.ja} aria-describedby={id} onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); f.antwort(false); } }}>
      <p className="small" id={id}>{f.text}</p>
      <button className="btn btn--sm btn--ghost" autoFocus onClick={() => f.antwort(false)}>Abbrechen</button>
      <button className={`btn btn--sm ${f.gefahr ? 'btn--danger' : 'btn--primary'}`} onClick={ja}>{f.ja}</button>
    </div>
  );
}
/** What went wrong (or, with `gut`, what happened), as a sentence that wraps. The box is always there, so a screen reader hears the text when it arrives. */
function Meldung({ text, gut = false, children }: { text: string; gut?: boolean; children?: ReactNode }) {
  return <div className="konto-meldung" role={gut ? 'status' : 'alert'}>{text ? <span className={`pill ${gut ? 'pill--ok' : 'pill--bad'} xs`}><span>{text}{children}</span></span> : null}</div>;
}
/** Who: picture or initial, name, address and the way of signing in. */
function Wer({ name, email, avatar, weg }: { name?: string | null; email: string; avatar?: string | null; weg?: string }) {
  const n = name || email;
  return <div className="konto-user">{avatar ? <img src={avatar} alt="" referrerPolicy="no-referrer" /> : <span className="konto-avatar">{n.slice(0, 1).toUpperCase()}</span>}<div className="col" style={{ gap: 2 }}><b className="small">{n}</b><span className="xs muted">{email}{weg ? ` · ${weg}` : ''}</span></div></div>;
}

// ---- the forms ----
// `bestaetigen`: the link of the confirmation mail, which needs the password chosen at the registration. `code`: the password was right
// and the account has the second step; nobody comes to this form before that.
type Modus = 'anmelden' | 'registrieren' | 'passwort' | 'neuesPasswort' | 'bestaetigen' | 'code';
const TITEL: Record<Modus, string> = { anmelden: 'Anmelden', registrieren: 'Neues Konto', passwort: 'Passwort vergessen', neuesPasswort: 'Neues Passwort', bestaetigen: 'Konto bestätigen', code: 'Code eingeben' };
const TAT: Record<Modus, string> = { anmelden: 'Anmelden', registrieren: 'Konto anlegen', passwort: 'Link senden', neuesPasswort: 'Passwort setzen', bestaetigen: 'Konto anlegen', code: 'Anmelden' };
const WARTET: Record<Modus, string> = { anmelden: 'Melde an …', registrieren: 'Lege Konto an …', passwort: 'Sende …', neuesPasswort: 'Setze Passwort …', bestaetigen: 'Lege Konto an …', code: 'Melde an …' };
const SATZ: Record<Modus, string> = {
  anmelden: 'Melde dich an, dann ist deine Werkstatt auf jedem Gerät da, auf dem du dich anmeldest.',
  registrieren: 'Lege ein Konto an. „Meine Werkstatt“ aus diesem Browser zieht mit um.',
  passwort: 'Gib deine E-Mail-Adresse ein. Du bekommst einen Link für ein neues Passwort.',
  neuesPasswort: 'Wähle ein neues Passwort für dein Konto.',
  bestaetigen: 'Gib das Passwort ein, das du beim Registrieren gewählt hast. Dann ist dein Konto angelegt.',
  code: 'Öffne deine Authenticator-App und gib den Code ein, der dort für 3Druckwerkbank steht.',
};
/** What the sheet shows right after a form did its work, until it is closed: a short „Geschafft“ instead of the management view. */
type Geschafft = 'neu' | 'angemeldet' | 'passwort';
const GESCHAFFT: Record<Geschafft, { titel: string; kopf: string; weiter: string }> = {
  neu: { titel: 'Geschafft', kopf: 'Dein Konto ist angelegt.', weiter: 'Weiter zur Werkstatt' },
  angemeldet: { titel: 'Angemeldet', kopf: 'Du bist angemeldet.', weiter: 'Fertig' },
  passwort: { titel: 'Geschafft', kopf: 'Dein neues Passwort gilt.', weiter: 'Fertig' },
};
interface FormStand { mode: Modus; email: string; password: string; zeigen: boolean; busy: boolean; err: string; code: string; ticket: string; /** the code belongs to a new password that already holds */ nachReset: boolean }
const LEER = { password: '', zeigen: false, err: '', code: '', ticket: '', nachReset: false };
function Formular({ id, s, auth, gref, mailRef, pwRef, set, wechsel, submit }: {
  id: string; s: FormStand; auth: AuthState; gref: RefObject<HTMLDivElement | null>; mailRef: RefObject<HTMLInputElement | null>; pwRef: RefObject<HTMLInputElement | null>;
  set: (p: Partial<FormStand>) => void; wechsel: (m: Modus) => void; submit: (e: FormEvent) => void;
}) {
  const hid = useId(); const { mode } = s; const neu = mode === 'registrieren' || mode === 'neuesPasswort'; const selbst = mode === 'anmelden' || mode === 'registrieren';
  return (
    <>
      {selbst ? <div className="konto-wahl" role="group" aria-label="Anmelden oder neues Konto"><Seg value={mode} options={[{ v: 'anmelden', l: 'Anmelden' }, { v: 'registrieren', l: 'Neues Konto' }]} onChange={wechsel} /></div> : null}
      <p className="small">{mode === 'neuesPasswort' && s.email ? <>Wähle ein neues Passwort für <b>{s.email}</b>.</> : mode === 'bestaetigen' && s.email ? <>Gib das Passwort ein, das du beim Registrieren gewählt hast. Dann ist das Konto <b>{s.email}</b> angelegt.</> : mode === 'code' && s.nachReset ? <><b>Dein neues Passwort gilt.</b> Zum Anmelden fehlt noch der Code aus deiner Authenticator-App.</> : SATZ[mode]}</p>
      {selbst && auth.google ? <><div ref={gref} className="konto-google-slot" /><div className="konto-oder"><span>oder mit E-Mail</span></div></> : null}
      {/* (key: another form is another set of fields, so the first one takes the focus again) */}
      <form id={id} key={mode} onSubmit={submit} className="col konto-form" aria-busy={s.busy || undefined}>
        {selbst || mode === 'passwort' ? <Field label="E-Mail-Adresse"><input ref={mailRef} className="input" type="email" inputMode="email" autoComplete="email" required autoFocus={!s.email || mode === 'passwort'} readOnly={s.busy} value={s.email} onChange={(e) => set({ email: e.target.value, err: '' })} /></Field> : null}
        {mode === 'code' ? (
          <Field label="Code">
            <input ref={pwRef} className="input konto-code" type="text" name="code" inputMode="numeric" autoComplete="one-time-code" autoCorrect="off" spellCheck={false} placeholder="123456" maxLength={20} required autoFocus aria-describedby={hid} readOnly={s.busy} value={s.code} onChange={(e) => set({ code: e.target.value, err: '' })} />
            <span className="xs muted" id={hid}>Oder ein Wiederherstellungscode.</span>
          </Field>
        ) : mode !== 'passwort' ? (
          <Field label={mode === 'neuesPasswort' ? 'Neues Passwort' : 'Passwort'}>
            <div className="konto-pw">
              <input ref={pwRef} className="input" type={s.zeigen ? 'text' : 'password'} autoComplete={neu ? 'new-password' : 'current-password'} required minLength={neu ? 8 : 1} maxLength={1000} autoFocus={mode === 'neuesPasswort' || mode === 'bestaetigen' || !!s.email} aria-describedby={neu ? hid : undefined} readOnly={s.busy} value={s.password} onChange={(e) => set({ password: e.target.value, err: '' })} />
              <button className="btn btn--sm btn--ghost konto-pw__zeigen" type="button" aria-label={s.zeigen ? 'Passwort verbergen' : 'Passwort zeigen'} onClick={() => set({ zeigen: !s.zeigen })}>{s.zeigen ? 'Verbergen' : 'Zeigen'}</button>
            </div>
            {neu ? <span className="xs muted" id={hid}>Mindestens 8 Zeichen.</span> : null}
          </Field>
        ) : null}
        <Meldung text={s.err} />
        <div className="konto-wege">
          {mode === 'anmelden' ? <button className="btn btn--ghost" type="button" disabled={s.busy} onClick={() => wechsel('passwort')}>Passwort vergessen?</button> : null}
          {selbst ? null : <button className="btn btn--ghost" type="button" disabled={s.busy} onClick={() => wechsel('anmelden')}>Zurück zur Anmeldung</button>}
          {/* a link that ran out or was used: the next step is a new one */}
          {mode === 'neuesPasswort' && s.err ? <button className="btn btn--ghost" type="button" disabled={s.busy} onClick={() => wechsel('passwort')}>Neuen Link anfordern</button> : null}
          {mode === 'bestaetigen' && s.err ? <button className="btn btn--ghost" type="button" disabled={s.busy} onClick={() => wechsel('registrieren')}>Noch einmal registrieren</button> : null}
        </div>
      </form>
    </>
  );
}

export function KontoSheet({ resetToken, neu, bestaetigen }: { resetToken?: string; neu?: boolean; /** the token of a confirmation mail */ bestaetigen?: string }) {
  const close = useStore((s) => s.closeSheet);
  const toast = useStore((s) => s.toast);
  const open = useStore((s) => s.openSheet);
  const auth = useAuth();
  const sync = useSyncState();
  const [form, setForm] = useState<FormStand>(() => ({ ...LEER, mode: resetToken ? 'neuesPasswort' : bestaetigen ? 'bestaetigen' : neu && !auth.last ? 'registrieren' : 'anmelden', email: resetToken || bestaetigen || auth.user ? '' : auth.last?.email ?? '', busy: false }));
  const set = (p: Partial<FormStand>) => setForm((f) => ({ ...f, ...p }));
  const [post, setPost] = useState<{ art: 'bestaetigen' | 'reset'; email: string } | null>(null);
  const [geschafft, setGeschafft] = useState<Geschafft | null>(null);
  const [fragt, setFragt] = useState(false); const [nochNicht, setNochNicht] = useState(false);
  const [geht, setGeht] = useState(false); const [meldung, setMeldung] = useState('');
  const gref = useRef<HTMLDivElement>(null); const mailRef = useRef<HTMLInputElement>(null); const pwRef = useRef<HTMLInputElement>(null);
  const fid = useId();
  const { frage, fragen } = useFrage();
  const weg = useKontoLoeschen(auth.user, fragen);
  const sich = useSicherheit(auth.user, fragen);
  const [reste, setReste] = useState<number | null>(null);   // recovery codes left, after one was used to sign in
  const wartend = useRef(bestaetigen);                        // the link of a new account that is not used yet
  const [link, setLink] = useState<{ email?: string } | null>(null); // what the server says about it while somebody is signed in (no address: it is dead)
  const { mode, busy } = form;

  // Whoever signs in or out, by whatever way (the form, Google, „Abmelden“, a session that ended): the password leaves the form.
  // After „Abmelden“ the address goes too (a shared computer); after a session that ended it stays, for the way back in.
  const uid = auth.user?.id; const letzte = auth.last?.email ?? ''; const war = useRef(uid);
  useLayoutEffect(() => {
    if (war.current === uid) return; war.current = uid;
    setPost(null); setMeldung(''); setGeht(false); setLink(null);
    if (uid === undefined) { setGeschafft(null); setReste(null); setForm({ ...LEER, mode: wartend.current ? 'bestaetigen' : 'anmelden', email: wartend.current ? '' : letzte, busy: false }); }
    else set(LEER);
  }, [uid]); // eslint-disable-line react-hooks/exhaustive-deps

  // (`auth.reach` and `post` among what it follows: „Keine Verbindung“ and „Schau in dein Postfach“ take the form away with its
  // slot; when it comes back with the same mode the slot is a new, empty element and the button has to be drawn into it again)
  useEffect(() => {
    if (auth.user || !auth.google || !auth.googleClientId || !gref.current || (mode !== 'anmelden' && mode !== 'registrieren')) return;
    return renderGoogleButton(gref.current, auth.googleClientId, async (credential) => { set({ err: '', busy: true }); setGeschafft('angemeldet'); try { await signInWithGoogleCredential(credential); } catch (e) { setGeschafft(null); if (!codeNoetig(e as Fehler, false)) set({ err: fehlerSatz(e as Fehler) }); } finally { set({ busy: false }); } });
  }, [auth.user, auth.google, auth.googleClientId, mode, auth.reach, post]); // eslint-disable-line react-hooks/exhaustive-deps

  // the form for a new password says for which account: the link may have been passed on by somebody else
  useEffect(() => { if (!resetToken) return; let da = true; resetWho(resetToken).then((e) => { if (da) setForm((f) => (f.mode === 'neuesPasswort' && !f.email ? { ...f, email: e } : f)); }).catch((e) => { if (da) setForm((f) => (f.mode === 'neuesPasswort' && !f.err ? { ...f, err: fehlerSatz(e as Fehler) } : f)); }); return () => { da = false; }; }, [resetToken]);
  // the same for the link of a new account. Asked while somebody is signed in, too: only a link that lives is worth signing out for
  useEffect(() => {
    if (!bestaetigen || !auth.ready || !wartend.current) return; let da = true; const drin = uid !== undefined;
    confirmWho(bestaetigen).then((e) => { if (!da) return; if (drin) setLink({ email: e }); else setForm((f) => (f.mode === 'bestaetigen' && !f.email ? { ...f, email: e } : f)); })
      .catch((e) => { if (!da) return; const tot = (e as Fehler).kind === 'link'; if (tot) wartend.current = undefined; if (drin) { if (tot) setLink({}); } else setForm((f) => (f.mode === 'bestaetigen' && !f.err ? { ...f, err: fehlerSatz(e as Fehler) } : f)); });
    return () => { da = false; };
  }, [bestaetigen, uid, auth.ready]); // eslint-disable-line react-hooks/exhaustive-deps
  /** The password (or Google) was right, and the account asks for a code: the form for it takes over, the password leaves. */
  const codeNoetig = (e: Fehler, nachReset: boolean): boolean => { if (e.kind !== 'second' || typeof e.ticket !== 'string') return false; const ticket = e.ticket; setForm((f) => ({ ...f, ...LEER, mode: 'code', ticket, nachReset, busy: false })); return true; };
  const wechsel = (m: Modus) => { if (!busy) setForm((f) => ({ ...f, ...LEER, mode: m })); }; // not while a form is on its way (its answer would land in the other one); the address stays, the password never moves to another form
  const submit = async (e: FormEvent) => {
    e.preventDefault(); if (busy) return;
    if (mode === 'code' && !codeGanz(form.code)) { set({ err: 'Der Code hat 6 Ziffern, ein Wiederherstellungscode 12.' }); pwRef.current?.focus(); return; }
    const adr = form.email.trim(); const pw = form.password;
    set({ err: '', busy: true }); let angelegt = false;
    // (set before the call: the account arrives in the middle of it, and the sheet must not show the management view in between)
    setGeschafft(mode === 'anmelden' ? 'angemeldet' : mode === 'code' ? (form.nachReset ? 'passwort' : 'angemeldet') : mode === 'registrieren' || mode === 'bestaetigen' ? 'neu' : mode === 'neuesPasswort' ? 'passwort' : null);
    try {
      if (mode === 'anmelden') await signInWithEmail(adr, pw);
      else if (mode === 'registrieren') { const u = await signUpWithEmail(adr, pw); if (!u) { setGeschafft(null); setPost({ art: 'bestaetigen', email: adr }); } }
      else if (mode === 'passwort') { await sendPasswordReset(adr); setPost({ art: 'reset', email: adr }); }
      else if (mode === 'code') setReste(await signInWithCode(form.ticket, form.code));
      else if (mode === 'bestaetigen') { if (bestaetigen) { const wer = await confirmEmail(bestaetigen, pw); wartend.current = undefined; angelegt = true; await signInWithEmail(wer, pw); } }
      else if (resetToken) await resetPassword(resetToken, pw);
      set({ ...LEER, busy: false });
    } catch (e2) {
      const f2 = e2 as Fehler; setGeschafft(null);
      if (codeNoetig(f2, mode === 'neuesPasswort')) return;
      if (f2.kind === 'ticket' || (mode === 'bestaetigen' && (f2.kind === 'exists' || angelegt))) { wartend.current = undefined; setForm((f) => ({ ...f, ...LEER, mode: 'anmelden', busy: false, err: fehlerSatz(f2) })); return; }
      if (f2.kind === 'link') wartend.current = undefined;
      set({ err: fehlerSatz(f2), busy: false });
      // the field to correct has the focus again (the button that was pressed is in the foot, far from the message)
      setTimeout(() => { const f = mode === 'passwort' ? mailRef.current : pwRef.current; f?.focus(); f?.select(); }, 0);
    }
  };
  const verbinden = async () => { setFragt(true); setNochNicht(false); try { await askHealth(); } finally { setFragt(false); setNochNicht(true); } };
  const abmelden = async (ueberall: boolean) => {
    setMeldung('');
    if (ueberall) {
      // said before and not after: on the private site signing out leads straight to the gate. Two seconds, then without the line.
      const wer = await Promise.race([ladeZugang().then((z) => bleibtSatz(z.shared), () => ''), new Promise<string>((r) => { setTimeout(r, 2000, ''); })]);
      if (!(await fragen({ text: `Auf allen Geräten abmelden? Du musst dich danach überall neu anmelden.${wer ? ` ${wer} Wer Zugang hat, steht in der Werkstatt unter „Mitglieder“.` : ''}`, ja: 'Überall abmelden' }))) return;
    }
    setGeht(true);
    try { if (await (ueberall ? signOutEverywhere : signOut)((grund) => fragen({ text: `${grund} Trotzdem ${ueberall ? 'auf allen Geräten ' : ''}abmelden?`, ja: 'Trotzdem abmelden', gefahr: true }))) toast(signOutNote(ueberall)); }
    catch (e) { setMeldung(fehlerSatz(e as Fehler)); }
    finally { setGeht(false); }
  };

  if (weg.zeigt) return <Sheet title={weg.stand === 'fertig' ? 'Konto gelöscht' : 'Konto löschen'} icon={<IUser />} onClose={close} sofort foot={<LoeschFuss weg={weg} close={close} />}><LoeschInhalt weg={weg} /><Frage f={frage} /></Sheet>;

  if (auth.user && sich.ansicht !== 'zu') return <Sheet title={sicherTitel(sich)} icon={<IUser />} onClose={() => { void sich.schliessen(close); }} sofort haelt={sich.haelt} foot={<SicherheitFuss s={sich} />}><SicherheitInhalt s={sich} /><Frage f={frage} /></Sheet>;

  if (!auth.ready) return <Sheet title="Konto" icon={<IUser />} onClose={close} sofort><p className="small muted" role="status">Verbinde …</p></Sheet>;

  const datenschutz = <button className="link" type="button" onClick={() => open({ kind: 'datenschutz' })}>Datenschutz</button>;

  if (auth.user) {
    const u = auth.user;
    if (geschafft && sync.status !== 'konflikt') {
      const g = GESCHAFFT[geschafft];
      return (
        <Sheet title={g.titel} icon={<IUser />} onClose={close} sofort foot={<button className="btn btn--primary konto-haupt" onClick={close}>{g.weiter}</button>}>
          <GeschafftInhalt art={geschafft} user={u} sync={sync} auth={auth} />
          {reste !== null ? <p className="small">{restSatz(reste)}</p> : null}
          <div className="row xs konto-leise"><button className="link" type="button" onClick={() => setGeschafft(null)}>Konto ansehen</button>{datenschutz}</div>
        </Sheet>
      );
    }
    return (
      <Sheet title="Konto" icon={<IUser />} onClose={close} sofort foot={<button className="btn konto-haupt" disabled={geht} aria-busy={geht || undefined} onClick={() => { void abmelden(false); }}>{geht ? 'Melde ab …' : 'Abmelden'}</button>}>
        <Wer name={u.name} email={u.email} avatar={u.avatar} weg={u.provider === 'google' ? 'Google' : 'E-Mail'} />
        {link ? <p className="small" role="status">{link.email ? <>Dein Link gehört zum neuen Konto <b>{link.email}</b>. Melde dich hier zuerst ab, dann geht es damit weiter.</> : 'Dieser Link wurde schon benutzt oder ist abgelaufen.'}</p> : null}
        {/* (two stands wait for a choice, so „Geschafft“ with this sentence did not come) */}
        {geschafft && reste !== null ? <p className="small" role="status">{restSatz(reste)}</p> : null}
        <Angemeldet auth={auth} sync={sync} fragen={fragen} melde={setMeldung} zeile={<button className="item sicher-zeile" type="button" aria-busy={sich.laeuft || undefined} onClick={() => { void sich.oeffnen(); }}><span className="grow">Sicherheit: <b>Geräte und zweiter Schritt</b></span><IChevR className="muted" aria-hidden /></button>} />
        <Meldung text={meldung} />
        <div className="row xs konto-leise">
          {datenschutz}
          <button className="link" type="button" disabled={geht} title="Beendet die Anmeldung auf allen Geräten" onClick={() => { void abmelden(true); }}>Überall abmelden</button>
          <button className="link" type="button" onClick={weg.oeffnen}>Konto löschen</button>
        </div>
        <Frage f={frage} />
      </Sheet>
    );
  }

  // The server cannot be reached right now (the app started without network, a 502 while a new build goes in). That is not
  // "signed out" and not "only in this browser": whoever was signed in here still is, and is asked for nothing.
  if (auth.reach === 'weg') {
    return (
      <Sheet title="Konto" icon={<IUser />} onClose={close} sofort foot={<button className="btn btn--primary konto-haupt" disabled={fragt} aria-busy={fragt || undefined} onClick={() => { void verbinden(); }}>{fragt ? 'Verbinde …' : auth.last ? 'Jetzt verbinden' : 'Noch einmal versuchen'}</button>}>
        {auth.last ? <Wer name={auth.last.name} email={auth.last.email} /> : null}
        <p className="small konto-stand" role="status"><KontoZeichenBild art="getrennt" ruhig /><span>{auth.last
          ? (isDemo ? 'Keine Verbindung zum Konto. Du siehst die Beispiel-Werkstatt; sie liegt nur in diesem Browser.' : workshopAway() ? 'Deine Werkstatt liegt im Konto und ist gerade nicht erreichbar. Für eine Kopie war in diesem Browser kein Platz, deshalb ist sie hier leer. Was du jetzt einträgst, kommt dazu, sobald die Verbindung wieder da ist.' : 'Keine Verbindung zum Konto. Du arbeitest in diesem Browser weiter. Deine Änderungen werden gesendet, sobald die Verbindung wieder da ist.')
          : 'Der Server ist gerade nicht erreichbar. Deine Werkstatt ist auf diesem Gerät da. Anmelden kannst du dich, sobald die Verbindung wieder steht.'}</span></p>
        <Meldung text={nochNicht && !fragt ? 'Noch keine Verbindung. Die App fragt von selbst wieder nach.' : ''} />
        <div className="row xs konto-leise">{datenschutz}</div>
      </Sheet>
    );
  }

  if (auth.reach === 'ohne' || !auth.configured) {
    return (
      <Sheet title="Konto" icon={<IUser />} onClose={close} sofort>
        <p className="small">Auf dieser Seite ist das Konto noch nicht eingerichtet. Deine Werkstatt liegt in diesem Browser.</p>
        {/* for whoever sets the server up, not for the people who use the app */}
        {import.meta.env.DEV ? <p className="small muted">Entwicklung: Der Konto-Dienst antwortet hier nicht (Anleitung: <code>docs/Login-Einrichtung.md</code>). Die Vorschau hat keinen Server.</p> : null}
        <div className="row xs konto-leise">{datenschutz}</div>
      </Sheet>
    );
  }

  if (post) {
    return (
      <Sheet title={post.art === 'bestaetigen' ? 'Fast fertig' : 'Passwort vergessen'} icon={<IUser />} onClose={close} sofort foot={<button className="btn konto-haupt" onClick={() => { setPost(null); wechsel('anmelden'); }}>Zurück zur Anmeldung</button>}>
        <p className="small" role="status">{post.art === 'bestaetigen'
          ? <><b>Schau in dein Postfach.</b> Der Link an {post.email} gilt eine Stunde. Erst mit ihm und deinem Passwort wird dein Konto angelegt.</>
          : <><b>Schau in dein Postfach.</b> Wenn es ein Konto mit {post.email} gibt, ist ein Link für ein neues Passwort unterwegs. Er gilt eine Stunde.</>}</p>
        <p className="small muted">Nichts gekommen? Sieh im Spam-Ordner nach.</p>
        <div className="konto-wege"><button className="btn btn--ghost" type="button" onClick={() => { setPost(null); wechsel(post.art === 'bestaetigen' ? 'registrieren' : 'passwort'); }}>Andere Adresse verwenden</button></div>
      </Sheet>
    );
  }

  // a server that sends no mail cannot send the link either: say so instead of a form that promises one
  const ohneMail = mode === 'passwort' && auth.mail === false;
  return (
    <Sheet title={TITEL[mode]} icon={<IUser />} onClose={close} sofort foot={ohneMail
      ? <button className="btn konto-haupt" onClick={() => wechsel('anmelden')}>Zurück zur Anmeldung</button>
      : <button className="btn btn--primary konto-haupt" type="submit" form={fid} disabled={busy} aria-busy={busy || undefined}>{busy ? WARTET[mode] : TAT[mode]}</button>}>
      {auth.ended ? (
        <div className="konto-ende" role="status">
          <p className="small"><KontoZeichenBild art="braucht" ruhig /><span>Deine Anmeldung ist abgelaufen oder wurde auf einem anderen Gerät beendet. Melde dich wieder an, dann werden deine Änderungen gespeichert.</span></p>
          <button className="link" type="button" onClick={forgetAccount}>Ohne Konto weiterarbeiten</button>
        </div>
      ) : null}
      {ohneMail
        ? <p className="small">Dieser Server verschickt keine E-Mails. Bitte den Betreiber dieser Seite um ein neues Passwort.</p>
        : <Formular id={fid} s={form} auth={auth} gref={gref} mailRef={mailRef} pwRef={pwRef} set={set} wechsel={wechsel} submit={(e) => { void submit(e); }} />}
      <span className="xs faint konto-fuss">Konto und Daten liegen auf dem Server dieser Werkstatt, nirgendwo sonst. Du kannst dich jederzeit abmelden; die Daten bleiben dann in diesem Browser. <button className="link konto-leise__im-text" type="button" onClick={() => open({ kind: 'datenschutz' })}>Datenschutz</button></span>
    </Sheet>
  );
}

/** Right after „Konto anlegen“, „Anmelden“ or a new password: what happened, and what happens to the workshop. */
function GeschafftInhalt({ art, user, sync, auth }: { art: Geschafft; user: CloudUser; sync: SyncState; auth: AuthState }) {
  const stockt = sync.status === 'fehler' || auth.reach === 'weg';
  const stand = isDemo ? 'Du siehst gerade die Beispiel-Werkstatt. Sie wird nicht im Konto gespeichert. Ins Konto kommt „Meine Werkstatt“.'
    : stockt ? abgleichSatz({ status: sync.status, error: sync.error, reach: auth.reach })
      : sync.status === 'bereit' ? (art === 'neu' ? '„Meine Werkstatt“ liegt jetzt im Konto. Jede Änderung wird von nun an dort gespeichert.' : 'Alles gespeichert. Dieser Browser und dein Konto haben denselben Stand.')
        : sync.status === 'speichert' ? 'Speichere …' : art === 'neu' ? 'Deine Werkstatt wird ins Konto gelegt …' : 'Lade deinen Stand …';
  return (
    <>
      <p className="small"><b>{GESCHAFFT[art].kopf}</b> {art === 'neu' ? `Du bist als ${user.email} angemeldet.` : `Angemeldet als ${user.email}.`}</p>
      <p className="small konto-stand" role="status"><KontoZeichenBild art={isDemo ? 'kein' : stockt ? 'getrennt' : sync.status === 'bereit' ? 'gespeichert' : 'speichert'} ruhig /><span>{stand}</span></p>
      {isDemo ? <button className="btn btn--sm" style={{ alignSelf: 'flex-start' }} onClick={() => switchWorkspace('echt')}>Zu „Meine Werkstatt“ wechseln</button> : null}
      {art === 'neu' ? <p className="small muted">Auf einem anderen Gerät meldest du dich mit derselben E-Mail-Adresse an. Dann ist deine Werkstatt auch dort.</p> : null}
    </>
  );
}

/** Signed in: the state of the sync in one line, the workshop, the choice between two stands, the backup copy. */
function Angemeldet({ auth, sync, fragen, melde, zeile: sicherheit }: { auth: AuthState; sync: SyncState; fragen: Fragen; melde: (text: string) => void; /** the row that leads to „Sicherheit“ */ zeile: ReactNode }) {
  const open = useStore((s) => s.openSheet); const close = useStore((s) => s.closeSheet);
  const live = useLive();
  // (read carefully: `rejected` is younger than this sheet)
  const rejected = (Array.isArray((live as { rejected?: unknown }).rejected) ? (live as { rejected?: unknown }).rejected : []) as { coll: string; id: string }[];
  const [laeuft, setLaeuft] = useState(false); const [abgeglichen, setAbgeglichen] = useState('');
  const status = sync.status;
  useEffect(() => { if (status !== 'bereit') setAbgeglichen(''); }, [status]); // „Abgeglichen um …“ holds only until something happens again
  if (isDemo) return <><Field label="Abgleich"><span className="small">Die Beispiel-Werkstatt wird nicht im Konto gespeichert. In „Meine Werkstatt“ landen deine echten Daten im Konto.</span><button className="btn btn--sm" style={{ alignSelf: 'flex-start' }} onClick={() => switchWorkspace('echt')}>Zu „Meine Werkstatt“ wechseln</button></Field>{sicherheit}</>;

  const z = zeichen({ ready: true, reach: auth.reach, user: true, known: true, demo: false, status, error: sync.error, refused: rejected.length });
  const stockt = status === 'fehler' || auth.reach === 'weg';
  const zeile = status === 'konflikt' || stockt ? abgleichSatz({ status, error: sync.error, reach: auth.reach, refused: rejected.length })
    : status === 'lädt' ? 'Lade deinen Stand …' : status === 'speichert' ? 'Speichere …'
      : abgeglichen ? `Abgeglichen um ${abgeglichen}. Alles gespeichert.`
        : sync.lastSyncAt ? `Gespeichert, zuletzt ${fmtDate(sync.lastSyncAt)} ${fmtTime(sync.lastSyncAt)}` : status === 'bereit' ? 'Alles gespeichert.' : 'Verbinde …';
  const abgleichen = async () => {
    melde(''); setLaeuft(true); setAbgeglichen('');
    try { if (auth.reach === 'weg') await askHealth(); await syncNow(); if (internals.getSync().status === 'bereit') setAbgeglichen(fmtTime(new Date())); }
    catch (e) { melde(fehlerSatz(e as Fehler)); }
    finally { setLaeuft(false); }
  };
  // a refused entry: the way to the place where it can be changed (the first one that is still there)
  const ziel = status === 'fehler' ? rejected.map((r) => entryTarget(r.coll, r.id, useStore.getState())).find((t) => !!t) : undefined;
  const ansehen = () => { if (!ziel) return; close(); if (ziel.hash) navigate(parseHash(ziel.hash)); if (ziel.sheet) open(ziel.sheet); };
  const werkstatt = live.on ? live.workshops.find((w) => w.id === live.activeId) : undefined;
  return (
    <>
      <div className="konto-stand" role="status"><KontoZeichenBild art={laeuft ? 'speichert' : z.art} ruhig /><span className="small">{laeuft ? 'Gleiche ab …' : zeile}</span></div>
      {status === 'konflikt' ? (sync.platz ? <Fremdstand fragen={fragen} melde={melde} /> : <Konflikt sync={sync} fragen={fragen} melde={melde} />) : (
        <div className="konto-taten">
          <button className="btn btn--sm" disabled={laeuft || status === 'lädt'} onClick={() => { void abgleichen(); }}><IRefresh width={13} height={13} /> {stockt ? 'Noch einmal versuchen' : 'Jetzt abgleichen'}</button>
          {ziel ? <button className="btn btn--sm" onClick={ansehen}>Eintrag ansehen</button> : null}
        </div>
      )}
      {werkstatt ? <button className="item konto-zeile" type="button" onClick={() => open({ kind: 'werkstatt' })}><span className="grow">Werkstatt: <b>{werkstattName(werkstatt)}</b> <span className="muted">· verwalten</span></span><IChevR className="muted" aria-hidden /></button> : null}
      {sicherheit}
      {status === 'konflikt' && !sync.platz ? null : <Sicherungen fragen={fragen} melde={melde} />}
      <span className="xs muted">Jede Änderung wird sofort gespeichert und erscheint bei allen Mitgliedern der Werkstatt. Auf einem anderen Gerät genügt die Anmeldung.</span>
    </>
  );
}

/**
 * Two stands of the workshop, one on this device and one in the account, and the user chooses. Nothing is overwritten before
 * that, and no choice destroys a stand: the side that loses is kept as a backup copy on this device (the account's side is
 * fetched and stored first; if that fails, nothing is replaced, and the sheet offers the file instead: `Eng`). The cards say what each side holds and how they differ.
 */
function Konflikt({ sync, fragen, melde }: { sync: SyncState; fragen: Fragen; melde: (text: string) => void }) {
  const toast = useStore((s) => s.toast);
  const [v, setV] = useState<Vergleich | null>(null);
  const [tut, setTut] = useState<'' | 'hier' | 'konto'>('');
  useEffect(() => { let da = true; conflictSides().then((s) => { if (da && s) setV(vergleich(s.local, s.remote)); }).catch(() => { /* without the numbers the counts of the sync stand in the cards */ }); return () => { da = false; }; }, []);
  const [eng, setEng] = useState<{ wo: 'hier' | 'konto'; text: string } | null>(null); // the copy of the losing side does not fit into this browser
  const fehlt = (wo: 'hier' | 'konto', e: unknown) => { if ((e as { platz?: boolean }).platz) setEng({ wo, text: (e as Error).message }); else melde(fehlerSatz(e as Fehler)); };
  const hier = async () => {
    melde(''); setEng(null);
    const folge = v ? folgeSatz(v, 'hier') : 'Der Stand im Konto wird ersetzt, auch auf deinen anderen Geräten.';
    if (!(await fragen({ text: `${folge} Vorher wird der Stand aus dem Konto auf diesem Gerät gesichert.`, ja: 'Konto-Stand ersetzen', gefahr: true }))) return;
    setTut('hier');
    try { await syncNow(true); if (internals.getSync().status === 'bereit') toast('Der Stand dieses Geräts liegt jetzt im Konto. Der vorige Stand aus dem Konto ist auf diesem Gerät gesichert.'); }
    catch (e) { fehlt('hier', e); }
    finally { setTut(''); }
  };
  const konto = async () => {
    melde(''); setEng(null); setTut('konto');
    try { await takeRemote(); } catch (e) { fehlt('konto', e); } finally { setTut(''); }
  };
  const engHier = eng?.wo === 'hier' ? <Eng text={eng.text} melde={melde} fragen={fragen} datei={async () => { const r = await remoteStand(); if (r) standAlsDatei(r, new Date(), 'konto'); }} ja="Ohne Sicherung ersetzen"
    frage="Den Stand im Konto ohne Sicherung in diesem Browser ersetzen?" weiter={() => syncNow(true, true)} /> : null;
  const engKonto = eng?.wo === 'konto' ? <Eng text={eng.text} melde={melde} fragen={fragen} datei={exportDatei} ja="Ohne Sicherung übernehmen"
    frage="Den Stand dieses Geräts ohne Sicherung in diesem Browser ersetzen?" weiter={() => takeRemote(true)} /> : null;
  const datum = (iso?: string) => (iso ? <span className="xs muted">Letzte Änderung an einem Projekt: {fmtDate(iso)} {fmtTime(iso)}</span> : null);
  return (
    <div className="col konto-konflikt">
      <div className="konto-seiten">
        <div className="konto-side">
          <b className="small">Auf diesem Gerät</b>
          <span className="xs">{v ? v.hier.zahlen : describe(sync.local)}</span>{datum(v?.hier.geaendert)}
          {v ? <span className="xs muted">Wählst du diesen Stand: {folgeSatz(v, 'hier')}</span> : null}
          <button className="btn btn--sm" disabled={!!tut} onClick={() => { void hier(); }}>{tut === 'hier' ? 'Ersetze …' : 'Konto durch diesen Stand ersetzen'}</button>{engHier}
        </div>
        <div className="konto-side">
          <b className="small">Im Konto</b>
          <span className="xs">{v ? v.konto.zahlen : describe(sync.remote)}</span>{datum(v?.konto.geaendert)}
          {v ? <span className="xs muted">Wählst du diesen Stand: {folgeSatz(v, 'konto')}</span> : null}
          <button className="btn btn--sm" disabled={!!tut} onClick={() => { void konto(); }}>{tut === 'konto' ? 'Übernehme …' : 'Stand aus dem Konto übernehmen'}</button>{engKonto}
        </div>
      </div>
      {v && unterschiedSatz(v) ? <p className="xs">{unterschiedSatz(v)}</p> : null}
      <span className="xs muted">Solange du nicht gewählt hast, wird nichts überschrieben. Der Stand, den du nicht wählst, bleibt als Sicherung auf diesem Gerät. Du findest sie danach hier im Konto. <button className="link" type="button" onClick={exportDatei}>Stand dieses Geräts als Datei speichern</button></span>
    </div>
  );
}

/**
 * The copy of a stand that is about to be replaced does not fit into this browser. Nothing was replaced; here is the way on that
 * does not end at the same sentence again: the stand as a file, and then without the copy.
 */
function Eng({ text, datei, frage, ja, weiter, fragen, melde }: { text: string; datei: () => unknown; frage: string; ja: string; weiter: () => Promise<unknown>; fragen: Fragen; melde: (text: string) => void }) {
  const [tut, setTut] = useState(false); const [datiert, setDatiert] = useState(false); // (the question may only speak of a file that was saved)
  const tu = async (fn: () => unknown) => { melde(''); setTut(true); try { await fn(); if (fn === datei) setDatiert(true); } catch (e) { melde(fehlerSatz(e as Fehler)); } finally { setTut(false); } };
  const box = useRef<HTMLDivElement>(null); useEffect(() => { box.current?.scrollIntoView({ block: 'nearest' }); }, []);
  return (
    <div className="konto-eng col" ref={box}>
      <span className="xs" role="alert">{text} Speichere ihn als Datei, dann geht es ohne diese Sicherung weiter.</span>
      <div className="konto-taten">
        <button className="btn btn--sm" type="button" disabled={tut} onClick={() => { void tu(datei); }}>Als Datei speichern</button>
        <button className="btn btn--sm" type="button" disabled={tut} onClick={() => { void (async () => { if (await fragen({ text: `${frage} ${datiert ? 'Dieser Stand ist dann nur noch in der Datei, die du gespeichert hast.' : 'Dieser Stand ist danach weg, du hast ihn noch nicht als Datei gespeichert.'}`, ja, gefahr: true })) await tu(weiter); })(); }}>{ja}</button>
      </div>
    </div>
  );
}
/** Signed in, and what lies in this browser belongs to somebody else, is in no account and has no room beside the one of this account. */
function Fremdstand({ fragen, melde }: { fragen: Fragen; melde: (text: string) => void }) {
  const keys = Object.keys(eintraege(useStore.getState() as unknown as Record<string, unknown>));
  return (
    <div className="konto-konflikt col">
      <p className="small">In diesem Browser liegt noch ein Stand, der nicht zu deinem Konto gehört: {zahlenSatz(keys)}. Im Konto fehlt davon etwas oder alles.</p>
      <Eng text="Er passt nicht als Sicherung neben deine Werkstatt. Deshalb ist noch nichts ersetzt." melde={melde} fragen={fragen} datei={exportDatei} ja="Meine Werkstatt laden"
        frage="Deine Werkstatt aus dem Konto laden? Sie ersetzt den Stand in diesem Browser." weiter={goOn} />
    </div>
  );
}

/** What the backup copy holds, in the words of the moment it was taken (`reason` in src/lib/cloud.ts and live.ts). */
const GRUND: Record<string, string> = {
  'Stand aus dem Konto übernommen': 'Stand dieses Browsers, bevor der aus dem Konto geladen wurde',
  'Stand aus dem Konto, bevor er ersetzt wurde': 'Stand aus dem Konto, bevor er ersetzt wurde',
  'vor dem Wiederherstellen': 'Stand vor dem Zurückholen der vorigen Sicherung',
  Kontowechsel: 'Stand dieses Browsers vor dem Wechsel des Kontos',
  'Werkstatt gewechselt': 'Stand dieses Browsers vor dem Wechsel der Werkstatt',
  'Ein Tab der alten Version': 'Stand eines Tabs, der noch die alte Fassung der App zeigte',
};
/** A stand as a file, the way „Sicherung einlesen“ takes it back. */
function standAlsDatei(state: unknown, am: Date, wort: string) {
  const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' }); const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = `3druckwerkbank-${wort}-${tagText(am)}.json`; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000); useStore.getState().toast(`Gespeichert: ${a.download}`);
}
/** The backup copies on this device, each until it is removed: what it is, the way back, the way out as a file. And what waits here for another account. */
function Sicherungen({ fragen, melde }: { fragen: Fragen; melde: (text: string) => void }) {
  const [, neu] = useState(0); const uid = useAuth().user?.id ?? 0, andere = waitingForOthers(uid);
  const zeile = (b: Backup) => {
    const zurueck = async () => {
      melde('');
      const text = 'Die Sicherung zurückholen? Sie ersetzt den Stand im Konto, auch auf deinen anderen Geräten. Der jetzige Stand wird vorher gesichert.';
      if (!(await fragen({ text, ja: 'Sicherung zurückholen', gefahr: true }))) return;
      if (restoreBackup(b)) useStore.getState().toast('Sicherung zurückgeholt. Der Stand von eben ist jetzt die Sicherung.');
    };
    const weg = async () => { melde(''); if (await fragen({ text: 'Diese Sicherung aus dem Browser entfernen? Was nur in ihr steht, ist danach weg.', ja: 'Sicherung entfernen', gefahr: true })) { dropBackup(b.key); neu((n) => n + 1); } };
    return (
      <div className="konto-sicherung xs" key={b.key}>
        <span><b>Sicherung</b> vom {fmtDate(b.at)} {fmtTime(b.at)}: {zahlenSatz(Object.keys(eintraege(b.state as unknown as Record<string, unknown>)))}. {GRUND[b.reason] ?? b.reason}. Sie liegt in diesem Browser.</span>
        {backupFits(b) ? null : <span className="muted">Sie gehört nicht zur geöffneten Werkstatt und lässt sich hier nicht zurückholen.</span>}
        <div className="row konto-leise">
          {backupFits(b) ? <button className="link" type="button" onClick={() => { void zurueck(); }}>Zurückholen</button> : null}
          <button className="link" type="button" onClick={() => standAlsDatei(b.state, new Date(b.at), 'sicherung')}>Als Datei speichern</button>
          <button className="link" type="button" onClick={() => { void weg(); }}>Entfernen</button>
        </div>
      </div>
    );
  };
  return (
    <>
      {andere ? <p className="xs konto-sicherung">{andere === 1 ? 'Eine Änderung eines anderen Kontos wartet' : `${andere} Änderungen eines anderen Kontos warten`} in diesem Browser. {andere === 1 ? 'Sie geht' : 'Sie gehen'} dorthin, sobald es sich hier wieder anmeldet.</p> : null}
      {readBackups().map(zeile)}
    </>
  );
}

// ---- Konto löschen ----
// The flow lives inside the account sheet (same sheet, other content): what goes, what stays, the password, one red button.
// Nothing is sent before that button; every answer of the server has its own sentence (src/lib/kontoLoeschen.ts).
let gleichLoeschen = false;
/** Opens the account sheet directly on „Konto löschen“ (the privacy page, src/ui/Datenschutz.tsx). */
export function kontoLoeschenOeffnen() { gleichLoeschen = true; useStore.getState().openSheet({ kind: 'konto' }); }
/** The same file as „Sicherung speichern“ in the settings (src/ui/About.tsx), under the same name: it says which workshop it holds. */
export function exportDatei() {
  const s = useStore.getState(); const blob = new Blob([s.exportJson()], { type: 'application/json' }); const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = sicherungName(isDemo ? 'demo' : 'echt', new Date()); a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000); s.toast(`Gespeichert: ${a.download}`);
}

type Weg = ReturnType<typeof useKontoLoeschen>;
/** The sentence that says why the red button is still locked (one sheet at a time, so one id). */
const LEER_ID = 'konto-loeschen-leer';
/** `stand`: zu (the account as usual), offen (the flow), laeuft (the request), fertig (deleted, signed out). */
function useKontoLoeschen(user: CloudUser | null, fragen: Fragen) {
  const toast = useStore((s) => s.toast);
  const [stand, setStand] = useState<'zu' | 'offen' | 'laeuft' | 'fertig'>(() => (gleichLoeschen && user ? 'offen' : 'zu'));
  const [fuer, setFuer] = useState<CloudUser | null>(user);          // the account the flow was opened for
  const [passwort, setPasswort] = useState('');
  const [fehler, setFehler] = useState<LoeschSatz | null>(null);
  const [kopie, setKopie] = useState<SyncCounts | null>(null);        // what still lies on this device afterwards
  const [fremd, setFremd] = useState(false);                          // the copy of somebody else's workshop was removed
  const [kopieWeg, setKopieWeg] = useState(false);                    // the user removed the copy of the own workshop afterwards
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
  const abmelden = async () => { try { await signOut((grund) => fragen({ text: `${grund} Trotzdem abmelden?`, ja: 'Trotzdem abmelden', gefahr: true })); } catch (e) { toast(e instanceof Error ? e.message : 'Abmelden nicht möglich.'); } };
  const kopieLoeschen = async () => {
    if (!(await fragen({ text: 'Die Kopie von „Meine Werkstatt“ in diesem Browser löschen? Das lässt sich nicht zurücknehmen.', ja: 'Kopie löschen', gefahr: true }))) return;
    if (await clearDeviceCopy()) { setKopie(null); setKopieWeg(true); toast('Die Kopie auf diesem Gerät ist gelöscht.'); }
  };
  const zeigt = stand === 'fertig' || stand === 'laeuft' || (stand !== 'zu' && !!user && user.id === fuer?.id);
  return { stand, zeigt, konto: fuer, hatPasswort, passwort, setPasswort, fehler, kopie, kopieWeg, fremd, feld, oeffnen, zurueck, loeschen, abmelden, kopieLoeschen, kann: stand === 'offen' && kannLoeschen({ hatPasswort, passwort, laeuft: false }) };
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
        ) : weg.kopieWeg
          ? <p className="small muted" role="status">Auf diesem Gerät liegt nichts mehr von deiner Werkstatt. Nur das Aussehen (hell oder dunkel, Bewegung) bleibt.</p>
          : <p className="small muted">Von deinen Einträgen liegt nichts mehr auf diesem Gerät. Name, Ort, Aussehen und eine Sicherungskopie, falls es eine gibt, bleiben in diesem Browser, bis du die Websitedaten dieser Seite löschst.</p>}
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
          {isPrivateSite() ? null : <li>auf diesem Gerät: die Kopie einer fremden Werkstatt, falls eine geöffnet ist, samt Entwürfen und Änderungen, die noch nicht gesendet sind</li>}
        </ul>
      </Field>
      <Field label="Das bleibt">
        <ul className="konto-liste small">
          <li>die Werkstätten anderer, samt dem, was du dort eingetragen hast: Sie gehören ihren Eigentümern.</li>
          {isPrivateSite()
            ? <li>Auf diesem Gerät bleibt nichts: Diese Seite ist privat, mit dem Konto verschwindet auch die Kopie in diesem Browser.</li>
            : <li>die Kopie deiner eigenen Werkstatt in diesem Browser, bis du sie entfernst. Den Knopf dafür siehst du gleich danach. Fotos vom Server fehlen dann darin.</li>}
        </ul>
        {isDemo ? null : <span className="xs muted">Was du behalten willst, sichere vorher: <button className="link" type="button" onClick={exportDatei}>Sicherung speichern</button></span>}
      </Field>
      {weg.hatPasswort
        ? <Field label="Dein Passwort, zur Bestätigung"><input ref={weg.feld} className="input" type="password" autoComplete="current-password" maxLength={1000} autoFocus disabled={laeuft} value={weg.passwort} onChange={(e) => weg.setPasswort(e.target.value)} />{weg.passwort ? null : <span className="xs muted" id={LEER_ID}>Gib dein Passwort ein, dann wird der Knopf frei.</span>}</Field>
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
      <button className="btn btn--danger" style={{ marginLeft: 'auto' }} disabled={!weg.kann} aria-describedby={weg.hatPasswort && !weg.passwort ? LEER_ID : undefined} onClick={() => { void weg.loeschen(); }}>{weg.stand === 'laeuft' ? 'Lösche …' : 'Konto endgültig löschen'}</button>
    </>
  );
}
