import { useRef, useState } from 'react';
import { Seg } from '../ui/Glass';
import { IDown, ISearch, IX } from '../ui/Icons';
import type { Projektwahl } from './projektauswahl';

export type ProjectView = { filter: Projektwahl; query: string };
export const allProjects: ProjectView = { filter: 'alle', query: '' };

export function ProjectTools({ view, onChange, count, total }: {
  view: ProjectView; onChange: (value: ProjectView) => void; count: number; total: number;
}) {
  const [expanded, setExpanded] = useState(Boolean(view.query));
  const search = useRef<HTMLInputElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  function close() {
    onChange({ ...view, query: '' });
    setExpanded(false);
    trigger.current?.focus({ preventScroll: true });
  }
  return <div className="m-project-tools" role="group" aria-label="Projekte filtern">
    <Seg<Projektwahl> value={view.filter} onChange={filter => onChange({ ...view, filter })}
      options={[{ v: 'alle', l: 'Alle' }, { v: 'favoriten', l: 'Favoriten' }, { v: 'blockiert', l: 'Blockiert' }]} />
    <button type="button" className="m-project-search" ref={trigger} aria-expanded={expanded}
      aria-label="Projekte durchsuchen"
      onClick={() => expanded ? close() : setExpanded(true)}>
      {expanded ? <IDown /> : <ISearch />}
    </button>
    {expanded && <div className="m-project-query">
      <ISearch width={18} height={18} />
      <input type="search" ref={search} autoFocus={!view.query} value={view.query} placeholder="Projektname"
        maxLength={100} enterKeyHint="search" autoComplete="off" autoCorrect="off"
        autoCapitalize="none" spellCheck={false} aria-label="Projektname suchen"
        onChange={event => onChange({ ...view, query: event.target.value })}
        onKeyDown={event => {
          if (event.nativeEvent.isComposing) return;
          if (event.key === 'Escape') { event.preventDefault(); close(); }
          if (event.key === 'Enter') event.currentTarget.blur();
        }} />
      {/* Keep the software keyboard open when clearing the field with a tap. */}
      {view.query && <button type="button" onMouseDown={event => event.preventDefault()} onClick={() => {
        onChange({ ...view, query: '' });
        search.current?.focus();
      }} aria-label="Suchtext löschen"><IX width={17} height={17} /></button>}
    </div>}
    <span role="status" className="m-project-status">{count} von {total} {total === 1 ? 'Projekt' : 'Projekten'}</span>
    {count === 0 && total > 0 && <div className="glass m-card m-project-empty">
      <b>{view.query.trim() ? 'Keine passenden Projekte' :
        view.filter === 'favoriten' ? 'Noch keine Favoriten' : 'Kein Projekt ist blockiert'}</b>
      <button type="button" className="btn" onClick={() => {
        setExpanded(false);
        onChange(allProjects);
        trigger.current?.focus({ preventScroll: true });
      }}>Alle Projekte zeigen</button>
    </div>}
  </div>;
}
