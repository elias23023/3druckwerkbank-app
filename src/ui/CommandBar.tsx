import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useStore } from '../store';
import type { Hit } from '../lib/search';
import { suchwerk } from './Lazy';
import { IArchive, IBolt, ICheck, IFlag, IGit, IHistory, IHome, IPlus, IPrinter, ISearch, ISparkle, ISpool, IWrench, IX } from './Icons';
import { leaveSheetForCommand } from '../lib/verlauf';
import { navigate, parseHash } from '../router';
import { useBambu } from '../lib/bambu';
import { laeufe } from '../lib/tagwerk';
import { gehtBogen } from './gehen';
import { fokusNach } from './fokusNach';
import { neuLaden } from './neuLaden';
import { standWeg } from '../lib/pwa';
import { suchansage, suchrest } from '../lib/suchansage';

const groupIcons: Record<string, typeof ISearch> = {
  Antwort: IBolt, Jetzt: IBolt, Zuletzt: IHistory, Neu: IPlus,
  Welten: IHome, Projekte: IFlag, Archiv: IArchive, Versionen: IGit, Aufgaben: ICheck,
  Drucke: IPrinter, Rollen: ISpool, Geräte: IPrinter, Werkzeuge: IWrench, Tagebuch: IHistory, Aktionen: ISparkle,
};

function ResultGroup({ name }: { name: string }) {
  const Icon = groupIcons[name] ?? ISearch;
  return <div className="cmd__group" aria-hidden><Icon width={15} height={15} />{name}</div>;
}

const searchHint = 'Suchen oder Befehl …';
const searchTitle = 'Projekte, Versionen, Aufgaben, Rollen, Geräte … oder ein Befehl wie „Gehe zu Wetter“';

/**
 * The field is in the first file and stands at once, so no letter gets lost; what finds and answers (src/lib/search.ts, about a tenth
 * of the script) comes as a late file, normally long before the first question. Until it is there the list says nothing but „Einen Moment“.
 */
function useSuchwerk() {
  const [werk, setWerk] = useState(suchwerk.jetzt); const [fehlt, setFehlt] = useState<'netz' | 'alt'>();   // ('alt': the app was renewed while this page stood open, its search file is gone)
  useEffect(() => {
    if (werk) return; let on = true; let timer = 0;
    const hole = () => { suchwerk.hole().then((m) => { if (on) setWerk(m); }, () => { if (!on) return; setFehlt((f) => f ?? 'netz'); timer = window.setTimeout(hole, 3000); void standWeg().then((weg) => { if (on && weg) setFehlt('alt'); }); }); };
    hole(); return () => { on = false; window.clearTimeout(timer); };
  }, [werk]);
  return { werk, fehlt };
}
const LEER = { hits: [] as Hit[], groups: [] as string[], mehr: 0 };

