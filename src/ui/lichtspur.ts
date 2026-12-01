// Light under the pointer: glass sheets and buttons get a soft light where the mouse is (rules: desktop.css of the look,
// part 13). This only writes the place of the pointer as --lx / --ly (px inside the element) on the sheet and on the
// button under it; whether and how it shows is CSS. Following needs a mouse (one write per frame at most, nothing at rest); a press or a touch writes its place once.
const SHEET = '.glass, .dock, .feld-etikett, .island__name, .project-hero__schild';
const KNOB = '.btn, [data-w3], .pill, .chip, .seg > button, .tabs > button, .dock button, .input, .select, .textarea, .item--click, .sim-item, .dev-row, .place-hit, .cmd__item, .tile, .m-row--click, .m-ico';

/** A range input shows how far it is filled (the look draws the track from --p). */
export const fuell = (value: number, min: number, max: number) => ({ '--p': `${max > min ? Math.round(((value - min) / (max - min)) * 1000) / 10 : 0}%` }) as React.CSSProperties;

export function startLichtspur() {
  let raf = 0, x = 0, y = 0, target: Element | null = null;
  const put = (el: Element | null) => { if (!(el instanceof HTMLElement)) return; const r = el.getBoundingClientRect(); el.style.setProperty('--lx', `${Math.round(x - r.left)}px`); el.style.setProperty('--ly', `${Math.round(y - r.top)}px`); };
  const frame = () => { raf = 0; const t = target; if (!t || !t.isConnected) return; const knob = t.closest(KNOB); put(knob); const sheet = t.closest(SHEET); if (sheet !== knob) put(sheet); };
  // a touch or a press: the place is known at once, so what is pressed can light up there (:active)
  addEventListener('pointerdown', (e) => { x = e.clientX; y = e.clientY; target = e.target instanceof Element ? e.target : null; if (raf) { cancelAnimationFrame(raf); } frame(); }, { passive: true });
  addEventListener('pointermove', (e) => { if (e.pointerType !== 'mouse') return; x = e.clientX; y = e.clientY; target = e.target instanceof Element ? e.target : null; if (!raf) raf = requestAnimationFrame(frame); }, { passive: true });
}
