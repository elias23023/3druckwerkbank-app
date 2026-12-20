import { useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useStore } from '../store';
import { buildIndex, score } from '../lib/search';
import { IArchive, ICheck, IFlag, IGit, IHistory, IHome, IPrinter, ISearch, ISparkle, ISpool, IWrench, IX } from './Icons';
import { leaveSheetForCommand } from '../lib/verlauf';
import { navigate, parseHash } from '../router';
import { gehtBogen } from './gehen';

const groupIcons: Record<string, typeof ISearch> = {
  Welten: IHome, Projekte: IFlag, Archiv: IArchive, Versionen: IGit, Aufgaben: ICheck,
  Drucke: IPrinter, Rollen: ISpool, Geräte: IPrinter, Werkzeuge: IWrench, Historie: IHistory, Aktionen: ISparkle,
};

function ResultGroup({ name }: { name: string }) {
  const Icon = groupIcons[name] ?? ISearch;
  return <div className="cmd__group" aria-hidden><Icon width={15} height={15} />{name}</div>;
}

const searchHint = 'Projekte, Versionen, Aufgaben, Rollen, Geräte … oder „Gehe zu Wetter“';

export function CommandBar({ mobile = false }: { mobile?: boolean }) {
  const s = useStore();
  const [q, setQ] = useState(''); const [sel, setSel] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const close = () => s.setCommand(false);
  const index = useMemo(() => buildIndex(s, h => navigate(parseHash(h))), [s.projects, s.tasks, s.spools, s.devices, s.prints]); // eslint-disable-line react-hooks/exhaustive-deps
  const recent = s.ui.recent; const favs = useMemo(() => new Set(s.projects.filter((p) => p.favorite).map((p) => p.id)), [s.projects]);
  const ranked = useMemo(() => index.map((h) => ({ h, sc: score(h, q) * (1 + (recent.includes(h.id) ? 0.5 : 0) + (favs.has(h.id) ? 0.3 : 0)) })).filter((x) => x.sc > 0).sort((a, b) => b.sc - a.sc).slice(0, q ? 14 : 10).map((x) => x.h), [index, q, recent, favs]);
  // Keep the keyboard in visual order, including results of the same group with different scores.
  const groups = [...new Set(ranked.map(hit => hit.group))];
  const hits = groups.flatMap(group => ranked.filter(hit => hit.group === group));
  const listId = useId();
  const active = Math.min(sel, hits.length - 1);
  const optionId = active >= 0 ? `${listId}-${active}` : undefined;
  useLayoutEffect(() => {
    const opener = document.activeElement;
    input.current?.focus();
    return () => { if (opener instanceof HTMLElement && opener.isConnected) opener.focus({ preventScroll: true }); };
  }, []);
  useLayoutEffect(() => {
    if (optionId) document.getElementById(optionId)?.scrollIntoView({ block: 'nearest' });
  }, [optionId, q]);
  const run = (i: number) => {
    const hit = hits[i];
    if (!hit) return;
    close();
    if (!leaveSheetForCommand()) return;
    s.touchRecent(hit.id);
    hit.action();
  };
  return (
    <div className="cmd-back" ref={gehtBogen} onClick={close}>
      <div className="glass glass--strong cmd" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-label="Suche">
        <div className="cmd__input" onKeyDown={e => {
          if (e.nativeEvent.isComposing) return;
          if (e.key === 'Escape') { e.stopPropagation(); close(); }
          if (e.key === 'Tab') {
            e.preventDefault();
            const next = mobile && e.target === input.current ? closeButton : input;
            next.current?.focus();
          }
        }}>
          <ISearch />
          <input ref={input} value={q} role="combobox" aria-label="Werkstatt durchsuchen" aria-expanded="true"
            aria-autocomplete="list" aria-controls={listId} aria-activedescendant={optionId}
            onChange={e => { setQ(e.target.value); setSel(0); }}
            title={searchHint} placeholder={mobile ? 'Werkstatt durchsuchen …' : searchHint}
            onKeyDown={e => {
              if (e.nativeEvent.isComposing) return;
              if (e.key === 'ArrowDown') { e.preventDefault(); if (hits.length) setSel(Math.min(hits.length - 1, active + 1)); }
              if (e.key === 'ArrowUp') { e.preventDefault(); setSel(Math.max(0, active - 1)); }
              if (e.key === 'Enter') { e.preventDefault(); run(active); }
            }} />
          {mobile ? (
            <button type="button" ref={closeButton} className="btn btn--icon cmd__close" onClick={close} aria-label="Suche schließen">
              <IX aria-hidden />
            </button>
          ) : <kbd className="pill xs">Esc</kbd>}
        </div>
        <div className="cmd__list" id={listId} role="listbox" aria-label="Suchergebnisse">
          {hits.length === 0 ? <p className="muted small" style={{ padding: 10 }}>Nichts gefunden. Probiere ein anderes Stichwort.</p> : groups.map((g) => (
            <div key={g} role="group" aria-label={g}>
              <ResultGroup name={g} />
              {hits.map((h, i) => h.group === g ? (
                <div key={h.id} id={`${listId}-${i}`} role="option" aria-selected={i === active}
                  className={`cmd__item${i === active ? ' on' : ''}`}
                  onPointerMove={event => {
                    // Opening or scrolling the list under a resting pointer must not override arrow keys.
                    if (event.pointerType !== 'touch' && (event.movementX || event.movementY) && i !== active) setSel(i);
                  }}
                  onClick={() => run(i)}>
                  <span className="grow ellipsis">{h.title}</span>
                  {h.subtitle ? <small className="ellipsis" style={{ maxWidth: '45%' }}>{h.subtitle}</small> : null}
                </div>
              ) : null)}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
