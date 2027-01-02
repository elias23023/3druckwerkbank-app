import { fuell } from '../ui/lichtspur';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useStore, availableGrams } from '../store';
import { Sheet } from '../ui/Sheet';
import { Sofortwahl } from '../ui/Sofortwahl';
import { Field, Seg } from '../ui/Glass';
import { AREAS, PROJECT_TYPES, MILESTONE_TEMPLATES } from '../lib/tabellen';
import type { LibraryIsland, Project } from '../types';
import { id, nowIso, fmtGrams, fmtNum } from '../lib/format';
import { weltAuswahl, weltVorwahl } from '../lib/projektwelt';
import { islandSrc, ISLAND_META, FRAME_BOX } from '../scene/Island';
import { navigate } from '../router';
import { IFlag, ITrash, IArrowR, IArrowL } from '../ui/Icons';
import { modellAdresse } from '../lib/projektmappe';
import { useProjectPhotos } from './useProjectPhotos';

type Draft = Pick<Project, 'name' | 'description' | 'type' | 'areas' | 'tags' | 'priority' | 'difficulty' | 'island' | 'requiredSpools' | 'plannedHours' | 'plannedStart' | 'plannedEnd' | 'difficultyReason' | 'modelUrl' | 'modelLicence'> & { customType?: string; customArea?: string; printerId?: string; photoDataUrl?: string; /** the stored draft had a picture that could not be kept (a draft holds no pictures) */ pictureDropped?: boolean;
  /** the island world was chosen by hand / the world the form chose by itself: both steer the assistant only, travel with the draft and are never saved with the project */ weltSelbst?: boolean; weltAuto?: string };
