import { gehtAus, ueberfaellig } from '../lib/tagwerk';
import { useEffect, useMemo, useSyncExternalStore } from 'react';
import { useStore, availableGrams } from '../store';
import { fehlend } from '../lib/bedarf';
import { useShallow } from 'zustand/react/shallow';
import { navigate } from '../router';
import { IBolt } from './Icons';
import { fmtGrams, relTime } from '../lib/format';
import { useBambu, bambuEnde, isBusy, type BambuDevice } from '../lib/bambu';
import { isDemo } from '../lib/workspace';
import { hinweisAnzeige } from '../lib/hinweiszeiten';
import { folgeTitel, hatFolge, leseGesehen, leseSpaeter, neue, ruht, sortiert, type Spaeter } from '../lib/hinweisliste';
import { fokusNach } from './fokusNach';
import { useRuhezeit } from './ruhezeit';
import { geheZumSpeicher, mb, useSpeicherlage } from './speicherlage';
import { speicherHinweis, SCHRITT_WORT } from '../lib/speicher';
import { uhrSatz } from '../lib/serverzeit';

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
export const merkeNotiz = (next: Partial<typeof notiz>) => {
  notiz = { ...notiz, ...next };
  try { if (next.spaeter) localStorage.setItem(SPAETER_KEY, JSON.stringify(next.spaeter)); if (next.gesehen) localStorage.setItem(GESEHEN_KEY, JSON.stringify([...next.gesehen])); } catch { /* then only until the page is reloaded */ }
  notizSubs.forEach((f) => f());
};
export const gesehenJetzt = () => notiz.gesehen;
export const useNotiz = () => useSyncExternalStore((l) => { notizSubs.add(l); return () => notizSubs.delete(l); }, () => notiz);

export function useHints(clock: Date): Hint[] {
  const minute = Math.floor(clock.getTime() / 60_000);
  const { devices, spools, projects, prints, tasks } = useStore(useShallow((s) => ({ devices: s.devices, spools: s.spools, projects: s.projects, prints: s.prints, tasks: s.tasks })));
  const openSheet = useStore((s) => s.openSheet); const addTask = useStore((s) => s.addTask); const toast = useStore((s) => s.toast);
  const bambu = useBambu(); const weg = useEnde(); const speicher = useSpeicherlage(minute);
  // (read anew with every pass, at the latest with the next minute; nothing is stored and nobody is woken for it)
  const uhr = uhrSatz();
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
    const eng = speicherHinweis(speicher.b, speicher.voll, speicher.schritt, mb, speicher.konto);
    if (eng) out.unshift({ id: 'speicher', level: speicher.voll && !speicher.konto ? 'bad' : 'warn', title: eng.title, detail: eng.detail, wohin: SCHRITT_WORT[speicher.schritt], fest: speicher.voll && !speicher.konto, go: () => geheZumSpeicher(speicher.schritt) });
    // the clock of this device against the server's (src/lib/serverzeit.ts): only where a server has answered twice, only what was measured.
    // It warns and locks nothing; one row with one id, whatever the number says, so it can be put off like the others. (It counts as new
    // again when the sheet was last open while it was not there: before the second answer after a start, or after the clock was right.)
    if (uhr) out.unshift({ id: 'uhr', level: 'warn', title: uhr, detail: 'Verglichen mit der Uhr des Servers. Drucke und Termine richten sich nach der Uhr dieses Geräts.', wohin: 'Heute', go: () => navigate({ world: 'heute' }) });
    return sortiert(out);
  }, [minute, uhr, speicher, devices, spools, projects, prints, tasks, openSheet, addTask, toast, bambu.devices, weg]);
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
