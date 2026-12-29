import { useEffect, useState, useSyncExternalStore } from 'react';
import { useStore } from '../store';
import { Sheet } from './Sheet';
import { IUser } from './Icons';
import { internals, signOut, useAuth } from '../lib/cloud';
import { isDemo, switchWorkspace } from '../lib/workspace';

/**
 * The link from an invitation mail (`#/einladung/<token>`). Nothing is accepted by itself any more: the sheet first says which
 * workshop it is and who invites, and which account is signed in. Until now the link was used at once by whoever was signed in;
 * with the wrong account the browser forgot it without a word, and the invited person had to find the mail again.
 * The token waits in the tab (it survives the reload into „Meine Werkstatt“ and a sign-in) until it is accepted or put aside.
 * No import of the live sync up here: this file is part of the first one (the chip of the head asks whether a link waits).
 */
const KEY = '3druckwerkbank:einladung-offen';
let token: string | null = (() => { try { return sessionStorage.getItem(KEY); } catch { return null; } })();
const lauscher = new Set<() => void>();
function setze(t: string | null) {
  token = t;
  try { if (t === null) sessionStorage.removeItem(KEY); else sessionStorage.setItem(KEY, t); } catch { /* no storage: the link then lives as long as the page */ }
  lauscher.forEach((l) => l());
}
/** The token of a link that still waits for an answer, `null` when there is none. */
export const einladungOffen = () => token;
export function useEinladung(): string | null { return useSyncExternalStore((l) => { lauscher.add(l); return () => { lauscher.delete(l); }; }, () => token); }
/** A link was opened. Shared workshops live in „Meine Werkstatt“ only: from the example workshop the page loads anew there, and the chip of the head opens the sheet. */
export function einladungZeigen(t: string) {
  setze(t);
  if (isDemo) { switchWorkspace('echt'); return; }
  useStore.getState().openSheet({ kind: 'werkstatt' });
}

type Rolle = 'editor' | 'reader';
/** What the server says about the link before anything is accepted. `unbekannt`: it could not be asked (an older server, no connection). */
type Auskunft = 'lädt' | 'unbekannt' | 'ungültig' | { workshop: string; by: string | null; role: Rolle };
type Stand = { art: 'frage' } | { art: 'läuft' } | { art: 'falsch' } | { art: 'ungültig' } | { art: 'fertig'; id: number; name: string; role: Rolle };
const darf = (r: Rolle) => (r === 'reader' ? 'Du darfst dort alles ansehen, aber nichts ändern.' : 'Du darfst dort mitarbeiten.');
const fehlt = (e: unknown) => { const x = e as { status?: number; message?: string }; return x?.status === 404 && x.message === 'Unbekannte Aktion.'; };   // the server does not know the question yet

/** The sheet for a waiting link (rendered by the workshop sheet, src/ui/WerkstattBogen.tsx, in place of its own content).
 *  `offenId`: the workshop that is open now, so the last sentence can say whether the new one is already on the screen. */
