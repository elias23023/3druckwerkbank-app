import { useEffect, useState } from 'react';
import { Sheet } from './Sheet';
import { useStore } from '../store';
import { IHome } from './Icons';
import { liveMode, useAuth } from '../lib/cloud';
import { isDemo, switchWorkspace } from '../lib/workspace';
import { WerkstattInhalt } from './Werkstatt';
import { hinweisGeschlossen, useWerkstaetten } from './Bereich';
import { EinladungSheet, useEinladung } from './Einladung';

/**
 * The sheet of the shared workshops (which one is open, switching, members, invitations, storage, Bambu): its own place, out of
 * the account sheet. Opened from the sheet behind the chip of the head, from one row of the account sheet and from the phone's menu.
 * A link from an invitation mail is answered here too, before anything else (src/ui/Einladung.tsx).
 * `sofort`: every control of this sheet acts at once, there is nothing to discard.
 */
export function WerkstattSheet() {
  const close = useStore((s) => s.closeSheet); const open = useStore((s) => s.openSheet);
  const { user } = useAuth(); const ws = useWerkstaetten();
  // A waiting link is held for as long as its answer is on the screen: once accepted it waits no more, but its last sentence still stands.
  const wartet = useEinladung(); const [link, setLink] = useState(wartet);
  useEffect(() => { if (wartet !== null) setLink(wartet); }, [wartet]);
  // Closing the sheet counts as having read the sentence that stays (it would open the sheet again otherwise, src/ui/Bereich.tsx).
  const zu = () => { hinweisGeschlossen(); close(); };
  if (link !== null && liveMode && !isDemo) return <EinladungSheet key={link} token={link} offenId={ws?.live.activeId ?? null} />;
  if (!liveMode) return <Sheet title="Werkstatt" icon={<IHome />} onClose={close} sofort><p className="small">Gemeinsame Werkstätten gibt es mit einem Konto. Auf diesem Server ist der Konto-Dienst dafür nicht eingerichtet.</p></Sheet>;
  if (isDemo) return (
    <Sheet title="Werkstatt" icon={<IHome />} onClose={close} sofort>
      <p className="small">Gemeinsame Werkstätten gibt es in „Meine Werkstatt“. Die Beispiel-Werkstatt bleibt in diesem Browser und wird nicht geteilt.</p>
      <button className="btn btn--sm btn--primary" style={{ alignSelf: 'flex-start' }} onClick={() => switchWorkspace('echt')}>Zu „Meine Werkstatt“ wechseln</button>
    </Sheet>
  );
  if (!user) return (
    <Sheet title="Werkstatt" icon={<IHome />} onClose={close} sofort>
      <p className="small">Deine Werkstatt liegt in diesem Browser. Mit einem Konto kannst du sie auf mehreren Geräten nutzen und andere einladen.</p>
      <button className="btn btn--sm btn--primary" style={{ alignSelf: 'flex-start' }} onClick={() => open({ kind: 'konto' })}>Anmelden oder Konto anlegen</button>
    </Sheet>
  );
  return <Sheet title="Werkstatt" icon={<IHome />} onClose={zu} sofort><WerkstattInhalt userId={user.id} /></Sheet>;
}
