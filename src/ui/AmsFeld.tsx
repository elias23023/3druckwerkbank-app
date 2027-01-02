import { useShallow } from 'zustand/react/shallow';
import { trayActive, type BambuAms, type BambuDevice, type BambuTray } from '../lib/bambu';
import { amsName, trayName, trayOrt, trayRest } from '../lib/bambuRollen';
import { faecherVonHand, pflegezeile, type Fachbild } from '../lib/druckecke';
import { fmtDuration, fmtGrams } from '../lib/format';
import { useStore } from '../store';
import type { Device, Spool } from '../types';
import { useFachrollen } from './BambuLive';
import { Pflege } from './Druckerbank';
import { Filamentrolle } from './Filamentrolle';
import { Panel } from './Glass';
import { IChevR, ILayers, IPlus } from './Icons';
import { feuchteWort, Hygrometer } from './Messing';

/**
 * The AMS of the world 3D-Druck as a real thing: the spools stand in their housing as they stand on the shelf of the material world,
 * in their colour and as full as they are; the slot the print takes from is lit. A tap on a slot chooses its spool (sheet `fach`).
 * Two sources, one picture:
 * - `ams`: the device the person fills by hand (Device.slots); `klima` is what its printer reports about the air in it;
 * - `live`: a printer of the Bambu cloud. What it reports wins, a tap leads to the spool in the material or takes it there.
 * The field takes the housing sizes from the number of slots (`data-reihen`), it never rolls. Sizes: src/styles/runde/druck.css.
 */
interface Zeile extends Fachbild { titel?: string; onTap?: () => void; /** reported, but not in the material yet */ neu?: () => void }

function Gehaeuse({ faecher, name }: { faecher: Zeile[]; name: string }) {
  return (
    <div className="amsf" role="group" aria-label={name} data-n={faecher.length}>
      <div className="amsf__wanne">
        {faecher.map((f) => {
          const inhalt = <><span className="amsf__rolle" data-leer={f.leer ? '' : undefined}>{f.leer ? <IPlus width={22} height={22} /> : <Filamentrolle spool={f.stand} />}</span><span className="amsf__nr"><i />{f.nr}</span></>;
          return f.onTap ? <button key={f.key} type="button" className={`amsf__fach${f.aktiv ? ' on' : ''}`} title={f.titel} onClick={f.onTap} aria-label={`Slot ${f.nr}: ${[f.name, f.rest, f.aktiv ? 'druckt gerade daraus' : ''].filter(Boolean).join(', ')}`}>{inhalt}</button>
            : <span key={f.key} className={`amsf__fach${f.aktiv ? ' on' : ''}`} title={f.titel}>{inhalt}</span>;
        })}
      </div>
      <div className="amsf__namen">
        {faecher.map((f) => <span key={f.key} className="amsf__name"><b title={f.name}>{f.name}</b>{f.rest ? <span className={f.warm ? 'amsf__rest--warm' : undefined}>{f.rest}</span> : null}{f.neu ? <button type="button" className="link amsf__neu" onClick={f.neu}>ins Material</button> : null}</span>)}
      </div>
    </div>
  );
}

/** The air in the housing: hygrometer, reading and what it means for the filament; what the unit reports besides stands behind it. */
function Klima({ u }: { u: BambuAms }) {
  if (u.humidityPct === undefined) { const t = [u.humidity !== undefined ? `Feuchte-Stufe ${u.humidity} von 5` : '', u.temp !== undefined ? `${u.temp} °C` : '', u.dryMin ? `trocknet noch ${fmtDuration(u.dryMin)}` : ''].filter(Boolean).join(' · '); return t ? <p className="amsf-klima muted">{t}</p> : null; }
  const w = feuchteWort(u.humidityPct);
  return <div className="amsf-klima"><span className="amsf-klima__uhr"><Hygrometer wert={u.humidityPct} /></span><b title="Faustregel dieser App: bis 20 % trocken, bis 40 % geht noch, darüber feucht">{u.dryMin ? 'trocknet' : w.wort}</b><span>{u.humidityPct} % Feuchte{u.temp === undefined ? '' : `, ${u.temp} °C`}{u.dryMin ? `, noch ${fmtDuration(u.dryMin)}` : ''}</span></div>;
}

