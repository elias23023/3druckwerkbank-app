import { useMemo, useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import type { ShoppingItem, Spool } from '../types';
import { einkaufsbedarf, einkaufsreihen, eintragFuer, nachbar, rollenFuer, type Bedarf } from '../lib/einkauf';
import { fmtEur, fmtGrams } from '../lib/format';
import { fehlmengen } from '../lib/material';
import { currentNotice, dropNotice, offer } from '../lib/notice';
import { imRegal, rollenordnung, rollenzustand } from '../lib/rollensuche';
import { merkeVorlage } from '../lib/rollenvorlage';
import { FAST_LEER_G, hatErsatz } from '../lib/tagwerk';
import { useNow } from '../lib/time';
import { availableGrams, useStore } from '../store';
import { fokusNach } from './fokusNach';
import { leer, weich } from './gehen';
import { Check } from './Glass';
import { IPlus, IX } from './Icons';
import { leseGrund, useNurLesen } from './Lesen';

/** What runs out and what is on the list: one reckoning for the field, its count and the tile of the phone. */
export function useEinkauf() {
  const { spools, projects, prints, shopping } = useStore(useShallow((s) => ({ spools: s.spools, projects: s.projects, prints: s.prints, shopping: s.shopping })));
  const tag = Math.floor(useNow('minute').getTime() / 3600_000) * 3600_000;   // (the hour is enough)
  return useMemo(() => {
    // (nor is a rest bought again while a full spool of its kind stands beside it; an empty spool nobody needs is not bought again by itself: it is asked for by a project, or it is put away as used up)
    const wenig = rollenordnung(imRegal(spools).filter((s) => rollenzustand(s, FAST_LEER_G) === 'wenig' && !hatErsatz(s, spools)), 'avail').map((rolle) => ({ rolle, frei: availableGrams(rolle) }));
    return { ...einkaufsbedarf(fehlmengen(projects, spools, prints), wenig, shopping, tag, imRegal(spools).map((rolle) => ({ rolle, frei: availableGrams(rolle) }))), offen: shopping.filter((x) => !x.done).length };
  }, [spools, projects, prints, shopping, tag]);
}

const grund = (b: Bedarf<Spool>): string => (b.art === 'fehlt' ? `${fmtGrams(b.gramm)} fehlen für ${b.projekte[0]}${b.projekte.length > 1 ? ` und ${b.projekte.length - 1} weitere` : ''}` : `fast leer, noch ${fmtGrams(b.gramm)}`);

/** So many rows stand open in the desktop's field, the rest waits behind one button: the field does not roll, and the line for a new entry stays whole. */
const VORSCHLAEGE = 3, ZEILEN = 8;

/**
 * „Einkauf“, the one field about what runs out and what to buy (both shells): what is short and not on the list yet, with one tap
 * to put it there; the list with its ticks; the line for anything else. `alles`: every row (the phone, whose page goes on downwards).
 */
export function Einkaufsfeld({ alles = false }: { alles?: boolean }) {
  const { shopping, projects, openSheet, addShopping, deleteShopping } = useStore(useShallow((s) => ({ shopping: s.shopping, projects: s.projects, openSheet: s.openSheet, addShopping: s.addShopping, deleteShopping: s.deleteShopping })));
  const { vorschlaege, gruende, unterwegs } = useEinkauf(); const nurLesen = useNurLesen();
  const [neu, setNeu] = useState(''); const [auf, setAuf] = useState(false); const [ganz, setGanz] = useState(alles);
  const { offen, erledigt } = einkaufsreihen(shopping);
  const v = ganz ? vorschlaege : vorschlaege.slice(0, VORSCHLAEGE), platz = Math.max(2, ZEILEN - v.length - unterwegs.length), o = ganz ? offen : offen.slice(0, platz), mehr = vorschlaege.length - v.length + offen.length - o.length;
  const dazu = () => { if (!neu.trim()) return; addShopping({ title: neu.trim(), qty: '1' }); setNeu(''); };
  const zeile = (it: ShoppingItem) => {
    const b = it.done ? undefined : gruende.get(it.id), projekt = projects.find((p) => p.id === it.projectId)?.name;
    const neben = b ? grund(b) : projekt ? `für ${projekt}` : '';
    return <div key={it.id} {...weich(it.id)} className={`ek-zeile m-shop${it.done ? ' ek-zeile--erledigt' : ''}`}>
      <Check on={it.done} zu={nurLesen} onClick={() => hakeEinkauf(it.id)} label={it.done ? `${it.title}: erledigt` : `${it.title}: offen`} />
      <span className="ek-worte"><b>{it.title}{it.qty && it.qty !== '1' ? <i> ×{`\u00a0${it.qty}`.replace(/ /g, '\u00a0')}</i> : null}</b>{neben ? <small className={b ? 'ek-warm' : undefined}>{neben}</small> : null}</span>
      {it.url && /^https?:\/\//i.test(it.url) ? <a className="ek-link" href={it.url} target="_blank" rel="noreferrer noopener" title="Öffnet den Laden, bestellt nichts">Link</a> : null}
      {it.price ? <span className="ek-preis">{fmtEur(it.price)}</span> : null}
      <button type="button" className="btn btn--icon btn--ghost ek-weg" aria-label={`${it.title} von der Liste entfernen`} title="Entfernen" disabled={nurLesen} {...leseGrund(nurLesen)} onClick={() => deleteShopping(it.id)}><IX width={12} height={12} /></button>
    </div>;
  };
  // one list with keys: with the fold open, a ticked row moves below it instead of being built anew; the bought rows are only built while the fold is open
  return <div className="ek">
    {v.map((b) => <div key={`v-${b.rolle.id}`} {...weich(`v-${b.rolle.id}`)} className="ek-zeile ek-zeile--vorschlag">
      <i className="ek-farbe" style={{ backgroundColor: b.rolle.colorHex }} aria-hidden="true" />
      <button type="button" className="ek-worte" onClick={() => openSheet({ kind: 'spule', spoolId: b.rolle.id })}><b>{b.rolle.label}</b><small className="ek-warm">{grund(b)}</small></button>
      <button type="button" className="btn btn--sm ek-dazu" aria-label={`${b.rolle.label} auf die Einkaufsliste`} disabled={nurLesen} {...leseGrund(nurLesen)} onClick={() => addShopping({ title: `${b.rolle.label} nachkaufen`, qty: String(b.art === 'fehlt' ? rollenFuer(b.gramm, b.rolle) : 1), price: b.rolle.price, projectId: b.projectId, url: b.rolle.reorderUrl, spoolId: b.rolle.id })}><IPlus width={12} height={12} /> Liste</button>
    </div>)}
    {unterwegs.map((b) => <div key={`u-${b.rolle.id}`} {...weich(`u-${b.rolle.id}`)} className="ek-zeile ek-zeile--vorschlag">
      <i className="ek-farbe" style={{ backgroundColor: b.rolle.colorHex }} aria-hidden="true" />
      <button type="button" className="ek-worte" onClick={() => openSheet({ kind: 'spule', spoolId: b.rolle.id })}><b>{b.rolle.label}</b><small>besorgt, noch nicht im Regal</small></button>
      <button type="button" className="btn btn--sm ek-dazu" aria-label={`Neue Rolle wie ${b.rolle.label} anlegen`} disabled={nurLesen} {...leseGrund(nurLesen)} onClick={() => { merkeVorlage(b.rolle); openSheet({ kind: 'spule' }); }}><IPlus width={12} height={12} /> Rolle</button>
    </div>)}
    {[...o.map(zeile),
      ...(mehr > 0 ? [<button key="ek-mehr" type="button" className="ek-falte" onClick={() => setGanz(true)}>{mehr} weitere zeigen</button>] : []),
      ...(erledigt.length ? [<button key="ek-erledigt" type="button" data-einkauf-erledigt="" className="ek-falte" aria-expanded={auf} onClick={() => setAuf(!auf)}>Erledigt ({erledigt.length})</button>] : []),
      ...(auf ? erledigt.map(zeile) : [])]}
    {!vorschlaege.length && !offen.length && !unterwegs.length ? <p {...leer()} className="muted small ek-leer">{erledigt.length ? 'Alles besorgt.' : 'Nichts ist knapp, nichts auf der Liste.'}</p> : null}
    <div className="ek-neu">
      <input className="input" placeholder={nurLesen ? 'Nur lesen' : 'Noch etwas besorgen …'} readOnly={nurLesen} {...leseGrund(nurLesen)} aria-label="Auf die Einkaufsliste" enterKeyHint="done" value={neu} maxLength={80} onChange={(e) => setNeu(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') dazu(); }} />
      <button type="button" className="btn btn--sm ek-dazu" disabled={!neu.trim()} onClick={dazu}><IPlus width={12} height={12} /> Dazu</button>
    </div>
  </div>;
}

/**
 * Ticks an entry (the store offers "Rückgängig", for the row leaves). Whoever does it with the keyboard goes on with the next open
 * row. A bought entry that names a spool offers the next step under that hint: the new spool, filled from the old one.
 */
function hakeEinkauf(id: string) {
  const { shopping, toggleShopping } = useStore.getState(), weiter = nachbar(shopping, id), war = shopping.find((x) => x.id === id)?.done;
  const taste = !!document.activeElement?.matches(':focus-visible') && !!document.activeElement.closest(`[data-gehen="${CSS.escape(id)}"]`);
  toggleShopping(id);
  const gekauft = () => useStore.getState().shopping.find((x) => x.id === id && x.done);
  const it = war ? undefined : gekauft(); if (!it) return;   // (taken off again, or stopped: a reader's)
  if (taste) fokusNach(weiter ? `[data-gehen="${CSS.escape(weiter.id)}"] .check` : '[data-einkauf-erledigt]');
  const alle = useStore.getState().spools, sp = alle.find((x) => x.id === it.spoolId) ?? alle.find((x) => eintragFuer(x, [{ ...it, done: false }])); if (!sp) return;
  const n = offer(`${sp.label} gekauft`, 'Neue Rolle wie diese anlegen', () => { dropNotice(n); merkeVorlage(sp); useStore.getState().openSheet({ kind: 'spule' }); });
  const off = useStore.subscribe(() => { if (currentNotice()?.id !== n) off(); else if (!gekauft()) { dropNotice(n); off(); } });   // (the tick was taken back: nothing was bought)
}
