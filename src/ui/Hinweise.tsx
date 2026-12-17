import { fastLeer, ueberfaellig } from '../lib/tagwerk';
import { useEffect, useMemo, useSyncExternalStore } from 'react';
import { useStore, availableGrams } from '../store';
import { useShallow } from 'zustand/react/shallow';
import { Sheet } from './Sheet';
import { navigate } from '../router';
import { IBolt } from './Icons';
import { fmtGrams, relTime } from '../lib/format';
import { useBambu, bambuEnde, isBusy, type BambuDevice } from '../lib/bambu';
import { useNow } from '../lib/time';
import { hinweisAnzeige } from '../lib/hinweiszeiten';
import { useRuhezeit } from './Hinweiszeiten';
import { useBlatt } from './Tagwerk';

export interface Hint { id: string; level: 'warn' | 'bad' | 'info'; title: string; detail: string; go: () => void; /** only for notes the user may put away */ dismiss?: () => void }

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

function useHints(clock: Date): Hint[] {
  const minute = Math.floor(clock.getTime() / 60_000);
  const { devices, spools, projects, prints, tasks } = useStore(useShallow((s) => ({ devices: s.devices, spools: s.spools, projects: s.projects, prints: s.prints, tasks: s.tasks })));
  const openSheet = useStore((s) => s.openSheet);
  const bambu = useBambu(); const weg = useEnde();
  // a printer at work again: its put away note is forgotten
  useEffect(() => { const busy = bambu.devices.filter((d) => isBusy(d.live) && ende[mark(d.id)]); if (busy.length) { const next = { ...ende }; busy.forEach((d) => { delete next[mark(d.id)]; }); setEnde(next); } }, [bambu.devices]);
  return useMemo(() => {
    const now = minute * 60_000; const out: Hint[] = [];
    devices.forEach((d) => d.maintenance.filter((m) => ueberfaellig(m, now)).forEach((m) => out.push({ id: `m-${m.id}`, level: 'warn', title: `Wartung überfällig: ${d.name}`, detail: `${m.title} · ${relTime(m.due, now)}`, go: () => { navigate({ world: 'druck' }); openSheet({ kind: 'geraet', deviceId: d.id }); } })));
    projects.filter((p) => !p.archivedAt && !p.deletedAt).forEach((p) => p.requiredSpools.forEach((r) => { const sp = spools.find((x) => x.id === r.spoolId); if (sp && availableGrams(sp) < r.grams) out.push({ id: `s-${p.id}-${sp.id}`, level: 'bad', title: `Material fehlt: ${p.name}`, detail: `${sp.label}: ${fmtGrams(r.grams - availableGrams(sp))} zu wenig`, go: () => navigate({ world: 'projekte', projectId: p.id }) }); }));
    prints.filter((pr) => pr.result === 'fehldruck' && pr.projectId && projects.some((p) => p.id === pr.projectId && !p.deletedAt && !p.archivedAt) && !tasks.some((t) => t.projectId === pr.projectId && !t.done && /Ursache|Nacharbeit/.test(t.title))).forEach((pr) => out.push({ id: `f-${pr.id}`, level: 'warn', title: `Fehldruck ohne Folgeaufgabe`, detail: pr.name, go: () => navigate({ world: 'projekte', projectId: pr.projectId }) }));
    spools.filter(fastLeer).forEach((s) => out.push({ id: `low-${s.id}`, level: 'info', title: `Rolle fast leer: ${s.label}`, detail: `${fmtGrams(availableGrams(s))} verfügbar`, go: () => { navigate({ world: 'material' }); openSheet({ kind: 'spule', spoolId: s.id }); } }));
    prints.filter((pr) => pr.imported && !pr.ignored).forEach((pr) => out.push({ id: `in-${pr.id}`, level: 'info', title: 'Druck im Eingang', detail: `${pr.name} ist noch keinem Projekt zugeordnet`, go: () => navigate({ world: 'druck' }) }));
    projects.filter((p) => !p.archivedAt && !p.deletedAt && p.versions.some((v) => v.status === 'final')).forEach((p) => out.push({ id: `fin-${p.id}`, level: 'info', title: `Abschluss vorschlagen: ${p.name}`, detail: 'Eine Version ist als final markiert', go: () => { navigate({ world: 'projekte', projectId: p.id }); openSheet({ kind: 'abschliessen', projectId: p.id }); } }));
    devices.filter((d) => d.kind === 'werkzeug' && d.status === 'fehlt').forEach((t) => { const used = projects.filter((p) => !p.archivedAt && !p.deletedAt && p.toolIds?.includes(t.id)).map((p) => p.name); out.push({ id: `tool-${t.id}`, level: used.length ? 'warn' : 'info', title: `Werkzeug fehlt: ${t.name}`, detail: [t.notes, used.length ? `gebraucht für ${used.join(', ')}` : ''].filter(Boolean).join(' · '), go: () => openSheet({ kind: 'geraetForm', deviceId: t.id, returnTo: 'werkzeuge' }) }); });
    prints.filter((pr) => pr.status === 'läuft' && pr.resultDue).forEach((pr) => out.unshift({ id: `due-${pr.id}`, level: 'warn', title: 'Druckzeit abgelaufen', detail: `${pr.name}: bitte Ergebnis buchen`, go: () => openSheet({ kind: 'druck', printId: pr.id }) }));
    bambu.devices.forEach((d) => {
      const end = bambuEnde(d); if (!end || sameEnde(weg[mark(d.id)], endeMark(d))) return;
      const name = devices.find((x) => x.bambuId === d.id || `demo:${x.id}` === d.id)?.name ?? (d.name || d.model || 'Drucker');
      out.unshift({ id: `bambu-${d.id}`, level: end === 'fertig' ? 'info' : 'warn', title: `${end === 'fertig' ? 'Druck fertig' : 'Druck abgebrochen'}: ${name}`, detail: d.live?.file ?? d.job?.title ?? 'Meldung des Druckers', go: () => navigate({ world: 'druck' }), dismiss: () => setEnde({ ...ende, [mark(d.id)]: endeMark(d) }) });
    });
    return out;
  }, [minute, devices, spools, projects, prints, tasks, openSheet, bambu.devices, weg]);
}

