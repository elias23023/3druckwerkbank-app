export type Op = { key: string; value: unknown; text?: string };

// /ops accepts 13 MiB. Keep 1 MiB for the envelope and up to 300 escaped IDs (max 80 chars each).
// The server still validates individual entries and identifies the one to correct.
const MAX_VALUES = 12 * 1024 * 1024;
export function* batches(ops: Op[]) {
  const encoder = new TextEncoder();
  let part: Op[] = [], size = 0;
  for (const op of ops) {
    const text = op.text ?? 'null';
    const bytes = text.length < 1024 ? text.length * 3 : encoder.encode(text).byteLength;
    if (part.length && (part.length === 300 || size + bytes > MAX_VALUES)) {
      yield part;
      part = [];
      size = 0;
    }
    part.push(op);
    size += bytes;
  }
  if (part.length) yield part;
}

/** One entry the server did not take, as the live state names it (`live.rejected` in src/lib/live.ts). */
export type Rejected = { coll: string; id: string; reason?: string };
/** The same entry with the words to name it once to the user ("Projekt „Gartenhaus“"). */
export type Named = Rejected & { item: string };
type Refusal = { text?: string; item: string; reason: string; /** the workshop was full (server/workshops.js, LIMITS): nothing is wrong with the entry */ full?: boolean };
const labels: Record<string, string> = {
  projects: 'Projekt', tasks: 'Aufgabe', spools: 'Rolle', prints: 'Druck', devices: 'Gerät',
  reports: 'Bericht', appointments: 'Termin', energy: 'Energie', shopping: 'Einkauf', settings: 'Einstellungen',
};
const split = (key: string) => { const i = key.indexOf('/'); return { coll: key.slice(0, i), id: key.slice(i + 1) }; };

/**
 * The server's reason as a sentence the user can act on. The server speaks about "an entry" and names the check in brackets
 * ("Ungültiger Eintrag (Bild).", server/workshops.js `checkItem`); here the entry is known and named in front of the sentence.
 */
export function refusalReason(status: number | undefined, message?: string): string {
  const why = /^Ungültiger Eintrag \((\p{L}+)\)\.?$/u.exec(message ?? '')?.[1];
  if (why === 'Bild' || why === 'Dateien') return 'Ein Bild lässt sich so nicht speichern. Bitte entferne es oder wähle es neu.';
  if (why === 'Link') return 'Der Einkaufslink muss mit http:// oder https:// beginnen.';
  if (why) return 'Der Server nimmt den Eintrag in dieser Form nicht an.';
  if (/^Die Werkstatt ist voll/.test(message ?? '')) return sentence(message);   // (server/workshops.js, LIMITS)
  if (status === 413) return 'Der Eintrag ist zu groß. Bitte entferne Fotos daraus.';
  return sentence(message) || 'Bitte prüfe die Eingabe.';
}
const sentence = (t?: string) => { const s = (t ?? '').trim(); return !s ? '' : /[.!?…]$/.test(s) ? s : s + '.'; };

/**
 * Pending entries stay in the local store and diff. Only skip the exact version the server already refused: the same content is
 * not sent again round after round, a changed entry is.
 */
export class Refusals {
  private entries = new Map<string, Refusal>();
  // entry -> the content that was already named to the user: a hint is said once per content, not once per round
  private told = new Map<string, string | undefined>();
  /** Another workshop, or its state loaded anew: nothing of this list holds any more. */
  clear() { this.entries.clear(); this.told.clear(); }
  /** The user asks to try again: everything is sent once more. What was already said is not said twice for the same content. */
  retry() { this.entries.clear(); }
  /** Something was deleted in the workshop: what was refused only because it was full is sent again. Answers whether there was any. */
  roomMade() { let any = false; for (const [key, r] of this.entries) if (r.full) { this.entries.delete(key); any = true; } return any; }
  eligible(ops: Op[]) {
    const current = new Map(ops.map(op => [op.key, op]));
    for (const [key, rejection] of this.entries) {
      // the server took it (no longer pending), it was deleted here, or it was changed: it leaves the list
      if (!current.has(key) || current.get(key)?.text !== rejection.text) { this.entries.delete(key); if (!current.has(key)) this.told.delete(key); }
    }
    return ops.filter(op => !this.entries.has(op.key));
  }
  get size() { return this.entries.size; }
  /** For the live state: which entries are not in the account, and why. */
  get list(): Rejected[] { return [...this.entries].map(([key, r]) => ({ ...split(key), reason: r.reason })); }
  /** One line for the state of the sync (the account sheet, the warning before a reload). */
  get message() {
    const first = this.entries.values().next().value;
    if (!first) return undefined;
    const more = this.entries.size - 1;
    return `Noch nicht im Konto gespeichert: ${first.item}. ${first.reason}` + (more ? ` Weitere offene Einträge: ${more}.` : '');
  }
  /** All refused entries with their names, for saying them again when the user runs into them (a change of the workshop that cannot go on). */
  get named(): Named[] { return [...this.entries].map(([key, r]) => ({ ...split(key), reason: r.reason, item: r.item })); }
  /** Refused entries the user has not been told about in this content. Each is handed out once. */
  fresh(): Named[] {
    const out: Named[] = [];
    for (const [key, r] of this.entries) {
      if (this.told.has(key) && this.told.get(key) === r.text) continue;
      this.told.set(key, r.text); out.push({ ...split(key), reason: r.reason, item: r.item });
    }
    return out;
  }

