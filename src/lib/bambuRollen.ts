/**
 * Rollen aus dem AMS ins Material übernehmen und aktuell halten (reine Rechnung, ohne Store und ohne React, damit sie sich ohne
 * Browser prüfen lässt: scripts/rollen-test.mjs). Eine Rolle mit Marke (Bambus eigene) trägt eine Kennung (`uid`, vom Server aus der
 * Marke gebildet, nie die Marke selbst): Daran wird sie wiedererkannt, egal in welchem Fach sie steckt, und ihr gemessener Rest
 * übernommen. Rollen ohne Marke werden nur nach Material und Farbe einer vorhandenen Rolle zugeordnet; ihr Rest ist unbekannt und wird nicht erfunden.
 */
import type { Spool } from '../types';
import type { BambuDevice, BambuFilament, BambuTray } from './bambu';

/** Name eines Fachs: „A1“ = erstes AMS, erstes Fach; ein AMS HT (Kennung ab 128) „HT-A“; außen „Außen“. */
export const trayName = (unit: number, slot: number) => (slot >= 254 ? 'Außen' : unit >= 128 ? `HT-${String.fromCharCode(65 + Math.min(unit - 128, 25))}` : `${String.fromCharCode(65 + Math.min(unit, 25))}${slot + 1}`);
/** Name einer AMS-Einheit: „AMS A“, ein AMS HT „AMS HT A“. */
export const amsName = (unit: number) => (unit >= 128 ? `AMS HT ${String.fromCharCode(65 + Math.min(unit - 128, 25))}` : `AMS ${String.fromCharCode(65 + Math.min(unit, 25))}`);
/** Wo ein Fach ist (`Spool.tray`): „AMS A1“, „AMS HT A“, „Rollenhalter außen“. Der Lagerort des Nutzers bleibt davon unberührt. */
export const trayOrt = (unit: number, slot: number) => (slot >= 254 ? 'Rollenhalter außen' : unit >= 128 ? amsName(unit) : `AMS ${trayName(unit, slot)}`);

/** Ein einfacher Farbname zu einer Farbe (für den Namen einer neuen Rolle; die genaue Farbe steht im Farbfeld). */
export function farbname(hex?: string): string {
  const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex ?? ''); if (!m) return '';
  const [r, g, b] = m.slice(1).map((x) => parseInt(x, 16) / 255); const max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2, d = max - min;
  if (d < 0.08) return l > 0.9 ? 'Weiß' : l < 0.14 ? 'Schwarz' : l > 0.6 ? 'Hellgrau' : 'Grau';
  const s = d / (1 - Math.abs(2 * l - 1)); let h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4; h = (h * 60 + 360) % 360;
  if (s < 0.22) return l > 0.6 ? 'Hellgrau' : 'Grau';
  if (h < 45 && l < 0.34) return 'Braun';
  const name = h < 15 || h >= 340 ? 'Rot' : h < 45 ? 'Orange' : h < 68 ? 'Gelb' : h < 160 ? 'Grün' : h < 195 ? 'Türkis' : h < 255 ? 'Blau' : h < 290 ? 'Violett' : 'Pink';
  return l < 0.22 ? `Dunkel${name.toLowerCase()}` : l > 0.78 ? `Hell${name.toLowerCase()}` : name;
}

/**
 * Bambus eigene Farbnamen zu ihren Farbcodes (`tray_id_name` am Fach, `trayIdName` in der Bibliothek), so wie Bambu Handy sie zeigt.
 * Bambu liefert den Namen nicht mit; hier stehen nur Codes, deren Name am Konto des Nutzers gesehen wurde (1.12.2026). Fehlt ein Code,
 * gilt der einfache Farbname aus dem Farbwert. Neue Codes einfach ergänzen.
 */