export function HinweisKnopf({ now, mobil }: { now: Date; mobil?: boolean }) {
  const open = useStore(s => s.openSheet);
  const modus = useStore(s => s.settings.notifications);
  const hints = useHints(now);
  const ruhe = useRuhezeit();
  const { zahl, info } = hinweisAnzeige(hints, modus, ruhe, now);
  const label = info && !zahl ? 'Hinweise · ' + info : 'Hinweise (' + zahl + ')';
  return (
    <button className={mobil ? 'glass m-ico' : 'glass chip btn--icon'} type="button" aria-label={label}
      style={mobil ? undefined : { width: 40, height: 40, position: 'relative' }}
      title={info || 'Hinweise'} onClick={() => open({ kind: 'hinweise' })}>
      <IBolt />
      {zahl > 0 && <span className="badge hinweiszahl" aria-hidden>{zahl}</span>}
    </button>
  );
}

export function HinweiseSheet() {
  const s = useStore();
  const now = useNow(60_000);
  const hints = useHints(now);
  const ruhe = useRuhezeit();
  const { info } = hinweisAnzeige(hints, s.settings.notifications, ruhe, now);
  const blatt = useBlatt(now);
  function zeigeTagwerk() {
    if (blatt.seite !== 'tagwerk') blatt.wenden();
    s.closeSheet();
    navigate({ world: 'start' });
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
      {hints.length === 0 ? <p className="muted small">Alles in Ordnung. Keine Konflikte, nichts überfällig.</p> : hints.map((h) => (
        <div key={h.id} className="item item--click hinweis" data-stufe={h.level}>
          <button type="button" className="hinweis__ziel" onClick={() => { s.closeSheet(); h.go(); }}>
            <span className={`pill xs ${col[h.level]}`}>{h.level === 'bad' ? 'Konflikt' : h.level === 'warn' ? 'Achtung' : 'Hinweis'}</span>
            <span className="col grow" style={{ gap: 0 }}><b className="small">{h.title}</b><span className="xs muted">{h.detail}</span></span>
          </button>
          {h.dismiss ? <button className="btn btn--sm btn--ghost" type="button" aria-label={`${h.title} ausblenden`} onClick={h.dismiss}>Ausblenden</button> : null}
        </div>
      ))}
      <p className="xs faint">Hinweise entstehen aus Wartung, Materialbedarf, Fehldrucken, Rollenbestand, dem Eingang und den Meldungen der Drucker.</p>
    </Sheet>
  );
}
