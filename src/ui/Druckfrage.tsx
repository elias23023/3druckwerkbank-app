import { Fragment, useMemo, useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { useBambu } from '../lib/bambu';
import { passendeProjekte } from '../lib/druckecke';
import { angaben, eintrag, fragen, gleicherName, planwort, satz, stummMarke, type Frage } from '../lib/unbekannterDruck';
import { liveProjects, useStore } from '../store';
import { useNurLesen } from './Lesen';

/** The prints a Bambu printer works on and the workshop does not know, one per printer (the rules: src/lib/unbekannterDruck.ts). None for a reader: he could not answer. */
export function useDruckfragen(now: number): Frage[] {
  const w = useStore(useShallow((s) => ({ prints: s.prints, devices: s.devices, spools: s.spools, stumm: s.settings.bambuStumm }))), b = useBambu(), nurLesen = useNurLesen();
  return useMemo(() => (nurLesen || !b.linked ? [] : fragen(w, b.devices, now)), [w, b, now, nurLesen]);
}

/**
 * One line for such a print: "P1S druckt „Kabelclip v2“. Zu welchem Projekt?", and first the planned print it may be. An answer is
 * ONE action with "Rückgängig"; nothing is entered without one.
 */
export function Druckfrage({ f, now, className = '' }: { f: Frage; now: number; className?: string }) {
  const s = useStore(useShallow((x) => ({ projects: x.projects, prints: x.prints, planAndStart: x.planAndStart, startReported: x.startReported, muteReported: x.muteReported, toast: x.toast })));
  const [nein, setNein] = useState<string[]>([]);   // (the planned prints this one is not: another one that fits is still offered)
  const [wahl, setWahl] = useState('');
  const { g } = f, plan = f.plaene.find((x) => !nein.includes(planwort(x)));
  // (several of one name are told apart by their project)
  const fuer = s.projects.find((x) => x.id === plan?.projectId)?.name, mehrere = new Set(f.plaene.map(planwort)).size > 1, zusatz = fuer ? ` für „${fuer}“` : mehrere ? ' ohne Projekt' : '';
  const projekte = liveProjects(s.projects).filter((x) => !x.archivedAt && !x.isTemplate), passt = passendeProjekte({ name: g.name ?? '', printerId: g.printerId }, projekte, s.prints), rest = projekte.filter((x) => !passt.includes(x));
  const ziel = projekte.some((x) => x.id === wahl) ? wahl : '';   // (the list only chooses, the button enters: with the arrow keys the first project was entered before one reached the right one)
  const sag = (r: { ok: boolean; error?: string }) => { if (!r.ok && r.error) s.toast(r.error); };
  // (the moment of the tap, not the one of the picture: an unknown start counts from here)
  const eintragen = (projectId?: string) => { const e = eintrag(g, s.prints, Date.now(), projectId ? { projectId } : undefined); sag(s.planAndStart(e.plan, e.start, e.id)); };
  const wer = g.name ? `„${g.name}“` : `Druck auf ${g.drucker}`;
  return (
    <div className={`druckfrage ${className}`.trim()} role="group" aria-label={`${wer}: eintragen`}>
      <p className="druckfrage__satz">{satz(g).split('_').map((x, i) => (i ? <Fragment key={i}>_<wbr />{x}</Fragment> : x))} <b>{plan ? `Ist das der geplante Druck${gleicherName(plan.name, g.name) ? '' : ` „${plan.name}“`}${zusatz}?` : projekte.length ? 'Zu welchem Projekt?' : 'Soll er in die Werkstatt?'}</b></p>
      <p className="druckfrage__fakten">{angaben(g, now).map((x) => <span key={x}>{x}</span>)}</p>
      <div className="druckfrage__taten">
        {plan ? <><button type="button" className="btn btn--sm btn--primary" onClick={() => sag(s.startReported(plan.id, g))}>Ja, Start eintragen</button><button type="button" className="btn btn--sm" onClick={() => setNein((l) => [...l, planwort(plan)])}>Nein</button></> : <>
          {projekte.length ? <select className="select" data-sofort value={ziel} aria-label={`${wer}: Projekt wählen`} onChange={(e) => setWahl(e.target.value)}>
            <option value="">Projekt wählen …</option>
            {passt.length ? <optgroup label="Passt wohl zu">{passt.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</optgroup> : null}
            {rest.length ? <optgroup label={passt.length ? 'Andere Projekte' : 'Projekte'}>{rest.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</optgroup> : null}
          </select> : null}
          <button type="button" className={`btn btn--sm${projekte.length && !ziel ? '' : ' btn--primary'}`} onClick={() => eintragen(ziel || undefined)}>{projekte.length && !ziel ? 'Ohne Projekt' : 'Eintragen'}</button></>}
        <button type="button" className="btn btn--sm btn--ghost" title="Für diesen Druck nicht mehr fragen" onClick={() => s.muteReported(stummMarke(g, Date.now()))}>Nicht fragen</button>
      </div>
    </div>
  );
}
