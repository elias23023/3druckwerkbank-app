import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { useStore } from '../store';
import { Field } from './Glass';
import { ladeZugang, geraetAbmelden, schrittBeginnen, schrittEinschalten, schrittAusschalten, type CloudUser } from '../lib/cloud';
import { fehlerSatz, NETZ, type Fehler } from '../lib/verbindung';
import { geraetZeile, schrittSatz, codeDatei, codeGanz, codesFertig, OHNE_CODES, type Geraet, type Zugang } from '../lib/geraete';
import { qr, qrPath } from '../lib/qr';

/**
 * „Sicherheit“ inside the account sheet (same sheet, other content, like „Konto löschen“): where the account is signed in, with a
 * button that ends one of them, and the second step at the sign-in. Server: server/zugang.js. The key and the recovery codes live only in
 * the state of this sheet: closed or left, they are gone.
 */
type Ansicht = 'zu' | 'liste' | 'passwort' | 'schluessel' | 'codes' | 'aus';
/** Rows shown before „weitere zeigen“: an account that signs in anew every day must not make a wall of the list. */
const ZEILEN = 5;
/** No answer for this long counts as none: the sheet does not close while it waits (`haelt`), so it must not wait for ever. */
const binnen = <T,>(p: Promise<T>, ms: number): Promise<T> => Promise.race([p, new Promise<never>((_, no) => { setTimeout(() => no(Object.assign(new Error(NETZ), { kind: 'netz' })), ms); })]);
export type Sich = ReturnType<typeof useSicherheit>;