export function AmsFeld({ ams, live, klima, druckt, drucker, now, delay }: { ams?: Device; live?: BambuDevice; klima?: BambuAms; /** the spools of the running print */ druckt?: string | readonly string[]; /** the printer it stands on, for the title */ drucker?: string; now: number; delay?: number }) {
  const { spools, openSheet } = useStore(useShallow((s) => ({ spools: s.spools as Spool[], openSheet: s.openSheet }))), rollen = useFachrollen();
  const l = live?.live ?? undefined, units = l?.ams ?? [], viele = units.length > 1;
  const gemeldet = (t: BambuTray, u: number, nr: string): Zeile => {
    const sp = rollen.known(t), g = trayRest(t), ort = trayOrt(u, t.slot);
    return { key: `${u}-${t.slot}`, nr, index: t.slot, leer: !!t.empty, name: t.empty ? 'leer' : sp?.label ?? t.name ?? t.type ?? 'unbekannt', rest: t.empty ? '' : g !== undefined ? fmtGrams(g) : t.remain !== undefined ? `${t.remain} %` : '', warm: !t.empty && t.remain !== undefined && t.remain < 10,
      stand: { initialGrams: 100, remainingGrams: t.empty ? 0 : Math.max(0, Math.min(100, t.remain ?? 100)), colorHex: t.color ?? '#777777' }, aktiv: !!l && trayActive(l, u, t.slot), spoolId: sp?.id,
      titel: [ort, t.name ?? t.type, t.tempMin && t.tempMax ? `Düse ${t.tempMin}–${t.tempMax} °C` : '', t.dryTemp && t.dryHours ? `Trocknen laut Hersteller: ${t.dryTemp} °C, ${t.dryHours} h` : ''].filter(Boolean).join(' · '),
      onTap: sp ? () => openSheet({ kind: 'spule', spoolId: sp.id }) : undefined, neu: !t.empty && t.type && !sp ? () => rollen.take(t, ort) : undefined };
  };
  // units with one slot (AMS HT) and the holder outside share a housing: each alone would be a wall of glass around one spool
  const einzeln = [...units.filter((u) => u.trays.length === 1).map((u) => gemeldet(u.trays[0], u.id, trayName(u.id, u.trays[0].slot))), ...(l?.ext ? [gemeldet(l.ext, 0, 'außen')] : [])];
  const grosse = units.filter((u) => u.trays.length !== 1);
  const hand = !l && ams ? faecherVonHand(ams, spools, druckt).map((f): Zeile => ({ ...f, titel: f.leer ? 'Rolle einlegen' : `${f.name}: Rolle wechseln`, onTap: () => openSheet({ kind: 'fach', deviceId: ams.id, index: f.index }) })) : [];
  const reihen: Zeile[][] = []; for (let i = 0; i < hand.length; i += 4) reihen.push(hand.slice(i, i + 4));
  const offen = l ? rollen.offen(l) : 0, zeilen = reihen.length + grosse.length + (einzeln.length ? 1 : 0), pflege = ams ? pflegezeile(ams, now) : undefined;
  if (!zeilen) return null;
  return (
    <Panel title={drucker ? `AMS am ${drucker}` : ams?.name || 'AMS'} className="amsf-feld" icon={<ILayers />} delay={delay}
      right={ams ? <button className="btn btn--icon btn--ghost amsf-feld__auf" aria-label={`${ams.name || 'AMS'} öffnen`} title={`${ams.name || 'AMS'} öffnen`} onClick={() => openSheet({ kind: 'geraet', deviceId: ams.id })}><IChevR width={15} height={15} /></button> : undefined}>
      <div className="amsf-reihen" data-reihen={Math.min(3, zeilen)}>
        {klima && !l ? <Klima u={klima} /> : null}
        {reihen.map((r, i) => <Gehaeuse key={i} faecher={r} name={ams?.name || 'AMS'} />)}
        {grosse.map((u) => <div key={u.id} className="amsf-einheit"><Klima u={u} /><Gehaeuse name={amsName(u.id)} faecher={u.trays.map((t) => gemeldet(t, u.id, viele ? trayName(u.id, t.slot) : String(t.slot + 1)))} /></div>)}
        {einzeln.length ? <Gehaeuse name="Einzelne Rollen" faecher={einzeln} /> : null}
      </div>
      {offen > 1 ? <button className="btn btn--sm amsf-feld__alle" onClick={rollen.alle} title="Legt alle Rollen aus dem AMS im Material an und gleicht bekannte an">Alle {offen} Rollen ins Material</button> : null}
      {pflege && ams ? <Pflege d={ams.id} name={ams.name} z={pflege} /> : null}
    </Panel>
  );
}
