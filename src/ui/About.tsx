import { fuell } from './lichtspur';
import { useCallback, useState } from 'react';
import { useStore } from '../store';
import { Sheet } from './Sheet';
import { Sofortwahl } from './Sofortwahl';
import { NurLesen } from './Lesen';
import { Field, Seg } from './Glass';
import { kartenglas, inselbilder, schriftgrad } from '../lib/geraetegrafik';
import { IGear, IInfo, IRefresh, ITrash, IUser, IPrinter, IWrench, IChevR, IFlag } from './Icons';
import { weich } from './gehen';
import { fmtDate, fmtEur, fmtNum, sourceLabel } from '../lib/format';
import { stromsummen, stromsummenSatz } from '../lib/druckplan';
import { OrtSuche } from './OrtBogen';
import { Sprungleiste } from './Sprungleiste';
import { Sicherung } from './Sicherung';
import { Speicherstand } from './Speicherstand';
import { aktuellerTagebuchSchluessel } from './useProjektEntwurf';
import { Designstudio } from './Designstudio';
import { ReiseStart } from './Entdeckungsreise';
import { stationen } from '../lib/entdeckungsreise';
import { Hinweiszeiten } from './Hinweiszeiten';
import { workspace, WORKSPACE_META, isDemo } from '../lib/workspace';
import { kontoHinweis, schritteStand } from '../lib/erstertag';
import { useAuth } from '../lib/cloud';
import { Zahlfeld } from './Zahlfeld';
import { hasPlace } from '../lib/weather';
import { sicherungName } from '../lib/sicherung';

/** The state of this build stands in the page itself (vite.config.ts writes it as <meta>), not in the scripts. */
/** A setting that is a number: an emptied or unreadable field and a negative number write nothing; the field shows the kept value again when it is left (Zahlfeld). */
const gilt = (n: number | undefined): n is number => n !== undefined && n >= 0;
const standMeta = (name: string) => document.querySelector<HTMLMetaElement>(`meta[name="${name}"]`)?.content ?? '';
/** The four sections of the settings, in the order of the sheet: the jump bar at its top rolls to their headings. */
const ABSCHNITTE = [{ id: 'ein-ansicht', name: 'Ansicht' }, { id: 'ein-werkstatt', name: 'Werkstatt' }, { id: 'ein-ort', name: 'Ort & Energie' }, { id: 'ein-daten', name: 'Daten & Konto' }];