export function useSicherheit(user: CloudUser | null, fragen: (f: { text: string; ja: string; gefahr?: boolean }) => Promise<boolean>) {
  const toast = useStore((s) => s.toast);
  const [ansicht, setAnsicht] = useState<Ansicht>('zu');
  const [zugang, setZugang] = useState<Zugang | null>(null);
  const [laeuft, setLaeuft] = useState(false); const [fehler, setFehler] = useState('');
  const [passwort, setPasswort] = useState(''); const [code, setCode] = useState('');
  const [neu, setNeu] = useState<{ key: string; uri: string } | null>(null); const [codes, setCodes] = useState<string[]>([]);
  const codesSeit = useRef(Infinity); const mitgenommen = useRef(false);   // since when the codes stand on the page; saved or copied from here
  const unterwegs = useRef(false); const feld = useRef<HTMLInputElement>(null); const codeFeld = useRef<HTMLInputElement>(null);
  const hatPasswort = user?.hasPassword !== false; const id = user?.id;
  const geh = (a: Ansicht) => { setPasswort(''); setCode(''); setFehler(''); if (a !== 'schluessel') setNeu(null); if (a !== 'codes') setCodes([]); setAnsicht(a); };
  useEffect(() => { geh('zu'); setZugang(null); }, [id]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { codesSeit.current = ansicht === 'codes' ? performance.now() : Infinity; mitgenommen.current = false; }, [ansicht]); // (an effect runs once they are drawn; a press can come even before it)
  /** One request at a time; what went wrong stands in the view it happened in, and the field to correct has the focus. */
  const tu = async (was: () => Promise<void>) => {
    if (unterwegs.current) return; unterwegs.current = true; setLaeuft(true); setFehler('');
    try { await was(); } catch (e) {
      const f = e as Fehler; setFehler(fehlerSatz(f));
      if (f.kind === 'credentials') { setPasswort(''); setTimeout(() => feld.current?.focus(), 0); } else if (f.kind === 'code' || f.kind === 'code_form') setTimeout(() => { codeFeld.current?.focus(); codeFeld.current?.select(); }, 0);
    } finally { unterwegs.current = false; setLaeuft(false); }
  };
  const lade = async () => setZugang(await ladeZugang());
  // the list is there before the view changes: nothing is drawn twice
  const oeffnen = () => tu(async () => { try { await lade(); } finally { setAnsicht('liste'); } });
  const nochmal = () => tu(lade);
  const abmelden = async (g: Geraet) => {
    if (!(await fragen({ text: `„${g.name}“ abmelden? Dort muss man sich danach neu anmelden.`, ja: 'Gerät abmelden' }))) return;
    await tu(async () => { try { await geraetAbmelden(g.id); toast(`Abgemeldet: ${g.name}.`); } catch (e) { if ((e as Fehler).kind !== 'gone') throw e; } await lade(); });
  };
  const beginnen = () => tu(async () => { const r = await schrittBeginnen(passwort).catch(async (e) => { if ((e as Fehler).kind === 'on') { await lade(); geh('liste'); } throw e; }); setPasswort(''); setCode(''); setNeu(r); setAnsicht('schluessel'); });
  /** „Einrichten“: with a password it is asked first; an account made with Google shows the server how fresh its sign-in is. */
  const einrichten = () => { if (hatPasswort) geh('passwort'); else void beginnen(); };
  /**
   * The answer can get lost after the server has switched it on. So on every error but a wrong code the state is read again: is it on, the
   * list says so, with the way to new codes, instead of „Aus“ or „noch einmal versuchen“.
   */
  const einschalten = () => tu(async () => {
    try { setCodes(await binnen(schrittEinschalten(code), 20_000)); } catch (e) {
      const kind = (e as Fehler).kind; if (kind === 'code' || kind === 'code_form') throw e;
      const z = await binnen(ladeZugang(), 10_000).catch(() => null); if (z) setZugang(z);
      if (z?.second.on) { geh('liste'); throw new Error(OHNE_CODES); }
      if (kind === 'setup') geh('liste');
      throw e;
    }
    setNeu(null); setCode(''); setAnsicht('codes'); lade().catch(() => { /* the list keeps its last state; it is read again when it is opened */ });
  });
  const ausschalten = () => tu(async () => { await schrittAusschalten(passwort, code); geh('liste'); toast('Der zweite Schritt ist aus.'); await lade(); });
  const codesFrage = (ja: string) => fragen({ text: 'Hast du die acht Codes gesichert? Sie werden nicht noch einmal gezeigt.', ja });
  /** „Codes sind gesichert“ */
  const fertig = async () => { const w = codesFertig(performance.now() - codesSeit.current, mitgenommen.current); if (w === 'weiter' || (w === 'fragen' && await codesFrage('Ja, weiter'))) geh('liste'); };
  /**
   * The recovery codes are shown once, so the sheet holds while they stand on the page or are on their way (`haelt` in Sheet.tsx: back
   * button, search, reload). Whoever closes the sheet over them is asked; while the server switches it on, closing waits for the answer.
   */
  const haelt = ansicht === 'codes' || (ansicht === 'schluessel' && laeuft);
  const schliessen = async (zu: () => void) => { if (ansicht === 'schluessel' && laeuft) return; if (ansicht === 'codes' && !(await codesFrage('Ja, schließen'))) return; zu(); };
  return { ansicht, zugang, laeuft, fehler, passwort, setPasswort, code, setCode, neu, codes, feld, codeFeld, hatPasswort, email: user?.email ?? '', geh, oeffnen, nochmal, abmelden, einrichten, beginnen, einschalten, ausschalten, fertig, haelt, mitgenommen, schliessen };
}
export const sicherTitel = (s: Sich) => (s.ansicht === 'liste' ? 'Sicherheit' : s.ansicht === 'codes' ? 'Wiederherstellungscodes' : s.ansicht === 'aus' ? 'Zweiten Schritt ausschalten' : 'Zweiter Schritt');

const FID = 'konto-sicherheit-form'; // one sheet at a time, so one id
export function SicherheitInhalt({ s }: { s: Sich }) {
  const meldung = <div className="konto-meldung" role="alert">{s.fehler ? <span className="pill pill--bad xs"><span>{s.fehler}</span></span> : null}</div>;
  if (s.ansicht === 'passwort') return (
    <form id={FID} className="col konto-form" onSubmit={(e: FormEvent) => { e.preventDefault(); if (s.passwort) void s.beginnen(); }}>
      <p className="small">Du brauchst dafür eine Authenticator-App auf dem Handy, etwa Google Authenticator, Microsoft Authenticator oder die Passwörter-App von Apple.</p>
      <Passwort s={s} />{meldung}
    </form>
  );
  if (s.ansicht === 'schluessel' && s.neu) return <Schluessel s={s} meldung={meldung} />;
  if (s.ansicht === 'codes') return <Codes s={s} />;
  if (s.ansicht === 'aus') return (
    <form id={FID} className="col konto-form" onSubmit={(e: FormEvent) => { e.preventDefault(); if (kannAus(s)) void s.ausschalten(); }}>
      <p className="small">Danach genügt zum Anmelden wieder {s.hatPasswort ? 'das Passwort' : 'Google'}. Die Wiederherstellungscodes gelten dann nicht mehr.</p>
      {s.hatPasswort ? <Passwort s={s} /> : null}
      <Code s={s} hilfe="Aus der Authenticator-App, oder ein Wiederherstellungscode." ersterFokus={!s.hatPasswort} />{meldung}
    </form>
  );
  return <Liste s={s} meldung={meldung} />;
}

