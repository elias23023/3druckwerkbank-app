import { useMemo } from 'react';
import { useStore } from '../store';
import { hasPlace } from '../lib/weather';
import { useBambu } from '../lib/bambu';
import { laeufe } from '../lib/tagwerk';
import { druckband, druckbandSatz, type Block } from '../lib/druckband';
import type { Druckfolge } from '../lib/druckplan';
import type { Device, PrintJob } from '../types';

/**
 * The plan as a band over the list of the Druckplan: is it done before I go to bed, does the next one fit. One line per printer,
 * now to +24 h, the night shaded, "now" a thin amber line; what lies left of it is done. A block under the pointer lights its row
 * in the list and the other way round (`hell`, `onHell`). For the pointer only: every job is a row with its times below, so
 * the band is one picture to a screen reader. Nothing here moves on its own. Reckoning: src/lib/druckband.ts; sizes and
 * surfaces: block „Druckband“ in src/styles/runde/druck.css.
 */
const pz = (x: number) => `${(x * 100).toFixed(2)}%`;
const ART: Record<Block['art'], string> = { laeuft: 'läuft', faellig: 'wartet auf das Ergebnis', geplant: 'geplant', offen: 'Zeit offen', geraet: 'meldet der Drucker' };

export function Druckband({ plan, devices, prints, now, nur, hell, onHell, onOpen }: { plan: Druckfolge; devices: Device[]; prints: PrintJob[]; now: number; nur?: string; hell: string; onHell: (id: string) => void; onOpen: (id: string) => void }) {
  const spools = useStore((s) => s.spools); const sonne = useStore((s) => (hasPlace(s.settings.location) ? s.weather?.data.daily : undefined)); const bambu = useBambu();
  const b = useMemo(() => druckband({ plan, devices, spools, now, nur, sonne, laeufe: laeufe({ prints, devices }, now, bambu.linked ? bambu.devices : []) }), [plan, devices, spools, prints, now, nur, sonne, bambu.linked, bambu.devices]);
  if (!b) return null;
  const allein = b.spuren.length === 1;
  return (
    <div className={`dband${allein ? ' dband--allein' : ''}`} role="img" aria-label={`Die nächsten 24 Stunden. ${druckbandSatz(b)}`} data-hell={hell || undefined} onPointerLeave={() => onHell('')}>
      {allein ? null : <div className="dband__namen">{b.spuren.map((s) => <span key={s.id} className="ellipsis">{s.name}</span>)}</div>}
      <div className="dband__feld">
        {b.nacht.map((n) => <i key={n.von} className="dband__nacht" style={{ left: pz(n.von), width: pz(n.bis - n.von) }} />)}
        {b.spuren.map((s) => (
          <div key={s.id} className="dband__spur">
            {s.bloecke.map((k) => (
              <i key={k.id} className={`dband__block${hell === k.id ? ' on' : ''}`} data-art={k.art} data-weiter={k.weiter || undefined} title={`${k.name} · ${ART[k.art]}`}
                style={{ left: pz(k.von), width: pz(k.bis - k.von), ['--f' as string]: k.farbe }} onPointerEnter={(e) => { if (e.pointerType === 'mouse') onHell(k.id); }} onClick={() => { if (k.art !== 'geraet') onOpen(k.id); }}>
                {k.art === 'laeuft' ? <u style={{ width: pz((b.jetzt - k.von) / Math.max(1e-6, k.bis - k.von)) }} /> : null}
              </i>
            ))}
          </div>
        ))}
        <i className="dband__jetzt" style={{ left: pz(b.jetzt) }} />
      </div>
      <div className="dband__stunden">{b.stunden.filter((h) => h.x > 0.015 && h.x < 0.975).map((h) => <span key={h.x} data-tag={h.tag} style={{ left: pz(h.x) }}>{h.text}</span>)}</div>
    </div>
  );
}
