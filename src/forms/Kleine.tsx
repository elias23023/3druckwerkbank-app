import { WartungFeld } from '../ui/Wartung';
import { druckhistorie } from '../lib/druckplan';
import { geraetReiter } from '../lib/wartungsplan';
import { Druckertagebuch } from '../ui/Druckertagebuch';
import { useBambu, bambuFor } from '../lib/bambu';
import { BambuKarte, BambuWerte, BambuAmsFeld, BambuAuftraege } from '../ui/BambuLive';
import { useState } from 'react';
import { useStore, printProgress, printRemainingMin, availableGrams } from '../store';
import { waehlbar, rollenwahlname } from '../lib/rollensuche';
import { Sheet } from '../ui/Sheet';
import { Field, Progress, Seg, Stat } from '../ui/Glass';
import { CALIBRATIONS, type Project, type Spool, type VersionStatus } from '../types';
import { fmtDate, fmtDuration, fmtEur, fmtGrams, fmtNum, fmtTime, mehr, resultLabel } from '../lib/format';
import { useNow } from '../lib/time';
import { navigate } from '../router';
import { IPrinter, IGit, IArchive } from '../ui/Icons';
import { DeviceIcon } from './GeraetForm';
import { Zahlfeld } from '../ui/Zahlfeld';
import { zahl, ganz } from '../lib/zahl';
import { verbrauchVorschlag, rolleLeerSatz, druckStunden, druckKwh, druckerVon, druckMaterialEur, nochmal, druckStatusWort, type Ausgang } from '../lib/buchung';
import { projektBedarf, druckVorschlag } from '../lib/bedarf';
import { druckplan, rolleWaehlen } from '../lib/druckplan';
import { wieGemeldet } from '../lib/naechsterSchritt';
import { druckzeilen, laeufe, laufWort } from '../lib/tagwerk';
import { bieteMeilenstein } from '../ui/fortschritt';
import { Materialfalte } from '../ui/Materialrat';

type GeraetTab = 'stand' | 'wartung' | 'verlauf';
const GERAET_TABS: { v: GeraetTab; l: string }[] = [{ v: 'stand', l: 'Stand' }, { v: 'wartung', l: 'Wartung' }, { v: 'verlauf', l: 'Verlauf' }];

/** (round 3) The sheet of a device in three parts instead of two screens of everything: what it does now, its maintenance, what it did.
 *  It opens on „Wartung“ when a point is overdue or due today. The running print stands once: in the live card where the printer reports, else as one block. */