const blank = (): Draft => ({ name: '', description: '', type: '', areas: [], tags: [], priority: 2, difficulty: 2, island: { kind: 'bibliothek', libraryId: 'ideen', frame: { ratio: 'quer', offsetX: 0, offsetY: 0, zoom: 1, style: 'holz' } }, requiredSpools: [], plannedHours: undefined });
const TYPE_HINT: Record<string, string> = { 'Reparatur / Ersatzteil': 'Etwas Kaputtes wieder nutzbar machen', 'Halterung / Befestigung': 'Perfekt angepasst, überall einsetzbar', 'Organizer / Aufbewahrung': 'Ordnung für Schublade und Werkbank', 'Werkzeug / Hilfsmittel': 'Helfer für die Werkstatt', 'Gehäuse / Elektronik': 'Schützen, ordnen, möglich machen', 'Mechanisches Bauteil': 'Zahnräder, Lager, Gelenke', 'Prototyp / Testteil': 'Schnell ausprobieren', 'Deko / Geschenk': 'Schönes für dich und andere', 'Modell / Miniatur': 'Maßstab und Details', 'Experiment / Neue Idee': 'Etwas noch nie Gedrucktes', 'Sonstiges / Universal': 'Passt in keine Schublade' };
/** `own`: the island was painted for exactly this project type (art-*) or this area (bereich-*); it then comes first. */
const LIB: { id: LibraryIsland; name: string; hint: string; types: string[]; areas: string[]; own?: 'type' | 'area' }[] = [
  { id: 'art-halterung', name: 'Halterungen', hint: 'Lochwand, Eckwinkel-Gestell, Messschieber', types: ['Halterung / Befestigung'], areas: [], own: 'type' },
  { id: 'art-gehaeuse', name: 'Gehäusebau', hint: 'Glashütte mit Messplatz, Gehäuse auf dem Steintisch', types: ['Gehäuse / Elektronik'], areas: [], own: 'type' },
  { id: 'art-organizer', name: 'Aufbewahrung', hint: 'Regal mit Kisten, Sortierkästen, Seerosenteich', types: ['Organizer / Aufbewahrung'], areas: [], own: 'type' },
  { id: 'art-reparatur', name: 'Reparatur', hint: 'Reparaturhütte mit Zahnrädern, Steinbrücke', types: ['Reparatur / Ersatzteil'], areas: [], own: 'type' },
  { id: 'bereich-werkstatt', name: 'Werkstatt am Bach', hint: 'Werkzeugwand, Standbohrmaschine, alte Eiche', types: [], areas: ['Werkstatt'], own: 'area' },
  { id: 'bereich-garten', name: 'Garten & Outdoor', hint: 'Gewächshaus, Hochbeete, Seerosenteich', types: [], areas: ['Garten & Outdoor'], own: 'area' },
  { id: 'bereich-haushalt', name: 'Haushalt', hint: 'Steinhaus mit Küche, Pergola, Kräuterbeet', types: [], areas: ['Haushalt'], own: 'area' },
  { id: 'bereich-smarthome', name: 'Smart Home', hint: 'Gartenstudio mit Solardach, Leuchten, Sensor', types: [], areas: ['Elektronik & Smart Home'], own: 'area' },
  { id: 'bereich-technik', name: 'Technik & Maschinen', hint: 'Wasserrad, Drehbank, Maschinenteile', types: [], areas: ['Technik & Maschinen'], own: 'area' },
  { id: 'werkstatt', name: 'Werkstatt', hint: 'Werkbank, Drucker, Werkzeuge', types: ['Werkzeug / Hilfsmittel', 'Mechanisches Bauteil', 'Reparatur / Ersatzteil', 'Organizer / Aufbewahrung'], areas: ['Werkstatt', 'Technik & Maschinen'] },
  { id: 'elektronik', name: 'Elektronik', hint: 'Platinen, Gehäuse, Sensoren', types: ['Gehäuse / Elektronik', 'Prototyp / Testteil'], areas: ['Elektronik & Smart Home', 'Prototyping & Entwicklung'] },
  { id: 'ideen', name: 'Ideen', hint: 'Skizzen, Pläne, Neues', types: ['Experiment / Neue Idee', 'Deko / Geschenk', 'Modell / Miniatur', 'Halterung / Befestigung'], areas: ['Hobby & Freizeit', 'Deko & Persönliches', 'Schule / Lernen', 'Haushalt', 'Garten & Outdoor'] },
  { id: 'heute', name: 'Terrasse mit Ring', hint: 'Holzring, Bank, Teich, Gartenhaus', types: ['Deko / Geschenk', 'Sonstiges / Universal'], areas: ['Deko & Persönliches', 'Haushalt'] },
  { id: 'projekte', name: 'Werkstatthütte', hint: 'Hütte, Zeichentisch, Brücke am Bach', types: ['Mechanisches Bauteil', 'Werkzeug / Hilfsmittel', 'Organizer / Aufbewahrung'], areas: ['Werkstatt'] },
  { id: 'druck', name: 'Druckpavillon', hint: 'Zwei Drucker unter Glasdach, Teich', types: ['Prototyp / Testteil', 'Mechanisches Bauteil'], areas: ['Werkstatt', 'Prototyping & Entwicklung'] },
  { id: 'material', name: 'Materiallager', hint: 'Rollenregal, Trockenhaus, Bachlauf', types: ['Organizer / Aufbewahrung'], areas: ['Werkstatt'] },
  { id: 'wetter', name: 'Wetterstation', hint: 'Kuppel, Wettermast, Wasserfall', types: ['Gehäuse / Elektronik', 'Experiment / Neue Idee'], areas: ['Garten & Outdoor', 'Elektronik & Smart Home', 'Technik & Maschinen'] },
  { id: 'archiv', name: 'Galerie', hint: 'Rundbau mit Vitrinen, Seerosenteich', types: ['Deko / Geschenk', 'Modell / Miniatur'], areas: ['Deko & Persönliches', 'Hobby & Freizeit'] },
  { id: 'drucker', name: 'Druckerplatz', hint: 'Drucker auf der Werkbank', types: ['Prototyp / Testteil', 'Mechanisches Bauteil', 'Reparatur / Ersatzteil', 'Werkzeug / Hilfsmittel'], areas: ['Werkstatt', 'Prototyping & Entwicklung'] },
  { id: 'projekt-garten', name: 'Garten', hint: 'Hochbeet, Gewächshaus, Sensor', types: ['Halterung / Befestigung', 'Gehäuse / Elektronik'], areas: ['Garten & Outdoor'] },
  { id: 'projekt-haushalt', name: 'Küche & Haushalt', hint: 'Küchenzeile, Organizer', types: ['Organizer / Aufbewahrung', 'Reparatur / Ersatzteil', 'Halterung / Befestigung'], areas: ['Haushalt'] },
  { id: 'projekt-fahrzeug', name: 'Fahrzeug', hint: 'Garage, Rad, Ersatzteile', types: ['Reparatur / Ersatzteil', 'Halterung / Befestigung', 'Mechanisches Bauteil'], areas: ['Fahrzeug & Mobilität'] },
  { id: 'projekt-buero', name: 'Büro', hint: 'Schreibtisch, Monitorständer', types: ['Organizer / Aufbewahrung', 'Halterung / Befestigung'], areas: ['Büro & Arbeitsplatz', 'Schule / Lernen'] },
  { id: 'projekt-hobby', name: 'Hobby', hint: 'Spiele, Kamera, Gitarre', types: ['Deko / Geschenk', 'Modell / Miniatur', 'Experiment / Neue Idee'], areas: ['Hobby & Freizeit'] },
  { id: 'projekt-technik', name: 'Technik', hint: 'Motor, Getriebe, Schraubstock', types: ['Mechanisches Bauteil', 'Werkzeug / Hilfsmittel', 'Prototyp / Testteil'], areas: ['Technik & Maschinen'] },
  { id: 'projekt-deko', name: 'Deko', hint: 'Vasen, Lampe, Geschenke', types: ['Deko / Geschenk'], areas: ['Deko & Persönliches'] },
  { id: 'projekt-modell', name: 'Modellbau', hint: 'Miniaturen, Lupe, Vitrine', types: ['Modell / Miniatur'], areas: ['Hobby & Freizeit'] },
  { id: 'haus', name: 'Haus & Bauen', hint: 'Alpenhaus mit Gerüst', types: ['Reparatur / Ersatzteil', 'Halterung / Befestigung'], areas: ['Haushalt', 'Garten & Outdoor'] },
  { id: 'vitrine', name: 'Sammlung', hint: 'Offenes Miniaturarchiv', types: ['Modell / Miniatur', 'Deko / Geschenk'], areas: ['Hobby & Freizeit', 'Deko & Persönliches'] },
  { id: 'druckhuette', name: 'Druckhütte', hint: 'Drucker mit Spulen auf Fels', types: ['Prototyp / Testteil', 'Gehäuse / Elektronik'], areas: ['Prototyping & Entwicklung'] },
  { id: 'pergola', name: 'Pergola-Garten', hint: 'Hochbeete, Pergola, Brunnen', types: ['Halterung / Befestigung', 'Deko / Geschenk'], areas: ['Garten & Outdoor'] },
  { id: 'holz', name: 'Holzwerkstatt', hint: 'Hobelbank, Bretter, Sägen', types: ['Werkzeug / Hilfsmittel', 'Mechanisches Bauteil'], areas: ['Werkstatt'] },
  { id: 'it', name: 'Computerstudio', hint: 'Schreibtisch, Monitore, Kuppel', types: ['Gehäuse / Elektronik', 'Organizer / Aufbewahrung'], areas: ['Büro & Arbeitsplatz', 'Elektronik & Smart Home'] },
  { id: 'labor', name: 'Elektroniklabor', hint: 'Oszilloskop, Lötplatz', types: ['Gehäuse / Elektronik', 'Prototyp / Testteil'], areas: ['Elektronik & Smart Home'] },
  { id: 'spulen', name: 'Spulenlager', hint: 'Regal voller Filamentspulen', types: ['Organizer / Aufbewahrung'], areas: ['Werkstatt'] },
  { id: 'solar', name: 'Solarpavillon', hint: 'Solarpanel, Wechselrichter', types: ['Gehäuse / Elektronik', 'Halterung / Befestigung'], areas: ['Elektronik & Smart Home', 'Garten & Outdoor'] },
  { id: 'metall', name: 'Metallwerkstatt', hint: 'Drehbank, Schraubstock', types: ['Mechanisches Bauteil', 'Werkzeug / Hilfsmittel'], areas: ['Technik & Maschinen'] },
  { id: 'atelier', name: 'Atelier', hint: 'Skizzen, Zeichentisch', types: ['Experiment / Neue Idee', 'Deko / Geschenk'], areas: ['Deko & Persönliches', 'Schule / Lernen'] },
  { id: 'observatorium', name: 'Observatorium', hint: 'Kuppel, Wettermast, Teich', types: ['Experiment / Neue Idee', 'Gehäuse / Elektronik'], areas: ['Garten & Outdoor', 'Technik & Maschinen'] },
  { id: 'planung', name: 'Planungsgarten', hint: 'Leuchtring auf der Terrasse', types: ['Sonstiges / Universal'], areas: ['Deko & Persönliches'] },
  { id: 'garten-ring', name: 'Garten mit Ring', hint: 'Bank, Baum, Ring, Hütte', types: ['Sonstiges / Universal'], areas: ['Garten & Outdoor'] },
  { id: 'pavillon', name: 'Werkstatt-Pavillon', hint: 'Hütte mit Eichenpavillon', types: ['Mechanisches Bauteil'], areas: ['Werkstatt'] },
  { id: 'rahmen', name: 'Eigenes Bild', hint: 'Insel mit Holztafel', types: [], areas: [] },
  { id: 'staffelei', name: 'Eigenes Bild', hint: 'Rahmen auf der Staffelei', types: [], areas: [] },
];
/** the two frames for an own picture are no worlds to choose from */
const KEINE_WELT = ['rahmen', 'staffelei'];
/** the height of a text field follows what it holds (where the browser cannot do it by itself: field-sizing in projektform.css) */
const textRows = (t: string) => Math.min(10, Math.max(3, t.split('\n').reduce((n, l) => n + Math.max(1, Math.ceil(l.length / 40)), 0)));

