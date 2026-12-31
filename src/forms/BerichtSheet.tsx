import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useStore, archivedProjects } from '../store';
import { Sheet } from '../ui/Sheet';
import { Projektweg } from '../ui/Projektweg';
import { fmtNum } from '../lib/format';
import { bilder, blaettern, fertigAm, seiten, vierZahlen } from '../lib/album';
import { archiveReports } from '../lib/jahrbuch';
import { alsReihe, lehren } from '../lib/werkschau';
import { seasonOf } from '../lib/season';
import { ASSET_VERSION, islandNightSrc, islandSrc } from '../scene/Island';
import { landscapeKey } from '../scene/looks';
import { navigate } from '../router';
import { IArchive, IChevL, IChevR } from '../ui/Icons';

/** The sky a piece hovers in: the sea of clouds of the season it was finished in, by night in the dark tone. The small file, 20 to 30 kB. */
function Himmelsgrund({ am, dunkel }: { am?: string; dunkel: boolean }) {
  const d = new Date(am ?? ''), f = (e: string) => `/img/landschaft-${landscapeKey(dunkel ? 'nacht' : 'mittag', seasonOf(Number.isFinite(d.getTime()) ? d : new Date()))}-1280.${e}?v=${ASSET_VERSION}`;
  return <picture className="album__himmel"><source type="image/avif" srcSet={f('avif')} /><img src={f('webp')} alt="" /></picture>;
}

/**
 * The report of a finished project: a page of an album (Runde 5). The piece large over the clouds, its name, how it turned out in
 * one sentence, at most four numbers, what was learned as notes by hand, the way it took. The arrows on the picture, the arrow keys
 * and a stroke of the finger turn to the piece before and after; the shelf behind walks along (src/ui/Werkschau.tsx).
 * Rules: src/lib/album.ts. Sizes: src/styles/runde/archiv.css, block "Album".
 */
