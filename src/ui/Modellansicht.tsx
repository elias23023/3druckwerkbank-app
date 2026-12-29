import { useCallback, useEffect, useId, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { checkStlSize, StlError, type StlInfo } from '../lib/stl';
import { initialView, type StlView } from '../lib/stlBild';
import type { StlRequest, StlResponse } from '../lib/stl.worker';
import { ICube, IFile, IPlus, IRefresh, IX } from './Icons';

type Point = { x: number; y: number };
const clamp = (x: number, min: number, max: number) => Math.max(min, Math.min(max, x));
const number = new Intl.NumberFormat('de-AT', { maximumSignificantDigits: 6 });
const failed = 'Die Vorschau konnte nicht gestartet werden. Bitte öffne die Datei erneut.';

export function Modellansicht() {
  const [selected, select] = useState<{ file: File; key: number } | null>(null);
  const [error, fail] = useState('');
  const sequence = useRef(0);
  const chooser = useRef<HTMLInputElement>(null);
  const report = useCallback((text: string) => {
    select(null);
    fail(text);
  }, []);
  function choose(file: File) {
    try {
      if (!/\.stl$/i.test(file.name)) throw new StlError('Bitte wähle eine STL-Datei aus.');
      checkStlSize(file.size);
      fail('');
      select({ file, key: ++sequence.current });
    } catch (e) {
      report(e instanceof StlError ? e.message : failed);
    }
  }
  return (
    <section className="modell" data-sofort aria-label="Lokale 3D-Vorschau">
      <div className="modell__kopf">
        <strong className="small"><ICube aria-hidden /> 3D-Vorschau</strong>
        <label className="btn">
          <IFile width={16} height={16} aria-hidden /> {selected ? 'STL wechseln' : 'STL wählen'}
          <input ref={chooser} className="datei-leise" type="file" accept=".stl" aria-label="STL-Datei auswählen"
            onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); e.currentTarget.click(); } }}
            onChange={e => {
              const file = e.currentTarget.files?.[0];
              e.currentTarget.value = '';
              if (file) choose(file);
            }} />
        </label>
      </div>
      {error && <p className="small" role="alert">{error}</p>}
      {selected && <ModellBild key={selected.key} file={selected.file} onError={report} onClose={() => {
        select(null);
        chooser.current?.focus();
      }} />}
      <p className="xs muted">Nur auf diesem Gerät. Kein Upload. {selected ? '' : 'STL bis 12 MB und 200.000 Dreiecke.'}</p>
    </section>
  );
}

