import { useEffect, useMemo, useRef, useState } from 'react';
import { useStore } from '../store';
import { Sheet } from '../ui/Sheet';
import { Sofortwahl } from '../ui/Sofortwahl';
import { Filamentrolle, Rollendetail, Rollenfront, Rollenqr } from '../ui/Filamentrolle';
import { Fachreihe, type Fachziel } from '../ui/Fachwahl';
import { druckwort } from '../ui/Rollenleben';
import { Field } from '../ui/Glass';
import { COLOR_REFS, DRYING_PROFILES } from '../lib/tabellen';
import type { Spool } from '../types';
import { id, nowIso, fmtDate, fmtDuration, fmtEur, fmtGrams, fmtNum, fmtTime, mehr, resultLabel } from '../lib/format';
import { ISpool, ITrash } from '../ui/Icons';
import { Zahlfeld } from '../ui/Zahlfeld';
import { zahl } from '../lib/zahl';
import { trockenprofile, rollenname, buchungsstand, eigenerName, FARBKACHELN, farbeAusWort, gewichtGrund, marken, rollengewicht, rollenvorschlag } from '../lib/rollenform';
import { fachAusText, fachName, fachVon, heimatort, ortsverb } from '../lib/rollenort';
import { trocknende } from '../lib/material';
import { trockenstand } from '../lib/rollensuche';
import { lebenslinie, rollenleben, nichtAbgezogen } from '../lib/rollenleben';
import { leseVorlage, loescheVorlage, merkeVorlage } from '../lib/rollenvorlage';
import { useNow } from '../lib/time';
import { nutztRolle, rollenImDruck } from '../lib/druckteile.ts';

const MATS = ['PLA', 'PETG', 'ABS', 'ASA', 'TPU', 'PA', 'PC'];
/** Makers to pick from while the workshop knows none of its own (the names only). */
const MARKEN = ['Bambu Lab', 'Extrudr', 'eSUN', 'Polymaker', 'Prusament', 'SUNLU'];
/** The colour of a spool nobody gave one: a grey, and the form asks for a colour first. */
const OHNE_FARBE = '#888888';

export function SpuleForm({ spoolId, fach }: { spoolId?: string; fach?: Fachziel }) {
  const da = useStore((s) => !!spoolId && s.spools.some((x) => x.id === spoolId));
  return da ? <RolleBogen spoolId={spoolId!} /> : <NeueRolle fach={fach} />;
}

type Aendern = (p: Partial<Spool>) => void;

/** Material as one row: exactly one is chosen, "Andere" opens a line for its name. */
function Materialwahl({ d, upd }: { d: Spool; upd: Aendern }) {
  const [frei, setFrei] = useState(false); const reihe = [...new Set([...MATS, ...(d.material && !frei ? [d.material] : [])])];
  return <Field label="Material">
    <div className="pills rolle-material" role="group" aria-label="Material">{reihe.map((m) => <button key={m} type="button" aria-pressed={!frei && d.material === m} className={`pill${!frei && d.material === m ? ' pill--on' : ''}`} onClick={() => { setFrei(false); upd({ material: m }); }}>{m}</button>)}<button type="button" aria-pressed={frei} className={`pill${frei ? ' pill--on' : ''}`} onClick={() => { setFrei(true); upd({ material: '' }); }}>Andere</button></div>
    {frei ? <input className="input" autoFocus value={d.material} maxLength={40} onChange={(e) => upd({ material: e.target.value })} placeholder="z. B. PLA-CF" aria-label="Name des Materials" /> : null}
  </Field>;
}

/** Colour: one tap on a tile gives value and name. A typed name with a colour in it ("Matt Schwarz") gives the value as well, as
 *  long as nobody chose the shade by hand. */
