// How the reckoning of a project is written (src/lib/buchung.ts, bilanzZeile): the formatters of the app, in one place for the
// opened project, the tab "Drucke" and the phone.
import { fmtDuration, fmtEur, fmtGrams } from '../lib/format';

export const BILANZ_FORMAT = { grams: fmtGrams, eur: fmtEur, hours: (h: number) => fmtDuration(h * 60) };
