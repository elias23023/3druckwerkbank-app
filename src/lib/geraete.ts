/**
 * The words of „Sicherheit“ in the account sheet: the list of signed-in devices and the second step. Pure, no imports (test:
 * scripts/zugang-test.mjs). The data come from `GET /api/auth/access` (server/zugang.js).
 */
export interface Geraet { id: string; name: string; since: string; seen: string; here: boolean }
export interface ZweiterSchritt { available: boolean; on: boolean; since?: string | null; codesLeft?: number }
/** shared: who else gets into the workshops of this account, and how many invitations are still open (they outlive „Überall abmelden“) */
export interface Zugang { devices: Geraet[]; second: ZweiterSchritt; shared?: { members: number; invites: number } }

/** What „Überall abmelden“ does not end, or '' when there is nothing. */
export function bleibtSatz(s: Zugang['shared']): string {
  if (!s || (!s.members && !s.invites)) return '';
  const m = s.members === 1 ? '1 Mitglied deiner Werkstätten' : `${s.members} Mitglieder deiner Werkstätten`; const e = s.invites === 1 ? '1 offene Einladung' : `${s.invites} offene Einladungen`;
  return `${[s.members ? m : '', s.invites ? e : ''].filter(Boolean).join(' und ')} ${s.members + s.invites === 1 ? 'bleibt' : 'bleiben'} davon unberührt.`;
}

const tag = (d: Date) => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86_400_000;
/** A day in words. The server notes the last use at most once an hour, so „vor 12 min“ would say more than it knows. */
export function tagWort(iso: string, now: number): string {
  const d = new Date(iso); if (!Number.isFinite(d.getTime())) return 'unbekannt';
  const n = tag(new Date(now)) - tag(d); if (n <= 0) return 'heute'; if (n === 1) return 'gestern';
  return new Intl.DateTimeFormat('de-AT', { day: 'numeric', month: 'short', ...(d.getFullYear() === new Date(now).getFullYear() ? {} : { year: 'numeric' }) }).format(d);
}
/** The second line of a device. One day for both: said once. */
export function geraetZeile(g: Geraet, now: number): string {
  const seit = tagWort(g.since, now); const wann = tagWort(g.seen, now);
  if (g.here) return `angemeldet ${/^\d/.test(seit) ? 'seit ' : ''}${seit}`;
  return seit === wann ? `angemeldet ${seit}` : `zuletzt ${wann} · angemeldet ${seit}`;
}
/** The state of the second step in one sentence. */
export function schrittSatz(z: ZweiterSchritt, now: number): string {
  if (!z.on) return 'Aus. Schaltest du ihn ein, fragt die App nach dem Passwort noch nach einem Code aus deinem Handy. Wer nur dein Passwort kennt, kommt dann nicht hinein.';
  const n = z.codesLeft ?? 0; const seit = z.since ? tagWort(z.since, now) : '';
  return `Ein${seit ? `, seit ${seit}` : ''}. ${n === 0 ? 'Alle Wiederherstellungscodes sind verbraucht.' : n === 1 ? 'Ein Wiederherstellungscode ist noch übrig.' : `${n} Wiederherstellungscodes sind noch übrig.`}${n <= 2 ? ' Neue bekommst du, wenn du ihn aus- und wieder einschaltest.' : ''}`;
}
/** Said after a recovery code was used to sign in (the gate says it in its own script, server/tor.js). */
export const restSatz = (n: number) => (n === 0 ? 'Das war dein letzter Wiederherstellungscode. Neue bekommst du im Konto unter „Sicherheit“.' : n === 1 ? 'Du hast noch einen Wiederherstellungscode.' : `Du hast noch ${n} Wiederherstellungscodes.`);
/**
 * „Codes sind gesichert“ stands where „Einschalten“ stood a moment before: a press in the first moments after the codes are on the page
 * is the second half of a double click and does not count. And who neither saved nor copied them is asked once more, like whoever closes the sheet.
 */
export const CODES_RUHE = 800;
export const codesFertig = (seitMs: number, mitgenommen: boolean): 'warten' | 'fragen' | 'weiter' => (seitMs < CODES_RUHE ? 'warten' : mitgenommen ? 'weiter' : 'fragen');
/** The step is on, but the answer with the codes never came here (or another device was faster): what to do about it. */
export const OHNE_CODES = 'Der zweite Schritt ist ein, aber die Wiederherstellungscodes sind hier nicht angekommen. Schalte ihn aus und wieder ein, dann bekommst du neue.';
/** The file with the recovery codes. */
export const codeDatei = (codes: string[], email: string, seite: string) => `Wiederherstellungscodes für 3Druckwerkbank\n${seite}\nKonto: ${email}\n\n${codes.join('\n')}\n\nJeder Code gilt einmal, statt des Codes aus der Authenticator-App.\nBewahre die Datei nicht auf dem Handy auf, auf dem die App läuft.\n`;
/** Enough digits to send? (the server decides whether it is right) */
export const codeGanz = (v: string) => /^(\d{6}|\d{12})$/.test(v.replace(/[\s-]/g, ''));
