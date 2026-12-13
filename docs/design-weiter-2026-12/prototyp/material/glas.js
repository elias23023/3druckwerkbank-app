// Prototype "Namen auf Opalglas": the larch frame of the opal plate (two helper elements), and the plate at the foot of the island in the inner world of a project
(function () {
  const el = (cls) => { const i = document.createElement('i'); i.className = cls; i.setAttribute('aria-hidden', 'true'); return i; };
  window.GL = {
    opal() { document.querySelectorAll('.project-hero__schild').forEach((s) => { if (s.querySelector('.op-rahmen')) return; s.appendChild(el('op-rahmen')); s.appendChild(el('op-rahmen-licht')); }); },
    // the inner world of a project: the plate at the foot of its island
    innen() { const isl = document.querySelector('.stage .island--active'), h1 = document.querySelector('.feld-kopf--projekt h1'); if (!isl || !h1 || isl.querySelector('.insel-opal')) return; const name = h1.childNodes[0].textContent.trim();
      const d = document.createElement('div'); d.className = 'insel-opal'; d.innerHTML = `<b>${name}</b><i class="op-rahmen" aria-hidden="true"></i><i class="op-rahmen-licht" aria-hidden="true"></i>`; isl.appendChild(d); },
  };
})();
