/**
 * The workshop in the browser's storage (pure but for the host handed in: no store, no React; scripts/speicher-test.mjs).
 *
 * Until 12/2026 EVERY change of the store wrote the whole workshop as one text, also a hint, a sheet that opens and each letter
 * of a draft. For the example (47 kB) nobody notices; after three years (1.5 MB) the start alone wrote 7.5 MB in five goes, and
 * on a phone each letter cost a tenth of a second. Now:
 *   - nothing is written while nothing that is stored has changed (the lists of the store are immutable: the same object is the same content),
 *   - a small workshop (under KLEIN) is written at once, as ever; a large one at most every WARTE_MIN to WARTE_MAX ms, the
 *     longer a write takes the rarer (about a tenth of the time at most). The last state always follows.
 *   - what still waits is written when the page is hidden or left (`flush`), and before the live sync writes down what is agreed
 *     (src/lib/live.ts `saveMeta`: the record must never be newer than the workshop).
 *   - two windows without an account share this one text. What another window wrote is never replaced by an older state that waited
 *     here: it is read first, and what was changed here goes over it entry by entry (`drueber`), then that is written.
 *   - a write that failed (storage full) is tried again: with the next change of the store, on leaving, and when the sync made room.
 *   - a workshop somebody took out of the storage meanwhile (sign-out on the private site, "Bereich zurücksetzen") does not come
 *     back through a write that waited: only a change made AFTER the removal writes again, as ever.
 *   - the workshop and the record of the sync beside it (`beleg`: which workshop of which account, up to which revision, what was
 *     agreed) are ONE thing in two keys: they are read in the same moment, and a window that puts its workshop over the one of
 *     another window puts its own record beside it. A workshop beside the record of another window says "all of this was changed
 *     here" about everything it is behind in, and the next start would send yesterday's state over what the phone did.
 */
export const KLEIN = 200_000, WARTE_MIN = 200, WARTE_MAX = 1000;
/** Chromium: 5 MB of characters per site, keys included (measured: 5 242 880). Firefox and Safari name 5 MB as well; what counts in the end is a write that fails. */
export const GRENZE = 5 * 1024 * 1024;
/** From here on the app says it (hint at the bolt, settings): a year of busy use or eight embedded photos still fit. */
export const FAST_VOLL = 0.8;

export interface Traeger {
  get: (k: string) => string | null; set: (k: string, v: string) => void; remove: (k: string) => void;
  /** is the key there? (without copying its value) */ has: (k: string) => boolean;
  later: (fn: () => void, ms: number) => unknown; now: () => number;
  /** a write failed (the storage is full) or worked again */ result: (ok: boolean) => void;
  /** one entry changed here (`mine`) laid together with what another window wrote; null: there is none (src/lib/zusammenfuehren.ts). `coll`: the list it is in; `prints`: what both windows made of each print, so that a print ended in both does not take its grams twice */ eintrag: (base: Obj | null, mine: Obj | null, theirs: Obj | null, coll?: string, prints?: readonly Druckfassung[]) => Obj | null;
  /** once all is laid together: what a spool holds back and whether a printer is busy follow from the prints both windows acted on */ passt?: (coll: 'spools' | 'devices', entry: Obj, prints: readonly Obj[], drucke: readonly Druckfassung[]) => Obj;
  /** another window wrote `text` since this one last read or wrote: read it now (`getItem`, `gelesen`) and answer true, or false where each window writes for itself (with an account the server lays them together) */ fremd: (text: string) => boolean;
  /** the key of the record of the sync that belongs to the workshop; without it there is none (the example) */ beleg?: string;
  /** no sync runs in this window: it follows what the others write, and says so in what it writes itself */ frei?: () => boolean;
}
/**
 * Whose copy a stored workshop is, written in front of it: account, workshop, and whether a window without a running sync wrote it
 * (`frei`). A second lock beside the record: where the two disagree, the record is not believed. And a window whose sync runs
 * must take over what a `frei` one wrote, because nobody else sends it.
 */
