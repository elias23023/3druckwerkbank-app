import { gehtAus, ueberfaellig } from '../lib/tagwerk';
import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { useStore, availableGrams } from '../store';
import { fehlend } from '../lib/bedarf';
import { useShallow } from 'zustand/react/shallow';
import { Sheet } from './Sheet';
import { navigate } from '../router';
import { IBolt, IChevR, IPlus } from './Icons';
import { fmtGrams, relTime } from '../lib/format';
import { useBambu, bambuEnde, isBusy, type BambuDevice } from '../lib/bambu';
import { useNow } from '../lib/time';
import { isDemo } from '../lib/workspace';
import { hinweisAnzeige } from '../lib/hinweiszeiten';
import { folgeTitel, hatFolge, hinweisMarke, legeWeg, leseGesehen, leseSpaeter, neue, ruht, sortiert, type Spaeter } from '../lib/hinweisliste';
import { fokusNach } from './fokusNach';
import { weich } from './gehen';
import { useRuhezeit } from './Hinweiszeiten';
import { useBlatt } from './Tagwerk';
import { geheZumSpeicher, mb, useSpeicherlage } from './Speicherstand';
import { speicherHinweis, SCHRITT_WORT } from '../lib/speicher';

export interface Hint { id: string; level: 'warn' | 'bad' | 'info'; title: string; detail: string; go: () => void; /** one word: where the row leads */ wohin: string; /** a step that can be done right here */ tun?: { label: string; run: () => void }; /** it needs you now: it cannot be put off */ fest?: boolean; /** only for notes the user may put away */ dismiss?: () => void }

// ---- end of a print at a Bambu printer: one note per printer, from the reported state only (nothing is booked or created) ----
// Put away notes are remembered in this browser as a short mark per printer (no file name, no serial number in the clear).
// The mark goes as soon as the printer is seen at work again, so the next end shows up even for the same file.
const ENDE_KEY = '3druckwerkbank:bambu-ende:v1';
const mark = (text: string) => { let h = 5381; for (let i = 0; i < text.length; i += 1) h = ((h * 33) ^ text.charCodeAt(i)) >>> 0; return h.toString(36); };
// Three parts: state, file, job. File and job arrive late (the job comes from the cloud's list after the first report, and again after every
// restart of the server), so a part that one side does not know yet counts as the same: a put away note must not come back for that.
const endeMark = (d: BambuDevice) => [d.live?.state ?? '', d.live?.file ? mark(d.live.file) : '', d.job?.id ? mark(d.job.id) : ''].join('.');
const sameEnde = (a: string | undefined, b: string) => { if (!a) return false; const x = a.split('.'), y = b.split('.'); return x.length === 3 && y.length === 3 && x[0] === y[0] && [1, 2].every((i) => !x[i] || !y[i] || x[i] === y[i]); };
const readEnde = (): Record<string, string> => { try { const v: unknown = JSON.parse(localStorage.getItem(ENDE_KEY) ?? '{}'); return v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v as Record<string, unknown>).filter(([, x]) => typeof x === 'string').slice(0, 50)) as Record<string, string> : {}; } catch { return {}; } };
let ende = readEnde(); const endeSubs = new Set<() => void>();
const setEnde = (next: Record<string, string>) => { ende = next; try { localStorage.setItem(ENDE_KEY, JSON.stringify(next)); } catch { /* then only until the page is reloaded */ } endeSubs.forEach((f) => f()); };
const useEnde = () => useSyncExternalStore((l) => { endeSubs.add(l); return () => endeSubs.delete(l); }, () => ende);

// ---- "Später" and what is new since the sheet was last open (src/lib/hinweisliste.ts): kept in this browser ----
const ORT = isDemo ? '' : ':echt';   // (the two workspaces keep their own notes)
const SPAETER_KEY = `3druckwerkbank:hinweis-spaeter${ORT}:v1`, GESEHEN_KEY = `3druckwerkbank:hinweis-gesehen${ORT}:v1`;
const lies = (key: string) => { try { return localStorage.getItem(key); } catch { return null; } };
let notiz: { spaeter: Spaeter; gesehen: ReadonlySet<string> } = { spaeter: leseSpaeter(lies(SPAETER_KEY), Date.now()), gesehen: leseGesehen(lies(GESEHEN_KEY)) };
const notizSubs = new Set<() => void>();
const merkeNotiz = (next: Partial<typeof notiz>) => {
  notiz = { ...notiz, ...next };
  try { if (next.spaeter) localStorage.setItem(SPAETER_KEY, JSON.stringify(next.spaeter)); if (next.gesehen) localStorage.setItem(GESEHEN_KEY, JSON.stringify([...next.gesehen])); } catch { /* then only until the page is reloaded */ }
  notizSubs.forEach((f) => f());
};
const useNotiz = () => useSyncExternalStore((l) => { notizSubs.add(l); return () => notizSubs.delete(l); }, () => notiz);

