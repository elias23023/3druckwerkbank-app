/**
 * The weather of the connection, as words: which sign the account button shows, what a failed call says, and how the stand on
 * this device differs from the one in the account; and the decisions of src/lib/cloud.ts that must not be got wrong (`serverWeg`,
 * and when the copy in this browser goes: `fremdeKopie`, `kopieNachSitzung`, `kopieNachAbmelden`). Pure and without imports (test: `node scripts/verbindung-test.mjs`).
 * The state itself lives in src/lib/cloud.ts (`AuthState.reach`, `SyncState`) and src/lib/live.ts.
 */

/** `ok`: the server answers. `weg`: it cannot be reached right now (it is asked again). `ohne`: this page has no account service. */
export type Reach = 'ok' | 'weg' | 'ohne';

// ---- the sign at the account button ----
export type ZeichenArt = 'kein' | 'gespeichert' | 'speichert' | 'getrennt' | 'braucht';
export interface Lage {
  /** the server has been asked once */
  ready: boolean; reach: Reach;
  /** somebody is signed in */
  user: boolean;
  /** an account was signed in here and never signed out by hand (shown while the server is away, and after the session ended) */
  known: boolean;
  /** the account's workshop has no room in this browser: an empty one stands here */
  leer?: boolean;
  /** the example workshop is open: nothing of it goes to the account */
  demo: boolean;
  /** SyncStatus of src/lib/cloud.ts */
  status: string; error?: string;
  /** entries the server refused (live.rejected); 0 when unknown */
  refused?: number;
  /** entries that lie in this browser and not in the account (live.waiting); 0 when unknown */
  waiting?: number;
}
/** `satz`: one sentence for screen readers, the tooltip and the first line of the account sheet. `laut`: worth announcing when it appears. */
export interface Zeichen { art: ZeichenArt; satz: string; laut: boolean }

const REFUSED = 'Noch nicht im Konto gespeichert';
/** A sync error that names entries the server will not take (src/lib/syncBatch.ts builds the sentence), not a lost connection. */
export const istAblehnung = (error: string | undefined): boolean => !!error && error.startsWith(REFUSED);
/** How many entries wait: the list of the live sync if it is there, else read from the sentence („Weitere offene Einträge: 2“). */
export function abgelehnt(error: string | undefined, listed?: number): number {
  if (listed && listed > 0) return listed;
  if (!istAblehnung(error)) return 0;
  const m = /Weitere offene Einträge: (\d+)/.exec(error ?? '');
  return 1 + (m ? Number(m[1]) : 0);
}
/** An error the sync tries again by itself: its sentence ends that way (src/lib/syncBatch.ts `retrySentence`; the older wording of cloud.ts). */
const SELBST = /\s*(Neuer Versuch folgt automatisch|Der nächste Versuch folgt von selbst)\.?\s*$/;
const vonSelbst = (error: string | undefined) => SELBST.test(error ?? '');

/** What waits here while nothing can be sent: counted when the sync knows the number, else said without one. */
const wartet = (n: number | undefined) => (!n ? 'Was du änderst, wartet in diesem Browser.' : n === 1 ? '1 Änderung wartet in diesem Browser.' : `${n} Änderungen warten in diesem Browser.`);

export function zeichen(l: Lage): Zeichen {
  const z = (art: ZeichenArt, satz: string, laut = false): Zeichen => ({ art, satz, laut });
  if (!l.ready || l.reach === 'ohne') return z('kein', '');
  if (!l.user) {
    if (l.reach === 'weg') return l.known ? z('getrennt', l.leer && !l.demo ? 'Deine Werkstatt liegt im Konto und ist gerade nicht erreichbar.' : 'Keine Verbindung zum Konto. Du arbeitest in diesem Browser weiter.', true) : z('kein', 'Der Server ist gerade nicht erreichbar.');
    // the server answers and knows no session, but nobody signed out here: the session ended elsewhere or ran out
    if (l.known) return z('braucht', 'Du bist nicht mehr angemeldet. Melde dich wieder an, dann werden deine Änderungen gespeichert.', true);
    return z('kein', 'Nicht angemeldet.');
  }
  if (l.demo) return z('kein', 'Die Beispiel-Werkstatt wird nicht im Konto gespeichert.');
  if (l.status === 'konflikt') return z('braucht', 'Zwei Stände deiner Werkstatt. Wähle im Konto, welcher gilt.', true);
  if (l.reach === 'weg') return z('getrennt', `Keine Verbindung. ${wartet(l.waiting)}`, true);
  if (l.status === 'fehler') {
    const n = abgelehnt(l.error, l.refused);
    if (n > 0) return z('braucht', n === 1 ? '1 Eintrag ist noch nicht im Konto. Sieh im Konto nach.' : `${n} Einträge sind noch nicht im Konto. Sieh im Konto nach.`, true);
    if (vonSelbst(l.error)) return z('getrennt', `Der Abgleich ist unterbrochen. ${wartet(l.waiting)}`, true);
    return z('braucht', 'Der Abgleich steht. Sieh im Konto nach.', true);
  }
  if (l.status === 'lädt') return z('speichert', 'Lädt deinen Stand …');
  if (l.status === 'speichert') return z('speichert', 'Speichert …');
  if (l.status === 'bereit') return z('gespeichert', 'Alles gespeichert.');
  return z('kein', '');
}

