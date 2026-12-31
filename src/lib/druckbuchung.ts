/**
 * What a print does to the spools and the printer, in ONE place (pure: no store, no React, the clock is handed in;
 * scripts/druckbuchung-test.mjs). Planning, starting, changing the spool, booking, correcting and removing a print differ only in
 * what the print was before and what it is after: `buche` compares the two and moves the difference. So no action can forget a
 * reservation, and taking a booking back brings exactly what it took.
 *
 * Two numbers can be a statement instead of a sum: the rest of a spool that was weighed (or told by the printer), and the hours
 * of a printer that were typed in. A statement made AFTER the print contains it, whatever the app said about the print then. So a
 * correction, a removal and a print entered afterwards leave such a number alone (`bleibt` names it, the surface says it).
 */
import type { Device, PrintJob, PrintPart, PrintReason, Spool } from '../types';
import { entnommen, mitTeilen, reserviert, teileVon, verteilt } from './druckteile.ts';
import { gruendeLesen, mitNotiz } from './druckgrund.ts';

const ms = (iso?: string) => { const t = iso ? Date.parse(iso) : NaN; return Number.isFinite(t) ? t : undefined; };
const pos = (n: unknown) => (typeof n === 'number' && Number.isFinite(n) && n > 0 ? n : 0);
const iso = (t: number) => new Date(t).toISOString();
const MIN = 60_000;

/** Did the print take its grams off the spools and give the printer its hours? (A print from outside in the inbox never did.) */
export const abgebucht = (p: PrintJob | undefined): p is PrintJob => !!p && (p.booked === true || (p.status === 'abgebrochen' && !!p.startedAt));
/** the hours it gave its printer, from start to end */
const stunden = (p: PrintJob | undefined) => { if (!abgebucht(p)) return 0; const a = ms(p.startedAt), b = ms(p.finishedAt); return a === undefined || b === undefined ? 0 : Math.max(0, (b - a) / 3_600_000); };
/** When the grams of a booked print left: what was weighed later has seen them. (A print booked before 30.12. has no time of its own.) */
const gebuchtAm = (p: PrintJob | undefined) => p?.takenAt ?? p?.finishedAt;

type Lager = { spools: readonly Spool[]; devices: readonly Device[]; /** all prints, to tell whether the printer is free afterwards (two people can have started one each) */ prints?: readonly PrintJob[] };
export interface Buchung { print?: PrintJob; spools: Spool[]; devices: Device[]; /** the rest of these spools and the hours of these printers stay: they were weighed or typed in after the print */ bleibt: { rollen: string[]; drucker: string[] } }

/**
 * The print was `vor` and is `nach` from now on (undefined: it is not there). Answers it with what its spools could give noted
 * (`over`), and the two lists with the difference booked; an entry nothing happened to stays the same object.
 * `stempel`: the time for the merge (src/lib/serverzeit.ts). `ende`: only for a print entered after the fact, the time it is from.
 */
