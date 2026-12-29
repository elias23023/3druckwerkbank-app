/**
 * Deleting the account: what the server answered, as one plain sentence, and when the red button may be pressed.
 * Pure and without imports (test: `node scripts/kontoloeschen-test.mjs`). The contract is the route `POST /api/auth/delete`
 * in server/index.js: 200 { ok, private }, 401 "auth", 403 "credentials", 403 "fresh", 409 "owner", 429 "rate";
 * a database that is away answers 503 "db" like every route.
 */
export type LoeschArt =
  | 'passwort'      // 403 credentials: the password was wrong
  | 'frisch'        // 403 fresh: an account without a password, the sign-in is older than ten minutes
  | 'eigentuemer'   // 409 owner: still owns a workshop that others work in
  | 'abgemeldet'    // 401: the session is gone
  | 'zuviel'        // 429: too many tries
  | 'pause'         // 503 db: the server cannot reach its database right now
  | 'netz'          // no answer at all, or an answer that is not the server's
  | 'abgelehnt'     // any other 4xx
  | 'fehler';       // any other 5xx: the deletion stopped half way, some of it may be gone

export interface LoeschSatz { art: LoeschArt; text: string }
export interface LoeschFehler { status?: number; kind?: string; message?: string }

/** The workshop the server names in its answer to 409: „Name“, and how many more there are. */
export function werkstattAus(message: string | undefined): { name: string; weitere: number } | null {
  const m = /„(.+)“(?: und (\d+) weitere)?\. /.exec(message ?? '');
  return m ? { name: m[1], weitere: Number(m[2] ?? 0) } : null;
}

/** One German sentence (or two) for every answer that is not "deleted". */
export function loeschSatz(e: LoeschFehler | null | undefined): LoeschSatz {
  const status = e?.status; const kind = e?.kind ?? '';
  if (status === 401) return { art: 'abgemeldet', text: 'Du bist nicht mehr angemeldet. Melde dich neu an, dann kannst du das Konto löschen. Es wurde nichts gelöscht.' };
  if (status === 403 && kind === 'credentials') return { art: 'passwort', text: 'Das Passwort stimmt nicht. Es wurde nichts gelöscht.' };
  if (status === 403 && kind === 'fresh') return { art: 'frisch', text: 'Dieses Konto hat kein Passwort. Melde dich ab und wieder an: Danach kannst du es zehn Minuten lang löschen.' };
  if (status === 409 && kind === 'owner') {
    const w = werkstattAus(e?.message);
    const wem = !w ? 'Dir gehört noch eine Werkstatt, in der andere mitarbeiten.'
      : w.weitere === 0 ? `Dir gehört noch die Werkstatt „${w.name}“, in der andere mitarbeiten.`
        : `Dir gehören noch „${w.name}“ und ${w.weitere === 1 ? 'eine weitere Werkstatt' : `${w.weitere} weitere Werkstätten`}, in denen andere mitarbeiten.`;
    return { art: 'eigentuemer', text: `${wem} Entferne dort zuerst die Mitglieder oder lösche die Werkstatt. Es wurde nichts gelöscht.` };
  }
  if (status === 429) return { art: 'zuviel', text: 'Zu viele Versuche. Warte eine Viertelstunde, dann geht es wieder. Es wurde nichts gelöscht.' };
  if (status === 503 && kind === 'db') return { art: 'pause', text: 'Der Server ist gerade nicht bereit. Versuche es in einer Minute noch einmal.' };
  if (status === undefined || kind === 'no_api') return { art: 'netz', text: 'Keine Verbindung zum Server. Prüfe das Netz und versuche es noch einmal.' };
  if (status >= 500) return { art: 'fehler', text: 'Der Server hat das Löschen abgebrochen. Ein Teil kann schon gelöscht sein. Versuche es noch einmal.' };
  return { art: 'abgelehnt', text: 'Der Server hat das Löschen abgelehnt. Lade die Seite neu und versuche es noch einmal. Es wurde nichts gelöscht.' };
}

/** The red button: locked while a request runs, and until the password is typed (an account without one has nothing to type). */
export const kannLoeschen = (o: { hatPasswort: boolean; passwort: string; laeuft: boolean }): boolean => !o.laeuft && (!o.hatPasswort || o.passwort.length > 0);