function Farbwahl({ d, upd, gewaehlt, vonHand = false }: { d: Spool; upd: Aendern; /** a colour is chosen already */ gewaehlt: boolean; vonHand?: boolean }) {
  const hand = useRef(vonHand);
  return <Field label="Farbe">
    <div className="farbkacheln" role="group" aria-label="Farbe">{FARBKACHELN.map((f) => { const an = gewaehlt && d.colorHex.toLowerCase() === f.hex; return <button key={f.wort} type="button" className="farbkachel" aria-pressed={an} onClick={() => { hand.current = false; upd({ colorHex: f.hex, colorName: f.wort }); }}><i className={f.wort === 'Transparent' ? 'farbkachel__klar' : undefined} style={{ backgroundColor: f.hex }} aria-hidden="true" /><span>{f.wort}</span></button>; })}</div>
    <div className="row farbgenau"><label className="farbton"><input type="color" value={d.colorHex || OHNE_FARBE} onChange={(e) => { hand.current = true; upd({ colorHex: e.target.value }); }} /><span>Eigener Ton</span></label><input className="input grow" value={d.colorName} maxLength={80} onChange={(e) => { const w = e.target.value, hex = hand.current ? '' : farbeAusWort(w); upd({ colorName: w, ...(hex ? { colorHex: hex } : {}) }); }} placeholder="Name, z. B. Eisblau" aria-label="Farbname" /></div>
  </Field>;
}

/** What one looks up seldom: closed, so the form shows what every spool needs. */
function Mehrangaben({ d, upd, name }: { d: Spool; upd: Aendern; /** what the spool is called while its name is empty */ name: string }) {
  return <>
    <Field label="Bezeichnung"><input className="input" value={d.label} maxLength={120} onChange={(e) => upd({ label: e.target.value })} placeholder={name} />{!d.label.trim() ? <span className="xs muted">Leer heißt die Rolle „{name}“.</span> : null}</Field>
    <div className="grid2">
      <Field label="Farbe von Bambu Lab"><Sofortwahl className="select" value="" onWahl={(wert) => { const c = COLOR_REFS.find((x) => x.name === wert); if (c) upd({ colorHex: c.hex.toLowerCase(), colorName: c.name, material: c.material }); }}><option value="">wählen …</option>{COLOR_REFS.map((c) => <option key={c.name} value={c.name}>{c.name}</option>)}</Sofortwahl></Field>
      <Field label="Geöffnet am"><input className="input" type="date" value={d.openedAt ? d.openedAt.slice(0, 10) : ''} onChange={(e) => upd({ openedAt: e.target.value ? new Date(e.target.value).toISOString() : undefined })} /></Field>
    </div>
    <Field label="Druckprofil"><input className="input" value={d.profile ?? ''} onChange={(e) => upd({ profile: e.target.value })} placeholder="z. B. PETG 0,2 mm, 240 °C" /></Field>
    <Field label="Eigene Erfahrungen"><textarea className="textarea" value={d.notes ?? ''} onChange={(e) => upd({ notes: e.target.value })} /></Field>
    <Field label="Nachbestell-Link"><div className="row rollenlink"><input className="input grow" type="url" inputMode="url" value={d.reorderUrl ?? ''} onChange={(e) => upd({ reorderUrl: e.target.value })} placeholder="https://…" />{/^https?:\/\/\S+$/i.test((d.reorderUrl ?? '').trim()) ? <a className="btn btn--sm tippziel" href={(d.reorderUrl ?? '').trim()} target="_blank" rel="noreferrer noopener">Nachbestellen ↗</a> : null}</div></Field>
  </>;
}

/** Maker, price, weight and rest. The makers of the workshop are offered while typing. `wieZuletzt`: nobody typed this one, it comes from the spool before. */
function Kaufangaben({ d, upd, wieZuletzt }: { d: Spool; upd: Aendern; wieZuletzt?: (feld: 'brand' | 'price') => boolean }) {
  const spools = useStore((s) => s.spools); const vorschlaege = useMemo(() => [...new Set([...marken(spools), ...MARKEN])], [spools]);
  return <div className="grid2">
    <Field label="Marke" neben={d.brand && wieZuletzt?.('brand') ? 'wie zuletzt' : undefined}><input className="input" list="rolle-marken" value={d.brand} maxLength={80} onChange={(e) => upd({ brand: e.target.value })} /><datalist id="rolle-marken">{vorschlaege.map((m) => <option key={m} value={m} />)}</datalist></Field>
    <Field label="Preis (€)" neben={d.price !== undefined && wieZuletzt?.('price') ? 'wie zuletzt' : undefined}><Zahlfeld step="0.1" min={0} value={d.price} onChange={(n) => upd({ price: n })} /></Field>
    <Field label="Gewicht neu (g)"><Zahlfeld min={1} value={d.initialGrams} leer={0} onChange={(n) => upd({ initialGrams: n ?? 0 })} /></Field>
    <Field label="Noch drauf (g)"><Zahlfeld min={0} value={d.remainingGrams} leer={0} onChange={(n) => upd({ remainingGrams: n ?? 0 })} /></Field>
  </div>;
}

