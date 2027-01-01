// The sheet behind the bolt. Apart from the bolt itself (src/ui/Hinweise.tsx), which stands in the head and so in the first file.
import { useEffect, useState } from 'react';
import { useStore } from '../store';
import { useNow } from '../lib/time';
import { navigate } from '../router';
import { hinweisAnzeige } from '../lib/hinweiszeiten';
import { hinweisMarke, legeWeg, neue, ruht } from '../lib/hinweisliste';
import { gesehenJetzt, merkeNotiz, useHints, useNotiz } from './Hinweise';
import { useRuhezeit } from './ruhezeit';
import { useBlatt } from './Tagwerk';
import { Sheet } from './Sheet';
import { IBolt, IChevR, IPlus } from './Icons';
import { weich } from './gehen';

export function HinweiseSheet() {
  const s = useStore();
  const now = useNow(60_000);
  const alle = useHints(now); const { spaeter } = useNotiz();
  const hints = alle.filter((h) => !ruht(spaeter, h, now.getTime())); const weggelegt = alle.length - hints.length;
  // which rows are new is decided when the sheet opens and stays while it is open; what it shows counts as seen from then on
  const [vorher] = useState(gesehenJetzt); const neuIds = new Set(neue(hints, vorher).map((h) => h.id));
  const marken = hints.map(hinweisMarke).sort().join(' ');
  useEffect(() => { merkeNotiz({ gesehen: new Set(marken ? marken.split(' ') : []) }); }, [marken]);
  const ruhe = useRuhezeit();
  const { info } = hinweisAnzeige(hints, s.settings.notifications, ruhe, now);
  const blatt = useBlatt(now);
  function zeigeTagwerk() {
    if (blatt.seite !== 'tagwerk') blatt.wenden();
    s.closeSheet();
    navigate({ world: 'start' });
    // on the phone the card stands under the islands: the page goes there, else the button seemed to do nothing
    setTimeout(() => document.querySelector('.m-main .tk__quote')?.scrollIntoView({ block: 'center', behavior: document.documentElement.dataset.motion === 'reduziert' || matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }), 320);
  }
  const col: Record<string, string> = { warn: 'pill--warn', bad: 'pill--bad', info: 'pill--on' };
  return (
    <Sheet title="Hinweise" icon={<IBolt />} onClose={s.closeSheet}>
      {info && <p className="xs muted hinweisinfo">{info}. Hier siehst du alle Hinweise.</p>}
      {!blatt.tw.leer && <div className="item hinweis-tagwerk">
        <div className="col grow">
          <b className="small">Tagwerk</b>
          <span className="small">{blatt.tw.satz}</span>
          {!!blatt.tw.fakten.length && <span className="xs muted">{blatt.tw.fakten.join(' · ')}</span>}
        </div>
        {s.settings.showQuote && <button className="btn btn--sm" type="button" onClick={zeigeTagwerk}
          aria-label="Tagwerk auf der Startseite anzeigen">Zum Tagwerk</button>}
      </div>}
      {hints.length === 0 ? <p className="muted small">{weggelegt ? 'Nichts Offenes. Was auf später gelegt ist, ruht noch.' : 'Alles in Ordnung. Keine Konflikte, nichts überfällig.'}</p> : hints.map((h) => (
        <div key={h.id} {...weich('hw-' + h.id)} className="item item--click hinweis" data-stufe={h.level}>
          <button type="button" className="hinweis__ziel" onClick={() => { s.closeSheet(); h.go(); }}>
            <span className={`pill xs ${col[h.level]}`}>{h.level === 'bad' ? (h.id === 'speicher' ? 'Dringend' : 'Konflikt') : h.level === 'warn' ? 'Achtung' : 'Hinweis'}</span>
            <span className="col grow" style={{ gap: 0 }}><b className="small">{h.title}{neuIds.has(h.id) && neuIds.size < hints.length ? <span className="hinweis__neu"> · neu</span> : null}</b><span className="xs muted">{h.detail}</span></span>
            <span className="xs muted hinweis__wohin"><span className="hinweis__wort">{h.wohin}</span><IChevR width={13} height={13} aria-hidden /></span>
          </button>
          {h.tun || h.dismiss || !h.fest ? <span className="hinweis__taten">
            {h.tun ? <button className="btn btn--sm" type="button" data-lesen="zu" onClick={h.tun.run}><IPlus width={12} height={12} aria-hidden /> {h.tun.label}</button> : null}
            {h.dismiss ? <button className="btn btn--sm btn--ghost" type="button" aria-label={`${h.title} ausblenden`} onClick={h.dismiss}>Ausblenden</button>
              : h.fest ? null : <button className="btn btn--sm btn--ghost" type="button" aria-label={`${h.title}: später, für 7 Tage ausblenden`} title="7 Tage ausblenden" onClick={() => merkeNotiz({ spaeter: legeWeg(spaeter, h, now.getTime()) })}>Später</button>}
          </span> : null}
        </div>
      ))}
      {weggelegt ? <button type="button" className="link xs hinweis__zurueck" onClick={() => merkeNotiz({ spaeter: {} })}>{weggelegt === 1 ? '1 Hinweis ist auf später gelegt: wieder zeigen' : `${weggelegt} Hinweise sind auf später gelegt: wieder zeigen`}</button> : null}
      <p className="xs faint">Hinweise entstehen aus Wartung, Materialbedarf, Fehldrucken, Rollenbestand, dem Eingang, den Meldungen der Drucker, dem Speicher des Browsers und der Uhr dieses Geräts.</p>
    </Sheet>
  );
}
