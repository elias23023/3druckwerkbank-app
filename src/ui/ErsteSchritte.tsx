import { useEffect, useState } from 'react';
import { useStore, activeProjects } from '../store';
import { useShallow } from 'zustand/react/shallow';
import { isDemo } from '../lib/workspace';
import { hasPlace } from '../lib/weather';
import { useAuth, useSyncState } from '../lib/cloud';
import { ersterDruckFrisch, ersterDruckProjekt, kommtNoch, kontoZeile, schritteStand, schritteWort, werkstattLeer } from '../lib/erstertag';
import { useNow } from '../lib/time';
import { navigate } from '../router';
import { openPlace } from './Ort';
import { ICheck, IChevR, IFlag } from './Icons';
import { Reisekarte, ReiseStart, reiseStarten, useReise } from './Entdeckungsreise';

type Step = { key: string; label: string; done: boolean; go: () => void; /** a second line (phone) and the title: where the step leads when that is a choice of the app */ wo?: string };

// „Ausblenden“ was pressed and the setting is not written yet (it waits while an undo is on offer). Kept here, not in the
// card: the card of the other shell, or the card when Start is opened again, must not come back in between.
let weg = false;

/**
 * „Erste Schritte“: the way into an empty workshop of one's own, on Start (desktop: a panel beside the card of the day, in the
 * column .start-neben of src/worlds/Start.tsx; phone: the card right under the card of the day).
 * Four lines that tick themselves from what is there: a place for the weather, a printer, a spool, a project (an archived one
 * counts). With printer, spool and project the card goes on with the first print, three lines: plan it, enter its start, book
 * its result (the planning sheet in the project, the print's sheet in the 3D-Druck world; where it stands: schritteStand,
 * src/lib/erstertag.ts). It does not wait for the place: a place that is still open stays as a line before the three and is
 * not counted with them („Der erste Druck: 0 von 3 erledigt“, schritteWort).
 * When the first result is booked the card becomes one line in the same place for the rest of that day
 * (`fest`, or until it is put away), and then it goes for good.
 * Right after a sign-in, while the workshop of the account is on its way, the card is not drawn (kommtNoch).
 * The account is no step: where the Node server answers, one quiet line at the foot offers it (or says that the workshop is
 * kept in the account). It counts for nothing, the workshop works without.
 * „Ausblenden“ puts the card away (settings.firstStepsHidden, kept with the workshop of this member); the settings bring it
 * back („Erste Schritte wieder zeigen“, src/ui/About.tsx). Never in the example workshop.
 * Rules: block „Erste Schritte“ in src/styles/global.css, sizes of the foot in src/styles/runde/erstertag.css.
 */
export function ErsteSchritte({ variant }: { variant: 'desktop' | 'mobil' }) {
  const index = useReise();
  return index === null ? <Einrichtung variant={variant} /> : <Reisekarte index={index} variant={variant} />;
}

