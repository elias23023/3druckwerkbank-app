import { useState } from 'react';
import { useStore } from '../store';
import type { Project } from '../types';
import { navigate } from '../router';
import { Sheet } from '../ui/Sheet';
import { Field } from '../ui/Glass';
import { IArchive } from '../ui/Icons';
import { mehr } from '../lib/format';

export function AbschliessenSheet({ projectId }: { projectId: string }) {
  const p = useStore((st) => st.projects.find((x) => x.id === projectId));
  return p ? <AbschliessenInner p={p} /> : null;
}
function AbschliessenInner({ p }: { p: Project }) {
  const s = useStore();
  const [result, setResult] = useState(''); const [lessons, setLessons] = useState(''); const [asTemplate, setAsTemplate] = useState(false);
  const open = s.tasks.filter((t) => t.projectId === p.id && !t.done && !t.skipped).length;
  const running = s.prints.some((pr) => pr.projectId === p.id && (pr.status === 'läuft' || pr.status === 'wartend'));
  return (
    <Sheet title="Projekt abschließen" icon={<IArchive />} onClose={s.closeSheet}
      foot={<><button className="btn btn--primary" disabled={!result.trim()} onClick={() => { s.archiveProject(p.id, result.trim(), lessons.split('\n').map((x) => x.trim()).filter(Boolean)); if (asTemplate) s.setTemplate(p.id, true); s.spotlight(p.id); s.closeSheet(); navigate({ world: 'archiv' }); }}>Bewusst abschließen</button><button className="btn btn--ghost" onClick={s.closeSheet}>Noch nicht</button>{!result.trim() ? <span className="xs muted grund" role="status">Ergebnis in einem Satz fehlt</span> : null}</>}>
      <p className="small">„{p.name}“ wird abgeschlossen und ins Archiv übernommen. Es entsteht ein Bericht mit Versionen, Drucken, Material, Zeit und Kosten. Das Projekt bleibt vollständig erhalten.</p>
      {open ? <span className="pill pill--warn xs hinweis-lang">{open === 1 ? '1 offene Aufgabe bleibt offen' : `${open} offene Aufgaben bleiben offen`}</span> : null}
      {running ? <span className="pill pill--warn xs hinweis-lang">Wartende Drucke werden beim Abschluss aus der Warteschlange entfernt, ein laufender Druck bleibt bestehen</span> : null}
      <Field label="Ergebnis in einem Satz *"><input className="input" value={result} onChange={(e) => setResult(e.target.value)} placeholder="Hält, ist montiert, Ziel erreicht." autoFocus /></Field>
      <Field label="Erfahrungen (eine je Zeile)"><textarea className="textarea" value={lessons} onChange={(e) => setLessons(e.target.value)} placeholder={'PLA im Garten wird weich.\n3 mm Wandstärke reichen.'} /></Field>
      <label className="row small" style={{ cursor: 'pointer' }}><input type="checkbox" checked={asTemplate} onChange={(e) => setAsTemplate(e.target.checked)} /> Als Vorlage speichern (Meilensteine, Tags, Notizen wiederverwendbar)</label>
      <span className="xs faint">Der Bericht enthält Versionen, Drucke, Materialverbrauch, Dauer, Kosten und {mehr(p.files.length, 'Datei', 'Dateien')}.</span>
    </Sheet>
  );
}