export function GeraetSheet({ deviceId }: { deviceId: string }) {
  const s = useStore(); const now = useNow(10_000); const bambu = useBambu();
  const [pick, setPick] = useState<GeraetTab | undefined>();
  // (fix) the opening tab is decided ONCE: ticking the last due point (or midnight) must not flip the open sheet to another tab
  const [auto] = useState<GeraetTab>(() => geraetReiter(useStore.getState().devices.find((x) => x.id === deviceId), Date.now()));
  const [kal, setKal] = useState(false);
  const d = s.devices.find((x) => x.id === deviceId); if (!d) return null;
  const t = Math.max(now.getTime(), Date.now());   // (the clock ticks every ten seconds: what was booked or ticked since then counts too)
  const job = wieGemeldet(s.prints, laeufe(s, t, bambu.devices)).find((p) => p.printerId === d.id && p.status === 'läuft');   // (while the printer still works on it there is no result to book)
  const verlauf = druckhistorie(s.prints, t, { printerId: d.id });
  const parent = d.parentId ? s.devices.find((x) => x.id === d.parentId) : undefined;
  const bd = d.kind === 'drucker' && bambu.linked ? bambuFor(bambu, d) : undefined;
  const inWeek = () => new Date(Date.now() + 7 * 86400_000).toISOString();
  const offen = d.maintenance.filter((m) => !m.done);
  const tabs = d.kind === 'werkzeug' ? [] : GERAET_TABS.filter((x) => x.v !== 'verlauf' || d.kind === 'drucker');
  const tab: GeraetTab = pick && tabs.some((x) => x.v === pick) ? pick : tabs.length ? auto : 'stand';
  // what the printer did since its maintenance was last ticked (the totals of the idea „Druckertagebuch“)
  const zuletzt = d.maintenance.reduce((m, x) => Math.max(m, x.doneAt ? Date.parse(x.doneAt) || 0 : 0), 0);
  const seit = zuletzt ? verlauf.rows.filter((r) => r.at >= zuletzt && r.result !== 'abgebrochen') : [];
  const seitGut = seit.filter((r) => r.result === 'erfolg').length;
  const gedruckt = verlauf.rows.length - verlauf.counts.abgebrochen;
  const minuten = (n: number) => fmtNum(n, Number.isInteger(n) ? 0 : 1);
  return (
    <Sheet title={d.model ? `${d.name} · ${d.model}` : d.name} icon={<DeviceIcon kind={d.kind} />} onClose={s.closeSheet} sofort
      foot={<>{job?.resultDue ? <button className="btn btn--primary" onClick={() => s.openSheet({ kind: 'druck', printId: job.id })}>Ergebnis buchen</button> : null}<button className={`btn${job?.resultDue ? '' : ' btn--primary'}`} onClick={() => s.openSheet({ kind: 'geraetForm', deviceId: d.id })}>Bearbeiten</button><button className="btn" data-lesen="frei" onClick={() => s.openSheet({ kind: 'geraete', tab: d.kind === 'werkzeug' ? 'werkzeuge' : 'geraete' })}>Alle Geräte</button></>}>
      {tabs.length ? <div className="tabs geraet-tabs">{tabs.map((x) => <button key={x.v} type="button" aria-pressed={tab === x.v} className={tab === x.v ? 'on' : ''} onClick={() => setPick(x.v)}>{x.l}{x.v === 'wartung' && offen.length ? ` · ${fmtNum(offen.length)}` : ''}</button>)}</div> : null}
      {tab === 'stand' ? <>
        <div className="grid3"><Stat value={d.status} label="Status" />{d.kind === 'werkzeug' ? <Stat value={d.location || '–'} label="Ort" /> : <Stat value={`${fmtNum(d.hoursTotal)} h`} label="Betriebsstunden" />}{d.kind === 'drucker' ? <Stat value={d.nozzle ?? '–'} label="Düse" /> : d.kind === 'ams' ? <Stat value={parent?.name ?? '–'} label="Drucker" /> : null}</div>
        <p className="small muted">{[d.location ? `Standort: ${d.location}` : '', d.wattage ? `≈ ${d.wattage} W im Druck` : '', d.notes ?? ''].filter(Boolean).join(' · ') || 'Noch keine weiteren Angaben. Über „Bearbeiten“ ergänzen.'}</p>
        {bd ? <Field label="Live vom Drucker (Bambu-Cloud)"><BambuKarte b={bambu} d={bd} kompakt /><BambuWerte l={bd.live} /></Field> : null}
        {job && bd ? <button className="btn btn--sm" data-lesen="frei" style={{ alignSelf: 'flex-start' }} onClick={() => s.openSheet({ kind: 'druck', printId: job.id })}>{job.resultDue ? 'Ergebnis buchen' : 'Druck ansehen'}</button> : null}
        {job && !bd ? <div className="col" style={{ gap: 4 }}><b className="small">{job.resultDue ? 'Wartet auf Ergebnis' : 'Läuft'}: {job.name}</b><Progress value={printProgress(job, t) * 100} /><span className="xs muted">{job.resultDue ? 'Druckzeit abgelaufen, Ergebnis noch nicht gebucht' : `noch ${fmtDuration(printRemainingMin(job, t))} (Schätzung aus der Druckzeit)`}</span><button className="btn btn--sm" data-lesen="frei" style={{ alignSelf: 'flex-start' }} onClick={() => s.openSheet({ kind: 'druck', printId: job.id })}>{job.resultDue ? 'Ergebnis buchen' : 'Druck ansehen'}</button></div> : null}
        {bd?.live?.ams?.length || bd?.live?.ext ? <Field label="Rollen im AMS (vom Drucker gemeldet)"><BambuAmsFeld d={bd} /></Field> : null}
        {d.slots ? (
          <Field label="Slots · Rolle zuweisen">
            {s.spools.length === 0 ? <span className="xs muted">Noch keine Rollen angelegt. Rollen legst du in der Welt „Material“ an.</span> : null}
            {d.slots.map((sl) => { const sp = s.spools.find((x) => x.id === sl.spoolId); return (
              <div key={sl.index} className="row small"><span className="pill xs">Slot {sl.index}</span><span className="swatch" style={{ background: sp?.colorHex ?? 'transparent', width: 16, height: 16 }} />
                <select className="select" value={sp ? sl.spoolId : ''} aria-label={`Rolle in Slot ${sl.index}`} onChange={(e) => s.assignSlot(d.id, sl.index, e.target.value || undefined)}><option value="">leer</option>{waehlbar(s.spools, sl.spoolId).map((x) => <option key={x.id} value={x.id}>{rollenwahlname(x)} ({fmtGrams(availableGrams(x))})</option>)}</select></div>
            ); })}
          </Field>
        ) : null}
        {d.kind === 'drucker' && bd ? <p className="xs faint">Der Live-Stand kommt aus der Bambu-Cloud und wird nur gelesen: Gesteuert wird nichts, das Ergebnis eines Drucks buchst du weiter selbst.</p> : d.kind === 'drucker' ? <p className="xs faint">Es besteht keine Verbindung zum Drucker. Der Fortschritt wird aus der geschätzten Druckzeit berechnet, das Ergebnis buchst du selbst.</p> : null}
      </> : null}
      {tab === 'wartung' ? <>
        <WartungFeld d={d} />
        {d.kind === 'drucker' ? <div className="col" style={{ gap: 6 }}>
          <button type="button" className="link xs" style={{ alignSelf: 'flex-start' }} aria-expanded={kal} onClick={() => setKal(!kal)}>{kal ? 'Kalibrierungen ausblenden' : '+ Kalibrierung einplanen'}</button>
          {kal ? <><span className="xs muted">Fällig in einer Woche, mit der Referenzzeit des Herstellers.</span><div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>{CALIBRATIONS.map((c) => <button key={c.title} type="button" className="btn btn--sm" onClick={() => { s.addMaintenance(d.id, `${c.title} (≈ ${minuten(c.minutes)} min)`, inWeek()); s.toast('Kalibrierung eingeplant'); }}>+ {c.title} · {minuten(c.minutes)} min</button>)}</div></> : null}
        </div> : null}
      </> : null}
      {tab === 'verlauf' ? <>
        {verlauf.rows.length === 0 ? <p className="small muted">Noch kein Druck auf diesem Drucker gebucht. Sobald du ein Ergebnis buchst, steht er hier.</p> : <>
          <div className="grid3"><Stat value={gedruckt} label={gedruckt === 1 ? 'Druck' : 'Drucke'} /><Stat value={fmtDuration(verlauf.minutes)} label="Druckzeit (Soll)" /><Stat value={verlauf.success !== undefined ? `${verlauf.success} %` : '–'} label="gelungen" /></div>
          {zuletzt ? <p className="small muted">Seit der letzten Wartung am {fmtDate(new Date(zuletzt).toISOString())}: {seit.length ? `${fmtDuration(seit.reduce((n, r) => n + druckStunden(r.job) * 60, 0))} · ${fmtGrams(seit.reduce((n, r) => n + Math.max(0, r.job.gramsUsed ?? (r.result === 'abgebrochen' ? 0 : r.job.gramsPlanned) ?? 0), 0))} · ${seitGut} von ${fmtNum(seit.length)} gelungen` : 'noch nichts gedruckt'}</p> : null}
          <Druckertagebuch d={d} prints={s.prints} now={t} />
          <Field label="Letzte Drucke">{verlauf.rows.slice(0, 8).map(({ job: p, result }) => <div key={p.id} className="row small"><span className={`pill xs ${result === 'erfolg' ? 'pill--ok' : result === 'fehldruck' ? 'pill--bad' : 'pill--warn'}`}>{result === 'abgebrochen' ? 'Abbruch' : result === 'offen' ? 'ohne Ergebnis' : resultLabel(result)}</span><span className="grow ellipsis">{p.name}</span><span className="xs muted">{fmtDate(p.finishedAt)}</span></div>)}{verlauf.rows.length > 8 ? <span className="xs muted">Alle {fmtNum(verlauf.rows.length)} stehen im Druckplan unter „Historie“.</span> : null}</Field>
        </>}
        {bd?.recent?.length ? <Field label="Letzte Aufträge (Bambu-Cloud)"><BambuAuftraege b={bambu} d={bd} printerId={d.id} /></Field> : null}
      </> : null}
    </Sheet>
  );
}

