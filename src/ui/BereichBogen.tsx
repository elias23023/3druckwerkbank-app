// The sheets behind the chip of the head and behind the phone's menu, with the rows the workshop sheet shares. Apart from the
// chip and what it knows (src/ui/Bereich.tsx), which stand in the head and so in the first file.
import { useState, type ReactNode } from 'react';
import { useStore, activeProjects } from '../store';
import { useShallow } from 'zustand/react/shallow';
import { Sheet } from './Sheet';
import { ISparkle, IFlag, IUser, IGear, IChevR, IInfo, IHome } from './Icons';
import { workspace, WORKSPACE_META, switchWorkspace, peekWorkspace, type Workspace } from '../lib/workspace';
import { useAuth, useSyncState } from '../lib/cloud';
import { bestand, kommtNoch, werkstattLeer } from '../lib/erstertag';
import { reiseStarten } from './Entdeckungsreise';
import { eignerVon, offeneWerkstatt, rolleOffen, useWerkstaetten, werkstattName, werkstattZeile, type Werkstaetten } from './Bereich';

/** One line for a reader, wherever they would work: who reads only, and who can change it. Shows nothing for everyone else. */
export function Leserzeile() {
  const ws = useWerkstaetten();
  if (!ws || rolleOffen(ws.live) !== 'reader') return null;
  const von = eignerVon(ws.live);
  return <p className="ws-leser small" role="note">Du liest in dieser Werkstatt mit.{von ? ` Ändern kann ${von}.` : ''}</p>;
}

/** One area on the sheet. At module level: defined inside the sheet it was a new component with every render, and React
    replaced its button about once a second (the look then showed a new, not yet painted button each time). */
function BereichCard({ w, counts, leer = false, hint, children }: { w: Workspace; counts: { projects: number; spools: number } | null; /** the workshop holds nothing at all (the open one, or the stored one seen from the example): said so, not as two noughts */ leer?: boolean; hint?: string; children?: ReactNode }) {
  const m = WORKSPACE_META[w]; const active = w === workspace;
  return (
    <div className={`bereich-card${active ? ' bereich-card--on' : ''}`} style={{ ['--c' as string]: m.color }}>
      <div className="row" style={{ gap: 10, alignItems: 'center' }}>{w === 'demo' ? <ISparkle /> : <IFlag />}<b>{m.label}</b>{active ? <span className="pill xs" style={{ marginLeft: 'auto' }}>offen</span> : null}</div>
      <span className="small muted">{hint ?? m.hint}</span>
      {children ?? <span className="xs faint">{counts ? bestand(counts, leer) : w === 'echt' ? 'Noch leer. Vier kurze Schritte bringen dich hinein.' : 'Beispieldaten'}</span>}
      {active ? null : <button className="btn btn--primary btn--sm" onClick={() => switchWorkspace(w)}>Zu „{m.short}“ wechseln</button>}
    </div>
  );
}

/** The workshops of the account as rows: a tap opens another one. The open one is marked. (Shared with the workshop sheet.) */
export function WerkstattWahl({ ws }: { ws: Werkstaetten }) {
  const [busy, setBusy] = useState(false); const [err, setErr] = useState('');
  const { live, mod } = ws;
  const wechsle = async (id: number) => {
    // Without a network the sync would name the other workshop at once while the screen still shows this one's entries.
    if (!navigator.onLine) { setErr('Keine Verbindung. Eine andere Werkstatt lässt sich erst öffnen, wenn das Netz zurück ist.'); return; }
    setBusy(true); setErr('');
    try { await mod.switchWorkshop(id); } catch (e) { setErr(verbindungsSatz(e)); } finally { setBusy(false); }
  };
  return (
    <div className="ws-wahl" role="group" aria-label="Werkstatt öffnen">
      {live.workshops.map((w) => {
        const on = w.id === live.activeId;
        return (
          <button key={w.id} type="button" className={`item ws-wahl__zeile${on ? ' item--on' : ''}`} aria-pressed={on} disabled={busy && !on} onClick={() => { if (!on) void wechsle(w.id); }}>
            <span className="col grow ws-wahl__text"><b className="small">{werkstattName(w)}</b><span className="xs muted">{werkstattZeile(w)}</span></span>
            {on ? <span className="pill pill--ok xs">offen</span> : <IChevR className="muted" aria-hidden />}
          </button>
        );
      })}
      {err ? <span className="pill pill--bad xs ws-meldung" role="alert">{err}</span> : null}
    </div>
  );
}
/** What went wrong, as a sentence. `fetch` fails with the browser's own English words („Failed to fetch“): never shown. */
export function verbindungsSatz(e: unknown): string {
  const x = (e ?? {}) as { name?: string; message?: string; status?: number };
  if (x.status === undefined && (x.name === 'TypeError' || x.name === 'AbortError' || !x.message)) return 'Keine Verbindung zum Server. Bitte gleich noch einmal versuchen.';
  return x.message || 'Das hat nicht geklappt.';
}

/** Wechsel zwischen Beispiel-Werkstatt (Demodaten) und Meine Werkstatt (echte Daten). Beide Bereiche haben getrennten Speicher.
 *  Signed in, „Meine Werkstatt“ lists the workshops of the account: the chip of the head leads here, and from here to their own sheet. */