function Liste({ s, meldung }: { s: Sich; meldung: React.ReactNode }) {
  const [alle, setAlle] = useState(false); const now = Date.now(); const z = s.zugang;
  if (!z) return <>{meldung}<div className="konto-wege"><button className="btn btn--sm" disabled={s.laeuft} onClick={() => { void s.nochmal(); }}>Noch einmal versuchen</button></div></>;
  const zeilen = alle ? z.devices : z.devices.slice(0, ZEILEN); const mehr = z.devices.length - zeilen.length;
  return (
    <>
      <Field label="Angemeldete Geräte">
        <ul className="geraete-liste">
          {zeilen.map((g) => (
            <li key={g.id}>
              <span className="grow"><b className="small">{g.name}</b><span className="xs muted">{geraetZeile(g, now)}</span></span>
              {g.here ? <span className="pill pill--ok xs">dieses Gerät</span> : <button className="btn btn--sm" type="button" disabled={s.laeuft} aria-label={`${g.name} abmelden`} onClick={() => { void s.abmelden(g); }}>Abmelden</button>}
            </li>
          ))}
        </ul>
        {mehr > 0 ? <button className="link geraete-mehr" type="button" onClick={() => setAlle(true)}>{mehr === 1 ? 'Ein weiteres zeigen' : `${mehr} weitere zeigen`}</button> : null}
        {z.devices.length > 1 ? <span className="xs muted">Kennst du eines nicht, melde es ab und setze ein neues Passwort.</span> : null}
      </Field>
      <Field label="Zweiter Schritt beim Anmelden">
        {z.second.available || z.second.on ? <>
          <span className="small">{schrittSatz(z.second, now)}</span>
          <button className="btn btn--sm" type="button" style={{ alignSelf: 'flex-start' }} disabled={s.laeuft} onClick={() => { if (z.second.on) s.geh('aus'); else s.einrichten(); }}>{z.second.on ? 'Ausschalten …' : 'Einrichten …'}</button>
        </> : <span className="small">Auf diesem Server ist er nicht eingerichtet.</span>}
      </Field>
      {meldung}
    </>
  );
}

function Passwort({ s }: { s: Sich }) {
  return <Field label="Dein Passwort"><input ref={s.feld} className="input" type="password" autoComplete="current-password" maxLength={1000} autoFocus required readOnly={s.laeuft} value={s.passwort} onChange={(e) => s.setPasswort(e.target.value)} /></Field>;
}
function Code({ s, hilfe, ersterFokus = false }: { s: Sich; hilfe: string; ersterFokus?: boolean }) {
  return <Field label="Code"><input ref={s.codeFeld} className="input konto-code" type="text" inputMode="numeric" autoComplete="one-time-code" autoCorrect="off" spellCheck={false} placeholder="123456" maxLength={20} autoFocus={ersterFokus} required aria-describedby="konto-code-hilfe" readOnly={s.laeuft} value={s.code} onChange={(e) => s.setCode(e.target.value)} /><span className="xs muted" id="konto-code-hilfe">{hilfe}</span></Field>;
}

