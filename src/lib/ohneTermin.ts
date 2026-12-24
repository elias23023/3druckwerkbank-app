import type { Device, Project, Task } from '../types';
import type { Druckfenster } from './druckplan';
import { handgriffe, type Griff } from './handgriffe';

/** Die Reihenfolge und die Sperren stammen aus dem vollständigen Druckplan.
 * Es gibt pro Drucker genau einen ersten Auftrag, auch wenn dieser blockiert ist. */
export function ohneTermin(
  erste: Iterable<Druckfenster>, aufgaben: readonly Task[],
  projekte: readonly Project[], geraete: readonly Device[],
) {
  const projekteNachId = new Map(projekte.map(p => [p.id, p]));
  const namen = new Map(geraete.map(d => [d.id, d.name]));
  const auswahl: Griff[] = [];
  for (const { job, ready, window, reason } of erste) {
    if (job.status !== 'wartend') continue;
    const geraet = namen.get(job.printerId);
    // Ein zurückgestelltes Projekt kann die erste Position noch belegen.
    // Ein vorhandenes Zeitfenster mit Hinweis ist dagegen keine Startsperre.
    const projekt = job.projectId ? projekteNachId.get(job.projectId) : undefined;
    const inaktiv = !!job.projectId && (!projekt || !!projekt.archivedAt || !!projekt.deletedAt);
    const lage = inaktiv ? 'Projekt nicht mehr aktiv'
      : !window ? reason || 'Auftrag prüfen'
      : reason || (ready ? 'Laut Plan bereit' : 'Nach dem laufenden Druck');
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
    const projekt = t.projectId ? projekteNachId.get(t.projectId) : undefined;
    if (projekt?.archivedAt || projekt?.deletedAt) continue;
    const ort = projekt?.name || (t.deviceId ? namen.get(t.deviceId) : undefined);
    auswahl.push({ art: 'aufgabe', id: t.id, titel: t.title?.trim() || 'Aufgabe ohne Titel',
      projekt: projekt?.id, hinweis: ort || 'In „Heute“ unter Aufgaben' });
  }
  return handgriffe(auswahl);
}
