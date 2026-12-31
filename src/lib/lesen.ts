// ---- who only reads ----
// One answer to "may this person write here?", for the store's guard (src/store.ts), the sheets (src/ui/Sheet.tsx) and every
// control that wants to say so before it is tapped (src/ui/Lesen.tsx). Not signed in, the example workshop, the own workshop and
// a shared one as owner or editor: always write (`null`). Only a member with the role "Leser" of the OPEN workshop reads.
// Whoever watches the role hands it in: the chip of the head (src/ui/Bereich.tsx, `LiveTeil`), which takes the role from the
// list of workshops. This file imports nothing, so the store, the tests and the first file can all load it.

/** The open workshop as its reader sees it: its shown name, and who owns it ('' while unknown). */
export interface Leser { name: string; von: string }

let leser: Leser | null = null;
const lauscher = new Set<() => void>();
/** Set by the one place that knows the role. `null`: this browser may write. */
export function setLeser(l: Leser | null) {
  if ((l === null && leser === null) || (l && leser && l.name === leser.name && l.von === leser.von)) return;
  leser = l; lauscher.forEach((f) => f());
}
/** The reader of the open workshop, `null` for everyone who may write. */
export const leserJetzt = (): Leser | null => leser;
export const darfSchreiben = (): boolean => leser === null;
export const horcheLeser = (f: () => void) => { lauscher.add(f); return () => { lauscher.delete(f); }; };

/**
 * Before the list of workshops has answered (the first moment after opening the app), and for as long as the server is away, the
 * role is not known. What this browser remembers then counts: the workshop its copy belongs to (`kopie`, the record of the sync)
 * and the workshop that was open last with the role there (`zuletzt`, src/ui/Bereich.tsx), both of the same account. Otherwise a
 * reader without a connection could change the copy, and lost it all when the server refused it later.
 */
export function gemerkterLeser(userId: number | undefined, kopie: { userId?: unknown; wid?: unknown } | null | undefined, zuletzt: { userId: number; id: number; name: string; role: string } | null | undefined, von = ''): Leser | null {
  if (!userId || !kopie || !zuletzt || zuletzt.role !== 'reader') return null;
  return kopie.userId === userId && zuletzt.userId === userId && kopie.wid === zuletzt.id ? { name: zuletzt.name, von } : null;
}

// ---- the sentences ----
/** The hint of the store's guard after a stopped change: names the workshop and who can change it. */
export const leserSatz = (l: Leser) => `Du liest in „${l.name}“ nur mit.${l.von ? ` Ändern kann ${l.von}.` : ''}`;
/** The calm line at the top of a sheet that would edit. */
export const LESE_ZEILE = 'Du liest in dieser Werkstatt mit. Ändern können Eigentümer und Bearbeiter.';
/** The reason beside a locked button, short. */
export const LESE_GRUND = 'Nur lesen';
/** The same as a tooltip on a locked control. */
export const LESE_TITEL = 'Nur lesen: Ändern können Eigentümer und Bearbeiter.';

// ---- which sheets edit the workshop ----
/** Sheets whose fields and buttons change entries of the workshop. Everything else is a reader's own (settings, account, the
 *  workshop sheet, place, privacy, about, hints, the menu, the list of islands) and stays as it is. A sheet kind added later is
 *  free until it is named here; the store's guard still stops what it would write. */
export const BEARBEITEN: ReadonlySet<string> = new Set(['projektForm', 'spule', 'fach', 'geraet', 'geraetForm', 'geraete', 'druck', 'bericht', 'neuerDruck', 'version', 'abschliessen', 'projektDetail', 'termin', 'eingang', 'neu']);
export const bogenBearbeitet = (kind: string | undefined | null): boolean => !!kind && BEARBEITEN.has(kind);
/** Sheets that are nothing but a way to write: an empty form for something new, planning a print, closing a project. There is
 *  nothing to read in them, so a reader does not get them locked and empty: the store answers the tap with its one sentence
 *  (src/store.ts, `openSheet` in the reader guard). A form of an entry that exists opens, read-only. */
