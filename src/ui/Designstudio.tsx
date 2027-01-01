import { useEffect, useId, useRef, useState } from 'react';
import { useStore } from '../store';
import { profilAblegen, profilcode, profilHolen, plaetze, type Designprofil, type Platz } from '../lib/designprofile';
import { ersteBlattseite, inselbilder, kartenglas, lichtsaum, lieblingsinsel } from '../lib/geraetegrafik';
import { fmtTime } from '../lib/format';
import { todayDaily } from '../lib/weather';
import { greeting } from '../lib/time';
import { timeLook, NIGHT_LOOKS } from '../scene/looks';
import { LABELS, ORDER } from '../scene/worldLayouts';
import { islandSrc, islandNightSrc } from '../scene/Island';
import { Field, Seg } from './Glass';
import { Glaskante, spiegelung } from './Glaskante';
import { blattVorgeben } from './Tagwerk';
import { IDown, ISparkle } from './Icons';

const farbe = { natur: 'Natur', rose: 'Rosé', salbei: 'Salbei' };
const ersteSeite = { auto: 'Nach Tageszeit', spruch: 'Spruch', tagwerk: 'Tagwerk' };
const glasart = { system: 'Systemglas', fluss: 'Flüssigglas', kontrast: 'Mehr Kontrast' };
const bildart = { auto: 'Automatische Bildqualität', sparsam: 'Sparsam', fein: 'Fein' };

/** How long a question of the profile row must have stood before an answer counts (ms). */
const FRISCH = 500;

// Show the current greeting in the preview only. A profile holds only the choices in Designprofil.
function Glasvorschau({ wahl }: { wahl: Designprofil }) {
  const name = useStore(s => s.settings.userName);
  const weather = useStore(s => s.weather);
  const now = new Date();
  const heute = todayDaily(weather?.data, now);
  const abend = NIGHT_LOOKS.has(timeLook(now, heute?.sunrise, heute?.sunset));
  const bild = (abend ? islandNightSrc : islandSrc)(wahl.insel, 256);
  return <div className="glasprobe" aria-hidden data-abend={abend}>
    <div className="glasprobe__fenster" onPointerMove={spiegelung} onPointerDown={spiegelung}>
      <Glaskante />
      <img className="designstudio__insel" key={bild} src={bild} alt="" decoding="async" draggable={false}
        onError={e => { e.currentTarget.hidden = true; }} />
      <span className="glasprobe__gruss">{greeting(now)}{name ? ', ' + name : ''}</span>
      <span className="glasprobe__zeit">{fmtTime(now)}</span>
    </div>
  </div>;
}

function Profilplatz({ platz, wahl }: { platz: Platz; wahl: Designprofil }) {
  const toast = useStore(s => s.toast);
  const [profil, setProfil] = useState(() => profilHolen(platz));
  const [frage, setFrage] = useState<'ersetzen' | 'leeren' | null>(null);
  const gleich = profil && profilcode(profil) === profilcode(wahl);
  // The row changes its buttons with every step. Each is a button of its own (`key`): without it „Ja, löschen“ was the very
  // button that read „Löschen“ a moment before, it kept the focus, and a second Enter or the second half of a double tap deleted
  // the profile (there is no „Rückgängig“ for it). `druck`: a press changed the row, when, and which question stood there.
  // The time is `performance.now()` like in Sheet.tsx: it runs on when the clock of the device is set (or held by a test).
  const zeile = useRef<HTMLDivElement>(null), druck = useRef<{ at: number; frage: typeof frage; holen: boolean } | null>(null);
  const merke = () => { druck.current = { at: performance.now(), frage, holen: true }; };
  /** the second half of a double press does not answer a question that has only just come up (src/lib/doppeltipp.ts: the same for sheets) */
  const zaehlt = () => !druck.current || performance.now() - druck.current.at >= FRISCH;
  const frag = (f: typeof frage) => { merke(); setFrage(f); };
  // The pressed button is gone: the keyboard stays in the row. After „Abbrechen“ on the button that asked, else on the first one.
  // Once, in the drawing that the press brought (`holen`): a choice made elsewhere in the studio never pulls the keyboard here.
  useEffect(() => {
    const d = druck.current, el = zeile.current; if (!d?.holen || !el) return;
    d.holen = false;
    if (el.contains(document.activeElement) || performance.now() - d.at > FRISCH) return;   // (a press that drew nothing is forgotten)
    (el.querySelector<HTMLElement>(d.frage ? `[data-fragt="${d.frage}"]` : 'button') ?? el.querySelector<HTMLElement>('button'))?.focus({ preventScroll: true });
  });
  const anwenden = (p: Designprofil) => {
    const gespeichert = [
      kartenglas.waehle(p.glas), inselbilder.waehle(p.bilder), lichtsaum.waehle(p.licht),
      blattVorgeben(p.blatt), lieblingsinsel.waehle(p.insel),
    ];
    toast(gespeichert.every(Boolean) ? 'Profil ' + platz + ' übernommen.' :
      'Profil angewendet. Der Browser konnte einige Einstellungen nur für diese Sitzung übernehmen.');
  };
  const ablegen = (p: Designprofil | null) => {
    if (!zaehlt()) return;
    merke(); setFrage(null);
    if (!profilAblegen(platz, p)) {
      toast('Der Browser konnte das Profil nicht ändern.');
      return;
    }
    setProfil(p);
    toast('Profil ' + platz + (p ? ' gespeichert.' : ' geleert. Deine Ansicht bleibt erhalten.'));
  };
  return <>
    <span className="small designstudio__stand" role="status">
      {frage === 'leeren' ? 'Profil ' + platz + ' löschen? Deine Ansicht bleibt erhalten.' :
        frage === 'ersetzen' ? 'Profil ' + platz + ' durch deine aktuelle Ansicht ersetzen?' :
          profil ? <>
            <b>{gleich ? 'Aktuell · ' : ''}{LABELS[profil.insel][0]} · {farbe[profil.licht]}</b>
            <span>{[glasart[profil.glas], bildart[profil.bilder], ersteSeite[profil.blatt]].join(' · ')}</span>
          </> : 'Dieser Platz ist frei. Speichere hier deine aktuelle Ansicht.'}
    </span>
    <div className="designstudio__aktionen" ref={zeile}>
      {frage ? <>
        <button key="abbrechen" type="button" className="btn btn--sm" autoFocus onClick={() => frag(null)}>Abbrechen</button>
        <button key={'ja-' + frage} type="button" className={frage === 'leeren' ? 'btn btn--sm btn--danger' : 'btn btn--sm'} onClick={() => ablegen(frage === 'leeren' ? null : wahl)}>
          {frage === 'leeren' ? 'Ja, löschen' : 'Ja, ersetzen'}
        </button>
      </> : profil ? <>
        {!gleich && <button key="anwenden" type="button" className="btn btn--sm btn--primary" onClick={() => { merke(); anwenden(profil); }}>Anwenden</button>}
        {!gleich && <button key="ersetzen" type="button" className="btn btn--sm" data-fragt="ersetzen" onClick={() => frag('ersetzen')}>Ersetzen</button>}
        <button key="loeschen" type="button" className="btn btn--sm btn--ghost" data-fragt="leeren" onClick={() => frag('leeren')}>Löschen</button>
      </> : <button key="speichern" type="button" className="btn btn--sm btn--primary" onClick={() => ablegen(wahl)}>
        Als Profil {platz} speichern
      </button>}
    </div>
  </>;
}