export function ProjektForm({ projectId, titel }: { projectId?: string; titel?: string }) {
  const s = useStore();
  const existing = projectId ? s.projects.find((p) => p.id === projectId) : undefined;
  const key = `projekt:${projectId ?? 'neu'}`;
  const neu = () => (titel ? { ...blank(), name: titel } : blank());   // (the words typed in „Neu“ on the phone; a draft that waits goes first, „Neu beginnen“ brings them)
  const [d, setD] = useState<Draft>(() => (existing ? undefined : (s.ui.drafts[key] as Draft | undefined)) ?? (existing ? { name: existing.name, description: existing.description, type: existing.type, areas: existing.areas, tags: existing.tags, priority: existing.priority, difficulty: existing.difficulty, island: existing.island, requiredSpools: existing.requiredSpools, plannedHours: existing.plannedHours, plannedStart: existing.plannedStart, plannedEnd: existing.plannedEnd, difficultyReason: existing.difficultyReason, modelUrl: existing.modelUrl, modelLicence: existing.modelLicence } : neu()));
  const [step, setStep] = useState(existing ? 5 : 1);
  // a draft came back (only a new project keeps one): the form says so, and that its picture has to be chosen again
  const [restored, setRestored] = useState(() => { const dr = existing ? undefined : (s.ui.drafts[key] as Draft | undefined); return !!dr && !!(dr.name?.trim() || dr.description?.trim() || dr.type); });
  const [tagText, setTagText] = useState(d.tags.join(', '));
  const [showAll, setShowAll] = useState(false);
  const [showMore, setShowMore] = useState(false);
  const [showWelten, setShowWelten] = useState(false);
  // rows of the material need: the spools that have one, and those added here (a row stays while its number is being retyped)
  const [bedarfZeilen, setBedarfZeilen] = useState<string[]>(() => d.requiredSpools.map((x) => x.spoolId));
  const bedarfRef = useRef<HTMLDivElement>(null); const bedarfNeu = useRef<string | null>(null);
  const stepsRef = useRef<HTMLDivElement>(null); const stepWas = useRef(step);
  // the world the project had when the form opened stands first; a new project's world chosen by the form (not by hand) may change with kind and area
  // (d.weltSelbst, d.weltAuto: in the draft, so "Entwurf wiederhergestellt" still knows who chose the world)
  const weltZuerst = useRef(existing && existing.island.kind === 'bibliothek' ? existing.island.libraryId : undefined);
  // "Weiter" of step 4 and "Projekt erstellen" stand in the same place: the second tap of a double tap must not create the project
  const stepAt = useRef(0);
  const photos = useProjectPhotos();
  const latest = useRef(d);
  const custom = d.customType ?? '';
  const customArea = d.customArea ?? '';
  // Entwurf nur für neue Projekte merken (ohne Fotos, zeitversetzt): beim Bearbeiten gelten immer die aktuellen Werte des Projekts
  const draftTimer = useRef<ReturnType<typeof setTimeout> | null>(null); const pending = useRef<Draft | null>(null);
  // (the sheet closes within the half second: what was typed last goes into the draft at once instead of getting lost)
  useEffect(() => {
    const flush = () => {
      if (!draftTimer.current) return;
      clearTimeout(draftTimer.current);
      draftTimer.current = null;
      if (pending.current) useStore.getState().setDraft(key, pending.current);
    };
    const hidden = () => { if (document.hidden) flush(); };
    window.addEventListener('pagehide', flush);
    document.addEventListener('visibilitychange', hidden);
    return () => {
      window.removeEventListener('pagehide', flush);
      document.removeEventListener('visibilitychange', hidden);
      flush();
    };
  }, [key]);
  const upd = (patch: Partial<Draft>) => {
    // A photo can finish after several edits. Merge only its changes into the latest draft.
    const nd = { ...latest.current, ...patch };
    latest.current = nd;
    setD(nd);
    if (existing) return;
    if (draftTimer.current) clearTimeout(draftTimer.current);
    // an own picture is not kept: the draft falls back to the default island, not to the empty frame, and remembers that a picture is missing
    const hadPicture = !!nd.photoDataUrl || (nd.island.kind === 'eigenes' && !!nd.island.photoDataUrl) || !!nd.pictureDropped;
    // (the default island it falls back to was chosen by nobody: the form may suggest a world again)
    pending.current = { ...nd, photoDataUrl: undefined, pictureDropped: hadPicture || undefined, ...(nd.island.kind === 'eigenes' ? { weltSelbst: undefined, weltAuto: undefined, island: { ...nd.island, photoDataUrl: undefined, kind: 'bibliothek', libraryId: 'ideen' } } : { island: { ...nd.island, photoDataUrl: undefined } }) };
    draftTimer.current = setTimeout(() => { draftTimer.current = null; if (pending.current) useStore.getState().setDraft(key, pending.current); }, 500);
  };
  const startOver = () => {
    photos.cancel();
    if (draftTimer.current) clearTimeout(draftTimer.current);
    draftTimer.current = null;
    pending.current = null;
    s.clearDraft(key);
    latest.current = neu();
    setD(latest.current);
    setTagText('');
    setStep(1);
    setRestored(false);
    setBedarfZeilen([]); setShowWelten(false);
  };
  const pictureMissing = restored && !!d.pictureDropped && !d.photoDataUrl && !(d.island.kind === 'eigenes' && d.island.photoDataUrl);
  const close = () => s.closeSheet();
  const benutzt = useMemo(() => { const n: Record<string, number> = {}; s.projects.forEach((p) => { n[p.island.libraryId] = (n[p.island.libraryId] ?? 0) + 1; }); return n; }, [s.projects]);
  // what fits the project (kind, areas, name, tags; src/lib/projektwelt.ts): shown first, every other world behind "Alle Welten zeigen"
  const welten = useMemo(() => weltAuswahl(LIB, { type: d.type, areas: d.areas, tags: d.tags, name: d.name }, { ohne: KEINE_WELT, benutzt, notfalls: 'ideen', zuerst: weltZuerst.current, gewaehlt: d.island.kind === 'bibliothek' ? d.island.libraryId : undefined }),
    [d.type, d.areas, d.tags, d.name, d.island.kind, d.island.libraryId, benutzt]);
  const suggestedTags = useMemo(() => { const t = new Set<string>(); if (d.areas.includes('Garten & Outdoor')) { t.add('wetterfest'); t.add('ASA'); } if (d.type === 'Gehäuse / Elektronik') { t.add('Gehäuse'); t.add('PETG'); } if (d.type === 'Halterung / Befestigung') t.add('Wandmontage'); if (d.type === 'Reparatur / Ersatzteil') t.add('Ersatzteil'); return [...t].filter((x) => !d.tags.includes(x)); }, [d.areas, d.type, d.tags]);
  const withArea = (area: string) => area && !d.areas.includes(area) ? [...d.areas, area] : d.areas;
  const commitType = () => { if (custom.trim()) upd({ type: custom.trim(), customType: undefined }); };
  const commitArea = () => { if (customArea.trim()) upd({ areas: withArea(customArea.trim()), customArea: undefined }); };
  // before the worlds are shown: a new project whose world nobody chose by hand gets the best suggestion, so step 4 shows what it will get
  const vorwahl = () => {
    const n = latest.current;
    if (n.weltSelbst || n.island.kind !== 'bibliothek' || (n.island.libraryId !== 'ideen' && n.island.libraryId !== n.weltAuto)) return;
    const l = weltVorwahl(LIB, { type: n.type, areas: n.areas, tags: n.tags, name: n.name }, { ohne: KEINE_WELT, benutzt, notfalls: 'ideen' });
    const libraryId = l?.id ?? 'ideen';
    if (libraryId !== n.island.libraryId || l?.id !== n.weltAuto) upd({ weltAuto: l?.id, island: libraryId !== n.island.libraryId ? { ...n.island, libraryId } : n.island });
  };
  const next = () => {
    if (step === 2) commitType();
    if (step === 3) commitArea();
    if (step === 3) vorwahl();
    stepAt.current = performance.now();
    setStep(step + 1);
  };
  // another step: its content starts at the top and the focus goes to its first control (it stood on a button that is gone or locked).
  // On a touch screen a text field would call the keyboard over the new step: there the sheet itself takes the focus.
  useEffect(() => {
    if (stepWas.current === step) return;
    stepWas.current = step;
    const body = stepsRef.current?.parentElement; if (!body) return;
    body.scrollTop = 0;
    const el = Array.from(body.querySelectorAll<HTMLElement>('input:not([type="file"]):not([disabled]), textarea, select, button:not([disabled])')).find((x) => !x.closest('.steps, .entwurf-hinweis'));
    const text = el instanceof HTMLTextAreaElement || (el instanceof HTMLInputElement && el.type !== 'range');
    (text && window.matchMedia('(pointer: coarse)').matches ? body.closest<HTMLElement>('.sheet') : el)?.focus({ preventScroll: true });
  }, [step]);
  // a spool added to the material need: the cursor stands in its number
  useEffect(() => {
    const sid = bedarfNeu.current; if (!sid) return;
    bedarfNeu.current = null;
    Array.from(bedarfRef.current?.querySelectorAll<HTMLInputElement>('input') ?? []).find((x) => x.dataset.rolle === sid)?.focus();
  }, [bedarfZeilen]);
  const save = () => {
    if (!d.name.trim() || photos.reading) return;
    const tags = [...new Set(tagText.split(',').map((t) => t.trim()).filter(Boolean))];
    const { printerId, photoDataUrl, pictureDropped, customType, customArea, weltSelbst, weltAuto, ...rest } = d;
    void printerId; void pictureDropped; void weltSelbst; void weltAuto;
    rest.type = customType?.trim() || d.type;
    rest.modelUrl = modellAdresse(d.modelUrl); rest.modelLicence = rest.modelUrl ? d.modelLicence?.trim() || undefined : undefined;   // (a note about a licence belongs to its link)
    rest.areas = withArea(customArea?.trim() ?? '');
    const tmpl = MILESTONE_TEMPLATES[rest.type] ?? MILESTONE_TEMPLATES.default;
    const files = photoDataUrl ? [{ id: id('f'), name: 'Idee.jpg', kind: 'skizze' as const, createdAt: nowIso(), dataUrl: photoDataUrl }] : [];
    const p: Project = existing ? { ...existing, ...rest, tags } : { ...rest, tags, type: rest.type || 'Sonstiges / Universal', id: id('p'), stage: 'Idee', progress: 0, favorite: false, createdAt: nowIso(), updatedAt: nowIso(), milestones: tmpl.map((t, i) => ({ id: id('ms'), title: t, done: false, order: i })), versions: [], files, notes: '', experiences: [], history: [] };
    if (draftTimer.current) { clearTimeout(draftTimer.current); draftTimer.current = null; } pending.current = null;
    s.upsertProject(p); s.clearDraft(key); close(); s.toast(existing ? 'Projekt gespeichert' : `Projekt „${p.name}“ angelegt`);
    if (!existing) { navigate({ world: 'projekte' }); s.spotlight(p.id); }
  };
  // a tap on the button within half a second of the step, or of an ignored tap before it, does nothing: a double or triple tap on "Weiter" creates no project
  const create = () => { const t = performance.now(); if (t - stepAt.current < 500) { stepAt.current = t; return; } save(); };
  const selectIsland = (libraryId: LibraryIsland) => {
    photos.cancel('island');
    upd({ weltSelbst: true, island: { ...d.island, kind: 'bibliothek', libraryId } });
  };
  const loadIsland = (file: File) => photos.load('island', file, photoDataUrl => {
    const { island } = latest.current;
    upd({ weltSelbst: true, island: { ...island, kind: 'eigenes', libraryId: island.libraryId === 'staffelei' ? 'staffelei' : 'rahmen', photoDataUrl } });
  });
  const fr = d.island.frame; const easel = d.island.libraryId === 'staffelei'; const meta = ISLAND_META[easel ? 'staffelei' : 'rahmen'];
  const canNext = step === 1 ? !!d.name.trim() : step === 2 ? !!(d.type || custom.trim()) : true;
  const titles = ['Idee', 'Projektart', 'Bereiche', 'Projektwelt', 'Details'];
  const weltKachel = (l: typeof LIB[number]) => { const on = d.island.kind === 'bibliothek' && d.island.libraryId === l.id; const m = ISLAND_META[l.id]; return <button key={l.id} type="button" aria-pressed={on} className={on ? 'on' : ''} onClick={() => selectIsland(l.id)}><img src={islandSrc(l.id, 256)} alt="" width={m?.w} height={m?.h} loading="lazy" />{l.name}<small className="xs muted">{l.hint}</small></button>; };
  const bedarfRest = s.spools.filter((sp) => !sp.emptiedAt && !bedarfZeilen.includes(sp.id) && !d.requiredSpools.some((x) => x.spoolId === sp.id));   // (a spool put away as used up is not offered; a need that names it keeps its row)

  return (
    <Sheet title={existing ? 'Projekt bearbeiten' : `Neues Projekt · ${titles[step - 1]}`} icon={<IFlag />} onClose={close} sofort={!existing}
      foot={existing ? <>
        <button className="btn btn--primary" onClick={save} disabled={!d.name.trim() || photos.reading}>Speichern</button>
        {photos.reading ? <span className="xs muted" role="status">Bild wird geladen …</span> : null}
        <button className="btn btn--ghost" onClick={close}>Abbrechen</button>
        <button className="btn btn--ghost btn--danger" style={{ marginLeft: 'auto' }} onClick={() => { s.deleteProject(existing.id); close(); navigate({ world: 'projekte' }); }}><ITrash width={13} height={13} /> Löschen</button>
      </> : <>
        {/* the assistant: "Abbrechen" always on the left, "Zurück" beside it (an empty place in step 1), "Weiter" always at the right edge, the reason beside it */}
        <button className="btn btn--ghost pf-weg" onClick={close}>Abbrechen</button>
        <button className="btn pf-zurueck" aria-label="Zurück" disabled={step === 1} onClick={() => setStep(step - 1)}><IArrowL width={14} height={14} /><span>Zurück</span></button>
        <span className="pf-rechts">
          {photos.reading ? <span className="xs muted" role="status">Bild lädt …</span> : step < 5 && !canNext ? <span className="xs muted grund" role="status">{step === 1 ? 'Name fehlt' : 'Projektart fehlt'}</span> : null}
          {step < 5 ? <button className="btn btn--primary" disabled={!canNext} onClick={next}>Weiter <IArrowR width={14} height={14} /></button> : <button className="btn btn--primary" onClick={create} disabled={!d.name.trim() || photos.reading}>Projekt erstellen</button>}
        </span>
      </>}>
      {!existing ? <div className="steps feld-wechsel" ref={stepsRef}>{titles.map((t, i) => <span key={t} className={i < step ? 'on' : ''} title={t} />)}</div> : null}
      {restored ? <p className="small entwurf-hinweis" role="status"><span>Entwurf wiederhergestellt.{pictureMissing ? ' Das Bild bitte neu wählen.' : ''}</span> <button type="button" className="link" onClick={startOver}>{titel && d.name !== titel ? `Neu beginnen mit „${titel}“` : 'Neu beginnen'}</button></p> : null}

      {(step === 1 || existing) ? (
        <>
          <Field label="Projektname *"><input className="input" value={d.name} onChange={(e) => upd({ name: e.target.value })} placeholder="z. B. Sensorhalter Garten" autoFocus={!existing} /></Field>
          <Field label="Kurze Beschreibung"><textarea className="textarea pf-text" rows={textRows(d.description)} value={d.description} onChange={(e) => upd({ description: e.target.value })} placeholder="Was soll entstehen, wofür, welche Anforderungen?" /></Field>
          <Field label="Link zum Modell (optional)"><input className="input" type="url" inputMode="url" maxLength={2000} value={d.modelUrl ?? ''} onChange={(e) => upd({ modelUrl: e.target.value })} placeholder="z. B. Seite bei MakerWorld oder Printables" />{d.modelUrl?.trim() ? (modellAdresse(d.modelUrl) ? <input className="input" style={{ marginTop: 6 }} value={d.modelLicence ?? ''} maxLength={200} onChange={(e) => upd({ modelLicence: e.target.value })} placeholder="Lizenz, z. B. CC BY, nur privat" aria-label="Lizenz des Modells" /> : <span className="xs muted" role="status">Das ist keine Webadresse. Sie wird nicht gespeichert.</span>) : null}</Field>
          {!existing ? <Field label="Foto, Screenshot oder Skizze (optional)"><div className="row"><label className="btn btn--sm">Bild wählen …<input type="file" accept="image/*" className="datei-leise" aria-label="Bild wählen" onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); e.currentTarget.click(); } }} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void photos.load('idea', f, photoDataUrl => upd({ photoDataUrl })); }} /></label>{d.photoDataUrl ? <img src={d.photoDataUrl} alt="" style={{ height: 48, borderRadius: 8 }} /> : null}</div></Field> : null}
          {!existing ? <div className="pf-idee"><button type="button" className="btn" disabled={!d.name.trim() || photos.reading} onClick={save}>Als Idee speichern</button><span className="xs muted">Ein Name reicht. Art, Bereich und Welt kannst du später nachtragen.</span></div> : null}
        </>
      ) : null}

      {(step === 2 || existing) ? (
        <Field label="Projektart">
          <div className="tiles">{(showAll ? PROJECT_TYPES : PROJECT_TYPES.slice(0, 6)).map((t) => <button key={t} type="button" aria-pressed={d.type === t} className={`tile${d.type === t ? ' on' : ''}`} onClick={() => upd({ type: t, customType: undefined })}><b>{t}</b><small>{TYPE_HINT[t]}</small></button>)}</div>
          <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
            {!showAll ? <button className="btn btn--sm btn--ghost" onClick={() => setShowAll(true)}>Weitere Arten</button> : null}
            <input className="input" style={{ flex: '1 1 150px', minWidth: 0 }} aria-label="Eigene Projektart" placeholder="Eigene Projektart …"
              value={custom} onChange={e => upd({ customType: e.target.value })}
              onKeyDown={e => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) commitType(); }} />
          </div>
          {d.type && !PROJECT_TYPES.includes(d.type) ? <span className="pill pill--acc xs" style={{ alignSelf: 'flex-start' }}>Eigene Art: {d.type}</span> : null}
        </Field>
      ) : null}

      {(step === 3 || existing) ? (
        <Field label="Einsatzbereiche (mehrere möglich)">
          <div className="tiles">{AREAS.slice(0, showMore ? AREAS.length : 6).map((a) => <button key={a} type="button" aria-pressed={d.areas.includes(a)} className={`tile${d.areas.includes(a) ? ' on' : ''}`} onClick={() => upd({ areas: d.areas.includes(a) ? d.areas.filter((x) => x !== a) : [...d.areas, a] })}><b>{a}</b></button>)}</div>
          <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
            {!showMore ? <button className="btn btn--sm btn--ghost" onClick={() => setShowMore(true)}>Weitere Bereiche</button> : null}
            <input className="input" style={{ flex: '1 1 150px', minWidth: 0 }} aria-label="Eigener Bereich" placeholder="Eigener Bereich …"
              value={customArea} onChange={e => upd({ customArea: e.target.value })}
              onKeyDown={e => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) commitArea(); }} />
            {customArea.trim() ? <button type="button" className="btn btn--sm" onClick={commitArea}>Hinzufügen</button> : null}
          </div>
          {d.areas.filter((a) => !AREAS.includes(a)).map((a) => <span key={a} className="pill pill--acc xs" style={{ alignSelf: 'flex-start' }}>Eigener Bereich: {a}</span>)}
        </Field>
      ) : null}

      {(step === 4 || existing) ? (
        <>
          <Field label={existing ? 'Projektwelt' : 'Vorgeschlagene Projektwelten'}>
            <div className="island-lib">
              {welten.vorn.map(weltKachel)}
              <label className={`${d.island.kind === 'eigenes' ? 'on' : ''}`} style={{ cursor: 'pointer' }}><img src={islandSrc('rahmen', 256)} alt="" />Eigenes Bild<input type="file" accept="image/*" className="datei-leise" aria-label="Eigenes Bild wählen" onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); e.currentTarget.click(); } }} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void loadIsland(f); }} /></label>
              {!showWelten && welten.dazu ? weltKachel(welten.dazu) : null}
            </div>
            <div className="pf-welten">
              <button type="button" className="btn btn--sm btn--ghost" aria-expanded={showWelten} onClick={() => setShowWelten(!showWelten)}>{showWelten ? 'Weniger zeigen' : 'Alle Welten zeigen'}</button>
              <span className="xs faint">Vorschläge nach Projektart, Bereich und Name.</span>
            </div>
            {showWelten ? <div className="island-lib">{welten.rest.map(weltKachel)}</div> : null}
          </Field>
          {d.island.kind === 'eigenes' && d.island.photoDataUrl ? (
            <>
              <Field label="Rahmen-Insel"><Seg value={easel ? 'staffelei' : 'rahmen'} options={[{ v: 'rahmen', l: 'Holztafel' }, { v: 'staffelei', l: 'Staffelei' }]} onChange={(v) => upd({ island: { ...d.island, libraryId: v } })} /></Field>
              <div className="frame-preview">
                <img src={islandSrc(easel ? 'staffelei' : 'rahmen', 640)} alt="" width={meta.w} height={meta.h} />
                <div style={easel ? { position: 'absolute', ...FRAME_BOX.staffelei, background: '#1a1a1a', cursor: 'move', touchAction: 'none' } : { position: 'absolute', left: '50.03%', top: '23.72%', transform: 'translate(-50%, -50%)', width: fr.ratio === 'hoch' ? '26.01%' : fr.ratio === 'quadrat' ? '34.68%' : '46.65%', aspectRatio: fr.ratio === 'quer' ? '4/3' : fr.ratio === 'hoch' ? '3/4' : '1/1', padding: '2.5%', background: fr.style === 'holz' ? 'linear-gradient(135deg,#8a5a2b,#5a391a)' : 'linear-gradient(135deg,#b9bec7,#6c737d)', boxShadow: '0 8px 20px rgba(0,0,0,.45)', cursor: 'move', touchAction: 'none' }}
                  onPointerDown={(e) => { const sx = e.clientX, sy = e.clientY, ox = fr.offsetX, oy = fr.offsetY; const el = e.currentTarget; el.setPointerCapture(e.pointerId); const mv = (ev: PointerEvent) => upd({ island: { ...d.island, frame: { ...fr, offsetX: ox + (ev.clientX - sx) / 2, offsetY: oy + (ev.clientY - sy) / 2 } } }); const up = () => { el.removeEventListener('pointermove', mv); el.removeEventListener('pointerup', up); el.removeEventListener('pointercancel', up); }; el.addEventListener('pointermove', mv); el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up); }}>
                  <div style={{ width: '100%', height: '100%', overflow: 'hidden', background: '#222' }}><img src={d.island.photoDataUrl} alt="" draggable={false} style={{ width: '100%', height: '100%', objectFit: 'cover', transform: `translate(${fr.offsetX}%, ${fr.offsetY}%) scale(${fr.zoom})` }} /></div>
                </div>
              </div>
              {easel ? null : <div className="grid2 grid2--wahl">
                <Field label="Format"><Seg value={fr.ratio} options={[{ v: 'quer', l: 'Quer' }, { v: 'hoch', l: 'Hoch' }, { v: 'quadrat', l: 'Quadrat' }]} onChange={(v) => upd({ island: { ...d.island, frame: { ...fr, ratio: v } } })} /></Field>
                <Field label="Rahmen"><Seg value={fr.style} options={[{ v: 'holz', l: 'Holz' }, { v: 'metall', l: 'Metall' }]} onChange={(v) => upd({ island: { ...d.island, frame: { ...fr, style: v } } })} /></Field>
              </div>}
              <Field label={`Zoom ${fmtNum(fr.zoom, 2)} · Bild im Rahmen ziehen zum Verschieben`}><input className="range" type="range" style={fuell(fr.zoom, 1, 3)} min={1} max={3} step={0.05} value={fr.zoom} onChange={(e) => upd({ island: { ...d.island, frame: { ...fr, zoom: Number(e.target.value) } } })} /></Field>
            </>
          ) : null}
        </>
      ) : null}

      {(step === 5 || existing) ? (
        <>
          <div className="grid2">
            <Field label="Tags (mit Komma getrennt)" className="feld-breit"><input className="input" value={tagText} onChange={(e) => { setTagText(e.target.value); upd({ tags: e.target.value.split(',').map((t) => t.trim()).filter(Boolean) }); }} placeholder="PETG, wetterfest, Wandmontage" /></Field>
          </div>
          {suggestedTags.length ? <div className="row small" style={{ gap: 6, flexWrap: 'wrap' }}><span className="muted xs">Vorschläge:</span>{suggestedTags.map((t) => <button key={t} className="pill xs" onClick={() => { const nt = [...tagText.split(',').map((x) => x.trim()).filter(Boolean), t]; setTagText(nt.join(', ')); upd({ tags: nt }); }}>+ {t}</button>)}</div> : null}
          <Field label="Materialbedarf (g je Rolle)">
            {s.spools.length === 0 ? <span className="xs muted">Noch keine Rollen angelegt. Den Bedarf kannst du später nachtragen.</span> : null}
            <div className="pf-bedarf" ref={bedarfRef}>
              {[...bedarfZeilen, ...d.requiredSpools.map((x) => x.spoolId).filter((x) => !bedarfZeilen.includes(x))].map((sid) => { const sp = s.spools.find((x) => x.id === sid); if (!sp) return null; const r = d.requiredSpools.find((x) => x.spoolId === sp.id); return (
                <div key={sp.id} className="row small"><span className="swatch" style={{ background: sp.colorHex, width: 14, height: 14 }} /><span className="grow ellipsis">{sp.label}{sp.emptiedAt ? ' (aufgebraucht)' : ''}</span><input className="input pf-bedarf__zahl" type="number" inputMode="numeric" min={0} data-rolle={sp.id} aria-label={`Bedarf ${sp.label} in Gramm`} value={r?.grams ?? ''} placeholder="0" onChange={(e) => { const g = Number(e.target.value); upd({ requiredSpools: g > 0 ? (r ? d.requiredSpools.map((x) => (x.spoolId === sp.id ? { ...x, grams: g } : x)) : [...d.requiredSpools, { spoolId: sp.id, grams: g }]) : d.requiredSpools.filter((x) => x.spoolId !== sp.id) }); }} /><span className="xs muted">g</span></div>
              ); })}
            </div>
            {bedarfRest.length ? <Sofortwahl className="select" aria-label="Rolle hinzufügen" value="" onWahl={(sid) => { if (!sid) return; bedarfNeu.current = sid; setBedarfZeilen((z) => (z.includes(sid) ? z : [...z, sid])); }}><option value="">Rolle hinzufügen …</option>{bedarfRest.map((sp) => <option key={sp.id} value={sp.id}>{sp.label} · {fmtGrams(availableGrams(sp))} frei</option>)}</Sofortwahl> : null}
          </Field>
          <details>
            <summary className="small muted" style={{ cursor: 'pointer' }}>Weitere Details (Priorität, Schwierigkeit, Termine)</summary>
            <div className="col" style={{ gap: 10, marginTop: 8 }}>
              <div className="grid2 grid2--wahl">
                <Field label="Priorität"><Seg value={String(d.priority) as '1' | '2' | '3'} options={[{ v: '1', l: 'hoch' }, { v: '2', l: 'mittel' }, { v: '3', l: 'niedrig' }]} onChange={(v) => upd({ priority: Number(v) as 1 | 2 | 3 })} /></Field>
                <Field label={`Schwierigkeit: ${['Sehr leicht', 'Leicht', 'Mittel', 'Schwer', 'Sehr schwer'][d.difficulty - 1]}`}><input className="range" type="range" style={fuell(d.difficulty, 1, 5)} min={1} max={5} value={d.difficulty} onChange={(e) => upd({ difficulty: Number(e.target.value) as Draft['difficulty'] })} /></Field>
              </div>
              <Field label="Begründung der Schwierigkeit"><input className="input" value={d.difficultyReason ?? ''} onChange={(e) => upd({ difficultyReason: e.target.value })} placeholder="z. B. Toleranzen, Nacharbeit, Material" /></Field>
              <div className="grid3 grid3--felder">
                <Field label="Geplanter Start"><input className="input" type="date" value={d.plannedStart?.slice(0, 10) ?? ''} onChange={(e) => upd({ plannedStart: e.target.value ? new Date(e.target.value).toISOString() : undefined })} /></Field>
                <Field label="Endtermin"><input className="input" type="date" value={d.plannedEnd?.slice(0, 10) ?? ''} onChange={(e) => upd({ plannedEnd: e.target.value ? new Date(e.target.value).toISOString() : undefined })} /></Field>
                <Field label="Geplante Druckdauer (h)"><input className="input" type="number" min={0} value={d.plannedHours ?? ''} onChange={(e) => upd({ plannedHours: e.target.value ? Number(e.target.value) : undefined })} /></Field>
              </div>
            </div>
          </details>
          {!existing ? <span className="xs faint">Meilensteine werden passend zur Projektart vorgeschlagen: {(MILESTONE_TEMPLATES[d.type] ?? MILESTONE_TEMPLATES.default).join(' → ')}</span> : null}
        </>
      ) : null}
    </Sheet>
  );
}