export function EinstellungenSheet({ focus }: { focus?: 'ort' | 'speicher' }) {
  const s = useStore();
  const st = s.settings;
  const auth = useAuth();   // (the line beside „Konto & Abgleich“ names only what this page offers: kontoHinweis)
  const glas = kartenglas.useWahl();
  const schrift = schriftgrad.useWahl();
  const bilder = inselbilder.useWahl();
  // emptying the workshop and the final removal from the bin are asked in the sheet as well (no browser dialog); one question at a time
  const [frage, setFrage] = useState<{ art: 'leeren' } | { art: 'endgueltig'; id: string } | null>(null);
  // a question that appears below the fold of the sheet is rolled into view once (a stable ref: it runs when the box mounts, not at every render)
  const zeig = useCallback((el: HTMLElement | null) => { el?.scrollIntoView?.({ block: 'nearest' }); }, []);
  const zeigMitte = useCallback((el: HTMLElement | null) => { if (el) requestAnimationFrame(() => el.scrollIntoView?.({ block: 'center' })); }, []);
  const [en, setEn] = useState({ wh: '', projectId: '', source: 'messung' as 'messung' | 'schaetzung', note: '' });
  const [logOpen, setLogOpen] = useState(false);   // the consumption log stays folded until it is asked for
  const exportJson = () => { const blob = new Blob([s.exportJson()], { type: 'application/json' }); const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = sicherungName(isDemo ? 'demo' : 'echt', new Date()); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); s.toast(`Gespeichert: ${a.download}`); };
  const [halt, setHalt] = useState<(() => void) | null>(null);   // a backup is being read in: leaving asks there first (src/ui/Sicherung.tsx)
  const trash = s.projects.filter((p) => p.deletedAt);
  const energy = s.energy ?? [], summen = stromsummenSatz(stromsummen(energy));   // (two sums, never one: src/lib/druckplan.ts)
  const mats = [...new Set(s.spools.map((x) => x.material))];
  return (
    <Sheet title="Einstellungen" icon={<IGear />} onClose={() => (halt ? halt() : s.closeSheet())} sofort haelt={!!halt}>
      <Sprungleiste ziele={ABSCHNITTE} />
      <h3 className="ein-titel" id="ein-ansicht">Ansicht</h3>
      <Field label="Dein Name (max. 40 Zeichen, für die Begrüßung)"><input className="input" maxLength={40} value={st.userName ?? ''} onChange={(e) => s.setSettings({ userName: e.target.value })} placeholder="z. B. Elias" /></Field>
      <Field label="Erscheinungsbild"><Seg value={st.theme} options={[{ v: 'auto', l: 'Automatisch (Tageszeit)' }, { v: 'hell', l: 'Hell' }, { v: 'dunkel', l: 'Dunkel' }]} onChange={(v) => s.setSettings({ theme: v })} /></Field>
      {/* (said once, above the three choices it is true for; every other choice of this sheet belongs to the workshop) */}
      <p className="xs muted ein-geraet" id="ein-geraet">Schrift, Glas und Bildqualität gelten nur auf diesem Gerät.</p>
      <Field label="Schrift">
        <Seg value={schrift} options={[{ v: 'normal', l: 'Normal' }, { v: 'gross', l: 'Groß' }]} onChange={(v) => {
          if (!schriftgrad.waehle(v)) s.toast('Die Schriftgröße gilt nur für diese Sitzung.');
        }} />
      </Field>
      <Field label="Glas und Kontrast">
        <Seg value={glas} options={[
          { v: 'system', l: 'System' }, { v: 'fluss', l: 'Flüssigglas' }, { v: 'kontrast', l: 'Mehr Kontrast' },
        ]} onChange={(v) => {
          if (!kartenglas.waehle(v)) s.toast('Der Browser konnte die Glaswahl nur für diese Sitzung übernehmen.');
        }} />
        <span className="xs muted">„Mehr Kontrast“ schließt das Glas, zieht Ränder und macht die Schrift kräftiger.</span>
      </Field>
      <Field label="Bildqualität der sechs Hauptinseln">
        <Seg value={bilder} options={[
          { v: 'auto', l: 'Automatisch' }, { v: 'sparsam', l: 'Sparsam' }, { v: 'fein', l: 'Fein' },
        ]} onChange={(v) => {
          if (!inselbilder.waehle(v)) s.toast('Die Bildqualität gilt nur für diese Sitzung.');
        }} />
      </Field>
      <Designstudio />
      <div className="reise-einstieg"><ReiseStart /></div>
      <div className="grid2 grid2--wahl">
        <Field label="Jahreszeit" className="feld-breit"><Seg value={st.season ?? 'auto'} options={[{ v: 'auto', l: 'Auto' }, { v: 'fruehling', l: 'Frühling' }, { v: 'sommer', l: 'Sommer' }, { v: 'herbst', l: 'Herbst' }, { v: 'winter', l: 'Winter' }]} onChange={(v) => s.setSettings({ season: v })} /></Field>
        <Field label="Bewegung"><Seg value={st.motion} options={[{ v: 'auto', l: 'System' }, { v: 'voll', l: 'Voll' }, { v: 'reduziert', l: 'Reduziert' }]} onChange={(v) => s.setSettings({ motion: v })} /></Field>
        <Field label={`Parallaxe ${Math.round((st.parallax ?? 1) * 100)} %`}><input className="range" type="range" style={fuell(st.parallax ?? 1, 0, 1.5)} min={0} max={1.5} step={0.1} value={st.parallax ?? 1} onChange={(e) => s.setSettings({ parallax: Number(e.target.value) })} /></Field>
      </div>
      <label className="row small" style={{ cursor: 'pointer' }}><input type="checkbox" checked={st.showQuote} onChange={(e) => s.setSettings({ showQuote: e.target.checked })} /> Spruch des Tages anzeigen (wechselt täglich und nach Tageszeit)</label>
      <div className="hr" />
      <h3 className="ein-titel" id="ein-werkstatt">Werkstatt</h3>
      <Field label="Hinweise">
        <Seg value={st.notifications ?? 'alle'} options={[{ v: 'alle', l: 'Alle' }, { v: 'wichtig', l: 'Nur wichtige' }, { v: 'aus', l: 'Aus' }]} onChange={(v) => s.setSettings({ notifications: v })} />
        <span className="xs muted">„Nur wichtige“ zählt Warnungen und Konflikte. „Aus“ blendet die Zahl aus.</span>
      </Field>
      <Hinweiszeiten />
      <div className="grid2">
        <Field label="Standarddrucker"><Sofortwahl className="select" value={st.defaultPrinterId ?? ''} onWahl={(wert) => s.setSettings({ defaultPrinterId: wert || undefined })}><option value="">{s.devices.some((d) => d.kind === 'drucker') ? '–' : 'noch kein Drucker'}</option>{s.devices.filter((d) => d.kind === 'drucker').map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</Sofortwahl></Field>
        <Field label="Bevorzugte Materialien">{mats.length === 0 ? <span className="xs muted" style={{ padding: '4px 0' }}>Noch keine Rollen</span> : <div className="pills pills--frei">{mats.map((m) => <button key={m} type="button" aria-pressed={!!st.preferredMaterials?.includes(m)} className={`pill${st.preferredMaterials?.includes(m) ? ' pill--on' : ''}`} onClick={() => s.setSettings({ preferredMaterials: st.preferredMaterials?.includes(m) ? st.preferredMaterials.filter((x) => x !== m) : [...(st.preferredMaterials ?? []), m] })}>{m}</button>)}</div>}</Field>
      </div>
      <Field label="Geräte & Werkzeuge">
        <div className="row" style={{ gap: 8, flexWrap: 'wrap', alignItems: 'center' }}><button className="btn btn--sm" onClick={() => s.openSheet({ kind: 'geraete' })}><IPrinter width={13} height={13} /> Drucker &amp; Geräte ({s.devices.filter((d) => d.kind !== 'werkzeug').length})</button><button className="btn btn--sm" onClick={() => s.openSheet({ kind: 'geraete', tab: 'werkzeuge' })}><IWrench width={13} height={13} /> Werkzeuge ({s.devices.filter((d) => d.kind === 'werkzeug').length})</button><span className="xs muted">Eigene Drucker, AMS, Trockner und Werkzeuge anlegen, bearbeiten und löschen.</span></div>
      </Field>
      {/* the card „Erste Schritte“ was put away with „Ausblenden“ and still has something to show: the way back (src/ui/ErsteSchritte.tsx) */}
      {!isDemo && st.firstStepsHidden && !schritteStand(s, hasPlace(st.location)).fertig ? (
        <Field label="Erste Schritte">
          <div className="row" style={{ gap: 8, flexWrap: 'wrap', alignItems: 'center' }}><button className="btn btn--sm" onClick={() => { s.setSettings({ firstStepsHidden: undefined }); s.toast('Die Karte „Erste Schritte“ steht wieder auf der Startseite.'); }}><IFlag width={13} height={13} /> Erste Schritte wieder zeigen</button><span className="xs muted">Die Karte auf der Startseite ist ausgeblendet.</span></div>
        </Field>
      ) : null}
      <div className="hr" />
      <h3 className="ein-titel" id="ein-ort">Ort &amp; Energie</h3>
      <OrtSuche focus={focus === 'ort'} />
      <div className="grid2">
        <Field label="PV-Anlage (kWp, 0 = keine)"><Zahlfeld step="0.5" min={0} value={st.pvKwp} onChange={(n) => { if (gilt(n)) s.setSettings({ pvKwp: n }); }} /></Field>
        <Field label="Strompreis (€/kWh)"><Zahlfeld step="0.01" min={0} value={st.pricePerKwh} onChange={(n) => { if (gilt(n)) s.setSettings({ pricePerKwh: n }); }} /></Field>
        <Field label="Leistung beim Drucken (W)"><Zahlfeld step="10" min={0} value={st.printerWatts} onChange={(n) => { if (gilt(n)) s.setSettings({ printerWatts: n }); }} /></Field>
      </div>
      <div className="hr" />
      <Field label="Verbrauch eintragen">
        <div className="row" data-lesen="zu" style={{ gap: 6, flexWrap: 'wrap' }}>
          <input className="input" type="number" style={{ width: 90 }} placeholder="Wh" aria-label="Verbrauch in Wattstunden" value={en.wh} onChange={(e) => setEn({ ...en, wh: e.target.value })} />
          <select className="select" style={{ width: 'auto' }} aria-label="Projekt" value={en.projectId} onChange={(e) => setEn({ ...en, projectId: e.target.value })}><option value="">ohne Projekt</option>{s.projects.filter((p) => !p.deletedAt).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select>
          <select className="select" style={{ width: 'auto' }} aria-label="Messung oder Schätzung" value={en.source} onChange={(e) => setEn({ ...en, source: e.target.value as 'messung' | 'schaetzung' })}><option value="messung">Messung</option><option value="schaetzung">Schätzung</option></select>
          <input className="input grow" placeholder="Notiz" aria-label="Notiz zum Verbrauch" value={en.note} onChange={(e) => setEn({ ...en, note: e.target.value })} />
          <button className="btn btn--sm" disabled={!Number(en.wh)} onClick={() => { s.addEnergy({ at: new Date().toISOString(), wh: Number(en.wh), projectId: en.projectId || undefined, pricePerKwh: st.pricePerKwh, source: en.source, note: en.note || undefined }); setEn({ ...en, wh: '', note: '' }); }}>Eintragen</button>
          <NurLesen />
        </div>
        {energy.length ? <button type="button" className="btn btn--sm ein-falt__kopf" aria-expanded={logOpen} aria-controls={logOpen ? 'ein-protokoll' : undefined} onClick={() => setLogOpen(!logOpen)}><IChevR className="ein-falt__pfeil" width={13} height={13} aria-hidden="true" /> Verbrauchsprotokoll ({energy.length})</button> : null}
        {logOpen && energy.length ? <div className="ein-protokoll" id="ein-protokoll">{energy.slice(0, 12).map((e) => <div key={e.id} data-lesen="zu" {...weich(e.id, () => !(useStore.getState().energy ?? []).some((x) => x.id === e.id))} className="row small ein-wert"><span className="muted ein-wert__tag">{fmtDate(e.at)}</span><b>{fmtNum(e.wh)} Wh</b><span className={`pill xs ${e.source === 'messung' ? 'pill--ok' : 'pill--warn'}`}>{sourceLabel(e.source)}</span><span className="muted grow ellipsis ein-wert__was">{s.projects.find((p) => p.id === e.projectId)?.name ?? '–'}{e.note ? ` · ${e.note}` : ''}</span><span>{fmtEur((e.wh / 1000) * e.pricePerKwh)}</span><button className="btn btn--icon btn--ghost ein-wert__weg" aria-label="Eintrag löschen" title="Löschen" onClick={() => s.deleteEnergy(e.id)}><ITrash width={11} height={11} /></button></div>)}{energy.length > 12 ? <span className="xs muted">Die 12 neuesten von {energy.length} Einträgen.</span> : null}</div> : null}
        <span className="xs muted">{summen ? `${summen} (Verbrauch × Preis). ` : ''}Gemessenes und Geschätztes bleiben getrennt. Was du nicht einträgst, fehlt in den Summen.</span>
      </Field>
      <div className="hr" />
      <h3 className="ein-titel" id="ein-daten">Daten &amp; Konto</h3>
      <Field label="Werkstatt">
        <div className="row" style={{ gap: 8, flexWrap: 'wrap', alignItems: 'center' }}><span className={`ws-chip ws-chip--${workspace}`}><i className="dot" />{WORKSPACE_META[workspace].label}</span><button className="btn btn--sm" onClick={() => s.openSheet({ kind: 'bereich' })}>Werkstatt wechseln</button><span className="xs muted">{WORKSPACE_META[workspace].hint}</span></div>
      </Field>
      <Field label="Konto">
        <div className="row" style={{ gap: 8, flexWrap: 'wrap', alignItems: 'center' }}><button className="btn btn--sm" onClick={() => s.openSheet({ kind: 'konto' })}><IUser width={13} height={13} /> Konto &amp; Abgleich</button><button className="btn btn--sm" onClick={() => s.openSheet({ kind: 'datenschutz' })}>Datenschutz und Konto löschen</button><span className="xs muted">{kontoHinweis(auth)}</span></div>
      </Field>
      <Field label="Sicherung"><Sicherung exportJson={exportJson} leise={() => setFrage(null)} halt={(f) => setHalt(() => f)} /></Field>
      <Field label="Daten">
        <Speicherstand takt={`${s.prints.length}|${s.tasks.length}|${s.projects.length}`} sichern={exportJson} zeig={focus === 'speicher' ? zeigMitte : undefined} />
        {/* (data-lesen: emptying changes the workshop, a member who only reads gets it locked with the reason. src/lib/lesen.ts) */}
        <div className="row" data-lesen="zu" style={{ gap: 6, flexWrap: 'wrap' }}>
          <button className="btn btn--sm btn--ghost btn--danger" aria-expanded={frage?.art === 'leeren'} onClick={() => { setFrage(frage?.art === 'leeren' ? null : { art: 'leeren' }); }}><IRefresh width={13} height={13} /> {isDemo ? 'Beispieldaten zurücksetzen' : 'Werkstatt leeren'}</button>
          <NurLesen />
        </div>
        {frage?.art === 'leeren' ? (
          <div className="import-frage" ref={zeig} role="group" aria-label={isDemo ? 'Zurücksetzen bestätigen' : 'Leeren bestätigen'}>
            <b className="small">{isDemo ? 'Alle Änderungen verwerfen und mit den Beispieldaten neu beginnen?' : 'Wirklich alle Projekte, Rollen, Drucke und Termine in „Meine Werkstatt“ löschen?'}</b>
            {isDemo ? null : <span className="small">Deine Geräte, Werkzeuge und Einstellungen bleiben. Bist du angemeldet, wird der leere Stand auch in dein Konto übernommen.</span>}
            <span className="xs muted">Danach kannst du es einige Sekunden lang rückgängig machen.</span>
            <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}><button className="btn btn--sm btn--danger" onClick={() => { setFrage(null); s.resetDemo(); }}>{isDemo ? 'Zurücksetzen' : 'Leeren'}</button><button className="btn btn--sm btn--ghost" onClick={() => setFrage(null)}>Abbrechen</button></div>
          </div>
        ) : null}
      </Field>
      <Field label={`Papierkorb (${trash.length})`}>
        {trash.length === 0 ? <span className="xs muted">Leer.</span> : trash.map((p) => <div key={p.id} className="row small" data-lesen="zu"><span className="grow ellipsis">{p.name}</span><span className="xs muted">{fmtDate(p.deletedAt)}</span><button className="btn btn--sm" onClick={() => { s.restoreProject(p.id); s.toast(`„${p.name}“ wiederhergestellt`); }}>Wiederherstellen</button><button className="btn btn--sm btn--ghost btn--danger" aria-expanded={frage?.art === 'endgueltig' && frage.id === p.id} onClick={() => setFrage(frage?.art === 'endgueltig' && frage.id === p.id ? null : { art: 'endgueltig', id: p.id })}>Endgültig</button></div>)}
        {trash.filter((p) => frage?.art === 'endgueltig' && frage.id === p.id).map((p) => (
          <div key={p.id} className="import-frage" ref={zeig} role="group" aria-label="Endgültig löschen bestätigen">
            <b className="small">„{p.name}“ endgültig löschen?</b>
            <span className="small">Aufgaben und offene Drucke des Projekts werden entfernt, fertige Drucke bleiben im Eingang erhalten.</span>
            <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}><button className="btn btn--sm btn--danger" onClick={() => { setFrage(null); s.purgeProject(p.id, aktuellerTagebuchSchluessel(p.id)); }}>Endgültig löschen</button><button className="btn btn--sm btn--ghost" onClick={() => setFrage(null)}>Abbrechen</button></div>
          </div>
        ))}
      </Field>
      <div className="hr" />
      <button className="btn ein-ueber" onClick={() => s.openSheet({ kind: 'ueber' })}><IInfo width={14} height={14} /> Über die App</button>
    </Sheet>
  );
}