/** The key: as a picture for the phone in the other hand, as a link for the app on this device, as text to type. Drawn here (src/lib/qr.ts), sent nowhere. */
function Schluessel({ s, meldung }: { s: Sich; meldung: React.ReactNode }) {
  const toast = useStore((st) => st.toast); const neu = s.neu!;
  const bild = useMemo(() => { const m = qr(neu.uri); return m ? qrPath(m) : null; }, [neu.uri]);
  const [amHandy, setAmHandy] = useState(() => window.matchMedia('(pointer: coarse)').matches); // the phone cannot scan its own screen: the link comes first there
  const kopieren = async () => { try { await navigator.clipboard.writeText(neu.key.replace(/ /g, '')); toast('Schlüssel kopiert.'); } catch { toast('Kopieren ging nicht. Tippe den Schlüssel ab.'); } };
  return (
    <form id={FID} className="col konto-form" onSubmit={(e: FormEvent) => { e.preventDefault(); if (codeGanz(s.code)) void s.einschalten(); }}>
      <p className="small">{amHandy ? 'Öffne den Schlüssel in deiner Authenticator-App oder kopiere ihn dorthin.' : 'Scanne das Bild mit deiner Authenticator-App. Oder gib dort den Schlüssel ein.'} Tippe dann den Code ab, den sie zeigt.</p>
      <div className="zwei-schluessel">
        {bild && !amHandy ? <svg className="zwei-qr" viewBox={`0 0 ${bild.size} ${bild.size}`} role="img" aria-label="QR-Code für die Authenticator-App" shapeRendering="crispEdges"><rect width={bild.size} height={bild.size} fill="#fff" /><path d={bild.d} fill="#000" /></svg> : null}
        <div className="col">
          <span className="xs muted" id="zwei-key">Schlüssel</span><code className="zwei-key" aria-labelledby="zwei-key">{neu.key}</code>
          <div className="konto-wege">{amHandy ? <a className="btn btn--sm" href={neu.uri}>In der App öffnen</a> : null}<button className="btn btn--sm" type="button" onClick={() => { void kopieren(); }}>Kopieren</button>{amHandy && bild ? <button className="btn btn--sm btn--ghost" type="button" onClick={() => setAmHandy(false)}>QR-Code zeigen</button> : null}</div>
        </div>
      </div>
      <Code s={s} hilfe="6 Ziffern. Erst mit dem richtigen Code wird der zweite Schritt eingeschaltet." ersterFokus={!amHandy} />{meldung}
    </form>
  );
}

function Codes({ s }: { s: Sich }) {
  const toast = useStore((st) => st.toast); const text = codeDatei(s.codes, s.email, window.location.origin);
  const kopieren = async () => { try { await navigator.clipboard.writeText(s.codes.join('\n')); s.mitgenommen.current = true; toast('Codes kopiert.'); } catch { toast('Kopieren ging nicht. Speichere sie als Datei.'); } };
  const datei = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: 'text/plain' })); a.download = '3druckwerkbank-codes.txt'; a.click(); s.mitgenommen.current = true; setTimeout(() => URL.revokeObjectURL(a.href), 1000); toast(`Download angefordert für ${a.download}`); };
  return (
    <>
      <p className="small" role="status"><b>Der zweite Schritt ist ein.</b> Mit diesen Codes kommst du hinein, wenn das Handy weg ist. Jeder gilt einmal. Du siehst sie nur jetzt.</p>
      <ul className="zwei-codes" aria-label="Wiederherstellungscodes">{s.codes.map((c) => <li key={c}><code>{c}</code></li>)}</ul>
      <div className="konto-wege"><button className="btn btn--sm" type="button" onClick={datei}>Als Datei speichern</button><button className="btn btn--sm" type="button" onClick={() => { void kopieren(); }}>Kopieren</button></div>
      <p className="xs muted">Bewahre sie nicht nur auf dem Handy auf, auf dem die App läuft.</p>
    </>
  );
}

const kannAus = (s: Sich) => (!s.hatPasswort || !!s.passwort) && codeGanz(s.code);
export function SicherheitFuss({ s }: { s: Sich }) {
  if (s.ansicht === 'liste') return <button className="btn" onClick={() => s.geh('zu')}>Zurück zum Konto</button>;
  if (s.ansicht === 'codes') return <button className="btn btn--primary konto-haupt" onClick={() => { void s.fertig(); }}>Codes sind gesichert</button>;
  const aus = s.ansicht === 'aus'; const kann = s.ansicht === 'passwort' ? !!s.passwort : aus ? kannAus(s) : codeGanz(s.code);
  return (
    <>
      <button className="btn btn--ghost" type="button" disabled={s.laeuft} onClick={() => s.geh('liste')}>Abbrechen</button>
      <button className={`btn konto-haupt ${aus ? 'btn--danger' : 'btn--primary'}`} type="submit" form={FID} disabled={s.laeuft || !kann} aria-busy={s.laeuft || undefined}>{s.laeuft ? 'Prüfe …' : aus ? 'Ausschalten' : s.ansicht === 'passwort' ? 'Weiter' : 'Einschalten'}</button>
    </>
  );
}
