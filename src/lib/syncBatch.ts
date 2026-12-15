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

type Refusal = { text?: string; message: string };
const labels: Record<string, string> = {
  projects: 'Projekt', tasks: 'Aufgabe', spools: 'Rolle', prints: 'Druck', devices: 'Gerät',
  reports: 'Bericht', appointments: 'Termin', energy: 'Energie', shopping: 'Einkauf', settings: 'Einstellungen',
};

/** Pending entries stay in the local store and diff. Only skip the exact version the server already refused. */
export class Refusals {
  private entries = new Map<string, Refusal>();
  clear() { this.entries.clear(); }
  eligible(ops: Op[]) {
    const current = new Map(ops.map(op => [op.key, op]));
    for (const [key, rejection] of this.entries) {
      if (!current.has(key) || current.get(key)?.text !== rejection.text) this.entries.delete(key);
    }
    return ops.filter(op => !this.entries.has(op.key));
  }
  get message() {
    const first = this.entries.values().next().value;
    if (!first) return undefined;
    const more = this.entries.size - 1;
    return 'Noch nicht im Konto gespeichert · ' + first.message + (more ? ` Weitere offene Einträge: ${more}.` : '');
  }

  /** Only a validation error naming this precise operation can be isolated. The server validates before writing. */
  refuse(part: Op[], error: unknown) {
    const e = error as { status?: number; coll?: unknown; id?: unknown; message?: string } | null;
    if (!e || (e.status !== 400 && e.status !== 413) || typeof e.coll !== 'string' || typeof e.id !== 'string' || e.coll.includes('/')) return false;
    const index = part.findIndex(op => op.key === `${e.coll}/${e.id}`);
    if (index < 0) return false;
    const [op] = part.splice(index, 1);
    const value = op.value as Record<string, unknown> | null;
    const name = [value?.name, value?.title, value?.label].find(t => typeof t === 'string' && t.trim());
    const label = labels[e.coll] ?? 'Eintrag';
    const item = typeof name === 'string' ? `${label} „${name.slice(0, 70)}“` : label;
    this.entries.set(op.key, { text: op.text, message: `${item}. ${e.message || 'Bitte die Eingabe prüfen.'}` });
    return true;
  }
}
