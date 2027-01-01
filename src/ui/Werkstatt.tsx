import { useEffect, useRef, useState, useSyncExternalStore, type FormEvent, type ReactNode } from 'react';
import { useStore } from '../store';
import { Field } from './Glass';
import { Sofortwahl } from './Sofortwahl';
import { internals, useAuth, useSyncState } from '../lib/cloud';
import { zeichen } from '../lib/verbindung';
import { fmtNum, fmtTime } from '../lib/format';
import { ITrash } from './Icons';
import { kopiereSpaeter } from '../lib/kopieren';
import { useBambu, bambuLogin, bambuSendCode, bambuLogout, bambuLine, bambuDiagnose, STATUS_TEXT } from '../lib/bambu';
import { useLive, createWorkshop, renameWorkshop, deleteWorkshop, invite, revokeInvite, setRole, removeMember, ROLE_LABEL, type Member, type Role } from '../lib/live';
import { hinweisGelesen, offeneWerkstatt, rolleOffen, sageWeg, useWerkstaetten, useWerkstattHinweis, werkstattName } from './Bereich';
import { Leserzeile, WerkstattWahl, verbindungsSatz } from './BereichBogen';

/**
 * The shared workshops: which one is open, switching, creating, renaming, members and roles, invitations, leaving, deleting,
 * storage, the Bambu account. Until 12/2026 all of this stood in the account sheet (seven themes in one sheet; on the phone
 * 841 px of content in 553 px). It has its own sheet now (src/ui/WerkstattBogen.tsx); the account sheet keeps one row that leads here
 * (src/ui/Konto.tsx).
 */

// ---- small parts ----
type Fehler = { wo: string; text: string } | null;
/** One action at a time; what went wrong is kept with the place that asked for it, so the sentence stands beside its button. */
function useTun() {
  const [busy, setBusy] = useState(''); const [fehler, setFehler] = useState<Fehler>(null);
  const tun = async (wo: string, fn: () => Promise<unknown>) => {
    setBusy(wo); setFehler(null);
    try { await fn(); return true; } catch (e) { setFehler({ wo, text: verbindungsSatz(e) }); return false; } finally { setBusy(''); }
  };
  return { busy, fehler, tun, sag: (wo: string, text: string) => setFehler({ wo, text }), still: () => setFehler(null) };
}
type Tun = ReturnType<typeof useTun>;
/** The answer to the last row of the sheet appears below its edge: brought into view, by the body of the sheet alone (never the page). */
const insBild = (el: HTMLElement | null) => { const body = el?.closest<HTMLElement>('.sheet__body'); if (!el || !body) return; const d = el.getBoundingClientRect().bottom - body.getBoundingClientRect().bottom; if (d > 0) body.scrollTop += d + 8; };
function Meldung({ f, wo }: { f: Fehler; wo: string }) { return f && f.wo === wo ? <span ref={insBild} className="pill pill--bad xs ws-meldung" role="alert">{f.text}</span> : null; }

/**
 * A question inside the sheet, in place of the browser's own dialog (which names the page's address, cannot be styled, and is
 * switched off in some installed apps). `tippe`: the answer wants this word typed (deleting a whole workshop); `passwort`: and the
 * password of the account, which `onJa` gets (undefined for an account that has none).
 */
