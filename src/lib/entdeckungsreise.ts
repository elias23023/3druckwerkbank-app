import type { WorldId } from '../types';

type Worte = { text: string; tipp: string };
type Station = Worte & {
  ziel: WorldId | 'tag' | 'ideen' | 'studio';
  titel: string;
  /** said instead while the island has nothing of its own to show yet: what will stand there, never a thing to open that is not there */
  leer?: Worte;
};

/** An invitation, never a checklist. No step requires creating a project, pairing hardware or switching workshops. */
export const stationen: readonly Station[] = [
  {
    ziel: 'tag', titel: 'Im ersten Licht',
    text: 'Deine Tageskarte begrüßt dich. Der Sonnenbogen zeigt dir, wie lange es noch hell bleibt.',
    tipp: 'Fehlt die Sonne? Wähle in den Einstellungen einen Ort für Wetter und Tageslicht.',
  },
  {
    ziel: 'ideen', titel: 'Das Ideenfenster',
    text: 'Mit „Idee festhalten“ beginnst du ein Projekt. Eine kleine Idee und ein Name reichen.',
    tipp: 'Sobald es etwas zu erzählen gibt, kannst du die Karte vom Spruch zum Tagwerk umdrehen.',
  },
  {
    ziel: 'heute', titel: 'Heute',
    text: 'Auf der Insel mit der Uhr findest du die Aufgaben und Termine, die als Nächstes anstehen.',
    tipp: 'Mit „Leise Zeiten“ in den Einstellungen pausiert die Zahl am Blitz. Hinweise bleiben lesbar.',
  },
  {
    ziel: 'projekte', titel: 'Projekte',
    text: 'Jedes Projekt bekommt seine eigene Insel. Dort sammelst du Aufgaben, Notizen und Versionen.',
    tipp: 'Unter „Dateien“ kannst du ein STL-Modell auf diesem Gerät drehen und vergrößern.',
  },
  {
    ziel: 'druck', titel: '3D-Druck',
    text: 'Im Druckplan siehst du, was in der Reihe wartet, und die bisherigen Ergebnisse. Die Zeiten sind Schätzungen.',
    tipp: 'Öffne ein Gerät für die Wartung. Die Reise selbst gibt deinem Drucker keine Befehle.',
    leer: {
      text: 'Hier steht bald dein Drucker. Dann siehst du, was er tut und was als Nächstes dran ist.',
      tipp: 'Die App gibt deinem Drucker keine Befehle. Das Ergebnis eines Drucks buchst du selbst.',
    },
  },
  {
    ziel: 'material', titel: 'Material',
    text: 'Hier wohnen deine Filamentrollen. Prüfe den Bestand, bevor du den nächsten Druck planst.',
    tipp: 'Öffne eine gespeicherte Rolle. Ihr QR-Etikett führt dich später direkt zu dieser Rolle.',
    leer: {
      text: 'Hier wohnen bald deine Filamentrollen. Du siehst, was da ist und was knapp wird.',
      tipp: 'Jede Rolle bekommt ein QR-Etikett. Es führt dich später direkt zu ihr.',
    },
  },
  {
    ziel: 'wetter', titel: 'Wetter',
    text: 'Sieh nach, wann die Sonne am kräftigsten scheint. Die Solarplanung hilft bei der Wahl der Druckzeit.',
    tipp: 'Das Solarfenster ist eine Schätzung. Verbrauchswerte aus einer Messung kannst du getrennt eintragen.',
  },
  {
    ziel: 'archiv', titel: 'Archiv',
    text: 'Dein Werkstattjahrbuch sammelt besondere Momente. Wähle ein Jahr und öffne eine Erinnerung.',
    tipp: 'Die Statistik zeigt dir deine Druckmonate. Das Jahrbuch wächst mit deinen Projekten.',
    leer: {
      text: 'Fertige Projekte legst du hier ab. Dein Werkstattjahrbuch wächst mit ihnen.',
      tipp: 'Die Statistik im Jahrbuch zeigt dir später deine Druckmonate.',
    },
  },
  {
    ziel: 'studio', titel: 'Dein Glas',
    text: 'Unter „Startseite & Designprofile“ wählst du deinen Lichtsaum und deine Lieblingsinsel.',
    tipp: 'Drei Profile bleiben in diesem Browser. Die Reise kannst du in den Einstellungen jederzeit neu starten.',
  },
];

export function reiseSchritt(index: number) {
  return Number.isInteger(index) && index >= 0 && index < stationen.length ? index : null;
}

/**
 * What a station says in this workshop. Three islands have nothing of their own in a new workshop: 3D-Druck without a
 * printer, Material without a spool, Archiv without an archived project. There the station says what will stand there
 * (`leer`). Everywhere else, and in the example, its own words.
 */
export function stationsText(ort: Station, w: { devices: readonly { kind: string }[]; spools: readonly unknown[]; projects: readonly { archivedAt?: string; deletedAt?: string }[] }): Worte {
  const da = ort.ziel === 'druck' ? w.devices.some((d) => d.kind === 'drucker')
    : ort.ziel === 'material' ? w.spools.length > 0
    : ort.ziel !== 'archiv' || w.projects.some((p) => p.archivedAt && !p.deletedAt);
  return da || !ort.leer ? ort : ort.leer;
}
