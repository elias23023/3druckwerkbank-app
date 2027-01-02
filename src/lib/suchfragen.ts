/**
 * Questions typed into the search: "wann ist der Druck fertig", "wieviel petg", "asa trocknen", "welches Material für draußen".
 * The answer stands on top of the list, in words; choosing it leads to the thing. Nothing here reckons anew: the numbers are
 * those of the worlds (laeufe, einkaufsbedarf, werkstattwetter, tagesAufgaben …). At most two answers (a question about the past: a
 * line with the count and the newest prints and finished projects of that time, src/lib/zeitsuche.ts), none when the words are no
 * question the workshop can answer. Pure, no store and no React (scripts/suchfragen-test.mjs).
 */
import type { Appointment, Device, PrintJob, PrintPart, Project, ShoppingItem, Spool, Task, WeatherData } from '../types';
import { DRYING_PROFILES } from './tabellen';
import { fehlend } from './bedarf';
import { bedarfGrund, einkaufsbedarf } from './einkauf';
import { druckhistorie } from './druckplan';
import { teileVon } from './druckteile';
import { fmtGrams, fmtTime, fold, kurzTag, mehr, resultLabel } from './format';
import { ansteht, tagesAufgaben } from './heuteplan';
import { zaehltMit } from './jahrbuch';
import { MATERIALWERTE, rat, vonMaterial, type Zweck } from './materialrat';
import { trockenprofile } from './rollenform';
import { freiGramm, imRegal } from './rollensuche';
import { gehtAus, kurzeDauer, laeufe, wartungsTermine, type Meldung } from './tagwerk';
import { fertigWann } from './weltsatz';
import { draussenAntwort, luftAntwort } from './werkstattwetter';
import { jetztWerte } from './wetterlage';
import { regenAussicht } from './wettersatz';
import { fastGleich, imStamm, stamm } from './wortnah';
import { zeitfrage } from './zeitsuche';

export type Antwortziel = { art: 'druck'; printId: string } | { art: 'rolle'; spoolId: string } | { art: 'geraet'; deviceId: string } | { art: 'projekt'; projectId: string } | { art: 'termin'; terminId: string }
  | { art: 'welt'; welt: 'druck' | 'material' | 'heute' | 'wetter' | 'archiv' | 'projekte' } | { art: 'rat'; zweck: Zweck };
export interface Suchantwort { id: string; title: string; subtitle?: string; ziel: Antwortziel }
export interface Fragewelt { prints: PrintJob[]; devices: Device[]; spools: Spool[]; tasks: Task[]; projects: Project[]; shopping: ShoppingItem[]; appointments: Appointment[]; wetter?: WeatherData; meldungen?: Meldung[] }