function Frage({ children, ja, onJa, onNein, busy, tippe, passwort = false }: { children: ReactNode; ja: string; onJa: (passwort: string) => void; onNein: () => void; busy?: boolean; tippe?: string; passwort?: boolean }) {
  const [wert, setWert] = useState(''); const [falsch, setFalsch] = useState<'' | 'name' | 'passwort'>(''); const [pw, setPw] = useState('');
  const feld = useRef<HTMLInputElement>(null); const pwFeld = useRef<HTMLInputElement>(null);
  // „Abbrechen“ gives the focus back to the button that asked (read while the question is drawn for the first time, before a
  // control of the question takes the focus)
  const vorher = useRef<Element | null>(null); if (vorher.current === null) vorher.current = document.activeElement;
  const nein = useRef(onNein); nein.current = onNein;
  const box = useRef<HTMLDivElement>(null);
  const zurueck = () => {
    const v = vorher.current; const sheet = box.current?.closest<HTMLElement>('.sheet'); nein.current();
    // (the asking button may be gone by then: the focus stays inside the sheet all the same)
    requestAnimationFrame(() => { (v instanceof HTMLElement && v.isConnected ? v : sheet)?.focus({ preventScroll: true }); });
  };
  // Escape answers the question, not the sheet, wherever the focus is: the sheet listens on the window as the key comes back up,
  // so the question takes the key on its way down.
  useEffect(() => {
    const on = (e: KeyboardEvent) => { if (e.key !== 'Escape' || (e.target as HTMLElement | null)?.closest?.('.cmd')) return; e.stopPropagation(); zurueck(); };
    window.addEventListener('keydown', on, true); return () => window.removeEventListener('keydown', on, true);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // The question opens under the row that asked, often at the lower edge: its buttons must be in view. Only the body of the sheet rolls.
  useEffect(() => {
    const el = box.current; const body = el?.closest<HTMLElement>('.sheet__body'); if (!el || !body) return;
    const f = el.getBoundingClientRect(), b = body.getBoundingClientRect(); if (f.bottom > b.bottom) body.scrollTop += f.bottom - b.bottom + 8;
  }, []);
  const los = () => { if (tippe !== undefined && wert.trim() !== tippe.trim()) { setFalsch('name'); feld.current?.focus(); return; } if (passwort && !pw) { setFalsch('passwort'); pwFeld.current?.focus(); return; } onJa(pw); };
  return (
    <div ref={box} className="wa-mulde ws-frage" role="alertdialog" aria-label={ja}>
      <span className="small">{children}</span>
      {tippe !== undefined ? (
        <label className="col ws-frage__tippe">
          <span className="xs">Tippe zur Sicherheit den Namen der Werkstatt:</span>
          <input ref={feld} className="input" autoFocus value={wert} maxLength={80} autoComplete="off" aria-invalid={falsch === 'name' || undefined}
            onChange={(e) => { setWert(e.target.value); setFalsch(''); }} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); los(); } }} />
        </label>
      ) : null}
      {passwort ? (
        <label className="col ws-frage__tippe">
          <span className="xs">Und das Passwort deines Kontos:</span>
          <input ref={pwFeld} className="input" type="password" autoComplete="current-password" value={pw} maxLength={1000} aria-invalid={falsch === 'passwort' || undefined}
            onChange={(e) => { setPw(e.target.value); setFalsch(''); }} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); los(); } }} />
        </label>
      ) : null}
      {falsch ? <span className="xs ws-fehlt" role="alert">{falsch === 'name' ? 'Der Name stimmt nicht überein.' : 'Das Passwort fehlt noch.'}</span> : null}
      <div className="row ws-frage__taten">
        <button className="btn btn--sm btn--danger" type="button" disabled={busy} onClick={los}>{ja}</button>
        <button className="btn btn--sm btn--ghost" type="button" autoFocus={tippe === undefined} onClick={zurueck}>Abbrechen</button>
      </div>
    </div>
  );
}

/** The sentence that stays until it is read (removed, deleted, left): src/ui/Bereich.tsx keeps it. */
function WegHinweis({ userId }: { userId: number }) {
  const text = useWerkstattHinweis(userId);
  if (!text) return null;
  return <div className="wa-mulde ws-hinweis" role="status"><span className="small">{text}</span><button className="btn btn--sm btn--primary" type="button" onClick={hinweisGelesen}>Verstanden</button></div>;
}

const istMail = (s: string) => /^\S+@\S+\.\S+$/.test(s);
/** Whether the browser itself has a network. The live channel alone notices a lost network late (it can take the browser a minute). */
const horcheNetz = (l: () => void) => { window.addEventListener('online', l); window.addEventListener('offline', l); return () => { window.removeEventListener('online', l); window.removeEventListener('offline', l); }; };
const useNetz = () => useSyncExternalStore(horcheNetz, () => navigator.onLine);
/** When the last invitation mail went to an address from this browser (the server allows one mail per address in five minutes). */
const gesendet = new Map<string, number>();
const MAIL_PAUSE = 5 * 60_000;
/** The server's sentence about the mail limit, with the time of the next possible try where this browser knows it. */
function mailSatz(e: unknown, email: string): string {
  const x = e as { status?: number; message?: string }; const text = verbindungsSatz(e);
  const zuletzt = gesendet.get(email.toLowerCase());
  if (x?.status !== 429 || !zuletzt || /\d/.test(text) || Date.now() - zuletzt >= MAIL_PAUSE) return text;
  return `An diese Adresse ging um ${fmtTime(new Date(zuletzt))} schon eine E-Mail. Der nächste Versuch geht ab ${fmtTime(new Date(zuletzt + MAIL_PAUSE))}.`;
}