function ModellBild({ file, onError, onClose }: { file: File; onError: (text: string) => void; onClose: () => void }) {
  const [info, setInfo] = useState<StlInfo>();
  const [zoom, setZoom] = useState(100);
  const canvas = useRef<HTMLCanvasElement>(null);
  const view = useRef(initialView);
  const points = useRef(new Map<number, Point>());
  const draw = useRef<() => void>(() => {});
  const instructions = useId();

  function move(dx = 0, dy = 0, factor = 1) {
    const old = view.current;
    const next: StlView = {
      yaw: old.yaw + dx, pitch: clamp(old.pitch + dy, -Math.PI / 2, Math.PI / 2),
      zoom: clamp(old.zoom * factor, .4, 5),
    };
    if (next.zoom === old.zoom && next.yaw === old.yaw && next.pitch === old.pitch) return;
    view.current = next;
    if (next.zoom !== old.zoom) setZoom(Math.round(next.zoom * 100));
    draw.current();
  }
  function reset() {
    view.current = initialView;
    setZoom(100);
    draw.current();
  }

  useEffect(() => {
    const el = canvas.current!;
    const ctx = el.getContext('2d');
    if (!ctx) { onError(failed); return; }
    let worker: Worker;
    try {
      worker = new Worker(new URL('../lib/stl.worker.ts', import.meta.url), { type: 'module' });
    } catch { onError(failed); return; }
    // At most one frame in transit. Input replaces the pending view, never queues stale frames.
    let busy = true, pending = false, closed = false;
    const request = (data: StlRequest) => worker.postMessage(data);
    draw.current = () => {
      if (closed || !el.clientWidth || !el.clientHeight) return;
      if (busy) { pending = true; return; }
      pending = false;
      busy = true;
      const scale = points.current.size ? 1 : clamp(window.devicePixelRatio || 1, 2, 2.5);
      request({ view: view.current, width: el.clientWidth * scale, height: el.clientHeight * scale });
    };
    const resize = new ResizeObserver(() => draw.current());
    const wheel = (e: WheelEvent) => {
      if (e.ctrlKey || e.metaKey || !e.deltaY) return;
      e.preventDefault();
      move(0, 0, e.deltaY < 0 ? 1.1 : 1 / 1.1);
    };
    function stop() {
      closed = true;
      worker.terminate();
      resize.disconnect();
      el.removeEventListener('wheel', wheel);
    }
    const fail = (text: string) => {
      if (closed) return;
      stop();
      onError(text);
    };
    worker.onerror = worker.onmessageerror = () => fail(failed);
    worker.onmessage = ({ data }: MessageEvent<StlResponse>) => {
      if (closed) return;
      busy = false;
      if ('error' in data) { fail(data.error); return; }
      if ('info' in data) {
        setInfo(data.info);
        resize.observe(el);
        el.addEventListener('wheel', wheel, { passive: false });
        return;
      }
      try {
        if (el.width !== data.width) el.width = data.width;
        if (el.height !== data.height) el.height = data.height;
        ctx.putImageData(new ImageData(data.pixels, data.width, data.height), 0, 0);
      } catch { fail(failed); return; }
      if (pending) draw.current();
    };
    request({ file });
    return stop;
  }, [file, onError]);

  function drag(e: PointerEvent<HTMLCanvasElement>) {
    const active = points.current;
    const before = active.get(e.pointerId);
    if (!before) return;
    const next = { x: e.clientX, y: e.clientY };
    active.set(e.pointerId, next);
    if (active.size === 1) {
      move((next.x - before.x) * .012, (next.y - before.y) * .012);
    } else {
      const other = [...active.values()].find(p => p !== next)!;
      const distance = (p: Point) => Math.max(8, Math.hypot(p.x - other.x, p.y - other.y));
      move(0, 0, distance(next) / distance(before));
    }
  }
  function end(e: PointerEvent<HTMLCanvasElement>) {
    if (points.current.delete(e.pointerId) && !points.current.size) draw.current();
  }
  function key(e: KeyboardEvent<HTMLCanvasElement>) {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const step = Math.PI / 12;
    switch (e.key) {
      case 'ArrowLeft': move(-step); break;
      case 'ArrowRight': move(step); break;
      case 'ArrowUp': move(0, -step); break;
      case 'ArrowDown': move(0, step); break;
      case '+': case '=': move(0, 0, 1.2); break;
      case '-': move(0, 0, 1 / 1.2); break;
      case '0': case 'Home': reset(); break;
      default: return;
    }
    e.preventDefault();
    e.stopPropagation();
  }

  return (
    <>
      <div className="modell__datei small">
        <b className="ellipsis" title={file.name}>{file.name}</b>
        <button type="button" className="btn btn--icon" aria-label="Vorschau schließen" onClick={onClose}><IX /></button>
      </div>
      <div className="modell__raum">
        <canvas ref={canvas} tabIndex={0} role="group" aria-label={'3D-Modell ' + file.name}
          aria-describedby={instructions} onKeyDown={key}
          onPointerDown={e => {
            if (e.button !== 0 || points.current.size >= 2) return;
            e.currentTarget.setPointerCapture(e.pointerId);
            points.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
          }}
          onPointerMove={drag} onPointerUp={end} onPointerCancel={end} onLostPointerCapture={end} />
      </div>
      <div role="status" className="modell__daten small">
        {info ? <>
          <b>{info.size.map(n => number.format(n)).join(' × ')}</b> (X, Y, Z ohne Einheit)
          <p className="xs muted">{info.format} · {number.format(info.triangles)} {info.triangles === 1 ? 'Dreieck' : 'Dreiecke'}
            {info.skipped ? ' · ' + number.format(info.skipped) + ' ohne Fläche übersprungen' : ''}</p>
        </> : 'Modell wird gelesen …'}
      </div>
      <div className="modell__werkzeug">
        <button type="button" className="btn btn--icon" aria-label="Verkleinern" onClick={() => move(0, 0, 1 / 1.2)}>−</button>
        <span className="small">{zoom} %</span>
        <button type="button" className="btn btn--icon" aria-label="Vergrößern" onClick={() => move(0, 0, 1.2)}><IPlus /></button>
        <button type="button" className="btn" aria-label="Ansicht zurücksetzen" onClick={reset}><IRefresh width={16} height={16} /> Zurücksetzen</button>
      </div>
      <p className="xs muted" id={instructions}>Zum Drehen ziehen oder Pfeiltasten nutzen. Zoomen mit zwei Fingern, Mausrad oder + und −. Die Taste 0 setzt die Ansicht zurück.</p>
    </>
  );
}