export function buche(vor: PrintJob | undefined, nach: PrintJob | undefined, lager: Lager, stempel: string, ende?: string): Buchung {
  const am = ms(abgebucht(vor) ? gebuchtAm(vor) : ende), spaeter = (s?: string) => { const t = ms(s); return am !== undefined && t !== undefined && t > am; };
  const heldV = vor ? reserviert(vor) : new Map<string, number>(), heldN = nach ? reserviert(nach) : new Map<string, number>();
  const hatte = abgebucht(vor) ? entnommen(vor) : new Map<string, number>(), will = new Map<string, number>();
  if (abgebucht(nach)) for (const x of teileVon(nach)) if (x.spoolId) will.set(x.spoolId, (will.get(x.spoolId) ?? 0) + pos(x.used));
  const nie = new Map<string, number>(), bleibt: Buchung['bleibt'] = { rollen: [], drucker: [] };
  const spools = lager.spools.map((s) => {
    const dh = (heldN.get(s.id) ?? 0) - (heldV.get(s.id) ?? 0), h = hatte.get(s.id) ?? 0, w = will.get(s.id) ?? 0; let out = s;
    if (dh || heldV.has(s.id) !== heldN.has(s.id)) out = { ...out, reservedGrams: Math.max(0, rund(pos(s.reservedGrams) + dh)), heldAt: stempel };
    if (!hatte.has(s.id) && !will.has(s.id)) return out;
    if (spaeter(s.weighedAt)) { if (h !== w) bleibt.rollen.push(s.id); return out; }
    const da = pos(s.remainingGrams) + h, nimmt = Math.min(da, w); if (w > nimmt) nie.set(s.id, rund(w - nimmt));
    // (stamped even where the rest does not move, 0 g booked: two bookings of the same size on two devices must stay two)
    // (`heldAt` with it: a booking by hand moves `drawnAt` too, and only a stamp of the prints tells later that this one arrived)
    return h === nimmt && abgebucht(vor) ? out : { ...out, remainingGrams: rund(da - nimmt), drawnAt: stempel, heldAt: stempel };
  });
  const druckt = (p: PrintJob | undefined, d: Device) => !!p && p.status === 'läuft' && p.printerId === d.id;
  const devices = lager.devices.map((d) => {
    const alt = vor?.printerId === d.id ? stunden(vor) : 0, neu = nach?.printerId === d.id ? stunden(nach) : 0; let out = d;
    if (Math.abs(neu - alt) > 1e-9) { if (spaeter(d.hoursSetAt)) bleibt.drucker.push(d.id); else out = { ...out, hoursTotal: Math.max(0, d.hoursTotal + neu - alt) }; }
    if (druckt(vor, d) !== druckt(nach, d)) out = { ...out, status: druckt(nach, d) || lager.prints?.some((p) => p.id !== vor?.id && druckt(p, d)) ? 'druckt' : 'bereit' };
    return out;
  });
  let print = nach;
  if (abgebucht(nach)) {
    // what the spool never gave is noted on the part, the last one first: a spool runs empty at the end
    const teile = teileVon(nach).map((x): PrintPart => ({ ...x, over: undefined }));
    for (let i = teile.length - 1; i >= 0; i -= 1) { const s = teile[i].spoolId, n = s ? nie.get(s) ?? 0 : 0; if (!s || !n) continue; const o = Math.min(n, pos(teile[i].used)); teile[i].over = o; nie.set(s, n - o); }
    print = { ...nach, ...mitTeilen(teile.map(({ over, ...x }) => (over ? { ...x, over } : x)), nach.gramsUsed !== undefined) };
    if (nach.gramsUsed === undefined) delete print.gramsUsed;
  }
  return { print, spools, devices, bleibt };
}
const rund = (n: number) => Math.round(n * 1e6) / 1e6;

// ---- the end of a running print ----
export type Ausgang = 'erfolg' | 'nacharbeit' | 'fehldruck' | 'abgebrochen';
/** What the booking knows beyond result and grams. `minutes`: how long it printed, where that is not the time since the entered start; `endedAt`: when it ended. */
export interface Buchungszusatz { reasons?: PrintReason[]; note?: string; minutes?: number; endedAt?: string }
/** Grams of a booking: a sum (shared out over the spools as planned) or one amount per part of the print, in their order. */
export type Verbrauch = number | readonly { spoolId?: string; grams: number }[] | undefined;

