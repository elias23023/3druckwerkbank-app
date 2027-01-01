import { Fragment, useEffect, useState, type ReactNode } from 'react';
import type { Dateistand } from '../forms/useDruckdatei';
import type { Platte } from '../lib/druckdatei';
import { fmtDuration, fmtGrams } from '../lib/format';
import { ICheck, ICube, IFile } from './Icons';

/** iOS and Android grey out every file whose ending they do not know, so a finger gets the whole list and the reader says what fits. */
const ARTEN = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches ? undefined : '.3mf,.gcode,.gco';
/** The hidden file field inside a label that is drawn as a button. */
export function Dateiwahl({ onDatei, name = 'Druckdatei öffnen', fokus }: { onDatei: (f: File) => void; name?: string; fokus?: boolean }) {
  return <input type="file" accept={ARTEN} className="datei-leise" aria-label={name} autoFocus={fokus} data-sofort onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); e.currentTarget.click(); } }}
    onChange={(e) => { const f = e.target.files?.[0]; e.currentTarget.value = ''; if (f) onDatei(f); }} />;
}

/** Addresses for the pictures of the plates, given back when the file goes. */
function useBilder(plates: readonly Platte[] | undefined): ReadonlyMap<number, string> {
  const [bilder, setBilder] = useState<ReadonlyMap<number, string>>(new Map());
  useEffect(() => {
    const m = new Map((plates ?? []).flatMap((p) => (p.picture ? [[p.index, URL.createObjectURL(p.picture)] as const] : []))); setBilder(m);
    return () => { for (const u of m.values()) URL.revokeObjectURL(u); };
  }, [plates]);
  return bilder;
}
/** The picture the slicer made of a plate; without one (or a broken one) the sign of a thing. */
function Plattenbild({ url }: { url?: string }) {
  const [kaputt, setKaputt] = useState<string>();
  return <span className="druckdatei__bild">{url && url !== kaputt ? <img src={url} alt="" onError={() => setKaputt(url)} /> : <ICube aria-hidden />}</span>;
}
const gramm = (p: Platte) => p.grams ?? (p.parts.length && p.parts.every((x) => x.grams !== undefined) ? p.parts.reduce((n, x) => n + (x.grams ?? 0), 0) : undefined);

/** From more plates than this on only the group with the chosen one stands there: with 64 the fields of the form lay thirty rows further down. */
const PLATTEN = 12;
/**
 * The place for a print file at the top of "Druck planen": first one calm row to tap (a file can be let go anywhere over the form,
 * src/ui/Dateiablage.tsx), then the file with its picture, and with several plates the choice between them. What it filled in and
 * what is a guess stands beside the fields themselves.
 */
export function Druckdateiplatz({ stand, zeile, hinweise, geplant, onDatei, onPlatte, fokus, children }: {
  stand: Dateistand; /** who made it and for what */ zeile?: string; hinweise: readonly ReactNode[]; /** plates that are planned already */ geplant: ReadonlySet<number>; onDatei: (f: File) => void; onPlatte: (index: number) => void; fokus?: boolean; children?: ReactNode;
}) {
  const plates = stand.art === 'da' ? stand.x.plates : undefined, bilder = useBilder(plates), mehrere = (plates?.length ?? 0) > 1, [ganz, setGanz] = useState<readonly Platte[]>();
  const bei = plates && stand.art === 'da' ? Math.max(0, plates.findIndex((p) => p.index === stand.index)) : 0, ab = bei - (bei % PLATTEN), kurz = (plates?.length ?? 0) > PLATTEN && ganz !== plates, sicht = kurz ? plates?.slice(ab, ab + PLATTEN) : plates;
  if (stand.art === 'leer') return (
    <label className="druckdatei druckdatei--leer"><IFile aria-hidden /><span className="druckdatei__text"><b>Druckdatei öffnen</b><span>Füllt den Bogen aus.<span className="druckdatei__ziehen"> Du kannst sie auch hierher ziehen.</span></span></span>
      <Dateiwahl onDatei={onDatei} fokus={fokus} /></label>
  );
  return (
    <div className="druckdatei-feld" data-stand={stand.art}>
      <div className="druckdatei">
        {mehrere ? <IFile aria-hidden /> : <Plattenbild url={plates && bilder.get(plates[0].index)} />}
        <span className="druckdatei__text"><b title={stand.name}>{(stand.name.match(/[^._-]*[._-]|[^._-]+$/g) ?? []).map((t, i) => <Fragment key={i}>{i ? <wbr /> : null}{t}</Fragment>)}</b><span>{stand.art === 'liest' ? 'wird gelesen …' : stand.art === 'satz' ? 'nicht lesbar' : zeile || 'Druckdatei'}</span></span>
        <label className="btn btn--sm btn--ghost druckdatei__andere">andere<Dateiwahl onDatei={onDatei} name="Andere Druckdatei öffnen" /></label>
      </div>
      <div className="druckdatei__saetze" role="status">{stand.art === 'satz' ? <p className="small">{stand.satz}</p> : hinweise.map((h, i) => <p key={i} className="small">{h}</p>)}</div>
      {mehrere && plates ? <>
        <div className="druckplatten" role="group" aria-label="Platte wählen">
          {sicht?.map((p) => { const an = stand.art === 'da' && stand.index === p.index, g = gramm(p), da = geplant.has(p.index); return (
            <button key={p.index} type="button" className="druckplatte" aria-pressed={an} onClick={() => onPlatte(p.index)}>
              {plates.some((x) => x.picture) ? <Plattenbild url={bilder.get(p.index)} /> : null}{da ? <i className="druckplatte__da" aria-hidden><ICheck width={13} height={13} /></i> : null}
              <b>{p.name ?? `Platte ${p.index}`}</b><span>{[p.minutes === undefined ? '' : fmtDuration(p.minutes), g === undefined ? '' : fmtGrams(Math.max(1, g))].filter(Boolean).map((t) => t.replace(/ /g, '\u00a0')).join(', ') || 'ohne Angaben'}</span>{da ? <em>geplant</em> : null}
            </button>); })}
        </div>
        {kurz ? <button type="button" className="link small druckdatei__alle" onClick={() => setGanz(plates)}>alle {plates.length} Platten zeigen</button> : null}
        <p className="small muted druckdatei__zahl">{geplant.size ? `Geplant: ${geplant.size} von ${plates.length} Platten.` : 'Jede Platte wird ein eigener Druck. Nach dem Eintragen kommt die nächste.'}</p>
      </> : null}
      {children}
    </div>
  );
}
