/**
 * "Der Kompass": what the empty search (Strg+K) answers to "what now?". It reckons nothing new: the rows come from what the app
 * already knows (naechsterSchritt per project, the same thresholds as the signs on the islands: `ueberfaellig`, `gehtAus`).
 * Pure, without store and React (scripts/suche-test.mjs). The search turns each row into a hit with its step.
 */
import type { Device, PrintJob, Project, Spool, Task } from '../types';
import { schrittreihe } from './naechste';
import { naechsterSchritt, wieGemeldet, type Sperre } from './naechsterSchritt';
import { gehtAus, ueberfaellig } from './tagwerk';

export type Ziel =
  | { art: 'druck'; printId: string } | { art: 'aendern'; projectId: string; printId: string } | { art: 'projekt'; projectId: string; tab?: 'aufgaben' } | { art: 'geraet'; deviceId: string }
  | { art: 'rolle'; spoolId: string } | { art: 'heute' } | { art: 'projekte' } | { art: 'neu'; was: 'drucker' | 'rolle' | 'projekt' };
export interface Jetzt { id: string; title: string; subtitle?: string; ziel: Ziel; /** a step to take (found as a command when something is typed); without it the row only points at a thing */ befehl?: boolean }
export interface Lage { projects: readonly Project[]; tasks: readonly Task[]; prints: readonly PrintJob[]; devices: readonly Device[]; spools: readonly Spool[]; /** why a waiting print cannot start (src/lib/startsperre.ts): then the row says that, not "Start eintragen" */ sperre?: Sperre; /** prints their printer still works on (`laeufe`, src/lib/tagwerk.ts): no result to book yet, whatever the estimate says */ amWerk?: ReadonlySet<string> }

/** At most this many rows: the list is an answer, not a second inbox (that is the sheet "Hinweise"). */
export const JETZT_MAX = 4;

export function jetzt(w: Lage, now: number): Jetzt[] {
  const out: Jetzt[] = [];
  const laufend = w.projects.filter((p) => !p.deletedAt && !p.archivedAt);
  // 1. a print whose time is up: only you can say how it went
  const faellig = w.prints.filter((pr) => pr.status === 'läuft' && pr.resultDue && !w.amWerk?.has(pr.id));
  for (const pr of faellig) out.push({ id: `j-buchen-${pr.id}`, title: `Ergebnis buchen: ${pr.name}`, subtitle: 'Die Druckzeit ist um', befehl: true, ziel: { art: 'druck', printId: pr.id } });
  // 2. the next step of the running projects (without the bookings said above)
  const wahr = wieGemeldet(w.prints, [...(w.amWerk ?? [])].map((printId) => ({ printId })));
  const { reihe, ideen } = schrittreihe(laufend.map((p) => ({ p, s: naechsterSchritt(p, w.tasks, wahr, w.sperre) })).filter((x) => x.s?.art !== 'buchen'), w.tasks, w.prints);
  // (ideas nobody touched since speak only when no project is in work: one by its name, several in one row)
  if (!reihe.length && ideen.length > 1) out.push({ id: 'j-ideen', title: `${ideen.length} Ideen warten`, subtitle: `Zuletzt notiert: ${ideen[0].p.name}`, ziel: { art: 'projekte' } });
  for (const { p, s } of reihe.length ? reihe.slice(0, 2) : ideen.length === 1 ? ideen : []) if (s) out.push({ id: `j-schritt-${p.id}`, title: `${s.titel}: ${p.name}`, subtitle: s.gesperrt ?? s.hinweis, befehl: s.art !== 'aufgabe', ziel: s.art === 'starten' && s.printId && s.rolle ? { art: 'aendern', projectId: p.id, printId: s.printId } : s.art === 'starten' && s.printId ? { art: 'druck', printId: s.printId } : { art: 'projekt', projectId: p.id, ...(s.art === 'aufgabe' ? { tab: 'aufgaben' as const } : {}) } });
  // 3. a task without a project that is overdue
  const spaet = w.tasks.filter((t) => !t.done && !t.skipped && !t.projectId && t.due && Date.parse(t.due) < now).sort((a, b) => Date.parse(a.due!) - Date.parse(b.due!))[0];
  if (spaet) out.push({ id: `j-aufgabe-${spaet.id}`, title: `Überfällig: ${spaet.title}`, subtitle: 'Aufgabe auf Heute', ziel: { art: 'heute' } });
  // 4. care that is overdue, a spool that runs out (one row each, the first one; the rest is in "Hinweise")
  for (const d of w.devices) { const m = d.maintenance.find((x) => ueberfaellig(x, now)); if (m) { out.push({ id: `j-wartung-${d.id}`, title: `Wartung überfällig: ${d.name}`, subtitle: m.title, ziel: { art: 'geraet', deviceId: d.id } }); break; } }
  const knapp = gehtAus(w.spools)[0];
  if (knapp) out.push({ id: `j-rolle-${knapp.id}`, title: `Rolle fast leer: ${knapp.label}`, subtitle: [knapp.material, knapp.location].filter(Boolean).join(' · '), ziel: { art: 'rolle', spoolId: knapp.id } });
  // an empty workshop: the first steps are the answer
  if (!w.devices.some((d) => d.kind === 'drucker')) out.push({ id: 'j-neu-drucker', title: 'Ersten Drucker anlegen', subtitle: 'Noch steht kein Drucker in der Werkstatt', ziel: { art: 'neu', was: 'drucker' } });
  if (!w.spools.some((sp) => !sp.emptiedAt)) out.push({ id: 'j-neu-rolle', title: 'Erste Rolle anlegen', subtitle: 'Noch liegt keine Rolle im Regal', ziel: { art: 'neu', was: 'rolle' } });
  if (!laufend.length) out.push({ id: 'j-neu-projekt', title: w.projects.some((p) => !p.deletedAt) ? 'Neues Projekt anlegen' : 'Erstes Projekt anlegen', subtitle: 'Kein Projekt läuft gerade', ziel: { art: 'neu', was: 'projekt' } });
  return out.slice(0, JETZT_MAX);
}