  /** Only a validation error naming this precise operation can be isolated. The server validates before writing. */
  refuse(part: Op[], error: unknown) {
    const e = error as { status?: number; kind?: string; coll?: unknown; id?: unknown; message?: string } | null;
    if (!e || (e.status !== 400 && e.status !== 413) || typeof e.coll !== 'string' || typeof e.id !== 'string' || e.coll.includes('/')) return false;
    const index = part.findIndex(op => op.key === `${e.coll}/${e.id}`);
    if (index < 0) return false;
    const [op] = part.splice(index, 1);
    this.entries.set(op.key, { text: op.text, item: itemWords(op), reason: refusalReason(e.status, e.message), ...(e.kind === 'full' ? { full: true } : {}) });
    return true;
  }
  /**
   * An entry the sync stops sending for now although the server found nothing wrong with it (somebody else kept writing it,
   * round after round: `Rounds`). Listed like a refused one: it stays in this browser, is named once, and is sent again when
   * it is changed or when the user asks for another try.
   */
  giveUp(op: Op, reason: string) { this.entries.set(op.key, { text: op.text, item: itemWords(op), reason }); }
}
/** "Projekt „Gartenhaus“", without a name the kind alone. */
function itemWords(op: Op): string {
  const value = op.value as Record<string, unknown> | null;
  const name = [value?.name, value?.title, value?.label].find(t => typeof t === 'string' && t.trim());
  const label = labels[split(op.key).coll] ?? 'Eintrag';
  return typeof name === 'string' ? `${label} „${name.slice(0, 70)}“` : label;
}

/**
 * Two people, one entry: the server did not store a change because somebody else had written the entry meanwhile; the browser
 * merges and sends again (src/lib/live.ts, src/lib/zusammenfuehren.ts). If the other side keeps writing, that could go round
 * for ever (three were too few: two people who end the same print within a second need them all): after `MERGE_ROUNDS` answers of that kind in a row the entry is given up for now (`Refusals.giveUp`).
 */
export const MERGE_ROUNDS = 6;
export const MERGE_GIVEN_UP = 'Jemand anderes ändert diesen Eintrag gerade immer wieder. Bitte versuche es gleich noch einmal.';
export class Rounds {
  private n = new Map<string, number>();
  /** The server answered "somebody else wrote this meanwhile" for the entry. */
  hit(key: string) { this.n.set(key, (this.n.get(key) ?? 0) + 1); }
  /** The entry has had its rounds: it is not sent again by itself. */
  over(key: string) { return (this.n.get(key) ?? 0) >= MERGE_ROUNDS; }
  /** The server took the entry (or it was given up): the count starts anew. */
  done(key: string) { this.n.delete(key); }
  clear() { this.n.clear(); }
}

/**
 * What may be said only now and then: things collect under their key (a later one replaces an earlier one with the same key)
 * and go out together, at once when the last time is `gap` ms ago, otherwise when that time is over. Used for the quiet hint
 * about what other members changed: one hint per 10 s at most, however many changes arrive.
 */
export interface CalmClock { now(): number; wait(fn: () => void, ms: number): unknown; drop(timer: unknown): void }
export class Calm<T> {
  private held = new Map<string, T>();
  private last = -Infinity;
  private timer: unknown = null;
  private gap: number; private out: (list: T[]) => void; private clock: CalmClock;
  constructor(gap: number, out: (list: T[]) => void, clock: CalmClock = { now: () => Date.now(), wait: (fn, ms) => setTimeout(fn, ms), drop: (t) => clearTimeout(t as ReturnType<typeof setTimeout>) }) {
    this.gap = gap; this.out = out; this.clock = clock;
  }
  /** What arrived in one moment, as [key, thing] pairs: it goes into one hint. */
  add(items: Iterable<[string, T]>) {
    for (const [key, item] of items) { this.held.delete(key); this.held.set(key, item); }
    if (!this.held.size || this.timer !== null) return;
    const left = this.last + this.gap - this.clock.now();
    if (left <= 0) this.go(); else this.timer = this.clock.wait(() => { this.timer = null; this.go(); }, left);
  }
  /** Nothing of what waits is said any more (another workshop, the sync stopped). The time of the last hint stays. */
  clear() { if (this.timer !== null) this.clock.drop(this.timer); this.timer = null; this.held.clear(); }
  private go() {
    if (!this.held.size) return;
    const list = [...this.held.values()]; this.held.clear(); this.last = this.clock.now();
    this.out(list);
  }
}

