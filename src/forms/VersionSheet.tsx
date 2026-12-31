import { useState } from 'react';
import { useStore } from '../store';
import type { Project, VersionStatus } from '../types';
import { Sheet } from '../ui/Sheet';
import { Field } from '../ui/Glass';
import { IGit } from '../ui/Icons';

export function VersionSheet({ projectId, versionId }: { projectId: string; versionId?: string }) {
  const p = useStore((st) => st.projects.find((x) => x.id === projectId));
  return p ? <VersionInner p={p} versionId={versionId} /> : null;
}
function VersionInner({ p, versionId }: { p: Project; versionId?: string }) {
  const s = useStore(); const projectId = p.id;
  const ex = versionId ? p.versions.find((v) => v.id === versionId) : undefined;
  const [d, setD] = useState({ label: ex?.label ?? `v${p.versions.length + 1}`, status: (ex?.status ?? 'aktuell') as VersionStatus, changes: ex?.changes.join(', ') ?? '', dims: ex?.dims ?? '', material: ex?.material ?? '', settings: ex?.settings ?? '', notes: ex?.notes ?? '' });
  return (
    <Sheet title={ex ? `Version ${ex.label}` : 'Neue Version'} icon={<IGit />} onClose={s.closeSheet}
      foot={<><button className="btn btn--primary" disabled={!d.label.trim()} onClick={() => { const v = { label: d.label.trim(), status: d.status, changes: d.changes.split(',').map((x) => x.trim()).filter(Boolean), dims: d.dims || undefined, material: d.material || undefined, settings: d.settings || undefined, notes: d.notes || undefined }; if (ex) s.updateVersion(projectId, ex.id, v); else s.addVersion(projectId, v); s.closeSheet(); }}>Speichern</button><button className="btn btn--ghost" onClick={s.closeSheet}>Abbrechen</button>{!d.label.trim() ? <span className="xs muted grund" role="status">Bezeichnung fehlt</span> : null}</>}>
      <div className="grid2"><Field label="Bezeichnung"><input className="input" value={d.label} onChange={(e) => setD({ ...d, label: e.target.value })} /></Field><Field label="Status"><select className="select" value={d.status} onChange={(e) => setD({ ...d, status: e.target.value as VersionStatus })}><option value="aktuell">aktuell</option><option value="beste">beste</option><option value="final">final</option><option value="verworfen">verworfen</option></select></Field></div>
      <Field label="Änderungen (Komma-getrennt)"><input className="input" value={d.changes} onChange={(e) => setD({ ...d, changes: e.target.value })} placeholder="Klemmung 1,5 mm dicker, Kabelkanal" /></Field>
      <div className="grid2"><Field label="Maße"><input className="input" value={d.dims} onChange={(e) => setD({ ...d, dims: e.target.value })} placeholder="48 × 34 × 22 mm" /></Field><Field label="Material"><input className="input" value={d.material} onChange={(e) => setD({ ...d, material: e.target.value })} /></Field></div>
      <Field label="Druckeinstellungen"><input className="input" value={d.settings} onChange={(e) => setD({ ...d, settings: e.target.value })} placeholder="0,2 mm, 25 % Infill, 4 Wände" /></Field>
      <Field label="Notizen"><textarea className="textarea" value={d.notes} onChange={(e) => setD({ ...d, notes: e.target.value })} /></Field>
    </Sheet>
  );
}
