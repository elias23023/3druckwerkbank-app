// Prototype "Das Licht hat eine Richtung": where the sun really stands (time and place) becomes four numbers on the stage:
// --so-x / --so-y (unit vector towards the light, screen coordinates), --so-w (angle of the sheen), --so-l (length of the
// shadow). By night the light comes from the lanterns of the island in the middle: every sheet gets its own vector towards it.
(function () {
  const rad = Math.PI / 180, SEL = '.glass, .dock';
  // position of the sun (NOAA, short form): azimuth from north over east, elevation, both in degrees
  function sonne(date, lat, lon) {
    const d = (date - Date.UTC(2000, 0, 1, 12)) / 864e5, g = (357.529 + .98560028 * d) * rad, q = 280.459 + .98564736 * d;
    const L = (q + 1.915 * Math.sin(g) + .02 * Math.sin(2 * g)) * rad, e = (23.439 - 3.6e-7 * d) * rad;
    const ra = Math.atan2(Math.cos(e) * Math.sin(L), Math.cos(L)), dec = Math.asin(Math.sin(e) * Math.sin(L));
    const gmst = (18.697374558 + 24.06570982441908 * d) % 24, ha = (gmst * 15 + lon) * rad - ra;
    const el = Math.asin(Math.sin(lat * rad) * Math.sin(dec) + Math.cos(lat * rad) * Math.cos(dec) * Math.cos(ha));
    const az = Math.atan2(-Math.sin(ha), Math.tan(dec) * Math.cos(lat * rad) - Math.sin(lat * rad) * Math.cos(ha));
    return { az: ((az / rad) + 360) % 360, el: el / rad };
  }
  function setzen(lat, lon) {
    const stage = document.querySelector('.stage'); if (!stage) return null;
    const s = sonne(Date.now(), lat, lon), nacht = stage.dataset.night === 'true';
    stage.querySelectorAll(SEL).forEach((p) => { p.style.removeProperty('--so-x'); p.style.removeProperty('--so-y'); p.style.removeProperty('--so-w'); });
    if (!nacht && s.el > -4) {
      // the pictures of the scene are lit from the right in the morning and from the left in the evening: south is "above"
      const th = Math.max(-78, Math.min(78, (180 - s.az) * 1.15)), tief = 1 - Math.max(0, Math.min(1, s.el / 35));
      stage.style.setProperty('--so-x', Math.sin(th * rad).toFixed(3)); stage.style.setProperty('--so-y', (-Math.cos(th * rad)).toFixed(3));
      stage.style.setProperty('--so-w', `${(180 + th).toFixed(1)}deg`); stage.style.setProperty('--so-l', `${(12 + 24 * tief).toFixed(1)}px`);
      stage.style.setProperty('--so-glanz', (.15 + .09 * tief).toFixed(3)); stage.dataset.licht = 'sonne';
      return { ...s, th, tief };
    }
    // night: the lanterns of the island in the middle of the stage
    const isl = stage.querySelector('.island--active .island__body') || stage.querySelector('.island .island__body'); const r = isl.getBoundingClientRect(); const cx = r.left + r.width / 2, cy = r.top + r.height * .38;
    stage.dataset.licht = 'laterne'; stage.style.setProperty('--so-l', '14px'); stage.style.setProperty('--so-glanz', '.2');
    stage.querySelectorAll(SEL).forEach((p) => {
      const b = p.getBoundingClientRect(); let dx = cx - (b.left + b.width / 2), dy = cy - (b.top + b.height / 2); const n = Math.hypot(dx, dy) || 1; dx /= n; dy /= n;
      p.style.setProperty('--so-x', dx.toFixed(3)); p.style.setProperty('--so-y', dy.toFixed(3)); p.style.setProperty('--so-w', `${(Math.atan2(dx, -dy) / rad + 180).toFixed(1)}deg`);
    });
    return { ...s, nacht: true };
  }
  window.LI = { sonne, setzen };
})();