/** The one hint about newly refused entries. One entry: its name and the reason. Several: the first by name, the rest counted. */
export function refusalNotice(fresh: Named[]): string | undefined {
  if (!fresh.length) return undefined;
  const [first] = fresh; const more = fresh.length - 1;
  if (!more) return `Nicht im Konto gespeichert: ${first.item}. ${first.reason ?? ''}`.trim();
  return `${fresh.length} Einträge sind nicht im Konto gespeichert: ${first.item} und ${more === 1 ? 'ein weiterer' : `${more} weitere`}.`;
}

/**
 * What went wrong between this browser and the server, as a sentence. `fetch` rejects with a TypeError whose text is the
 * browser's own ("Failed to fetch", "Load failed", "NetworkError when attempting to fetch resource."): never shown.
 */
export function connectionSentence(error: unknown): string {
  const e = (error ?? {}) as { name?: string; message?: string; status?: number; kind?: string };
  if (e.status === undefined || e.name === 'TypeError' || e.name === 'AbortError') return 'Keine Verbindung zum Server.';
  if (e.status === 429) return 'Zu viele Anfragen. Bitte warte einen Moment.';
  if (e.status === 503) return 'Der Server ist gerade nicht bereit.';
  // an answer that is no JSON: the CDN's error page, or the app's own page where the API should be
  if (e.kind === 'no_api' || e.status >= 500) return 'Der Server antwortet gerade nicht richtig.';
  return sentence(e.message) || 'Der Abgleich ist gerade nicht möglich.';
}
/** The sentence for the state of the sync while the next try is already set: what happened, what stays, what follows. */
export function retrySentence(error: unknown, waiting: boolean): string {
  return `${connectionSentence(error)} ${waiting ? 'Deine Änderungen bleiben in diesem Browser. ' : ''}Der nächste Versuch folgt von selbst.`;
}
/** Pause before the next try by itself: quick at first (a short gap in the network), then calm. */
export const retryDelay = (tries: number) => [3_000, 8_000, 15_000][Math.max(0, tries)] ?? 30_000;

/**
 * Entries of this device that the account does not have: changed or new since the last agreed state (`hashes`: entry -> checksum
 * of what was agreed), and entries removed here. Works without a session, from the record the sync leaves in the browser.
 */
export function unsentKeys(hashes: Record<string, string>, items: Iterable<[string, unknown]>, hash: (text: string) => string): string[] {
  const out: string[] = []; const seen = new Set<string>();
  for (const [key, value] of items) { seen.add(key); if (hashes[key] !== hash(JSON.stringify(value))) out.push(key); }
  for (const key of Object.keys(hashes)) if (!seen.has(key)) out.push(key);
  return out;
}

/**
 * The role of one workshop laid into the list of workshops. The list is what the surface goes by (the reader guard, the chip,
 * the workshop sheet), and it only came anew with the live event "members": after a missed event the role an answer of the
 * server names was right and the list was not. Answers the same list when nothing changes, and the same entries for the others.
 */
export function withRole<W extends { id: number; role: string }>(list: W[], id: number, role: W['role']): W[] {
  return list.some((w) => w.id === id && w.role !== role) ? list.map((w) => (w.id === id && w.role !== role ? { ...w, role } : w)) : list;
}

/** Where the hints of the sync are shown: the store's one hint at a time (src/store.ts `showToast`). */
export interface HintHost {
  /** The hint that is up right now. */
  current(): { undo?: boolean } | undefined;
  show(text: string): void;
  /** Hears every change of the host, in the same step as the change (as the store's subscribers do). Answers how to stop. */
  subscribe(heard: () => void): () => void;
}
/**
 * A hint of the sync must never take a "Rückgängig" away: every new hint replaces the one before, and the offer to take a
 * deletion back goes with it. So what the sync has to say waits until that hint has had its time, and what followed it, then
 * comes, one after the other.
 * Whether the place is free is decided one step later, not inside the change that emptied it: "Rückgängig" empties the hint
 * and says "Wiederhergestellt" in the same step, and a hint shown in between was replaced before it was ever drawn (and was
 * gone for good).
 */
export class HintQueue {
  private waiting: string[] = [];
  private off: (() => void) | null = null;
  private host: HintHost;
  constructor(host: HintHost) { this.host = host; }
  say(text: string) {
    if (!this.host.current()?.undo && !this.waiting.length) { this.host.show(text); return; }
    if (!this.waiting.includes(text)) this.waiting.push(text);
    this.off ??= this.host.subscribe(() => { if (!this.host.current()) queueMicrotask(() => this.next()); });
  }
  private next() {
    if (this.host.current() || !this.waiting.length) return;
    const text = this.waiting.shift()!;
    if (!this.waiting.length) { this.off?.(); this.off = null; }
    this.host.show(text);
  }
}