function useHints(clock: Date): Hint[] {
  const minute = Math.floor(clock.getTime() / 60_000);
  const { devices, spools, projects, prints, tasks } = useStore(useShallow((s) => ({ devices: s.devices, spools: s.spools, projects: s.projects, prints: s.prints, tasks: s.tasks })));
  const openSheet = useStore((s) => s.openSheet); const addTask = useStore((s) => s.addTask); const toast = useStore((s) => s.toast);
  const bambu = useBambu(); const weg = useEnde(); const speicher = useSpeicherlage(minute);
  // a printer at work again: its put away note is forgotten
  useEffect(() => { const busy = bambu.devices.filter((d) => isBusy(d.live) && ende[mark(d.id)]); if (busy.length) { const next = { ...ende }; busy.forEach((d) => { delete next[mark(d.id)]; }); setEnde(next); } }, [bambu.devices]);
  return useMemo(() => {
    const now = minute * 60_000; const out: Hint[] = [];
    devices.forEach((d) => d.maintenance.filter((m) => ueberfaellig(m, now)).forEach((m) => out.push({ id: `m-${m.id}`, level: 'warn', title: `Wartung überfällig: ${d.name}`, detail: `${m.title} · ${relTime(m.due, now)}`, wohin: 'Gerät', go: () => { navigate({ world: 'druck' }); openSheet({ kind: 'geraet', deviceId: d.id }); } })));
    // (Runde 3) the one reckoning of the material need (src/lib/bedarf.ts): the project's own planned print is not counted against it
    fehlend(projects, spools, prints).forEach(({ p, sp, missing }) => out.push({ id: `s-${p.id}-${sp.id}`, level: 'bad', title: `Material fehlt: ${p.name}`, detail: `${sp.label}: ${fmtGrams(missing)} zu wenig`, wohin: 'Projekt', go: () => { navigate({ world: 'projekte', projectId: p.id }); openSheet({ kind: 'projektDetail', projectId: p.id, tab: 'material' }); } }));
    prints.filter((pr) => pr.result === 'fehldruck' && pr.projectId && projects.some((p) => p.id === pr.projectId && !p.deletedAt && !p.archivedAt) && !hatFolge(pr, tasks)).forEach((pr) => out.push({ id: `f-${pr.id}`, level: 'warn', title: 'Fehldruck ohne Folgeaufgabe', detail: pr.name, wohin: 'Projekt', go: () => { navigate({ world: 'projekte', projectId: pr.projectId }); openSheet({ kind: 'projektDetail', projectId: pr.projectId!, tab: 'aufgaben' }); }, tun: { label: 'Aufgabe anlegen', run: () => { addTask({ projectId: pr.projectId, title: folgeTitel(pr), kind: 'allgemein' }); if (hatFolge(pr, useStore.getState().tasks)) toast('Aufgabe angelegt'); } } }));
    gehtAus(spools).forEach((s) => out.push({ id: `low-${s.id}`, level: 'info', title: `Rolle fast leer: ${s.label}`, detail: `${fmtGrams(availableGrams(s))} verfügbar`, wohin: 'Rolle', go: () => { navigate({ world: 'material' }); openSheet({ kind: 'spule', spoolId: s.id }); } }));
    prints.filter((pr) => pr.imported && !pr.ignored).forEach((pr) => out.push({ id: `in-${pr.id}`, level: 'info', title: 'Druck im Eingang', detail: `${pr.name} ist noch keinem Projekt zugeordnet`, wohin: 'Eingang', go: () => { navigate({ world: 'druck' }); if (document.querySelector('.m-shell')) openSheet({ kind: 'druck', printId: pr.id }); else fokusNach('.stage .eingang__zeile :is(select, button)'); } }));   // (the phone has no inbox: there the print itself opens)
    projects.filter((p) => !p.archivedAt && !p.deletedAt && p.versions.some((v) => v.status === 'final')).forEach((p) => out.push({ id: `fin-${p.id}`, level: 'info', title: `Abschluss vorschlagen: ${p.name}`, detail: 'Eine Version ist als final markiert', wohin: 'Projekt', go: () => { navigate({ world: 'projekte', projectId: p.id }); openSheet({ kind: 'abschliessen', projectId: p.id }); } }));
    devices.filter((d) => d.kind === 'werkzeug' && d.status === 'fehlt').forEach((t) => { const used = projects.filter((p) => !p.archivedAt && !p.deletedAt && p.toolIds?.includes(t.id)).map((p) => p.name); out.push({ id: `tool-${t.id}`, level: used.length ? 'warn' : 'info', title: `Werkzeug fehlt: ${t.name}`, detail: [t.notes, used.length ? `gebraucht für ${used.join(', ')}` : ''].filter(Boolean).join(' · '), wohin: 'Werkzeug', go: () => openSheet({ kind: 'geraetForm', deviceId: t.id, returnTo: 'werkzeuge' }) }); });
    prints.filter((pr) => pr.status === 'läuft' && pr.resultDue).forEach((pr) => out.unshift({ id: `due-${pr.id}`, level: 'warn', title: 'Druckzeit abgelaufen', detail: `${pr.name}: bitte Ergebnis buchen`, wohin: 'Druck', fest: true, go: () => openSheet({ kind: 'druck', printId: pr.id }) }));
    bambu.devices.forEach((d) => {
      const end = bambuEnde(d); if (!end || sameEnde(weg[mark(d.id)], endeMark(d))) return;
      const name = devices.find((x) => x.bambuId === d.id || `demo:${x.id}` === d.id)?.name ?? (d.name || d.model || 'Drucker');
      out.unshift({ id: `bambu-${d.id}`, level: end === 'fertig' ? 'info' : 'warn', title: `${end === 'fertig' ? 'Druck fertig' : 'Druck abgebrochen'}: ${name}`, detail: d.live?.file ?? d.job?.title ?? 'Meldung des Druckers', wohin: '3D-Druck', go: () => navigate({ world: 'druck' }), dismiss: () => setEnde({ ...ende, [mark(d.id)]: endeMark(d) }) });
    });
    const eng = speicherHinweis(speicher.b, speicher.voll, speicher.schritt, mb);
    if (eng) out.unshift({ id: 'speicher', level: speicher.voll ? 'bad' : 'warn', title: eng.title, detail: eng.detail, wohin: SCHRITT_WORT[speicher.schritt], fest: speicher.voll, go: () => geheZumSpeicher(speicher.schritt) });
    return sortiert(out);
  }, [minute, speicher, devices, spools, projects, prints, tasks, openSheet, addTask, toast, bambu.devices, weg]);
}

