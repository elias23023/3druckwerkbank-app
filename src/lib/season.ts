/** Seasons (meteorological: Mär–Mai, Jun–Aug, Sep–Nov, Dez–Feb) with everything the scene and the worlds need. */
export type Season = 'fruehling' | 'sommer' | 'herbst' | 'winter';
export type SeasonSetting = 'auto' | Season;
export const SEASONS: Season[] = ['fruehling', 'sommer', 'herbst', 'winter'];

export function seasonOf(date: Date): Season {
  const m = date.getMonth(); // 0 = Jan
  if (m >= 2 && m <= 4) return 'fruehling';
  if (m >= 5 && m <= 7) return 'sommer';
  if (m >= 8 && m <= 10) return 'herbst';
  return 'winter';
}

/** Start of the next season (local time). */
export function nextSeasonStart(date: Date): Date {
  const m = date.getMonth(); const y = date.getFullYear();
  const starts = [2, 5, 8, 11]; // Mar, Jun, Sep, Dec
  const next = starts.find((s) => s > m);
  return next !== undefined ? new Date(y, next, 1) : new Date(y + 1, 2, 1);
}

/** Calendar days until the next season begins, counted from midnight to midnight: the same number all day long and never 0 (on the
 *  last day of a season it is 1). Rounding, because one of the days between may have 23 or 25 hours. */
export function daysUntilNextSeason(date: Date): number {
  return Math.round((nextSeasonStart(date).getTime() - new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime()) / 86400000);
}

/** The same said in words, for the card of the day and the weather page: "Frühling in 60 Tagen", on the last day "Frühling beginnt morgen". */
export function naechsteJahreszeit(date: Date): string {
  const n = daysUntilNextSeason(date), name = SEASON_META[seasonOf(nextSeasonStart(date))].label;
  return n === 1 ? `${name} beginnt morgen` : `${name} in ${n} Tagen`;
}

/** The tip of the day for this season: one of its tips, a new one every day. */
export function tippDesTages(season: Season, date: Date): string {
  const tips = SEASON_META[season].tips;
  return tips[Math.round(new Date(date.getFullYear(), date.getMonth(), date.getDate(), 12).getTime() / 86400000) % tips.length];
}

export interface SeasonMeta {
  label: string; next: string; particles: 'petal' | 'pollen' | 'leaf' | 'flake';
  /** CSS filter for the islands (vegetation mood) and the scene tint */
  islandFilter: string; tint: string;
  /** workshop tips for 3D printing in this season (at most 58 letters each: one line in the panel on the weather page) */
  tips: string[];
  /** one line for the start world */
  motto: string;
}

export const SEASON_META: Record<Season, SeasonMeta> = {
  fruehling: {
    label: 'Frühling', next: 'Sommer', particles: 'petal',
    islandFilter: 'saturate(1.1) hue-rotate(-4deg) brightness(1.03)',
    tint: 'linear-gradient(180deg, rgba(255,245,200,.0) 0%, rgba(200,255,180,.35) 70%, rgba(255,230,200,.45) 100%)',
    tips: ['Pollen und Staub: Lüfter und Luftfilter am Drucker prüfen.', 'Gartenprojekte planen: ASA oder PETG für Teile im Freien.', 'Längere Tage: Solarfenster auch am Nachmittag nutzen.'],
    motto: 'Aus Ideen wächst Neues.',
  },
  sommer: {
    label: 'Sommer', next: 'Herbst', particles: 'pollen',
    islandFilter: 'saturate(1.12) brightness(1.05)',
    tint: 'linear-gradient(180deg, rgba(255,230,160,.25) 0%, rgba(255,215,140,.2) 60%, rgba(255,200,120,.35) 100%)',
    tips: ['PLA-Teile nicht im Auto lassen, ab 55 °C verformen sie sich.', 'Werkstatt morgens lüften, Drucker nicht in die Sonne stellen.', 'Lange Tage: viele Solarstunden für große Drucke.'],
    motto: 'Lange Tage, große Drucke.',
  },
  herbst: {
    label: 'Herbst', next: 'Winter', particles: 'leaf',
    islandFilter: 'sepia(.22) hue-rotate(-10deg) saturate(1.15) brightness(1.02)',
    tint: 'linear-gradient(180deg, rgba(255,190,120,.1) 0%, rgba(255,160,80,.35) 65%, rgba(200,110,50,.45) 100%)',
    tips: ['Feuchte steigt: PETG, TPU und Nylon vorher trocknen.', 'Außenteile vor dem Frost montieren.', 'Solarfenster werden kurz: Drucke um die Mittagszeit legen.'],
    motto: 'Zeit für Projekte drinnen.',
  },
  winter: {
    label: 'Winter', next: 'Frühling', particles: 'flake',
    islandFilter: 'saturate(1.04) hue-rotate(5deg) brightness(1.05) contrast(1.03)',   // 2.12.: winter no longer takes the colour out of the islands (was saturate(.8): the owner found them pale)
    tint: 'linear-gradient(180deg, rgba(200,220,255,.3) 0%, rgba(220,235,255,.3) 60%, rgba(240,246,255,.45) 100%)',
    // (the third tip: cold air warmed to room temperature is dry, the weather page reckons it as "bei 20 °C drinnen n %"; the
    //  old wording "Heizungsluft hilft gegen Feuchte" read as if heating were a means against damp filament in any room)
    tips: ['Zugluft meiden: ABS und ASA im geschlossenen Gehäuse.', 'Kalte Werkstatt: Bett vorheizen, erste Schicht langsam.', 'Geheizte Luft ist trocken: Rollen im warmen Raum lagern.'],
    motto: 'Warm bleiben, weiterbauen.',
  },
};

export function resolveSeason(setting: SeasonSetting | undefined, date: Date): Season {
  return setting && setting !== 'auto' ? setting : seasonOf(date);
}