// ---- what a failed call says ----
export interface Fehler { status?: number; kind?: string; message?: string; /** the password was right, a code is still missing (server/zugang.js) */ ticket?: unknown }
/** What the browser says when no answer came at all (Chromium, Firefox, Safari). Never shown. */
const ROH = /^(Failed to fetch|NetworkError|Load failed|The network connection was lost|fetch failed)/i;
export const NETZ = 'Keine Verbindung zum Server.';
/**
 * One German sentence (or two) for a call that failed, for a form: what happened and what to do. The server's own sentences
 * (wrong password, too many tries) stay as they are; only what no server wrote is put into words here.
 */
export function fehlerSatz(e: Fehler | null | undefined): string {
  const status = e?.status; const kind = e?.kind ?? ''; const text = (e?.message ?? '').trim();
  if (kind === 'netz' || (status === undefined && (!text || text === NETZ || ROH.test(text)))) return `${NETZ} Prüfe das Netz und versuche es noch einmal.`;
  if (kind === 'no_api') return (status ?? 0) >= 500 ? 'Der Server antwortet gerade nicht. Versuche es in einer Minute noch einmal.' : 'Der Konto-Dienst dieser Seite antwortet nicht. Lade die Seite neu und versuche es noch einmal.';
  if (status === 503 && kind === 'db') return 'Der Server ist gerade nicht bereit. Versuche es in einer Minute noch einmal.';
  if (kind === 'speicher') return text;
  if (!text || ROH.test(text) || /^Fehler \d+$/.test(text)) return (status ?? 0) >= 500 ? 'Der Server hat einen Fehler gemeldet. Versuche es später noch einmal.' : 'Das hat nicht geklappt. Versuche es noch einmal.';
  return /[.!?…]$/.test(text) ? text : `${text}.`;
}
/**
 * A question to /health failed: is the server only away for now (true: it is asked again, and nobody is signed out by it), or
 * has this page no account service at all (false: final for this page load)? No answer, a 5xx and an answer that is not the
 * server's count as away. `configured`: the server has already answered as set up in this page load. Then a page that some
 * machine in front of it sends instead (a 403/404/429 of the CDN, the static host while a build is swapped in) cannot turn it
 * into "no service": that dropped the signed-in account without a word and stopped the sync until the next reload.
 */
export function serverWeg(e: Fehler | null | undefined, configured: boolean): boolean {
  if (!e || e.kind === 'netz' || e.status === undefined) return true;
  if (e.kind === 'not_configured') return false;
  return e.status >= 500 || configured;
}
/**
 * Private site: does what lies in this browser belong to another account than the one that just signed in? `bekannt`: the
 * account remembered here (it stays when a session ends, only „Abmelden“ removes it); `kopie`: the record of the sync, which
 * names the account whose workshop the copy is. One of the two naming somebody else is enough; nothing remembered is nobody else's.
 */
export function fremdeKopie(angemeldet: number, bekannt: { id?: unknown } | null | undefined, kopie: { userId?: unknown } | null | undefined): boolean {
  const anders = (x: unknown) => typeof x === 'number' && x !== angemeldet;
  return anders(bekannt?.id) || anders(kopie?.userId);
}
/**
 * A session ended here and nobody pressed „Abmelden“ in this tab: does the copy of the workshop stay in this browser, and with
 * which word does the gate greet (`tor`; missing: there is no gate, the page stays as it is)? `war`: somebody was signed in in
 * this tab. `bekannt`: the account is still remembered; it is not after „Abmelden“ in another tab, and then nothing may stay.
 * `behalten`: KEEP_AFTER_ENDED in src/lib/cloud.ts.
 */
export function kopieNachSitzung(o: { privat: boolean; war: boolean; bekannt: boolean; behalten: boolean }): { bleibt: boolean; tor?: 'sitzung' | 'abgemeldet' } {
  if (!o.privat || !o.war) return { bleibt: true };
  return { bleibt: o.behalten && o.bekannt, tor: o.bekannt ? 'sitzung' : 'abgemeldet' };
}
/** „Abmelden“ or „Konto löschen“ by hand: on the private site everything goes, elsewhere only the copy of somebody else's workshop. */
export const kopieNachAbmelden = (privat: boolean, fremd: boolean): 'alles' | 'fremde' | 'nichts' => (privat ? 'alles' : fremd ? 'fremde' : 'nichts');
/**
 * The line of the sync in the account sheet when something is wrong. `reach` 'weg' wins: then the reason is the connection,
 * whatever the last call said. No „Fehler:“ before it; the mark beside the line carries that.
 */