/** The next empty form: what the last spool was like, without its colour. */
function leereRolle(spools: readonly Spool[], ort = ''): Spool {
  const v = rollenvorschlag(spools);
  return { id: id('s'), label: '', material: v.material, brand: v.brand, colorName: '', colorHex: '', initialGrams: v.initialGrams, remainingGrams: v.initialGrams, reservedGrams: 0, location: ort, price: v.price, openedAt: undefined };
}
/** "Noch so eine", "Neue Rolle wie diese" (a bought entry of the shopping list): what the pattern was, as a full new one. */
function rolleWie(wie: Spool, spools: readonly Spool[]): Spool {
  const stamm = wie.label.replace(/ #\d+$/, ''), selbst = stamm === rollenname(wie.material, wie.colorName, wie.colorHex);   // (a name the app made is made again, with its number)
  return { ...leereRolle(spools), label: selbst ? '' : eigenerName(stamm, spools), material: wie.material, brand: wie.brand, colorName: wie.colorName, colorHex: wie.colorHex, initialGrams: wie.initialGrams, remainingGrams: wie.initialGrams, location: wie.location, price: wie.price, profile: wie.profile, reorderUrl: wie.reorderUrl };
}

/** A new spool: material, colour, save. Maker, price and weight come from the spool before; "Speichern und noch eine" keeps the
 *  form open for the next one (a shelf of eight spools: src/lib/rollenform.ts has the rules). */
function NeueRolle({ fach: zuerst }: { fach?: Fachziel }) {
  const { spools, devices, upsertSpool, upsertDevice, assignSlot, closeSheet, toast } = useStore();
  const [d, setD] = useState<Spool>(() => { const wie = leseVorlage(); return wie ? rolleWie(wie, spools) : leereRolle(spools); });
  useEffect(() => loescheVorlage, []);   // the pattern is for this one form
  const [fach, setFach] = useState<Fachziel | undefined>(zuerst);
  const [neu, setNeu] = useState<Spool[]>([]);            // entered since the form opened, shown in its head
  const restHand = useRef(false), oben = useRef<HTMLDivElement>(null);
  const hand = useRef(new Set<string>());                 // maker, price, weight: what was typed stays when another material is chosen, what came from the spool before changes with it
  const upd: Aendern = (p) => {
    if ('remainingGrams' in p) restHand.current = true; for (const k of Object.keys(p)) hand.current.add(k);
    const v = p.material !== undefined && p.material !== d.material ? rollenvorschlag(spools, p.material) : undefined;
    const mit: Partial<Spool> = v ? { ...Object.fromEntries((['brand', 'price', 'initialGrams'] as const).filter((k) => !hand.current.has(k)).map((k) => [k, v[k]])), ...p } : p;
    setD((x) => ({ ...x, ...mit, ...('initialGrams' in mit && !restHand.current ? { remainingGrams: mit.initialGrams } : {}) }));
  };
  const name = eigenerName(rollenname(d.material, d.colorName, d.colorHex), spools), label = d.label.trim() || name;
  const farbig = !!d.colorHex, fehlt = !d.material.trim() ? 'Welches Material?' : !farbig && !d.colorName.trim() && !d.label.trim() ? 'Tippe eine Farbe an.' : gewichtGrund(d.initialGrams);
  const save = (noch: boolean) => {
    const gewicht = rollengewicht(d.initialGrams, d.remainingGrams); if (fehlt || !gewicht) return;   // (an emptied "Gewicht neu" is asked for, never filled with a kilo)
    const rolle: Spool = { ...d, material: d.material.trim(), brand: d.brand.trim(), colorName: d.colorName.trim(), location: d.location.trim(), label, colorHex: d.colorHex || farbeAusWort(label) || OHNE_FARBE, ...gewicht, reorderUrl: d.reorderUrl?.trim() || undefined };
    // (the name of a slot under „Lagerort“: the spool goes into it, src/lib/rollenort.ts)
    const imText = fachAusText(rolle.location, devices); if (imText) rolle.location = '';
    upsertSpool(rolle);
    if (imText && !fach) assignSlot(imText.deviceId, imText.index, rolle.id);
    if (!noch) { if (fach) assignSlot(fach.deviceId, fach.index, rolle.id); else if (imText) { /* the store has said where it lies */ } else toast(`„${label}“ steht im Regal`); closeSheet(); return; }
    // (without a hint: it would lie over the buttons one needs for the next spool; the head of the form counts them instead)
    const ziel = fach && useStore.getState().devices.find((x) => x.id === fach.deviceId);
    if (fach && ziel) upsertDevice({ ...ziel, slots: ziel.slots?.map((sl) => (sl.index === fach.index ? { ...sl, spoolId: rolle.id } : sl)) });
    // the next one: same material, maker, price, weight and place, its colour is asked again. Only a form opened FOR a slot goes on with the next empty one: a spool never lands in the AMS unasked
    const st = useStore.getState(), ams = fach && st.devices.find((x) => x.id === fach.deviceId)?.slots, frei = ams?.find((x) => x.index > (fach?.index ?? 0) && !x.spoolId) ?? ams?.find((x) => !x.spoolId);
    setFach(zuerst && fach && frei ? { deviceId: fach.deviceId, index: frei.index } : undefined);
    restHand.current = false; hand.current.clear(); setNeu((n) => [...n, rolle]); setD(leereRolle([...spools, rolle], rolle.location));
    oben.current?.closest('.sheet__body')?.scrollTo({ top: 0 }); oben.current?.parentElement?.querySelector<HTMLElement>('.farbkachel')?.focus({ preventScroll: true });
  };
  const bild = { ...d, colorHex: d.colorHex || OHNE_FARBE, remainingGrams: farbig ? d.remainingGrams : 0 };
  const ziel = fach && devices.find((x) => x.id === fach.deviceId);
  return (
    <Sheet title="Neue Rolle" icon={<ISpool />} onClose={closeSheet} stand={neu.length}
      foot={<>{fehlt && neu.length ? <button className="btn btn--primary" onClick={closeSheet}>Fertig</button> : <button className="btn btn--primary" disabled={!!fehlt} aria-describedby={fehlt ? 'rolle-fehlt' : undefined} onClick={() => save(false)}>Speichern</button>}<button className="btn" disabled={!!fehlt} aria-describedby={fehlt ? 'rolle-fehlt' : undefined} onClick={() => save(true)}>Speichern und noch eine</button>{neu.length ? null : <button className="btn btn--ghost rolle-ende" onClick={closeSheet}>Abbrechen</button>}</>}>
      <div className="rolle-kopf" ref={oben}>
        <Filamentrolle spool={bild} />
        <div className="rolle-kopf__text"><b>{fehlt && !d.label.trim() ? d.material || 'Neue Rolle' : label}</b><span className="muted">{[d.brand, gewichtGrund(d.initialGrams) ? '' : `${fmtNum(Number(d.initialGrams) / 1000, 2)} kg`, d.price !== undefined ? fmtEur(d.price) : ''].filter(Boolean).join(' · ')}</span>
          {/* (what is missing stands here, beside the spool that has no colour yet, instead of a second line in the foot) */}
          {fehlt ? <span className="grund rolle-kopf__fehlt" id="rolle-fehlt" role="status">{fehlt}</span> : ziel && fach ? <span className="muted">kommt in {fachName(ziel, fach.index, devices)}</span> : null}
          {neu.length ? <span className="rolle-kopf__neu"><span className="rolle-kopf__reihe" aria-hidden="true">{neu.slice(-8).map((x) => <Rollenfront key={x.id} spool={x} />)}</span>{mehr(neu.length, 'Rolle', 'Rollen')} eingetragen</span> : null}</div>
      </div>
      <Materialwahl key={`m${neu.length}`} d={d} upd={upd} />
      <Farbwahl key={`f${neu.length}`} d={d} upd={upd} gewaehlt={farbig} />
      <Kaufangaben d={d} upd={upd} wieZuletzt={(k) => !hand.current.has(k)} />
      <Field label="Lagerort"><input className="input" value={d.location} maxLength={120} onChange={(e) => upd({ location: e.target.value })} placeholder="z. B. Regal A1" /></Field>
      {devices.some((x) => x.slots?.length) ? <Field label="Liegt sie schon im AMS?"><Fachreihe spool={bild} value={fach} onChange={setFach} /></Field> : null}
      <details className="rollenetikett rolle-mehr"><summary>Mehr Angaben</summary><div className="rolle-mehr__innen"><Mehrangaben d={d} upd={upd} name={name} /></div></details>
    </Sheet>
  );
}

/** A spool that exists: what is on it, what one does with it, and its details behind one line. */
function RolleBogen({ spoolId }: { spoolId: string }) {
  const s = useStore();
  const existing = s.spools.find((x) => x.id === spoolId)!;
  const [d, setD] = useState<Spool>(existing);
  const [frage, setFrage] = useState<'' | 'loeschen' | 'trocknen'>('');
  const now = useNow('minute').getTime();
  const [book, setBook] = useState(''); const [note, setNote] = useState(''); const [dry, setDry] = useState('');
  // the drying profiles of the stored material; none fits (ABS, ASA): no profile is offered, never one of another material
  const profile = trockenprofile(existing.material, DRYING_PROFILES); const pr = profile.find((x) => x.name === dry) ?? profile[0];
  const name = eigenerName(rollenname(d.material, d.colorName, d.colorHex), s.spools, spoolId), label = d.label.trim() || name;   // an empty name is made of material and colour
  const gramm = zahl(book);
  // more than the spool holds is not booked: the reason stands beside the button. The sheet reckons with the grams it shows
  // (whole grams): 90 from a rest of 89,5 g is booked, 0,4 g is an empty spool (src/lib/rollenform.ts)
  const { rest, zuViel, buchbar } = buchungsstand(existing.remainingGrams, gramm);
  const lauf = trocknende(s.tasks).get(existing.id);                    // the open drying of this spool
  const stand = lauf?.due ? trockenstand(lauf.createdAt, lauf.due, now) : undefined;
  const imDruck = s.prints.find((p) => p.status === 'läuft' && rollenImDruck(p).includes(existing.id));
  const drucke = s.prints.filter((p) => nutztRolle(p, existing.id)).length;
  const leben = rollenleben(existing, s.prints);   // the prints that drew from this spool, the newest first
  const linie = useMemo(() => lebenslinie(existing, s.prints, s.tasks, now), [existing, s.prints, s.tasks, now]);   // ... and the line drawn of them (src/ui/Rollenleben.tsx)
  const projektname = (pid?: string) => s.projects.find((x) => x.id === pid)?.name;
  const wort = (printId: string) => { const p = s.prints.find((x) => x.id === printId); return p ? druckwort(p, projektname(p.projectId)) : undefined; };
  const satz = leben.reicht !== undefined && leben.letzter && rest > 0 && !existing.emptiedAt ? (leben.reicht >= 1 ? `Reicht noch für etwa ${mehr(leben.reicht, 'Druck', 'Drucke')} wie den letzten (${fmtGrams(leben.letzter)}).` : `Für einen Druck wie den letzten (${fmtGrams(leben.letzter)}) reicht der freie Rest nicht mehr.`) : undefined;
  // (the hint „… ist leer · Als aufgebraucht ablegen“ after a booking to 0 is the store's, for every way a spool runs empty: it
  // goes by itself when the step is taken here, when the booking is taken back, and when its own step is taken)
  const ablegen = () => { s.retireSpool(existing.id); close(); };
  const buchen = () => {
    if (!buchbar || gramm === undefined) return;
    s.bookConsumption(existing.id, gramm, note || undefined);
    const jetzt = useStore.getState().spools.find((x) => x.id === existing.id), weg = existing.remainingGrams - (jetzt?.remainingGrams ?? existing.remainingGrams);   // what the store really took (nothing for a reader)
    setBook(''); setNote(''); setD({ ...d, remainingGrams: Math.max(0, d.remainingGrams - weg), ...(touched.includes('notes') ? {} : { notes: jetzt?.notes }) });   // (the line in the notes shows at once)
  };
  const trocknen = () => { if (!pr) return; if (imDruck && frage !== 'trocknen') { setFrage('trocknen'); return; } setFrage(''); s.startDrying(existing.id, pr); };
  const loeschen = () => { if (drucke && frage !== 'loeschen') { setFrage('loeschen'); return; } s.deleteSpool(existing.id); close(); };
  const [touched, setTouched] = useState<(keyof Spool)[]>([]);
  const upd = (p: Partial<Spool>) => { setD({ ...d, ...p }); setTouched((t) => [...new Set([...t, ...(Object.keys(p) as (keyof Spool)[])])]); };
  const close = () => s.closeSheet();
  const fehlt = gewichtGrund(touched.includes('initialGrams') ? d.initialGrams : existing.initialGrams);   // (what the spool weighed new is never made up: an emptied field locks „Speichern“)
  const save = () => {
    // nur die hier geänderten Felder übernehmen: Bestand, Reservierung und Trocknung können sich inzwischen geändert haben (Buchung, Druck, Konto)
    const fresh = useStore.getState().spools.find((x) => x.id === d.id);
    const next: Spool = fresh ? { ...fresh, ...(Object.fromEntries(touched.map((k) => [k, d[k]])) as Partial<Spool>) } : d;
    const gewicht = rollengewicht(next.initialGrams, next.remainingGrams); if (!gewicht) return;   // (see `fehlt`: the button says why)
    // a new storage place: the name of a slot puts the spool there. Any other text says where it is now, so a tray some printer reported once goes (with the constant sync the printer knows better and says it again)
    const imText = touched.includes('location') ? fachAusText(next.location, s.devices) : undefined;
    if (imText) next.location = existing.location; else if (touched.includes('location') && next.location.trim() !== existing.location && !s.settings.bambuSpoolSync) next.tray = undefined;
    s.upsertSpool({ ...next, label, ...gewicht, reservedGrams: Math.max(0, next.reservedGrams || 0), reorderUrl: next.reorderUrl?.trim() || undefined });
    close(); if (imText) s.assignSlot(imText.deviceId, imText.index, next.id); else s.toast('Rolle gespeichert');
  };
  const nochEine = () => { merkeVorlage(existing); s.openSheet({ kind: 'spule' }); };   // (a form of its own, filled from this spool: src/lib/rollenvorlage.ts)
  const fach = fachVon(existing.id, s.devices), daheim = heimatort(existing, s.devices);
  const usedBy = s.projects.filter((p) => !p.archivedAt && p.requiredSpools.some((r) => r.spoolId === d.id));
  return (
    <Sheet title={existing.label} icon={<ISpool />} onClose={close}
      foot={<>{touched.length ? <><button className="btn btn--primary" disabled={!!fehlt} onClick={save}>Speichern</button><button className="btn btn--ghost" onClick={close}>Abbrechen</button>{fehlt ? <span className="xs muted grund" role="status">{fehlt}</span> : null}</> : <><button className="btn" onClick={nochEine}>Noch so eine</button><button className="btn btn--ghost" data-lesen="frei" onClick={close}>Schließen</button></>}<button className="btn btn--ghost btn--danger" style={{ marginLeft: 'auto' }} aria-label="Rolle löschen" title="Rolle löschen" onClick={loeschen}><ITrash width={13} height={13} /><span className="rolle-loeschwort">Löschen</span></button></>}>
        <div className="col" style={{ gap: 6 }}>
          {/* a tap on a print opens it; with unsaved entries in this form the rows only tell (the other sheet would take their place) */}
          <Rollendetail key={existing.id} spool={existing} satz={satz} leben={linie ? { linie, jetzt: now, wort, onDruck: touched.length ? undefined : (printId) => s.openSheet({ kind: 'druck', printId }) } : undefined} />
          {usedBy.length ? <span className="xs muted">Eingeplant in: {usedBy.map((p) => p.name).join(', ')}</span> : null}
          {leben.drucke.length > 1 ? <details className="rollenetikett rollenleben">
            <summary>Alle {mehr(leben.drucke.length, 'Druck', 'Drucke')} · {fmtGrams(leben.summe)}</summary>
            <ul>{leben.drucke.map((p) => { const projekt = projektname(p.projectId); const zeile = <><span className="rollenleben__tag">{p.finishedAt ? fmtDate(p.finishedAt) : '–'}</span><span className="rollenleben__name ellipsis">{p.name}{projekt ? <span className="muted"> · {projekt}</span> : null}</span><span className="rollenleben__g">{fmtGrams(p.gramsUsed ?? 0)}</span><span className="rollenleben__erg muted">{nichtAbgezogen(p, existing) ? 'nicht abgezogen' : p.result ? resultLabel(p.result) : p.status}</span></>;
              return <li key={p.id}>{touched.length ? <span className="rollenleben__zeile">{zeile}</span> : <button type="button" className="rollenleben__zeile" onClick={() => s.openSheet({ kind: 'druck', printId: p.id })}>{zeile}</button>}</li>; })}</ul>
          </details> : null}
          {existing.emptiedAt ? <div className="rollenfrage" role="status"><p>Aufgebraucht seit {fmtDate(existing.emptiedAt)}. Die Rolle zählt nicht mehr zum Bestand, ihre Drucke behalten sie.</p><button className="btn btn--sm tippziel" onClick={() => s.retireSpool(existing.id, false)}>Wieder in den Bestand</button></div> : null}
          {!existing.emptiedAt && rest <= 0 ? <div className="rollenfrage" role="status"><p>Die Rolle ist leer. Als aufgebraucht verschwindet sie aus Listen und Auswahlfeldern; ihre Drucke und Zahlen bleiben.</p><button className="btn btn--sm btn--primary tippziel" onClick={ablegen}>Als aufgebraucht ablegen</button></div> : null}
          {frage === 'loeschen' ? <div className="rollenfrage" role="alertdialog" aria-label="Rolle löschen"><p>{mehr(drucke, 'Druck nennt', 'Drucke nennen')} diese Rolle. Gelöscht stehen dort nur noch Material und Preis, nicht mehr welche Rolle es war.{existing.emptiedAt ? '' : ' Als aufgebraucht bleibt alles erhalten.'}</p>{existing.emptiedAt ? null : <button className="btn btn--sm btn--primary tippziel" onClick={ablegen}>Als aufgebraucht ablegen</button>}<button className="btn btn--sm btn--danger tippziel" onClick={loeschen}>Trotzdem löschen</button><button className="btn btn--sm btn--ghost tippziel" onClick={() => setFrage('')}>Abbrechen</button></div> : null}
          {rest > 0 && !existing.emptiedAt ? <div className="row rollenzeile" style={{ gap: 6, flexWrap: 'wrap' }}>
            <input className="input" type="number" min={1} max={rest} style={{ width: 90 }} placeholder="Gramm" aria-label="Verbrauch in Gramm" aria-describedby={zuViel ? 'rolle-zuviel' : undefined} aria-invalid={zuViel || undefined} value={book} onChange={(e) => setBook(e.target.value)} />
            <input className="input grow" placeholder="Wofür? (optional)" aria-label="Wofür? (optional)" value={note} onChange={(e) => setNote(e.target.value)} />
            <button className="btn btn--sm tippziel" disabled={!buchbar} onClick={buchen}>Verbrauch buchen</button>
            {zuViel ? <span className="xs grund rollengrund" id="rolle-zuviel" role="status">Auf der Rolle sind nur {fmtGrams(rest)}.</span> : null}
          </div> : null}
          {existing.emptiedAt ? null : <Rollenplatz spool={existing} fach={fach} daheim={daheim} />}
          {rest > 0 && !existing.emptiedAt ? (lauf ? <div className="row rollentrocknet" style={{ gap: 6, flexWrap: 'wrap' }}>
            <span className="rollentrocknung grow"><span>{stand && stand.restMin > 0 ? `Trocknet bis ${lauf.due ? fmtTime(lauf.due) : ''} · noch ${fmtDuration(stand.restMin)}` : 'Fertig getrocknet · aus dem Trockner holen'}</span><i aria-hidden="true"><i style={{ width: Math.round((stand?.anteil ?? 1) * 100) + '%' }} /></i></span>
            <button className="btn btn--sm tippziel" onClick={() => s.toggleTask(lauf.id)}>Fertig getrocknet</button>
            <button className="btn btn--sm btn--ghost tippziel" onClick={() => s.deleteTask(lauf.id)}>Trocknung abbrechen</button>
          </div> : <div className="row rollenzeile" style={{ gap: 6, flexWrap: 'wrap' }}>
            {/* no profile for this material: nothing to start, and never the values of another one */}
            {pr ? <><select data-sofort className="select wahl-klein" style={{ width: 'auto' }} aria-label="Trocknungsprofil" value={pr.name} onChange={(e) => setDry(e.target.value)}>{profile.map((x) => <option key={x.name} value={x.name}>{x.name} · {x.temp} °C / {x.hours} h</option>)}</select>
            <button className="btn btn--sm tippziel" onClick={trocknen}>{frage === 'trocknen' ? 'Trotzdem starten' : 'Trocknung starten'}</button></> : null}
            <button className="btn btn--sm btn--ghost tippziel" onClick={() => { s.markDried(existing.id); setD({ ...d, lastDriedAt: nowIso() }); s.toast(`„${existing.label}“ ist getrocknet`); }}>Schon getrocknet</button>
            <span className="xs muted">{existing.lastDriedAt ? `zuletzt getrocknet ${fmtDate(existing.lastDriedAt)}` : 'noch nie getrocknet'}{!pr ? `. Für ${existing.material} kennt die App kein Profil zum Trocknen.` : pr.note ? ` · ${pr.note}` : ''}</span>
            {frage === 'trocknen' && imDruck ? <span className="xs grund rollengrund" role="status">Die Rolle steckt im laufenden Druck „{imDruck.name}“. Nimm sie erst nach dem Druck heraus, oder starte trotzdem. <button className="btn btn--sm btn--ghost" onClick={() => setFrage('')}>Doch nicht</button></span> : null}
          </div>) : null}
        </div>
      <details className="rollenetikett rolle-mehr"><summary>Angaben ändern</summary><div className="rolle-mehr__innen">
        <Materialwahl d={d} upd={upd} />
        <Farbwahl d={d} upd={upd} gewaehlt vonHand />
        <Kaufangaben d={d} upd={upd} />
        <Field label="Lagerort"><input className="input" value={d.location} maxLength={120} onChange={(e) => upd({ location: e.target.value })} placeholder="z. B. Regal A1" /></Field>
        <Mehrangaben d={d} upd={upd} name={name} />
      </div></details>
      <Rollenqr id={existing.id} />
    </Sheet>
  );
}

/** Where the spool is, and "Ins AMS legen": a tap on a slot puts it there, the same slot again takes it back to its place. */
function Rollenplatz({ spool, fach, daheim }: { spool: Spool; fach?: Fachziel & { name: string }; daheim: string }) {
  const { assignSlot, takeOut } = useStore.getState(); const ams = useStore((s) => s.devices.some((d) => d.slots?.length));
  const ort = spool.tray || fach?.name; if (!ams && !ort && !spool.location) return null;
  return <div className="rollenplatz">
    <span className="small">{ort ? <>{ortsverb(ort)} <b>{ort}</b>{spool.tray ? ' (vom Drucker gemeldet)' : ''}{daheim ? <span className="muted">, sonst {daheim}</span> : null}</> : spool.location ? <>Lagerort <b>{spool.location}</b></> : 'Ins AMS legen'}</span>
    {/* (what a printer said stays until it says something else: without the sync that is never) */}
    {spool.tray ? <button type="button" className="btn btn--sm btn--ghost tippziel rollenplatz__raus" onClick={() => takeOut(spool.id)}>Nicht mehr im Drucker</button> : null}
    <Fachreihe spool={spool} value={fach} onChange={(f) => (f ? assignSlot(f.deviceId, f.index, spool.id) : takeOut(spool.id))} />
  </div>;
}