const FARBEN: Record<string, string> = {
  'A00-R0': 'Rot', 'A00-B3': 'Kobaltblau', 'A00-G2': 'Mistelzweig-Grün', 'A00-D0': 'Grau', 'A01-B3': 'Marineblau', 'A01-D0': 'Nardo-Grau', 'A01-D3': 'Aschgrau', 'A16-W0': 'Weiße Eiche', 'A50-K0': 'Schwarz',
  'G00-N00': 'Rosewood', 'G00-K00': 'Schwarz', 'G00-W00': 'Weiß', 'G00-B00': 'Blau', 'G02-Y0': 'Gelb', 'U02-K0': 'Schwarz', 'S05-C0': 'Natur',
};
/** Der Farbname einer Rolle: Bambus Name zum Farbcode, sonst ein einfacher Name aus dem Farbwert. */
export const farbeVon = (code: string | undefined, hex: string | undefined) => (code && FARBEN[code.toUpperCase()]) || farbname(hex);
/** Ein Name, den eine frühere Fassung selbst vergeben hat („PETG Basic · AMS A1“): Er darf beim Zuordnen durch den richtigen ersetzt werden. */
const ALTER_NAME = / · (AMS |Rollenhalter außen)/;
const nummeriert = (basis: string, andere: Spool[]) => { const n = andere.filter((s) => s.label === basis || s.label.startsWith(`${basis} #`)).length; return n ? `${basis} #${n + 1}` : basis; };

export interface RollenAbgleich { /** neue und geänderte Rollen, vollständig */ rollen: Spool[]; neu: number; geaendert: number; /** neu angelegte Rollen, deren Rest niemand genannt hat: Sie stehen mit 0 g da, bis jemand sie wiegt */ ohneRest: number }
const gleich = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
/** Der Rest einer Rolle in Gramm, wenn der Drucker ihn kennt. */
export const trayRest = (t: BambuTray) => (t.remain !== undefined && t.grams ? Math.round((t.grams * t.remain) / 100) : undefined);
/**
 * (Runde 3) A spool put away as used up (`emptiedAt`) and the sync: a spool made by hand that is used up is never taken for a new
 * roll of the same material and colour (the new roll would hide behind "Aufgebraucht"); the new roll is made. A used-up spool that
 * is known by its mark stays known (it is not made a second time) and stays put away, also in the library's list; only when it
 * sits in a printer again with filament on it (a tray, or the library's `inPrinter`) does it stand in the stock again.
 */
const wiederDa = (sp: Spool, rest: number | undefined) => !!sp.emptiedAt && rest !== undefined && rest >= 1;

/**
 * Was am Material zu ändern ist, damit es zu den Rollen in den Druckern passt.
 * `anlegen`: 'alle' legt jede unbekannte Rolle an (der Knopf), 'marke' nur Rollen mit Marke (der laufende Abgleich: eine Rolle ohne
 * Marke ist nicht wiederzuerkennen und würde bei jeder Änderung am Fach doppelt entstehen), 'keine' ändert nur Bekanntes.
 * Der gemessene Rest ersetzt den im Material erst ab einem Prozentschritt Unterschied, damit ein genauer von Hand gebuchter Wert
 * nicht bei jedem Abgleich auf die Zehnerstufe des Druckers springt. Eine Rolle, die in keinem Fach mehr steckt, verliert ihr Fach
 * (`tray`; sonst stünden zwei Rollen im selben): Dann gilt wieder ihr Lagerort.
 * `imDruck`: Rollen, von denen ein laufender Druck der Werkstatt nimmt. Ihr Rest bleibt, bis sein Ergebnis gebucht ist: Was der
 * Drucker mitten im Druck meldet, enthält schon einen Teil davon, und die Buchung zöge ihn ein zweites Mal ab.
 * Was der Drucker nicht nennt, wird nicht erfunden: Eine neue Rolle ohne gemeldeten Rest steht mit 0 g da (`ohneRest` zählt sie).
 */