export function abgleichSatz(o: { status: string; error?: string; reach: Reach; refused?: number }): string {
  if (o.status === 'konflikt') return 'Auf diesem Gerät und im Konto liegen zwei verschiedene Stände.';
  if (o.reach === 'weg') return 'Keine Verbindung. Deine Änderungen bleiben in diesem Browser und werden gesendet, sobald es wieder geht.';
  if (o.status !== 'fehler') return '';
  const n = abgelehnt(o.error, o.refused);
  if (n > 0) {
    const was = (o.error ?? '').startsWith(REFUSED) ? (o.error ?? '').slice(REFUSED.length).replace(/^\s*[·:]\s*/, '') : '';
    return `${n === 1 ? '1 Eintrag ist' : `${n} Einträge sind`} noch nicht im Konto${was ? `: ${was}` : '.'} ${n === 1 ? 'Er liegt' : 'Sie liegen'} nur in diesem Browser.`;
  }
  const kern = (o.error ?? '').replace(SELBST, '').trim();
  const satz = !kern || ROH.test(kern) ? NETZ : /[.!?…]$/.test(kern) ? kern : `${kern}.`;
  if (!vonSelbst(o.error)) return satz;
  return `${satz}${/bleiben in diesem Browser/.test(satz) ? '' : ' Deine Änderungen bleiben in diesem Browser.'} Der nächste Versuch folgt von selbst.`;
}