const mitVerbrauch = (teile: readonly PrintPart[], v: Verbrauch): PrintPart[] => {
  if (!Array.isArray(v)) { const g = verteilt(teile, typeof v === 'number' && Number.isFinite(v) ? Math.max(0, v) : teile.reduce((n, x) => n + pos(x.grams), 0)); return teile.map((x, i) => ({ ...x, used: g[i], over: undefined })); }
  // (a line for a spool the print never had is a part of its own: nothing was planned from it)
  const rest = [...teile], out: PrintPart[] = [];
  for (const [i, e] of (v as readonly { spoolId?: string; grams: number }[]).entries()) {
    const j = teile[i] && rest.includes(teile[i]) && teile[i].spoolId === e.spoolId ? rest.indexOf(teile[i]) : rest.findIndex((x) => x.spoolId === e.spoolId);
    const x = j < 0 ? undefined : rest.splice(j, 1)[0];
    out.push({ ...(x ?? { spoolId: e.spoolId, grams: 0 }), used: pos(e.grams), over: undefined });
  }
  return out;
};
/** "Filament leer" and the others belong to a result that needs explaining; a good print has none. */
const grund = (p: Pick<PrintJob, 'notes'>, result: Ausgang, z: Buchungszusatz): Pick<PrintJob, 'reasons' | 'notes'> => ({ ...(z.reasons === undefined && result !== 'erfolg' ? {} : { reasons: result === 'erfolg' ? undefined : gruendeLesen(z.reasons) }), ...(z.note === undefined ? {} : { notes: mitNotiz(p, z.note) }) });
const zustand = (result: Ausgang): Pick<PrintJob, 'status' | 'result'> => (result === 'abgebrochen' ? { status: 'abgebrochen', result: undefined } : { status: 'fertig', result });

/** Start and end from what is known: the end and how long it took; the estimate grows with it (a print cannot have taken longer than the app thinks it can). */
const zeiten = (p: Pick<PrintJob, 'startedAt' | 'finishedAt' | 'estimatedMinutes'>, ende: number, minuten: number) => ({ startedAt: iso(ende - minuten * MIN), finishedAt: iso(ende), estimatedMinutes: Math.max(pos(p.estimatedMinutes), minuten) });

/** A running print as it is once its result is booked (`ende`: what `druckEnde`, src/lib/buchung.ts, answers for it). */
export function beendet(p: PrintJob, result: Ausgang, v: Verbrauch, z: Buchungszusatz, ende: string, now: number, stempel: string): PrintJob {
  const start = ms(p.startedAt), minuten = pos(z.minutes) ? Math.max(1, Math.round(pos(z.minutes))) : undefined, sagt = ms(z.endedAt), bis = sagt === undefined ? undefined : Math.min(sagt, now);
  // (the start was entered too late, the time is what it really took: it began before that, and ended when the result was booked or when that time was up)
  const t = minuten === undefined && bis === undefined ? { finishedAt: ende } : minuten === undefined ? { finishedAt: iso(bis as number), ...(start !== undefined && start > (bis as number) ? { startedAt: iso(bis as number) } : {}) , estimatedMinutes: start === undefined ? p.estimatedMinutes : Math.max(p.estimatedMinutes, Math.round(((bis as number) - start) / MIN)) }
    : zeiten(p, bis ?? (start === undefined ? now : Math.min(now, start + minuten * MIN)), minuten);
  const mit = mitTeilen(mitVerbrauch(teileVon(p), v), true), leer = result === 'abgebrochen' && !(mit.gramsUsed ?? 0);
  return { ...p, ...t, ...zustand(result), ...mit, ...(leer ? { gramsUsed: undefined } : {}), ...grund(p, result, z), ...(result === 'abgebrochen' ? {} : { booked: true }), takenAt: stempel };
}