export function CommandBar({ mobile = false }: { mobile?: boolean }) {
  const s = useStore();
  const [q, setQ] = useState(''); const [sel, setSel] = useState(0);
  const { werk, fehlt } = useSuchwerk(); const eilig = useRef<string>(undefined);   // Enter pressed before the search was there: for which words
  const input = useRef<HTMLInputElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const close = () => s.setCommand(false);
  const undoOffered = !!s.ui.toast?.undo;
  const meldungen = useBambu().devices;
  const amWerk = laeufe({ prints: s.prints, devices: s.devices }, Date.now(), meldungen).map((l) => l.printId ?? '').join('|');   // (a word, so that the index is only built anew when a print begins or ends)
  const index = useMemo(() => werk?.buildIndex(s, h => navigate(parseHash(h)), Date.now(), new Set(amWerk.split('|')), parseHash(location.hash).projectId, mobile), [s.projects, s.tasks, s.spools, s.devices, s.prints, s.settings.theme, undoOffered, amWerk, mobile, werk]); // eslint-disable-line react-hooks/exhaustive-deps
  const recent = s.ui.recent; const favs = useMemo(() => new Set(s.projects.filter((p) => p.favorite).map((p) => p.id)), [s.projects]);
  // The list in the order of the screen (src/lib/search.ts `liste`): the arrow keys walk it as it stands.
  const { hits, groups, mehr } = useMemo(() => {
    if (!werk || !index) return LEER; const { aufgabeAus, fragen, liste } = werk;
    const treffer = liste(index, q, recent, favs), antwort = fragen(s, (h) => navigate(parseHash(h)), q, Date.now(), meldungen);   // (a question is answered in words, above everything that carries its words: src/lib/suchfragen.ts)
    const l = antwort.length ? { hits: [...antwort, ...treffer.hits.slice(0, 8)], groups: ['Antwort', ...treffer.groups.filter((g) => treffer.hits.slice(0, 8).some((h) => h.group === g))], mehr: treffer.mehr + Math.max(0, treffer.hits.length - 8) } : treffer;
    const frage = aufgabeAus(q);
    // what was typed can become a task at once: the last row, never in the way of a hit. Only where it reads like one: nothing
    // was found, or more than one word was typed (under every single word it was only noise).
    if (antwort.length || frage.length < 3 || (l.hits.length > 0 && !/\s/.test(q.trim()))) return l;
    const neu: Hit = { group: 'Neu', id: 'a-task-neu', title: `Aufgabe anlegen: „${frage}“`, subtitle: 'Auf Heute', keywords: '', action: () => { const n = useStore.getState().tasks.length; s.addTask({ title: frage.slice(0, 160), kind: 'allgemein' }); if (useStore.getState().tasks.length > n) s.toast('Aufgabe angelegt: auf Heute'); } };   // (a reader's guard holds the change and says so itself)
    return { hits: [...l.hits, neu], groups: [...l.groups, 'Neu'], mehr: l.mehr };
  }, [index, q, recent, favs, meldungen]); // eslint-disable-line react-hooks/exhaustive-deps
  const found = hits.some((h) => h.group !== 'Neu');
  const rest = suchrest(mehr);   // (the list was cut: said under it, on the phone as its last line)
  const listId = useId();
  // Nothing found: the row that makes a task of the words is not chosen by itself. Enter after a slip of the finger must not
  // write anything; the arrow down reaches it.
  const vor = found ? 0 : 1;
  const active = Math.min(sel - vor, hits.length - 1);
  const waehle = (i: number) => setSel(Math.max(-vor, Math.min(hits.length - 1, i)) + vor);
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
    if (!hit) { if (!werk) eilig.current = q; return; }
    close();
    if (!leaveSheetForCommand()) return;
    if (hit.group !== 'Jetzt' && hit.group !== 'Neu' && hit.group !== 'Antwort') s.touchRecent(hit.id);
    hit.action();
    if (hit.fokus) fokusNach(hit.fokus, hit.druecken);
  };
  useEffect(() => { if (!werk || eilig.current === undefined) return; const gleich = eilig.current === q; eilig.current = undefined; if (gleich && active >= 0) run(active); }, [werk]); // eslint-disable-line react-hooks/exhaustive-deps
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
            title={searchTitle} placeholder={mobile ? 'Werkstatt durchsuchen …' : searchHint}
            onKeyDown={e => {
              if (e.nativeEvent.isComposing) return;
              if (e.key === 'ArrowDown') { e.preventDefault(); waehle(active + 1); }
              if (e.key === 'ArrowUp') { e.preventDefault(); waehle(found ? Math.max(0, active - 1) : active - 1); }
              if (e.key === 'PageDown') { e.preventDefault(); waehle(active + 5); }
              if (e.key === 'PageUp') { e.preventDefault(); waehle(found ? Math.max(0, active - 5) : active - 5); }
              if (e.key === 'Enter') { e.preventDefault(); run(active); }
            }} />
          {mobile ? (
            <button type="button" ref={closeButton} className="btn btn--icon cmd__close" onClick={close} aria-label="Suche schließen">
              <IX aria-hidden />
            </button>
          ) : <kbd className="pill xs">Esc</kbd>}
        </div>
        <div className="cmd__list" id={listId} role="listbox" aria-label="Suchergebnisse">
          {!found ? <p className="muted small cmd__leer">{!werk ? (fehlt === 'alt' ? <>Die App wurde inzwischen erneuert. <button type="button" className="link" onClick={() => void neuLaden(true)}>Neu laden</button></> : fehlt ? 'Die Suche konnte nicht geladen werden. Besteht eine Verbindung?' : 'Einen Moment …') : q.trim() ? 'Nichts gefunden. Probiere ein anderes Stichwort.' : 'Tippe, um die Werkstatt zu durchsuchen.'}</p> : null}
          {groups.map((g) => (
            <div key={g} role="group" aria-label={g}>
              <ResultGroup name={g} />
              {hits.map((h, i) => h.group === g ? (
                <div key={h.id} id={`${listId}-${i}`} role="option" aria-selected={i === active}
                  className={`cmd__item${i === active ? ' on' : ''}`}
                  onPointerMove={event => {
                    // Opening or scrolling the list under a resting pointer must not override arrow keys.
                    if (event.pointerType !== 'touch' && (event.movementX || event.movementY) && i !== active) waehle(i);
                  }}
                  onClick={() => run(i)}>
                  <span className="grow ellipsis">{h.title}</span>
                  {h.subtitle ? <small className="ellipsis cmd__neben">{h.subtitle}</small> : null}
                  {h.taste && !mobile ? <kbd className="cmd__taste" aria-label={`Taste ${h.taste}`}>{h.taste}</kbd> : null}
                </div>
              ) : null)}
            </div>
          ))}
          {mobile && rest ? <p className="muted small cmd__rest" aria-hidden>{rest}</p> : null}
        </div>
        {/* what a screen reader hears while typing: the place always stands, only its words change (as `Ansage` in Toast.tsx) */}
        <span className="m-nur-sr" role="status">{suchansage({ bereit: !!werk, q, treffer: hits.filter((h) => h.group !== 'Neu').length, mehr })}</span>
        {mobile ? null : (
          <div className="cmd__fuss" aria-hidden>
            <span><kbd>↑</kbd><kbd>↓</kbd> wählen</span><span><kbd>Enter</kbd> öffnen</span><span><kbd>Esc</kbd> schließen</span>
            {rest ? <span className="cmd__mehr">{rest}</span> : null}
          </div>
        )}
      </div>
    </div>
  );
}
