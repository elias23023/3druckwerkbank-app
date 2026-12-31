import { useMemo, useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { fmtGrams, fmtNum, mehr } from '../lib/format';
import { yearbook, type Chapter } from '../lib/jahrbuch';
import { navigate } from '../router';
import { islandSrc } from '../scene/Island';
import { useStore } from '../store';
import { Panel, Seg, Stat } from './Glass';
import { IArrowR, ICal, IChevL, IChevR, IStar } from './Icons';
import { Jahresbild } from './Jahresbild';
import { Sheet } from './Sheet';
import { druckStunden } from '../lib/buchung';
import { jahreszahlen, zeigbar } from '../lib/jahresbild';

const date = new Intl.DateTimeFormat('de-AT', { day: 'numeric', month: 'long' });
const month = new Intl.DateTimeFormat('de-AT', { month: 'long' });
const names = Array.from({ length: 12 }, (_, i) => month.format(new Date(2026, i, 1)));

function Statistics({ book }: { book: Chapter }) {
  const maximum = Math.max(...book.months);
  const byMonth = book.months.flatMap((count, index) => count ? [`${names[index]} ${count}`] : []);
  const unknown = book.prints - book.successes - book.failures - book.rework;
  return (
    <div className="jahrbuch__statistik">
      <div className="grid2">
        <Stat value={fmtNum(book.started)} label="Projekte begonnen" />
        <Stat value={fmtNum(book.archived)} label="Projekte abgeschlossen" />
        <Stat value={fmtNum(book.milestones)} label="Meilensteine mit Datum" />
        <Stat value={book.weighed ? fmtGrams(book.grams) : '–'} label="Filament erfasst" />
      </div>
      {maximum > 0 ? <>
        {/* the ONE print count of the Archiv (Runde 3d): every print of the workshop that ended in this year, whatever its project.
            The sums of the reports went: a report counts a project's whole life, so its prints fell into the wrong year. */}
        <b>{mehr(book.prints, 'Druck', 'Drucke')} in {book.year} beendet <span className="muted jahrbuch__was">· ganze Werkstatt, auch laufende Projekte</span></b>
        <div className="jahrbuch__monate" role="img" aria-label={`Drucke je Monat · ${byMonth.join(', ')}`}>
          {book.months.map((count, i) => (
            <div key={i} title={`${names[i]} · ${mehr(count, 'Druck', 'Drucke')}`}>
              <i style={{ height: count ? Math.max(4, count / maximum * 32) : 1 }} />
              <span>{names[i][0]}</span>
            </div>
          ))}
        </div>
        <p>{[
          `${fmtNum(book.successes)} gelungen`,
          book.rework ? `${fmtNum(book.rework)} mit Nacharbeit` : '',
          book.failures ? mehr(book.failures, 'Fehldruck', 'Fehldrucke') : '',
          unknown ? `${fmtNum(unknown)} ohne Ergebnis` : '',
        ].filter(Boolean).join(' · ')}</p>
        {book.weighed !== book.prints && <p className="muted">Materialverbrauch für {book.weighed} von {book.prints} erfasst.</p>}
      </> : <p className="muted">Für dieses Jahr gibt es noch keine datierten Druckergebnisse.</p>}
    </div>
  );
}

function Memories({ book }: { book: Chapter }) {
  const openSheet = useStore(s => s.openSheet);
  const [page, setPage] = useState(0);
  const count = book.moments.length;
  if (!count) return <p>Hier erscheinen deine Projekte, Erlebnisse und gelungenen Drucke aus {book.year}.</p>;
  const index = Math.min(page, count - 1);
  const { at, project, report, print, title, text } = book.moments[index];
  const image = project?.island.kind === 'eigenes' && project.island.photoDataUrl;
  const next = (step: number) => setPage((index + step + count) % count);
  // (Runde 3) a long year is not walked one memory at a time: the months that have memories, each a jump to its newest one
  const months = book.moments.reduce<{ m: number; first: number; n: number }[]>((list, moment, i) => { const m = new Date(moment.at).getMonth(); const last = list[list.length - 1]; if (last && last.m === m) last.n++; else list.push({ m, first: i, n: 1 }); return list; }, []);
  const here = new Date(at).getMonth();
  return <>
    <div className="jahrbuch__seite" aria-live="polite" aria-atomic="true">
      <img alt="" src={image || islandSrc(project?.island.libraryId ?? 'druck', 256)} className={image ? 'jahrbuch__foto' : ''} />
      <div className="jahrbuch__inhalt">
        <time dateTime={new Date(at).toISOString()}>{date.format(at)}</time>
        <b>{project?.favorite && <IStar width={14} height={14} aria-label="Favorit" />} {project?.name || print?.name}</b>
        <span>{title}</span>
      </div>
      {project && <p>{text}</p>}
    </div>
    <div className="jahrbuch__aktionen">
      {count > 1 && <button type="button" className="btn btn--icon" aria-label="Vorige Erinnerung" onClick={() => next(-1)}><IChevL /></button>}
      {project ? <button type="button" className="btn btn--sm" onClick={() => navigate({ world: 'projekte', projectId: project.id })}>Zum Projekt</button>
        : print && <button type="button" className="btn btn--sm" onClick={() => openSheet({ kind: 'druck', printId: print.id })}>Zum Druck</button>}
      {report && <button type="button" className="btn btn--sm" onClick={() => openSheet({ kind: 'bericht', reportId: report.id })}>Bericht</button>}
      {count > 1 && <button type="button" className="btn btn--icon" aria-label="Nächste Erinnerung" onClick={() => next(1)}><IChevR /></button>}
    </div>
    {count > 1 && <span className="jahrbuch__nummer muted">Erinnerung {index + 1} von {count}
      {count > 6 && months.length > 1 ? <select className="select jahrbuch__monat" aria-label="Zu einem Monat springen" value={here} onChange={event => setPage(months.find(x => x.m === Number(event.target.value))?.first ?? 0)}>
        {months.map(x => <option key={x.m} value={x.m}>{names[x.m]} · {x.n}</option>)}
      </select> : null}</span>}
  </>;
}

export function useBuecher() {
  const source = useStore(useShallow(s => ({ projects: s.projects, reports: s.reports, prints: s.prints })));
  return useMemo(() => yearbook({ ...source, stunden: druckStunden }, new Date()), [source]);
}

/**
 * The page of the current year in the Archiv: a few numbers and the way into the book. `mobil`: as a card of the phone.
 * An empty workshop has no year yet: nothing stands here.
 */
export function Jahresfeld({ mobil }: { mobil?: boolean }) {
  const openSheet = useStore(s => s.openSheet);
  const books = useBuecher(), book = books.find(zeigbar) ?? books[0];   // (a milestone on 1 January does not take the numbers of the old year away)
  if (!book) return null;
  const inhalt = <>
    <div className="jahresfeld__zahlen">{jahreszahlen(book, fmtNum).map(z => <span key={z.wort}><b>{z.wert}</b><small>{z.wort}</small></span>)}</div>
    <button type="button" className="btn jahresfeld__auf" onClick={() => openSheet({ kind: 'jahrbuch', year: book.year })}>Jahrbuch und Jahresbild <IArrowR width={14} height={14} /></button>
  </>;
  return mobil ? <section className="glass m-card"><h3><ICal /><span className="m-kopf__titel">Dein Jahr {book.year}</span></h3><div className="jahresfeld">{inhalt}</div></section> : <Panel title={`Dein Jahr ${book.year}`} icon={<ICal />} className="jahresfeld-panel" delay={90}><div className="jahresfeld">{inhalt}</div></Panel>;
}

/** The book of the years (sheet `jahrbuch`): the picture to keep, the moments one by one, the numbers. No persistent state. */
export function JahrbuchSheet({ jahr }: { jahr?: number }) {
  const close = useStore(s => s.closeSheet);
  const books = useBuecher();
  const [year, setYear] = useState(jahr);
  const [wahl, setView] = useState<'bild' | 'momente' | 'statistik'>('bild');
  const book = books.find(b => b.year === year) ?? books.find(zeigbar) ?? books[0];
  const bild = !!book && zeigbar(book), view = wahl === 'bild' && !bild ? 'momente' : wahl;   // (a year with nothing but a milestone has no picture yet)
  return (
    <Sheet title="Jahrbuch" icon={<ICal />} onClose={close} sofort>
      {!book ? <div className="jahrbuch jahrbuch--leer">
        <img alt="" src={islandSrc('archiv', 256)} />
        <p>Dein Jahrbuch beginnt mit dem ersten Projekt oder einem abgeschlossenen Druck. Erinnerungen und Meilensteine kommen von selbst dazu.</p>
      </div> : <div className="jahrbuch">
        <div className="jahrbuch__kopf">
          {books.length > 1 ?
            <select className="select" aria-label="Jahr im Werkstattjahrbuch" value={book.year} onChange={event => setYear(Number(event.target.value))}>
              {books.map(b => <option key={b.year} value={b.year}>{b.year}</option>)}
            </select> : <strong>{book.year}</strong>}
          <Seg value={view} onChange={setView} options={[...(bild ? [{ v: 'bild' as const, l: 'Jahresbild' }] : []), { v: 'momente', l: 'Momente' }, { v: 'statistik', l: 'Statistik' }]} />
        </div>
        {view === 'bild' ? <Jahresbild book={book} /> : view === 'momente' ? <Memories key={book.year} book={book} /> : <Statistics book={book} />}
      </div>}
    </Sheet>
  );
}