export function BereichSheet() {
  const close = useStore((s) => s.closeSheet); const open = useStore((s) => s.openSheet);
  const { projects, spools } = useStore(useShallow((s) => ({ projects: s.projects, spools: s.spools })));
  const here = { projects: activeProjects(projects).length, spools: spools.length };
  // the own workshop, open and without one entry („0 Projekte · 0 Rollen“ said nothing); right after a sign-in it may only be on its way.
  // Seen from the example, its stored state is asked the same (peek.leer): it was opened once and saved without an entry.
  const leer = useStore(werkstattLeer) && workspace === 'echt', kommt = kommtNoch(useAuth(), useSyncState().status, leer, false);
  const other: Workspace = workspace === 'demo' ? 'echt' : 'demo';
  const peek = peekWorkspace(other);
  const ws = useWerkstaetten(); const offen = ws ? offeneWerkstatt(ws.live) : undefined;
  return (
    <Sheet title="Werkstatt wählen" icon={workspace === 'demo' ? <ISparkle /> : <IFlag />} onClose={close}>
      <p className="small">{ws ? 'Deine Werkstätten liegen in deinem Konto. Die Beispiel-Werkstatt ist zum Ausprobieren da und liegt getrennt davon, nichts geht verloren.' : 'Die App hat zwei Werkstätten, jede mit eigenem Speicher. Du kannst jederzeit wechseln, nichts geht verloren.'}</p>
      <BereichCard w="echt" counts={workspace === 'echt' ? here : peek} leer={workspace === 'echt' ? leer : !!peek?.leer} hint={ws ? 'Deine echten Projekte, Rollen und Drucke. Sie liegen in deinem Konto; ein Tipp öffnet eine andere Werkstatt.' : undefined}>
        {ws ? (
          <>
            <Leserzeile />
            <WerkstattWahl ws={ws} />
            <span className="xs faint">{!offen || kommt ? 'Die Werkstatt wird geladen …' : leer ? 'Die offene Werkstatt ist noch leer.' : `Offen: ${bestand(here, false)}`}</span>
            <button className="btn btn--sm ws-weiter" onClick={() => open({ kind: 'werkstatt' })}><IHome width={13} height={13} /> Mitglieder, Einladungen, Speicher</button>
          </>
        ) : undefined}
      </BereichCard>
      <BereichCard w="demo" counts={workspace === 'demo' ? here : peek} />
      <span className="xs faint" style={{ display: 'block', marginTop: 10 }}>Der Wechsel {ws ? 'in die Beispiel-Werkstatt ' : ''}lädt die Seite neu. Export und Import in den Einstellungen gelten immer für die gerade offene Werkstatt, so kannst du auch Daten vom Beispiel in deine Werkstatt übernehmen.</span>
    </Sheet>
  );
}

/** One row of the phone's menu. (Declared out here: a component declared inside MenueSheet is a new one at every render,
 *  and the app renders once a second - the rows were replaced under the finger, a held press and the keyboard focus got lost.) */
function MenueRow({ icon, title, hint, onClick }: { icon: React.ReactNode; title: string; hint: string; onClick: () => void }) {
  return <button className="item menue-row" onClick={onClick}>{icon}<span className="col grow" style={{ gap: 1, textAlign: 'left' }}><b className="small">{title}</b><span className="xs muted">{hint}</span></span><IChevR className="muted" /></button>;
}

/** Phone: the one drop in the header for everything about the person and the app (account, settings, area, about). */
export function MenueSheet() {
  const close = useStore((s) => s.closeSheet); const open = useStore((s) => s.openSheet);
  const m = WORKSPACE_META[workspace];
  const ws = useWerkstaetten(); const offen = ws ? offeneWerkstatt(ws.live) : undefined;
  return (
    <Sheet title="Konto und Einstellungen" icon={<IUser />} onClose={close}>
      <div className="list">
        <MenueRow icon={<IUser />} title="Konto" hint={ws ? 'Abgleich, Abmelden, Datenschutz' : 'Anmelden, Abgleich, gemeinsame Werkstatt'} onClick={() => open({ kind: 'konto' })} />
        {ws ? <MenueRow icon={<IHome />} title="Werkstatt" hint={offen ? `${werkstattName(offen)} · Mitglieder, Einladungen, Speicher` : 'Mitglieder, Einladungen, Speicher'} onClick={() => open({ kind: 'werkstatt' })} /> : null}
        <MenueRow icon={<IGear />} title="Einstellungen" hint="Ort, Erscheinungsbild, Export und Import" onClick={() => open({ kind: 'einstellungen' })} />
        <MenueRow icon={workspace === 'demo' ? <ISparkle /> : <IFlag />} title="Werkstatt wechseln" hint={ws ? 'Deine Werkstätten und die Beispiel-Werkstatt' : `Offen: ${m.label}`} onClick={() => open({ kind: 'bereich' })} />
        <MenueRow icon={<ISparkle />} title="Entdeckungsreise" hint="Karten und sechs Inseln erkunden" onClick={reiseStarten} />
        <MenueRow icon={<IInfo />} title="Über die App" hint="Funktionen und Hilfe" onClick={() => open({ kind: 'ueber' })} />
      </div>
    </Sheet>
  );
}
