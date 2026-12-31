/**
 * Questions typed into the search: "wann ist der Druck fertig", "wieviel petg", "asa trocknen", "welches Material für draußen".
 * The answer stands on top of the list, in words; choosing it leads to the thing. Nothing here reckons anew: the numbers are
 * those of the worlds (laeufe, einkaufsbedarf, werkstattwetter, tagesAufgaben …). At most two answers (a question about the past: a
 * line with the count and the newest prints and finished projects of that time, src/lib/zeitsuche.ts), none when the words are no
 * question the workshop can answer. Pure, no store and no React (scripts/suchfragen-test.mjs).
 */
import type { Appointment, Device, PrintJob, Project, ShoppingItem, Spool, Task, WeatherData } from '../types';
import { DRYING_PROFILES } from '../types';
import { fehlend } from './bedarf';
import { einkaufsbedarf } from './einkauf';
import { druckhistorie } from './druckplan';
import { fmtGrams, fmtTime, fold, kurzTag, mehr, resultLabel } from './format';
import { ansteht, tagesAufgaben } from './heuteplan';
import { MATERIALWERTE, rat, vonMaterial, type Zweck } from './materialrat';
import { trockenprofile } from './rollenform';
import { freiGramm, imRegal } from './rollensuche';
import { gehtAus, kurzeDauer, laeufe, wartungsTermine, type Meldung } from './tagwerk';
import { draussenAntwort, luftAntwort } from './werkstattwetter';
import { jetztWerte, regenAussicht } from './wetterlage';
import { zeitfrage } from './zeitsuche';

export type Antwortziel = { art: 'druck'; printId: string } | { art: 'rolle'; spoolId: string } | { art: 'geraet'; deviceId: string } | { art: 'projekt'; projectId: string } | { art: 'termin'; terminId: string }
  | { art: 'welt'; welt: 'druck' | 'material' | 'heute' | 'wetter' | 'archiv' } | { art: 'rat'; zweck: Zweck };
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
/** "letzter Druck", "Jänner", "was habe ich vor drei Wochen gedruckt": the prints and the finished projects of that time, the newest first. */
function damals(w: Fragewelt, frage: string, now: number): Suchantwort[] | undefined {
  const z = zeitfrage(frage, now, FRAGEWOERTER); if (!z) return undefined;
  const heisst = (...namen: (string | undefined)[]) => { const k = klar(namen.filter(Boolean).join(' ')); return z.rest.every((x) => k.includes(x)); }, drin = (at: number) => Number.isFinite(at) && (!z.zeit || (at >= z.zeit.von && at < z.zeit.bis));
  const projekt = new Map(w.projects.filter((p) => !p.deletedAt).map((p) => [p.id, p]));
  const drucke = z.nach === 'projekt' ? [] : druckhistorie(w.prints, now).rows.filter((x) => !x.job.ignored && drin(x.at) && heisst(x.job.name, projekt.get(x.job.projectId ?? '')?.name))
    .map(({ job, at, result }) => ({ at, a: { id: `f-damals-${job.id}`, title: job.name, subtitle: [`${kurzTag(new Date(at).toISOString(), new Date(now))} ${fmtTime(new Date(at))}`, result === 'offen' ? 'gedruckt' : result === 'abgebrochen' ? 'abgebrochen' : resultLabel(result), w.devices.find((d) => d.id === job.printerId)?.name].filter(Boolean).join(', '), ziel: { art: 'druck' as const, printId: job.id } } }));
  const fertig = z.nach === 'druck' ? [] : [...projekt.values()].filter((p) => p.archivedAt && drin(Date.parse(p.archivedAt)) && heisst(p.name))
    .map((p) => ({ at: Date.parse(p.archivedAt!), a: { id: `f-damals-${p.id}`, title: p.name, subtitle: `Projekt fertig am ${kurzTag(p.archivedAt!, new Date(now))}`, ziel: { art: 'projekt' as const, projectId: p.id } } }));
  const alle = [...drucke, ...fertig].sort((a, b) => b.at - a.at).map((x) => x.a);
  // words that name nothing of that time: it was no question ("5.1. Müll hinausbringen")
  if (!alle.length) return z.rest.length ? undefined : [{ id: 'f-damals', title: z.zeit ? `${z.zeit.wort}: ${z.nach === 'druck' ? 'kein Druck' : z.nach === 'projekt' ? 'kein Projekt fertig' : 'kein Druck, kein Projekt fertig'}` : z.nach === 'projekt' ? 'Noch ist kein Projekt fertig' : 'Noch ist nichts gedruckt', ziel: { art: 'welt', welt: z.nach === 'projekt' ? 'archiv' : 'druck' } }];
  if (!z.zeit) return alle.slice(0, 3);
  const zahl = [drucke.length ? mehr(drucke.length, 'Druck', 'Drucke') : '', fertig.length ? `${mehr(fertig.length, 'Projekt', 'Projekte')} fertig` : ''].filter(Boolean).join(', ');
  return alle.length === 1 ? alle : [{ id: 'f-damals', title: `${z.zeit.wort}: ${zahl}`, subtitle: alle.length > NENNT ? `Die letzten ${NENNT} stehen darunter` : undefined, ziel: { art: 'welt', welt: drucke.length ? 'druck' : 'archiv' } }, ...alle.slice(0, NENNT)];
}

