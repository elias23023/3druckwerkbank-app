// Files dragged over the app: a quiet sign says where they may be let go, and nothing dropped ever makes the browser leave the app.
// The rules are in src/lib/dateiablage.ts. This part is in the first file; what reads and stores comes when something is dropped.
import { useEffect, useRef, useState } from 'react';
import { ablageort, ablagewort, bogenNehmer, dateiart, KEINE_DRUCKDATEI, type Ablageort } from '../lib/dateiablage';
import { klarname } from '../lib/format';
import { leserJetzt } from '../lib/lesen';
import { warumNicht } from '../lib/pwa';
import { useRoute } from '../router';
import { useStore } from '../store';
import { IFile, IX } from './Icons';

const sagt = (text: string) => useStore.getState().toast(text);

/** On a project: pictures and models are attached as from its sheet; the first sliced file opens the form, with the project chosen. */
async function anProjekt(o: Extract<Ablageort, { art: 'projekt' }>, files: File[]) {
  const [{ legeDateiAb, legeFotoAb }, { liesDruckdatei }] = await Promise.all([import('../forms/dateiAblegen'), import('../lib/druckdateiform')]);
  let plan: File | undefined; const rest: File[] = [];
  for (const f of files) {
    const art = plan || o.archiv ? undefined : dateiart(f.name);   // (a closed project gets no new print)
    if (art === 'druck') { plan = f; continue; }
    const x = art === 'offen' ? await liesDruckdatei(f) : undefined;
    if (x && typeof x !== 'string' && x.kind === 'geschnitten') plan = f; else rest.push(f);
  }
  // (reading took a moment: a form that was opened meanwhile, with what is typed in it, is not replaced)
  const offen = useStore.getState().ui.sheet; if (plan && offen && offen.kind !== 'projektDetail') { rest.push(plan); plan = undefined; }
  if (plan) useStore.getState().openSheet({ kind: 'neuerDruck', projectId: o.id, datei: plan });
  let da = 0; for (const f of rest) if (/^image\//.test(f.type)) legeFotoAb(o.id, f); else if (await legeDateiAb(o.id, f)) da += 1;
  if (da) sagt(da === 1 && rest.length === 1 ? `„${klarname(rest[0].name)}“ liegt jetzt bei „${o.name}“` : `${da === 1 ? 'Eine Datei liegt' : `${da} Dateien liegen`} jetzt bei „${o.name}“`);
}
function nimm(o: Ablageort, files: File[]) {
  if (o.art === 'projekt') { void anProjekt(o, files).catch(async () => sagt(`Das hat nicht geklappt. ${await warumNicht()}`)); return; }
  const f = files.find((x) => dateiart(x.name));
  if (f && files.filter((x) => dateiart(x.name)).length > 1) sagt(`Nur „${klarname(f.name)}“ ist offen. Öffne die anderen danach, eine nach der anderen.`);
  if (o.art === 'bogen') { bogenNehmer()?.(f ?? files[0]); return; }   // (what does not fit gets its sentence there)
  if (f) useStore.getState().openSheet({ kind: 'neuerDruck', datei: f }); else sagt(KEINE_DRUCKDATEI);
}

export function Dateiablage() {
  const route = useRoute(), ort = useRef<() => Ablageort | undefined>(() => undefined);
  ort.current = () => { const s = useStore.getState(), b = s.ui.sheet; return ablageort({ world: route.world, projectId: route.projectId, sheet: b, suche: s.ui.commandOpen, nurLesen: leserJetzt() !== null, bogenNimmt: !!bogenNehmer(), projects: s.projects }); };
  const [zeichen, setZeichen] = useState<{ ziel?: Ablageort } | null>(null);
  useEffect(() => {
    let eigen = false, ruhe = 0;   // (a picture of the page itself that is dragged counts as a file for the browser)
    const dateien = (e: DragEvent) => { if (!e.dataTransfer || !Array.from(e.dataTransfer.types).includes('Files')) return false; e.preventDefault(); return !eigen; };
    const weg = () => { window.clearTimeout(ruhe); document.documentElement.removeAttribute('data-ablage'); setZeichen(null); };
    const ende = () => { eigen = false; }, start = () => { eigen = true; window.addEventListener('mousemove', ende, { once: true }); };   // (no mouse moves while something is dragged: the first move is the end, also where the dragged part has left the page)
    const ueber = (e: DragEvent) => {
      if (!dateien(e)) return;
      const ziel = ort.current(); e.dataTransfer!.dropEffect = ziel ? 'copy' : 'none';
      window.clearTimeout(ruhe); ruhe = window.setTimeout(weg, 1500);   // (a drag that ends outside the window tells nobody)
      if (leserJetzt()) return;
      const jetzt = ziel?.art ?? 'nein'; if (document.documentElement.getAttribute('data-ablage') === jetzt) return;
      document.documentElement.setAttribute('data-ablage', jetzt); setZeichen({ ziel });
    };
    const raus = (e: DragEvent) => { if (!e.relatedTarget) weg(); };
    const los = (e: DragEvent) => {
      if (!dateien(e)) { eigen = false; return; } const ziel = ort.current(), files = Array.from(e.dataTransfer!.files); weg();
      if (ziel && files.length) nimm(ziel, files);
    };
    window.addEventListener('dragstart', start); window.addEventListener('dragend', ende); window.addEventListener('dragenter', ueber); window.addEventListener('dragover', ueber); window.addEventListener('dragleave', raus); window.addEventListener('drop', los);
    return () => { weg(); window.removeEventListener('dragstart', start); window.removeEventListener('mousemove', ende); window.removeEventListener('dragend', ende); window.removeEventListener('dragenter', ueber); window.removeEventListener('dragover', ueber); window.removeEventListener('dragleave', raus); window.removeEventListener('drop', los); };
  }, []);
  if (!zeichen) return null;
  const w = ablagewort(zeichen.ziel);
  // (drawn as a hint, so the look colours it in both tones)
  return <div className={`glass toast ablage${zeichen.ziel ? '' : ' ablage--nein'}`} aria-hidden>{zeichen.ziel ? <IFile width={26} height={26} /> : <IX width={22} height={22} />}<span><b>{w.titel}</b><span>{w.satz}</span></span></div>;
}
