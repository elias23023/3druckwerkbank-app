import { useMemo } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { useBambu } from '../lib/bambu';
import { projektBedarf } from '../lib/bedarf';
import { fmtDuration, fmtGrams, kurzTag, mehr, resultLabel } from '../lib/format';
import { farbbild } from '../lib/druckform';
import { teileVon } from '../lib/druckteile';
import { projektdrucke, type Projektdruck } from '../lib/projektdrucke';
import { druckzeilen } from '../lib/tagwerk';
import { useStore } from '../store';
import type { Project, Spool } from '../types';
import { Druckuhr } from './Messing';
import { tipp } from './tipp';

/** The prints of a project in their order, a running one with the numbers its printer reports. */
export function useProjektdrucke(pid: string, now: Date): Projektdruck[] {
  const prints = useStore((s) => s.prints), devices = useStore((s) => s.devices), bambu = useBambu(), t = now.getTime();
  return useMemo(() => projektdrucke(pid, prints, druckzeilen({ prints, devices }, t, bambu.linked ? bambu.devices : [])), [pid, prints, devices, bambu.linked, bambu.devices, t]);
}

const wort = ({ pr, art }: Projektdruck) => (art === 'wartet' ? `wartet · ${fmtDuration(pr.estimatedMinutes)}` : art === 'aus' ? 'abgebrochen' : resultLabel(pr.result) || 'fertig');

/** One row: the colour it is printed in, its name, what it does or what became of it. A running print has its brass dial. */
function Druckreihe({ d, farbe, tag }: { d: Projektdruck; farbe?: string; tag: boolean }) {
  const openSheet = useStore((s) => s.openSheet), laeuft = d.pct !== undefined;
  return (
    <div className={`pdruck${laeuft ? ' pdruck--laeuft' : ''}`} data-art={d.art} {...tipp(() => openSheet({ kind: 'druck', printId: d.pr.id }))}>
      {laeuft ? <span className="pdruck__uhr"><Druckuhr pct={d.pct ?? 0} ton={d.art === 'faellig' ? 'faellig' : 'lauf'} /></span> : <span className="swatch pdruck__farbe" style={{ background: farbe ?? 'transparent' }} />}
      <span className="pdruck__name"><b className="ellipsis">{d.pr.name}</b>{laeuft ? <span className="pdruck__stand">{d.stand}</span> : null}</span>
      {laeuft ? null : <span className="pdruck__wort">{wort(d)}{tag && d.pr.finishedAt ? <span className="pdruck__tag"> · {kurzTag(d.pr.finishedAt)}</span> : null}</span>}
    </div>
  );
}

/** How far a need is printed (green) and planned (amber). One bar for the panel and the sheet: the sheet had one of its own whose amber meant "reserved by anybody". */
export function Bedarfsbalken({ need, printed, own }: { need: number; printed: number; own: number }) {
  const t = (n: number) => `${Math.min(100, Math.max(0, (n / Math.max(1, need)) * 100))}%`;
  return <span className="pbedarf__balken" aria-hidden><i style={{ width: t(printed) }} title="gedruckt" /><i data-teil="plan" style={{ width: t(Math.min(own, need - Math.min(need, printed))) }} title="geplant" /></span>;
}

/** One need of the project: how much of it is printed, what is planned, and whether the spool holds the rest. */
function Bedarfsreihe({ sp, need, printed, own, missing, open }: { sp: Spool; need: number; printed: number; own: number; missing: number; open: number }) {
  const openSheet = useStore((s) => s.openSheet);
  const satz = missing > 0 ? `Es fehlen ${fmtGrams(missing)}` : open <= 0 ? 'Alles gedruckt' : 'Rolle reicht';   // (no grams: what the spool holds for this project, its own prints among it, is another number than the „frei“ of the spool)
  return (
    <div className="pbedarf" {...tipp(() => openSheet({ kind: 'spule', spoolId: sp.id }))}>
      <span className="swatch pbedarf__farbe" style={{ background: sp.colorHex }} />
      <span className="pbedarf__zeile"><b className="ellipsis">{sp.label}</b><span>{printed > 0 ? `${fmtGrams(printed)} von ${fmtGrams(need)}` : fmtGrams(need)}</span></span>
      <Bedarfsbalken need={need} printed={printed} own={own} />
      <span className={`pbedarf__satz${missing > 0 ? ' pbedarf__satz--fehlt' : ''}`}>{satz}</span>
    </div>
  );
}

/**
 * "Drucke & Material" of the opened project, both shells: what runs or was printed, and under it from which spool, how much is
 * still to come and whether there is enough (src/lib/bedarf.ts). `drucke`, `rollen`: how many rows stand here; the rest is in the sheet.
 */
export function DruckeUndMaterial({ p, liste, drucke, rollen }: { p: Project; liste: readonly Projektdruck[]; drucke: number; rollen: number }) {
  const { projects, spools, prints, openSheet } = useStore(useShallow((s) => ({ projects: s.projects, spools: s.spools, prints: s.prints, openSheet: s.openSheet })));
  const bedarf = projektBedarf(p.id, projects, spools, prints).sort((a, b) => (b.missing > 0 ? 1 : 0) - (a.missing > 0 ? 1 : 0));   // (what is short is never behind "weitere")
  const zeigen = liste.slice(0, liste.length === drucke + 1 ? drucke + 1 : drucke), rest = liste.length - zeigen.length, restR = bedarf.length - rollen;
  return (
    <>
      {zeigen.length ? <div className="pdrucke">{zeigen.map((d) => <Druckreihe key={d.pr.id} d={d} farbe={farbbild(teileVon(d.pr).map((t) => spools.find((x) => x.id === t.spoolId)?.colorHex ?? t.colorHex))} tag={!!d.pr.finishedAt} />)}</div> : null}
      {rest > 0 ? <button className="link xs pmehr" onClick={() => openSheet({ kind: 'projektDetail', projectId: p.id, tab: 'drucke' })}>{mehr(rest, 'weiterer Druck', 'weitere Drucke')}</button> : null}
      {bedarf.length ? <div className="pbedarfe">{bedarf.slice(0, rollen).map(({ sp, need, printed, own, missing, open, free }) => <Bedarfsreihe key={sp.id} {...{ sp, need, printed, own, missing, open, free }} />)}</div> : null}
      {restR > 0 ? <button className="link xs pmehr" onClick={() => openSheet({ kind: 'projektDetail', projectId: p.id, tab: 'material' })}>{mehr(restR, 'weitere Rolle', 'weitere Rollen')}</button> : null}
    </>
  );
}
