/**
 * The tables of the forms: project types and areas, milestone and checklist templates, calibrations, the filament references,
 * drying profiles and the maker's colours. Only sheets and the search name them, so they stand here and not in src/types.ts,
 * which the main script carries: never hand them on from there, or they travel with every start again.
 */
import type { FilamentRef } from '../types';

export const PROJECT_TYPES = ['Reparatur / Ersatzteil', 'Halterung / Befestigung', 'Organizer / Aufbewahrung', 'Werkzeug / Hilfsmittel', 'Gehäuse / Elektronik', 'Mechanisches Bauteil', 'Prototyp / Testteil', 'Deko / Geschenk', 'Modell / Miniatur', 'Experiment / Neue Idee', 'Sonstiges / Universal'];
export const AREAS = ['Werkstatt', 'Garten & Outdoor', 'Haushalt', 'Elektronik & Smart Home', 'Fahrzeug & Mobilität', 'Büro & Arbeitsplatz', 'Hobby & Freizeit', 'Technik & Maschinen', 'Deko & Persönliches', 'Prototyping & Entwicklung', 'Schule / Lernen', 'Universal / Sonstiges'];
/** Milestone templates per project type (Nachtrag 9.2). */
export const MILESTONE_TEMPLATES: Record<string, string[]> = {
  default: ['Idee', 'Konstruktion', 'Testdruck', 'Anpassen', 'Finaldruck', 'Fertig'],
  'Reparatur / Ersatzteil': ['Schaden aufnehmen', 'Teil vermessen', 'Konstruktion', 'Testdruck', 'Passung prüfen', 'Finaldruck', 'Einbau'],
  'Halterung / Befestigung': ['Idee & Maße', 'Konstruktion', 'Testdruck', 'Klemmung/Passung', 'Finaldruck', 'Montage'],
  'Organizer / Aufbewahrung': ['Raster & Maße', 'Konstruktion', 'Probeeinsatz', 'Serie drucken', 'Einräumen'],
  'Gehäuse / Elektronik': ['Platine vermessen', 'Belüftung & Kabel', 'Konstruktion', 'Testdruck', 'Passung & Einbau', 'Finaldruck'],
  'Prototyp / Testteil': ['Idee', 'Schnellentwurf', 'Testdruck', 'Bewerten', 'Iteration', 'Entscheidung'],
  'Deko / Geschenk': ['Idee', 'Modell wählen/konstruieren', 'Druck', 'Nacharbeit & Finish', 'Fertig'],
};
/** Checklist templates (Fachübersicht 5). */
export const CHECKLISTS: Record<string, string[]> = {
  Druckvorbereitung: ['3D-Modell auf Fehler prüfen', 'Slicer-Einstellungen kontrollieren', 'Druckbett reinigen und ausrichten', 'Passendes Filament vorbereiten', 'Düse und Werkzeug kontrollieren', 'Freien, einsatzbereiten Drucker sicherstellen'],
  Druckstart: ['Druckdatei übertragen', 'Druck starten', 'Erste Schicht beobachten', 'Haftung kontrollieren', 'Voraussichtliches Druckende prüfen'],
  Nachbearbeitung: ['Abkühlen lassen', 'Sichere Entnahme', 'Stützen entfernen', 'Oberfläche bearbeiten', 'Reinigung', 'Bett und Düse kontrollieren', 'Qualitätsprüfung', 'Abschlussfotos'],
};
/** Calibration templates with historic reference times (Fachübersicht 13). */
export const CALIBRATIONS: { title: string; minutes: number }[] = [
  { title: 'Motorgeräuschunterdrückung', minutes: 16 }, { title: 'Vibrationskompensation', minutes: 4 }, { title: 'Automatische Bettnivellierung', minutes: 23 }, { title: 'Hochtemperatur-Bettnivellierung', minutes: 14 }, { title: 'Düsenversatz', minutes: 3.5 },
];
/** Filament product references from the master plan (historic values, not re-verified). */
export const FILAMENT_CATALOG: FilamentRef[] = [
  { product: 'Bambu Lab PETG HF', material: 'PETG', nozzle: '—', bed: '—', speed: '—', fan: '—', dry: '65 °C, 8 h (Produkt) / 12 h (Gerät)' },
  { product: 'Bambu Lab PLA Basic', material: 'PLA', nozzle: '—', bed: '—', speed: '—', fan: '—', dry: '45 °C, 12 h (Gerät)' },
  { product: 'Bambu Lab PLA Matte', material: 'PLA', nozzle: '—', bed: '—', speed: '—', fan: '—', dry: '45 °C, 12 h (Gerät)' },
  { product: 'eSUN PLA+ / PLA Pro', material: 'PLA', nozzle: '210–230', bed: '45–60', speed: 'bis 300', fan: '100 %', dry: '50 °C, 8–12 h' },
  { product: 'eSUN PLA Basic', material: 'PLA', nozzle: '210–230', bed: '45–60', speed: 'bis 300', fan: '100 %', dry: '50 °C, 8–12 h' },
  { product: 'eSUN PLA+HS', material: 'PLA', nozzle: '210–230', bed: '45–60', speed: 'bis 350', fan: '100 %', dry: '—' },
  { product: 'SUNLU PLA Meta', material: 'PLA', nozzle: '185–225', bed: '50–60', speed: '50–200', fan: '—', dry: '50 °C, Dauer unbekannt' },
  { product: 'SUNLU PLA+ 2.0', material: 'PLA', nozzle: '205–245', bed: '—', speed: '50–300', fan: '—', dry: '—' },
  { product: 'Prusament PLA', material: 'PLA', nozzle: '200–220', bed: '40–60', speed: '—', fan: '100 %', dry: '—' },
  { product: 'Prusament PETG', material: 'PETG', nozzle: '240–260', bed: '70–90', speed: '—', fan: '50 %', dry: '—' },
  { product: 'Prusament PLA High Speed', material: 'PLA', nozzle: '190–230', bed: '40–60', speed: '—', fan: '—', dry: '—' },
  { product: 'Polymaker PolyTerra PLA', material: 'PLA', nozzle: '190–230', bed: '25–50', speed: '50–300', fan: 'ein', dry: '55 °C, 6 h' },
  { product: 'Polymaker PETG', material: 'PETG', nozzle: '240–260', bed: '60–70', speed: 'bis 300', fan: '20–60 %', dry: '—' },
  { product: 'Polymaker PolyLite PETG', material: 'PETG', nozzle: '230–240', bed: '70–80', speed: '30–50', fan: '20 %', dry: '—' },
  { product: 'Overture PLA Professional', material: 'PLA', nozzle: '190–230', bed: '—', speed: '—', fan: '—', dry: '—' },
  { product: 'Overture PETG', material: 'PETG', nozzle: '230–250', bed: '80–90', speed: '—', fan: '30–50 %', dry: '65 °C, 7 h' },
];
export const DRYING_PROFILES: { name: string; temp: number; hours: number; note?: string }[] = [
  { name: 'PLA Basic', temp: 45, hours: 12 }, { name: 'PLA Matte', temp: 45, hours: 12 }, { name: 'PLA-CF', temp: 45, hours: 12 }, { name: 'PETG Basic', temp: 65, hours: 12 }, { name: 'PETG HF', temp: 65, hours: 12 }, { name: 'PETG Matte', temp: 65, hours: 12 }, { name: 'PETG-CF', temp: 65, hours: 12 }, { name: 'TPU for AMS', temp: 65, hours: 12, note: 'Im AMS wird es vielleicht nicht ganz trocken.' }, { name: 'Support For PLA/PETG', temp: 60, hours: 12 },
];
/** Colours as the maker names them (each belongs to a material); the twelve plain colours of the form are FARBKACHELN in src/lib/rollenform.ts. */
export const COLOR_REFS: { material: string; name: string; hex: string }[] = [
  { material: 'PETG', name: 'PETG HF Yellow', hex: '#FFD00B' }, { material: 'PETG', name: 'PETG HF Orange', hex: '#F75403' }, { material: 'PETG', name: 'PETG HF Green', hex: '#00AE42' }, { material: 'PETG', name: 'PETG HF Red', hex: '#EB3A3A' }, { material: 'PETG', name: 'PETG HF Blue', hex: '#002E96' }, { material: 'PETG', name: 'PETG HF Black', hex: '#000000' }, { material: 'PETG', name: 'PETG HF White', hex: '#FFFFFF' },
  { material: 'PLA', name: 'PLA Marble White Marble', hex: '#F7F3F0' }, { material: 'PLA', name: 'PLA Marble Red Granite', hex: '#AD4E38' }, { material: 'ABS', name: 'ABS Beige', hex: '#DFD1A7' }, { material: 'ABS', name: 'ABS Lavender', hex: '#7248BD' }, { material: 'ABS', name: 'ABS Olive', hex: '#789D4A' }, { material: 'ABS', name: 'ABS Tangerine Yellow', hex: '#FFC72C' }, { material: 'ABS', name: 'ABS Azure', hex: '#489FDF' },
];