// ---- the spool is changed while it prints ----
/** What `Rolle gewechselt` proposes for the spool that comes out: what it still held when that was less than planned (that is why it is changed), else the share of the elapsed time. `rest`: what is still to come from the new one. */
export function wechselVorschlag(p: PrintJob, von: string | undefined, spools: readonly Pick<Spool, 'id' | 'remainingGrams'>[], now: number): { genutzt: number; rest: number } {
  const x = teileVon(p).find((y) => !y.until && y.spoolId === von); if (!x) return { genutzt: 0, rest: 0 };
  const sp = spools.find((s) => s.id === von), plan = pos(x.grams), da = sp ? pos(sp.remainingGrams) : Infinity;
  const genutzt = Math.round(da < plan ? da : plan * anteil(p, x, now)); return { genutzt, rest: Math.max(0, Math.round(plan - genutzt)) };
}
/** The share of its planned grams a part has used by now: over the time it is in the print. */
export function anteil(p: Pick<PrintJob, 'startedAt' | 'estimatedMinutes'>, x: Pick<PrintPart, 'since'>, now: number): number {
  const start = ms(p.startedAt); if (start === undefined) return 0;
  const ende = start + Math.max(1, pos(p.estimatedMinutes)) * MIN, von = Math.min(ms(x.since) ?? start, ende - 1);
  return Math.min(1, Math.max(0, (now - von) / (ende - von)));
}
/** The print with the spool changed: the old part keeps what it gave, the rest is planned from the new one. `genutzt` more than was planned: the print needs more than its plan. */
export function mitWechsel(p: PrintJob, von: string | undefined, zu: string | undefined, genutzt: number, now: number): PrintJob {
  const teile = teileVon(p), i = teile.findIndex((x) => !x.until && x.spoolId === von); if (i < 0) return p;
  const alt = teile[i], g = pos(genutzt), rest = Math.max(0, pos(alt.grams) - g), at = iso(now), j = zu === undefined ? -1 : teile.findIndex((x, k) => k !== i && !x.until && x.spoolId === zu), out = teile.map((x) => ({ ...x }));
  if (g > 0) { out[i] = { ...alt, grams: g, until: at }; if (j >= 0) out[j].grams = pos(out[j].grams) + rest; else out.splice(i + 1, 0, { spoolId: zu, grams: rest, since: at }); }
  // (nothing had come from the old one yet: the wrong spool was entered, not changed)
  else if (j >= 0) { out[j].grams = pos(out[j].grams) + rest; out.splice(i, 1); } else out[i] = { ...alt, spoolId: zu, material: undefined, colorHex: undefined, eurPerKg: undefined };
  return { ...p, ...mitTeilen(out) };
}

// ---- a booked print, corrected or entered afterwards ----
/** What the form of a print that is over says. Missing: it stays as it is. */
export interface Druckangaben extends Buchungszusatz {
  result?: Ausgang; /** grams per spool: all of them, the list replaces the old one */ parts?: readonly { spoolId?: string; grams: number }[];
  name?: string; kind?: PrintJob['kind']; printerId?: string; versionId?: string;
}
export const ergebnisVon = (p: PrintJob): Ausgang => (p.status === 'abgebrochen' ? 'abgebrochen' : p.status === 'fehlgeschlagen' ? 'fehldruck' : p.result ?? 'erfolg');
/** How long a print that is over took, in minutes (0: nobody knows). */
export const druckMinuten = (p: PrintJob): number => { const a = ms(p.startedAt), b = ms(p.finishedAt); return a !== undefined && b !== undefined && b >= a ? Math.round((b - a) / MIN) : p.status === 'abgebrochen' ? 0 : Math.round(pos(p.estimatedMinutes)); };

/** A print that is over, with the corrections laid over it. It keeps the time of its booking (`takenAt`) and its mark `booked`: it is the same booking, said right. */
export function korrigiert(p: PrintJob, a: Druckangaben): PrintJob {
  const result = a.result ?? ergebnisVon(p), ende = ms(a.endedAt) ?? ms(p.finishedAt), minuten = a.minutes === undefined ? undefined : Math.max(1, Math.round(pos(a.minutes)));
  const t = a.endedAt === undefined && minuten === undefined || ende === undefined ? {} : zeiten(p, ende, minuten ?? druckMinuten(p));
  let teile = a.parts ? mitVerbrauch(teileVon(p), a.parts) : teileVon(p);
  // (a print from outside has no plan, and one more spool was never planned: then the plan is what it took)
  if (a.parts && !teile.some((x) => pos(x.grams) > 0)) teile = teile.map((x) => ({ ...x, grams: pos(x.used) }));
  const mit = mitTeilen(teile, a.parts !== undefined || p.gramsUsed !== undefined), z: Buchungszusatz = { ...a, reasons: a.reasons ?? (a.result === undefined || result !== 'erfolg' ? p.reasons : undefined) };
  return { ...p, ...t, ...zustand(result), ...mit, ...grund(p, result, z), ...(abgebucht(p) && result !== 'abgebrochen' ? { booked: true } : {}),
    ...(a.name?.trim() ? { name: a.name.trim() } : {}), ...(a.kind ? { kind: a.kind } : {}), ...(a.printerId ? { printerId: a.printerId } : {}), ...('versionId' in a ? { versionId: a.versionId } : {}) };
}

