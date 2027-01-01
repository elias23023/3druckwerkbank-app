import { useEffect, useMemo, useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { fmtGrams, fmtNum, mehr } from '../lib/format';
import { yearbook, type Chapter } from '../lib/jahrbuch';
import { navigate } from '../router';
import { ASSET_VERSION, islandSrc } from '../scene/Island';
import { useStore, activeProjects } from '../store';
import { Panel, Seg, Stat } from './Glass';
import { Werkbild } from './Werkschau';
import { IArrowR, ICal, IChevL, IChevR, IStar } from './Icons';
import { Jahresbild } from './Jahresbild';
import { Sheet } from './Sheet';
import { druckStunden } from '../lib/buchung';
import { buchJahr, gegenVorjahr, hatBild, jahreszahlen, jahrInKuerze, neuesJahr, werkeDesJahres } from '../lib/jahresbild';
import { naechstes } from '../lib/werkschau';
import { useNow } from '../lib/time';

const BILD_GESEHEN = '3druckwerkbank:jahresbild';
const date = new Intl.DateTimeFormat('de-AT', { day: 'numeric', month: 'long' });
const month = new Intl.DateTimeFormat('de-AT', { month: 'long' });
const names = Array.from({ length: 12 }, (_, i) => month.format(new Date(2026, i, 1)));

function Statistics({ book, vor }: { book: Chapter; /** the year before, for the pale bars beside the ones of this year */ vor?: Chapter }) {
  const satz = gegenVorjahr(book, vor, new Date(), fmtNum), damals = satz ? vor!.months : undefined;
  const maximum = Math.max(...book.months, ...(damals ?? [])), hoch = (n: number) => (n ? Math.max(4, n / maximum * 96) : 1);
  const byMonth = book.months.flatMap((count, index) => count ? [`${names[index]} ${count}`] : []);
  const unknown = book.prints - book.successes - book.failures - book.rework;
  return (
    <div className="jahrbuch__statistik">
      <div className={book.milestones ? 'grid2' : 'grid3'}>
        <Stat value={fmtNum(book.started)} label="Projekte begonnen" />
        <Stat value={fmtNum(book.archived)} label="Projekte fertig" />
        {book.milestones ? <Stat value={fmtNum(book.milestones)} label="Meilensteine mit Datum" /> : null}
        <Stat value={book.weighed ? fmtGrams(book.grams) : '–'} label="Filament erfasst" />
      </div>
      {maximum > 0 ? <>
        {/* the ONE print count of the Archiv (Runde 3d): every print of the workshop that ended in this year, whatever its project.
            The sums of the reports went: a report counts a project's whole life, so its prints fell into the wrong year. */}
        <b>{mehr(book.prints, 'Druck', 'Drucke')} in {book.year} beendet <span className="muted jahrbuch__was">· ganze Werkstatt, auch laufende Projekte</span></b>
        {satz ? <p className="jahrbuch__vergleich">{satz}</p> : null}
        <div className="jahrbuch__monate" data-paar={damals ? '' : undefined} role="img" aria-label={`Drucke je Monat · ${byMonth.join(', ')}${damals ? `. ${vor!.year}: ${damals.flatMap((n, i) => (n ? [`${names[i]} ${n}`] : [])).join(', ')}` : ''}`}>
          {book.months.map((count, i) => (
            <div key={i} title={`${names[i]} · ${mehr(count, 'Druck', 'Drucke')}${damals ? `, ${vor!.year}: ${fmtNum(damals[i])}` : ''}`}>
              {damals ? <span className="jahrbuch__paar"><i className="jahrbuch__damals" style={{ height: hoch(damals[i]) }} /><i style={{ height: hoch(count) }} /></span> : <i style={{ height: hoch(count) }} />}
              <span>{names[i][0]}</span>
            </div>
          ))}
        </div>
        {damals ? <span className="jahrbuch__farben" aria-hidden><i className="jahrbuch__damals" /> {vor!.year} <i /> {book.year}</span> : null}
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

/** The picture of a year as a small card: the evening over the clouds, the number of the year, up to three of its pieces. Never the
 *  canvas itself (2160 x 2700), only its likeness; an ornament, the button around it says where it leads. */
function Jahreskarte({ book }: { book: Chapter }) {
  const projects = useStore(s => s.projects);
  const werke = useMemo(() => werkeDesJahres(projects, book.year).werke.slice(-3), [projects, book]);
  return <span className="jahreskarte" aria-hidden style={{ backgroundImage: `linear-gradient(#22305ae6, #22305a00 62%), url("/img/landschaft-wolken-winter-abend-1280.webp?v=${ASSET_VERSION}")` }}>
    <b>{book.year}</b>
    <span className="jahreskarte__werke" data-n={werke.length}>{werke.map(p => <img key={p.id} src={islandSrc(p.island.libraryId, 256)} alt="" loading="lazy" />)}</span>
  </span>;
}

/**
 * The year in the Archiv: a few numbers and the way into the book. `mobil`: as a card of the phone. Which year it speaks of:
 * buchJahr (src/lib/jahresbild.ts). While the year that just ended is the main one, the new year stands below it as a beginning:
 * the project that is closest to being its first piece. An empty workshop has no year yet: nothing stands here.
 */
export function Jahresfeld({ mobil }: { mobil?: boolean }) {
  const openSheet = useStore(s => s.openSheet), projects = useStore(s => s.projects);
  const now = useNow('minute');
  const books = useBuecher(), { haupt: book, neu, alt } = buchJahr(books, now);
  const jahr = now.getFullYear(), beginn = !!book && book.year < jahr;
  const erstes = useMemo(() => (beginn && !neu?.archived ? naechstes(activeProjects(projects).filter(p => !p.isTemplate)) : undefined), [beginn, neu, projects]);
  if (!book) return null;
  const auf = (year: number) => openSheet({ kind: 'jahrbuch', year });
  const bild = hatBild(book), wort = bild ? 'Jahrbuch und Jahresbild' : 'Jahrbuch';
  // the one quiet line about the other year
  const leise = neu ? <button type="button" className="link jahresfeld__leise" onClick={() => auf(neu.year)}>{neuesJahr(neu, fmtNum)}</button>
    : alt ? <button type="button" className="link jahresfeld__leise" onClick={() => auf(alt.year)}>Dein Jahr {alt.year} ansehen</button> : null;
  const inhalt = beginn ? <>
    <button type="button" className="item item--click jahresfeld__zeile" onClick={() => auf(book.year)}>
      {bild ? <Jahreskarte book={book} /> : null}
      <span className="werk__text"><b className="jahresfeld__satz">{jahrInKuerze(book, fmtNum)}</b><span className="werk__weiter">{wort} <IArrowR width={13} height={13} /></span></span>
    </button>
    {erstes ? <button type="button" className="item item--click jahresfeld__zeile" onClick={() => navigate({ world: 'projekte', projectId: erstes.id })}>
      <Werkbild p={erstes} />
      <span className="werk__text"><span className="werk__wann">{jahr} beginnt mit</span><b className="werk__name">{erstes.name}</b>
        <span className="jahresfeld__weit"><span className="werk__weit" aria-hidden><i style={{ width: `${Math.max(3, Math.min(100, erstes.progress))}%` }} /></span>{erstes.progress} %</span></span>
    </button> : null}
  </> : <>
    <div className="jahresfeld__zahlen">{jahreszahlen(book, fmtNum).map(z => <span key={z.wort}><b>{z.wert}</b><small>{z.wort}</small></span>)}</div>
    <button type="button" className="btn jahresfeld__auf" onClick={() => auf(book.year)}>{wort} <IArrowR width={14} height={14} /></button>
  </>;
  return mobil ? <section className="glass m-card"><h3><ICal /><span className="m-kopf__titel">Dein Jahr {book.year}</span></h3><div className="jahresfeld">{inhalt}{leise}</div></section>
    : <Panel title={`Dein Jahr ${book.year}`} icon={<ICal />} className="jahresfeld-panel" delay={90} right={leise ?? undefined}><div className="jahresfeld">{inhalt}</div></Panel>;
}

/** The book of the years (sheet `jahrbuch`): the picture to keep, the moments one by one, the numbers. No persistent state. */
export function JahrbuchSheet({ jahr, seite = 'bild' }: { jahr?: number; seite?: 'bild' | 'momente' | 'statistik' }) {
  const close = useStore(s => s.closeSheet);
  const books = useBuecher();
  const [year, setYear] = useState(jahr);
  const [wahl, setView] = useState<'bild' | 'momente' | 'statistik'>(seite);
  const book = books.find(b => b.year === year) ?? buchJahr(books, new Date()).haupt;
  const bild = !!book && hatBild(book), view = wahl === 'bild' && !bild ? 'momente' : wahl;   // (a year without a piece has no picture yet)
  // the book of this year was open on this device: the sentence of the start page stops announcing it (src/ui/Startsatz.tsx).
  // Whatever page is open: a year without a picture could not be put away otherwise.
  const gesehen = book?.year;
  useEffect(() => { if (gesehen === undefined) return; try { if (!(Number(localStorage.getItem(BILD_GESEHEN)) >= gesehen)) localStorage.setItem(BILD_GESEHEN, String(gesehen)); } catch { /* a browser without storage: it says it again */ } }, [gesehen]);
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
        {view === 'bild' ? <Jahresbild book={book} /> : view === 'momente' ? <Memories key={book.year} book={book} /> : <Statistics book={book} vor={books.find(b => b.year === book.year - 1)} />}
      </div>}
    </Sheet>
  );
}