/** Two members with the same first letter get two letters, so their marks differ. */
const kurz = (m: Member) => (m.name || m.email.split('@')[0]).replace(/[^\p{L}\p{N}]/gu, '') || '?';
const kuerzel = (m: Member, alle: Member[]) => { const n = kurz(m); const a = n.slice(0, 1).toUpperCase(); return n.length > 1 && alle.some((x) => x.id !== m.id && kurz(x).slice(0, 1).toUpperCase() === a) ? a + n.slice(-1) : a; };

type Offen = { art: 'entfernen'; id: number } | { art: 'verlassen' } | { art: 'loeschen' } | null;

/** The content of the workshop sheet for a signed-in account in „Meine Werkstatt“. */
export function WerkstattInhalt({ userId }: { userId: number }) {
  const live = useLive(); const ws = useWerkstaetten(); const sync = useSyncState(); const netz = useNetz(); const auth = useAuth();
  const toast = useStore((s) => s.toast); const open = useStore((s) => s.openSheet);
  const t = useTun(); const { busy, fehler, tun } = t;
  const [name, setName] = useState(''); const [umb, setUmb] = useState<string | null>(null); const [frage, setFrage] = useState<Offen>(null);
  const neuFeld = useRef<HTMLInputElement>(null);
  const active = offeneWerkstatt(live);
  // another workshop is open now (switched, or this one is gone): what was asked about the old one is void
  const aid = active?.id; useEffect(() => { setUmb(null); setFrage(null); }, [aid]);
  if (!active) return <><WegHinweis userId={userId} /><p className="small muted" role="status">{sync.status === 'fehler' ? sync.error ?? 'Die Werkstatt konnte nicht geladen werden.' : 'Die Werkstatt wird geladen …'}</p></>;
  const rolle = rolleOffen(live); const owner = rolle === 'owner'; const reader = rolle === 'reader';   // (the role in THIS workshop, see rolleOffen)
  const voll = werkstattName(active);
  // „getrennt“ as the sign at the account says it (`zeichen`, src/lib/verbindung.ts): the server cannot be reached, or the sync
  // failed and tries again by itself. Not every failed sync is a lost connection: an entry the server refused is never sent as
  // it is, and the line below would promise that it goes out „sobald das Netz zurück ist“.
  const getrennt = !netz || !live.online
    || zeichen({ ready: auth.ready, reach: auth.reach, user: true, known: true, demo: false, status: sync.status, error: sync.error, refused: live.rejected.length, waiting: live.waiting }).art === 'getrennt';
  const anlegen = (e: FormEvent) => {
    e.preventDefault(); const n = name.trim();
    if (!n) { t.sag('neu', 'Bitte einen Namen eingeben.'); neuFeld.current?.focus(); return; }
    void tun('neu', async () => { await createWorkshop(n); setName(''); });
  };
  const umbenennen = (e: FormEvent) => {
    e.preventDefault(); const n = (umb ?? '').trim();
    if (!n) { t.sag('name', 'Bitte einen Namen eingeben.'); return; }
    if (n === active.name) { setUmb(null); return; }
    void tun('name', async () => { await renameWorkshop(n); setUmb(null); toast(`Die Werkstatt heißt jetzt „${n}“.`); });
  };
  const verlassen = () => void tun('verlassen', async () => { sageWeg(active.id, 'verlassen'); try { await removeMember(userId); } catch (e) { sageWeg(active.id, null); throw e; } });
  const loeschen = (passwort: string) => void tun('loeschen', async () => { sageWeg(active.id, 'geloescht'); try { await deleteWorkshop(active.name, passwort); } catch (e) { sageWeg(active.id, null); throw e; } });
  const andere = live.members.length - 1;
  return (
    <>
      <WegHinweis userId={userId} />
      <OffeneEinladungen t={t} />
      <Field label="Werkstätten">
        {ws ? <WerkstattWahl ws={ws} /> : null}
        <form className="ws-reihe" noValidate onSubmit={anlegen}>
          <input ref={neuFeld} className="input grow" value={name} maxLength={80} placeholder="Name, z. B. Vereinswerkstatt" aria-label="Name der neuen Werkstatt" aria-invalid={fehler?.wo === 'neu' || undefined} onChange={(e) => { setName(e.target.value); if (fehler?.wo === 'neu') t.still(); }} />
          <button className="btn btn--sm" type="submit" disabled={busy === 'neu'}>Anlegen</button>
        </form>
        <Meldung f={fehler} wo="neu" />
        <span className="xs muted">Eine neue Werkstatt ist leer und gehört dir. Du lädst danach ein, wen du möchtest.</span>
      </Field>

      <Field label="Offene Werkstatt">
        {umb !== null ? (
          <form className="ws-reihe" noValidate onSubmit={umbenennen} onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); setUmb(null); t.still(); } }}>
            <input className="input grow" autoFocus value={umb} maxLength={80} aria-label="Neuer Name der Werkstatt" aria-invalid={fehler?.wo === 'name' || undefined} onChange={(e) => setUmb(e.target.value)} />
            <button className="btn btn--sm btn--primary" type="submit" disabled={busy === 'name'}>Speichern</button>
            <button className="btn btn--sm btn--ghost" type="button" onClick={() => { setUmb(null); t.still(); }}>Abbrechen</button>
          </form>
        ) : (
          <div className="row ws-kopf">
            <b className="grow ws-name">{voll}</b>
            <span className={`pill xs ${getrennt ? 'pill--warn' : 'pill--ok'}`} role="status">{getrennt ? 'getrennt' : 'verbunden'}</span>
            {owner ? <button className="btn btn--sm tippziel" type="button" onClick={() => { t.still(); setUmb(active.name); }}>Umbenennen</button> : null}
          </div>
        )}
        <Meldung f={fehler} wo="name" />
        <Leserzeile />
        {getrennt ? <span className="xs ws-warn" role="status">{reader ? 'Keine Verbindung. Was andere ändern, erscheint, sobald das Netz zurück ist.' : 'Keine Verbindung. Deine Änderungen bleiben in diesem Browser und werden gesendet, sobald das Netz zurück ist.'}</span> : null}
        <span className="xs muted">{active.personal && owner
          ? 'Deine eigene Werkstatt. Lade jemanden ein oder lege eine gemeinsame Werkstatt an.'
          : 'Alle Mitglieder sehen dieselben Projekte, Rollen, Geräte und Drucke. Änderungen werden sofort gespeichert und erscheinen bei allen. Einstellungen wie Aussehen und Ort hat jedes Mitglied für sich.'}</span>
      </Field>

      <Field label={`Mitglieder (${live.members.length})`}>
        {live.members.map((m) => {
          const wer = m.name || m.email; const ich = m.id === userId;
          const ruhig = !(owner && m.role !== 'owner') && !(!owner && ich);   // nothing to do in this row: the role stays beside the name on the phone too
          return (
            <div key={m.id} className="ws-block">
              <div className={`row small zeile2 ws-mitglied${ruhig ? ' ws-mitglied--ruhig' : ''}`}>
                <span className="konto-avatar ws-avatar" aria-hidden>{kuerzel(m, live.members)}</span>
                <div className="col grow zeile2__titel ws-wer"><b>{wer}{ich ? ' (du)' : ''}</b><span className="xs muted">{m.email}</span></div>
                <div className="zeile2__taten">
                  {owner && m.role !== 'owner'
                    ? <Sofortwahl className="select ws-rolle" value={m.role} disabled={!!busy} aria-label={`Rolle von ${wer}`} onWahl={(v) => { const r = v as Role; void tun(`rolle:${m.id}`, async () => { await setRole(m.id, r); toast(`${wer} ist jetzt ${ROLE_LABEL[r]}.`); }); }}><option value="editor">Bearbeiter</option><option value="reader">Leser</option></Sofortwahl>
                    : <span className="pill xs">{ROLE_LABEL[m.role]}</span>}
                  {owner && m.role !== 'owner' ? <button className="btn btn--icon btn--ghost" type="button" title="Entfernen" aria-label={`${wer} entfernen`} disabled={!!busy} onClick={() => { t.still(); setFrage({ art: 'entfernen', id: m.id }); }}><ITrash width={14} height={14} /></button> : null}
                  {!owner && ich ? <button className="btn btn--sm btn--ghost" type="button" disabled={!!busy} onClick={() => { t.still(); setFrage({ art: 'verlassen' }); }}>Verlassen</button> : null}
                </div>
              </div>
              {frage?.art === 'entfernen' && frage.id === m.id ? <Frage ja="Entfernen" busy={!!busy} onNein={() => setFrage(null)} onJa={() => void tun(`weg:${m.id}`, async () => { await removeMember(m.id); setFrage(null); toast(`${wer} ist nicht mehr Mitglied.`); })}>{wer} aus „{voll}“ entfernen? Die Einträge von {wer} bleiben in der Werkstatt.</Frage> : null}
              {frage?.art === 'verlassen' && ich ? <Frage ja="Verlassen" busy={!!busy} onNein={() => setFrage(null)} onJa={verlassen}>„{voll}“ verlassen? Du siehst ihre Inhalte dann nicht mehr. Zurück kommst du nur mit einer neuen Einladung.</Frage> : null}
              <Meldung f={fehler} wo={`rolle:${m.id}`} /><Meldung f={fehler} wo={`weg:${m.id}`} />{ich ? <Meldung f={fehler} wo="verlassen" /> : null}
            </div>
          );
        })}
        {live.invites.map((i) => (
          <div key={i.email} className="ws-block">
            <div className="row small zeile2 ws-mitglied">
              <span className="konto-avatar ws-avatar ws-avatar--offen" aria-hidden>?</span>
              <div className="col grow zeile2__titel ws-wer"><b>{i.email}</b><span className="xs muted">eingeladen als {ROLE_LABEL[i.role]}</span></div>
              <div className="zeile2__taten">
                <button className="btn btn--sm btn--ghost" type="button" disabled={!!busy} onClick={() => void tun(`einl:${i.email}`, async () => { try { await invite(i.email, i.role); } catch (e) { throw new Error(mailSatz(e, i.email)); } gesendet.set(i.email.toLowerCase(), Date.now()); toast(`Einladung an ${i.email} erneut verschickt.`); })}>Erneut senden</button>
                <button className="btn btn--sm btn--ghost" type="button" disabled={!!busy} onClick={() => void tun(`einl:${i.email}`, async () => { await revokeInvite(i.email); toast(`Einladung an ${i.email} zurückgezogen.`); })}>Zurückziehen</button>
              </div>
            </div>
            <Meldung f={fehler} wo={`einl:${i.email}`} />
          </div>
        ))}
        {owner ? <Einladen t={t} /> : null}
        {owner ? <span className="xs muted">Die Person bekommt einen Link per E-Mail, gültig sieben Tage. Kommt nichts an, hilft ein Blick in den Spam-Ordner. Bearbeiter dürfen alles ändern, Leser nur ansehen.</span>
          : <span className="xs muted">Einladen und Rollen vergeben kann {live.members.find((m) => m.role === 'owner')?.name || live.members.find((m) => m.role === 'owner')?.email || 'die Eigentümerin oder der Eigentümer'}.</span>}
      </Field>

      <SpeicherFeld wid={active.id} />
      <BambuFeld />

      {owner && !active.personal ? (
        <Field label="Werkstatt löschen">
          <div className="row ws-kopf"><span className="xs muted grow">Entfernt die Werkstatt mit allen Projekten, Rollen und Dateien, für alle Mitglieder.</span><button className="btn btn--sm tippziel" type="button" disabled={!!busy} onClick={() => { t.still(); setFrage({ art: 'loeschen' }); }}>Werkstatt löschen …</button></div>
          {frage?.art === 'loeschen' ? <Frage ja="Werkstatt löschen" tippe={active.name} passwort={auth.user?.hasPassword === true} busy={!!busy} onNein={() => setFrage(null)} onJa={loeschen}>„{voll}“ mit allen Inhalten löschen?{andere > 0 ? ` ${andere === 1 ? '1 weiteres Mitglied verliert' : `${andere} weitere Mitglieder verlieren`} den Zugang.` : ''} Das lässt sich nicht zurücknehmen.</Frage> : null}
          <Meldung f={fehler} wo="loeschen" />
        </Field>
      ) : null}
      <div className="row xs konto-leise"><button className="link" type="button" onClick={() => open({ kind: 'bereich' })}>Zur Beispiel-Werkstatt</button><button className="link" type="button" onClick={() => open({ kind: 'konto' })}>Konto</button></div>
    </>
  );
}

