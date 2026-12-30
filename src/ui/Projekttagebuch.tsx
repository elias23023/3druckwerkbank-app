import { Fragment, lazy, Suspense, useMemo, useState, type ReactElement } from 'react';
import { useAuth, useSyncState } from '../lib/cloud';
import { fmtDate, fmtLongDate, fmtTime, mehr } from '../lib/format';
import { filtern, projektverlauf, type TagebuchFilter, type Verlaufspunkt } from '../lib/projekttagebuch';
import { isDemo } from '../lib/workspace';
import { useStore } from '../store';
import type { Project } from '../types';
import { Seg } from './Glass';
import { IHistory, IPlus } from './Icons';
import { aktuellerTagebuchSchluessel, useProjektEntwurf } from './useProjektEntwurf';

const SEITE = 20;
const FILTER: { v: TagebuchFilter; l: string }[] = [
  { v: 'alle', l: 'Alles' }, { v: 'notizen', l: 'Notizen' },
  { v: 'aufgaben', l: 'Aufgaben' }, { v: 'drucke', l: 'Drucke' },
];

export function useProjektverlauf(p: Project) {
  const tasks = useStore(s => s.tasks);
  const prints = useStore(s => s.prints);
  return useMemo(() => projektverlauf(p, tasks, prints), [p, tasks, prints]);
}

export function TagebuchVorschau({ items, open }: { items: Verlaufspunkt[]; open: () => void }) {
  return <button type="button" className="tagebuch-kurz" onClick={open} aria-label="Tagebuch öffnen">
    {items.slice(0, 2).map(h => <span key={h.key} className="row small" data-art={h.type}>
      <i className="tagebuch-tropfen" />
      <span className="grow ellipsis">{h.title}</span>
      <span className="xs">{fmtDate(h.at).slice(0, 6)}</span>
    </span>)}
    <span className="row small"><IHistory width={15} height={15} />Tagebuch öffnen</span>
  </button>;
}

// Live is already active once the account has confirmed this workshop. Subscribe only to its role.
const Schreibrecht = lazy(() => import('../lib/live').then(({ useLive }) => ({
  default: function Schreibrecht({ children }: { children: ReactElement }) {
    const { role } = useLive();
    return role === 'owner' || role === 'editor' ? children :
      <p className="small">{role === 'reader' ? 'Du hast hier nur Lesezugriff.' : 'Schreibrecht wird geprüft.'}</p>;
  },
})));

type Eingabe = { p: Project; onAdded: () => void };
function NeuerEintrag(props: Eingabe) {
  const konto = !!useAuth().user;
  useSyncState();
  const key = aktuellerTagebuchSchluessel(props.p.id);
  if (!key) return <p className="small">Neue Einträge sind möglich, sobald die Werkstatt bestätigt ist.</p>;
  const editor = <Schreibfeld {...props} key={key} draftKey={key} />;
  // (the right to write is the role in a workshop of the account; without an account the workshop is this browser's own)
  return konto && !isDemo ? <Suspense fallback={null}><Schreibrecht>{editor}</Schreibrecht></Suspense> : editor;
}

function Schreibfeld({ p, onAdded, draftKey: key }: Eingabe & { draftKey: string }) {
  const { text, change, blur, submit } = useProjektEntwurf(p.id, key);
  function add() {
    const state = useStore.getState();
    if (key !== aktuellerTagebuchSchluessel(p.id)) return;
    if (!state.projects.some(x => x.id === p.id && !x.archivedAt && !x.deletedAt)) return;
    submit(value => {
      const [title, ...lines] = value.split('\n');
      state.addHistory(p.id, 'notiz', title, lines.join('\n') || undefined, key);
      onAdded();
    });
  }
  if (p.archivedAt) return <p className="small">
    Für neue Einträge das Projekt wieder öffnen.{text ? ' Dein Entwurf bleibt auf diesem Gerät.' : ''}
  </p>;
  return <div className="tagebuch__eingabe">
    <textarea className="textarea" aria-label="Neuer Tagebucheintrag" rows={2}
      placeholder="Was ist dir heute aufgefallen?" value={text}
      onChange={event => change(event.target.value)} onBlur={blur}
      onKeyDown={event => {
        if (event.key !== 'Enter' || !(event.ctrlKey || event.metaKey) || event.nativeEvent.isComposing || event.repeat) return;
        event.preventDefault();
        add();
      }} />
    <div className="row">
      <span className="grow">Entwurf auf diesem Gerät · Eintrag für die Werkstatt</span>
      <button className="btn btn--sm" type="button" disabled={!text.trim()} onClick={add}>
        <IPlus width={14} height={14} aria-hidden /> Eintragen
      </button>
    </div>
  </div>;
}

export function Projekttagebuch({ p }: { p: Project }) {
  const items = useProjektverlauf(p);
  const [filter, setFilter] = useState<TagebuchFilter>('alle');
  const [query, setQuery] = useState('');
  const [limit, setLimit] = useState(SEITE);
  const filtered = useMemo(() => filtern(items, filter, query), [items, filter, query]);
  function select(next: TagebuchFilter) {
    setFilter(next);
    setLimit(SEITE);
  }
  if (p.deletedAt) return <p className="small">Das Projekt liegt im Papierkorb.</p>;
  return <section className="tagebuch" aria-label="Projekttagebuch" data-sofort>
    <NeuerEintrag p={p} onAdded={() => { select('alle'); setQuery(''); }} />
    <div className="tagebuch__kopf">
      <h3>Projektverlauf</h3>
      <span role="status">{mehr(filtered.length, 'Eintrag', 'Einträge')}</span>
    </div>
    {/* (data-lesen: this row only filters what is shown; in a sheet a reader keeps it, src/lib/lesen.ts) */}
    <div data-lesen="frei" style={{ display: 'contents' }}><Seg options={FILTER} value={filter} onChange={select} /></div>
    <input className="input" type="search" aria-label="Projektverlauf durchsuchen"
      placeholder="Verlauf durchsuchen …" value={query} onChange={e => { setQuery(e.target.value); setLimit(SEITE); }} />
    {!filtered.length && <p>{items.length ? 'Keine passenden Einträge.' : 'Noch kein Eintrag.'}</p>}
    <div className="tagebuch__verlauf">
      {filtered.slice(0, limit).map((h, i) => <Fragment key={h.key}>
        {(!i || fmtDate(filtered[i - 1].at) !== fmtDate(h.at)) &&
          <h4>{h.at ? fmtLongDate(new Date(h.at)) : 'Ohne Datum'}</h4>}
        <article data-art={h.type}>
          <i className="tagebuch-tropfen" />
          <div className="tagebuch__kopf">
            <span>{h.label}</span>
            {h.at && /[T ]\d\d:\d\d/.test(h.at) && <time dateTime={h.at}>{fmtTime(h.at)}</time>}
          </div>
          <b>{h.title}</b>
          {h.detail && <p>{h.detail}</p>}
        </article>
      </Fragment>)}
    </div>
    {limit < filtered.length && <button className="btn btn--sm" type="button" onClick={() => setLimit(n => n + SEITE)}>
      Weitere anzeigen ({filtered.length - limit})
    </button>}
  </section>;
}