export function EinladungSheet({ token: t, offenId }: { token: string; offenId: number | null }) {
  const close = useStore((s) => s.closeSheet); const open = useStore((s) => s.openSheet);
  const { user } = useAuth();
  const gut = /^[a-f0-9]{64}$/.test(t);
  const [auskunft, setAuskunft] = useState<Auskunft>(gut ? 'lädt' : 'ungültig');
  const [stand, setStand] = useState<Stand>(gut ? { art: 'frage' } : { art: 'ungültig' });
  const [err, setErr] = useState('');
  useEffect(() => {
    if (!gut) return; let on = true;
    internals.call<{ workshop?: unknown; by?: unknown; role?: unknown }>(`/invite/${t}`).then(
      (r) => { if (on) setAuskunft(typeof r.workshop === 'string' && r.workshop ? { workshop: r.workshop, by: typeof r.by === 'string' && r.by ? r.by : null, role: r.role === 'reader' ? 'reader' : 'editor' } : 'unbekannt'); },
      (e: { status?: number }) => { if (!on) return; if (!fehlt(e) && (e.status === 404 || e.status === 400 || e.status === 410)) { setAuskunft('ungültig'); setStand({ art: 'ungültig' }); } else setAuskunft('unbekannt'); },
    );
    return () => { on = false; };
  }, [t, gut]);
  const weg = () => { setze(null); close(); };
  const annehmen = async () => {
    setErr(''); setStand({ art: 'läuft' });
    try {
      const r = await internals.call<{ id: number }>('/invites/accept', { json: { token: t } });
      const known = typeof auskunft === 'object' ? auskunft : null;
      // accepted: the link is used up. The workshop is opened when the sync runs; otherwise the sentence says where to find it.
      let name = known?.workshop ?? '', role: Rolle = known?.role ?? 'editor';
      try {
        const live = await import('../lib/live');
        const w = (await live.loadWorkshops()).find((x) => x.id === r.id);
        if (w) { name = w.name; role = w.role === 'reader' ? 'reader' : 'editor'; }
        await live.switchWorkshop(r.id);
      } catch { /* accepted all the same; the workshop is in the list */ }
      setze(null); setStand({ art: 'fertig', id: r.id, name, role });
    } catch (e) {
      const x = e as { status?: number; kind?: string; message?: string; name?: string };
      if (x.status === 403 && x.kind === 'forbidden') setStand({ art: 'falsch' });           // another address: the link stays valid and stays here
      else if (x.status === 400 || x.status === 404 || x.status === 410) { setze(null); setStand({ art: 'ungültig' }); }
      else if (x.status === 401) { setStand({ art: 'frage' }); setErr('Deine Anmeldung ist abgelaufen. Bitte melde dich neu an.'); }
      else { setStand({ art: 'frage' }); setErr(x.status === undefined ? 'Keine Verbindung zum Server. Bitte gleich noch einmal versuchen.' : x.message || 'Die Einladung konnte nicht angenommen werden.'); }
    }
  };
  /** Signs out and leads to the sign-in; the link waits. (On the private site the page loads anew at the gate and comes back here after the sign-in.) */
  const anders = async () => { setErr(''); try { await signOut(); open({ kind: 'konto' }); } catch (e) { setErr(e instanceof Error && e.message ? e.message : 'Abmelden nicht möglich.'); } };

  const worum = typeof auskunft === 'object'
    ? <><p className="small">{auskunft.by ? <><b>{auskunft.by}</b> lädt dich in die Werkstatt <b>„{auskunft.workshop}“</b> ein.</> : <>Du bist in die Werkstatt <b>„{auskunft.workshop}“</b> eingeladen.</>}</p><p className="small">{darf(auskunft.role)}</p></>
    : auskunft === 'lädt' ? <p className="small muted" role="status">Die Einladung wird geprüft …</p>
      : <p className="small">Du hast eine Einladung in eine gemeinsame Werkstatt. Welche es ist, zeigt die App nach dem Annehmen.</p>;

  if (stand.art === 'ungültig') return (
    <Sheet title="Einladung" icon={<IUser />} onClose={weg} sofort foot={<button className="btn btn--primary grow" onClick={weg}>Schließen</button>}>
      <p className="small" role="alert">Dieser Link ist ungültig oder abgelaufen. Bitte die Person, die dich eingeladen hat, um eine neue Einladung.</p>
    </Sheet>
  );
  if (stand.art === 'fertig') return (
    <Sheet title="Einladung" icon={<IUser />} onClose={close} sofort foot={<button className="btn btn--primary grow" onClick={close}>Fertig</button>}>
      <p className="small" role="status">Du bist jetzt {stand.name ? <>in <b>„{stand.name}“</b></> : 'Mitglied der Werkstatt'} ({stand.role === 'reader' ? 'Leser' : 'Bearbeiter'}).</p>
      <p className="small">{stand.id === offenId ? 'Die Werkstatt ist geöffnet. Zurück in deine eigene kommst du über den Namen der Werkstatt in der Kopfzeile.' : 'Du öffnest sie über den Namen der Werkstatt in der Kopfzeile.'}</p>
    </Sheet>
  );
  if (stand.art === 'falsch') return (
    <Sheet title="Einladung" icon={<IUser />} onClose={close} sofort foot={<><button className="btn btn--primary" onClick={() => void anders()}>Abmelden und anders anmelden</button><button className="btn btn--ghost" style={{ marginLeft: 'auto' }} onClick={weg}>Nicht jetzt</button></>}>
      {worum}
      <p className="small" role="alert">Diese Einladung gilt für eine andere E-Mail-Adresse. Du bist als <b className="ws-adresse">{user?.email ?? 'ein anderes Konto'}</b> angemeldet.</p>
      <p className="small muted">Die Einladung bleibt gültig. Melde dich mit der Adresse an, an die sie ging.</p>
      {err ? <span className="pill pill--bad xs ws-meldung" role="alert">{err}</span> : null}
    </Sheet>
  );
  const busy = stand.art === 'läuft';
  return (
    <Sheet title="Einladung" icon={<IUser />} onClose={close} sofort
      foot={user
        ? <><button className="btn btn--primary" disabled={busy || auskunft === 'lädt'} onClick={() => void annehmen()}>{busy ? 'Wird angenommen …' : 'Annehmen'}</button><button className="btn btn--ghost" style={{ marginLeft: 'auto' }} disabled={busy} onClick={weg}>Nicht jetzt</button></>
        : <><button className="btn btn--primary" onClick={() => open({ kind: 'konto' })}>Anmelden oder Konto anlegen</button><button className="btn btn--ghost" style={{ marginLeft: 'auto' }} onClick={weg}>Nicht jetzt</button></>}>
      {worum}
      {user
        ? <><p className="small">Du bist als <b className="ws-adresse">{user.email}</b> angemeldet. Annehmen kann nur das Konto mit der Adresse, an die die Einladung ging.</p><p className="small"><button className="link" type="button" disabled={busy} onClick={() => void anders()}>Mit einem anderen Konto anmelden</button></p></>
        : <p className="small">Melde dich mit der eingeladenen Adresse an oder lege damit ein Konto an. Danach fragt dich die App noch einmal, angenommen wird erst dann.</p>}
      {err ? <span className="pill pill--bad xs ws-meldung" role="alert">{err}</span> : null}
    </Sheet>
  );
}