export function rollenAbgleich(devices: BambuDevice[], spools: Spool[], opt: { anlegen: 'alle' | 'marke' | 'keine'; newId: () => string; imDruck?: ReadonlySet<string> }): RollenAbgleich {
  const out = new Map<string, Spool>(); let neu = 0, ohneRest = 0; const cur = (id: string) => out.get(id) ?? spools.find((s) => s.id === id);
  const vergeben = new Set<string>();
  // A printer that does not say what is in its AMS this time (it is off, or its report came without it) still has the trays its
  // spools name: its own spools keep their tray. And while any printer is silent, the names already given stay in the places,
  // also where the silent one has no spool in the material (its AMS is empty): else they went and came back with its power.
  const sagt = (d: BambuDevice) => !!d.live?.ams, seine = (d: BambuDevice, tray: string) => !!d.name && tray.endsWith(` · ${d.name}`);
  const mehrere = devices.filter((d) => d.live?.ams?.length || d.live?.ext).length > 1
    || (devices.length > 1 && devices.some((d) => !sagt(d)) && spools.some((s) => !!s.tray && devices.some((d) => seine(d, s.tray!))));
  for (const d of devices) {
    const l = d.live; if (!l) continue;
    const trays = [...(l.ams ?? []).flatMap((u) => u.trays.map((t) => ({ t, unit: u.id }))), ...(l.ext ? [{ t: l.ext, unit: 0 }] : [])];
    for (const { t, unit } of trays) {
      if (t.empty || !t.type) continue;
      const ort = trayOrt(unit, t.slot) + (mehrere && d.name ? ` · ${d.name}` : ''); const gewicht = t.grams ?? 1000; const rest = trayRest(t);
      const alle = [...spools.filter((s) => !out.has(s.id)), ...out.values()];
      const sp = (t.uid ? alle.find((s) => s.bambuUid === t.uid) : undefined) ?? alle.find((s) => !s.bambuUid && !s.emptiedAt && !vergeben.has(s.id) && gleich(s.material, t.type!) && (!t.color || gleich(s.colorHex, t.color)));
      if (sp) {
        vergeben.add(sp.id);
        const next: Spool = { ...sp, tray: ort, ...(t.uid && !sp.bambuUid ? { bambuUid: t.uid } : {}), ...(t.uid && rest !== undefined && !opt.imDruck?.has(sp.id) && Math.abs(rest - sp.remainingGrams) >= Math.max(1, gewicht / 100) ? { remainingGrams: Math.min(rest, Math.max(sp.initialGrams, rest)) } : {}) };
        if (wiederDa(sp, rest)) delete next.emptiedAt;
        if (next.tray !== sp.tray || next.bambuUid !== sp.bambuUid || next.remainingGrams !== sp.remainingGrams || next.emptiedAt !== sp.emptiedAt) out.set(sp.id, next);
      } else if (opt.anlegen === 'alle' || (opt.anlegen === 'marke' && t.uid)) {
        const farbe = farbeVon(t.code, t.color); const idNeu = t.uid ? `s-b${t.uid}` : opt.newId(); if (cur(idNeu)) continue;
        out.set(idNeu, { id: idNeu, label: [t.name ?? t.type, farbe].filter(Boolean).join(' '), material: t.type, brand: t.tag ? 'Bambu Lab' : '', colorName: farbe, colorHex: t.color ?? '#cccccc', initialGrams: gewicht, remainingGrams: rest ?? 0, reservedGrams: 0, location: '', tray: ort, ...(t.tempMin && t.tempMax ? { profile: `${t.tempMin}–${t.tempMax} °C` } : {}), ...(t.uid ? { bambuUid: t.uid } : {}) });
        vergeben.add(idNeu); neu += 1; if (rest === undefined) ohneRest += 1;
      }
    }
  }
  // Spools that sit in no tray any more (also one without a tag: every tray of that printer was reported). Only where the printer
  // the place names said what is in its AMS this time. A place without a printer's name goes as soon as a printer says its AMS
  // (a second printer that is off and carries no tray holds nothing back); only while several printers carry trays does it wait
  // until none is off.
  const frei = (tray: string) => { const wem = devices.filter((d) => seine(d, tray)); return wem.length ? wem.every(sagt) : devices.some(sagt) && (!mehrere || devices.every((d) => !!d.live)); };
  for (const s of spools) if (s.tray && !vergeben.has(s.id) && !out.has(s.id) && frei(s.tray)) { const { tray, ...rest } = s; void tray; out.set(s.id, rest); }
  return { rollen: [...out.values()], neu, geaendert: out.size - neu, ohneRest };
}

/**
 * Dasselbe für die Filament-Bibliothek des Bambu-Kontos (die Liste aus Bambu Handy): jede Rolle der Bibliothek wird im Material
 * wiedergefunden (an ihrer Kennung: Marke oder Nummer in der Bibliothek) oder, mit `anlegen`, angelegt. Rest und Gesamtgewicht kommen
 * in Gramm aus der Cloud. Eine von Hand angelegte Rolle gleichen Materials und gleicher Farbe wird übernommen statt verdoppelt.
 * Aufgebrauchte Rollen der Bibliothek werden nicht neu angelegt. Gleiche Namen bekommen eine Nummer („PETG Basic Schwarz #2“).
 * `imDruck` und ein fehlender Rest wie bei `rollenAbgleich`.
 */
