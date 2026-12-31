import { useEffect, useMemo, useRef, useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import type { Spool } from '../types';
import { useBambu } from '../lib/bambu';
import { fmtGrams, mehr } from '../lib/format';
import { useMaterialbestand, useTrocknung } from '../lib/material';
import { EIN_BRETT } from '../lib/regal';
import { farbwort } from '../lib/rollenform';
import { aufgebraucht, farbtoepfe, knappe, wandgruppen, type Marke } from '../lib/rollensuche';
import { FAST_LEER_G } from '../lib/tagwerk';
import { availableGrams, useStore } from '../store';
import { BambuBibliothek } from '../ui/BambuLive';
import { Einkaufsfeld, useEinkauf } from '../ui/Einkaufszeilen';
import { Spruchfeld, Weltkopf } from '../ui/Felder';
import { Filamentrolle, Rollenkarte } from '../ui/Filamentrolle';
import { Panel, PanelColumn } from '../ui/Glass';
import { ICart, IPlus, ISpool } from '../ui/Icons';
import { Regal } from '../ui/Regal';
import { HAUPT_BREITE, HAUPT_LINKS, SPALTE } from '../ui/spalten';

/** The shelf reaches from the left edge to where the main field of the other worlds ends: the gap to the right column is theirs. */
const REGAL_BREITE = `calc(${HAUPT_LINKS} + ${HAUPT_BREITE} - 3.2%)`;
/** The empty shelf shows pale what will stand there: five spools, how full and in which colour. */
const BLASS = [['#efeee8', 1000], ['#2f7a4a', 760], ['#9a6a3c', 880], ['#2f4a8a', 420], ['#1b1b1f', 940]] as const;
const blasseRolle = (colorHex: string, remainingGrams: number): Spool => ({ id: `blass-${colorHex}`, label: '', material: 'PLA', brand: '', colorName: '', colorHex, initialGrams: 1000, remainingGrams, reservedGrams: 0, location: '' });

/** Shelf or list (from 11 spools on, when the shelf's names grow short): the choice stays in this browser. The keys are older than the names. */
type Ansicht = 'wand' | 'karten';
const ANSICHT = '3druckwerkbank:rollenansicht';
const liesAnsicht = (): Ansicht => { try { return localStorage.getItem(ANSICHT) === 'karten' ? 'karten' : 'wand'; } catch { return 'wand'; } };
const merkAnsicht = (a: Ansicht) => { try { localStorage.setItem(ANSICHT, a); } catch { /* the choice lasts for this visit only */ } };

/** Material: what is there (the shelf), what runs out and what to buy (one field), and the way to „Welches Material wofür?“. */
export function Material() {
  const { spools: alle, projects, preferred } = useStore(useShallow((s) => ({ spools: s.spools, projects: s.projects, preferred: s.settings.preferredMaterials })));
  const openSheet = useStore((s) => s.openSheet);
  const [sort, setSort] = useState<'label' | 'avail' | 'material'>('material');
  const [q, setQ] = useState(''); const [marken, setMarken] = useState<Marke[]>([]); const [farbe, setFarbe] = useState('');
  const [wahl, setWahl] = useState<Ansicht>(liesAnsicht);
  const [abgelegtWahl, setAbgelegt] = useState(false);     // the quiet list "Aufgebraucht"
  const trocknet = useTrocknung(); const trockenIds = useMemo(() => new Set(trocknet.keys()), [trocknet]);
  const { mats, mat, setMat, list, spools } = useMaterialbestand(alle, projects, sort, q, { marken, farbe, trocknet: trockenIds });
  const weg = useMemo(() => aufgebraucht(alle), [alle]);
  const abgelegt = abgelegtWahl && weg.length > 0;        // the last one was put back: the stock shows again
  const farben = useMemo(() => farbtoepfe(spools, farbwort), [spools]);
  const knapp = useMemo(() => knappe(spools, FAST_LEER_G, 0), [spools]);
  const gruppen = useMemo(() => wandgruppen(list, sort), [list, sort]);
  const bestand = spools.reduce((a, s) => a + availableGrams(s), 0), reserviert = spools.reduce((a, s) => a + Math.min(s.reservedGrams, s.remainingGrams), 0);
  const { vorschlaege, offen } = useEinkauf();
  // up to ten spools stand on one board with everything they say: nothing to search or to filter there
  const viele = spools.length > EIN_BRETT || !!q || marken.length > 0 || !!farbe || mat !== 'alle';
  const liste = viele && wahl === 'karten';
  // every change of search, filter, order or view starts the list at its top (it kept the place of the list before)
  const oben = useRef<HTMLDivElement>(null);
  useEffect(() => { const b = oben.current?.closest('.panel__body'); if (b) b.scrollTop = 0; }, [q, sort, mat, marken, farbe, liste, abgelegt]);
  const marke = (m: Marke) => { setAbgelegt(false); setMarken((x) => (x.includes(m) ? x.filter((y) => y !== m) : [...x, m])); };
  const frei = () => { setQ(''); setMarken([]); setFarbe(''); setMat('alle'); };
  const sicht = (a: Ansicht) => { setWahl(a); merkAnsicht(a); };
  const open = (id: string) => openSheet({ kind: 'spule', spoolId: id });
  const markenknopf = (m: Marke, wort: string, n: number) => (n || marken.includes(m) ? <button aria-pressed={marken.includes(m)} className={`pill xs${marken.includes(m) ? ' pill--on' : ''}`} onClick={() => marke(m)}>{wort} · {n}</button> : null);

  return (
    <>
      <Weltkopf title="Material" sub={spools.length ? `${mehr(spools.length, 'Rolle', 'Rollen')}, ${fmtGrams(bestand)} frei${reserviert ? `, dazu ${fmtGrams(reserviert)} reserviert` : ''}` : 'Dein Regal ist noch leer.'}>
        <button type="button" className="btn btn--sm material-rat" onClick={() => openSheet({ kind: 'materialrat' })}>Welches Material wofür?</button>
      </Weltkopf>

      <Panel title="Regal" icon={<ISpool />} className="panel--haupt rollenpanel" style={{ left: '3.2%', top: alle.length ? viele ? '58%' : '60%' : '64%', bottom: '10.5%', width: REGAL_BREITE }} delay={60}
        right={alle.length ? <div className="row rollenkopf">
          {viele ? <>
            <input className="input" type="search" placeholder="Suchen …" aria-label="Rollen durchsuchen" value={q} onChange={(e) => { setAbgelegt(false); setQ(e.target.value); }} />
            <select className="select" aria-label="Reihenfolge" value={sort} onChange={(e) => setSort(e.target.value as typeof sort)}><option value="material">nach Material</option><option value="avail">wenig zuerst</option><option value="label">nach Name</option></select>
            <div className="tabs" role="group" aria-label="Ansicht"><button aria-pressed={!liste} className={liste ? '' : 'on'} onClick={() => sicht('wand')}>Regal</button><button aria-pressed={liste} className={liste ? 'on' : ''} onClick={() => sicht('karten')}>Liste</button></div>
          </> : null}
          {!viele && weg.length ? <button className="rollenfuss__weg" aria-pressed={abgelegt} onClick={() => setAbgelegt(!abgelegt)}>{abgelegt ? 'Zurück zum Regal' : `Aufgebraucht (${weg.length})`}</button> : null}
          <button className="btn btn--sm" onClick={() => openSheet({ kind: 'spule' })}><IPlus width={12} height={12} /> Neue Rolle</button>
        </div> : undefined}
        foot={viele ? <div className="rollenfuss">
          {mats.length > 1 ? <div className="pills"><button aria-pressed={mat === 'alle'} className={`pill xs${mat === 'alle' ? ' pill--on' : ''}`} onClick={() => { setAbgelegt(false); setMat('alle'); }}>Alle</button>{mats.map((m) => <button key={m} aria-pressed={mat === m} className={`pill xs${mat === m ? ' pill--on' : ''}`} onClick={() => { setAbgelegt(false); setMat(m); }}>{m}</button>)}</div> : null}
          {knapp.weitere + knapp.leer > 0 || marken.length ? <div className="pills pills--frei" role="group" aria-label="Nur zeigen">{markenknopf('wenig', 'Wenig', knapp.weitere)}{markenknopf('leer', 'Leer', knapp.leer)}</div> : null}
          {farben.length > 1 ? <div className="farbreihe" role="group" aria-label="Farbe">{farben.map((f) => <button key={f.wort} type="button" className="farbpunkt" aria-pressed={farbe === f.wort} aria-label={`${f.wort}, ${mehr(f.n, 'Rolle', 'Rollen')}`} title={f.wort} onClick={() => { setAbgelegt(false); setFarbe(farbe === f.wort ? '' : f.wort); }}><i style={{ backgroundColor: f.hex }} /></button>)}</div> : null}
          {weg.length ? <button className="rollenfuss__weg" aria-pressed={abgelegt} onClick={() => setAbgelegt(!abgelegt)}>{abgelegt ? 'Zurück zum Regal' : `Aufgebraucht (${weg.length})`}</button> : null}
        </div> : undefined}>
        <div ref={oben} className="rollenoben" />
        {alle.length === 0 ? <div className="regal regal--mittel"><div className="regal__brett regal-leer"><div className="regal-leer__text"><b>Hier stehen bald deine Rollen</b><p className="small">Du siehst auf einen Blick, was da ist und was knapp wird.</p><button className="btn btn--primary btn--sm" onClick={() => openSheet({ kind: 'spule' })}><IPlus width={12} height={12} /> Erste Rolle anlegen</button></div><div className="regal-leer__rollen" aria-hidden="true">{BLASS.map(([hex, g]) => <Filamentrolle key={hex} spool={blasseRolle(hex, g)} />)}</div></div></div>
          : abgelegt ? <><p className="muted small">Aufgebrauchte Rollen zählen nicht mehr zum Bestand. Ihre Drucke behalten sie.</p><div className="spool-grid spool-grid--weg">{weg.map((s) => <Rollenkarte key={s.id} spool={s} onOpen={() => open(s.id)} />)}</div></>
          : spools.length === 0 ? <p className="muted small">Alle Rollen sind aufgebraucht. Lege eine neue an oder sieh unter „Aufgebraucht“ nach.</p>
          : list.length === 0 ? <div className="row small" style={{ gap: 8 }}><span className="muted">Keine Rolle passt zu Suche und Filter.</span><button className="btn btn--sm btn--ghost" onClick={frei}>Alle zeigen</button></div>
          : liste ? <div className="spool-grid">{list.map((s) => <Rollenkarte key={s.id} spool={s} trocknet={trocknet.get(s.id)} onOpen={() => open(s.id)} />)}</div>
          : <Regal gruppen={gruppen} trocknet={trocknet} bevorzugt={preferred} onOpen={open} />}
      </Panel>

      <PanelColumn side="right" top="38.5%" bottom="10.5%" width={SPALTE}>
        <Panel title="Einkauf" icon={<ICart />} className="einkaufspanel" delay={140} right={vorschlaege.length + offen ? <span className="ek-zahl" aria-label={mehr(vorschlaege.length + offen, 'Eintrag', 'Einträge')}>{vorschlaege.length + offen}</span> : undefined}><Einkaufsfeld /></Panel>
      </PanelColumn>
      <BambuBibliothekPanel />
      <Spruchfeld />
    </>
  );
}

/** Taking over the Bambu library, a field of its own; only with a linked Bambu cloud (never in the example workshop). */
function BambuBibliothekPanel() {
  const b = useBambu(); if (!b.linked || !b.wid) return null;
  return <PanelColumn side="left" top="38.5%" bottom="44%" width={SPALTE}><Panel title="Bambu-Bibliothek" icon={<ISpool />} delay={160}><BambuBibliothek /></Panel></PanelColumn>;
}
