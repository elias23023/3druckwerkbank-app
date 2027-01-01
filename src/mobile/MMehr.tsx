// „Mehr“ (#/mehr): what has no tab, as tiles on one screen. The archive is a page of its own behind it (#/archiv).
import { laeufe } from '../lib/tagwerk';
import { useStore, archivedProjects } from '../store';
import { rollenschild } from '../lib/rollensuche';
import { druckplan } from '../lib/druckplan';
import { werkbank } from '../lib/werkbank';
import { druckKurz } from '../lib/handy';
import { useBambu } from '../lib/bambu';
import { useShallow } from 'zustand/react/shallow';
import { navigate, type Route } from '../router';
import { Jahresfeld } from '../ui/Jahresfeld';
import { MArchiv } from './MArchiv';
import { IGear, IPrinter, IArchive, IWrench } from '../ui/Icons';
import { Card } from './Karte';
import { Kachelinsel } from './Inselbilder';

/** The tile of the print page: how far the running print is, or what a printer waits for. */
function Druckkachel({ now, night }: { now: Date; night: boolean }) {
  const { devices, prints, spools, tasks } = useStore(useShallow((s) => ({ devices: s.devices, prints: s.prints, spools: s.spools, tasks: s.tasks }))), b = useBambu();
  const at = now.getTime(), gemeldet = b.linked ? b.devices : [], lauf = laeufe({ devices, prints }, at, gemeldet);
  const plaetze = werkbank({ devices, prints }, druckplan({ devices, prints, spools, tasks, laeufe: lauf }, at).queue, at, gemeldet), k = druckKurz(plaetze);
  const pct = plaetze.find((p) => p.ton === 'lauf')?.pct;
  return (
    <button className="glass m-kachel m-kachel--druck m-row--click" onClick={() => navigate({ world: 'druck' })}><Kachelinsel w="druck" night={night} /><b>3D-Druck</b><span data-warn={k.warn || undefined}>{k.text}</span>
      {pct !== undefined && !k.warn ? <i className="m-kachel__bahn" aria-hidden><i style={{ width: `${pct}%` }} /></i> : null}</button>
  );
}

export function MMehr({ now, world, night }: { now: Date; world: Route['world']; night: boolean }) {
  const { devices, projects } = useStore(useShallow((st) => ({ devices: st.devices, projects: st.projects })));
  const openSheet = useStore((st) => st.openSheet); const rollen = useStore((st) => rollenschild(st.spools));   // (Runde 3) without the spools put away as used up
  const arch = archivedProjects(projects).length, werkzeuge = devices.filter((d) => d.kind === 'werkzeug').length, geraete = devices.length - werkzeuge;
  if (world === 'archiv') return (
    <>
      <Jahresfeld mobil />
      <Card title="Archiv" icon={<IArchive />} count={arch || undefined}><MArchiv /></Card>
    </>
  );
  return (
    <>
      <nav className="m-kacheln" aria-label="Weitere Seiten">
        <Druckkachel now={now} night={night} />
        <button className="glass m-kachel m-row--click" onClick={() => navigate({ world: 'material' })}><Kachelinsel w="material" night={night} /><b>Material</b><span>{rollen ?? 'Noch leer'}</span></button>
        <button className="glass m-kachel m-row--click" onClick={() => navigate({ world: 'archiv' })}><Kachelinsel w="archiv" night={night} /><b>Archiv</b><span>{arch === 0 ? 'Noch leer' : `${arch} ${arch === 1 ? 'Projekt' : 'Projekte'}`}</span></button>
        <button className="glass m-kachel" onClick={() => openSheet({ kind: 'geraete' })}><IPrinter /><b>Geräte</b><span>{geraete ? `${geraete} angelegt` : 'Noch keines'}</span></button>
        <button className="glass m-kachel" onClick={() => openSheet({ kind: 'geraete', tab: 'werkzeuge' })}><IWrench /><b>Werkzeuge</b><span>{werkzeuge ? `${werkzeuge} angelegt` : 'Noch keines'}</span></button>
        <button className="glass m-kachel m-kachel--breit" onClick={() => openSheet({ kind: 'einstellungen' })}><IGear /><b>Einstellungen</b><span>Ort und Ansicht</span></button>
      </nav>
      <button className="m-leise" onClick={() => openSheet({ kind: 'ueber' })}>Über die App</button>
    </>
  );
}
