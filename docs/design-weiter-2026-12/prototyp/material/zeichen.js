// Prototype "Wo gearbeitet wird, brennt Licht": an island where something runs has its lights on. By day its own night picture
// is laid over it (lighten: only lit windows, lanterns and strings of lights show); by night it stands in an amber glow.
(function () {
  window.ZE = {
    // names: image ids of the islands whose lights are on (e.g. ['druck', 'material', 'art-halterung'])
    an(names) {
      const nacht = document.querySelector('.stage')?.dataset.night === 'true'; const done = [];
      document.querySelectorAll('.stage .island').forEach((isl) => {
        const img = isl.querySelector('.island__img:not(.island__img--nacht)'); if (!img || isl.style.opacity === '0') return; const m = (img.currentSrc || img.src).match(/insel-([a-z0-9-]+?)-(\d+)\.webp/); if (!m || !names.includes(m[1])) return;
        if (nacht) { isl.classList.add('li-hof'); if (!isl.querySelector('.li-schein')) { const sch = document.createElement('i'); sch.className = 'li-schein'; sch.setAttribute('aria-hidden', 'true'); isl.prepend(sch); } done.push(m[1] + ' (Hof)'); return; }
        if (isl.querySelector('.li-an')) return; const n = new Image(); n.className = 'island__img li-an'; n.alt = ''; n.src = img.src.replace(/insel-([a-z0-9-]+?)-(\d+)\.webp/, 'insel-$1-nacht-$2.webp'); n.width = img.width; n.height = img.height; n.setAttribute('aria-hidden', 'true');
        img.after(n); done.push(m[1]);
      });
      return done;
    },
  };
})();
