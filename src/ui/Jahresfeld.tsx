// The year in the Archiv and on „Mehr“ of the phone: a field, not a sheet. It stands in its own file so that the world Archiv and
// the phone shell do not bring the year book's sheet, its picture and the sheet frame along (src/ui/Jahrbuch.tsx imports from
// here, never the other way round: scripts/erstes-bild-test.mjs).
import { useId, useMemo } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { druckStunden } from '../lib/buchung';
import { fmtNum } from '../lib/format';
import { yearbook, type Chapter } from '../lib/jahrbuch';
import { buchJahr, hatBild, jahreszahlen, jahrInKuerze, neuesJahr, werkeDesJahres } from '../lib/jahresbild';
import { useNow } from '../lib/time';
import { naechstes } from '../lib/werkschau';
import { navigate } from '../router';
import { ASSET_VERSION, islandSrc } from '../scene/Island';
import { useStore, activeProjects } from '../store';
import { Panel } from './Glass';
import { IArrowR, ICal } from './Icons';
import { Werkbild } from './Werkschau';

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
  const openSheet = useStore(s => s.openSheet), projects = useStore(s => s.projects), kopf = useId();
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
  // (the card of the phone: a named region with a heading of level 2, like a panel of the desktop; the name is the title alone)
  return mobil ? <section className="glass m-card" aria-labelledby={kopf}><h3 aria-level={2}><ICal /><span className="m-kopf__titel" id={kopf}>Dein Jahr {book.year}</span></h3><div className="jahresfeld">{inhalt}{leise}</div></section>
    : <Panel title={`Dein Jahr ${book.year}`} icon={<ICal />} className="jahresfeld-panel" delay={90} right={leise ?? undefined}><div className="jahresfeld">{inhalt}</div></Panel>;
}
