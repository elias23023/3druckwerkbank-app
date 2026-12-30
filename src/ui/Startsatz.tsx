import { useMemo } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { useStore, archivedProjects, currentTasks, liveProjects } from '../store';
import { useBambu } from '../lib/bambu';
import { tagesAufgaben } from '../lib/heuteplan';
import { archiveReports, yearbook } from '../lib/jahrbuch';
import { naechsterSchritt } from '../lib/naechsterSchritt';
import { wiederentdeckt } from '../lib/projektreihe';
import { gehe } from '../lib/search';
import { rueckblick, startsatz, type Satzziel } from '../lib/startsatz';
import { useStartSperre } from '../lib/startsperre';
import { laeufe, tagGeschafft } from '../lib/tagwerk';
import { navigate } from '../router';
import { IArrowR } from './Icons';

function geheZu(z: Satzziel) {
  const s = useStore.getState();
  if (z.art === 'welt') return navigate({ world: z.welt });
  if (z.art === 'jahrbuch') { navigate({ world: 'archiv' }); s.openSheet({ kind: 'jahrbuch' }); return; }
  if (z.art === 'bericht') { const r = archiveReports(s).get(z.projectId); if (!r) return navigate({ world: 'projekte', projectId: z.projectId }); navigate({ world: 'archiv' }); s.openSheet({ kind: 'bericht', reportId: r.id }); return; }
  gehe(s, (h) => { const [, world, projectId] = h.split('/'); navigate(projectId ? { world: 'projekte', projectId: decodeURIComponent(projectId) } : { world: world as 'heute' }); }, z);
}

/** The sentence of the start page (src/lib/startsatz.ts), a button to the thing it speaks of. `ohneDruck`: the running print stands right below. */
export function Startsatz({ now, className, ohneDruck }: { now: Date; className: string; ohneDruck?: boolean }) {
  const { prints, devices, projects, tasks, reports } = useStore(useShallow((s) => ({ prints: s.prints, devices: s.devices, projects: s.projects, tasks: s.tasks, reports: s.reports })));
  const meldungen = useBambu().devices, sperre = useStartSperre(), minute = Math.floor(now.getTime() / 60_000);
  const satz = useMemo(() => {
    const t = new Date(minute * 60_000), offen = currentTasks(tasks, projects), tag = tagesAufgaben(offen, t), blick = rueckblick(t);
    const buch = blick ? yearbook({ projects, prints, reports }, t).find((b) => b.year === blick.year) : undefined;
    const fund = wiederentdeckt(archivedProjects(projects), t);
    let bereit: { name: string; projectId: string } | undefined;
    for (const p of liveProjects(projects)) { const s = naechsterSchritt(p, tasks, prints, sperre); const pr = s?.art === 'starten' && !s.gesperrt ? prints.find((x) => x.id === s.printId) : undefined; if (pr) { bereit = { name: pr.name, projectId: p.id }; break; } }
    return startsatz({ prints, laeufe: laeufe({ prints, devices }, t.getTime(), meldungen), projects, heute: tag.zeilen.filter((z) => z.lage === 'ueber' || z.lage === 'heute').map((z) => z.t), ueberfaellig: tag.ueber,
      geschafft: tagGeschafft(offen, t), bereit, jahr: buch, jahrestag: fund && fund.anlass !== 'Wiederentdecken' ? { projectId: fund.project.id, name: fund.project.name, anlass: fund.anlass } : undefined }, t, ohneDruck);
  }, [prints, devices, projects, tasks, reports, meldungen, sperre, minute, ohneDruck]);
  return <button type="button" className={className} onClick={() => geheZu(satz.ziel)}><span>{satz.text}</span><IArrowR width={15} height={15} aria-hidden /></button>;
}