type Ergebnis = Ausgang;
const ERGEBNISSE: Ergebnis[] = ['erfolg', 'nacharbeit', 'fehldruck', 'abgebrochen'];
const ERGEBNIS_KURZ: Record<Ergebnis, string> = { erfolg: 'Erfolg', nacharbeit: 'Nacharbeit', fehldruck: 'Fehldruck', abgebrochen: 'Abgebrochen' };
const ERGEBNIS_FARBE: Record<Ergebnis, string> = { erfolg: '#4ccf7a', nacharbeit: '#ffb547', fehldruck: '#ff6b6b', abgebrochen: '#8a8f96' };   // (the status colours of the devices: STATUS_COLOR)

export function DruckSheet({ printId, wahl: zuerst }: { printId: string; wahl?: 'abgebrochen' }) {
  const s = useStore(); const now = useNow(10_000); const meldungen = useBambu().devices;
  const p = s.prints.find((x) => x.id === printId);
  const [gramsIn, setGrams] = useState<string | null>(null);
  // nothing is chosen for the user: a result is booked with two taps (the cancel buttons open the sheet with „Abgebrochen“ chosen)
  const [wahl, setWahl] = useState<Ergebnis | null>(p?.status === 'läuft' ? zuerst ?? null : null);
  // the grams the field proposes: the plan for a print that came out, the share of the plan by the elapsed time for one that
  // failed or was cancelled; fixed at the moment of the choice, and only until the user types a number of their own
  const [vorschlag, setVorschlag] = useState<number | null>(() => (p && p.status === 'läuft' && zuerst ? verbrauchVorschlag(p, zuerst, Date.now()) : null));
  if (!p) return null;
  const pr = s.projects.find((x) => x.id === p.projectId); const sp = s.spools.find((x) => x.id === p.spoolId); const dev = s.devices.find((x) => x.id === p.printerId);
  const grams = gramsIn ?? String(vorschlag ?? p.gramsPlanned);
  const typed = zahl(grams); const used = typed !== undefined && typed >= 0 ? typed : vorschlag ?? p.gramsPlanned;
  const waehle = (r: Ergebnis) => { setWahl(r); setVorschlag(verbrauchVorschlag(p, r, Date.now())); };
  // the start follows the plan of the print world (src/lib/druckplan.ts): what is locked there is locked here, with the same reason
  const slot = p.status === 'wartend' ? druckplan({ devices: s.devices, prints: s.prints, spools: s.spools }, now.getTime()).queue.find((x) => x.job.id === p.id) : undefined;
  const sperre = slot?.ready ? undefined : slot?.reason ?? 'Noch nicht an der Reihe';
  // while it runs: the numbers of every other row of this print (druckzeilen). What the printer reports counts before the estimate, also when the estimated time is over
  const zeile = p.status === 'läuft' ? druckzeilen(s, now.getTime(), meldungen).find((x) => x.print?.id === p.id) : undefined;
  const lauf = laeufe(s, now.getTime(), meldungen).find((l) => l.printId === p.id), nurZeit = laeufe(s, now.getTime()).find((l) => l.printId === p.id);
  const vomDrucker = !!lauf && (lauf.zustand !== 'druckt' || lauf.anteil !== nurZeit?.anteil || lauf.restMin !== nurZeit?.restMin);
  const leerSatz = wahl ? rolleLeerSatz(used, sp, fmtGrams) : undefined;
  const hours = p.status === 'fertig' || p.status === 'abgebrochen' ? druckStunden(p) : p.estimatedMinutes / 60;
  const kwh = druckKwh(hours, druckerVon(p, s.devices), s.settings); const matEur = sp || p.eurPerKg !== undefined ? druckMaterialEur(p.gramsUsed ?? (p.status === 'abgebrochen' ? 0 : p.gramsPlanned), p, sp) : 0;   // (a deleted spool: the price per kg the print kept)
  const wieder = pr && !pr.archivedAt && !pr.deletedAt && (p.status === 'abgebrochen' || (p.status === 'fertig' && p.result === 'fehldruck'));
  const buche = () => {
    if (!wahl) return;
    if (wahl === 'abgebrochen') s.cancelPrint(p.id, used); else { s.finishPrint(p.id, wahl, used); bieteMeilenstein(p.id); }
    s.closeSheet();
  };
  return (
    <Sheet title={p.name} icon={<IPrinter />} onClose={s.closeSheet} sofort
      foot={p.status === 'läuft' ? <>
        <button className={`btn ${wahl === 'abgebrochen' ? 'btn--danger' : 'btn--primary'}`} disabled={!wahl} onClick={buche}>{wahl === 'abgebrochen' ? 'Abbruch buchen' : wahl ? `${ERGEBNIS_KURZ[wahl]} buchen` : 'Ergebnis buchen'}</button>
        <button className="btn btn--ghost" onClick={s.closeSheet}>Abbrechen</button>
        {!wahl ? <span className="xs muted grund" role="status">Ergebnis wählen</span> : null}
      </> : p.status === 'wartend' ? <>
        {/* (another spool solves it: that is the one step here, not a locked start) */}
        {pr && !pr.archivedAt && rolleWaehlen(sperre) ? <button className="btn btn--primary" onClick={() => s.openSheet({ kind: 'neuerDruck', projectId: pr.id, aendern: p.id })}>Andere Rolle wählen</button> : <>
          {dev ? <button className="btn btn--primary" disabled={!!sperre} onClick={() => { s.startNextPrint(p.printerId); s.closeSheet(); }}>Start eintragen</button> : null}
          {pr && !pr.archivedAt ? <button className="btn" onClick={() => s.openSheet({ kind: 'neuerDruck', projectId: pr.id, aendern: p.id })}>Ändern</button> : null}</>}
        <button className="btn btn--ghost" onClick={s.closeSheet}>Abbrechen</button>
        {dev && sperre ? <span className="xs muted grund" role="status">{sperre}</span> : null}
      </> : wieder ? <>
        <button className="btn btn--primary" onClick={() => s.openSheet({ kind: 'neuerDruck', projectId: pr.id, vorlage: p.id })}>Nochmal drucken</button>
        <button className="btn btn--ghost" onClick={s.closeSheet}>Schließen</button>
      </> : undefined}>
      <div className="grid3"><Stat value={druckStatusWort(lauf ? { ...p, resultDue: false } : p, resultLabel(p.result))} label="Status" /><Stat value={fmtDuration(p.status === 'fertig' || p.status === 'abgebrochen' ? hours * 60 : p.estimatedMinutes)} label={p.status === 'fertig' || p.status === 'abgebrochen' ? 'Druckzeit' : 'Dauer'} /><Stat value={`${p.gramsUsed ?? (p.status === 'abgebrochen' ? 0 : p.gramsPlanned)} g`} label={p.booked || p.status === 'abgebrochen' ? 'verbraucht' : 'geplant'} /></div>
      {zeile ? <><Progress value={zeile.pct} /><span className="xs muted">Start {p.startedAt ? fmtTime(p.startedAt) : '–'} · {!lauf ? 'geschätzte Druckzeit abgelaufen. Bitte unten das Ergebnis buchen.' : `${Math.round(zeile.pct)} % · ${laufWort(lauf)} (${vomDrucker ? 'laut Drucker' : 'Schätzung'})`}</span></> : null}
      {p.status === 'läuft' ? (
        <div className="field ergebniswahl" role="group" aria-labelledby="ergebniswahl-titel"><label id="ergebniswahl-titel">Ergebnis buchen</label>
          <div className="pills pills--frei ergebniswahl__knoepfe">{ERGEBNISSE.map((r) => <button key={r} type="button" aria-pressed={wahl === r} className={`pill${wahl === r ? ' pill--on' : ''}`} onClick={() => waehle(r)}><i className="dot" style={{ background: ERGEBNIS_FARBE[r] }} />{ERGEBNIS_KURZ[r]}</button>)}</div>
          <div className="row small ergebniswahl__menge"><label htmlFor="ergebniswahl-menge">Verbraucht (g)</label><input id="ergebniswahl-menge" className="input" type="number" min={0} inputMode="decimal" value={grams} onChange={(e) => setGrams(e.target.value)} aria-describedby="ergebniswahl-plan" /><span className="xs muted" id="ergebniswahl-plan">geplant {p.gramsPlanned} g</span></div>
          {/* one line of fixed height: what the choice means for the stock (the row above must not jump when it appears) */}
          <span className="xs muted ergebniswahl__folge" role="status">{leerSatz ?? (wahl === 'abgebrochen' ? `Der Druck endet als abgebrochen. ${sp ? `${fmtGrams(used)} gehen von der Rolle ab.` : 'Ohne Rolle geht nichts vom Bestand ab. Die Menge steht nur am Druck.'}` : wahl === 'fehldruck' ? 'Vorschlag nach der bisherigen Druckzeit. Der Bedarf des Projekts bleibt offen.' : '')}</span>
        </div>
      ) : null}
      <div className="col small" style={{ gap: 4 }}>
        <span>{p.kind === 'test' ? 'Testdruck' : 'Finaldruck'} auf <b>{dev?.name ?? 'gelöschtem Drucker'}</b></span>
        {pr ? <span>Projekt: <button className="btn btn--sm" data-lesen="frei" onClick={() => { s.closeSheet(); navigate({ world: 'projekte', projectId: pr.id }); }}>{pr.name}</button> {p.versionId ? `· ${pr.versions.find((v) => v.id === p.versionId)?.label ?? ''}` : ''}</span> : null}
        {sp ? <span className="row" style={{ gap: 6 }}><span className="swatch" style={{ background: sp.colorHex, width: 14, height: 14 }} />{rollenwahlname(sp)}</span> : null}
        {p.notes ? <span className="muted">{p.notes}</span> : null}
        <span className="muted">≈ {fmtNum(kwh, 2)} kWh · {fmtEur(kwh * s.settings.pricePerKwh)} Strom{sp || p.eurPerKg !== undefined ? ` · ≈ ${fmtEur(matEur)} Material` : ''} (Schätzung)</span>
      </div>
      {p.status === 'wartend' ? <button className="btn btn--sm btn--ghost btn--danger tippziel" style={{ alignSelf: 'flex-start' }} onClick={() => { s.cancelPrint(p.id); s.closeSheet(); }}>Aus Warteschlange entfernen</button> : null}
    </Sheet>
  );
}