const klar = (t: string) => fold(t).replace(/[^\p{L}\p{N}+#-]+/gu, ' ').trim();
/** Words that only make a question of it. The search leaves them out where nothing fits with them (src/lib/search.ts). */
export const FRAGEWOERTER = new Set('wann wie viel wieviel wieviele viele was welche welcher welches welchen wer wo woraus wozu wofuer warum ist sind war wird werden der die das den dem ein eine einen einer mein meine meinen meiner ich du es man hab habe hat haben noch gerade jetzt denn eigentlich bitte kann koennen muss muessen soll sollte darf und oder fuer mit von zu zum zur im in am an auf aus bei da nach nicht so mal lange gibt'.split(' '));
const hat = (q: string, r: RegExp) => r.test(` ${q} `);

const ZWECKE: [Zweck, RegExp][] = [
  ['essen', / (lebensmittel\w*|essen|trinken|becher|teller|geschirr|kueche|keks\w*|ausstech\w*) /],
  ['draussen', / (draussen|aussen|outdoor|garten|balkon|terrasse|sonne|uv|wetterfest\w*|regen) /],
  ['biegsam', / (biegsam\w*|flexib\w*|elastisch\w*|gummi\w*|weich\w*|dichtung\w*) /],
  ['hitze', / (hitze\w*|heiss\w*|warm\w*|waerme\w*|temperatur\w*|auto|motor\w*) /],
  ['last', / (stabil\w*|fest|festes|haelt|halten|belast\w*|last|tragen|bruchfest\w*|zaeh\w*|staerkste\w*|robust\w*|halter\w*|winkel) /],
  ['deko', / (deko\w*|figur\w*|einfach\w*|anfaenger\w*|modell\w*|schoen\w*) /],
];
const FARBEN = /^(schwarz|weiss|grau|silber|rot|orange|gelb|gruen|blau|tuerkis|violett|lila|rosa|pink|braun|beige|bronze|gold|kupfer|natur|transparent|indigo)/;

/** At most this many prints and projects are named for a time; the first line says how many there were. */
const NENNT = 5;
/** A name or a material that carries every word: as typed, or (`frei`) by its stem and with a slip of the finger ("Osterhasen", "Krippnfigur"). A material of three letters is a whole word: "pla" is no "Platte". */
function heisst(rest: readonly string[], text: string, frei: boolean): boolean {
  const k = klar(text), worte = k.split(' ');
  return rest.every((x) => (x.length < 4 ? worte.some((w) => w === x || (w.startsWith(x) && !/^[a-z]/.test(w.slice(x.length)))) : k.includes(x))
    || (frei && x.length >= 4 && ((stamm(x) !== x && (k.includes(stamm(x)) || imStamm(stamm(x), worte))) || worte.some((w) => x.length >= 5 && fastGleich(x, w)))));
}
/**
 * "letzter Druck", "Jänner", "was habe ich vor drei Wochen gedruckt": the prints and the finished projects of that time, the newest
 * first. A question that speaks of the past never falls through to what runs now: it says that nothing was found. (`sicher`: the
 * caller knows it asks for the past.)
 */
function damals(w: Fragewelt, frage: string, now: number, sicher = false): Suchantwort[] | undefined {
  const z = zeitfrage(frage, now, FRAGEWOERTER, sicher); if (!z) return undefined;
  const drin = (at: number) => Number.isFinite(at) && (!z.zeit || (at >= z.zeit.von && at < z.zeit.bis));
  const projekt = new Map(w.projects.filter((p) => !p.deletedAt).map((p) => [p.id, p])), jedes = new Map(w.projects.map((p) => [p.id, p])), rollen = new Map(w.spools.map((s) => [s.id, s]));
  /** what a part of a print was made of, in words: the spool, or what the print kept of it */
  const stoff = (t: PrintPart) => { const s = t.spoolId ? rollen.get(t.spoolId) : undefined; return s ? `${s.label} ${s.material} ${s.colorName}` : t.material ?? ''; };
  const alt = z.nach === 'projekt' ? [] : druckhistorie(w.prints, now).rows.filter((x) => !x.job.ignored && !jedes.get(x.job.projectId ?? '')?.deletedAt && drin(x.at) && (!z.nur || x.result === z.nur));
  const zu = z.nach === 'druck' ? [] : [...projekt.values()].filter((p) => p.archivedAt && drin(Date.parse(p.archivedAt)));
  // ---- the grams: "wie viel PLA habe ich im Dezember verbraucht" ----
  if (z.menge && z.zeit) {
    const von = (zu: typeof alt) => { const teile = zu.flatMap(({ job }) => teileVon(job).filter((t) => heisst(z.rest, stoff(t), true)).map((t) => ({ id: job.id, g: t.used ?? 0 }))); return { g: teile.reduce((n, t) => n + t.g, 0), n: new Set(teile.filter((t) => t.g).map((t) => t.id)).size }; };
    // (the numbers of the year book; what was called off half-way is said beside them)
    const { g, n } = von(alt.filter((x) => zaehltMit(x.job, undefined))), ab = von(alt.filter((x) => !zaehltMit(x.job, undefined))).g;
    const wort = z.rest.map((x) => (x.length < 5 ? x.toUpperCase() : x.charAt(0).toUpperCase() + x.slice(1))).join(' ');
    return [{ id: 'f-damals', title: `${z.zeit.wort}: ${g ? `${fmtGrams(g)}${wort ? ` ${wort}` : ''} verbraucht` : `kein ${wort || 'Filament'} verbraucht`}`, subtitle: [g ? `in ${mehr(n, 'Druck', 'Drucken')}` : '', ab ? `dazu ${fmtGrams(ab)} bei abgebrochenen` : ''].filter(Boolean).join(', ') || undefined, ziel: { art: 'welt', welt: 'druck' } }];
  }
  // as typed; only when nothing carries the words that way, by their stems
  const druckText = (j: PrintJob) => [j.name, projekt.get(j.projectId ?? '')?.name, w.devices.find((d) => d.id === j.printerId)?.name, ...teileVon(j).map(stoff)].filter(Boolean).join(' ');
  let drucke = alt.filter((x) => heisst(z.rest, druckText(x.job), false)), fertig = zu.filter((p) => heisst(z.rest, p.name, false));
  if (z.rest.length && !drucke.length && !fertig.length) { drucke = alt.filter((x) => heisst(z.rest, druckText(x.job), true)); fertig = zu.filter((p) => heisst(z.rest, p.name, true)); }
  const alle = [
    ...drucke.map(({ job, at, result }) => ({ at, a: { id: `f-damals-${job.id}`, title: job.name, subtitle: [`${kurzTag(new Date(at).toISOString(), new Date(now))} ${fmtTime(new Date(at))}`, result === 'offen' ? 'gedruckt' : result === 'abgebrochen' ? 'abgebrochen' : resultLabel(result), w.devices.find((d) => d.id === job.printerId)?.name].filter(Boolean).join(', '), ziel: { art: 'druck' as const, printId: job.id } } })),
    ...fertig.map((p) => ({ at: Date.parse(p.archivedAt!), a: { id: `f-damals-${p.id}`, title: p.name, subtitle: `Projekt fertig am ${kurzTag(p.archivedAt!, new Date(now))}`, ziel: { art: 'projekt' as const, projectId: p.id } } })),
  ].sort((a, b) => b.at - a.at).map((x) => x.a);
  const sorte = z.nur === 'fehldruck' ? 'kein Fehldruck' : z.nur ? 'kein gelungener Druck' : 'kein Druck';
  if (!alle.length && z.rest.length) {
    // the print it asks for runs right now, or it was no question at all ("5.1. Müll hinausbringen")
    if (!z.vergangen || z.nach !== 'druck' || w.prints.some((p) => p.status === 'läuft' && heisst(z.rest, p.name, true))) return undefined;
    return [{ id: 'f-damals', title: 'Dazu finde ich keinen Druck', subtitle: z.zeit ? `Gesucht in: ${z.zeit.wort}` : 'Weder ein Name noch ein Material passt', ziel: { art: 'welt', welt: 'druck' } }];
  }
  if (!alle.length) return [{ id: 'f-damals', title: z.zeit ? `${z.zeit.wort}: ${z.nach === 'druck' ? sorte : z.nach === 'projekt' ? 'kein Projekt fertig' : 'kein Druck, kein Projekt fertig'}` : z.nach === 'projekt' ? 'Noch ist kein Projekt fertig' : z.nur === 'fehldruck' ? 'Noch ist nichts misslungen' : 'Noch ist nichts gedruckt', ziel: { art: 'welt', welt: z.nach === 'projekt' ? 'archiv' : 'druck' } }];
  if (!z.zeit) return alle.slice(0, 3);
  const gut = drucke.filter((x) => zaehltMit(x.job, undefined)).length, ab = drucke.length - gut;   // (as the year book counts)
  const zahl = [gut ? (z.nur === 'fehldruck' ? mehr(gut, 'Fehldruck', 'Fehldrucke') : mehr(gut, 'Druck', 'Drucke')) : '', ab ? `${ab} abgebrochen` : '', fertig.length ? `${mehr(fertig.length, 'Projekt', 'Projekte')} fertig` : ''].filter(Boolean).join(', ');
  return alle.length === 1 ? alle : [{ id: 'f-damals', title: `${z.zeit.wort}: ${zahl}`, subtitle: alle.length > NENNT ? `Die letzten ${NENNT} stehen darunter` : undefined, ziel: { art: 'welt', welt: drucke.length ? 'druck' : 'archiv' } }, ...alle.slice(0, NENNT)];
}

export function antworten(w: Fragewelt, frage: string, now: number): Suchantwort[] {
  const q = klar(frage), vorbei = damals(w, frage, now); if (vorbei) return vorbei;
  if (q.length < 3) return [];
  const worte = q.split(' '), tag = new Date(now), out: Suchantwort[] = [], regal = imRegal(w.spools);
  const nur = (r: RegExp) => worte.every((x) => FRAGEWOERTER.has(x) || r.test(x));
  // a material named: one the workshop has, or one the app knows; and the colour that goes with it
  const namen = [...new Set([...regal.map((s) => klar(s.material).split(' ')[0]), ...Object.keys(MATERIALWERTE).map((m) => m.toLowerCase())])].filter(Boolean);
  const nylon = worte.includes('nylon'), mat = worte.find((x) => namen.includes(x)) ?? worte.map((x) => /^([a-z]+)[-+]/.exec(x)?.[1] ?? '').find((x) => namen.includes(x)) ?? (nylon ? 'pa' : undefined);   // ("PA-CF" is asked like PA)
  const farbe = worte.find((x) => FARBEN.test(x))?.replace(/(es|er|en|e)$/, '');
  const rollen = (mat || farbe ? (mat ? vonMaterial(regal, mat.toUpperCase()) : regal).filter((s) => !farbe || klar(`${s.label} ${s.colorName}`).includes(farbe)) : []).sort((a, b) => freiGramm(b) - freiGramm(a));
  const M = mat ? mat.toUpperCase() : '', name = [M, farbe ? (farbe.charAt(0).toUpperCase() + farbe.slice(1)).replace('ss', 'ß').replace('ue', 'ü') : ''].filter(Boolean).join(' ');

  // ---- drying ----
  if (hat(q, / (trockn\w*|getrocknet|trocken\w*|feucht\w*) /) && !hat(q, / (wetter|luft|luftfeuchte|draussen) /)) {
    const laeuft = w.tasks.filter((t) => t.kind === 'trocknung' && t.spoolId && !t.done && !t.skipped && t.due && (rollen.some((s) => s.id === t.spoolId) || (!mat && !farbe && nur(/^(trock\w*|getrocknet|feucht\w*|rollen?|filament\w*|spulen?|fertig|liegt|laeuft|bis|dauert|zeit|heute)$/))));   // (a material the question names and the workshop does not have is never answered with another spool)
    for (const t of laeuft.slice(0, 1)) { const s = w.spools.find((x) => x.id === t.spoolId), rest = (Date.parse(t.due!) - now) / 60_000; if (s) out.push({ id: 'f-trocknet', title: rest > 0 ? `${s.label} trocknet noch ${kurzeDauer(rest)}` : `${s.label} ist fertig getrocknet`, subtitle: rest > 0 ? `fertig ${fmtTime(new Date(t.due!))}` : 'Aus dem Trockner holen', ziel: { art: 'rolle', spoolId: s.id } }); }
    if (mat) {
      const p = trockenprofile(M, DRYING_PROFILES)[0], s = rollen.find((x) => !laeuft.some((t) => t.spoolId === x.id));
      if (s) out.push({ id: 'f-trocknen', title: p ? `${M} trocknen: ${p.temp} °C, ${p.hours} h` : `${s.label} trocknen`, subtitle: p ? `${s.label} öffnen` : 'Temperatur und Zeit stehen auf der Rolle', ziel: { art: 'rolle', spoolId: s.id } });
      else if (!p && !out.length) out.push({ id: 'f-trocknen', title: `Für ${M} kennt die App keine Trockenzeit`, subtitle: 'Sie steht auf der Rolle oder beim Hersteller', ziel: { art: 'welt', welt: 'material' } });
      else if (p && !out.length) out.push({ id: 'f-trocknen', title: `${M} trocknen: ${p.temp} °C, ${p.hours} h`, subtitle: 'Keine Rolle davon im Regal', ziel: { art: 'welt', welt: 'material' } });
    }
    if (out.length) return out.slice(0, 2);
  }
  // ---- shopping ----
  if (hat(q, / (einkauf\w*|kaufen|nachkaufen|besorgen|bestellen|knapp|leer|geht aus|ausgeht) /) && !mat && !farbe) {
    const wenig = gehtAus(regal).filter((s) => s.remainingGrams >= 0.5), { vorschlaege, unterwegs } = einkaufsbedarf(fehlend(w.projects, w.spools, w.prints), wenig.map((rolle) => ({ rolle, frei: freiGramm(rolle) })), w.shopping, now, regal.map((rolle) => ({ rolle, frei: freiGramm(rolle) }))), offen = w.shopping.filter((x) => !x.done);
    const n = vorschlaege.length + offen.length;
    if (!n && unterwegs.length) return [{ id: 'f-einkauf', title: `${unterwegs[0].rolle.label} ist besorgt`, subtitle: 'Die neue Rolle fehlt noch im Regal', ziel: { art: 'welt', welt: 'material' } }];
    return [{ id: 'f-einkauf', title: n ? `Einkauf: ${mehr(n, 'Eintrag', 'Einträge')}` : 'Nichts ist knapp', subtitle: [...vorschlaege.map((b) => (b.art === 'fehlt' ? `${b.rolle.label}, ${bedarfGrund({ art: 'fehlt', gramm: b.gramm, projekte: [] }, fmtGrams)}` : `${b.rolle.label} fast leer`)), ...offen.map((x) => x.title)].slice(0, 3).join(', ') || 'Auch die Einkaufsliste ist leer', ziel: { art: 'welt', welt: 'material' } }];
  }
  // ---- from which heat a material gives way ----
  if (mat && MATERIALWERTE[M] && hat(q, / (weich|schmilzt|verformt|hitzefest) /) && hat(q, / (wann|ab|grad|temperatur|wieviel|viel) /) && !hat(q, / (duese|bett|drucken) /))
    return [{ id: 'f-weich', title: `${M} wird ab etwa ${MATERIALWERTE[M].weich} °C weich`, subtitle: 'Richtwert, mehr unter „Wird warm“', ziel: { art: 'rat', zweck: 'hitze' } }];
  // ---- how hot it is printed ----
  if (mat && MATERIALWERTE[M] && hat(q, / (grad|temperatur\w*|duese\w*|bett|druckbett|betttemperatur|drucktemperatur|heiss) /) && !hat(q, / (haelt|halten|aushaelt|aushalten|vertraegt|bis|wetter|sonne|auto|trock\w*) /))
    return [{ id: 'f-grad', title: `${M}: Düse ${MATERIALWERTE[M].duese}, Bett ${MATERIALWERTE[M].bett}`, subtitle: 'Richtwerte. Genauer steht es auf der Rolle', ziel: { art: 'rat', zweck: 'deko' } }];
  // ---- which material for what ----
  // (a thing of the workshop that carries every word in its name is meant, not the question: "halterung petg" is „Halterung PETG Router“)
  const heisstSo = [...w.projects.filter((p) => !p.deletedAt).map((p) => p.name), ...w.prints.map((p) => p.name), ...w.tasks.map((t) => t.title), ...w.devices.map((d) => d.name), ...regal.map((s) => s.label)].some((n) => { const k = klar(n); return worte.every((x) => k.includes(x)); });
  const zweck = ZWECKE.find(([, r]) => hat(q, r))?.[0];
  if (zweck && !farbe && !heisstSo && (hat(q, / (material\w*|filament\w*|woraus|kunststoff|nehmen|nehme|geeignet\w*|drucken) /) || (mat && worte.length > 1 && !hat(q, / (wieviel|viel|menge|gramm|rest) /))) && !hat(q, / (lackier\w*|kleben|lueft\w*|wetter|heute) /)) {
    const r = rat(zweck), g = mat ? r.gut.find((x) => x.m === M) : r.gut[0];
    const warnt = mat && !g && (r.nicht?.m === M || (zweck === 'essen' && M === 'ASA')) ? r.nicht!.satz ?? `Nicht ${M}: ${r.nicht!.warum}` : '';
    return [{ id: 'f-rat', title: warnt || `${r.wort}: ${zweck === 'essen' ? 'mit Vorsicht' : g ? g.m : `besser ${r.gut[0].m}`}`, subtitle: zweck === 'essen' ? 'Kein Druck ist von selbst lebensmittelecht' : (g ?? r.gut[0]).warum, ziel: { art: 'rat', zweck } }];
  }
  // ---- how much, where ----
  if ((mat || farbe) && rollen.length && (nur(/^(wieviel|menge|gramm|kilo|rest|vorrat|bestand|uebrig|frei|rolle|rollen|filament|liegt|steckt|finde|regal)$/) || worte.every((x) => FRAGEWOERTER.has(x) || x === mat || x === 'nylon' || FARBEN.test(x) || /^(wieviel|menge|gramm|kilo|rest|vorrat|bestand|uebrig|frei|rolle|rollen|filament|liegt|steckt|finde|regal)$/.test(x)))) {
    const s = rollen[0], wo = hat(q, / (wo|liegt|steckt|finde) /);
    if (wo) return rollen.slice(0, 2).map((x) => ({ id: `f-wo-${x.id}`, title: `${x.label}: ${x.location || 'ohne Ort'}`, subtitle: `${fmtGrams(freiGramm(x))} frei`, ziel: { art: 'rolle' as const, spoolId: x.id } }));
    return [{ id: 'f-menge', title: `${rollen.length === 1 ? s.label : name}: ${fmtGrams(rollen.reduce((a, x) => a + freiGramm(x), 0))} frei`, subtitle: rollen.length === 1 ? s.location || '1 Rolle' : `${rollen.length} Rollen, am meisten auf ${s.label}`, ziel: { art: 'rolle', spoolId: s.id } }];
  }
  if (mat && !rollen.length && hat(q, / (wieviel|wie viel|habe|hab|noch|wo|rest) /)) return [{ id: 'f-menge', title: `Kein ${name} im Regal`, ziel: { art: 'welt', welt: 'material' } }];
  // ---- how many projects, how many spools ----
  if (hat(q, / (wieviele?|viele?) /) && hat(q, / projekte? /) && nur(/^(wieviele?|projekte?|fertig\w*|abgeschlossen\w*|geschafft|offen\w*|laufen\w*|insgesamt|schon)$/)) {
    const da = w.projects.filter((p) => !p.deletedAt && !p.isTemplate), zu = da.filter((p) => p.archivedAt), offen = da.length - zu.length;
    return hat(q, / (fertig\w*|abgeschlossen\w*|geschafft) /) ? [{ id: 'f-projekte', title: zu.length ? `${mehr(zu.length, 'Projekt', 'Projekte')} fertig` : 'Noch ist kein Projekt fertig', subtitle: zu.length ? fertigWann(zu.map((p) => p.archivedAt!), tag, String) : undefined, ziel: { art: 'welt', welt: 'archiv' } }]
      : [{ id: 'f-projekte', title: offen ? `${mehr(offen, 'Projekt', 'Projekte')} auf der Werkbank` : 'Kein Projekt auf der Werkbank', subtitle: zu.length ? `${zu.length} fertig im Archiv` : undefined, ziel: { art: 'welt', welt: 'projekte' } }];
  }
  if (hat(q, / (wieviele?|viele?) /) && hat(q, / (rollen?|spulen?) /) && nur(/^(wieviele?|rollen?|spulen?|filament|regal|insgesamt|material)$/))
    return [{ id: 'f-menge', title: regal.length ? `${mehr(regal.length, 'Rolle', 'Rollen')} im Bestand` : 'Keine Rolle im Bestand', subtitle: regal.length ? `${fmtGrams(regal.reduce((n, s) => n + freiGramm(s), 0))} frei` : undefined, ziel: { art: 'welt', welt: 'material' } }];
  // ---- care, appointments (before the prints: "wann ist die wartung fertig") ----
  if (hat(q, / (wartung\w*|reinigen|schmieren) /) || (hat(q, / warten /) && hat(q, / (muss|soll|drucker|geraet\w*) /) && !hat(q, / drucke? /))) {   // ("welche drucke warten" asks for the queue)
    const m = wartungsTermine(w.devices, tag, 24 * 365)[0];
    return [m ? { id: 'f-wartung', title: `Nächste Wartung: ${m.m.title}`, subtitle: `${m.d.name}, ${m.wann}`, ziel: { art: 'geraet', deviceId: m.d.id } } : { id: 'f-wartung', title: 'Keine Wartung steht an', ziel: { art: 'welt', welt: 'druck' } }];
  }
  if (hat(q, / (wann|naechst\w*|mein|meine|was) /) && hat(q, / (termin\w*|erinnerung\w*) /)) {
    const x = ansteht({ appointments: w.appointments, projects: w.projects, wartung: [] }, tag)[0];
    return [x ? { id: 'f-termin', title: x.text, subtitle: x.wann, ziel: x.terminId ? { art: 'termin', terminId: x.terminId } : x.projectId ? { art: 'projekt', projectId: x.projectId } : { art: 'welt', welt: 'heute' } } : { id: 'f-termin', title: 'Kein Termin steht an', ziel: { art: 'welt', welt: 'heute' } }];
  }
  // ---- the running print ----
  const drucker = w.devices.find((d) => d.kind === 'drucker' && worte.some((x) => x.length > 2 && klar(`${d.name} ${d.model}`).split(' ').includes(x)));
  const frageDruck = hat(q, / (druck|drucke|drucker|druckt|gedruckt|druckzeit) /) || !!drucker || w.prints.some((p) => p.status === 'läuft' && worte.some((x) => x.length > 4 && !FRAGEWOERTER.has(x) && klar(p.name).includes(x)));
  if ((hat(q, / (fertig|restzeit|dauert|druckzeit|laeuft|druckt|gedruckt|frei|bereit) /) || hat(q, / (wie lange|wann) /)) && (frageDruck || nur(/^(fertig|restzeit|dauert|druckzeit|laeuft|druckt|noch)$/))) {
    const alle = laeufe({ prints: w.prints, devices: w.devices }, now, w.meldungen), mein = alle.filter((l) => drucker ? l.printerId === drucker.id : worte.some((x) => x.length > 4 && !FRAGEWOERTER.has(x) && klar(l.name).includes(x)));
    // the words name another print: "wann ist die Krippenfigur gedruckt" asks for that one, never for what runs now
    const fremd = drucker || mein.length ? [] : worte.filter((x) => !FRAGEWOERTER.has(x) && !/^(druck\w*|gedruckt|fertig|restzeit|dauert|laeuft|frei|bereit|bald|endlich|aktuell\w*|naechste\w*|heute|morgen|alle[rsn]?|genau|ungefaehr|ca|circa|uhr|zeit|etwas|er|sie)$/.test(x));
    if (fremd.length) {
      const wartend = w.prints.find((p) => (p.status === 'wartend' || p.status === 'geplant') && heisst(fremd, p.name, true));
      if (wartend) return [{ id: 'f-druck', title: `${wartend.name} wartet auf den Start`, subtitle: w.devices.find((d) => d.id === wartend.printerId)?.name, ziel: { art: 'druck', printId: wartend.id } }];
      if (hat(q, / gedruckt /) || w.prints.some((p) => p.status !== 'läuft' && heisst(fremd, p.name, true))) return damals(w, `${frage} gedruckt`, now, true) ?? [];
    }
    const l = (mein.length ? mein : drucker ? [] : alle).sort((a, b) => (a.ende ?? Infinity) - (b.ende ?? Infinity)).slice(0, 2);
    const zeile = (x: (typeof l)[number]): Suchantwort => ({ id: `f-druck-${x.printId ?? x.printerId}`, title: `${x.datei ?? x.name}: ${x.zustand === 'pause' ? 'pausiert' : x.ende ? `fertig ${fmtTime(new Date(x.ende))}` : 'wird gedruckt'}`, subtitle: [x.restMin !== undefined ? `noch ${kurzeDauer(x.restMin)}` : '', `${Math.round(x.anteil * 100)} %`, w.devices.find((d) => d.id === x.printerId)?.name].filter(Boolean).join(', '), ziel: x.printId ? { art: 'druck', printId: x.printId } : { art: 'welt', welt: 'druck' } });
    if (l.length) return l.map(zeile);
    const faellig = w.prints.find((p) => p.status === 'läuft' && p.resultDue && (!drucker || p.printerId === drucker.id));
    if (faellig) return [{ id: 'f-druck', title: `${faellig.name} ist fertig`, subtitle: 'Ergebnis buchen', ziel: { art: 'druck', printId: faellig.id } }];
    const wartet = w.prints.filter((p) => p.status === 'wartend' && (!drucker || p.printerId === drucker.id)).sort((a, b) => a.queueOrder - b.queueOrder)[0];
    return [{ id: 'f-druck', title: drucker ? `${drucker.name} druckt gerade nicht` : 'Gerade läuft kein Druck', subtitle: wartet ? `Als Nächstes: ${wartet.name}` : 'Es wartet auch keiner', ziel: { art: 'welt', welt: 'druck' } }];
  }
  // ---- outside: varnish, glue, air ----
  if (w.wetter?.hourly.length) {
    if (hat(q, / (lackier\w*|lack|kleben|kleber|spruehen|streichen) /)) { const a = draussenAntwort(w.wetter.hourly, tag, w.wetter.daily); return [{ id: 'f-lack', title: `Draußen lackieren und kleben: ${a.antwort}`, subtitle: a.detail, ziel: { art: 'welt', welt: 'wetter' } }]; }
    if (hat(q, / (lueft\w*|fenster|taupunkt) /)) { const c = jetztWerte(w.wetter, tag), a = luftAntwort(w.wetter.hourly, c, tag); if (a) return [{ id: 'f-luft', title: `Lüften: ${a.antwort}`, subtitle: a.detail, ziel: { art: 'welt', welt: 'wetter' } }]; }
    if (hat(q, / (regnet\w*|regen|schneit|schnee) /) && nur(/^(regnet\w*|regen|schneit|schnee|heute|morgen)$/)) return [{ id: 'f-regen', title: regenAussicht(w.wetter.hourly, tag, jetztWerte(w.wetter, tag)?.code), subtitle: 'Wetter', ziel: { art: 'welt', welt: 'wetter' } }];
  }
  // ---- the day ----
  if (hat(q, / (was|welche|wieviele|viele|offene?) /) && hat(q, / (tun|machen|erledigen|aufgabe\w*|ansteht|los|dran|heute) /) && nur(/^(tun|machen|erledigen|aufgabe\w*|ansteht|steht|los|dran|heute|offen\w*|naechstes)$/)) {
    const t = tagesAufgaben(w.tasks, tag), n = t.heute || t.offen;
    return [{ id: 'f-tag', title: n ? `${mehr(n, 'Aufgabe', 'Aufgaben')} ${t.heute ? 'für heute' : 'offen'}` : 'Alles erledigt', subtitle: t.zeilen.slice(0, 2).map((z) => z.t.title).join(', ') || undefined, ziel: { art: 'welt', welt: 'heute' } }];
  }
  return [];
}