type Wartend = { id: number; workshop: string; by: string | null; role: Role };
/** As the list names it afterwards (werkstattName): the personal one of somebody else is called after its owner, or two stood there as „Meine Werkstatt“. */
const alsGast = (e: Wartend): Wartend => (e.workshop === 'Meine Werkstatt' && e.by ? { ...e, workshop: `Werkstatt von ${e.by}`, by: null } : e);
/** An invitation that waits for the signed-in address. The mail can have ended up among the spam, or was deleted: here it is taken all the same.
 *  Asked each time the sheet opens; without an answer (an older server, no connection) nothing stands here. */
function OffeneEinladungen({ t }: { t: Tun }) {
  const toast = useStore((s) => s.toast); const [liste, setListe] = useState<Wartend[]>([]);
  useEffect(() => {
    let da = true;
    internals.call<{ invites?: Wartend[] }>('/invites/mine').then((r) => { if (da && Array.isArray(r.invites)) setListe(r.invites.map(alsGast)); }).catch(() => { /* see above */ });
    return () => { da = false; };
  }, []);
  const annehmen = (e: Wartend) => void t.tun(`an:${e.id}`, async () => {
    await internals.call('/invites/accept', { json: { workshop: e.id } });
    setListe((l) => l.filter((x) => x.id !== e.id));
    try { const live = await import('../lib/live'); await live.loadWorkshops(); await live.switchWorkshop(e.id); toast(`Du bist jetzt in „${e.workshop}“.`); }
    catch { toast(`Du bist jetzt in „${e.workshop}“. Die Werkstatt steht in der Liste.`); }   // (accepted all the same)
  });
  if (!liste.length) return null;
  return (
    <Field label={liste.length === 1 ? 'Einladung an dich' : 'Einladungen an dich'}>
      {liste.map((e) => (
        <div key={e.id} className="ws-block">
          <div className="row small zeile2 ws-mitglied ws-mitglied--ruhig">
            <div className="col grow zeile2__titel ws-wer"><b>{e.workshop}</b><span className="xs muted">{e.by ? `von ${e.by}, ` : ''}als {ROLE_LABEL[e.role]}</span></div>
            <div className="zeile2__taten"><button className="btn btn--sm btn--primary" type="button" disabled={!!t.busy} onClick={() => annehmen(e)}>Annehmen</button></div>
          </div>
          <Meldung f={t.fehler} wo={`an:${e.id}`} />
        </div>
      ))}
    </Field>
  );
}