// ---- two stands of one workshop: what each side holds and how they differ ----
/** Entries as a flat list: „liste/kennung“ -> entry (the same keys as src/lib/live.ts; settings are no entries of the workshop). */
export type Eintraege = Record<string, unknown>;
const LISTEN: [string, string, string][] = [
  ['projects', 'Projekt', 'Projekte'], ['devices', 'Gerät', 'Geräte'], ['spools', 'Rolle', 'Rollen'], ['prints', 'Druck', 'Drucke'],
  ['tasks', 'Aufgabe', 'Aufgaben'], ['appointments', 'Termin', 'Termine'], ['shopping', 'Einkauf', 'Einkäufe'], ['reports', 'Bericht', 'Berichte'], ['energy', 'Energiewert', 'Energiewerte'],
];
/** A stored state as flat entries. Lists that are missing or no lists count as empty. */
export function eintraege(state: Record<string, unknown> | null | undefined): Eintraege {
  const out: Eintraege = {};
  for (const [coll] of LISTEN) { const list = state?.[coll]; if (Array.isArray(list)) for (const it of list) { const id = (it as { id?: unknown } | null)?.id; if (typeof id === 'string' && id) out[`${coll}/${id}`] = it; } }
  return out;
}
const collOf = (key: string) => key.slice(0, key.indexOf('/'));
/** What an entry is called on the screen: its name, title or label; a spool without a label by brand, material and colour. */
export function nameVon(key: string, value: unknown): string {
  const v = (value ?? {}) as Record<string, unknown>;
  const s = (x: unknown) => (typeof x === 'string' ? x.trim() : '');
  const own = s(v.name) || s(v.title) || s(v.label) || (collOf(key) === 'spools' ? [s(v.brand), s(v.material), s(v.colorName)].filter(Boolean).join(' ') : '');
  if (own) return own.length > 40 ? `${own.slice(0, 39)}…` : own;
  return LISTEN.find(([c]) => c === collOf(key))?.[1] ?? 'Eintrag';
}
/** „2 Projekte · 1 Rolle“: only the kinds that are there, in the order of the app; nothing at all: „keine Einträge“. `imSatz`: „2 Projekte und 1 Rolle“. */
export function zahlenSatz(keys: string[], imSatz = false): string {
  const parts: string[] = [];
  for (const [coll, one, many] of LISTEN) { const n = keys.filter((k) => collOf(k) === coll).length; if (n) parts.push(`${n} ${n === 1 ? one : many}`); }
  if (!parts.length) return 'keine Einträge';
  return imSatz ? (parts.length > 1 ? `${parts.slice(0, -1).join(', ')} und ${parts[parts.length - 1]}` : parts[0]) : parts.join(' · ');
}
/** Deleted projects wait in the bin and are no entries the user counts. */
const zaehlt = (key: string, value: unknown) => !key.startsWith('settings/') && !(collOf(key) === 'projects' && !!(value as { deletedAt?: unknown } | null)?.deletedAt);
/** The youngest change of a project (the only entries that carry the date of their last change). */
function juengste(e: Eintraege): string | undefined {
  let best: string | undefined;
  for (const [k, v] of Object.entries(e)) { if (collOf(k) !== 'projects' || !zaehlt(k, v)) continue; const d = (v as { updatedAt?: unknown } | null)?.updatedAt; if (typeof d === 'string' && Number.isFinite(Date.parse(d)) && (!best || Date.parse(d) > Date.parse(best))) best = d; }
  return best;
}
export interface Seite { keys: string[]; zahlen: string; geaendert?: string }
export interface Vergleich {
  hier: Seite; konto: Seite;
  /** entries only this device has / only the account has: keys, their kinds as a sentence, up to three names */
  nurHier: { keys: string[]; zahlen: string; namen: string[] }; nurKonto: { keys: string[]; zahlen: string; namen: string[] };
  /** on both sides, but not the same / the same */
  verschieden: number; gleich: number;
}
export function vergleich(hier: Eintraege, konto: Eintraege): Vergleich {
  const h = Object.keys(hier).filter((k) => zaehlt(k, hier[k])); const c = Object.keys(konto).filter((k) => zaehlt(k, konto[k]));
  const inC = new Set(c); const inH = new Set(h);
  const nurH = h.filter((k) => !inC.has(k)); const nurC = c.filter((k) => !inH.has(k));
  let verschieden = 0, gleich = 0;
  for (const k of h) if (inC.has(k)) { if (JSON.stringify(hier[k]) === JSON.stringify(konto[k])) gleich += 1; else verschieden += 1; }
  const teil = (keys: string[], von: Eintraege) => ({ keys, zahlen: zahlenSatz(keys), namen: keys.slice(0, 3).map((k) => nameVon(k, von[k])) });
  return {
    hier: { keys: h, zahlen: zahlenSatz(h), geaendert: juengste(hier) }, konto: { keys: c, zahlen: zahlenSatz(c), geaendert: juengste(konto) },
    nurHier: teil(nurH, hier), nurKonto: teil(nurC, konto), verschieden, gleich,
  };
}
/** „PLA Grün, Drucker oben und 2 weitere“ */
export function namenSatz(t: { keys: string[]; namen: string[] }): string {
  const rest = t.keys.length - t.namen.length;
  const list = t.namen.map((n) => `„${n}“`).join(', ');
  return rest > 0 ? `${list} und ${rest === 1 ? '1 weiterer' : `${rest} weitere`}` : list;
}
/** In whole sentences: how the two stands differ. Empty when they hold the same entries. */
export function unterschiedSatz(v: Vergleich): string {
  const s: string[] = [];
  if (v.nurHier.keys.length) s.push(`Nur auf diesem Gerät: ${zahlenSatz(v.nurHier.keys, true)} (${namenSatz(v.nurHier)}).`);
  if (v.nurKonto.keys.length) s.push(`Nur im Konto: ${zahlenSatz(v.nurKonto.keys, true)} (${namenSatz(v.nurKonto)}).`);
  if (v.verschieden) s.push(v.verschieden === 1 ? '1 Eintrag gibt es auf beiden Seiten, aber verschieden.' : `${v.verschieden} Einträge gibt es auf beiden Seiten, aber verschieden.`);
  if (v.gleich) s.push(v.gleich === 1 ? '1 Eintrag ist gleich.' : `${v.gleich} Einträge sind gleich.`);
  return s.join(' ');
}
/**
 * What the choice costs, said before it is made. `behalten` 'hier': the stand of this device replaces the account's;
 * 'konto': the account's replaces this device's. The losing side is kept as the backup copy on this device either way.
 */
export function folgeSatz(v: Vergleich, behalten: 'hier' | 'konto'): string {
  const geht = behalten === 'hier' ? v.nurKonto : v.nurHier; const wo = behalten === 'hier' ? 'Im Konto' : 'Auf diesem Gerät';
  const teile: string[] = [];
  if (geht.keys.length) teile.push(`${zahlenSatz(geht.keys, true)} entfernt (${namenSatz(geht)})`);
  if (v.verschieden) teile.push(`${v.verschieden === 1 ? '1 Eintrag' : `${v.verschieden} Einträge`} überschrieben`);
  if (!teile.length) return `${wo} geht kein Eintrag verloren.`;
  // one verb for both parts: „werden 1 Gerät und 1 Rolle entfernt (…) und 2 Einträge überschrieben“
  return `${wo} ${geht.keys.length + v.verschieden === 1 ? 'wird' : 'werden'} ${teile.join(' und ')}${behalten === 'hier' ? ', auch auf deinen anderen Geräten' : ''}.`;
}