export function BerichtSheet({ reportId }: { reportId: string }) {
  const s = useStore();
  const r = s.reports.find((x) => x.id === reportId), p = s.projects.find((x) => x.id === r?.projectId);
  const album = useMemo(() => { const reihe = alsReihe(archivedProjects(s.projects)); return seiten(reihe, archiveReports({ projects: reihe, reports: s.reports })); }, [s.projects, s.reports]);
  const b = blaettern(album, reportId);
  const seite = useRef<HTMLDivElement>(null);
  const [bild, setBild] = useState<{ von: string; id: string }>();   // the picture chosen on this page
  const auf = (z?: { reportId: string }) => { if (z) s.openSheet({ kind: 'bericht', reportId: z.reportId }); };
  const wege = useRef({ auf, b }); wege.current = { auf, b };
  // a turned page begins at its top
  useEffect(() => { const body = seite.current?.closest('.sheet__body'); if (body) body.scrollTop = 0; }, [reportId]);
  // at the last piece the arrow that was pressed is locked: the other one takes the focus, the keys go on working
  useLayoutEffect(() => { const a = document.activeElement; if (a instanceof HTMLButtonElement && a.disabled && a.matches('.album__pfeil')) seite.current?.querySelector<HTMLElement>('.album__pfeil:not(:disabled)')?.focus(); }, [reportId]);
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || (e.target as HTMLElement | null)?.closest?.('.cmd, input, textarea, select')) return;
      const z = e.key === 'ArrowLeft' ? wege.current.b.frueher : e.key === 'ArrowRight' ? wege.current.b.spaeter : undefined;
      if (z) { e.preventDefault(); wege.current.auf(z); }
    };
    window.addEventListener('keydown', on); return () => window.removeEventListener('keydown', on);
  }, []);
  const strich = useRef<{ x: number; y: number }>(undefined);
  if (!r) return null;

  const dunkel = document.documentElement.dataset.waTon !== 'klar';
  const fotos = p ? bilder(p) : [], insel = (dunkel ? islandNightSrc : islandSrc)(p?.island.libraryId ?? 'druck', 1254);
  // the pictures of the page: the photos, and the island as the last one
  const wahl = [...fotos.map((f) => ({ ...f, foto: true })), { id: 'welt', src: insel, name: 'Insel', foto: false }];
  const gross = (bild?.von === reportId ? wahl.find((w) => w.id === bild.id) : undefined) ?? wahl[0];
  const gelernt = p ? lehren(p, r) : r.lessons, zahlen = vierZahlen(r, fmtNum);
  const weg = p && (p.milestones.length > 0 || !p.archivedAt);
  return (
    <Sheet title={b.nr ? `Fertiges Stück ${b.nr} von ${b.von}` : 'Bericht'} icon={<IArchive />} onClose={s.closeSheet} sofort
      foot={<>
        {p ? <button className="btn btn--primary" onClick={() => { const nid = s.projectFromTemplate(r.projectId); if (!nid) return; s.closeSheet(); navigate({ world: 'projekte', projectId: nid }); }} title="Legt ein neues Projekt mit den Meilensteinen, Tags und Notizen dieses Projekts an">Noch einmal bauen</button> : null}
        {p ? <button className="btn" data-lesen="frei" onClick={() => { s.closeSheet(); navigate({ world: 'projekte', projectId: p.id }); }}>Projekt ansehen</button> : null}
        {p?.archivedAt ? <button className="btn btn--ghost album__oeffnen" title="Das Projekt läuft wieder: Station und Fortschritt wie vor dem Abschluss" onClick={() => { s.reopenProject(p.id); s.closeSheet(); navigate({ world: 'projekte', projectId: p.id }); }}>Wieder öffnen</button> : null}
      </>}>
      <div className="album" ref={seite}>
        <div className="album__bild" data-foto={gross.foto || undefined}
          onTouchStart={(e) => { const t = e.touches[0]; strich.current = e.touches.length === 1 ? { x: t.clientX, y: t.clientY } : undefined; }}
          onTouchEnd={(e) => { const a = strich.current, t = e.changedTouches[0]; strich.current = undefined; if (!a || Math.abs(t.clientX - a.x) < 48 || Math.abs(t.clientX - a.x) < 1.6 * Math.abs(t.clientY - a.y)) return; auf(t.clientX > a.x ? b.frueher : b.spaeter); }}>
          {gross.foto ? null : <Himmelsgrund am={p?.archivedAt ?? r.completedAt} dunkel={dunkel} />}
          <img key={gross.src} className="album__stueck" src={gross.src} alt={gross.foto ? gross.name : ''} draggable={false} />
          {b.von > 1 && b.nr ? <>
            <button type="button" className="btn btn--icon album__pfeil album__pfeil--links" data-lesen="frei" aria-label="Früheres Stück" disabled={!b.frueher} onClick={() => auf(b.frueher)}><IChevL /></button>
            <button type="button" className="btn btn--icon album__pfeil album__pfeil--rechts" data-lesen="frei" aria-label="Späteres Stück" disabled={!b.spaeter} onClick={() => auf(b.spaeter)}><IChevR /></button>
          </> : null}
        </div>
        {wahl.length > 1 ? <div className="album__kleine" role="group" aria-label="Bilder">
          {wahl.map((w) => <button key={w.id} type="button" className={`album__klein${w.foto ? '' : ' album__klein--insel'}`} data-lesen="frei" aria-pressed={w === gross} aria-label={w.name} title={w.name} onClick={() => setBild({ von: reportId, id: w.id })}><img src={w.foto ? w.src : islandSrc(p?.island.libraryId ?? 'druck', 256)} alt="" loading="lazy" /></button>)}
        </div> : null}
        <div className="album__kopf" aria-live="polite">
          <h3 className="album__name">{p?.name ?? 'Projekt ohne Eintrag'}</h3>
          <p className="album__wann">{fertigAm(p?.archivedAt ?? r.completedAt, new Date())}{p ? ` · ${p.type.split(' / ')[0]}` : ''}</p>
        </div>
        {r.result ? <p className="album__satz">{r.result}</p> : null}
        {zahlen.length ? <div className="album__zahlen">{zahlen.map((z) => <span key={z.wort}><b>{z.wert}</b><small>{z.wort}{z.klein ? <i>{z.klein}</i> : null}</small></span>)}</div> : null}
        {gelernt.length ? <section className="album__gelernt" aria-label="Gelernt"><h4>Gelernt</h4><ul>{gelernt.slice(0, 6).map((l) => <li key={l}>{l}</li>)}</ul></section> : null}
        {weg ? <section className="album__weg" aria-label="Der Weg dorthin"><h4>Der Weg dorthin</h4><Projektweg p={p} platz={5} /></section> : null}
      </div>
    </Sheet>
  );
}
