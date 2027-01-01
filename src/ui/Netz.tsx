// The last net under every part of the app: one bad entry of a member must never take a page away from everybody. What comes in is checked in
// normalizeState (src/store.ts); what slips through there stops only the part that draws it. Every world, every page of the phone, every sheet, the
// search, the bell and the small strips have their own net, so head, tabs, account and the other pages stay usable.
import { Component, type ReactNode } from 'react';
import { useStore } from '../store';

/** What a part shows when it cannot be fetched or throws while drawing: a small notice above the rest of the app, which stays. */
export function TeilFehler({ text, again, knopf = 'Noch einmal' }: { text: string; again: () => void; knopf?: string }) {
  return <div className="teil-fehler" role="alert"><span>{text}</span><button type="button" onClick={again}>{knopf}</button></div>;
}

export interface Netzwort {
  /** what is open in this part: with another one (the next page, the next project, the next sheet) the net is whole again */ wo?: string;
  /** its sentence; '' = nothing is shown (a sign, a strip: the page is complete without it) */ text?: string;
  /** a card or a panel: the sentence stands in its place instead of above the page */ hier?: boolean;
  /** a part that lies over the page (sheet, search) is closed instead of tried again */ zu?: () => void;
}
/** The net of the search (both shells). */
export const SUCHNETZ: Netzwort = { text: 'Die Suche konnte nicht dargestellt werden.', zu: () => useStore.getState().setCommand(false) };
export class Netz extends Component<Netzwort & { children: ReactNode }, { error: boolean }> {
  state = { error: false };
  static getDerivedStateFromError() { return { error: true }; }
  componentDidCatch(error: Error) { console.error('3Druckwerkbank (Teil):', error); }
  componentDidUpdate(vorher: Netzwort & { children: ReactNode }) {
    // A card or a strip tries again whenever its page draws it anew, so it is back once the entry is put right. A notice above the page does not: it would
    // come and go under the finger on its button. (Drawn by this state alone the children are the same: no circle.)
    const { wo, hier, text, children } = this.props;
    if (this.state.error && (vorher.wo !== wo || ((hier || text === '') && vorher.children !== children))) this.setState({ error: false });
  }
  render() {
    const { hier, text = `Dieser ${hier ? 'Teil' : 'Bereich'} konnte nicht dargestellt werden.`, zu, children } = this.props;
    if (!this.state.error) return children;
    if (hier && text) return <p className="muted small" role="status">{text}</p>;
    return text ? <TeilFehler text={text} knopf={zu ? 'Schließen' : undefined} again={() => { this.setState({ error: false }); zu?.(); }} /> : null;
  }
}