export function antworten(w: Fragewelt, frage: string, now: number): Suchantwort[] {
  const q = klar(frage), vorbei = damals(w, frage, now); if (vorbei) return vorbei;
  if (q.length < 3) return [];
  const worte = q.split(' '), tag = new Date(now), out: Suchantwort[] = [], regal = imRegal(w.spools);
  const nur = (r: RegExp) => worte.every((x) => FRAGEWOERTER.has(x) || r.test(x));
  // a material named: one the workshop has, or one the app knows; and the colour that goes with it
  const namen = [...new Set([...regal.map((s) => klar(s.material).split(' ')[0]), ...Object.keys(MATERIALWERTE).map((m) => m.toLowerCase())])].filter(Boolean);
  const nylon = worte.includes('nylon'), mat = worte.find((x) => namen.includes(x)) ?? (nylon ? 'pa' : undefined);
  const farbe = worte.find((x) => FARBEN.test(x))?.replace(/(es|er|en|e)$/, '');
  const rollen = (mat || farbe ? (mat ? vonMaterial(regal, mat.toUpperCase()) : regal).filter((s) => !farbe || klar(`${s.label} ${s.colorName}`).includes(farbe)) : []).sort((a, b) => freiGramm(b) - freiGramm(a));
  const M = mat ? mat.toUpperCase() : '', name = [M, farbe ? (farbe.charAt(0).toUpperCase() + farbe.slice(1)).replace('ss', 'ß').replace('ue', 'ü') : ''].filter(Boolean).join(' ');

  // ---- drying ----
  if (hat(q, / (trockn\w*|getrocknet|trocken\w*|feucht\w*) /) && !hat(q, / (wetter|luft|luftfeuchte|draussen) /)) {
    const laeuft = w.tasks.filter((t) => t.kind === 'trocknung' && t.spoolId && !t.done && !t.skipped && t.due && (!rollen.length || rollen.some((s) => s.id === t.spoolId)));
    for (const t of laeuft.slice(0, 1)) { const s = w.spools.find((x) => x.id === t.spoolId), rest = (Date.parse(t.due!) - now) / 60_000; if (s) out.push({ id: 'f-trocknet', title: rest > 0 ? `${s.label} trocknet noch ${kurzeDauer(rest)}` : `${s.label} ist fertig getrocknet`, subtitle: rest > 0 ? `fertig ${fmtTime(new Date(t.due!))}` : 'Aus dem Trockner holen', ziel: { art: 'rolle', spoolId: s.id } }); }
    if (mat) {
      const p = trockenprofile(M, DRYING_PROFILES)[0], s = rollen.find((x) => !laeuft.some((t) => t.spoolId === x.id));
      if (s) out.push({ id: 'f-trocknen', title: p ? `${M} trocknen: ${p.temp} °C, ${p.hours} h` : `${s.label} trocknen`, subtitle: p ? `${s.label} öffnen` : 'Temperatur und Zeit stehen auf der Rolle', ziel: { art: 'rolle', spoolId: s.id } });
      else if (p && !out.length) out.push({ id: 'f-trocknen', title: `${M} trocknen: ${p.temp} °C, ${p.hours} h`, subtitle: 'Keine Rolle davon im Regal', ziel: { art: 'welt', welt: 'material' } });
    }
    if (out.length) return out.slice(0, 2);
  }
  // ---- shopping ----
  if (hat(q, / (einkauf\w*|kaufen|nachkaufen|besorgen|bestellen|knapp|leer|geht aus|ausgeht) /) && !mat && !farbe) {
    const wenig = gehtAus(regal).filter((s) => s.remainingGrams >= 0.5), { vorschlaege, unterwegs } = einkaufsbedarf(fehlend(w.projects, w.spools, w.prints), wenig.map((rolle) => ({ rolle, frei: freiGramm(rolle) })), w.shopping, now, regal.map((rolle) => ({ rolle, frei: freiGramm(rolle) }))), offen = w.shopping.filter((x) => !x.done);
    const n = vorschlaege.length + offen.length;
    if (!n && unterwegs.length) return [{ id: 'f-einkauf', title: `${unterwegs[0].rolle.label} ist besorgt`, subtitle: 'Die neue Rolle fehlt noch im Regal', ziel: { art: 'welt', welt: 'material' } }];
    return [{ id: 'f-einkauf', title: n ? `Einkauf: ${mehr(n, 'Eintrag', 'Einträge')}` : 'Nichts ist knapp', subtitle: [...vorschlaege.map((b) => (b.art === 'fehlt' ? `${b.rolle.label}, ${fmtGrams(b.gramm)} fehlen` : `${b.rolle.label} fast leer`)), ...offen.map((x) => x.title)].slice(0, 3).join(', ') || 'Auch die Einkaufsliste ist leer', ziel: { art: 'welt', welt: 'material' } }];
  }
  // ---- from which heat a material gives way ----
  if (mat && MATERIALWERTE[M] && hat(q, / (weich|schmilzt|verformt|hitzefest) /) && hat(q, / (wann|ab|grad|temperatur|wieviel|viel) /) && !hat(q, / (duese|bett|drucken) /))
    return [{ id: 'f-weich', title: `${M} wird ab etwa ${MATERIALWERTE[M].weich} °C weich`, subtitle: 'Richtwert, mehr unter „Wird warm“', ziel: { art: 'rat', zweck: 'hitze' } }];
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