/** Inviting someone: one form, so Enter sends. The button is never locked; what is missing is said at the field. */
function Einladen({ t }: { t: Tun }) {
  const toast = useStore((s) => s.toast);
  const [mail, setMail] = useState(''); const [role, setRoleNew] = useState<Role>('editor');
  const feld = useRef<HTMLInputElement>(null);
  const los = (e: FormEvent) => {
    e.preventDefault(); const m = mail.trim();
    if (!m || !istMail(m)) { t.sag('einladen', m ? 'Das ist keine vollständige E-Mail-Adresse.' : 'Bitte eine E-Mail-Adresse eingeben.'); feld.current?.focus(); return; }
    void t.tun('einladen', async () => { try { await invite(m, role); } catch (err) { throw new Error(mailSatz(err, m)); } gesendet.set(m.toLowerCase(), Date.now()); setMail(''); toast(`Einladung an ${m} verschickt.`); });
  };
  return (
    <>
      <form className="ws-reihe ws-einladen" noValidate onSubmit={los}>
        <input ref={feld} className="input grow ws-einladen__mail" type="email" inputMode="email" autoComplete="off" value={mail} maxLength={190} placeholder="E-Mail der Person" aria-label="E-Mail für die Einladung" aria-invalid={t.fehler?.wo === 'einladen' || undefined} onChange={(e) => { setMail(e.target.value); if (t.fehler?.wo === 'einladen') t.still(); }} />
        <select className="select ws-rolle" value={role} aria-label="Rolle der eingeladenen Person" onChange={(e) => setRoleNew(e.target.value as Role)}><option value="editor">Bearbeiter</option><option value="reader">Leser</option></select>
        <button className="btn btn--sm btn--primary" type="submit" disabled={t.busy === 'einladen'}>Einladen</button>
      </form>
      <Meldung f={t.fehler} wo="einladen" />
    </>
  );
}