/** What the form of a print from the past says ("War schon fertig"): everything but the reasons is needed. */
export interface Nachtrag extends Buchungszusatz { name: string; kind: PrintJob['kind']; printerId: string; projectId?: string; versionId?: string; parts: readonly { spoolId?: string; grams: number }[]; minutes: number; endedAt: string; result: Ausgang }
/** The print of such a form. Its grams left at its END, not now: a spool weighed since then has seen them (here and on every other device). */
export function nachgetragen(n: Nachtrag, id: string): PrintJob {
  const ende = Date.parse(n.endedAt), minuten = Math.max(1, Math.round(pos(n.minutes)));
  return { id, name: n.name.trim() || 'Druck', kind: n.kind, printerId: n.printerId, ...(n.projectId ? { projectId: n.projectId } : {}), ...(n.versionId ? { versionId: n.versionId } : {}), queueOrder: 0,
    ...zeiten({ estimatedMinutes: minuten }, ende, minuten), ...zustand(n.result), ...mitTeilen(n.parts.map((x) => ({ spoolId: x.spoolId, grams: pos(x.grams), used: pos(x.grams) })), true), ...grund({}, n.result, n), booked: true, takenAt: iso(ende) };
}

// ---- what is said before it is done ----
/** What a correction would change, for the line above the button: grams that go back to a spool (+) or leave it (−), hours of the printer, and what stays because it was weighed or typed in since. */
export interface Vorschau { rollen: { spoolId: string; grams: number }[]; stunden: { printerId: string; hours: number }[]; bleibt: Buchung['bleibt'] }
export function vorschau(vor: PrintJob | undefined, nach: PrintJob | undefined, lager: Lager, ende?: string): Vorschau {
  const b = buche(vor, nach, lager, '', ende);
  return { rollen: b.spools.flatMap((s, i) => { const g = rund(s.remainingGrams - lager.spools[i].remainingGrams); return g ? [{ spoolId: s.id, grams: g }] : []; }), stunden: b.devices.flatMap((d, i) => { const h = d.hoursTotal - lager.devices[i].hoursTotal; return Math.abs(h) > 1e-6 ? [{ printerId: d.id, hours: h }] : []; }), bleibt: b.bleibt };
}
/** The same in words: "PLA Rot: 40 g zurück", "PLA Rot bleibt, wie es ist. Die Rolle wurde danach gewogen." The formatters are handed in (src/lib/format.ts). */
export function vorschauSaetze(v: Vorschau, spools: readonly Pick<Spool, 'id' | 'label'>[], devices: readonly Pick<Device, 'id' | 'name'>[], f: { grams: (n: number) => string; dauer: (min: number) => string }): string[] {
  const rolle = (id: string) => spools.find((s) => s.id === id)?.label ?? 'Rolle', geraet = (id: string) => devices.find((d) => d.id === id)?.name ?? 'Drucker';
  return [
    ...v.rollen.map((r) => `${rolle(r.spoolId)}: ${f.grams(Math.abs(r.grams))} ${r.grams > 0 ? 'zurück' : 'weniger'}`),
    ...v.stunden.filter((s) => Math.abs(s.hours) * 60 >= 0.5).map((s) => `${geraet(s.printerId)}: ${f.dauer(Math.abs(s.hours) * 60)} ${s.hours > 0 ? 'mehr' : 'weniger'}`),
    ...v.bleibt.rollen.map((id) => `${rolle(id)} bleibt, wie sie ist: Der Rest wurde danach neu eingetragen.`),
    ...v.bleibt.drucker.map((id) => `${geraet(id)} behält seine Stunden: Sie wurden danach neu eingetragen.`),
  ];
}
