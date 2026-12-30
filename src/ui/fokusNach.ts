/** The keyboard goes to the first thing that fits, as soon as it is there: a command or a hint changed the world, its parts come a moment later.
 *  Never at once: the search or the sheet that called this is still closing and gives the focus back to the button that opened it. */
export function fokusNach(selector: string) {
  const suche = (tries: number) => {
    const el = document.querySelector<HTMLElement>(selector);
    if (el) { el.focus(); el.scrollIntoView({ block: 'nearest' }); return; }
    if (tries > 0) window.setTimeout(() => suche(tries - 1), 60);
  };
  window.setTimeout(() => suche(30), 0);
}
