import type { CSSProperties } from 'react';
import type { DetailTab } from '../forms/ProjektDetail';
import { fmtDate } from '../lib/format';
import { tagesAufgaben } from '../lib/heuteplan';
import { bilderVon } from '../lib/projektmappe';
import { endMarke } from '../lib/projektreihe';
import { useNow } from '../lib/time';
import { navigate } from '../router';
import { STAGE_COLOR, useStore } from '../store';
import { STAGES, type Project } from '../types';
import { Spruchfeld } from '../ui/Felder';
import { Check, Panel, PanelColumn } from '../ui/Glass';
import { leseGrund, useNurLesen } from '../ui/Lesen';
import { IArrowL, ICheck, IChevR, IEdit, IFlag, IImage, ILayers, IPrinter } from '../ui/Icons';
import { Mehrmenue } from '../ui/Mehrmenue';
import { Projektaufgabe } from '../ui/Projektaufgabe';
import { BildNeu, Projektbilder } from '../ui/Projektbilder';
import { DruckeUndMaterial, useProjektdrucke } from '../ui/Projektdrucke';
import { Fortschritt, Projektzahlen, useProjekttaten } from '../ui/Projektkopf';
import { Leerreihe, Mappenzeilen } from '../ui/Projektmappe';
import { useProjektschritt } from '../ui/Projektschritt';
import { Projektweg } from '../ui/Projektweg';
import { Sofortwahl } from '../ui/Sofortwahl';
import { waehleStation } from '../ui/stationWahl';
import { weich, leer } from '../ui/gehen';

/** open tasks that stand in the field; one more is shown instead of "1 weitere" */
const AUFGABEN = 5;
/** names of stops that fit side by side in the main field */
const NAMEN = 7;

/** The small round arrow in the head of a field: everything of this kind, in the sheet of the project. */
function Alle({ was, pid, tab }: { was: string; pid: string; tab: DetailTab }) {
  const openSheet = useStore((s) => s.openSheet);
  return <button className="btn btn--icon btn--ghost innen-alle" title="Alles anzeigen" aria-label={`${was}: alles anzeigen`} onClick={() => openSheet({ kind: 'projektDetail', projectId: pid, tab })}><IChevR width={14} height={14} /></button>;
}

/** The main field: what is this, how far is it, what do I do next, what has it cost so far. */
function Hauptfeld({ p, now, drucke }: { p: Project; now: Date; drucke: ReturnType<typeof useProjektdrucke> }) {
  const nurLesen = useNurLesen();
  const openSheet = useStore((s) => s.openSheet);
  const schritt = useProjektschritt(p, drucke, now), ende = endMarke(p, now), taten = useProjekttaten(p, schritt?.knopf?.text === 'Projekt abschließen');
  return (
    <section className="glass panel glass--strong panel--haupt innen-haupt">
      <div className="innen-haupt__kopf">
        <span className="innen-station" style={{ '--etikett-punkt': STAGE_COLOR[p.stage] ?? '#8a8f96' } as CSSProperties}>
          {p.archivedAt ? <b>Archiv</b> : <Sofortwahl value={p.stage} disabled={nurLesen} onWahl={(v) => waehleStation(p.id, v)} aria-label="Entwicklungsstation" title="Station ändern" {...leseGrund(nurLesen)}>{STAGES.map((st) => <option key={st}>{st}</option>)}</Sofortwahl>}
        </span>
        <span className="innen-art ellipsis" title={[p.type, ...p.areas].join(' · ')}>{[p.type, ...p.areas].join(' · ')}</span>
        <span className="innen-taten"><button className="btn btn--sm" onClick={() => openSheet({ kind: 'projektForm', projectId: p.id })}><IEdit aria-hidden /> Bearbeiten</button><Mehrmenue punkte={taten} /></span>
      </div>
      <div className="innen-haupt__name">
        <div className="col grow" style={{ gap: 4, minWidth: 0 }}>
          <h1 className={p.name.length > 40 ? 'innen-name innen-name--lang' : 'innen-name'} title={p.name}>{p.name}{p.favorite ? <span className="project-star" role="img" aria-label="Favorit"> ★</span> : null}</h1>
          {p.description ? <p className="innen-satz" title={p.description}>{p.description}</p> : null}
        </div>
        <Fortschritt p={p} />
      </div>
      <div className="innen-weg"><Projektweg p={p} platz={NAMEN} />{ende ? <span className={`innen-ziel${ende.late ? ' innen-ziel--spaet' : ''}`} title={`Endtermin: ${fmtDate(p.plannedEnd)}`}><IFlag aria-hidden />{ende.text}</span> : null}</div>
      {schritt ? <div className="innen-schritt">
        <p className="innen-schritt__text"><span className="innen-schritt__marke">{schritt.marke}</span> <b title={schritt.satz}>{schritt.satz}</b>{schritt.neben ? <span className={`innen-schritt__neben${schritt.warn ? ' innen-schritt__neben--warn' : ''}`}> {schritt.neben}</span> : null}</p>
        {schritt.knopf ? <button className={`btn innen-schritt__knopf${schritt.knopf.haupt ? ' btn--primary' : ''}`} disabled={schritt.knopf.zu} {...leseGrund(schritt.knopf.zu)} onClick={schritt.knopf.tun}>{schritt.knopf.zeichen}{schritt.knopf.text}</button> : null}
      </div> : null}
      <Projektzahlen p={p} />
    </section>
  );
}

