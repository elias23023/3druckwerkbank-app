import { fuell } from '../ui/lichtspur';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useStore } from '../store';
import { Sheet } from '../ui/Sheet';
import { Field, Seg } from '../ui/Glass';
import { AREAS, PROJECT_TYPES, MILESTONE_TEMPLATES, type LibraryIsland, type Project } from '../types';
import { id, nowIso } from '../lib/format';
import { islandSrc, ISLAND_META } from '../scene/Island';
import { navigate } from '../router';
import { IFlag, ITrash, IArrowR, IArrowL } from '../ui/Icons';
import { useProjectPhotos } from './useProjectPhotos';

type Draft = Pick<Project, 'name' | 'description' | 'type' | 'areas' | 'tags' | 'priority' | 'difficulty' | 'island' | 'requiredSpools' | 'plannedHours' | 'plannedStart' | 'plannedEnd' | 'difficultyReason'> & { customType?: string; customArea?: string; printerId?: string; photoDataUrl?: string; /** the stored draft had a picture that could not be kept (a draft holds no pictures) */ pictureDropped?: boolean };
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

export function ProjektForm({ projectId }: { projectId?: string }) {
  const s = useStore();
  const existing = projectId ? s.projects.find((p) => p.id === projectId) : undefined;
  const key = `projekt:${projectId ?? 'neu'}`;
  const [d, setD] = useState<Draft>(() => (existing ? undefined : (s.ui.drafts[key] as Draft | undefined)) ?? (existing ? { name: existing.name, description: existing.description, type: existing.type, areas: existing.areas, tags: existing.tags, priority: existing.priority, difficulty: existing.difficulty, island: existing.island, requiredSpools: existing.requiredSpools, plannedHours: existing.plannedHours, plannedStart: existing.plannedStart, plannedEnd: existing.plannedEnd, difficultyReason: existing.difficultyReason } : blank()));
  const [step, setStep] = useState(existing ? 5 : 1);
  // a draft came back (only a new project keeps one): the form says so, and that its picture has to be chosen again
  const [restored, setRestored] = useState(() => { const dr = existing ? undefined : (s.ui.drafts[key] as Draft | undefined); return !!dr && !!(dr.name?.trim() || dr.description?.trim() || dr.type); });
  const [tagText, setTagText] = useState(d.tags.join(', '));
  const [showAll, setShowAll] = useState(false);
  const [showMore, setShowMore] = useState(false);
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
    pending.current = { ...nd, photoDataUrl: undefined, pictureDropped: hadPicture || undefined, island: nd.island.kind === 'eigenes' ? { ...nd.island, photoDataUrl: undefined, kind: 'bibliothek', libraryId: 'ideen' } : { ...nd.island, photoDataUrl: undefined } };
    draftTimer.current = setTimeout(() => { draftTimer.current = null; if (pending.current) useStore.getState().setDraft(key, pending.current); }, 500);
  };
  const startOver = () => {
    photos.cancel();
    if (draftTimer.current) clearTimeout(draftTimer.current);
    draftTimer.current = null;
    pending.current = null;
    s.clearDraft(key);
    latest.current = blank();
    setD(latest.current);
    setTagText('');
    setStep(1);
    setRestored(false);
  };
  const pictureMissing = restored && !!d.pictureDropped && !d.photoDataUrl && !(d.island.kind === 'eigenes' && d.island.photoDataUrl);
  const close = () => s.closeSheet();
  const suggested = useMemo(() => {
    // type match 2, each area match 1; an island painted for exactly this type or area gets 3 more, so it leads
    const score = (l: typeof LIB[number]) => { const t = l.types.includes(d.type), a = l.areas.filter((x) => d.areas.includes(x)).length; const n = (t ? 2 : 0) + a + ((l.own === 'type' && t) || (l.own === 'area' && a) ? 3 : 0); return n === 0 && l.own ? -1 : n; }; // an island painted for one type or area never fills up the list for another
    const used = new Map<string, number>(); s.projects.forEach((p) => used.set(p.island.libraryId, (used.get(p.island.libraryId) ?? 0) + 1));
    return [...LIB].filter((l) => l.id !== 'rahmen' && l.id !== 'staffelei').sort((a, b) => score(b) - score(a) || (used.get(b.id) ?? 0) - (used.get(a.id) ?? 0)).slice(0, 3);
  }, [d.type, d.areas, s.projects]);
  const suggestedTags = useMemo(() => { const t = new Set<string>(); if (d.areas.includes('Garten & Outdoor')) { t.add('wetterfest'); t.add('ASA'); } if (d.type === 'Gehäuse / Elektronik') { t.add('Gehäuse'); t.add('PETG'); } if (d.type === 'Halterung / Befestigung') t.add('Wandmontage'); if (d.type === 'Reparatur / Ersatzteil') t.add('Ersatzteil'); return [...t].filter((x) => !d.tags.includes(x)); }, [d.areas, d.type, d.tags]);
  const withArea = (area: string) => area && !d.areas.includes(area) ? [...d.areas, area] : d.areas;
  const commitType = () => { if (custom.trim()) upd({ type: custom.trim(), customType: undefined }); };
  const commitArea = () => { if (customArea.trim()) upd({ areas: withArea(customArea.trim()), customArea: undefined }); };
  const next = () => {
    if (step === 2) commitType();
    if (step === 3) commitArea();
    setStep(step + 1);
  };
  const save = () => {
    if (!d.name.trim() || photos.reading) return;
    const tags = [...new Set(tagText.split(',').map((t) => t.trim()).filter(Boolean))];
    const { printerId, photoDataUrl, pictureDropped, customType, customArea, ...rest } = d;
    void printerId; void pictureDropped;
    rest.type = customType?.trim() || d.type;
    rest.areas = withArea(customArea?.trim() ?? '');
    const tmpl = MILESTONE_TEMPLATES[rest.type] ?? MILESTONE_TEMPLATES.default;
    const files = photoDataUrl ? [{ id: id('f'), name: 'Idee.jpg', kind: 'skizze' as const, createdAt: nowIso(), dataUrl: photoDataUrl }] : [];
    const p: Project = existing ? { ...existing, ...rest, tags } : { ...rest, tags, type: rest.type || 'Sonstiges / Universal', id: id('p'), stage: 'Idee', progress: 0, favorite: false, createdAt: nowIso(), updatedAt: nowIso(), milestones: tmpl.map((t, i) => ({ id: id('ms'), title: t, done: false, order: i })), versions: [], files, notes: '', experiences: [], history: [] };
    if (draftTimer.current) { clearTimeout(draftTimer.current); draftTimer.current = null; } pending.current = null;
    s.upsertProject(p); s.clearDraft(key); close(); s.toast(existing ? 'Projekt gespeichert' : `Projekt „${p.name}“ angelegt`);
    if (!existing) { navigate({ world: 'projekte' }); s.spotlight(p.id); }
  };
  const selectIsland = (libraryId: LibraryIsland) => {
    photos.cancel('island');
    upd({ island: { ...d.island, kind: 'bibliothek', libraryId } });
  };
  const loadIsland = (file: File) => photos.load('island', file, photoDataUrl => {
    const { island } = latest.current;
    upd({ island: { ...island, kind: 'eigenes', libraryId: island.libraryId === 'staffelei' ? 'staffelei' : 'rahmen', photoDataUrl } });
  });
  const fr = d.island.frame; const easel = d.island.libraryId === 'staffelei'; const meta = ISLAND_META[easel ? 'staffelei' : 'rahmen'];
  const canNext = step === 1 ? !!d.name.trim() : step === 2 ? !!(d.type || custom.trim()) : true;
  const titles = ['Idee', 'Projektart', 'Einsatzbereiche', 'Projektwelt', 'Details'];

  return (
    <Sheet title={existing ? 'Projekt bearbeiten' : `Neues Projekt · ${titles[step - 1]}`} icon={<IFlag />} onClose={close} sofort={!existing}
      foot={<>
        {!existing && step > 1 ? <button className="btn" onClick={() => setStep(step - 1)}><IArrowL width={14} height={14} /> Zurück</button> : null}
        {step < 5 ? <button className="btn btn--primary" disabled={!canNext} onClick={next}>Weiter <IArrowR width={14} height={14} /></button> : <button className="btn btn--primary" onClick={save} disabled={!d.name.trim() || photos.reading}>{existing ? 'Speichern' : 'Projekt erstellen'}</button>}
        {photos.reading ? <span className="xs muted" role="status">Bild wird geladen …</span> : null}
        <button className="btn btn--ghost" onClick={close}>Abbrechen</button>
        {step < 5 && !canNext ? <span className="xs muted grund" role="status">{step === 1 ? 'Name fehlt' : 'Projektart fehlt'}</span> : null}
        {existing ? <button className="btn btn--ghost btn--danger" style={{ marginLeft: 'auto' }} onClick={() => { if (confirm(`„${existing.name}“ in den Papierkorb verschieben?`)) { s.deleteProject(existing.id); close(); navigate({ world: 'projekte' }); } }}><ITrash width={13} height={13} /> Löschen</button> : null}
      </>}>
      {!existing ? <div className="steps">{titles.map((t, i) => <span key={t} className={i < step ? 'on' : ''} title={t} />)}</div> : null}
      {restored ? <p className="small entwurf-hinweis" role="status"><span>Entwurf wiederhergestellt.{pictureMissing ? ' Das Bild bitte neu wählen.' : ''}</span> <button type="button" className="link" onClick={startOver}>Neu beginnen</button></p> : null}

      {(step === 1 || existing) ? (
        <>
          <Field label="Projektname *"><input className="input" value={d.name} onChange={(e) => upd({ name: e.target.value })} placeholder="z. B. Sensorhalter Garten" autoFocus={!existing} /></Field>
          <Field label="Kurze Beschreibung"><textarea className="textarea" value={d.description} onChange={(e) => upd({ description: e.target.value })} placeholder="Was soll entstehen, wofür, welche Anforderungen?" /></Field>
          {!existing ? <Field label="Foto, Screenshot oder Skizze (optional)"><div className="row"><label className="btn btn--sm">Bild wählen …<input type="file" accept="image/*" className="datei-leise" aria-label="Bild wählen" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void photos.load('idea', f, photoDataUrl => upd({ photoDataUrl })); }} /></label>{d.photoDataUrl ? <img src={d.photoDataUrl} alt="" style={{ height: 48, borderRadius: 8 }} /> : null}</div></Field> : null}
        </>
      ) : null}

      {(step === 2 || existing) ? (
        <Field label="Projektart (genau eine)">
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
              {(existing ? LIB.filter((l) => l.id !== 'rahmen' && l.id !== 'staffelei') : suggested).map((l) => <button key={l.id} type="button" aria-pressed={d.island.kind === 'bibliothek' && d.island.libraryId === l.id} className={d.island.kind === 'bibliothek' && d.island.libraryId === l.id ? 'on' : ''} onClick={() => selectIsland(l.id)}><img src={islandSrc(l.id, 256)} alt="" />{l.name}<small className="xs muted">{l.hint}</small></button>)}
              <label className={`${d.island.kind === 'eigenes' ? 'on' : ''}`} style={{ cursor: 'pointer' }}><img src={islandSrc('rahmen', 256)} alt="" />Eigenes Bild<input type="file" accept="image/*" className="datei-leise" aria-label="Eigenes Bild wählen" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void loadIsland(f); }} /></label>
            </div>
            <span className="xs faint">Vorschläge nach Projektart und Bereich. Individuell generierte Welten folgen später.</span>
          </Field>
          {d.island.kind === 'eigenes' && d.island.photoDataUrl ? (
            <>
              <Field label="Rahmen-Insel"><Seg value={easel ? 'staffelei' : 'rahmen'} options={[{ v: 'rahmen', l: 'Holztafel' }, { v: 'staffelei', l: 'Staffelei' }]} onChange={(v) => upd({ island: { ...d.island, libraryId: v } })} /></Field>
              <div className="frame-preview">
                <img src={islandSrc(easel ? 'staffelei' : 'rahmen', 640)} alt="" width={meta.w} height={meta.h} />
                <div style={easel ? { position: 'absolute', left: '28%', top: '21.5%', width: '44%', height: '32%', background: '#1a1a1a', cursor: 'move', touchAction: 'none' } : { position: 'absolute', left: '51.5%', top: '21%', transform: 'translate(-50%, -50%)', width: fr.ratio === 'hoch' ? '21%' : fr.ratio === 'quadrat' ? '28%' : '44%', aspectRatio: fr.ratio === 'quer' ? '4/3' : fr.ratio === 'hoch' ? '3/4' : '1/1', padding: '2.5%', background: fr.style === 'holz' ? 'linear-gradient(135deg,#8a5a2b,#5a391a)' : 'linear-gradient(135deg,#b9bec7,#6c737d)', boxShadow: '0 8px 20px rgba(0,0,0,.45)', cursor: 'move', touchAction: 'none' }}
                  onPointerDown={(e) => { const sx = e.clientX, sy = e.clientY, ox = fr.offsetX, oy = fr.offsetY; const el = e.currentTarget; el.setPointerCapture(e.pointerId); const mv = (ev: PointerEvent) => upd({ island: { ...d.island, frame: { ...fr, offsetX: ox + (ev.clientX - sx) / 2, offsetY: oy + (ev.clientY - sy) / 2 } } }); const up = () => { el.removeEventListener('pointermove', mv); el.removeEventListener('pointerup', up); el.removeEventListener('pointercancel', up); }; el.addEventListener('pointermove', mv); el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up); }}>
                  <div style={{ width: '100%', height: '100%', overflow: 'hidden', background: '#222' }}><img src={d.island.photoDataUrl} alt="" draggable={false} style={{ width: '100%', height: '100%', objectFit: 'cover', transform: `translate(${fr.offsetX}%, ${fr.offsetY}%) scale(${fr.zoom})` }} /></div>
                </div>
              </div>
              {easel ? null : <div className="grid2 grid2--wahl">
                <Field label="Format"><Seg value={fr.ratio} options={[{ v: 'quer', l: 'Quer' }, { v: 'hoch', l: 'Hoch' }, { v: 'quadrat', l: 'Quadrat' }]} onChange={(v) => upd({ island: { ...d.island, frame: { ...fr, ratio: v } } })} /></Field>
                <Field label="Rahmen"><Seg value={fr.style} options={[{ v: 'holz', l: 'Holz' }, { v: 'metall', l: 'Metall' }]} onChange={(v) => upd({ island: { ...d.island, frame: { ...fr, style: v } } })} /></Field>
              </div>}
              <Field label={`Zoom ${fr.zoom.toFixed(2)} · Bild im Rahmen ziehen zum Verschieben`}><input className="range" type="range" style={fuell(fr.zoom, 1, 3)} min={1} max={3} step={0.05} value={fr.zoom} onChange={(e) => upd({ island: { ...d.island, frame: { ...fr, zoom: Number(e.target.value) } } })} /></Field>
            </>
          ) : null}
        </>
      ) : null}

      {(step === 5 || existing) ? (
        <>
          <div className="grid2">
            <Field label="Tags (Komma-getrennt)"><input className="input" value={tagText} onChange={(e) => { setTagText(e.target.value); upd({ tags: e.target.value.split(',').map((t) => t.trim()).filter(Boolean) }); }} placeholder="PETG, wetterfest, Wandmontage" /></Field>
          </div>
          {suggestedTags.length ? <div className="row small" style={{ gap: 6, flexWrap: 'wrap' }}><span className="muted xs">Vorschläge:</span>{suggestedTags.map((t) => <button key={t} className="pill xs" onClick={() => { const nt = [...tagText.split(',').map((x) => x.trim()).filter(Boolean), t]; setTagText(nt.join(', ')); upd({ tags: nt }); }}>+ {t}</button>)}</div> : null}
          <Field label="Materialbedarf (g je Rolle)">
            {s.spools.length === 0 ? <span className="xs muted">Noch keine Rollen angelegt. Den Bedarf kannst du später nachtragen.</span> : null}
            {s.spools.map((sp) => { const r = d.requiredSpools.find((x) => x.spoolId === sp.id); return (
              <div key={sp.id} className="row small"><span className="swatch" style={{ background: sp.colorHex, width: 14, height: 14 }} /><span className="grow ellipsis">{sp.label}</span><input className="input" type="number" min={0} style={{ width: 80, padding: '3px 6px' }} value={r?.grams ?? ''} placeholder="0" onChange={(e) => { const g = Number(e.target.value); upd({ requiredSpools: g > 0 ? (r ? d.requiredSpools.map((x) => (x.spoolId === sp.id ? { ...x, grams: g } : x)) : [...d.requiredSpools, { spoolId: sp.id, grams: g }]) : d.requiredSpools.filter((x) => x.spoolId !== sp.id) }); }} /></div>
            ); })}
          </Field>
          <details>
            <summary className="small muted" style={{ cursor: 'pointer' }}>Weitere Details (Priorität, Schwierigkeit, Termine)</summary>
            <div className="col" style={{ gap: 10, marginTop: 8 }}>
              <div className="grid2 grid2--wahl">
                <Field label="Priorität"><Seg value={String(d.priority) as '1' | '2' | '3'} options={[{ v: '1', l: 'hoch' }, { v: '2', l: 'mittel' }, { v: '3', l: 'niedrig' }]} onChange={(v) => upd({ priority: Number(v) as 1 | 2 | 3 })} /></Field>
                <Field label={`Schwierigkeit: ${['Sehr leicht', 'Leicht', 'Mittel', 'Schwer', 'Sehr schwer'][d.difficulty - 1]}`}><input className="range" type="range" style={fuell(d.difficulty, 1, 5)} min={1} max={5} value={d.difficulty} onChange={(e) => upd({ difficulty: Number(e.target.value) as Draft['difficulty'] })} /></Field>
              </div>
              <Field label="Begründung der Schwierigkeit"><input className="input" value={d.difficultyReason ?? ''} onChange={(e) => upd({ difficultyReason: e.target.value })} placeholder="z. B. Toleranzen, Nacharbeit, Material" /></Field>
              <div className="grid3">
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
