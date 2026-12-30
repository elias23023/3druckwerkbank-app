import { BambuBibliothek } from '../ui/BambuLive';
import { useBambu } from '../lib/bambu';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useStore, availableGrams } from '../store';
import { weich } from '../ui/gehen';
import { Einkaufszeilen, hakeEinkauf } from '../ui/Einkaufszeilen';
import { useNurLesen, leseGrund } from '../ui/Lesen';
import { useShallow } from 'zustand/react/shallow';
import { fmtEur, fmtGrams, mehr } from '../lib/format';
import { trocknende, useMaterialbestand } from '../lib/material';
import { aufgebraucht, farbtoepfe, knappe, materialfarbe, trockenstand, wandgruppen, type Marke } from '../lib/rollensuche';
import { farbwort } from '../lib/rollenform';
import { merkeVorlage } from '../lib/rollenvorlage';
import { FAST_LEER_G } from '../lib/tagwerk';
import { useNow } from '../lib/time';
import { dropNotice, offer } from '../lib/notice';
import { Weltkopf, Spruchfeld } from '../ui/Felder';
import { PanelColumn, Panel, Stat } from '../ui/Glass';
import { Rollenkarte, Rollenwand, type Trocknung } from '../ui/Filamentrolle';
import { ILayers, ISpool, ICart, IPlus, IList, IStar, IX } from '../ui/Icons';
import { FILAMENT_CATALOG, type Spool } from '../types';

/** Wall or cards: the choice stays in this browser; without one, the wall takes over from 13 spools on. */
type Ansicht = 'wand' | 'karten';
const ANSICHT = '3druckwerkbank:rollenansicht';
const liesAnsicht = (): Ansicht | undefined => { try { const v = localStorage.getItem(ANSICHT); return v === 'wand' || v === 'karten' ? v : undefined; } catch { return undefined; } };
const merkAnsicht = (a: Ansicht) => { try { localStorage.setItem(ANSICHT, a); } catch { /* the choice lasts for this visit only */ } };
const WAND_AB = 13, DICHT_AB = 20;

const PROPS: Record<string, { nozzle: string; bed: string; strength: number; flex: number; weather: number; note: string }> = {
  PLA: { nozzle: '190–230 °C', bed: '45–60 °C', strength: 3, flex: 1, weather: 1, note: 'Einfach, präzise, nicht hitzefest' },
  PETG: { nozzle: '230–260 °C', bed: '60–90 °C', strength: 4, flex: 2, weather: 3, note: 'Zäh, leicht flexibel, wasserfest' },
  ABS: { nozzle: '240–270 °C', bed: '90–110 °C', strength: 4, flex: 2, weather: 3, note: 'Hitzefest, warp-anfällig' },
  ASA: { nozzle: '240–270 °C', bed: '90–110 °C', strength: 4, flex: 2, weather: 5, note: 'UV-stabil für Außenteile' },
  TPU: { nozzle: '210–240 °C', bed: '30–60 °C', strength: 2, flex: 5, weather: 3, note: 'Flexibel, langsam drucken' },
};