/** Megabyte für die Anzeige: unter 10 MB mit einer Stelle, damit die ersten Fotos nicht als 0 MB dastehen. */
const mb = (bytes: number) => { const v = bytes / (1024 * 1024); return `${fmtNum(v, v > 0 && v < 10 ? 1 : 0)} MB`; };
/** Wie voll der Dateispeicher der geöffneten Werkstatt ist (der Server zählt, jedes Mitglied darf es sehen). Ohne Antwort steht hier nichts.
 *  Asked each time the sheet opens. The bar shows from the first byte (under 1 % it was invisible) and says its value to screen readers. */
function SpeicherFeld({ wid }: { wid: number }) {
  const [stand, setStand] = useState<{ wid: number; used: number; quota: number } | null>(null);
  useEffect(() => {
    let alive = true;
    internals.call<{ used: number; quota: number }>(`/workshops/${wid}/files/usage`).then((r) => { if (alive && Number.isFinite(r.used) && r.quota > 0) setStand({ wid, used: Math.max(0, r.used), quota: r.quota }); }).catch(() => { /* older server or no connection: no number */ });
    return () => { alive = false; };
  }, [wid]);
  if (!stand || stand.wid !== wid) return null;
  const anteil = Math.min(100, (stand.used / stand.quota) * 100); const fast = anteil >= 90;
  const satz = `${mb(stand.used)} von ${mb(stand.quota)} belegt`;
  return (
    <Field label="Speicher">
      <span className="small">Fotos und Dateien: {satz}. Eine Datei darf bis 25 MB groß sein.</span>
      <div className={`progress ws-speicher${fast ? ' progress--acc' : ''}`} role="progressbar" aria-label="Speicher belegt" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(anteil)} aria-valuetext={satz}>
        <i style={{ width: stand.used > 0 ? `max(3px, ${anteil}%)` : 0 }} />
      </div>
      {fast ? <span className="xs ws-warn" role="status">Fast voll. Ist der Speicher voll, nimmt die Werkstatt keine neuen Fotos und Dateien mehr an.</span> : null}
    </Field>
  );
}

