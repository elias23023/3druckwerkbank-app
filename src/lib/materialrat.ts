/**
 * „Welches Material wofür?“: which filament suits a purpose, in one short reason each, and what speaks against another one.
 * General knowledge about the materials as reference values, not the data sheet of a maker (the sheet says so). Pure, no store, no
 * React (scripts/materialrat-test.mjs); shown by src/ui/Materialrat.tsx.
 */
export interface Werte { duese: string; bett: string; /** 1 to 5 */ fest: number; biegsam: number; wetter: number; /** softens from about this many degrees */ weich: number; satz: string }
export const MATERIALWERTE: Record<string, Werte> = {
  PLA: { duese: '190–230 °C', bett: '45–60 °C', fest: 3, biegsam: 1, wetter: 1, weich: 55, satz: 'Einfach und genau' },
  PETG: { duese: '230–260 °C', bett: '60–90 °C', fest: 4, biegsam: 2, wetter: 3, weich: 75, satz: 'Zäh und wasserfest' },
  ABS: { duese: '240–270 °C', bett: '90–110 °C', fest: 4, biegsam: 2, wetter: 2, weich: 95, satz: 'Hitzefest, verzieht sich gern' },
  ASA: { duese: '240–270 °C', bett: '90–110 °C', fest: 4, biegsam: 2, wetter: 5, weich: 95, satz: 'Wie ABS, dazu sonnenfest' },
  TPU: { duese: '210–240 °C', bett: '30–60 °C', fest: 2, biegsam: 5, wetter: 3, weich: 70, satz: 'Gummiartig, langsam drucken' },
  PA: { duese: '240–280 °C', bett: '70–100 °C', fest: 5, biegsam: 3, wetter: 2, weich: 100, satz: 'Sehr zäh, zieht schnell Feuchte' },
  PC: { duese: '260–300 °C', bett: '90–120 °C', fest: 5, biegsam: 2, wetter: 2, weich: 110, satz: 'Fest und hitzefest, schwierig zu drucken' },
};

export type Zweck = 'draussen' | 'biegsam' | 'hitze' | 'last' | 'deko' | 'essen';
export interface Rat { zweck: Zweck; wort: string; /** the best first */ gut: { m: string; warum: string }[]; nicht?: { m: string; warum: string; /** where "Nicht: <m> <warum>" makes no sentence */ satz?: string }; /** said above the answers, where a warning has to come first */ vorsicht?: string }
export const RAT: readonly Rat[] = [
  { zweck: 'draussen', wort: 'Draußen', gut: [{ m: 'ASA', warum: 'Hält Sonne und Regen über Jahre aus. Braucht einen geschlossenen Drucker.' }, { m: 'PETG', warum: 'Regen macht ihm nichts, pralle Sonne macht es mit der Zeit spröde.' }], nicht: { m: 'PLA', warum: 'wird in der Sommersonne weich und mit der Zeit brüchig' } },
  { zweck: 'biegsam', wort: 'Biegsam', gut: [{ m: 'TPU', warum: 'Gibt nach und kommt zurück: Dichtungen, Füße, Hüllen.' }, { m: 'PETG', warum: 'Federt, wenn es dünn ist: Clips und Laschen.' }], nicht: { m: 'PLA', warum: 'bricht, statt sich zu biegen' } },
  { zweck: 'hitze', wort: 'Wird warm', gut: [{ m: 'ASA', warum: 'Bleibt bis etwa 95 °C fest, auch in der Sonne und im Auto.' }, { m: 'ABS', warum: 'Bleibt bis etwa 95 °C fest. Braucht einen geschlossenen Drucker.' }, { m: 'PETG', warum: 'Bis etwa 70 °C, für vieles im Haus genug.' }], nicht: { m: 'PLA', warum: 'gibt ab etwa 55 °C nach' } },
  { zweck: 'last', wort: 'Muss halten', gut: [{ m: 'PETG', warum: 'Zäh: gibt nach, bevor es bricht. Gut für Halter und Winkel.' }, { m: 'ASA', warum: 'Fest und schlagzäh, auch bei Wärme.' }, { m: 'PLA', warum: 'Sehr steif, bricht aber schlagartig und gibt unter Dauerlast langsam nach.' }], nicht: { m: 'TPU', warum: 'gibt unter Last nach' } },
  { zweck: 'deko', wort: 'Deko & Alltag', gut: [{ m: 'PLA', warum: 'Druckt sich am leichtesten, mit den meisten Farben und feinen Details.' }, { m: 'PETG', warum: 'Wenn es feucht wird oder etwas aushalten soll.' }] },
  { zweck: 'essen', wort: 'Lebensmittel', vorsicht: 'Kein Druck ist von selbst lebensmittelecht: In den Rillen zwischen den Schichten bleiben Reste und Keime. Höchstens für kurze Berührung mit Trockenem, nie für Heißes, Feuchtes oder die Spülmaschine.',
    gut: [{ m: 'PETG', warum: 'Nur eine Sorte, die der Hersteller dafür freigibt, aus einer sauberen Edelstahldüse.' }, { m: 'PLA', warum: 'Dasselbe gilt hier. Verträgt kein heißes Wasser.' }], nicht: { m: 'ABS', warum: 'ist dafür nicht gedacht', satz: 'ABS und ASA sind dafür nicht gedacht' } },
];
export const rat = (z: Zweck): Rat => RAT.find((r) => r.zweck === z) ?? RAT[0];

/** The spools of a material: "PA" also has PA-CF, PA12 and PA6-GF, "TPU" also TPU95A, "PLA" also "PLA Matte" (never "PLAX"). */
export const vonMaterial = <T extends { material: string }>(rollen: readonly T[], m: string): T[] => rollen.filter((s) => { const x = s.material.trim().toUpperCase(); return x === m || (x.startsWith(m) && /^(?:\d{1,3}[A-Z]?)?(?![A-Z0-9])/.test(x.slice(m.length))); });

/** Fibres, metal, wood or glow powder in the plastic (named in the material or on the label). */
const GEFUELLT = /(?:^|[^A-Z])(?:CF|GF|KF|AF|WOOD|HOLZ|METALL?|GLOW|MARBLE|MARMOR|SPARKLE|GLITZER|GLITTER)(?![A-Z])|FASER|FIB(?:ER|RE)|CARBON(?!\s*(?:BLACK|SCHWARZ))|NACHTLEUCHT/;
/** The spools of a material for a purpose. A filled sort is stiff and sheds what is in it: never for food, never for something that shall bend. */
export const fuerZweck = <T extends { material: string; label?: string }>(rollen: readonly T[], m: string, z: Zweck): T[] => vonMaterial(rollen, m).filter((s) => !(z === 'essen' || z === 'biegsam') || !GEFUELLT.test(`${s.material} ${s.label ?? ''}`.toUpperCase()));

/** The purpose a project's place of use suggests; undefined when it says nothing about the material. */
export function zweckFuer(p: { areas: readonly string[] } | undefined): Zweck | undefined {
  const a = (p?.areas ?? []).join(' ').toLowerCase();
  return /garten|outdoor|balkon|terrasse/.test(a) ? 'draussen' : /fahrzeug|auto\b/.test(a) ? 'hitze' : undefined;
}
