import type { Device, Project, Task } from '../types';
import type { Druckfenster } from './druckplan';
import { handgriffe, type Griff } from './handgriffe';

/** Die Reihenfolge und die Sperren stammen aus dem vollständigen Druckplan.
 * Es gibt pro Drucker genau einen ersten Auftrag, auch wenn dieser blockiert ist. */
export function ohneTermin(
  erste: Iterable<Druckfenster>, aufgaben: readonly Task[],
  projekte: readonly Project[], geraete: readonly Device[],
) {
  const aktiv = new Map(projekte.filter(p => !p.archivedAt && !p.deletedAt).map(p => [p.id, p.name]));
  const namen = new Map(geraete.map(d => [d.id, d.name]));
  const auswahl: Griff[] = [];
  for (const { job, ready, window, reason } of erste) {
    if (job.status !== 'wartend') continue;
    const geraet = namen.get(job.printerId);
    // Ein zurückgestelltes Projekt kann die erste Position noch belegen.
    // Ein vorhandenes Zeitfenster mit Hinweis ist dagegen keine Startsperre.
    const inaktiv = !!job.projectId && !aktiv.has(job.projectId);
    const lage = inaktiv ? 'Projekt nicht mehr aktiv'
      : !window ? reason || 'Auftrag prüfen'
      : reason || (ready ? 'In der Warteschlange' : 'Nach dem laufenden Druck');
    auswahl.push({
      art: inaktiv || !window ? 'hindernis' : 'auftrag', id: job.id,
      titel: job.name?.trim() || 'Druck ohne Namen',
      hinweis: [geraet, lage].filter(Boolean).join(' · '),
      drucker: job.printerId, projekt: inaktiv ? undefined : job.projectId,
    });
  }
  const frei = aufgaben.filter(t => !t.done && !t.skipped && !t.due)
    .sort((a, b) => a.order - b.order);
  for (const t of frei) {
    if (t.projectId && !aktiv.has(t.projectId)) continue;
    const ort = t.projectId ? aktiv.get(t.projectId) : t.deviceId ? namen.get(t.deviceId) : undefined;
    auswahl.push({ art: 'aufgabe', id: t.id, titel: t.title?.trim() || 'Aufgabe ohne Titel',
      projekt: t.projectId, hinweis: ort || 'In „Heute“ unter Aufgaben' });
  }
  return handgriffe(auswahl);
}