export function HinweisKnopf({ now, mobil }: { now: Date; mobil?: boolean }) {
  const open = useStore(s => s.openSheet);
  const modus = useStore(s => s.settings.notifications);
  const { spaeter, gesehen } = useNotiz();
  const hints = useHints(now).filter((h) => !ruht(spaeter, h, now.getTime()));
  const ruhe = useRuhezeit();
  // (Runde 3) the number says what is new since the sheet was last open; what stands there anyway is only a quiet dot
  const { zahl: alle, info } = hinweisAnzeige(hints, modus, ruhe, now);
  const { zahl } = hinweisAnzeige(neue(hints, gesehen), modus, ruhe, now);
  const label = info && !alle ? 'Hinweise · ' + info : zahl && zahl < alle ? `Hinweise (${alle}, davon ${zahl} neu)` : zahl || !alle ? `Hinweise (${alle})` : `Hinweise (${alle}, nichts Neues)`;
  return (
    <button className={mobil ? 'glass m-ico' : 'glass chip btn--icon'} type="button" aria-label={label}
      title={info || label} onClick={() => open({ kind: 'hinweise' })}>
      <IBolt />
      {zahl > 0 ? <span className="badge hinweiszahl" aria-hidden>{zahl}</span> : alle > 0 ? <span className="hinweispunkt" aria-hidden /> : null}
    </button>
  );
}

export function HinweiseSheet() {
  const s = useStore();
  const now = useNow(60_000);
  const alle = useHints(now); const { spaeter } = useNotiz();
  const hints = alle.filter((h) => !ruht(spaeter, h, now.getTime())); const weggelegt = alle.length - hints.length;
  // which rows are new is decided when the sheet opens and stays while it is open; what it shows counts as seen from then on
  const [vorher] = useState(() => notiz.gesehen); const neuIds = new Set(neue(hints, vorher).map((h) => h.id));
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
      <p className="xs faint">Hinweise entstehen aus Wartung, Materialbedarf, Fehldrucken, Rollenbestand, dem Eingang, den Meldungen der Drucker und dem Speicher des Browsers.</p>
    </Sheet>
  );
}