/**
 * The opened project on the desktop: the island large in the middle, under it ONE main field, left what is to be done and
 * printed, right the pictures and the folder of the project. A field without content is not there; what is empty waits as one
 * quiet row "+ Bild, + Notiz, + Version" in the folder. Sizes: src/styles/runde/projekt.css.
 */
export function ProjektInnen({ project: p }: { project: Project }) {
  const now = useNow(10_000);   // (percent and rest of a print move every ten seconds)
  const tasks = useStore((s) => s.tasks), openSheet = useStore((s) => s.openSheet), toggleTask = useStore((s) => s.toggleTask), nurLesen = useNurLesen();
  const drucke = useProjektdrucke(p.id, now), bilder = bilderVon(p).length;
  const offen = tasks.filter((t) => t.projectId === p.id && !t.done && !t.skipped).sort((a, b) => a.order - b.order);
  const wann = new Map(tagesAufgaben(offen, now).zeilen.map((z) => [z.t.id, z]));
  const zeigen = offen.slice(0, offen.length === AUFGABEN + 1 ? AUFGABEN + 1 : AUFGABEN), rest = offen.length - zeigen.length;
  const zurueck = p.archivedAt ? 'archiv' as const : 'projekte' as const;
  return (
    <>
      <button className="btn innen-zurueck" onClick={() => navigate({ world: zurueck })}><IArrowL aria-hidden /> {p.archivedAt ? 'Archiv' : 'Projekte'}</button>
      <Hauptfeld key={p.id} p={p} now={now} drucke={drucke} />

      <PanelColumn side="left" top="16%" bottom="10.5%" width="22%">
        {offen.length || !p.archivedAt ? <Panel title="Aufgaben" className="innen-aufgaben" icon={<ICheck />} right={<>{offen.length > 1 ? <span className="pill xs">{offen.length}</span> : null}<Alle was="Aufgaben" pid={p.id} tab="aufgaben" /></>} delay={80} foot={p.archivedAt ? undefined : <Projektaufgabe key={p.id} projectId={p.id} />}>
          {zeigen.map((t) => { const z = wann.get(t.id); return (
            <div key={t.id} {...weich(t.id, () => !useStore.getState().tasks.some((x) => x.id === t.id && !x.done && !x.skipped))} className="innen-aufgabe">
              <Check on={t.done} zu={nurLesen} label={`„${t.title}“ erledigt`} onClick={() => toggleTask(t.id)} /><span className="grow">{t.title}</span>
              {z && z.lage !== 'ohne' ? <span className={`innen-aufgabe__wann${z.lage === 'ueber' ? ' innen-aufgabe__wann--spaet' : ''}`}>{z.wann}</span> : null}
            </div>); })}
          {rest > 0 ? <button className="link xs pmehr" onClick={() => openSheet({ kind: 'projektDetail', projectId: p.id, tab: 'aufgaben' })}>{rest} weitere</button> : null}
          {offen.length === 0 ? <p {...leer()} className="muted small">Nichts offen.</p> : null}
        </Panel> : null}
        {drucke.length || p.requiredSpools.length ? <Panel title={drucke.length ? 'Drucke & Material' : 'Material'} className="innen-drucke" icon={drucke.length ? <IPrinter /> : <ILayers />} right={<Alle was={drucke.length ? 'Drucke' : 'Material'} pid={p.id} tab={drucke.length ? 'drucke' : 'material'} />} delay={120}>
          <DruckeUndMaterial p={p} liste={drucke} drucke={4} rollen={2} />
        </Panel> : null}
      </PanelColumn>

      <PanelColumn side="right" top="25%" bottom="10.5%" width="22%">
        {bilder ? <Panel title="Bilder" className="innen-bilder" icon={<IImage />} right={<><BildNeu p={p} className="btn btn--sm btn--ghost" /><Alle was="Bilder" pid={p.id} tab="dateien" /></>} delay={140}><Projektbilder p={p} /></Panel> : null}
        <Panel title="Mappe" className="innen-mappe" icon={<ILayers />} delay={180}>
          <Mappenzeilen p={p} />
          <Leerreihe p={p} bild={bilder ? undefined : <BildNeu p={p} className="btn btn--sm btn--ghost" />} />
        </Panel>
      </PanelColumn>
      <Spruchfeld />
    </>
  );
}