export function bibliothekAbgleich(lib: BambuFilament[], drucker: string[], spools: Spool[], opt: { anlegen: boolean; imDruck?: ReadonlySet<string> }): RollenAbgleich {
  const out = new Map<string, Spool>(); let neu = 0, ohneRest = 0; const vergeben = new Set<string>();
  const mehrere = new Set(lib.filter((f) => f.inPrinter && f.dev !== undefined).map((f) => f.dev)).size > 1;
  const alle = () => [...spools.filter((s) => !out.has(s.id)), ...out.values()];
  // the spools in a printer first: they find the spool made by hand in the same tray before another of the same colour takes it
  for (const f of [...lib.filter((x) => x.inPrinter), ...lib.filter((x) => !x.inPrinter)]) {
    if (!f.type || !f.id) continue; const key = f.uid ?? `lib${f.id}`; const gewicht = f.gewicht ?? 1000;
    const ort = !f.inPrinter ? undefined : f.ams !== undefined && f.slot !== undefined ? trayOrt(f.ams, f.slot) + (mehrere && f.dev !== undefined && drucker[f.dev] ? ` · ${drucker[f.dev]}` : '') : 'im Drucker';
    const farbe = farbeVon(f.code, f.color); const basis = [f.name ?? f.type, farbe].filter(Boolean).join(' ');
    // known by its mark; else a spool made by hand: first the one that sits in the same tray, then one of the same material and colour
    const frei = (s: Spool) => !s.bambuUid && !s.emptiedAt && !vergeben.has(s.id) && gleich(s.material, f.type!);
    const sp = alle().find((s) => s.bambuUid === key) ?? (ort ? alle().find((s) => frei(s) && (s.tray === ort || (!s.tray && s.location.trim() === ort) || s.tray?.startsWith(`${trayOrt(f.ams ?? 0, f.slot ?? 0)} ·`) || s.tray === trayOrt(f.ams ?? 0, f.slot ?? 0))) : undefined) ?? alle().find((s) => frei(s) && !!f.color && gleich(s.colorHex, f.color));
    if (sp) {
      vergeben.add(sp.id);
      const next: Spool = { ...sp, bambuUid: sp.bambuUid ?? key,
        ...(!sp.bambuUid && ALTER_NAME.test(sp.label) ? { label: nummeriert(basis, alle().filter((x) => x.id !== sp.id)), colorName: sp.colorName || farbe, ...(f.color ? { colorHex: f.color } : {}), brand: sp.brand || (f.vendor ?? '') } : {}),
        ...(f.rest !== undefined && !opt.imDruck?.has(sp.id) && Math.abs(f.rest - sp.remainingGrams) >= Math.max(1, gewicht / 100) ? { remainingGrams: f.rest, initialGrams: Math.max(sp.initialGrams, f.rest) } : {}) };
      if (ort) next.tray = ort; else delete next.tray;
      if (f.inPrinter && wiederDa(sp, f.leer ? 0 : f.rest)) delete next.emptiedAt;
      if (next.tray !== sp.tray || next.bambuUid !== sp.bambuUid || next.remainingGrams !== sp.remainingGrams || next.label !== sp.label || next.emptiedAt !== sp.emptiedAt) out.set(sp.id, next);
    } else if (opt.anlegen && !f.leer) {
      const idNeu = `s-b${key}`; if (alle().some((s) => s.id === idNeu)) continue;
      out.set(idNeu, { id: idNeu, label: nummeriert(basis, alle()), material: f.type, brand: f.vendor ?? '', colorName: farbe, colorHex: f.color ?? '#cccccc', initialGrams: Math.max(gewicht, f.rest ?? 0), remainingGrams: f.rest ?? 0, reservedGrams: 0, location: '', ...(ort ? { tray: ort } : {}), ...(f.note ? { notes: f.note } : {}), bambuUid: key });
      vergeben.add(idNeu); neu += 1; if (f.rest === undefined) ohneRest += 1;
    }
  }
  return { rollen: [...out.values()], neu, geaendert: out.size - neu, ohneRest };
}
