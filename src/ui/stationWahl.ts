import { useStore } from '../store';
import type { Stage } from '../types';

/** A station was chosen. "Abgeschlossen" is none to set: the project would stand in the workshop as finished, without a report and
 *  outside the archive. It opens the sheet that finishes a project. */
export function waehleStation(projectId: string, station: string) {
  const s = useStore.getState();
  if (station === 'Abgeschlossen') s.openSheet({ kind: 'abschliessen', projectId }); else s.setStage(projectId, station as Stage);
}
