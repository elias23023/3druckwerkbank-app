import { Projektaufgabe } from '../ui/Projektaufgabe';
import { endMarke } from '../lib/projektreihe';
import { tagesAufgaben } from '../lib/heuteplan';
import type { CSSProperties } from 'react';
import { useStore, STAGE_COLOR } from '../store';
import { useShallow } from 'zustand/react/shallow';
import { routeHash } from '../router';
import { zurueckZu } from '../lib/zurueck';
import { fmtDate } from '../lib/format';
import { FotoKnopf, MProjektBilder, ProjektInselBild } from './MProjektBilder';
import type { DetailTab } from '../forms/ProjektDetail';
import { bilderVon } from '../lib/projektmappe';
import { DruckeUndMaterial, useProjektdrucke } from '../ui/Projektdrucke';
import { Leerreihe, Mappenzeilen } from '../ui/Projektmappe';
import { leseGrund, useNurLesen } from '../ui/Lesen';
import { Mehrmenue } from '../ui/Mehrmenue';
import { Fortschritt, Projektzahlen, useProjekttaten } from '../ui/Projektkopf';
import { useProjektschritt } from '../ui/Projektschritt';
import { Projektweg } from '../ui/Projektweg';
import { Sofortwahl } from '../ui/Sofortwahl';
import { waehleStation } from '../ui/stationWahl';
import { Check } from '../ui/Glass';
import { weich } from '../ui/gehen';
import { STAGES, type Project } from '../types';
import { IEdit, IClock, IFlag, ILayers, IPrinter, IArrowL } from '../ui/Icons';
import { Card } from './Karte';

/** open tasks and prints that stand on the page of a project; the rest is in its sheet */
const PROJEKT_ZEILEN = 5;

/** The opened project: the island, ONE card that says what it is, how far it is and what comes next, then what is to be done, what
 *  was printed from which spool, the pictures and the folder. The same parts as on the desktop (src/ui/Projekt*.tsx). */
export function MProjekt({ p, now }: { p: Project; now: Date }) {
  const st = useStore(useShallow((s) => ({ tasks: s.tasks, openSheet: s.openSheet, toggleTask: s.toggleTask })));
  const drucke = useProjektdrucke(p.id, now), schritt = useProjektschritt(p, drucke, now), ende = endMarke(p, now);
  const taten = useProjekttaten(p, schritt?.knopf?.text === 'Projekt abschließen'), bilder = bilderVon(p).length, nurLesen = useNurLesen();
  const offen = st.tasks.filter((t) => t.projectId === p.id && !t.done && !t.skipped).sort((a, b) => a.order - b.order);
  const zeigen = offen.slice(0, offen.length === PROJEKT_ZEILEN + 1 ? PROJEKT_ZEILEN + 1 : PROJEKT_ZEILEN), rest = offen.length - zeigen.length;
  const wann = new Map(tagesAufgaben(offen, now).zeilen.map((z) => [z.t.id, z]));
  const alles = (tab: DetailTab) => () => st.openSheet({ kind: 'projektDetail', projectId: p.id, tab });
  const foto = p.island.kind === 'eigenes' ? p.island.photoDataUrl : undefined;
  const zurueck = p.archivedAt ? 'archiv' as const : 'projekte' as const;   // (a finished piece was opened from the shelf: the chip leads back there, as on the desktop)
  return (
    <>
      <button className="m-back" onClick={() => zurueckZu(routeHash({ world: zurueck }))}><IArrowL width={16} height={16} /> {p.archivedAt ? 'Archiv' : 'Projekte'}</button>
      <div className={`m-insel${foto ? ' m-insel--foto' : ''}`} aria-hidden>{foto ? <img src={foto} alt="" /> : <ProjektInselBild id={p.island.libraryId} w={640} />}</div>
      <section className="glass m-card m-projekt">
        <div className="m-hero project-summary">
          <div className="col grow" style={{ gap: 3 }}>
            <h2 className={p.name.length > 32 ? 'm-projekt__lang' : undefined}>{p.name}</h2>
            {p.description ? <span className="m-projekt__satz">{p.description}</span> : null}
          </div>
          <Fortschritt p={p} />
        </div>
        <div className="m-projekt__lage">
          <span className="innen-station" style={{ '--etikett-punkt': STAGE_COLOR[p.stage] ?? '#8a8f96' } as CSSProperties}>
            {p.archivedAt ? <b>Archiv</b> : <Sofortwahl value={p.stage} disabled={nurLesen} {...leseGrund(nurLesen)} aria-label="Entwicklungsstation" onWahl={(v) => waehleStation(p.id, v)}>{STAGES.map((x) => <option key={x}>{x}</option>)}</Sofortwahl>}
          </span>
          {ende ? <span className={`innen-ziel${ende.late ? ' innen-ziel--spaet' : ''}`} title={`Endtermin: ${fmtDate(p.plannedEnd)}`}><IFlag aria-hidden />{ende.text}</span> : null}
        </div>
        <Projektweg p={p} platz={4} />
        {schritt ? <div className="m-schritt">
          <p className="m-schritt__zeile"><span>{schritt.marke}{schritt.neben ? <em className={schritt.warn ? 'warn' : undefined}> · {schritt.neben}</em> : null}</span> <b>{schritt.satz}</b></p>
          {schritt.knopf ? <button type="button" className={`btn m-schritt__knopf${schritt.knopf.haupt ? ' btn--primary' : ''}`} disabled={schritt.knopf.zu} {...leseGrund(schritt.knopf.zu)} onClick={schritt.knopf.tun}>{schritt.knopf.zeichen}<span>{schritt.knopf.text}</span></button> : null}
        </div> : null}
        <Projektzahlen p={p} />
        <div className="m-projekt__taten"><button className="btn btn--sm" onClick={() => st.openSheet({ kind: 'projektForm', projectId: p.id })}><IEdit aria-hidden /> Bearbeiten</button><Mehrmenue punkte={taten} /></div>
      </section>
      {offen.length || !p.archivedAt ? <Card title="Aufgaben" icon={<IClock />} count={offen.length || undefined} onMore={alles('aufgaben')}>
        {zeigen.map((t) => { const z = wann.get(t.id); return <div key={t.id} {...weich(t.id, () => !useStore.getState().tasks.some((x) => x.id === t.id && !x.done && !x.skipped))} className="m-row"><Check on={t.done} zu={nurLesen} label={`„${t.title}“ erledigt`} onClick={() => st.toggleTask(t.id)} /><span className="grow m-wort">{t.title}</span>{z && z.lage !== 'ohne' ? <span className={`innen-aufgabe__wann${z.lage === 'ueber' ? ' innen-aufgabe__wann--spaet' : ''}`}>{z.wann}</span> : null}</div>; })}
        {rest > 0 ? <button className="link pmehr" onClick={alles('aufgaben')}>{rest} weitere</button> : null}
        {p.archivedAt ? null : <Projektaufgabe key={p.id} projectId={p.id} />}
      </Card> : null}
      {drucke.length || p.requiredSpools.length ? <Card title={drucke.length ? 'Drucke & Material' : 'Material'} icon={drucke.length ? <IPrinter /> : <ILayers />} onMore={alles(drucke.length ? 'drucke' : 'material')}>
        <DruckeUndMaterial p={p} liste={drucke} drucke={4} rollen={2} />
      </Card> : null}
      {bilder ? <MProjektBilder p={p} /> : null}
      <Card title="Mappe" icon={<ILayers />}>
        <Mappenzeilen p={p} />
        <Leerreihe p={p} bild={bilder ? undefined : <FotoKnopf p={p} />} />
      </Card>
    </>
  );
}
