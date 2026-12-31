import { FAST_LEER_G } from '../lib/tagwerk';
import { useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { useStore, availableGrams } from '../store';
import { useMaterialbestand, useTrocknung } from '../lib/material';
import { knappe, wandgruppen, type Marke } from '../lib/rollensuche';
import { useShallow } from 'zustand/react/shallow';
import { fmtGrams } from '../lib/format';
import { Aufgebrauchte } from '../ui/Filamentrolle';
import { BambuBibliothek } from '../ui/Lazy';
import { leer } from '../ui/gehen';
import { Einkaufsfeld, useEinkauf } from '../ui/Einkaufszeilen';
import { Regal } from '../ui/Regal';
import { IPlus, ISpool, ICart } from '../ui/Icons';
import { Card } from './Karte';

/** From this many spools on the phone offers the search over them (fewer are seen at a glance). */
const SUCHE_AB = 12;

/** The shell has two columns (the width of handy-breit.css). */
const zwei = typeof matchMedia === 'undefined' ? null : matchMedia('(min-width: 700px)');
const useZweispaltig = () => useSyncExternalStore((l) => { zwei?.addEventListener('change', l); return () => zwei?.removeEventListener('change', l); }, () => !!zwei?.matches);

export function MMaterial() {
  const { spools, projects, preferred } = useStore(useShallow((st) => ({ spools: st.spools, projects: st.projects, preferred: st.settings.preferredMaterials })));
  const openSheet = useStore((st) => st.openSheet); const open = (id: string) => openSheet({ kind: 'spule', spoolId: id });
  const trocknet = useTrocknung();   // (Runde 3) a drying spool says so on the shelf
  const breit = useZweispaltig();   // (there the shelf has both columns: src/styles/runde/handy-breit.css)
  // (Runde 3) search and the marks "Wenig"/"Leer", by the rules of the desktop (src/lib/rollensuche.ts)
  const [q, setQ] = useState(''); const [marken, setMarken] = useState<Marke[]>([]);
  const trockenIds = useMemo(() => new Set(trocknet.keys()), [trocknet]);
  const { mats, mat: wahl, setMat, list, spools: imRegal } = useMaterialbestand(spools, projects, 'material', q, { marken, trocknet: trockenIds });   // (Runde 3) imRegal: without the spools put away as used up
  const knapp = useMemo(() => knappe(imRegal, FAST_LEER_G, 0), [imRegal]); const gruppen = useMemo(() => wandgruppen(list, 'material'), [list]);
  const marke = (m: Marke, text: string, n: number) => (n || marken.includes(m) ? <button aria-pressed={marken.includes(m)} className={`pill${marken.includes(m) ? ' pill--on' : ''}`} onClick={() => setMarken((x) => (x.includes(m) ? x.filter((y) => y !== m) : [...x, m]))}>{text} · {n}</button> : null);
  const { vorschlaege, offen } = useEinkauf(); const kaufen = vorschlaege.length + offen, einkauf = useRef<HTMLDivElement>(null);
  return (
    <>
      <div className="m-grid2"><div className="glass m-stat"><b>{fmtGrams(imRegal.reduce((a, x) => a + availableGrams(x), 0))}</b><span>{imRegal.length === 1 ? 'frei auf 1 Rolle' : `frei auf ${imRegal.length} Rollen`}</span></div>
        <button type="button" className="glass m-stat m-stat--weg" onClick={() => einkauf.current?.scrollIntoView({ block: 'start', behavior: 'auto' })}><b>{kaufen}</b><span>Einkauf</span></button></div>
      <Card title="Regal" icon={<ISpool />} onAdd={imRegal.length ? () => openSheet({ kind: 'spule' }) : undefined} addLabel="Neue Rolle">
        {imRegal.length >= SUCHE_AB || q ? <input className="input m-rollensuche" type="search" enterKeyHint="search" placeholder="Suchen: Material, Farbe, Ort …" aria-label="Rollen durchsuchen" value={q} onChange={(e) => setQ(e.target.value)} /> : null}
        {mats.length > 1 ? <div className="pills"><button aria-pressed={wahl === 'alle'} className={`pill${wahl === 'alle' ? ' pill--on' : ''}`} onClick={() => setMat('alle')}>Alle</button>{mats.map((m) => <button key={m} aria-pressed={wahl === m} className={`pill${wahl === m ? ' pill--on' : ''}`} onClick={() => setMat(m)}>{m}</button>)}</div> : null}
        {imRegal.length === 0 ? <span className="muted small">{spools.length === 0 ? 'Noch keine Rolle im Regal. Mit deinen Rollen siehst du, was da ist und was knapp wird.' : 'Alle Rollen sind aufgebraucht. Lege eine neue an oder sieh unter „Aufgebraucht“ nach.'}</span> : null}
        {(imRegal.length >= SUCHE_AB && knapp.weitere + knapp.leer > 0) || marken.length ? <div className="pills pills--frei" role="group" aria-label="Nur zeigen">{marke('wenig', 'Wenig', knapp.weitere)}{marke('leer', 'Leer', knapp.leer)}</div> : null}
        {imRegal.length > 0 && list.length === 0 ? <div {...leer()} className="row small" style={{ gap: 8, flexWrap: 'wrap' }}><span className="muted grow">Keine Rolle passt zu Suche und Filter.</span><button className="btn btn--sm btn--ghost" onClick={() => { setQ(''); setMarken([]); setMat('alle'); }}>Alle zeigen</button></div> : null}
        {list.length ? <Regal gruppen={gruppen} je={(imRegal.length < SUCHE_AB ? 3 : 4) * (breit ? 2 : 1)} trocknet={trocknet} bevorzugt={preferred} onOpen={open} /> : null}
        <Aufgebrauchte spools={spools} onOpen={open} />
        {imRegal.length === 0 ? <button className="btn" onClick={() => openSheet({ kind: 'spule' })}><IPlus width={14} height={14} /> Neue Rolle</button> : null}
        <BambuBibliothek />
      </Card>
      <button type="button" className="btn m-materialrat" onClick={() => openSheet({ kind: 'materialrat' })}>Welches Material wofür?</button>
      <div ref={einkauf} className="m-einkauf"><Card title="Einkauf" icon={<ICart />} count={kaufen || undefined}><Einkaufsfeld alles /></Card></div>
    </>
  );
}
