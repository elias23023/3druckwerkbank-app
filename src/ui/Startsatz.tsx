import { useEffect, useMemo } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { useStore, archivedProjects, currentTasks, liveProjects } from '../store';
import { useBambu } from '../lib/bambu';
import { useAuth, useSyncState } from '../lib/cloud';
import { druckplan } from '../lib/druckplan';
import { kommtNoch, werkstattLeer } from '../lib/erstertag';
import { tagesAufgaben } from '../lib/heuteplan';
import { archiveReports, yearbook } from '../lib/jahrbuch';
import { naechsterSchritt, wieGemeldet } from '../lib/naechsterSchritt';
import { wiederentdeckt } from '../lib/projektreihe';
import { gehe } from '../lib/gehe';
import { merkerGilt, rueckblick, startsatz, type Satzziel } from '../lib/startsatz';
import { laeufe, tagGeschafft } from '../lib/tagwerk';
import { isDemo } from '../lib/workspace';
import { navigate } from '../router';
import { IArrowR } from './Icons';
import { Netz } from './Netz';

/** The year whose picture was opened on this device (written by the sheet of the year book, src/ui/Jahrbuch.tsx). A note that
 *  cannot be true on `now` (merkerGilt) does not count. */
const BILD_GESEHEN = '3druckwerkbank:jahresbild';
const merker = () => { try { return Number(localStorage.getItem(BILD_GESEHEN)) || undefined; } catch { return undefined; } };
const bildGesehen = (now: Date) => { const jahr = merker(); return jahr !== undefined && merkerGilt(jahr, now) ? jahr : undefined; };
/** Such a note is taken away where the sentence stands, or it would be true by the end of its year and silence the picture. */
const raeumeMerker = () => { const jahr = merker(); if (jahr !== undefined && !merkerGilt(jahr, new Date())) try { localStorage.removeItem(BILD_GESEHEN); } catch { /* no storage: nothing to tidy */ } };

function geheZu(z: Satzziel) {
  const s = useStore.getState();
  if (z.art === 'welt') return navigate({ world: z.welt });
  if (z.art === 'jahrbuch') { navigate({ world: 'archiv' }); s.openSheet({ kind: 'jahrbuch', year: z.jahr }); return; }
  if (z.art === 'bericht') { const r = archiveReports(s).get(z.projectId); if (!r) return navigate({ world: 'projekte', projectId: z.projectId }); navigate({ world: 'archiv' }); s.openSheet({ kind: 'bericht', reportId: r.id }); return; }
  gehe(s, (h) => { const [, world, projectId] = h.split('/'); navigate(projectId ? { world: 'projekte', projectId: decodeURIComponent(projectId) } : { world: world as 'heute' }); }, z);
}

/** The sentence of the start page (src/lib/startsatz.ts), a button to the thing it speaks of. `ohneDruck`: the running print stands right below.
 *  Right after a sign-in, while the workshop of the account is on its way, it says nothing: „Die Werkbank ist frei“ would open a new project in a workshop that is not there yet (kommtNoch, src/lib/erstertag.ts). */
export function Startsatz(p: { now: Date; className: string; ohneDruck?: boolean }) { return <Netz text=""><Satzzeile {...p} /></Netz>; }
function Satzzeile({ now, className, ohneDruck }: { now: Date; className: string; ohneDruck?: boolean }) {
  const { prints, devices, spools, projects, tasks, reports } = useStore(useShallow((s) => ({ prints: s.prints, devices: s.devices, spools: s.spools, projects: s.projects, tasks: s.tasks, reports: s.reports })));
  const meldungen = useBambu().devices, minute = Math.floor(now.getTime() / 60_000);
  const kommt = kommtNoch(useAuth(), useSyncState().status, useStore(werkstattLeer), isDemo);
  useEffect(raeumeMerker, []);
  const satz = useMemo(() => {
    const t = new Date(minute * 60_000), offen = currentTasks(tasks, projects), tag = tagesAufgaben(offen, t), blick = rueckblick(t);
    const buch = blick ? yearbook({ projects, prints, reports }, t).find((b) => b.year === blick.year) : undefined;
    const fund = wiederentdeckt(archivedProjects(projects), t);
    const lauf = laeufe({ prints, devices }, t.getTime(), meldungen), wahr = wieGemeldet(prints, lauf);
    // a print that could start: one without a remark in the plan of the print world comes first
    const plan = new Map(druckplan({ devices, prints, spools, tasks }, t.getTime()).queue.map((x) => [x.job.id, x])); const starts: { name: string; projectId: string; grund?: string }[] = [];
    for (const p of liveProjects(projects)) { const s = naechsterSchritt(p, tasks, wahr), x = s?.art === 'starten' && s.printId ? plan.get(s.printId) : undefined; if (x?.ready) starts.push({ name: x.job.name, projectId: p.id, grund: x.reason }); }
    const bereit = starts.find((x) => !x.grund) ?? starts[0];
    return startsatz({ prints, laeufe: lauf, projects, heute: tag.zeilen.filter((z) => z.lage === 'ueber' || z.lage === 'heute').map((z) => z.t), ueberfaellig: tag.ueber,
      geschafft: tagGeschafft(offen, t), bereit, bildGesehen: bildGesehen(t), jahr: buch, jahrestag: fund && fund.anlass !== 'Wiederentdecken' ? { projectId: fund.project.id, name: fund.project.name, anlass: fund.anlass } : undefined }, t, ohneDruck);
  }, [prints, devices, spools, projects, tasks, reports, meldungen, minute, ohneDruck]);
  if (!satz || kommt) return null;
  return <button type="button" className={className} onClick={() => geheZu(satz.ziel)}><span>{satz.text}</span><IArrowR width={15} height={15} aria-hidden /></button>;
}
