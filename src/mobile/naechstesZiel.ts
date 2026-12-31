import type { SheetKind } from '../store';
import { navigate } from '../router';
import type { Device, Project, Task } from '../types';

/** Where a row of „Als Nächstes“ leads (its key says what it is: src/lib/heuteplan.ts, alsNaechstes): a print to its sheet,
 *  maintenance to its device, a task to its project (or its device), a project date to the project, an appointment to Heute. */
export function naechstesZiel(key: string, w: { tasks: Task[]; devices: Device[]; projects: Project[] }, openSheet: (sh: SheetKind) => void): () => void {
  const id = key.slice(2), heute = () => navigate({ world: 'heute' });
  const projekt = (pid?: string) => (pid && w.projects.some((p) => p.id === pid && !p.deletedAt) ? () => navigate({ world: 'projekte', projectId: pid }) : undefined);
  if (key.startsWith('d:')) return () => openSheet({ kind: 'druck', printId: id });
  if (key.startsWith('w:')) { const d = w.devices.find((x) => x.maintenance.some((m) => m.id === id)); return d ? () => openSheet({ kind: 'geraet', deviceId: d.id }) : heute; }
  if (key.startsWith('t:')) { const t = w.tasks.find((x) => x.id === id); const d = t?.deviceId && w.devices.some((x) => x.id === t.deviceId) ? t.deviceId : undefined; return projekt(t?.projectId) ?? (d ? () => openSheet({ kind: 'geraet', deviceId: d }) : heute); }
  if (key.startsWith('p:')) return projekt(id.replace(/:(start|ende)$/, '')) ?? heute;
  if (key.startsWith('a:')) return () => openSheet({ kind: 'termin', terminId: id });
  return heute;
}