export function NeuerDruckSheet({ projectId, vorlage, aendern }: { projectId: string; vorlage?: string; aendern?: string }) {
  const p = useStore((st) => st.projects.find((x) => x.id === projectId));
  return p ? <NeuerDruckInner p={p} vorlage={vorlage} aendern={aendern} /> : null;
}
function NeuerDruckInner({ p, vorlage, aendern }: { p: Project; vorlage?: string; aendern?: string }) {
  const s = useStore();
  const projectId = p.id;
  const printers = s.devices.filter((d) => d.kind === 'drucker');
  // a waiting print that is changed: its own reservation counts as free while its fields are open
  const alt = aendern ? s.prints.find((x) => x.id === aendern && x.projectId === p.id && x.status === 'wartend') : undefined;
  const frei = (x: Spool) => availableGrams(x) + (alt && alt.spoolId === x.id ? Math.min(x.reservedGrams, alt.gramsPlanned) : 0);
  const [d, setD] = useState(() => {
    // planned again after a failed or cancelled print, or a waiting print that is changed: everything as it was (src/lib/buchung.ts)
    const von = alt ?? (vorlage ? s.prints.find((x) => x.id === vorlage && x.projectId === p.id) : undefined);
    if (von) { const n = nochmal(von, alt ? s.spools.map((x) => ({ ...x, reservedGrams: x.reservedGrams - (x.id === alt.spoolId ? Math.min(x.reservedGrams, alt.gramsPlanned) : 0) })) : s.spools, printers.map((x) => x.id)); return { name: n.name, kind: n.kind, printerId: n.printerId ?? (printers.find((x) => x.id === s.settings.defaultPrinterId) ?? printers[0])?.id ?? '', versionId: n.versionId, spoolId: n.spoolId, minutes: n.minutes as number | undefined, grams: n.grams as number | undefined }; }
    // a fresh print: the first need that is still open; its grams are what is still to be printed and not yet planned, at most what the spool holds
    const bedarf = projektBedarf(p.id, s.projects, s.spools, s.prints).filter((x) => !x.sp.emptiedAt); const b = bedarf.find((x) => x.open - x.own > 0) ?? bedarf[0];   // (a spool put away as used up is not picked for new work)
    return { name: `${p.name} ${p.versions.find((v) => v.status === 'aktuell')?.label ?? ''}`.trim(), kind: 'test' as 'test' | 'final', printerId: (printers.find((x) => x.id === s.settings.defaultPrinterId) ?? printers[0])?.id ?? '', versionId: (p.versions.find((v) => v.status === 'aktuell')?.id ?? p.versions[0]?.id) as string | undefined, spoolId: (b?.sp.id ?? waehlbar(s.spools)[0]?.id) as string | undefined, minutes: 90 as number | undefined, grams: druckVorschlag(b) as number | undefined };
  });
  const sp = s.spools.find((x) => x.id === d.spoolId);
  const short = sp && d.grams !== undefined ? frei(sp) < d.grams : false;
  const printerId = printers.some((x) => x.id === d.printerId) ? d.printerId : printers[0]?.id ?? '';
  const minutes = ganz(d.minutes, 1), grams = ganz(d.grams, 0);
  const grund = !d.name.trim() ? 'Bezeichnung fehlt' : !printerId ? 'Drucker fehlt' : minutes === undefined || (d.minutes ?? 0) < 1 ? 'Dauer in Minuten fehlt' : grams === undefined || (d.grams ?? 0) < 0 ? 'Material in Gramm fehlt' : sp?.emptiedAt ? 'Rolle wählen' : '';
  if (printers.length === 0) return (
    <Sheet title="Druck planen" icon={<IPrinter />} onClose={s.closeSheet} foot={<><button className="btn btn--primary" onClick={() => s.openSheet({ kind: 'geraetForm', deviceKind: 'drucker' })}>Drucker anlegen</button><button className="btn btn--ghost" onClick={s.closeSheet}>Später</button></>}>
      <p className="small">Für einen Druck brauchst du zuerst einen Drucker. Leg deinen Drucker mit Name und Modell an, danach kannst du Drucke planen und in die Warteschlange legen.</p>
    </Sheet>
  );
  const speichern = () => {
    if (grund || minutes === undefined || grams === undefined) return;
    const felder = { versionId: d.versionId, printerId, spoolId: sp?.id, name: d.name.trim(), kind: d.kind, estimatedMinutes: minutes, gramsPlanned: grams };
    if (alt) s.updatePrint(alt.id, felder); else s.enqueuePrint({ projectId, ...felder });
    s.closeSheet();
  };
  return (
    <Sheet title={alt ? 'Druck ändern' : vorlage ? 'Nochmal drucken' : 'Druck planen'} icon={<IPrinter />} onClose={s.closeSheet}
      foot={<><button className="btn btn--primary" disabled={!!grund} onClick={speichern}>{alt ? 'Speichern' : 'In Warteschlange'}</button><button className="btn btn--ghost" onClick={s.closeSheet}>Abbrechen</button>{grund ? <span className="xs muted grund" role="status">{grund}</span> : null}</>}>
      <Field label="Bezeichnung"><input className="input" value={d.name} maxLength={80} onChange={(e) => setD({ ...d, name: e.target.value })} /></Field>
      <Field label="Art"><Seg value={d.kind} options={[{ v: 'test', l: 'Testdruck' }, { v: 'final', l: 'Finaldruck' }]} onChange={(v) => setD({ ...d, kind: v })} /></Field>
      <div className="grid2">
        <Field label="Drucker"><select className="select" value={printerId} onChange={(e) => setD({ ...d, printerId: e.target.value })}>{printers.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></Field>
        <Field label="Version"><select className="select" value={d.versionId ?? ''} onChange={(e) => setD({ ...d, versionId: e.target.value || undefined })}><option value="">–</option>{p.versions.map((v) => <option key={v.id} value={v.id}>{v.label} ({v.status})</option>)}</select></Field>
        <Field label="Dauer (min)"><Zahlfeld min={1} value={d.minutes} onChange={(n) => setD({ ...d, minutes: n })} /></Field>
        <Field label="Material (g)"><Zahlfeld min={0} value={d.grams} onChange={(n) => setD({ ...d, grams: n })} /></Field>
      </div>
      <Field label="Rolle"><select className="select" value={sp?.id ?? ''} onChange={(e) => setD({ ...d, spoolId: e.target.value || undefined })}><option value="">ohne Rolle</option>{waehlbar(s.spools, d.spoolId).map((x) => <option key={x.id} value={x.id}>{rollenwahlname(x)}{x.emptiedAt ? '' : ` · ${fmtGrams(frei(x))} frei`}</option>)}</select></Field>
      {!sp ? <span className="xs muted">Ohne Rolle wird kein Material reserviert oder gebucht.</span> : sp.emptiedAt ? <span className="pill pill--bad xs hinweis-lang">{sp.label} ist aufgebraucht. Wähl eine andere Rolle.</span> : short ? <span className="pill pill--bad xs hinweis-lang">Nur {fmtGrams(frei(sp))} verfügbar. Alternative: {s.spools.find((x) => !x.emptiedAt && x.material === sp.material && x.id !== sp.id && frei(x) >= (d.grams ?? 0))?.label ?? 'keine passende Rolle'}</span> : <span className="xs muted">{grams === undefined ? 'Reserviert wird, was bei „Material (g)“ steht' : `${grams} g werden reserviert`}, verbraucht wird erst beim Abschluss des Drucks.</span>}
      <Materialfalte projekt={p} material={sp?.material} onRolle={(id) => setD({ ...d, spoolId: id })} />
      <p className="xs faint">Der Fortschritt läuft nach der geschätzten Dauer mit. Das Ergebnis buchst du selbst.</p>
    </Sheet>
  );
}

export function VersionSheet({ projectId, versionId }: { projectId: string; versionId?: string }) {
  const p = useStore((st) => st.projects.find((x) => x.id === projectId));
  return p ? <VersionInner p={p} versionId={versionId} /> : null;
}
function VersionInner({ p, versionId }: { p: Project; versionId?: string }) {
  const s = useStore(); const projectId = p.id;
  const ex = versionId ? p.versions.find((v) => v.id === versionId) : undefined;
  const [d, setD] = useState({ label: ex?.label ?? `v${p.versions.length + 1}`, status: (ex?.status ?? 'aktuell') as VersionStatus, changes: ex?.changes.join(', ') ?? '', dims: ex?.dims ?? '', material: ex?.material ?? '', settings: ex?.settings ?? '', notes: ex?.notes ?? '' });
  return (
    <Sheet title={ex ? `Version ${ex.label}` : 'Neue Version'} icon={<IGit />} onClose={s.closeSheet}
      foot={<><button className="btn btn--primary" disabled={!d.label.trim()} onClick={() => { const v = { label: d.label.trim(), status: d.status, changes: d.changes.split(',').map((x) => x.trim()).filter(Boolean), dims: d.dims || undefined, material: d.material || undefined, settings: d.settings || undefined, notes: d.notes || undefined }; if (ex) s.updateVersion(projectId, ex.id, v); else s.addVersion(projectId, v); s.closeSheet(); }}>Speichern</button><button className="btn btn--ghost" onClick={s.closeSheet}>Abbrechen</button>{!d.label.trim() ? <span className="xs muted grund" role="status">Bezeichnung fehlt</span> : null}</>}>
      <div className="grid2"><Field label="Bezeichnung"><input className="input" value={d.label} onChange={(e) => setD({ ...d, label: e.target.value })} /></Field><Field label="Status"><select className="select" value={d.status} onChange={(e) => setD({ ...d, status: e.target.value as VersionStatus })}><option value="aktuell">aktuell</option><option value="beste">beste</option><option value="final">final</option><option value="verworfen">verworfen</option></select></Field></div>
      <Field label="Änderungen (Komma-getrennt)"><input className="input" value={d.changes} onChange={(e) => setD({ ...d, changes: e.target.value })} placeholder="Klemmung 1,5 mm dicker, Kabelkanal" /></Field>
      <div className="grid2"><Field label="Maße"><input className="input" value={d.dims} onChange={(e) => setD({ ...d, dims: e.target.value })} placeholder="48 × 34 × 22 mm" /></Field><Field label="Material"><input className="input" value={d.material} onChange={(e) => setD({ ...d, material: e.target.value })} /></Field></div>
      <Field label="Druckeinstellungen"><input className="input" value={d.settings} onChange={(e) => setD({ ...d, settings: e.target.value })} placeholder="0,2 mm, 25 % Infill, 4 Wände" /></Field>
      <Field label="Notizen"><textarea className="textarea" value={d.notes} onChange={(e) => setD({ ...d, notes: e.target.value })} /></Field>
    </Sheet>
  );
}

export function AbschliessenSheet({ projectId }: { projectId: string }) {
  const p = useStore((st) => st.projects.find((x) => x.id === projectId));
  return p ? <AbschliessenInner p={p} /> : null;
}
function AbschliessenInner({ p }: { p: Project }) {
  const s = useStore();
  const [result, setResult] = useState(''); const [lessons, setLessons] = useState(''); const [asTemplate, setAsTemplate] = useState(false);
  const open = s.tasks.filter((t) => t.projectId === p.id && !t.done && !t.skipped).length;
  const running = s.prints.some((pr) => pr.projectId === p.id && (pr.status === 'läuft' || pr.status === 'wartend'));
  return (
    <Sheet title="Projekt abschließen" icon={<IArchive />} onClose={s.closeSheet}
      foot={<><button className="btn btn--primary" disabled={!result.trim()} onClick={() => { s.archiveProject(p.id, result.trim(), lessons.split('\n').map((x) => x.trim()).filter(Boolean)); if (asTemplate) s.setTemplate(p.id, true); s.spotlight(p.id); s.closeSheet(); navigate({ world: 'archiv' }); }}>Bewusst abschließen</button><button className="btn btn--ghost" onClick={s.closeSheet}>Noch nicht</button>{!result.trim() ? <span className="xs muted grund" role="status">Ergebnis in einem Satz fehlt</span> : null}</>}>
      <p className="small">„{p.name}“ wird abgeschlossen und ins Archiv übernommen. Es entsteht ein Bericht mit Versionen, Drucken, Material, Zeit und Kosten. Das Projekt bleibt vollständig erhalten.</p>
      {open ? <span className="pill pill--warn xs hinweis-lang">{open === 1 ? '1 offene Aufgabe bleibt offen' : `${open} offene Aufgaben bleiben offen`}</span> : null}
      {running ? <span className="pill pill--warn xs hinweis-lang">Wartende Drucke werden beim Abschluss aus der Warteschlange entfernt, ein laufender Druck bleibt bestehen</span> : null}
      <Field label="Ergebnis in einem Satz *"><input className="input" value={result} onChange={(e) => setResult(e.target.value)} placeholder="Hält, ist montiert, Ziel erreicht." autoFocus /></Field>
      <Field label="Erfahrungen (eine je Zeile)"><textarea className="textarea" value={lessons} onChange={(e) => setLessons(e.target.value)} placeholder={'PLA im Garten wird weich.\n3 mm Wandstärke reichen.'} /></Field>
      <label className="row small" style={{ cursor: 'pointer' }}><input type="checkbox" checked={asTemplate} onChange={(e) => setAsTemplate(e.target.checked)} /> Als Vorlage speichern (Meilensteine, Tags, Notizen wiederverwendbar)</label>
      <span className="xs faint">Der Bericht enthält Versionen, Drucke, Materialverbrauch, Dauer, Kosten und {mehr(p.files.length, 'Datei', 'Dateien')}.</span>
    </Sheet>
  );
}

export function BerichtSheet({ reportId }: { reportId: string }) {
  const s = useStore();
  const r = s.reports.find((x) => x.id === reportId); if (!r) return null;
  const p = s.projects.find((x) => x.id === r.projectId);
  return (
    <Sheet title={p?.name ?? 'Bericht'} icon={<IArchive />} onClose={s.closeSheet}
      foot={<><button className="btn btn--primary" onClick={() => { const nid = s.projectFromTemplate(r.projectId); s.closeSheet(); navigate({ world: 'projekte', projectId: nid }); }} title="Legt ein neues Projekt mit den Meilensteinen, Tags und Notizen dieses Projekts an">Als Vorlage nutzen</button>{p ? <button className="btn" data-lesen="frei" onClick={() => { s.closeSheet(); navigate({ world: 'projekte', projectId: p.id }); }}>Projekt ansehen</button> : null}{p?.archivedAt ? <button className="btn" title="Das Projekt läuft wieder: Station und Fortschritt wie vor dem Abschluss" onClick={() => { s.reopenProject(p.id); s.closeSheet(); navigate({ world: 'projekte', projectId: p.id }); }}>Wieder öffnen</button> : null}</>}>
      <p className="small">{r.result}</p>
      <div className="grid3"><Stat value={r.printsTotal} label={`${r.printsTotal === 1 ? 'Druck' : 'Drucke'} (${r.printsFailed === 0 ? 'kein Fehldruck' : mehr(r.printsFailed, 'Fehldruck', 'Fehldrucke')}${r.printsCancelled ? `, ${mehr(r.printsCancelled, 'Abbruch', 'Abbrüche')}` : ''})`} /><Stat value={fmtGrams(r.gramsUsed)} label="Material" /><Stat value={`${fmtNum(r.hours, 1)} h`} label="Druckzeit" /><Stat value={fmtEur(r.costEur)} label="Kosten (Schätzung)" /><Stat value={r.versionsUsed.join(', ') || '–'} label="Versionen" /><Stat value={fmtDate(r.completedAt)} label="Abgeschlossen" /></div>
      {r.lessons.length ? <Field label="Erfahrungen">{r.lessons.map((l, i) => <span key={i} className="small">• {l}</span>)}</Field> : null}
      {p?.history.length ? <Field label="Historie">{p.history.slice(0, 8).map((h) => <span key={h.id} className="small"><span className="muted">{fmtDate(h.at)}</span> {h.title}</span>)}</Field> : null}
    </Sheet>
  );
}
