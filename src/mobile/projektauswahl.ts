export type Projektwahl = 'alle' | 'favoriten' | 'blockiert';
type Projektzeile = { name?: string; favorite?: boolean; blocked: boolean };

const umlaut: Record<string, string> = { a: 'ä', o: 'ö', u: 'ü' };

// Keep actual umlauts distinct. A typed "tür" should not find "Turm".
function normalize(value: string) {
  return value.toLowerCase().normalize('NFD').replace(/([aou]\u0308)|\p{M}/gu, '$1')
    .normalize('NFC').replace(/ß/g, 'ss');
}

// Both "muller" and "mueller" can find "Müller". Escape all other pattern syntax.
function wordPattern(word: string) {
  return new RegExp(word.replace(/[aou]e?|[\\^$.*+?()[\]{}|]/g, token => {
    const letter = umlaut[token.charAt(0)];
    if (!letter) return '\\' + token;
    return token.length === 2 ? '(?:' + token + '|' + letter + ')' : '[' + token + letter + ']';
  }));
}

/** Stable selection. The store supplies the blocking status and the order. */
export function projektauswahl<P extends Projektzeile>(rows: readonly P[], filter: Projektwahl, query = ''): P[] {
  const words = normalize(query).split(/\s+/).filter(Boolean).map(wordPattern);
  return rows.filter(row => {
    if (filter === 'favoriten' && !row.favorite) return false;
    if (filter === 'blockiert' && !row.blocked) return false;
    if (!words.length) return true;
    const name = normalize(row.name ?? '');
    return words.every(word => word.test(name));
  });
}
