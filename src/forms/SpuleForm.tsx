import { useState } from 'react';
import { useStore } from '../store';
import { Sheet } from '../ui/Sheet';
import { Rollendetail } from '../ui/Filamentrolle';
import { Field } from '../ui/Glass';
import { COLOR_REFS, DRYING_PROFILES, type Spool } from '../types';
import { id, nowIso, fmtDate } from '../lib/format';
import { ISpool, ITrash } from '../ui/Icons';
import { Zahlfeld } from '../ui/Zahlfeld';
import { zahl } from '../lib/zahl';
import { trockenprofile, rollenname } from '../lib/rollenform';

const MATS = ['PLA', 'PETG', 'ABS', 'ASA', 'TPU', 'PA', 'PC'];
const blank = (): Spool => ({ id: id('s'), label: '', material: 'PLA', brand: '', colorName: '', colorHex: '#4a90d9', initialGrams: 1000, remainingGrams: 1000, reservedGrams: 0, location: '', price: undefined, openedAt: undefined });

export function SpuleForm({ spoolId }: { spoolId?: string }) {
  const s = useStore();
  const existing = spoolId ? s.spools.find((x) => x.id === spoolId) : undefined;
  const [d, setD] = useState<Spool>(existing ?? blank());
  const [book, setBook] = useState(''); const [note, setNote] = useState(''); const [dry, setDry] = useState('');
  // the drying profiles of the stored material; none fits (ABS, ASA): no profile is offered, never one of another material
  const profile = existing ? trockenprofile(existing.material, DRYING_PROFILES) : []; const pr = profile.find((x) => x.name === dry) ?? profile[0];
  const label = d.label.trim() || rollenname(d.material, d.colorName, d.colorHex);   // an empty name is made of material and colour
  const gramm = zahl(book);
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
      foot={<><button className="btn btn--primary" onClick={save}>Speichern</button><button className="btn btn--ghost" onClick={close}>Abbrechen</button>{existing ? <button className="btn btn--ghost btn--danger" style={{ marginLeft: 'auto' }} aria-label="Rolle löschen" title="Rolle löschen" onClick={() => { if (confirm(`Rolle „${existing.label}“ löschen? Sie wird auch aus AMS-Slots und dem Materialbedarf der Projekte entfernt.`)) { s.deleteSpool(existing.id); close(); } }}><ITrash width={13} height={13} /> Löschen</button> : null}</>}>
      {existing ? (
        <div className="col" style={{ gap: 6 }}>
          <Rollendetail spool={existing} />
          {usedBy.length ? <span className="xs muted">Eingeplant in: {usedBy.map((p) => p.name).join(', ')}</span> : null}
          <div className="row" style={{ gap: 6 }}>
            <input className="input" type="number" min={1} style={{ width: 90 }} placeholder="Gramm" aria-label="Verbrauch in Gramm" value={book} onChange={(e) => setBook(e.target.value)} />
            <input className="input grow" placeholder="Wofür? (optional)" aria-label="Wofür? (optional)" value={note} onChange={(e) => setNote(e.target.value)} />
            <button className="btn btn--sm tippziel" disabled={!(gramm !== undefined && gramm > 0)} onClick={() => { if (!(gramm !== undefined && gramm > 0)) return; s.bookConsumption(existing.id, gramm, note || undefined); setBook(''); setNote(''); setD({ ...d, remainingGrams: Math.max(0, d.remainingGrams - gramm) }); }}>Verbrauch buchen</button>
          </div>
          <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
            <select data-sofort className="select wahl-klein" style={{ width: 'auto' }} aria-label="Trocknungsprofil" value={pr?.name ?? ''} disabled={!pr} onChange={(e) => setDry(e.target.value)}>{pr ? null : <option value="">kein Profil für {existing.material}</option>}{profile.map((x) => <option key={x.name} value={x.name}>{x.name} · {x.temp} °C / {x.hours} h</option>)}</select>
            <button className="btn btn--sm tippziel" disabled={!pr} onClick={() => { if (!pr) return; const dryer = s.devices.find((x) => x.kind === 'trockner'); s.addTask({ title: `${existing.label} aus dem Trockner holen (${pr.temp} °C, ${pr.hours} h)`, kind: 'trocknung', deviceId: dryer?.id, due: new Date(Date.now() + pr.hours * 3600_000).toISOString() }); s.upsertSpool({ ...existing, location: dryer?.name ?? 'Trockner' }); setD({ ...d, location: dryer?.name ?? 'Trockner' }); s.toast(`Trocknung geplant: ${pr.temp} °C, ${pr.hours} h`); }}>Trocknung starten</button>
            <button className="btn btn--sm btn--ghost tippziel" onClick={() => { s.markDried(existing.id); setD({ ...d, lastDriedAt: nowIso() }); }}>Trocknung erfasst</button>
            <span className="xs muted">{existing.lastDriedAt ? `zuletzt getrocknet ${fmtDate(existing.lastDriedAt)}` : 'noch nie getrocknet'}{pr?.note ? ` · ${pr.note}` : ''}</span>
            {!pr ? <span className="xs muted grund trocken-grund" role="status">Für {existing.material} ist kein Trocknungsprofil hinterlegt. Eine eigene Trocknung hältst du mit „Trocknung erfasst“ fest.</span> : null}
          </div>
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
      <Field label="Nachbestell-Link"><input className="input" value={d.reorderUrl ?? ''} onChange={(e) => upd({ reorderUrl: e.target.value })} placeholder="https://…" /></Field>
    </Sheet>
  );
}