export interface Gehoert { u?: number; w?: number; frei?: boolean }
const MARKE = /^\{"gehoert":(\{[^{}]*\}),/;
export const gehoert = (text: string | null): Gehoert | undefined => { const m = text && MARKE.exec(text.slice(0, 200)); if (!m) return undefined; try { return JSON.parse(m[1]) as Gehoert; } catch { return undefined; } };
/** The stored text as a plain local workshop, of no account. */
export const ohneMarke = (text: string): string => text.replace(MARKE, '{');
/**
 * A build from before 31.12.2026 knows no mark. Its tab, left open over the update, goes on writing its whole old workshop here,
 * beside a record this build has kept meanwhile: every change of that evening would read as taken back here. So the record says that
 * a mark belongs beside it (`"marke":1`, at its start), and without one it is not believed (`verdeckt`).
 */
const WILL_MARKE = /^\{"userId":\d+,"wid":\d+,"rev":\d+,"marke":1[,}]/;
/** Account and workshop a record speaks of (both stand at its start, whoever wrote it). */
export const belegt = (text: string | null): Gehoert => { const m = text && /^\{"userId":(\d+),"wid":(\d+)[,}]/.exec(text.slice(0, 80)); return m ? { u: Number(m[1]), w: Number(m[2]) } : {}; };
type Obj = Record<string, unknown>;
export interface Druckfassung { base: unknown; mine: unknown; theirs: unknown; merged: unknown }
type Stand = { state: unknown; version?: number };
const flach = (a: unknown, b: unknown, tief: number): boolean => {
  if (Object.is(a, b)) return true;
  if (tief <= 0 || !a || !b || typeof a !== 'object' || typeof b !== 'object' || Array.isArray(a) || Array.isArray(b)) return false;
  const ka = Object.keys(a), kb = Object.keys(b);
  return ka.length === kb.length && ka.every((k) => flach((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k], tief - 1));
};
/** The same stored content: the same lists (by identity), and the same drafts inside the small `ui` part, which is a new object each time. */
export const gleicherStand = (a: Stand | undefined, b: Stand | undefined): boolean => !!a && !!b && a.version === b.version && flach(a.state, b.state, 2);

const obj = (x: unknown): x is Obj => !!x && typeof x === 'object' && !Array.isArray(x);
/**
 * What was changed here since `base` (`mine`, by identity: the lists of the store are immutable) laid over what another window wrote
 * (`theirs`): each entry of a list, each setting and each draft on its own; the forecast and the like as a whole.
 */
export function drueber(base: Stand, mine: Stand, theirs: Stand, eintrag: Traeger['eintrag'], passt?: Traeger['passt']): Stand {
  const b = base.state as Obj, m = mine.state as Obj, t = theirs.state as Obj; const out: Obj = { ...t }; const drucke: Druckfassung[] = [];
  for (const k of Object.keys(m).sort((x, y) => Number(y === 'prints') - Number(x === 'prints'))) {   // (the prints first: the grams of the spools are reckoned with them)
    const [vb, vm, vt] = [b[k], m[k], t[k]]; if (vm === vb && k !== 'prints') continue;
    if (k === 'ui' && obj(vb) && obj(vm) && obj(vt)) out.ui = { ...vt, drafts: eintrag(vb.drafts as Obj ?? {}, vm.drafts as Obj ?? {}, vt.drafts as Obj ?? {}), recent: vm.recent === vb.recent ? vt.recent : vm.recent };
    else if (k === 'settings' && obj(vb) && obj(vm) && obj(vt)) out[k] = eintrag(vb, vm, vt);
    else if (!Array.isArray(vm) || !Array.isArray(vt)) out[k] = vm;
    else {
      const je = (l: unknown) => new Map((Array.isArray(l) ? l as Obj[] : []).map((x) => [x?.id, x])); const hb = je(vb), hm = je(vm), ht = je(vt); const list: Obj[] = [];
      // my order, then what is new over there; an entry nobody touched here is theirs (or gone, when they deleted it)
      for (const id of new Set([...hm.keys(), ...ht.keys()])) { const x = hm.get(id) ?? null, y = ht.get(id) ?? null, z = hb.get(id) ?? null; const e = x === z ? y : eintrag(z, x, y, k, drucke); if (e) list.push(e); if (k !== 'prints') continue;
        const dort = JSON.stringify(y) !== JSON.stringify(z); if (x !== z || dort) drucke.push({ base: z, mine: x, theirs: dort ? y : z, merged: dort || x !== z ? e : z }); }   // (changed in one window only: the other version is the same object as the base)
      if (vm !== vb) out[k] = list;
    }
  }
  if (passt && drucke.length) for (const k of ['spools', 'devices'] as const) if (Array.isArray(out[k])) out[k] = (out[k] as Obj[]).map((x) => passt(k, x, out.prints as Obj[], drucke));
  return { ...theirs, state: out };
}

export function werkstattSpeicher(t: Traeger) {
  let name = '', wartet: Stand | undefined, geplant = false, war = false;
  let steht: Stand | undefined;      // what the last write put (or tried to put) into the storage
  let basis: Stand | undefined;      // what really stands there, as far as this window knows (a write can fail) ...
  let text = '';                     // ... and its text
  let laenge = 0, dauer = 0, voll = false, zahl = 0, gemischt = false, da = false;
  let beleg: string | null = null;   // the record that belongs to the workshop of THIS window, whatever another one has put into the storage since
  let marke = '', kopie: Gehoert | undefined, verdeckt: Gehoert | undefined;
  const neueMarke = () => { const m = t.beleg ? belegt(beleg) : {}; return m.w ? JSON.stringify({ ...m, ...(t.frei?.() ? { frei: true } : {}) } satisfies Gehoert) : ''; };
  /** Puts the record of this window beside its workshop. Without room it goes: better none than the one of another window. */
  const belegDazu = () => { const k = t.beleg; if (!k || t.get(k) === beleg) return; if (beleg === null) t.remove(k); else try { t.set(k, beleg); } catch { beleg = null; t.remove(k); } };
  const schreibe = () => {
    if (!wartet) return; const dort = t.get(name);
    if (war && dort === null) { wartet = steht = basis = undefined; return; }   // taken out meanwhile: it stays out
    const fremd = dort !== null && dort !== text;
    if (fremd && basis && t.fremd(dort) && !wartet) return;   // (it was read, laid together and written: `gelesen`)
    const v = wartet; wartet = undefined;
    const a = t.now(); steht = v; zahl += 1;
    try { const m = neueMarke(), neu = m ? `{"gehoert":${m},${JSON.stringify(v).slice(1)}` : JSON.stringify(v); laenge = neu.length; t.set(name, neu); text = neu; marke = m; kopie = gehoert(neu); basis = v; voll = false; t.result(true); if (fremd || dort === null) belegDazu(); }
    catch { voll = true; t.result(false); }
    dauer = t.now() - a;
  };
  /** The storage holds the workshop of this window (written again when another one replaced it, or when it says the wrong owner). */
  const meins = () => { if (!wartet && steht && !voll && t.has(name) && (marke !== neueMarke() || t.get(name) !== text)) wartet = steht; schreibe(); };
  return {
    getItem: (k: string): Stand | null => {
      name = k; const neu = t.get(k); da = false; verdeckt = undefined; beleg = t.beleg && neu !== null ? t.get(t.beleg) : null; kopie = gehoert(neu); marke = kopie ? JSON.stringify(kopie) : ''; if (neu === null) return null;
      if (beleg !== null && kopie?.w && (kopie.w !== belegt(beleg).w || kopie.u !== belegt(beleg).u)) beleg = null;   // (the record of another workshop: not believed)
      if (beleg !== null && !kopie && WILL_MARKE.test(beleg)) { verdeckt = belegt(beleg); beleg = null; }
      let v: Stand; try { v = JSON.parse(neu) as Stand; } catch { beleg = null; return null; }   // (a record beside a workshop nobody can read would say "all of it was deleted here")
      const mine = wartet ?? (voll ? steht : undefined); const b = basis;
      laenge = neu.length; text = neu; da = true; basis = steht = v; wartet = undefined;
      gemischt = !!mine && !!b && obj(v?.state); return gemischt ? drueber(b!, mine!, v, t.eintrag, t.passt) : v;
    },
    setItem: (k: string, v: Stand) => {
      name = k; if (gleicherStand(wartet ?? steht, v) && !voll) return;   // (after a failed write the same content is tried again: there may be room now)
      wartet = v; war = t.has(k);
      if (laenge < KLEIN) { schreibe(); return; }
      if (geplant) return; geplant = true;
      t.later(() => { geplant = false; schreibe(); }, voll ? WARTE_MAX : Math.min(WARTE_MAX, Math.max(WARTE_MIN, Math.round(dauer * 10))));
    },
    removeItem: (k: string) => { wartet = steht = basis = undefined; t.remove(k); },
    /** Writes what waits, now. `nochmal`: also the last state again after a write that failed (space was made). */
    flush: (nochmal = false) => { if (nochmal && voll && !wartet && steht) wartet = steht; schreibe(); },
    /** The state as it was read stands in the storage already: the first hint after the start does not write it again. After a read that laid own changes over it, it is written now. */
    gelesen: (v: Stand) => { if (gemischt) { gemischt = false; wartet = v; war = t.has(name); schreibe(); } else if (!wartet && laenge) steht = basis = v; },
    /** The record that belongs to the workshop in this window. A window that follows the others takes the one beside their workshop, as long as that is the one it shows. */
    get beleg() { if (t.beleg && !verdeckt && t.frei?.() && t.get(name) === text) beleg = t.get(t.beleg); return beleg; },
    /** Keeps this record (null: none) and makes sure the workshop it speaks of stands beside it. Throws when there is no room for it; the one from before then stays. */
    setzeBeleg: (neu: string | null) => { if (!t.beleg) return; verdeckt = undefined; if (neu === null) { beleg = null; t.remove(t.beleg); } else { meins(); t.set(t.beleg, neu); beleg = neu; } if (marke !== neueMarke()) meins(); },
    /** Another window has put its workshop into the storage. */
    get verdraengt() { const dort = t.get(name); return dort !== null && dort !== text; },
    /** Whose copy the storage held when it was read last (it says so even when the record is gone or speaks of another workshop). */
    get kopie() { return kopie; },
    /** The workshop that was read is the one of an older build, over the one the record speaks of: whose that was. */
    get verdeckt() { return verdeckt; },
    /** Was there a readable workshop when the storage was read last? */
    get gefunden() { return da; },
    get geschrieben() { return zahl; },
  };
}

// ---- how full it is, and the one right step ----
export interface Belegung { /** characters of all keys of this site */ total: number; /** embedded pictures of the open workshop */ fotos: number; /** share of the limit, 0 to 1 */ anteil: number }
export function belegung(keys: Iterable<[string, number]>, fotos: number): Belegung {
  let total = 0; for (const [k, n] of keys) total += k.length + n;
  return { total, fotos, anteil: Math.min(1, total / GRENZE) };
}
type MitFotos = { id: string; name: string; deletedAt?: string; files?: { dataUrl?: string }[]; island?: { photoDataUrl?: string } };
const bild = (d?: string) => (typeof d === 'string' && d.startsWith('data:') ? d.length : 0);
/** What the embedded photos of each project take, the largest first (a photo stored as a file on the server takes nothing here). */
export function fotosJeProjekt<T extends MitFotos>(projects: readonly T[]): { p: T; zahl: number; bytes: number }[] {
  return projects.map((p) => { const l = [...(p.files ?? []).map((f) => bild(f.dataUrl)), bild(p.island?.photoDataUrl)].filter((n) => n > 0); return { p, zahl: l.length, bytes: l.reduce((a, b) => a + b, 0) }; }).filter((x) => x.zahl > 0).sort((a, b) => b.bytes - a.bytes);
}
export type Schritt = 'anmelden' | 'sichern';
/**
 * The step to offer. Without an account in the own workshop: sign in (the workshop is then safe outside this browser, and embedded
 * photos become files on the server by themselves, `moveNext` in src/lib/live.ts). Otherwise: save a file, then clear out.
 */
export const speicherSchritt = (w: { demo: boolean; angemeldet: boolean; server: boolean }): Schritt => (!w.demo && !w.angemeldet && w.server ? 'anmelden' : 'sichern');
export const SCHRITT_WORT: Record<Schritt, string> = { anmelden: 'Anmelden', sichern: 'Sichern' };
/** Would this backup, read in place of the open workshop, fit into the browser? Without an account it would be gone with the page. `hier`: the key of the open workshop. */
export function einlesenPasst(keys: Iterable<[string, number]>, hier: string, text: string): boolean {
  let other = hier.length; for (const [k, n] of keys) if (k !== hier) other += k.length + n;
  let fest = text.length; try { fest = JSON.stringify(JSON.parse(text)).length; } catch { /* the reader says what is wrong with it */ } return other + fest < GRENZE;
}
/** The words of the hint. `voll`: a write failed, changes live only until the page is closed; `konto`: unless the sync keeps them in the account, then only the copy in this browser is missing. */
export function speicherHinweis(b: Belegung, voll: boolean, s: Schritt, mb: (chars: number) => string, konto = false): { title: string; detail: string; /** without the figures: beside a line that shows them */ warum: string } | null {
  if (!voll && b.anteil < FAST_VOLL) return null;
  if (voll && konto) { const warum = 'Deine Werkstatt liegt im Konto. Nur ohne Verbindung ist sie in diesem Browser nicht vollständig da.'; return { title: 'Kein Platz für die Kopie ohne Netz', detail: warum, warum }; }
  const warum = s === 'anmelden' ? 'Mit Konto liegt deine Werkstatt auch auf dem Server.' : b.fotos > 500_000 ? `Fotos belegen ${mb(b.fotos)}.` : 'Sichere eine Datei und entferne, was du nicht mehr brauchst.';
  return voll ? { title: 'Speicher voll: Neues wird nicht gesichert', detail: `Lass die Seite offen. ${warum}`, warum: `Lass die Seite offen. ${warum}` } : { title: 'Speicher des Browsers fast voll', detail: `${mb(b.total)} von ${mb(GRENZE)} belegt. ${warum}`, warum };
}