export function Designstudio() {
  const id = useId();
  const [offen, setOffen] = useState(false);
  const [platz, setPlatz] = useState<Platz>('1');
  const toast = useStore(s => s.toast);
  const zeigeSpruch = useStore(s => s.settings.showQuote);
  const wahl: Designprofil = {
    glas: kartenglas.useWahl(), bilder: inselbilder.useWahl(), licht: lichtsaum.useWahl(),
    blatt: ersteBlattseite.useWahl(), insel: lieblingsinsel.useWahl(),
  };
  const rueckmeldung = (ok: boolean) => {
    if (!ok) toast('Diese Wahl gilt nur für die aktuelle Sitzung.');
  };
  return <section className="designstudio" aria-label="Designstudio">
    <button className="btn designstudio__kopf" type="button" aria-controls={id} aria-expanded={offen}
      onClick={() => setOffen(!offen)}>
      <ISparkle width={17} height={17} />Startseite &amp; Designprofile<IDown width={18} height={18} />
    </button>
    <Glasvorschau wahl={wahl} />
    <span className="small designstudio__legende">
      <b>Live-Vorschau</b> · {LABELS[wahl.insel][0]} · {farbe[wahl.licht]}
      {zeigeSpruch ? ' · ' + ersteSeite[wahl.blatt] : ''}
    </span>
    <div id={id} hidden={!offen}>
      {offen && <div className="designstudio__inhalt">
        <Field label="Lichtsaum der beiden Karten">
          <Seg value={wahl.licht} options={[
            { v: 'natur', l: farbe.natur }, { v: 'rose', l: farbe.rose }, { v: 'salbei', l: farbe.salbei },
          ]} onChange={v => rueckmeldung(lichtsaum.waehle(v))} />
        </Field>
        <Field label="Lieblingsinsel">
          <select className="select" value={wahl.insel} onChange={e => {
            const insel = ORDER.find(w => w === e.target.value);
            if (insel) rueckmeldung(lieblingsinsel.waehle(insel));
          }}>
            {ORDER.map(w => <option value={w} key={w}>{LABELS[w][0]}</option>)}
          </select>
          <span className="xs muted">Am Computer scrollst du direkt zu dieser Insel. Am Handy steht sie ganz vorne.</span>
        </Field>
        <Field label="Erste Seite im Ideenfeld">
          <Seg value={wahl.blatt} options={[
            { v: 'auto', l: 'Auto' }, { v: 'spruch', l: 'Spruch' }, { v: 'tagwerk', l: 'Tagwerk' },
          ]} onChange={v => rueckmeldung(blattVorgeben(v))} />
          <span className="xs muted">{zeigeSpruch ?
            'Auto zeigt abends dein Tagwerk. Ohne Einträge bleibt der Spruch. Du kannst die Karte weiter umdrehen.' :
            'Das Ideenfeld ist ausgeblendet. Du kannst „Spruch des Tages anzeigen“ weiter unten aktivieren.'}</span>
        </Field>
        <Field label="Designprofile auf diesem Gerät">
          <Seg value={platz} options={plaetze.map(v => ({ v, l: 'Profil ' + v }))} onChange={setPlatz} />
          <Profilplatz key={platz} platz={platz} wahl={wahl} />
          <span className="xs muted">Glas, Bildqualität, Lichtsaum, Lieblingsinsel und Ideenfeld bleiben in diesem Browser. Die Profile gelten auch nach dem Abmelden.</span>
        </Field>
      </div>}
    </div>
  </section>;
}
