import { useEffect, useRef, useState } from 'react';
import { useStore } from '../store';
import { Sheet } from '../ui/Sheet';
import { Rollendetail } from '../ui/Filamentrolle';
import { Field } from '../ui/Glass';
import { COLOR_REFS, DRYING_PROFILES, type Spool } from '../types';
import { id, nowIso, fmtDate, fmtDuration, fmtGrams, fmtTime, mehr, resultLabel } from '../lib/format';
import { ISpool, ITrash } from '../ui/Icons';
import { Zahlfeld } from '../ui/Zahlfeld';
import { zahl } from '../lib/zahl';
import { trockenprofile, rollenname } from '../lib/rollenform';
import { trocknende } from '../lib/material';
import { rollenleben, trockenstand } from '../lib/rollensuche';
import { leseVorlage, loescheVorlage } from '../lib/rollenvorlage';
import { useNow } from '../lib/time';
import { dropNotice, offer } from '../lib/notice';

const MATS = ['PLA', 'PETG', 'ABS', 'ASA', 'TPU', 'PA', 'PC'];
const blank = (): Spool => {
  const neu: Spool = { id: id('s'), label: '', material: 'PLA', brand: '', colorName: '', colorHex: '#4a90d9', initialGrams: 1000, remainingGrams: 1000, reservedGrams: 0, location: '', price: undefined, openedAt: undefined };
  // „Neue Rolle wie diese“ (a bought entry of the shopping list): what the old spool was, as a full new one
  const wie = leseVorlage(); if (!wie) return neu;
  return { ...neu, label: wie.label, material: wie.material, brand: wie.brand, colorName: wie.colorName, colorHex: wie.colorHex, initialGrams: wie.initialGrams, remainingGrams: wie.initialGrams, location: wie.location, price: wie.price, profile: wie.profile, reorderUrl: wie.reorderUrl };
};

