import { useEffect, useLayoutEffect, useMemo, useState } from 'react';
import { kartenglas, schriftgrad } from './lib/geraetegrafik';
import { schriftGross } from './lib/schriftgroesse';
import { Stage } from './scene/Stage';
import { sceneLook, DARK_LOOKS } from './scene/looks';
import { setMotion, setUiScale, wenigerBewegung } from './lib/wurzel';
import { tastenschilder } from './lib/tastenschilder';
import { Island, ISLAND_META, knownIsland } from './scene/Island';
import { projectCarousel, projectInner, worldIslands, startIslands, LABELS, type Placement } from './scene/worldLayouts';
import { amSchreibtisch, navigate, useRoute } from './router';
import { useStore, activeProjects, currentTasks, isProjectBlocked, printProgress, STAGE_COLOR } from './store';
import { dayPhase, onClock, useNow } from './lib/time';
import { fetchWeather, hasPlace, todayDaily, WEATHER_FIELDS } from './lib/weather';
import { wetterLauf } from './lib/wetterlauf';
import { jetztCode } from './lib/wetterlage';
import { TopBar } from './ui/TopBar';
import { useOffenerName } from './ui/Bereich';
import { Dock } from './ui/Dock';
import { CommandBar } from './ui/CommandBar';
import { Toast } from './ui/Toast';
import { Dateiablage } from './ui/Dateiablage';
import { leaving } from './ui/gehen';
// the worlds, the sheets and the phone shell come as their own files (src/ui/Lazy.tsx)
import { Start, Heute, Projekte, ProjektInnen, Druck, Material, Wetter, Archiv, Mobile, SheetHost, MOBILE_QUERY } from './ui/Lazy';
import { Netz, SUCHNETZ } from './ui/Netz';
import { sicher } from './lib/sicher';
import { useWasser } from './wasser/wasser'; // brings every stylesheet in the order app -> look (the parts above carry none)
import { Inseluhr } from './ui/Inseluhr';
import { LATERNEN } from './scene/Lebenszeichen';
import { lebenszeichen, type Lebenszeichen, type Zeicheninsel, laeufe, laufWort } from './lib/tagwerk';
import { ersterDruckFrisch, hauptdruck } from './lib/druckkern';
import { inselschild, inselstand } from './lib/inselstand';
import { filterAn, passt, projektZustand } from './lib/projektreihe';
import { useProjektFilter } from './lib/projektfilter';
import { useBambu } from './lib/bambu';
import { useAuth, useCloudBoot, startSync, stopSync } from './lib/cloud';
import { resolveSeason } from './lib/season';
import { einladungZeigen } from './ui/Einladung';
import { WORLDS, type LibraryIsland, type WorldId } from './types';

const WORLD_IMAGE: Record<WorldId, LibraryIsland> = { heute: 'heute', projekte: 'projekte', druck: 'druck', material: 'material', wetter: 'wetter', archiv: 'archiv' };
/** No island says anything, and no light is on (when its reckoning throws). */
const KEIN_ZEICHEN: Lebenszeichen = { schilder: [], schild: {}, licht: { druck: false, material: false, heute: false }, luft: false };

function useMedia(q: string) {
  const [m, setM] = useState(() => window.matchMedia(q).matches);
  useEffect(() => { const mq = window.matchMedia(q); const on = () => setM(mq.matches); mq.addEventListener('change', on); return () => mq.removeEventListener('change', on); }, [q]);
  return m;
}
/** Keeps the last value while `hold` is set. The shell (phone or desktop) must not change under an open sheet or the open
 *  search: turning a tablet would build the form (the search) anew in the other shell and lose what was typed. */
function useHeld<T>(value: T, hold: boolean) { const [kept, setKept] = useState(value); if (!hold && kept !== value) setKept(value); return hold ? kept : value; }
/** The link of a mail leaves the address: its entry in the tab's history is replaced, not followed by a new one (see the comment
 *  at the invitation below). For the links of the account too: „Zurück“ after the new password led onto the used link, and a
 *  link nobody used lay in the history for the hour it lives. (Where the history cannot be written: the plain way to the start.) */