function Einrichtung({ variant }: { variant: 'desktop' | 'mobil' }) {
  const hidden = useStore((s) => !!s.settings.firstStepsHidden);
  const st = useStore(useShallow((s) => schritteStand(s, hasPlace(s.settings.location))));
  const openSheet = useStore((s) => s.openSheet); const setSettings = useStore((s) => s.setSettings); const toast = useStore((s) => s.toast);
  const auth = useAuth(), sync = useSyncState().status, leer = useStore(werkstattLeer);
  const konto = kontoZeile(auth);
  // (Runde 3) with several running projects „Ersten Druck planen“ names the project it opens (a hook: before any return)
  const planWo = useStore((s) => { if (!st.bereit || st.printed) return undefined; const running = activeProjects(s.projects); return running.length > 1 ? ersterDruckProjekt(running, s.tasks)?.name : undefined; });
  const now = useNow('minute').getTime();
  const frisch = useStore((s) => st.fertig && ersterDruckFrisch(s.prints, now));
  const gelungen = useStore((s) => s.prints.some((p) => p.booked && !p.imported && p.result === 'erfolg'));
  const [fort, setFort] = useState(weg);
  const steps: Step[] = [
    { key: 'ort', label: 'Ort für das Wetter wählen', done: st.place, go: openPlace },
    { key: 'drucker', label: 'Drucker anlegen', done: st.printer, go: () => openSheet({ kind: 'geraetForm', deviceKind: 'drucker' }) },
    { key: 'rolle', label: 'Erste Rolle anlegen', done: st.spool, go: () => openSheet({ kind: 'spule' }) },
    { key: 'projekt', label: 'Erstes Projekt anlegen', done: st.project, go: () => openSheet({ kind: 'projektForm' }) },
  ];
  // (an empty workshop on the screen and the one of the account not loaded yet: „0 von 4“ would be said over entries that are on their way)
  const show = !isDemo && !hidden && !kommtNoch(auth, sync, leer, isDemo);
  // past the first booked result the card has done its work: it is put away for good (also when the workshop is emptied later)
  // (Runde 3c) but not without a word: for the rest of that day it is one line (`fest`)
  const over = show && st.fertig && !frisch;
  // The card writes its setting only while no undo is on offer: writing the settings would make the booked result (or
  // whatever was just deleted) impossible to take back, and a new notice would take the offer away. Until then the card is
  // only hidden (`over`, `fort`) and the setting follows quietly.
  const undoOffen = useStore((s) => !!s.ui.toast?.undo);
  useEffect(() => {
    if (!show || undoOffen || !(over || fort)) return;
    setSettings({ firstStepsHidden: true }); weg = false; setFort(false);
  }, [show, over, fort, undoOffen, setSettings]);
  if (!show || over || fort) return null;
  // the first print is planned in a project, opened with the planning sheet. With several running projects it is the one
  // worked on last (ersterDruckProjekt, src/lib/erstertag.ts; until Runde 3 the newest), and the row names it. Without a
  // running project (an archived one counts as the step) it is planned where a print needs no project: in the 3D-Druck world.
  const wahl = () => { const st = useStore.getState(); const running = activeProjects(st.projects); return { p: ersterDruckProjekt(running, st.tasks), viele: running.length > 1 }; };
  const planPrint = () => { const { p } = wahl(); if (!p) { navigate({ world: 'druck' }); openSheet({ kind: 'neuerDruck' }); return; } navigate({ world: 'projekte', projectId: p.id }); openSheet({ kind: 'neuerDruck', projectId: p.id }); };
  // start and result are entered at the print itself: its sheet over the 3D-Druck world (without such a print: the world alone)
  const zumDruck = (printId?: string) => { navigate({ world: 'druck' }); if (printId) openSheet({ kind: 'druck', printId }); };
  const liste: Step[] = st.bereit ? [
    ...(st.place ? [] : [steps[0]]),
    { key: 'planen', label: 'Ersten Druck planen', done: st.printed, go: planPrint, wo: planWo ? `im Projekt „${planWo}“` : undefined },
    { key: 'start', label: 'Start eintragen', done: st.started, go: () => zumDruck(st.startId) },
    { key: 'ergebnis', label: 'Ergebnis buchen', done: st.booked, go: () => zumDruck(st.dueId) },
  ] : steps;
  // „Ausblenden“: at once, with the way back in the notice. While an undo is on offer the card only goes out of sight
  // (the effect above writes later, without a notice that would come out of nowhere; the button's title names the way back).
  const hide = () => { if (undoOffen) { weg = true; setFort(true); return; } setSettings({ firstStepsHidden: true }); if (!frisch) toast('Erste Schritte ausgeblendet. Zurück holst du sie in den Einstellungen.'); };
  // the small feast: one line, a way to the page that keeps it (the year book tells of prints that worked out), and the way to put it away
  if (frisch) return (
    <section className={`glass ${variant === 'desktop' ? 'panel' : 'm-card'} es es--fest`} aria-label="Dein erster Druck">
      <p className="es-fest"><span className="es-haken" aria-hidden><ICheck width={11} height={11} /></span><span>{gelungen ? 'Dein erster Druck ist gebucht.' : 'Dein erstes Ergebnis ist gebucht.'} Die Werkstatt läuft.</span></p>
      <div className="es-fest__wege">{gelungen ? <button className="link" onClick={() => navigate({ world: 'archiv' })}>Im Jahrbuch ansehen</button> : <span />}<button className="es-weg" onClick={hide}>Weglegen</button></div>
    </section>
  );
  const zumKonto = () => openSheet({ kind: 'konto' });
  const WOZU = 'Freiwillig. Mit Konto hast du dieselbe Werkstatt auf jedem Gerät und kannst sie mit anderen teilen.';
  // the rows are the shell's own rows (desktop .item, phone .m-row), so the look draws them like every other row
  const row = variant === 'desktop' ? 'item es-zeile' : 'm-row es-zeile', tap = variant === 'desktop' ? ' item--click' : ' m-row--click';
  const zeilen = liste.map((s) => (s.done
      ? <div key={s.key} className={`${row} es-zeile--fertig`} aria-label={`${s.label}: erledigt`}><span className="es-haken" aria-hidden><ICheck width={11} height={11} /></span><span className="grow">{s.label}</span></div>
      : <button key={s.key} className={`${row}${tap}`} onClick={s.go} aria-label={`${s.label}${s.wo ? ` ${s.wo}` : ''}: offen`} title={s.wo ? `${s.label} ${s.wo}` : undefined}><span className="es-haken" aria-hidden /><span className="grow">{s.label}{s.wo && variant === 'mobil' ? <small>{s.wo}</small> : null}</span><IChevR width={14} height={14} aria-hidden /></button>));
  // (the first print is counted alone, three lines: an open place stays a line above them and is not counted, schritteWort)
  const sub = <span className="es-stand">{schritteWort(st)}</span>;
  const away = <button className="es-weg" onClick={hide} title="Die Karte ausblenden. In den Einstellungen holst du sie zurück.">Ausblenden</button>;
  const gespeichert = <span className="es-dabei"><ICheck width={11} height={11} aria-hidden />Wird im Konto gespeichert</span>;
  // Desktop: the column beside the card of the day ends above the Material island, four rows fill it. The tour and the account
  // are two quiet links at the foot (as a row and a button they made the list roll inside the card, the tour out of sight).
  if (variant === 'desktop') return (
    <section className="glass panel es" aria-label="Erste Schritte">
      <div className="panel__head"><IFlag /><h3 aria-level={2}>Erste Schritte</h3>{away}</div>
      {sub}
      <div className="panel__body es-liste">{zeilen}</div>
      <div className="panel__foot es-fuss">
        <button className="es-weg" onClick={reiseStarten}>Tour starten</button>
        {konto === 'offen' ? <button className="es-weg" onClick={() => openSheet({ kind: 'konto', neu: true })} title={WOZU}>Konto anlegen<span className="es-frei"> (freiwillig)</span></button> : konto === 'dabei' ? gespeichert : null}
      </div>
    </section>
  );
  return (
    <section className="glass m-card es" aria-label="Erste Schritte">
      <h3 aria-level={2}><IFlag />Erste Schritte{away}</h3>
      {sub}
      <div className="es-liste">
        {zeilen}
        {konto === 'offen' ? <button className={`${row}${tap} es-zeile--frei`} onClick={zumKonto}><span className="es-haken" aria-hidden /><span className="grow">Anmelden oder Konto anlegen<small>Freiwillig, für mehrere Geräte.</small></span><IChevR width={14} height={14} aria-hidden /></button> : null}
        <ReiseStart kurz />
        {konto === 'dabei' ? gespeichert : null}
      </div>
    </section>
  );
}