/** The keys of the desktop, named once where one looks for help (src/App.tsx, CommandBar.tsx, Projekte.tsx). */
const TASTEN = [
  ['Strg K', 'Suchen und Befehle, noch einmal: schließen. Auch die Taste /'], ['0 bis 6', 'Start und die sechs Welten. Alt gedrückt halten zeigt die Ziffern'],
  ['Strg Z', 'Den letzten Schritt zurücknehmen, solange der Hinweis steht'], ['← →', 'In Projekte und Archiv zur nächsten Insel'], ['A', 'In Projekte: alle Inseln auf einen Blick'], ['Esc', 'Schließen oder eine Ebene zurück'],
] as const;

export function UeberSheet() {
  const closeSheet = useStore(s => s.closeSheet);
  const openSheet = useStore(s => s.openSheet);
  return (
    <Sheet title="Über die App" icon={<IInfo />} onClose={closeSheet}
      foot={<button className="btn" onClick={() => openSheet({ kind: 'einstellungen' })}>Zurück zu den Einstellungen</button>}>
      <p className="small">3Druckwerkbank, Stand {standMeta('wb-stand-datum') || 'unbekannt'} (
        <span title="Kennung dieses Stands">{standMeta('wb-stand') || 'unbekannt'}</span>).
        Die Werkbank läuft als Web-App auf dem Computer und am Handy.</p>
      <div className="reise-einstieg"><ReiseStart /></div>
      <Field label="Hilfe zur Werkbank">
        <div className="reise-hilfe">
          {stationen.map(station => <details key={station.ziel}>
            <summary>{station.titel}</summary>
            <p className="small">{station.text} {station.tipp}</p>
          </details>)}
        </div>
      </Field>
      {document.querySelector('.m-shell') ? null : <Field label="Tasten">
        <dl className="tasten small">
          {TASTEN.map(([taste, was]) => <div key={taste}><dt><kbd>{taste}</kbd></dt><dd>{was}</dd></div>)}
        </dl>
      </Field>}
      <Field label="Beispiel und eigene Werkstatt">
        <p className="small">Die Beispiel-Werkstatt enthält erfundene Daten. Sie liegt getrennt von deiner
          eigenen Werkstatt im Browser. Über den Namen der Werkstatt ganz oben wechselst du.</p>
        <p className="small">Unter „Konto“ siehst du den Abgleich deiner eigenen Werkstatt.
          In den Einstellungen kannst du für die offene Werkstatt eine Sicherungsdatei herunterladen.</p>
      </Field>
      <Field label="Messwerte und Schätzungen">
        <p className="small">Druckzeiten und Solarfenster sind Planungshilfen. Wetterdaten stammen von Open-Meteo.
          Die Wetterhinweise der Werkbank ersetzen keine amtlichen Warnungen.</p>
      </Field>
      <p className="xs muted">Die Inseln und Landschaften verbinden eigene Bildvorlagen mit KI-generierten Motiven.</p>
    </Sheet>
  );
}