function linkFort() { try { history.replaceState(history.state, '', '#/start'); } catch { navigate({ world: 'start' }); } }

export function App() {
  const adresse = useRoute(); const route = useMemo(() => amSchreibtisch(adresse), [adresse]);   // (#/mehr is a page of the phone: here it is the start)
  // the title of the page names the world or the opened project (history, window bar, screen reader)
  const wsName = useOffenerName();   // (the open workshop in the tab's title: one place writes the title, src/ui/Bereich.tsx only hands the name)
  useEffect(() => { const p = route.projectId ? useStore.getState().projects.find((x) => x.id === route.projectId) : undefined; const w = WORLDS.find((x) => x.id === route.world)?.label; document.title = [p?.name ?? w ?? (adresse.world === 'mehr' && mobile ? 'Mehr' : undefined), wsName, '3Druckwerkbank'].filter(Boolean).join(' · '); }, [route.world, adresse.world, route.projectId, wsName]);
  // The stage (look, phase, signs of the islands, percent of a print) lives with ten seconds: one shared clock (src/lib/time.ts)
  // ticks for the whole app, and whatever needs the second asks for it itself (the island clock, the worlds' countdowns).
  // Until 29.12. this was useNow(1000): the stage and every island were rendered anew every second.
  const now = useNow(10_000);
  const projects = useStore((s) => s.projects);
  const spools = useStore((s) => s.spools);
  const settings = useStore((s) => s.settings);
  const weather = useStore((s) => s.weather);
  const setWeather = useStore((s) => s.setWeather);
  const tickPrints = useStore((s) => s.tickPrints);
  const setCommand = useStore((s) => s.setCommand);
  const sheet = useStore((s) => s.ui.sheet);
  const commandOpen = useStore((s) => s.ui.commandOpen);
  const spot = useStore((s) => s.ui.spotlight);
  const devices = useStore((s) => s.devices);
  const prints = useStore((s) => s.prints);
  const tasks = useStore((s) => s.tasks);   // (30.12.) the sign of the Heute island follows a tick at once, not with the next ten-second step
  const [carousel, setCarousel] = useState(0);

  // QR labels point into this workspace. Wait for a synced roll and never replace an open form.
  useEffect(() => {
    const code = route.spoolCode;
    if (!code || sheet || commandOpen) return;
    let active = true;
    const message = 'Diese Rolle ist in der aktuellen Werkstatt noch nicht verfügbar.';
    const wait = window.setTimeout(() => { if (active) useStore.getState().toast(message); }, 4000);
    void import('./lib/etikett').then(({ findeRollenId }) => findeRollenId(spools, code)).then(id => {
      if (!id || !active) return;
      const store = useStore.getState();
      if (store.ui.sheet || store.ui.commandOpen || location.hash !== '#/material/' + code) return;
      clearTimeout(wait);
      history.replaceState(history.state, '', '#/material');
      window.dispatchEvent(new HashChangeEvent('hashchange'));
      store.openSheet({kind:'spule', spoolId:id});
    }).catch(() => { /* Keep the overview and the message if offline. */ });
    return () => { active = false; clearTimeout(wait); };
  }, [route.spoolCode, spools, sheet, commandOpen]);

  const reducedPref = useMedia('(prefers-reduced-motion: reduce)');
  const reducedTransparency = useMedia('(prefers-reduced-transparency: reduce)');
  const moreContrast = useMedia('(prefers-contrast: more)');
  const glas = kartenglas.useWahl();
  useLayoutEffect(() => {
    // „Mehr Kontrast“, chosen or asked for by the system: closed panes, lines around everything, stronger ink (look: kontrast.css).
    // A system that only wants less transparency gets the closed panes alone.
    const mehr = glas === 'kontrast' || (glas === 'system' && moreContrast);
    document.documentElement.toggleAttribute('data-mehr-kontrast', mehr);
    document.documentElement.toggleAttribute('data-karten-kontrast', mehr || (glas === 'system' && reducedTransparency));
  }, [glas, reducedTransparency, moreContrast]);
  const schrift = schriftgrad.useWahl();
  useLayoutEffect(() => schriftGross(schrift === 'gross'), [schrift]);
  const coarse = useMedia('(pointer: coarse)');
  const mobile = useHeld(useMedia(MOBILE_QUERY), !!sheet || commandOpen);
  const motionReduced = wenigerBewegung(settings.motion, reducedPref);
  useEffect(() => setMotion(motionReduced), [motionReduced]);
  // Panels sind für 1920×1080 gesetzt: auf flacheren oder kleineren Bildschirmen werden sie als Ganzes kleiner, statt Inhalte abzuschneiden
  useEffect(() => { window.addEventListener('resize', setUiScale); return () => window.removeEventListener('resize', setUiScale); }, []);
  // Wasser-Look am Desktop: Die Bühne (Stage) trägt data-wasser="desktop", das Skript läuft hier genau einmal mit den Desktop-Optionen.
  // In der mobilen Ansicht ruht dieser Aufruf; dort startet Mobile() den Look. Es gibt immer nur eine Instanz.
  useWasser('desktop', !mobile);
  const today = todayDaily(weather?.data, now);
  const phase = dayPhase(now, today?.sunrise, today?.sunset);
  const look = sceneLook(now, today?.sunrise, today?.sunset, jetztCode(weather?.data, now));
  const season = resolveSeason(settings.season, now);
  // Konto: sobald eine Sitzung da ist, Stand laden und Änderungen synchron halten
  useCloudBoot();
  const auth = useAuth();
  useEffect(() => { if (auth.user) void startSync(auth.user.id); else stopSync(); }, [auth.user?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  // Links aus E-Mails (Passwort, Bestätigung, Einladung): beim Start und auch, wenn die App schon offen ist und nur die Adresse wechselt
  useEffect(() => {
    const handle = () => {
      const h = window.location.hash; const st = useStore.getState(); let m: RegExpExecArray | null;
      if ((m = /^#\/konto\/reset\/([A-Za-z0-9]+)/.exec(h))) { linkFort(); st.openSheet({ kind: 'konto', resetToken: m[1] }); return; }
      if ((m = /^#\/konto\/bestaetigen\/([a-f0-9]{64})/.exec(h))) { linkFort(); st.openSheet({ kind: 'konto', bestaetigen: m[1] }); return; }
      // Nothing is accepted here any more: the sheet first says which workshop it is, who invites and which account is signed in
      // (src/ui/Einladung.tsx). A broken link gets its sentence too, so every `#/einladung/…` is taken, not only a well-formed one.
      // The entry with the token is replaced, not followed by a new one: left in the tab's history, „Zurück“ led onto the link
      // again (after accepting it: „ungültig oder abgelaufen“), and there was no way back past it. (No `hashchange` is needed:
      // the route of `#/einladung/…` is the start already.)
      if ((m = /^#\/einladung\/([^/?#]*)/.exec(h))) { linkFort(); einladungZeigen(m[1]); }
    };
    handle(); window.addEventListener('hashchange', handle); return () => window.removeEventListener('hashchange', handle);
  }, []);
  useLayoutEffect(() => {   // (before the picture: as an effect the first picture stood in the dark tone and the whole page was styled twice)
    // Der Wasser-Look steuert Glas und Schrift über waTon. Das frühere helle Thema bleibt aus.
    // Die Einstellung „Erscheinungsbild“ wählt den Ton des Looks: Dunkel = kein Attribut, Hell = „klar“, Automatisch = nach der Tageszeit
    document.documentElement.dataset.theme = 'dunkel';
    const klar = settings.theme === 'auto' ? !DARK_LOOKS.has(look) : settings.theme === 'hell';
    if (klar) document.documentElement.dataset.waTon = 'klar'; else delete document.documentElement.dataset.waTon;
  }, [settings.theme, look]);

  // weather fetch with 30 min cache
  const [weatherTick, setWeatherTick] = useState(0);
  // (asked again every minute of the shared clock - it rests in a hidden tab and catches up when the tab shows again - and when the network is back)
  useEffect(() => { const on = () => setWeatherTick((n) => n + 1); const off = onClock('minute', on); window.addEventListener('online', on); return () => { off(); window.removeEventListener('online', on); }; }, []);
  useEffect(() => {
    const loc = settings.location;
    // no place chosen (a new workshop starts without one): nothing is asked, and a forecast left over from another place goes
    if (!hasPlace(loc)) { if (weather) useStore.setState({ weather: undefined }); return; }
    // the cache belongs to a place: the place also changes without `setLocation` (live sync, import, undo). An older cache without place still counts.
    const here = !!weather && (weather.lat === undefined || (weather.lat === loc.lat && weather.lon === loc.lon));
    // `fetchedAt` is the date of the data and is shown as such; a failed try only moves `triedAt`
    const last = weather ? Date.now() - new Date(weather.triedAt ?? weather.fetchedAt).getTime() : Infinity;
    // (a forecast stored before fields were added is asked again at once; after a failed try it waits like every failed try)
    const stale = !weather || !here || last > (weather.error ? 3 : 30) * 60_000 || (!weather.error && (weather.data.v ?? 0) < WEATHER_FIELDS);
    if (!stale) return;
    const ac = new AbortController();
    wetterLauf.start();   // (the refresh buttons of the weather pages turn while it runs)
    fetchWeather(loc, ac.signal).then((data) => { wetterLauf.ende(true); setWeather({ fetchedAt: new Date().toISOString(), data, lat: loc.lat, lon: loc.lon }); })
      // (wrong place and no answer: an empty forecast for the new place, never the old one under the new name; it also ends the asking for 3 minutes)
      .catch((e) => { wetterLauf.ende(e.name === 'AbortError' ? null : false); if (e.name !== 'AbortError') setWeather(here && weather?.data ? { ...weather, triedAt: new Date().toISOString(), error: String(e.message || e) } : { fetchedAt: new Date().toISOString(), data: emptyWeather(), error: String(e.message || e), lat: loc.lat, lon: loc.lon }); });
    return () => ac.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settings.location.name, settings.location.lat, settings.location.lon, weather?.fetchedAt, weather?.triedAt, weatherTick]);

  // the estimated end of a print is looked for every second, without rendering anything: the store changes only when one is due
  useEffect(() => { const tick = (t: number) => sicher('Druckuhr', () => tickPrints(t), undefined); tick(Date.now()); return onClock('second', tick); }, [tickPrints]);
  // the light on a new project's island lasts 2.6 s (store): its own timer ends it, the stage's clock is too coarse for that
  const [, endSpot] = useState(0);
  useEffect(() => { if (!spot) return; const t = window.setTimeout(() => endSpot(spot.until), Math.max(0, spot.until - Date.now()) + 20); return () => window.clearTimeout(t); }, [spot]);

  // keyboard: 1-6 worlds, Ctrl+K, Esc
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      const typing = t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable);
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'z') {
        const state = useStore.getState();
        // (Runde 3) also with a sheet open: a row deleted inside a sheet could not be taken back by keyboard. Never while typing
        // (there the key belongs to the field), never over the search or a question, and only while the hint offers it.
        const schreibt = typing && !(t instanceof HTMLInputElement && /^(checkbox|radio|range|button|submit|file|color)$/.test(t.type)) && t.tagName !== 'SELECT';   // (a tick or a slider has no undo of its own)
        if (!schreibt && !commandOpen && !e.defaultPrevented && !e.repeat && !e.isComposing &&
            !t?.closest?.('[role="alertdialog"], [role="textbox"], .cmd') && state.ui.toast?.undo) {
          e.preventDefault();
          state.undo();
        }
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); if (!e.repeat) setCommand(!useStore.getState().ui.commandOpen); return; }   // (Runde 3) the key opens and closes the search; held down it counts once
      if (typing || e.ctrlKey || e.metaKey || e.altKey || sheet || commandOpen) return;
      if (e.key === 'Escape' && leaving()) return; // (a sheet that was just closed is still sinking: a second Escape does nothing more; the world keys stay free)
      if (e.key === '/' && !e.defaultPrevented) { e.preventDefault(); setCommand(true); return; }   // (the key many know for searching; prevented, else its own character stands in the field)
      const worlds: WorldId[] = ['heute', 'projekte', 'druck', 'material', 'wetter', 'archiv'];
      if (/^[1-6]$/.test(e.key)) navigate({ world: worlds[Number(e.key) - 1] });
      if (e.key === '0') navigate({ world: 'start' });
      if (e.key === 'Escape' && route.world === 'projekte' && route.projectId) navigate({ world: useStore.getState().projects.find((p) => p.id === route.projectId)?.archivedAt ? 'archiv' : 'projekte' });   // (an archived project was opened from the archive: Esc leads back there, like its back button)
      else if (e.key === 'Escape' && route.world !== 'start') navigate({ world: 'start' });
    };
    window.addEventListener('keydown', on); return () => window.removeEventListener('keydown', on);
  }, [route, sheet, commandOpen, setCommand]);

  // (Runde 3) the key caps of the dock show while Alt is held (and while the keyboard stands in the dock: styles/runde/suche.css)
  useEffect(() => tastenschilder(), []);

  const active = useMemo(() => activeProjects(projects), [projects]);
  // Signs of life of the main islands, reckoned once for all of them (src/lib/tagwerk.ts): which island carries a sentence,
  // which has its lights on, whether warm air rises. Percent and rest of a print move slowly: every ten seconds is enough.
  const bambu = useBambu();
  const zehntel = Math.floor(now.getTime() / 10_000);
  const lauf = useMemo(() => sicher('Läufe', () => laeufe({ prints, devices }, zehntel * 10_000, bambu.devices), []), [prints, devices, bambu.devices, zehntel]);   // (what the printers report counts on the project signs, too)
  const lz = useMemo(() => sicher('Inselzeichen', () => lebenszeichen({ prints, devices, spools, tasks: currentTasks(tasks, projects) }, zehntel * 10_000, bambu.devices), KEIN_ZEICHEN), [prints, devices, spools, tasks, projects, bambu.devices, zehntel]);   // (tasks: a running dryer speaks on the Material island)
  // Every main island carries a small sign (13.12., owner: on all islands, not only where something is going on). Druck and
  // Material say what is going on when something is; otherwise, and on the other four, a quiet sentence about their stand.
  // An island with nothing to say (the empty workshop) carries no sign.
  // (Runde 3) the reckoning is shared with the row of islands on the phone: src/lib/inselstand.ts
  const stand = useMemo(() => sicher('Inselstand', () => inselstand({ tasks, projects, devices, prints, spools, location: settings.location, wetter: weather?.data }, new Date(zehntel * 10_000)), {}), [devices, prints, spools, weather, settings.location, zehntel, tasks, projects]);
  const current = route.projectId ? projects.find((p) => p.id === route.projectId && !p.deletedAt) : undefined;
  useEffect(() => { if (route.world === 'projekte' && route.projectId && !current) navigate({ world: 'projekte' }); }, [route, current]);
  useEffect(() => { if (carousel >= active.length) setCarousel(0); }, [active.length, carousel]);
  // (Runde 3) the overview sheet names a project: the row turns to it (a filter that would hide it is lifted)
  const ziel = useProjektFilter((s) => s.ziel);
  useEffect(() => { if (!ziel) return; const i = active.findIndex((p) => p.id === ziel); if (i >= 0) setCarousel(i); useProjektFilter.getState().zeige(undefined); }, [ziel, active]);
  // (Runde 3) the filter of the Projekte world decides which islands float: the ids that pass, or undefined without a filter
  const pf = useProjektFilter((s) => s.filter);
  const shown = useMemo(() => (filterAn(pf) ? sicher('Filter', () => new Set(active.filter((p) => passt(p, pf, (x) => isProjectBlocked(x, { spools, prints, devices }, zehntel * 10_000))).map((p) => p.id)), undefined) : undefined), [pf, active, spools, prints, devices, zehntel]);

  // (Runde 3) a running project opened by any way (search, a note, a link) becomes the middle of the row: "← Projekte" leads back
  // to it. A filter that would hide it is lifted: the owner asked for this project.
  useEffect(() => { if (route.world !== 'projekte' || !route.projectId) return; const i = active.findIndex((p) => p.id === route.projectId); if (i < 0) return; setCarousel(i); if (shown && !shown.has(route.projectId)) useProjektFilter.getState().reset(); }, [route.world, route.projectId, active, shown]);

  // (Runde 3) a project that was just created carries the light (store.spotlight): the row turns to it, wherever it stood before
  // (a new project goes to the front of the list: from any other place the row slipped to the left neighbour instead)
  useEffect(() => { if (!spot) return; const i = active.findIndex((p) => p.id === spot.projectId); if (i < 0) return; setCarousel(i); if (shown && !shown.has(spot.projectId)) useProjektFilter.getState().reset(); }, [spot?.projectId]); // eslint-disable-line react-hooks/exhaustive-deps
  const placements: Placement[] = useMemo(() => {
    if (route.world === 'projekte' && current) { const m = ISLAND_META[knownIsland(current.island.libraryId)]; return projectInner(current, active.filter((p) => p.id !== current.id), m.h / m.w); }
    if (route.world === 'projekte') return projectCarousel(active, carousel, shown, (p) => { const m = ISLAND_META[knownIsland(p.island.libraryId)]; return m.h / m.w; });
    if (route.world === 'start') return startIslands();
    return worldIslands(route.world, mobile ? [50, 50, 70] : undefined);
  }, [route.world, current, active, carousel, mobile, shown]);

  const blocked = (pid: string) => { const p = projects.find((x) => x.id === pid); return !!p && isProjectBlocked(p, { spools, prints, devices }, now.getTime()); };
  const insel = (pl: Placement) => {
    if (pl.key === 'd-p1s') {
      const d = devices.find((x) => x.kind === 'drucker' && x.id !== settings.defaultPrinterId) ?? devices.find((x) => x.kind === 'drucker');
      const job = d ? prints.find((x) => x.printerId === d.id && x.status === 'läuft') : undefined;
      const amGeraet = d && !job ? lauf.find((x) => x.printerId === d.id) : undefined;   // (a print only the printer knows: its sign said "bereit" beside "37 %")
      return <Island key={pl.key} image="drucker" x={pl.x} y={pl.y} size={mobile ? 0 : pl.size} depth={pl.depth} label={d?.name ?? 'Drucker anlegen'} labelSize="small" title={d ? `${d.name} öffnen` : 'Drucker anlegen'} status={d ? { text: job ? (job.resultDue ? 'Ergebnis buchen' : `Druckt ${Math.round(printProgress(job, now.getTime()) * 100)} %`) : amGeraet ? laufWort(amGeraet) : d.status, color: job || amGeraet ? '#7cc6ff' : d.status === 'bereit' ? '#4ccf7a' : '#ffb547' } : undefined} onClick={() => useStore.getState().openSheet(d ? { kind: 'geraet', deviceId: d.id } : { kind: 'geraetForm', deviceKind: 'drucker' })} />;
    }
    if (pl.world) {
      const w = pl.world; const isStart = route.world === 'start'; const isActive = !isStart && pl.depth === 0;
      const hideMobile = mobile && !isActive && !isStart;
      const li = w === 'druck' || w === 'material' || w === 'heute' ? (w as Zeicheninsel | 'heute') : undefined; const sch = inselschild(w, lz, stand);
      // (round 3, druck) in the print world the island with the amber sign „Ergebnis buchen“ opens the booking sheet of the print that is due
      const buchen = isActive && w === 'druck' && lz.schild.druck?.anlass === 'ergebnis';
      const name = buchen ? 'Druck öffnen' : isStart && pl.sub ? `${pl.label}: ${pl.sub}` : `Zur Welt ${pl.label ?? w}`;
      return (
        <Island key={pl.key} image={WORLD_IMAGE[w]} x={pl.x} y={pl.y} size={hideMobile ? 0 : mobile ? Math.min(pl.size, 44) : pl.size} depth={pl.depth} active={isActive} opacity={hideMobile ? 0 : pl.opacity}
          label={isActive ? undefined : pl.label} sub={isStart ? pl.sub : undefined} labelSize={pl.labelSize ?? 'big'} tafel={LABELS[w][0]} eager={isActive || isStart} title={sch ? `${name}${/[.!?]$/.test(name) ? '' : '.'} ${sch.text}` : name} filter={w === 'projekte' ? 'hue-rotate(-8deg)' : undefined}
          status={sch ? { text: sch.text, color: sch.color ?? 'rgba(255,255,255,.55)', zeichen: true } : undefined} licht={(!!li && lz.licht[li]) || (w === 'druck' && ersterDruckFrisch(prints, now.getTime()))} luft={w === 'druck' && lz.luft && !motionReduced} laterne={LATERNEN.indexOf(w)}
          onClick={isActive ? (buchen ? () => { const p = hauptdruck(prints.filter((x) => x.status === 'läuft' && x.resultDue), settings.defaultPrinterId); if (p) useStore.getState().openSheet({ kind: 'druck', printId: p.id }); } : undefined) : () => navigate({ world: w })}>{w === 'heute' && (isActive || isStart || pl.size >= 12) ? <Inseluhr /> : null}</Island>
      );
    }
    const p = projects.find((x) => x.id === pl.projectId); if (!p) return null;
    const isActive = pl.depth === 0;
    const zu = projektZustand(p, prints, blocked(p.id), now.getTime(), lauf);   // (Runde 3) one answer for the wooden sign and the name sign: Ergebnis buchen > druckt > Blockiert > station
    return (
      <Island key={pl.key} image={p.island.libraryId} x={pl.x} y={pl.y} size={mobile && !isActive ? 0 : pl.size} depth={pl.depth} active={isActive && !!current} opacity={mobile && !isActive ? 0 : pl.opacity} label={current || isActive ? undefined : pl.label} labelSize="small" status={current || isActive || !pl.label ? undefined : { weit: p.progress, text: zu.schild, color: zu.art === 'blockiert' ? '#ff6b6b' : zu.art === 'druckt' ? '#4ccf7a' : zu.art === 'ergebnis' ? '#ffb547' : STAGE_COLOR[p.stage] ?? '#8a8f96' }} eager={isActive} halo={zu.art === 'blockiert' ? 'rgba(255,107,107,.55)' : zu.art === 'druckt' || zu.art === 'ergebnis' ? 'rgba(255,196,110,.5)' : undefined} spotlight={spot?.projectId === p.id && spot.until > Date.now()}
        title={p.name} onClick={current ? undefined : isActive ? () => navigate({ world: 'projekte', projectId: p.id }) : () => setCarousel(active.findIndex((x) => x.id === p.id))}>
        {p.island.kind === 'eigenes' && p.island.photoDataUrl ? <PhotoFrame cfg={p.island} bare={p.island.libraryId === 'staffelei'} /> : null}
      </Island>
    );
  };
  // (an island that cannot be drawn is missing, the others and the page stay: src/ui/Netz.tsx)
  const islands = placements.map((pl) => <Netz key={pl.key} text="">{sicher('Insel', () => insel(pl), null)}</Netz>);

  if (mobile) return <Mobile />;

  return (
    <Stage phase={phase} look={look} world={route.world} still={motionReduced} parallax={!motionReduced && !coarse && !sheet && !mobile && (settings.parallax ?? 1) > 0} parallaxStrength={settings.parallax ?? 1} season={season} weatherCode={jetztCode(weather?.data, now)} islands={islands}>
      <div className="ui">
        <Netz text="Die Kopfzeile konnte nicht dargestellt werden." wo={route.world}><TopBar /></Netz>
        {/* (Runde 3) right behind the head: the ways to the worlds come before their content, not as the last stops of the Tab key */}
        <Dock active={current?.archivedAt ? 'archiv' : route.world} />
        {route.world === 'start' ? <><h1 className="m-nur-sr">Start</h1><Start /></> : null}
        {route.world === 'heute' ? <Heute /> : null}
        {route.world === 'projekte' && !current ? <Projekte index={carousel} setIndex={setCarousel} projects={active} /> : null}
        {route.world === 'projekte' && current ? <ProjektInnen project={current} /> : null}
        {route.world === 'druck' ? <Druck /> : null}
        {route.world === 'material' ? <Material /> : null}
        {route.world === 'wetter' ? <Wetter /> : null}
        {route.world === 'archiv' ? <Archiv /> : null}
        {sheet ? <SheetHost sheet={sheet} /> : null}
        {commandOpen ? <Netz {...SUCHNETZ}><CommandBar /></Netz> : null}
        <Netz text=""><Toast /></Netz>
        <Netz text=""><Dateiablage /></Netz>
      </div>
    </Stage>
  );
}

function emptyWeather() { return { current: { time: '', temp: 0, feels: 0, humidity: 0, precip: 0, code: 3, cloud: 0, wind: 0, isDay: true }, hourly: [], daily: [] }; }

export function PhotoFrame({ cfg, bare }: { cfg: { photoDataUrl?: string; frame: { ratio: 'quer' | 'hoch' | 'quadrat'; offsetX: number; offsetY: number; zoom: number; style: 'holz' | 'metall' } }; bare?: boolean }) {
  // fills the wooden board of the frame island (the island__props box is the board face); `bare` = the easel island paints its own frame, the photo just fills the opening
  const ratio = cfg.frame.ratio === 'quer' ? '4 / 3' : cfg.frame.ratio === 'hoch' ? '3 / 4' : '1 / 1';
  if (bare) return <div style={{ position: 'absolute', inset: 0, overflow: 'hidden', background: '#1a1a1a' }}><img src={cfg.photoDataUrl} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover', transform: `translate(${cfg.frame.offsetX}%, ${cfg.frame.offsetY}%) scale(${cfg.frame.zoom})` }} /></div>;
  return (
    <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      <div style={{ aspectRatio: ratio, maxWidth: '100%', maxHeight: '100%', width: cfg.frame.ratio === 'quer' ? '100%' : undefined, height: cfg.frame.ratio === 'quer' ? undefined : '100%', borderRadius: 3, padding: '1.2%', background: cfg.frame.style === 'holz' ? 'linear-gradient(135deg,#8a5a2b,#5a391a)' : 'linear-gradient(135deg,#b9bec7,#6b7280)', boxShadow: '0 2px 6px rgba(0,0,0,.4)', boxSizing: 'border-box' }}>
        <div style={{ width: '100%', height: '100%', overflow: 'hidden', background: '#222' }}>
          <img src={cfg.photoDataUrl} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover', transform: `translate(${cfg.frame.offsetX}%, ${cfg.frame.offsetY}%) scale(${cfg.frame.zoom})` }} />
        </div>
      </div>
    </div>
  );
}