export function Material() {
  const { spools: alle, projects, shopping, prints, settings, tasks } = useStore(useShallow((s) => ({ spools: s.spools, projects: s.projects, shopping: s.shopping, prints: s.prints, settings: s.settings, tasks: s.tasks })));
  const nurLesen = useNurLesen();   // (a member who only reads: the line of the shopping list says so before anything is typed)
  const openSheet = useStore((s) => s.openSheet); const addShopping = useStore((s) => s.addShopping); const deleteShopping = useStore((s) => s.deleteShopping); const [buy, setBuy] = useState('');
  const [sort, setSort] = useState<'label' | 'avail' | 'material'>('material');
  const [q, setQ] = useState('');
  const [marken, setMarken] = useState<Marke[]>([]);
  const [farbe, setFarbe] = useState('');
  const [wahl, setWahl] = useState<Ansicht | undefined>(liesAnsicht);
  const [abgelegtWahl, setAbgelegt] = useState(false);     // the quiet list "Aufgebraucht"
  const [alleFehl, setAlleFehl] = useState(false);
  const [cmpTab, setCmpTab] = useState<'material' | 'produkte'>('material');
  const now = useNow('minute').getTime();
  const laeuft = useMemo(() => trocknende(tasks), [tasks]);
  const trockenIds = useMemo(() => new Set(laeuft.keys()), [laeuft]);
  const trocknet = useMemo(() => { const m = new Map<string, Trocknung>(); for (const [id, t] of laeuft) if (t.due) m.set(id, trockenstand(t.createdAt, t.due, now)); return m; }, [laeuft, now]);
  const { mats, mat, setMat, list, shortages, spools } = useMaterialbestand(alle, projects, sort, q, { marken, farbe, trocknet: trockenIds });
  const weg = useMemo(() => aufgebraucht(alle), [alle]);
  const abgelegt = abgelegtWahl && weg.length > 0;        // the last one was put back: the stock shows again
  const farben = useMemo(() => farbtoepfe(spools, farbwort), [spools]);
  const knapp = useMemo(() => knappe(spools, FAST_LEER_G, 3), [spools]);
  const wenigN = knapp.zeilen.length + knapp.weitere;
  const ansicht: Ansicht = wahl ?? (spools.length >= WAND_AB ? 'wand' : 'karten');
  const total = spools.reduce((a, s) => a + s.remainingGrams, 0);
  const byMat = mats.map((m) => ({ m, n: spools.filter((s) => s.material === m).length, g: spools.filter((s) => s.material === m).reduce((a, s) => a + s.remainingGrams, 0) }));
  // "Top Materialien": what was printed counts by the spool of the print, also of a spool that is used up; a project counts when it plans the material or has printed with it
  // (a print whose spool was deleted counts by the material it kept, PrintJob.material)
  const top = useMemo(() => {
    const matOf = new Map(alle.map((s) => [s.id, s.material])); const lebt = new Set(projects.filter((p) => !p.deletedAt && !p.isTemplate).map((p) => p.id));
    const rows = new Map<string, { m: string; used: number; projects: Set<string> }>();
    const row = (m: string) => { let r = rows.get(m); if (!r) { r = { m, used: 0, projects: new Set() }; rows.set(m, r); } return r; };
    for (const p of prints) { const m = (p.spoolId ? matOf.get(p.spoolId) : undefined) ?? p.material; if (!m || p.status !== 'fertig') continue; const r = row(m); r.used += p.gramsUsed ?? 0; if (p.projectId && lebt.has(p.projectId)) r.projects.add(p.projectId); }
    for (const p of projects) if (lebt.has(p.id) && !p.archivedAt) for (const need of p.requiredSpools) { const m = matOf.get(need.spoolId); if (m) row(m).projects.add(p.id); }
    return [...rows.values()].filter((r) => r.used > 0 || r.projects.size > 0).sort((a, b) => b.used - a.used || b.projects.size - a.projects.size).slice(0, 3);
  }, [alle, prints, projects]);
  const geplant = useMemo(() => projects.some((p) => !p.archivedAt && !p.deletedAt && p.requiredSpools.length > 0) || prints.some((p) => p.status === 'geplant' || p.status === 'wartend' || p.status === 'läuft'), [projects, prints]);
  let acc = 0; const sum = total || 1;
  const dots = (n: number) => '●'.repeat(n) + '○'.repeat(5 - n);
  // every change of search, filter, order or view starts the list at its top (it kept the place of the list before)
  const oben = useRef<HTMLDivElement>(null);
  useEffect(() => { const b = oben.current?.closest('.panel__body'); if (b) b.scrollTop = 0; }, [q, sort, mat, marken, farbe, ansicht, abgelegt]);
  const marke = (m: Marke) => { setAbgelegt(false); setMarken((x) => (x.includes(m) ? x.filter((y) => y !== m) : [...x, m])); };
  const nur = (m: Marke) => { setAbgelegt(false); setQ(''); setFarbe(''); setMat('alle'); setMarken([m]); };
  const frei = () => { setQ(''); setMarken([]); setFarbe(''); setMat('alle'); };
  const sicht = (a: Ansicht) => { setWahl(a); merkAnsicht(a); };
  const open = (id: string) => openSheet({ kind: 'spule', spoolId: id });
  const aufListe = (sp: Spool, projectId?: string) => addShopping({ title: `${sp.label} nachkaufen`, qty: '1', price: sp.price, projectId, url: sp.reorderUrl, spoolId: sp.id });
  const steht = (sp: Spool) => shopping.some((it) => !it.done && it.title === `${sp.label} nachkaufen`);
  // a bought entry that names a spool offers the next step: the new spool, filled from the old one
  // (asked of the store after the tick: a tick that was stopped, a reader's, offers nothing; the step drops its hint first, so it
  // neither stays over the form it opens nor comes back after "Rolle … angelegt" to offer a second copy)
  const gekauft = (id: string) => {
    const it = shopping.find((x) => x.id === id); hakeEinkauf(id);
    const st = useStore.getState(); if (!it || it.done || !it.spoolId || !st.shopping.some((x) => x.id === id && x.done)) return;
    const sp = st.spools.find((x) => x.id === it.spoolId); if (!sp) return;
    const n = offer(`${sp.label} gekauft`, 'Neue Rolle wie diese anlegen', () => { dropNotice(n); merkeVorlage(sp); openSheet({ kind: 'spule' }); });
  };
  const fehl = alleFehl ? shortages : shortages.slice(0, 4);

  return (
    <>
      <Weltkopf title="Material" sub="Filamente. Werkstoffe. Möglichkeiten." />

      <PanelColumn side="left" top="36.5%" bottom="2.5%" width="22%">
      <Panel title="Materialbestand" icon={<ILayers />} delay={60}>
        <div className="donut">
          <svg width="88" height="88" viewBox="0 0 100 100">
            {byMat.map((x) => { const f = x.g / sum; const r = 40, C = 2 * Math.PI * r; const el = <circle key={x.m} cx="50" cy="50" r={r} fill="none" stroke={materialfarbe(x.m)} strokeWidth="12" strokeDasharray={`${C * f} ${C}`} strokeDashoffset={-C * acc} transform="rotate(-90 50 50)" />; acc += f; return el; })}
            <text x="50" y="47" textAnchor="middle" fontSize="20" fontWeight="600" fill="currentColor">{spools.length}</text><text x="50" y="62" textAnchor="middle" fontSize="9" fill="currentColor" opacity=".7">{spools.length === 1 ? 'Rolle' : 'Rollen'}</text>
          </svg>
          <div className="col small" style={{ gap: 3 }}>{byMat.map((x) => <span key={x.m} className="row" style={{ gap: 6 }}><span className="dot" style={{ background: materialfarbe(x.m) }} />{x.m}<span className="muted">{x.n} · {fmtGrams(x.g)}</span></span>)}</div>
        </div>
        <div className="grid2"><Stat value={fmtGrams(total)} label="vorhanden" /><Stat value={fmtGrams(spools.reduce((a, s) => a + s.reservedGrams, 0))} label="reserviert" /></div>
      </Panel>

      {top.length ? <Panel title="Top Materialien" icon={<IStar />} delay={120}>
        {top.map((t) => <div key={t.m} className="row small"><span className="dot" style={{ background: materialfarbe(t.m) }} /><b className="top-material">{t.m}</b><span className="muted grow">{fmtGrams(t.used)} verdruckt{t.projects.size ? ` · ${mehr(t.projects.size, 'Projekt', 'Projekte')}` : ''}</span>{settings.preferredMaterials?.includes(t.m) ? <span className="pill xs pill--acc">bevorzugt</span> : null}</div>)}
      </Panel> : null}
      <BambuBibliothekPanel />
      </PanelColumn>

      <Panel title="Rollen" icon={<ISpool />} className="panel--haupt rollenpanel" style={{ left: '27%', top: '58%', bottom: '10.5%', width: '43.5%' }} delay={100}
        right={alle.length ? <div className="row rollenkopf">
          <input className="input" type="search" placeholder="Suchen …" aria-label="Rollen durchsuchen" value={q} onChange={(e) => { setAbgelegt(false); setQ(e.target.value); }} />
          <select className="select" aria-label="Reihenfolge" value={sort} onChange={(e) => setSort(e.target.value as typeof sort)}><option value="material">nach Material</option><option value="avail">wenig zuerst</option><option value="label">nach Name</option></select>
          <div className="tabs" role="group" aria-label="Ansicht"><button aria-pressed={ansicht === 'wand'} className={ansicht === 'wand' ? 'on' : ''} onClick={() => sicht('wand')}>Wand</button><button aria-pressed={ansicht === 'karten'} className={ansicht === 'karten' ? 'on' : ''} onClick={() => sicht('karten')}>Karten</button></div>
          <button className="btn btn--sm" onClick={() => openSheet({ kind: 'spule' })}><IPlus width={12} height={12} /> Neue Rolle</button>
        </div> : undefined}
        foot={alle.length ? <div className="rollenfuss">
          {mats.length > 1 ? <div className="pills"><button aria-pressed={mat === 'alle'} className={`pill xs${mat === 'alle' ? ' pill--on' : ''}`} onClick={() => { setAbgelegt(false); setMat('alle'); }}>Alle</button>{mats.map((m) => <button key={m} aria-pressed={mat === m} className={`pill xs${mat === m ? ' pill--on' : ''}`} onClick={() => { setAbgelegt(false); setMat(m); }}>{m}</button>)}</div> : null}
          {wenigN + knapp.leer > 0 ? <div className="pills pills--frei" role="group" aria-label="Nur zeigen">
            {wenigN ? <button aria-pressed={marken.includes('wenig')} className={`pill xs${marken.includes('wenig') ? ' pill--on' : ''}`} onClick={() => marke('wenig')}>Wenig · {wenigN}</button> : null}
            {knapp.leer ? <button aria-pressed={marken.includes('leer')} className={`pill xs${marken.includes('leer') ? ' pill--on' : ''}`} onClick={() => marke('leer')}>Leer · {knapp.leer}</button> : null}
          </div> : null}
          {farben.length > 1 ? <div className="farbreihe" role="group" aria-label="Farbe">{farben.map((f) => <button key={f.wort} type="button" className="farbpunkt" aria-pressed={farbe === f.wort} aria-label={`${f.wort}, ${mehr(f.n, 'Rolle', 'Rollen')}`} title={f.wort} onClick={() => { setAbgelegt(false); setFarbe(farbe === f.wort ? '' : f.wort); }}><i style={{ backgroundColor: f.hex }} /></button>)}</div> : null}
          {weg.length ? <button className="rollenfuss__weg" aria-pressed={abgelegt} onClick={() => setAbgelegt(!abgelegt)}>{abgelegt ? 'Zurück zum Bestand' : `Aufgebraucht (${weg.length})`}</button> : null}
        </div> : undefined}>
        <div ref={oben} className="rollenoben" />
        {alle.length === 0 ? <div className="col" style={{ gap: 8, alignItems: 'flex-start' }}><p className="small">Noch keine Rolle angelegt. Mit deinen Rollen siehst du Bestand, Reservierungen und Verbrauch auf einen Blick.</p><button className="btn btn--primary btn--sm" onClick={() => openSheet({ kind: 'spule' })}><IPlus width={12} height={12} /> Erste Rolle anlegen</button></div>
          : abgelegt ? <><p className="muted small">Aufgebrauchte Rollen zählen nicht mehr zum Bestand. Ihre Drucke behalten sie.</p><div className="spool-grid spool-grid--weg">{weg.map((s) => <Rollenkarte key={s.id} spool={s} onOpen={() => open(s.id)} />)}</div></>
          : spools.length === 0 ? <p className="muted small">Alle Rollen sind aufgebraucht. Lege eine neue an oder sieh unter „Aufgebraucht“ nach.</p>
          : list.length === 0 ? <div className="row small" style={{ gap: 8 }}><span className="muted">Keine Rolle passt zu Suche und Filter.</span><button className="btn btn--sm btn--ghost" onClick={frei}>Alle zeigen</button></div>
          : ansicht === 'wand' ? <Rollenwand gruppen={wandgruppen(list, sort)} trocknet={trocknet} onOpen={open} />
          : <div className={`spool-grid${list.length >= DICHT_AB ? ' spool-grid--dicht' : ''}`}>{list.map((s) => <Rollenkarte key={s.id} spool={s} trocknet={trocknet.get(s.id)} onOpen={() => open(s.id)} />)}</div>}
      </Panel>

      <PanelColumn side="right" top="38%" bottom="2.5%" width="24%">
      <Panel title="Eigenschaften vergleichen" icon={<IList />} right={<div className="tabs" style={{ padding: 2 }}><button aria-pressed={cmpTab === 'material'} className={cmpTab === 'material' ? 'on' : ''} style={{ padding: '2px 8px' }} onClick={() => setCmpTab('material')}>Materialien</button><button aria-pressed={cmpTab === 'produkte'} className={cmpTab === 'produkte' ? 'on' : ''} style={{ padding: '2px 8px' }} onClick={() => setCmpTab('produkte')}>Produkte</button></div>} delay={140}>
        {cmpTab === 'material' ? (
          <table className="tbl"><thead><tr><th>Material</th><th>Düse</th><th>Bett</th><th>Fest</th><th>Flex</th><th>Wetter</th></tr></thead><tbody>
            {Object.entries(PROPS).map(([m, p]) => <tr key={m}><td><i className="dot" style={{ background: materialfarbe(m) }} aria-hidden /> <b>{m}</b></td><td>{p.nozzle}</td><td>{p.bed}</td><td title="Festigkeit">{dots(p.strength)}</td><td title="Flexibilität">{dots(p.flex)}</td><td title="Witterung">{dots(p.weather)}</td></tr>)}
          </tbody></table>
        ) : (
          <table className="tbl"><thead><tr><th>Produkt</th><th>Düse °C</th><th>Bett °C</th><th>Trocknung</th></tr></thead><tbody>
            {FILAMENT_CATALOG.map((f) => <tr key={f.product}><td>{f.product}</td><td>{f.nozzle}</td><td>{f.bed}</td><td>{f.dry}</td></tr>)}
          </tbody></table>
        )}
        <span className="xs faint">{cmpTab === 'material' ? 'Richtwerte, keine Herstellerangaben.' : 'Historische Planwerte aus dem Katalog, vor Anwendung prüfen. „—“ = unbekannt.'}</span>
      </Panel>

      <Panel title="Fehlmengen & Einkauf" icon={<ICart />} delay={200}>
        {fehl.map((x, i) => <div key={i} className="row small"><span className="pill pill--bad xs">fehlt {fmtGrams(x.missing)}</span><span className="ellipsis grow">{x.sp.label}</span>{steht(x.sp) ? <span className="xs muted">auf der Liste</span> : <button className="btn btn--sm btn--ghost einkauf-plus" aria-label={`${x.sp.label} auf die Einkaufsliste`} onClick={() => aufListe(x.sp, x.p.id)}>+ Liste</button>}</div>)}
        {shortages.length > fehl.length ? <button className="btn btn--sm btn--ghost einkauf-mehr" onClick={() => setAlleFehl(true)}>+ {shortages.length - fehl.length} weitere</button> : null}
        {knapp.zeilen.map((s) => <div key={s.id} className="row small"><span className="pill pill--warn xs">wenig</span><button className="ellipsis grow einkauf-rolle" onClick={() => open(s.id)}>{s.label}</button><span className="xs muted">{fmtGrams(availableGrams(s))}</span>{steht(s) ? <span className="xs muted">auf der Liste</span> : <button className="btn btn--sm btn--ghost einkauf-plus" aria-label={`${s.label} auf die Einkaufsliste`} onClick={() => aufListe(s)}>+ Liste</button>}</div>)}
        {knapp.weitere ? <button className="btn btn--sm btn--ghost einkauf-mehr" onClick={() => nur('wenig')}>+ {knapp.weitere} weitere mit wenig Rest</button> : null}
        {knapp.leer ? <div className="row small"><span className="grow">{mehr(knapp.leer, 'leere Rolle', 'leere Rollen')}</span><button className="btn btn--sm btn--ghost einkauf-plus" onClick={() => nur('leer')}>Zeigen</button></div> : null}
        {shortages.length + wenigN + knapp.leer === 0 ? <p className="muted small">{spools.length ? (geplant ? 'Bestand reicht für alle geplanten Drucke.' : 'Keine Rolle ist knapp.') : 'Noch kein Bestand erfasst.'}</p> : null}
        <div className="hr" />
        <Einkaufszeilen shopping={shopping} knopf="btn btn--sm btn--ghost einkauf-mehr" zeile={(it) => <label key={it.id} {...weich(it.id)} className="row small" style={{ cursor: 'pointer' }}><input type="checkbox" checked={it.done} onChange={() => gekauft(it.id)} /><span className="grow" style={{ textDecoration: it.done ? 'line-through' : undefined }}>{it.title} <span className="muted">× {it.qty}</span></span>{it.price ? <span className="muted">{fmtEur(it.price)}</span> : null}{it.url && /^https?:\/\//i.test(it.url) ? <a href={it.url} target="_blank" rel="noreferrer noopener" className="xs">Link</a> : null}<button className="btn btn--icon btn--ghost" style={{ width: 20, height: 20 }} aria-label={`${it.title} von der Liste entfernen`} title="Entfernen" onClick={(e) => { e.preventDefault(); deleteShopping(it.id); }}><IX width={10} height={10} /></button></label>} />
        <input className="input" style={{ padding: '4px 8px', fontSize: 12 }} placeholder={nurLesen ? 'Nur lesen' : 'Auf die Einkaufsliste … (Enter)'} readOnly={nurLesen} {...leseGrund(nurLesen)} aria-label="Auf die Einkaufsliste" value={buy} maxLength={80} onChange={(e) => setBuy(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && buy.trim()) { addShopping({ title: buy.trim(), qty: '1' }); setBuy(''); } }} />
        <p className="xs faint">Produktlinks lösen keine Bestellung aus.</p>
      </Panel>
      </PanelColumn>
      <Spruchfeld />
    </>
  );
}

/** Die Übernahme aus der Bambu-Bibliothek als eigenes Feld; nur mit verbundener Bambu-Cloud (nie in der Beispiel-Werkstatt). */
function BambuBibliothekPanel() {
  const b = useBambu(); if (!b.linked || !b.wid) return null;
  return <Panel title="Bambu-Bibliothek" icon={<ISpool />} delay={160}><BambuBibliothek /></Panel>;
}
