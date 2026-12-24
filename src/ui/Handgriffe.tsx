import { useId, useState } from 'react';
import { griffKey, KURZ, type Griff } from '../lib/handgriffe';
import { useStore, type SheetKind } from '../store';
import { IChevR, IDown, IFlag, IInfo, ILayers, IPrinter } from './Icons';

const symbole = { aufgabe: IFlag, auftrag: IPrinter, hindernis: IInfo };
const begriff = { aufgabe: 'Aufgabe', auftrag: 'Druck', hindernis: 'Prüfen' };

function Glasperle({ art }: { art: Griff['art'] }) {
  const Icon = symbole[art];
  return <i className="tl-perle" data-quelle={art} aria-hidden><Icon /></i>;
}

export function VorschauOhneTermin({ griffe }: { griffe: Griff[] }) {
  return griffe.slice(0, KURZ).map(g =>
    <span className="tl-punkt" key={griffKey(g)}>
      <Glasperle art={g.art} />
      <span className="tl-wann"><b>{begriff[g.art]}</b><small>{g.hinweis}</small></span>
      <span className="tl-titel">{g.titel}</span>
    </span>);
}

function GriffZeile({ griff: g }: { griff: Griff }) {
  const open = useStore(s => s.openSheet);
  const geraet = useStore(s => {
    if (g.art !== 'aufgabe' || g.projekt) return;
    const id = s.tasks.find(t => t.id === g.id)?.deviceId;
    return id && s.devices.some(d => d.id === id) ? id : undefined;
  });
  const ziel: SheetKind | undefined = g.art !== 'aufgabe' ? { kind: 'druck', printId: g.id }
    : g.projekt ? { kind: 'projektDetail', projectId: g.projekt, tab: 'aufgaben' }
    : geraet ? { kind: 'geraet', deviceId: geraet } : undefined;
  const inhalt = <>
    <Glasperle art={g.art} />
    <span><strong>{g.titel}</strong><small>{begriff[g.art]} · {g.hinweis}</small></span>
  </>;
  if (!ziel) return <div className="tl-zeile tl-griff" data-art={g.art}>{inhalt}</div>;
  return <button type="button" className="tl-zeile tl-griff" data-art={g.art} onClick={() => open(ziel)}>
    {inhalt}<IChevR aria-hidden />
  </button>;
}

export function Handgriffe({ griffe, direkt }: { griffe: Griff[]; direkt: boolean }) {
  const [wahl, zeige] = useState<boolean>();
  const offen = wahl ?? direkt;
  const [alle, mehr] = useState(false);
  const id = useId();
  const erster = griffe[0];
  if (!erster) return null;
  return <section className="tl-gruppe tl-handgriffe">
    <h3>
      <button type="button" className="tl-aufklappen" aria-expanded={offen} aria-controls={id}
        onClick={() => zeige(!offen)}>
        <i className="tl-perle" aria-hidden><ILayers /></i>
        <span>Ohne Termin
          {!offen && <small>{erster.art === 'hindernis' ? erster.hinweis : erster.titel}</small>}
        </span>
        <IDown aria-hidden />
      </button>
    </h3>
    <div id={id} hidden={!offen}>
      <div id={id + '-liste'}>
        {offen && (alle ? griffe : griffe.slice(0, KURZ)).map(g => <GriffZeile key={griffKey(g)} griff={g} />)}
      </div>
      {griffe.length > KURZ && <button className="tl-weitere" type="button" aria-expanded={alle}
        aria-controls={id + '-liste'} onClick={() => mehr(!alle)}>
        Alle {griffe.length} Einträge<IDown aria-hidden />
      </button>}
    </div>
  </section>;
}
