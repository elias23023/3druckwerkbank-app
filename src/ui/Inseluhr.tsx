import { useNow } from '../lib/time';
import { UHR_BOX } from '../scene/Island';

/** The clock of the Heute island (2 Dec 2026, owner: "eine echte Uhr, mit Zahlen, ohne Papier, modern"): the brass bezel is
 *  painted in the island picture, the app lays a matte anthracite dial with numbers into it and moves the hands with the
 *  real time. Box and centre come from UHR_BOX in src/scene/Island.tsx (measured in the picture). */
const N = Array.from({ length: 12 }, (_, i) => i + 1);
const T = Array.from({ length: 60 }, (_, i) => i);
const at = (deg: number, r: number) => [100 + r * Math.sin((deg * Math.PI) / 180), 100 - r * Math.cos((deg * Math.PI) / 180)] as const;

export function Inseluhr() {
  const now = useNow('second');   // the second hand; the shared clock (src/lib/time.ts) rests in a hidden tab
  const s = now.getSeconds(), m = now.getMinutes() + s / 60, h = (now.getHours() % 12) + m / 60;
  return (
    <div className="inseluhr-box" style={UHR_BOX}>
    <svg className="inseluhr" viewBox="0 0 200 200" role="img" aria-label={`Uhr: ${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`} data-h={h.toFixed(3)}>
      <defs>
        <radialGradient id="iu-blatt" cx="42%" cy="38%" r="70%"><stop offset="0" stopColor="#30343a" /><stop offset="1" stopColor="#16181b" /></radialGradient>
        <radialGradient id="iu-glas" cx="30%" cy="22%" r="60%"><stop offset="0" stopColor="#fff" stopOpacity=".16" /><stop offset=".55" stopColor="#fff" stopOpacity=".03" /><stop offset="1" stopColor="#fff" stopOpacity="0" /></radialGradient>
        <filter id="iu-schatten" x="-50%" y="-50%" width="200%" height="200%"><feDropShadow dx="1.5" dy="3" stdDeviation="1.8" floodColor="#000" floodOpacity=".55" /></filter>
        <filter id="iu-rand"><feGaussianBlur stdDeviation="3" /></filter>
      </defs>
      <circle cx="100" cy="100" r="100" fill="url(#iu-blatt)" />
      <circle cx="100" cy="100" r="98.5" fill="none" stroke="#000" strokeOpacity=".55" strokeWidth="5" filter="url(#iu-rand)" />
      {T.map((k) => { const stunde = k % 5 === 0; const [x1, y1] = at(k * 6, stunde ? 86 : 89.5); const [x2, y2] = at(k * 6, 94); return <line key={k} x1={x1} y1={y1} x2={x2} y2={y2} stroke="#cfc8bc" strokeWidth={stunde ? 2.2 : 0.9} strokeLinecap="round" opacity={stunde ? 0.95 : 0.6} />; })}
      {N.map((k) => { const [x, y] = at(k * 30, 68); return <text key={k} x={x} y={y} className="inseluhr__zahl">{k}</text>; })}
      <g filter="url(#iu-schatten)">
        <rect className="inseluhr__zeiger" x="96.25" y="50" width="7.5" height="60" rx="3.75" fill="#f4efe6" transform={`rotate(${h * 30} 100 100)`} />
        <rect className="inseluhr__zeiger inseluhr__zeiger--min" x="97.5" y="20" width="5" height="92" rx="2.5" fill="#f4efe6" transform={`rotate(${m * 6} 100 100)`} />
        <g transform={`rotate(${s * 6} 100 100)`}><rect x="99.2" y="12" width="1.6" height="110" fill="#d0773e" /><circle cx="100" cy="100" r="4.5" fill="#d0773e" /></g>
        <circle cx="100" cy="100" r="1.8" fill="#2a2a2a" />
      </g>
      <circle cx="100" cy="100" r="100" fill="url(#iu-glas)" />
    </svg>
    </div>
  );
}