/** Bambu-Cloud verbinden: nur die Eigentümerin oder der Eigentümer meldet an, alle Mitglieder sehen den Stand. */
function BambuFeld() {
  const b = useBambu(); const toast = useStore((s) => s.toast);
  const [account, setAccount] = useState(''); const [password, setPassword] = useState(''); const [code, setCode] = useState(''); const [needCode, setNeedCode] = useState(false); const [busy, setBusy] = useState(false); const [err, setErr] = useState(''); const [trennen, setTrennen] = useState(false);
  if (!b.available) return null;
  const run = async (fn: () => Promise<unknown>) => { setBusy(true); setErr(''); try { await fn(); } catch (e) { setErr(verbindungsSatz(e)); } finally { setBusy(false); } };
  const login = (e: FormEvent) => {
    e.preventDefault();
    if (!istMail(account.trim())) { setErr(account.trim() ? 'Das ist keine vollständige E-Mail-Adresse.' : 'Bitte die E-Mail des Bambu-Kontos eingeben.'); return; }
    if (!(needCode ? code.trim() : password)) { setErr(needCode ? 'Bitte den Code aus der Mail eingeben.' : 'Bitte das Bambu-Passwort eingeben.'); return; }
    void run(async () => { const r = await bambuLogin(account.trim(), password, code.trim()); if (r.need === 'code') { setNeedCode(true); return; } setPassword(''); setCode(''); setNeedCode(false); toast(`Bambu verbunden: ${r.devices ?? 0} Drucker gefunden`); });
  };
  return (
    <Field label="Bambu-Drucker (Erprobung)">
      {b.linked ? (
        <>
          <div className="row small ws-kopf"><span className={`pill xs ${b.status === 'verbunden' ? 'pill--ok' : 'pill--warn'}`}>{STATUS_TEXT[b.status]}</span><span className="grow muted ws-adresse">{b.account}</span>{b.canManage ? <button className="btn btn--sm btn--ghost tippziel" type="button" disabled={busy} onClick={() => setTrennen(true)}>Trennen</button> : null}</div>
          {trennen ? <Frage ja="Trennen" busy={busy} onNein={() => setTrennen(false)} onJa={() => void run(async () => { await bambuLogout(); setTrennen(false); })}>Das Bambu-Konto von dieser Werkstatt trennen? Der Stand der Drucker erscheint dann nicht mehr. Einträge der Werkstatt bleiben.</Frage> : null}
          {b.devices.map((d) => <div key={d.id} className="row small" style={{ gap: 8 }}><span className="dot" style={{ background: d.online ? 'var(--sym-ok, #4ccf7a)' : '#8a8f98' }} /><b className="ellipsis">{d.name}</b><span className="xs muted grow ellipsis">{[d.model, bambuLine(d)].filter(Boolean).join(' · ')}</span></div>)}
          {b.status === 'verbunden' && b.devices.length === 0 ? <span className="xs muted">In diesem Bambu-Konto ist kein Drucker angemeldet.</span> : null}
          {b.devices.length ? <span className="xs muted">Live-Stand, Rollen im AMS und die letzten Aufträge stehen in der Druckwelt und am Gerät.{b.canManage ? <> Fehlt dort etwas? <button className="link" type="button" onClick={() => void kopiereSpaeter(bambuDiagnose()).then(() => toast('Diagnose kopiert, ohne Namen und Seriennummern. Du kannst sie in eine Nachricht an den Betreiber einfügen.'), () => toast('Die Diagnose ließ sich nicht kopieren.'))}>Diagnose kopieren</button></> : null}</span> : null}
        </>
      ) : !b.canManage ? <span className="xs muted">Noch nicht verbunden. Das Bambu-Konto verbindet die Eigentümerin oder der Eigentümer der Werkstatt.</span> : null}
      {b.canManage && (!b.linked || b.status === 'anmeldung') ? (
        <>
          <form className="ws-reihe ws-bambu" noValidate onSubmit={login}>
            <input className="input grow" type="email" inputMode="email" autoComplete="off" value={account} maxLength={190} placeholder="Bambu-E-Mail" aria-label="E-Mail des Bambu-Kontos" onChange={(e) => setAccount(e.target.value)} />
            {needCode ? <input className="input grow" inputMode="numeric" autoComplete="one-time-code" value={code} maxLength={12} placeholder="Code aus der Mail" aria-label="Code aus der Bambu-Mail" onChange={(e) => setCode(e.target.value)} />
              : <input className="input grow" type="password" autoComplete="off" value={password} maxLength={200} placeholder="Bambu-Passwort" aria-label="Bambu-Passwort" onChange={(e) => setPassword(e.target.value)} />}
            <button className="btn btn--sm btn--primary" type="submit" disabled={busy}>Verbinden</button>
          </form>
          <div className="row xs konto-leise">
            <button className="link" type="button" disabled={busy} onClick={() => { if (!istMail(account.trim())) { setErr('Bitte zuerst die E-Mail des Bambu-Kontos eingeben.'); return; } void run(async () => { await bambuSendCode(account.trim()); setNeedCode(true); toast('Bambu schickt dir einen Code per E-Mail'); }); }}>{needCode ? 'Code erneut schicken' : 'Lieber mit Code aus der Mail anmelden'}</button>
            {needCode ? <button className="link" type="button" onClick={() => { setNeedCode(false); setCode(''); }}>Mit Passwort</button> : null}
          </div>
          {needCode ? <span className="xs muted">Bambu hat einen Code an deine Adresse geschickt. Trag ihn hier ein.</span> : null}
          <span className="xs muted">Dein Passwort wird nur einmal an Bambu weitergereicht und nicht gespeichert. Auf dem Server liegt nur der verschlüsselte Zugang zum Lesen des Druckerstands. Gesteuert wird nichts, gebucht wird weiter von Hand. Die Schnittstelle ist von Bambu nicht offiziell freigegeben und kann sich ändern.</span>
        </>
      ) : null}
      {err ? <span className="pill pill--bad xs ws-meldung" role="alert">{err}</span> : null}
    </Field>
  );
}
