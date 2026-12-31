/**
 * What both sides last agreed on, written the moment an entry is changed: before the sync sends it 0.7 s later (an app the phone
 * kills in between had no base, and its whole spool won over the bookings of the other device), and while no sync runs at all: the
 * app opened without network (the sync, a late part, is not even loaded then), the session ended, the workshop is still loading.
 * Without a base, an entry changed here and in the account is laid together as a whole at the next start: this browser's copy
 * replaces what others did to other fields of it. (`saveMeta` in src/lib/live.ts writes the record anew after each round.)
 * So the first change of an entry since the last agreement puts the entry as it was into the record of the sync
 * (`Meta.bases`, key 3druckwerkbank:live). "As it was" is only taken when its checksum is the one the record holds for the
 * entry: that is the agreed state, and after a reload only the first change can match.
 * Pure but for the one flag the sync sets: no store, no storage in here (the wiring: src/lib/abgleichBasisWacht.ts, started
 * in src/main.tsx; test: scripts/abgleich-test.mjs).
 */
export interface BaseRecord { userId?: number; wid?: number; hashes?: Record<string, string>; bases?: Record<string, string>; [k: string]: unknown }
type Lists = Record<string, unknown>;
/** Per entry and in all, as in src/lib/live.ts: a project with embedded photos would fill the browser's storage a second time. */
export const BASE_ONE = 150_000, BASE_ALL = 600_000;

/** The entries of `prev` that are another object in `next` or gone from it, as "list/id" and the text they had. Lists that are the same object are skipped. */
export function changedEntries(prev: Lists, next: Lists, colls: readonly string[]): [string, string][] {
  const out: [string, string][] = [];
  for (const coll of colls) {
    const a = prev[coll], b = next[coll]; if (a === b || !Array.isArray(a)) continue;
    const now = new Map<unknown, unknown>(); for (const x of Array.isArray(b) ? b : []) now.set((x as { id?: unknown } | null)?.id, x);
    for (const x of a) { const id = (x as { id?: unknown } | null)?.id; if (typeof id !== 'string' || now.get(id) === x) continue; out.push([`${coll}/${id}`, JSON.stringify(x)]); }
  }
  return out;
}

/**
 * The record with the bases of these entries added. `null`: nothing to add (the entry has a base already, it was not in the
 * agreed state before this change, or it is too big).
 */
export function withBases(meta: BaseRecord, changed: [string, string][], hash: (text: string) => string): BaseRecord | null {
  const hashes = meta.hashes ?? {}; let bases = meta.bases; let size = 0;
  for (const t of Object.values(bases ?? {})) size += t.length;
  let added = false;
  for (const [key, text] of changed) {
    if ((bases && Object.hasOwn(bases, key)) || !Object.hasOwn(hashes, key) || text.length > BASE_ONE || size + text.length > BASE_ALL) continue;
    if (hash(text) !== hashes[key]) continue;
    bases = { ...bases, [key]: text }; size += text.length; added = true;
  }
  return added ? { ...meta, bases } : null;
}

/**
 * Writes the record of the sync. `text(bases)` gives it with or without the bases. Full storage: the record must not stay
 * behind the store (the store was written and holds what others changed; with old checksums the next start counted all of
 * that as changes of this browser), so once more without the bases, which are the big part: an entry that waits is then laid
 * together as a whole after a reload, and that is said. If that does not fit either, the old record stays. It is never removed
 * here: the copy in this browser holds unsent changes, and without a record the next start of a shared workshop puts the
 * account's state in its place. Answers what stands now: 'ganz', 'ohne' (without bases) or 'alt' (the record from before).
 */
export function keepRecord(write: (text: string) => void, text: (bases?: Record<string, string>) => string, bases?: Record<string, string>): 'ganz' | 'ohne' | 'alt' {
  try { write(text(bases)); return 'ganz'; } catch { /* full */ }
  if (!bases) return 'alt';
  try { write(text()); return 'ohne'; } catch { return 'alt'; }
}

// The sync is putting foreign data into the store right now: nothing is recorded.
let off = false;
export const basesOff = (on: boolean) => { off = on; };
/** The sync is putting what it loaded into the store: no change of this window. */
export const loading = () => off;

export interface BaseHost {
  /** Hears every change of the store with the state before it. */
  subscribe: (heard: (next: Lists, prev: Lists) => void) => void;
  colls: readonly string[];
  read: () => string | null; write: (text: string) => void;
  hash: (text: string) => string;
  /** Nothing may be recorded right now (the example workshop, the store itself could not be written). */
  skip: () => boolean;
}
/** Starts the watch. The record is parsed only when its text changed (it can be large while bases wait). */
export function watchBases(h: BaseHost) {
  let raw: string | null = null, meta: BaseRecord | null = null;
  h.subscribe((next, prev) => {
    if (off || h.skip()) return;
    if (h.colls.every((k) => next[k] === prev[k])) return;
    const changed = changedEntries(prev, next, h.colls); if (!changed.length) return;
    try {
      const text = h.read(); if (!text) return;
      if (text !== raw) { raw = text; meta = JSON.parse(text) as BaseRecord | null; }
      if (!meta || typeof meta !== 'object' || !meta.userId || !meta.wid) return;
      const fit = withBases(meta, changed, h.hash); if (!fit) return;
      const out = JSON.stringify(fit); h.write(out); raw = out; meta = fit;
    } catch { /* unreadable record or full storage: the entry is then merged as a whole, and that is said */ }
  });
}