export function bogenNurZumSchreiben(s: { kind: string; projectId?: unknown; spoolId?: unknown; deviceId?: unknown; versionId?: unknown; terminId?: unknown }): boolean {
  switch (s.kind) {
    case 'projektForm': return !s.projectId;
    case 'spule': return !s.spoolId;
    case 'geraetForm': return !s.deviceId;
    case 'version': return !s.versionId;
    case 'termin': return !s.terminId;
    case 'neuerDruck': case 'abschliessen': case 'neu': case 'fach': return true;
    default: return false;
  }
}

// ---- which part of such a sheet a reader may still use ----
/** A control of a sheet, as far as the rule needs to know it (src/ui/Lesen.tsx reads it off the page). */
export interface Teil {
  tag: 'input' | 'textarea' | 'select' | 'button';
  /** `type` of an input */
  type?: string;
  /** its classes */
  cls: string[];
  /** where it stands: the head (the X), the foot (the form's own buttons), the question „Eingaben verwerfen?“, or the body */
  ort: 'kopf' | 'fuss' | 'frage' | 'inhalt';
  /** the form says: reading (`data-lesen="frei"` on it or around it; the nearest mark counts) */
  frei?: boolean;
  /** the form says: this writes (`data-lesen="zu"` on it or around it), whatever it looks like. The way to lock a part of a
   *  sheet that is otherwise a reader's own (import and "Werkstatt leeren" in the settings). */
  zu?: boolean;
  /** a tab (it stands in a row `.tabs` or has `role="tab"`): it changes what the sheet shows, never an entry */
  reiter?: boolean;
  /** it folds something open (`aria-expanded`) */
  falte?: boolean;
}
/** `lesen`: the field shows its text and can be marked and copied, but not written in. `zu`: disabled. `null`: stays as it is. */
export type Sperre = 'lesen' | 'zu' | null;
/** Classes of buttons that only show something: a link, a row that opens what it names. */
const ZEIGT = ['link', 'item', 'dev-row', 'rollenleben__zeile'];
const TEXT_NICHT = /^(checkbox|radio|range|file|color|button|submit|reset|image)$/;
/**
 * The rule. Safe by default: a button nobody thought of is locked, a reader loses a way of looking at most, never gets a button
 * that pretends. Reading stays whole through what is named here:
 * - the head (close), the question, anything the form marks `data-lesen="frei"`;
 * - fields of a search;
 * - in the foot the quiet buttons (`btn--ghost` without `btn--danger`: „Abbrechen“, „Schließen“, „Fertig“);
 * - in the body tabs (a row `.tabs`) and folds (`aria-expanded`), links and rows that open what they name.
 * A choice of the form (`.seg`, `.pills`, tiles, a tick: `aria-pressed` outside a row of tabs) is part of what would be saved and
 * is locked; a row of that kind that only filters what is shown says `data-lesen="frei"`.
 * Links (`<a>`), `<summary>` and scrolling are never touched.
 */
export function sperre(t: Teil): Sperre {
  if (t.frei || t.ort === 'kopf' || t.ort === 'frage') return null;
  if (t.tag === 'button' && t.zu) return 'zu';
  if (t.tag === 'textarea') return 'lesen';
  if (t.tag === 'select') return 'zu';
  if (t.tag === 'input') {
    const type = (t.type || 'text').toLowerCase();
    if (type === 'hidden' || type === 'search') return null;
    return TEXT_NICHT.test(type) ? 'zu' : 'lesen';
  }
  if (t.ort === 'fuss') return t.cls.includes('btn--ghost') && !t.cls.includes('btn--danger') ? null : 'zu';
  if (t.reiter || t.falte || ZEIGT.some((c) => t.cls.includes(c))) return null;
  return 'zu';
}
