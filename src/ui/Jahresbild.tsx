import { useEffect, useMemo, useRef, useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import type { Project } from '../types';
import { useStore } from '../store';
import { fmtNum } from '../lib/format';
import { archiveReports, type Chapter } from '../lib/jahrbuch';
import { BILD, jahreszahlen, lehreDesJahres, plaetzeImBild, werkeDesJahres, type Platz } from '../lib/jahresbild';
import { foto } from '../lib/werkschau';
import { ASSET_VERSION, islandSrc } from '../scene/Island';
import { IDownload } from './Icons';

const laden = (src: string) => new Promise<HTMLImageElement | null>((ok) => { const i = new Image(); i.decoding = 'async'; i.onload = () => ok(i); i.onerror = () => ok(null); i.src = src; });
const HIMMEL = `/img/landschaft-wolken-winter-abend-3840.webp?v=${ASSET_VERSION}`;

/** Cut a line at a width, with "…". */
function kuerze(g: CanvasRenderingContext2D, t: string, w: number) { if (g.measureText(t).width <= w) return t; let k = t; while (k.length > 1 && g.measureText(k + '…').width > w) k = k.slice(0, -1); return k.trimEnd() + '…'; }
/** At most two lines. */
function zeilen(g: CanvasRenderingContext2D, t: string, w: number): string[] {
  if (g.measureText(t).width <= w) return [t];
  const worte = t.split(/\s+/); let a = ''; while (worte.length && g.measureText(a ? `${a} ${worte[0]}` : worte[0]).width <= w) a = a ? `${a} ${worte.shift()}` : worte.shift()!;
  return a ? [a, kuerze(g, worte.join(' '), w)] : [kuerze(g, t, w)];
}

function werkMalen(g: CanvasRenderingContext2D, img: HTMLImageElement, istFoto: boolean, p: Platz, i: number) {
  g.save();
  if (istFoto) {   // a print on white card, laid down a little askew
    const rand = 26, max = Math.min(p.w, p.h * 1.15) - 2 * rand, w = max, h = p.h - 2 * rand - 20, f = Math.max(w / img.width, h / img.height);
    g.translate(p.x, p.y); g.rotate(((i % 2 ? 1 : -1) * 1.6 * Math.PI) / 180);
    g.shadowColor = 'rgba(16, 22, 44, .5)'; g.shadowBlur = 60; g.shadowOffsetY = 30; g.fillStyle = '#fbf8f2'; g.fillRect(-w / 2 - rand, -h / 2 - rand, w + 2 * rand, h + 2 * rand + 20); g.shadowColor = 'transparent';
    g.beginPath(); g.rect(-w / 2, -h / 2, w, h); g.clip(); g.drawImage(img, -img.width * f / 2, -img.height * f / 2, img.width * f, img.height * f);
  } else {
    const f = Math.min(p.w / img.width, p.h / img.height), w = img.width * f, h = img.height * f;
    g.shadowColor = 'rgba(20, 26, 52, .42)'; g.shadowBlur = 54; g.shadowOffsetY = 34; g.drawImage(img, p.x - w / 2, p.y + p.h / 2 - h, w, h);
  }
  g.restore();
}

async function malen(cv: HTMLCanvasElement, daten: { jahr: number; werke: Project[]; weitere: number; zahlen: { wert: string; wort: string }[]; lehre?: string }, gilt: () => boolean) {
  const { jahr, werke, weitere, zahlen, lehre } = daten;
  const [himmel, ...bilder] = await Promise.all([laden(HIMMEL), ...werke.map(async (p) => { const f = foto(p); const eigenes = f ? await laden(f) : null; return { img: eigenes ?? await laden(islandSrc(p.island.libraryId, 1254)), foto: !!eigenes }; }),
    ...['600 200px Fraunces', '500 60px Fraunces', '600 90px Caveat', '500 44px Inter'].map((f) => document.fonts.load(f).then(() => null, () => null))] as [Promise<HTMLImageElement | null>, ...Promise<{ img: HTMLImageElement | null; foto: boolean } | null>[]]);
  if (!gilt()) return false;
  const { w, h } = BILD; cv.width = w; cv.height = h; const g = cv.getContext('2d'); if (!g) return false;
  g.fillStyle = '#56688a'; g.fillRect(0, 0, w, h); g.imageSmoothingQuality = 'high';
  if (himmel) { const f = Math.max(w / himmel.width, h / himmel.height) * 1.02, bw = himmel.width * f, bh = himmel.height * f; g.drawImage(himmel, w / 2 - bw * .5, h - bh, bw, bh); }
  const oben = g.createLinearGradient(0, 0, 0, 900); oben.addColorStop(0, 'rgba(24, 36, 74, .62)'); oben.addColorStop(1, 'rgba(24, 36, 74, 0)'); g.fillStyle = oben; g.fillRect(0, 0, w, 900);
  const unten = g.createLinearGradient(0, h - 900, 0, h); unten.addColorStop(0, 'rgba(24, 30, 58, 0)'); unten.addColorStop(.55, 'rgba(24, 30, 58, .62)'); unten.addColorStop(1, 'rgba(20, 25, 50, .86)'); g.fillStyle = unten; g.fillRect(0, h - 900, w, 900);
  g.textAlign = 'center'; g.textBaseline = 'middle';
  // the title: the hand of the workshop over the number of the year
  g.save(); g.shadowColor = 'rgba(20, 28, 60, .45)'; g.shadowBlur = 40; g.shadowOffsetY = 6;
  g.fillStyle = '#ffe3b8'; g.font = '600 118px Caveat'; g.fillText('Mein Jahr in der Werkstatt', w / 2, 178);
  g.fillStyle = '#fffdf8'; g.font = '600 330px Fraunces'; g.fillText(String(jahr), w / 2, 402); g.restore();
  const platz = plaetzeImBild(werke.length); const gross = werke.length <= 2 ? 62 : werke.length <= 4 ? 54 : werke.length <= 6 ? 46 : 42;
  werke.forEach((_, i) => { const b = bilder[i]; if (b?.img) werkMalen(g, b.img, b.foto, platz[i], i); });
  // the names on small plates, all after the pictures, so no picture lies on a name
  werke.forEach((p, i) => {
    const o = platz[i]; g.font = `600 ${gross}px Fraunces`; const text = zeilen(g, p.name, o.nameW - 56), hoch = gross * 1.16, breit = Math.max(...text.map((t) => g.measureText(t).width)) + 56, bh = text.length * hoch + 26;
    g.fillStyle = 'rgba(30, 38, 70, .66)'; g.beginPath(); g.roundRect(o.x - breit / 2, o.name - hoch / 2 - 13, breit, bh, 30); g.fill();
    g.fillStyle = '#fffdf8'; text.forEach((t, k) => g.fillText(t, o.x, o.name + k * hoch + 2));
  });
  if (weitere) { g.font = '600 74px Caveat'; g.fillStyle = '#ffe3b8'; g.fillText(`und ${weitere} weitere`, w / 2, 2168); }
  // the numbers, each over its word
  const spalte = Math.min(500, (w - 200) / Math.max(1, zahlen.length)); const start = w / 2 - (spalte * (zahlen.length - 1)) / 2;
  zahlen.forEach((z, i) => { const x = start + i * spalte; g.fillStyle = '#fffdf8'; g.font = '600 124px Fraunces'; g.fillText(z.wert, x, 2316); g.fillStyle = 'rgba(255, 250, 240, .86)'; g.font = '500 42px Inter'; g.fillText(z.wort, x, 2412); });
  if (lehre) { g.fillStyle = '#ffe3b8'; g.font = '600 78px Caveat'; g.fillText(kuerze(g, `Gelernt: ${lehre}`, w - 240), w / 2, 2540); }
  g.fillStyle = 'rgba(255, 250, 240, .62)'; g.font = '500 32px Inter'; g.fillText('3Druckwerkbank', w / 2, 2640);
  return true;
}

/** The year as one picture to keep or to send. It is painted here in the browser; nothing leaves the device until the owner sends it. */
export function Jahresbild({ book }: { book: Chapter }) {
  const { projects, reports } = useStore(useShallow((s) => ({ projects: s.projects, reports: s.reports })));
  const toast = useStore((s) => s.toast);
  const cv = useRef<HTMLCanvasElement>(null); const [fertig, setFertig] = useState(false);
  const daten = useMemo(() => { const w = werkeDesJahres(projects, book.year); return { jahr: book.year, ...w, zahlen: jahreszahlen(book, fmtNum), lehre: lehreDesJahres(w.werke, archiveReports({ projects, reports })) }; }, [projects, reports, book]);
  useEffect(() => { let gilt = true; setFertig(false); if (cv.current) void malen(cv.current, daten, () => gilt).then((ok) => { if (gilt) setFertig(ok); }); return () => { gilt = false; }; }, [daten]);
  const name = `mein-jahr-${book.year}.jpg`;
  const blob = () => new Promise<Blob | null>((ok) => { try { cv.current ? cv.current.toBlob(ok, 'image/jpeg', .93) : ok(null); } catch { ok(null); } });
  const nichts = () => toast('Das Bild ließ sich nicht erzeugen. Bitte noch einmal versuchen.');
  const speichern = async () => { const b = await blob(); if (!b) return nichts(); const a = document.createElement('a'), url = URL.createObjectURL(b); a.href = url; a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(url), 10_000); };
  const kannTeilen = typeof navigator !== 'undefined' && !!navigator.canShare && navigator.canShare({ files: [new File([], 'x.jpg', { type: 'image/jpeg' })] });
  const teilen = async () => { const b = await blob(); if (!b) return nichts(); try { await navigator.share({ files: [new File([b], name, { type: 'image/jpeg' })], title: `Mein Jahr ${book.year}` }); } catch { /* closed by the owner */ } };
  return (
    <div className="jahresbild">
      <canvas ref={cv} width={BILD.w} height={BILD.h} role="img" aria-label={`Mein Jahr ${book.year}: ${daten.werke.map((p) => p.name).join(', ')}. ${daten.zahlen.map((z) => `${z.wert} ${z.wort}`).join(', ')}.`} data-fertig={fertig || undefined} />
      <div className="jahresbild__taten">
        <button type="button" className="btn btn--primary" disabled={!fertig} onClick={() => void speichern()}><IDownload width={15} height={15} /> Bild speichern</button>
        {kannTeilen ? <button type="button" className="btn" disabled={!fertig} onClick={() => void teilen()}>Teilen</button> : null}
        <p className="muted">Das Bild entsteht hier im Browser. Es geht nur dorthin, wohin du es schickst.</p>
      </div>
    </div>
  );
}
