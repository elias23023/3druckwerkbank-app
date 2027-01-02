import { useStore } from '../store';
import { useNow } from '../lib/time';
import { fmtLongDate, fmtTagKurz, fmtTime } from '../lib/format';
import { IGear, ISearch, IUser } from './Icons';
import { useAuth } from '../lib/cloud';
import { WerkstattChip } from './Bereich';
import { WeatherIcon } from './WeatherIcon';
import { rund, wmo } from '../lib/weather';
import { jetztWerte, standText } from '../lib/wetterlage';
import logoUrl from '../assets/logo-96.webp?no-inline';
import { navigate, useRoute } from '../router';
import { HinweisKnopf } from './Hinweise';
import { Netz } from './Netz';
import { useId } from 'react';
import { KontoAnsage, KontoZeichenBild, useKontoZeichen } from './KontoZeichen';

/** The mark of the app: the user's app symbol (island with workbench and printer) as a small rounded tile. The file comes from
 *  scripts/optimize-appicon.mjs. It is a file of its own (`?no-inline`: as text inside the script it weighed 5 kB before the first picture); the page asks
 *  for it together with the script and the service worker keeps it with the shell (vite.config.ts), so it also shows without network. */
export function Logo({ size = 36 }: { size?: number }) {
  return <img className="brand__logo" src={logoUrl} width={size} height={size} alt="" aria-hidden draggable={false} />;
}

/** The two native controls are separate hit areas, including on small phones. */
export function WorkshopMark({ mobile = false }: { mobile?: boolean }) {
  const name = <b className="workshop-name">3Druckwerkbank</b>;
  return (
    <div className="workshop-mark">
      <button className="workshop-home" type="button" onClick={() => navigate({ world: 'start' })}
        aria-label="3Druckwerkbank, zur Startwelt" title="Zur Startwelt">
        <span className="workshop-seal"><Logo size={44} /></span>
        {!mobile && <span>{name}<span className="brand__motto">Ideen. Machen. Erleben.</span></span>}
      </button>
      {/* the chip names the area, or the workshop that is open once someone is signed in (src/ui/Bereich.tsx) */}
      <WerkstattChip>{mobile && name}</WerkstattChip>
    </div>
  );
}

export function HeaderTools({ now, mobile = false }: { now: Date; mobile?: boolean }) {
  const { user, configured, reach, last } = useAuth();
  const openSheet = useStore(s => s.openSheet);
  const setCommand = useStore(s => s.setCommand);
  // The server cannot be asked right now (started without network, a 502): whoever was signed in here still is, as far as this
  // browser knows, and must not look signed out. The sign beside the initial says that there is no connection.
  const wer = user ?? (reach === 'weg' ? last : null);
  const account = wer ? `Konto: ${wer.email}` : 'Konto';
  const initial = (wer?.name?.trim() || wer?.email || 'K').slice(0, 1).toUpperCase();
  // one small sign for account and connection, with its sentence for screen readers and the tooltip (src/ui/KontoZeichen.tsx)
  const { z, horcher } = useKontoZeichen(); const zid = useId();
  const tip = (name: string) => (z.satz ? `${name} · ${z.satz}` : name);
  return (
    <div className="head-tools" role="group" aria-label="Werkstattmenü">
      {mobile && <button className="glass m-ico" onClick={() => setCommand(true)} aria-label="Suche"><ISearch /></button>}
      {/* (the bell reckons over every entry: without it search, settings and account still stand) */}
      <Netz text=""><HinweisKnopf now={now} mobil={mobile} /></Netz>
      {!mobile && (
        <button className="glass chip btn--icon" onClick={() => openSheet({ kind: 'einstellungen' })}
          aria-label="Einstellungen" title="Einstellungen"><IGear /></button>
      )}
      <button className={`glass topbar__konto ${mobile ? 'm-ico' : 'chip btn--icon'}`}
        onClick={() => openSheet({ kind: mobile ? 'menue' : 'konto' })}
        aria-label={mobile ? 'Konto und Einstellungen' : account} aria-describedby={z.satz ? zid : undefined}
        title={tip(mobile ? 'Konto und Einstellungen' : wer?.email ?? (configured ? 'Anmelden' : 'Konto'))}>
        {user?.avatar && !mobile ? <img src={user.avatar} alt="" referrerPolicy="no-referrer" />
          : wer ? <span className="topbar__initial" aria-hidden>{initial}</span> : <IUser />}
        <KontoZeichenBild art={z.art} /><KontoAnsage z={z} id={zid} />{horcher}
      </button>
    </div>
  );
}

export function TopBar() {
  const now = useNow('minute');   // the chip shows hours and minutes, the hints reckon in minutes: the bar is rendered once a minute, not every second
  const weather = useStore((s) => s.weather);
  const setCommand = useStore((s) => s.setCommand);
  const cur = jetztWerte(weather?.data, now);   // (never a stored value as the present: measured while fresh, then the running hour of the forecast, then nothing; lib/wetterlage.ts)
  // Start world: clock, date, greeting and weather stand in the card of the day (src/ui/Tageskarte.tsx), so the bar does not repeat them there
  // the loose greeting at the right end („Schön, dass du da bist!“ and the name) is gone: the name is in the greeting of Heute and of the card of the day
  const world = useRoute().world; const onStart = world === 'start';
  return (
    <header className={`topbar${onStart ? ' topbar--start' : ''}`}>
      <WorkshopMark />
      <button className="glass chip topbar__search desktop-only" onClick={() => setCommand(true)} aria-label="Suche öffnen (Strg+K)">
        <ISearch /> <span className="muted">Befehl eingeben oder suchen …</span> <kbd className="pill xs" style={{ marginLeft: 'auto' }}>Strg K</kbd>
      </button>
      {/* one chip for clock, date and weather (11.12.: two chips made the bar full). It names the time in every world,
          in Wetter the world itself shows the weather; while the weather loads the chip simply ends after the date; a failure is said. */}
      {onStart ? null : <div className="glass chip topbar__clock" title={weather && cur ? `Open-Meteo · ${standText(weather.fetchedAt, now)}${cur.art === 'vorhersage' ? ' · laut Vorhersage' : ''}` : undefined}>
        <b>{fmtTime(now)}</b><span className="topbar__lang">{fmtLongDate(now)}</span><span className="topbar__kurz">{fmtTagKurz(now)}</span>
        {cur && world !== 'wetter' ? <span className="topbar__wx" aria-label={`${rund(cur.temp)} °C, ${wmo(cur.code).label}${cur.art === 'vorhersage' ? ', laut Vorhersage' : ''}`}><WeatherIcon code={cur.code} isDay={cur.isDay} />{rund(cur.temp)} °C</span> : !cur && weather?.error ? <span className="topbar__wx topbar__wx--aus"><span className="topbar__lang">Wetter nicht verfügbar</span><span className="topbar__kurz">kein Wetter</span></span> : null}
      </div>}
      <HeaderTools now={now} />
    </header>
  );
}
