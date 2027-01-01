import { useId } from 'react';
import { IChevR, IPlus } from '../ui/Icons';
import { useNurLesen } from '../ui/Lesen';
import { Netz } from '../ui/Netz';

/** A card of the phone. `onMore`: the whole head opens everything (the button at its end reaches over the head: runde/handy.css,
 *  .m-kopf; sign, title and count stay direct children of the h3, the look draws them there).
 *  `onAdd`: a round "+" in the head, beside the count, so that adding is not at the end of a long list (its name is `addLabel`,
 *  also as text for tools that look for the button by its words). It always writes, so whoever only reads does not get it.
 *  A card with a title is a named region: its name is the title alone, not the count and the buttons of the head. */
export function Card({ title, icon, count, children, onMore, onAdd, addLabel }: { title?: string; icon?: React.ReactNode; count?: number | string; children: React.ReactNode; onMore?: () => void; onAdd?: () => void; addLabel?: string }) {
  const nurLesen = useNurLesen(), kopf = useId();
  return <section className="glass m-card" aria-labelledby={title ? kopf : undefined}>{title ? <h3 aria-level={2} className={onMore ? 'm-kopfzeile' : undefined}>
    {icon}<span className="m-kopf__titel" id={kopf}>{title}</span>{count !== undefined ? <span className="cnt pill xs">{count}</span> : null}
    {onAdd && !nurLesen ? <button className="btn btn--icon btn--ghost m-plus" onClick={onAdd} title={addLabel}><IPlus aria-hidden /><span className="m-nur-sr">{addLabel}</span></button> : null}
    {onMore ? <button className="m-kopf" onClick={onMore} aria-label={`${title}: alles anzeigen`}><IChevR aria-hidden /></button> : null}
  </h3> : null}<Netz hier>{children}</Netz></section>;
}