export function SpuleForm({ spoolId }: { spoolId?: string }) {
  const s = useStore();
  const existing = spoolId ? s.spools.find((x) => x.id === spoolId) : undefined;
  const [d, setD] = useState<Spool>(() => existing ?? blank());
  useEffect(() => loescheVorlage, []);   // the pattern of „Neue Rolle wie diese“ is for this one form
  const [frage, setFrage] = useState<'' | 'loeschen' | 'trocknen'>('');
  const now = useNow('minute').getTime();
  const [book, setBook] = useState(''); const [note, setNote] = useState(''); const [dry, setDry] = useState('');
  // the drying profiles of the stored material; none fits (ABS, ASA): no profile is offered, never one of another material
  const profile = existing ? trockenprofile(existing.material, DRYING_PROFILES) : []; const pr = profile.find((x) => x.name === dry) ?? profile[0];
  const label = d.label.trim() || rollenname(d.material, d.colorName, d.colorHex);   // an empty name is made of material and colour
  const gramm = zahl(book);
  // more than the spool holds is not booked: the reason stands beside the button
  const rest = existing?.remainingGrams ?? 0; const zuViel = gramm !== undefined && gramm > rest;
  const buchbar = gramm !== undefined && gramm > 0 && !zuViel;
  const lauf = existing ? trocknende(s.tasks).get(existing.id) : undefined;                    // the open drying of this spool
  const stand = lauf?.due ? trockenstand(lauf.createdAt, lauf.due, now) : undefined;
  const imDruck = existing ? s.prints.find((p) => p.spoolId === existing.id && p.status === 'läuft') : undefined;
  const drucke = existing ? s.prints.filter((p) => p.spoolId === existing.id).length : 0;
  const leben = existing ? rollenleben(existing, s.prints) : undefined;   // the prints that drew from this spool, the newest first
  const angebot = useRef(0);   // the hint „… ist leer · Als aufgebraucht ablegen“ of this sheet: it goes when the step was taken here
  useEffect(() => { if (rest > 0 && angebot.current) { dropNotice(angebot.current); angebot.current = 0; } }, [rest]);   // the booking was taken back: the spool is not empty
  const ablegen = () => { if (!existing) return; if (angebot.current) dropNotice(angebot.current); s.retireSpool(existing.id); close(); };
  const buchen = () => {
    if (!existing || !buchbar || gramm === undefined) return;
    s.bookConsumption(existing.id, gramm, note || undefined); setBook(''); setNote(''); setD({ ...d, remainingGrams: Math.max(0, d.remainingGrams - gramm) });
    if (gramm >= rest && !existing.emptiedAt) { const sid = existing.id; angebot.current = offer(`${existing.label} ist leer`, 'Als aufgebraucht ablegen', () => { const st = useStore.getState(); if (st.spools.some((x) => x.id === sid && x.remainingGrams <= 0 && !x.emptiedAt)) st.retireSpool(sid); }); }
  };
  const trocknen = () => { if (!existing || !pr) return; if (imDruck && frage !== 'trocknen') { setFrage('trocknen'); return; } setFrage(''); s.startDrying(existing.id, pr); };
  const loeschen = () => { if (!existing) return; if (drucke && frage !== 'loeschen') { setFrage('loeschen'); return; } s.deleteSpool(existing.id); close(); };
  const [touched, setTouched] = useState<(keyof Spool)[]>([]);
  const upd = (p: Partial<Spool>) => { setD({ ...d, ...p }); setTouched((t) => [...new Set([...t, ...(Object.keys(p) as (keyof Spool)[])])]); };
  const close = () => s.closeSheet();
  const save = () => {
    // nur die hier geänderten Felder übernehmen: Bestand, Reservierung und Trocknung können sich inzwischen geändert haben (Buchung, Druck, Konto)
    const fresh = useStore.getState().spools.find((x) => x.id === d.id);
    const next: Spool = fresh ? { ...fresh, ...(Object.fromEntries(touched.map((k) => [k, d[k]])) as Partial<Spool>) } : d;
    const initial = Math.max(1, Number(next.initialGrams) || 1000);
    s.upsertSpool({ ...next, label, initialGrams: initial, remainingGrams: Math.min(initial, Math.max(0, Number(next.remainingGrams) || 0)), reservedGrams: Math.max(0, next.reservedGrams || 0), reorderUrl: next.reorderUrl?.trim() || undefined });
    close(); s.toast(fresh ? 'Rolle gespeichert' : `Rolle „${label}“ angelegt`);
  };
  const usedBy = s.projects.filter((p) => !p.archivedAt && p.requiredSpools.some((r) => r.spoolId === d.id));
  return (
    <Sheet title={existing ? existing.label : 'Neue Rolle'} icon={<ISpool />} onClose={close}
      foot={<><button className="btn btn--primary" onClick={save}>Speichern</button><button className="btn btn--ghost" onClick={close}>Abbrechen</button>{existing ? <button className="btn btn--ghost btn--danger" style={{ marginLeft: 'auto' }} aria-label="Rolle löschen" title="Rolle löschen" onClick={loeschen}><ITrash width={13} height={13} /> Löschen</button> : null}</>}>
      {existing ? (
        <div className="col" style={{ gap: 6 }}>
          <Rollendetail spool={existing} />
          {usedBy.length ? <span className="xs muted">Eingeplant in: {usedBy.map((p) => p.name).join(', ')}</span> : null}
          {leben && leben.drucke.length ? <details className="rollenetikett rollenleben">
            <summary>{mehr(leben.drucke.length, 'Druck', 'Drucke')} von dieser Rolle · {fmtGrams(leben.summe)}</summary>
            <ul>{leben.drucke.map((p) => { const projekt = s.projects.find((x) => x.id === p.projectId)?.name; const zeile = <><span className="rollenleben__tag">{p.finishedAt ? fmtDate(p.finishedAt) : '–'}</span><span className="rollenleben__name ellipsis">{p.name}{projekt ? <span className="muted"> · {projekt}</span> : null}</span><span className="rollenleben__g">{fmtGrams(p.gramsUsed ?? 0)}</span><span className="rollenleben__erg muted">{p.result ? resultLabel(p.result) : p.status}</span></>;
              // a tap opens the print; with unsaved entries in this form the row only tells (the other sheet would take their place)
              return <li key={p.id}>{touched.length ? <span className="rollenleben__zeile">{zeile}</span> : <button type="button" className="rollenleben__zeile" onClick={() => s.openSheet({ kind: 'druck', printId: p.id })}>{zeile}</button>}</li>; })}</ul>
            {leben.reicht !== undefined && leben.letzter && rest > 0 && !existing.emptiedAt ? <p className="rollenleben__reicht">{leben.reicht >= 1 ? `Der freie Rest reicht noch für etwa ${mehr(leben.reicht, 'Druck', 'Drucke')} wie den letzten (${fmtGrams(leben.letzter)}).` : `Für einen Druck wie den letzten (${fmtGrams(leben.letzter)}) reicht der freie Rest nicht mehr.`}</p> : null}
          </details> : null}
          {existing.emptiedAt ? <div className="rollenfrage" role="status"><p>Aufgebraucht seit {fmtDate(existing.emptiedAt)}. Die Rolle zählt nicht mehr zum Bestand, ihre Drucke behalten sie.</p><button className="btn btn--sm tippziel" onClick={() => s.retireSpool(existing.id, false)}>Wieder in den Bestand</button></div> : null}
          {!existing.emptiedAt && rest <= 0 ? <div className="rollenfrage" role="status"><p>Die Rolle ist leer. Als aufgebraucht verschwindet sie aus Listen und Auswahlfeldern; ihre Drucke und Zahlen bleiben.</p><button className="btn btn--sm btn--primary tippziel" onClick={ablegen}>Als aufgebraucht ablegen</button></div> : null}
          {frage === 'loeschen' ? <div className="rollenfrage" role="alertdialog" aria-label="Rolle löschen"><p>{mehr(drucke, 'Druck nennt', 'Drucke nennen')} diese Rolle. Gelöscht fehlt dort das Filament, und die Materialkosten rechnen mit einem Schätzwert.{existing.emptiedAt ? '' : ' Als aufgebraucht bleibt alles erhalten.'}</p>{existing.emptiedAt ? null : <button className="btn btn--sm btn--primary tippziel" onClick={ablegen}>Als aufgebraucht ablegen</button>}<button className="btn btn--sm btn--danger tippziel" onClick={loeschen}>Trotzdem löschen</button><button className="btn btn--sm btn--ghost tippziel" onClick={() => setFrage('')}>Abbrechen</button></div> : null}
          {rest > 0 && !existing.emptiedAt ? <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
            <input className="input" type="number" min={1} max={rest} style={{ width: 90 }} placeholder="Gramm" aria-label="Verbrauch in Gramm" aria-describedby={zuViel ? 'rolle-zuviel' : undefined} aria-invalid={zuViel || undefined} value={book} onChange={(e) => setBook(e.target.value)} />
            <input className="input grow" placeholder="Wofür? (optional)" aria-label="Wofür? (optional)" value={note} onChange={(e) => setNote(e.target.value)} />
            <button className="btn btn--sm tippziel" disabled={!buchbar} onClick={buchen}>Verbrauch buchen</button>
            {zuViel ? <span className="xs grund rollengrund" id="rolle-zuviel" role="status">Auf der Rolle sind nur {fmtGrams(rest)}.</span> : null}
          </div> : null}
          {rest > 0 && !existing.emptiedAt ? (lauf ? <div className="row rollentrocknet" style={{ gap: 6, flexWrap: 'wrap' }}>
            <span className="rollentrocknung grow"><span>{stand && stand.restMin > 0 ? `Trocknet bis ${lauf.due ? fmtTime(lauf.due) : ''} · noch ${fmtDuration(stand.restMin)}` : 'Fertig getrocknet · aus dem Trockner holen'}</span><i aria-hidden="true"><i style={{ width: Math.round((stand?.anteil ?? 1) * 100) + '%' }} /></i></span>
            <button className="btn btn--sm tippziel" onClick={() => s.toggleTask(lauf.id)}>Fertig getrocknet</button>
            <button className="btn btn--sm btn--ghost tippziel" onClick={() => s.deleteTask(lauf.id)}>Trocknung abbrechen</button>
          </div> : <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
            <select data-sofort className="select wahl-klein" style={{ width: 'auto' }} aria-label="Trocknungsprofil" value={pr?.name ?? ''} disabled={!pr} onChange={(e) => setDry(e.target.value)}>{pr ? null : <option value="">kein Profil für {existing.material}</option>}{profile.map((x) => <option key={x.name} value={x.name}>{x.name} · {x.temp} °C / {x.hours} h</option>)}</select>
            <button className="btn btn--sm tippziel" disabled={!pr} onClick={trocknen}>{frage === 'trocknen' ? 'Trotzdem starten' : 'Trocknung starten'}</button>
            <button className="btn btn--sm btn--ghost tippziel" onClick={() => { s.markDried(existing.id); setD({ ...d, lastDriedAt: nowIso() }); s.toast('Trocknung erfasst'); }}>Trocknung erfasst</button>
            <span className="xs muted">{existing.lastDriedAt ? `zuletzt getrocknet ${fmtDate(existing.lastDriedAt)}` : 'noch nie getrocknet'}{pr?.note ? ` · ${pr.note}` : ''}</span>
            {frage === 'trocknen' && imDruck ? <span className="xs grund rollengrund" role="status">Die Rolle steckt im laufenden Druck „{imDruck.name}“. Nimm sie erst nach dem Druck heraus, oder starte trotzdem. <button className="btn btn--sm btn--ghost" onClick={() => setFrage('')}>Doch nicht</button></span> : null}
            {!pr ? <span className="xs muted grund trocken-grund" role="status">Für {existing.material} ist kein Trocknungsprofil hinterlegt. Eine eigene Trocknung hältst du mit „Trocknung erfasst“ fest.</span> : null}
          </div>) : null}
          <div className="hr" />
        </div>
      ) : null}
      <Field label="Bezeichnung"><input className="input" value={d.label} onChange={(e) => upd({ label: e.target.value })} placeholder="z. B. PETG Schwarz #3" autoFocus={!existing} aria-describedby="rolle-name-hilfe" />{!d.label.trim() ? <span className="xs muted" id="rolle-name-hilfe">Bleibt das Feld leer, heißt die Rolle „{label}“.</span> : null}</Field>
      <div className="grid2">
        <Field label="Material"><select className="select" value={d.material} onChange={(e) => upd({ material: e.target.value })}>{[...new Set([...MATS, d.material])].map((m) => <option key={m}>{m}</option>)}</select></Field>
        <Field label="Marke"><input className="input" value={d.brand} onChange={(e) => upd({ brand: e.target.value })} /></Field>
        <Field label="Farbe"><div className="row"><input type="color" value={d.colorHex} onChange={(e) => upd({ colorHex: e.target.value })} style={{ width: 36, height: 32, border: 0, background: 'none' }} /><input className="input" value={d.colorName} onChange={(e) => upd({ colorName: e.target.value })} placeholder="z. B. Eisblau" aria-label="Farbname" /></div><select className="select feld-klein" style={{ marginTop: 4 }} aria-label="Herstellerfarbe" value="" onChange={(e) => { const c = COLOR_REFS.find((x) => x.hex === e.target.value); if (c) upd({ colorHex: c.hex, colorName: c.name }); }}><option value="">Herstellerfarbe …</option>{COLOR_REFS.map((c) => <option key={c.hex} value={c.hex}>{c.name}</option>)}</select></Field>
        <Field label="Lagerort"><input className="input" value={d.location} onChange={(e) => upd({ location: e.target.value })} placeholder="z. B. Regal A1" /></Field>
        <Field label="Gewicht neu (g)"><Zahlfeld min={1} value={d.initialGrams} leer={0} onChange={(n) => upd({ initialGrams: n ?? 0 })} /></Field>
        <Field label="Restmenge (g)"><Zahlfeld min={0} value={d.remainingGrams} leer={0} onChange={(n) => upd({ remainingGrams: n ?? 0 })} /></Field>
        <Field label="Preis (€)"><Zahlfeld step="0.1" min={0} value={d.price} onChange={(n) => upd({ price: n })} /></Field>
        <Field label="Geöffnet am"><input className="input" type="date" value={d.openedAt ? d.openedAt.slice(0, 10) : ''} onChange={(e) => upd({ openedAt: e.target.value ? new Date(e.target.value).toISOString() : undefined })} /></Field>
      </div>
      <Field label="Druckprofil"><input className="input" value={d.profile ?? ''} onChange={(e) => upd({ profile: e.target.value })} placeholder="z. B. PETG 0,2 mm, 240 °C" /></Field>
      <Field label="Eigene Erfahrungen"><textarea className="textarea" value={d.notes ?? ''} onChange={(e) => upd({ notes: e.target.value })} /></Field>
      <Field label="Nachbestell-Link"><div className="row rollenlink"><input className="input grow" type="url" inputMode="url" value={d.reorderUrl ?? ''} onChange={(e) => upd({ reorderUrl: e.target.value })} placeholder="https://…" />{/^https?:\/\/\S+$/i.test((d.reorderUrl ?? '').trim()) ? <a className="btn btn--sm tippziel" href={(d.reorderUrl ?? '').trim()} target="_blank" rel="noreferrer noopener">Nachbestellen ↗</a> : null}</div></Field>
    </Sheet>
  );
}
