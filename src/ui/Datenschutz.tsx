import { Sheet } from './Sheet';
import { Field } from './Glass';
import { IInfo } from './Icons';
import { useStore, type SheetKind } from '../store';
import { useAuth, liveMode, isPrivateSite } from '../lib/cloud';
import { isDemo } from '../lib/workspace';
import { exportDatei, kontoLoeschenOeffnen } from './Konto';

/**
 * Whom to ask: one line of the operator of THIS installation (a name and a way to reach them). It comes from the server's
 * configuration (`contact` in the answer of /api/health, `AuthState.contact`); a build for one fixed installation may set it here.
 * Without either the page says that the operator has entered none yet. Nothing is made up here.
 */
const KONTAKT = '';

// The sheet this page was opened from (account, settings): its foot leads back there. Noted when the page opens.
let davor: SheetKind | undefined;
useStore.subscribe((s, p) => { if (s.ui.sheet?.kind === 'datenschutz' && p.ui.sheet?.kind !== 'datenschutz') davor = p.ui.sheet?.kind === 'konto' ? { kind: 'konto' } : p.ui.sheet; });
const ZURUECK: Partial<Record<SheetKind['kind'], string>> = { konto: 'Zurück zum Konto', einstellungen: 'Zurück zu den Einstellungen', ueber: 'Zurück', menue: 'Zurück zum Menü' };

/**
 * What is stored where, which outside services are asked, and the ways to take the data along or delete it. Information for the
 * people who use the app, not legal advice. Every sentence describes what the code does (server/*.js, src/lib, public/sw.js);
 * what the code cannot know (where the server stands, what its host logs) is left to the operator.
 */
export function DatenschutzSheet() {
  const close = useStore((s) => s.closeSheet);
  const open = useStore((s) => s.openSheet);
  const auth = useAuth();
  const zurueck = davor && ZURUECK[davor.kind] ? davor : undefined;
  const kontakt = auth.contact || KONTAKT;
  return (
    <Sheet title="Datenschutz" icon={<IInfo />} onClose={close} foot={zurueck ? <button className="btn" onClick={() => open(zurueck)}>{ZURUECK[zurueck.kind]}</button> : undefined}>
      <p className="small">Was die 3Druckwerkbank speichert, wo es liegt und wie du es wieder loswirst. Ohne Konto bleibt deine Werkstatt in diesem Browser.</p>

      <Field label="Auf diesem Gerät">
        <ul className="konto-liste small">
          <li>Deine Werkstatt liegt im Speicher dieses Browsers: Projekte, Rollen, Geräte, Drucke, Aufgaben, Termine, Einkaufsliste, Entwürfe und die Einstellungen samt dem gewählten Ort. Die Beispiel-Werkstatt liegt getrennt daneben.</li>
          <li>Dazu kommen die letzte Wettervorhersage, ein paar Schalter für das Aussehen und nach manchen Schritten eine Sicherungskopie des vorigen Stands.</li>
          <li>Mit Konto merkt sich dieser Browser deine E-Mail-Adresse und deinen Namen, damit die App auch ohne Verbindung weiß, wer angemeldet ist. Beim Abmelden wird das gelöscht.</li>
          <li>Der Browser hält die Dateien der App und ihre Bilder vor, damit sie ohne Netz startet.{liveMode ? ' Mit Konto kommen bis zu 120 deiner Fotos dazu. Sie werden von diesem Gerät gelöscht, sobald du dich abmeldest.' : ''}</li>
        </ul>
      </Field>

      <Field label="Auf dem Server, wenn du ein Konto hast">
        {liveMode ? (
          <ul className="konto-liste small">
            <li>das Konto: deine E-Mail-Adresse, das Passwort nur als Hash, der Zeitpunkt der letzten Anmeldung{auth.google ? '; bei der Anmeldung mit Google auch Name, Link zum Profilbild und die Kennung von Google' : ''}</li>
            <li>je Anmeldung eine Sitzung, als Prüfsumme mit Ablaufdatum</li>
            <li>deine Werkstätten mit allen Einträgen, deinen Einstellungen samt Ort, den Mitgliedern und offenen Einladungen (die eingeladene E-Mail-Adresse, sieben Tage lang)</li>
            <li>Fotos und Dateien, die du hochlädst. Nur Mitglieder der Werkstatt können sie abrufen.</li>
            <li>bei Konten aus der Zeit vor den gemeinsamen Werkstätten: auch der Stand der Werkstatt von damals</li>
            <li>Zähler gegen zu viele Versuche, etwa beim Anmelden: eine gekürzte Prüfsumme von Internetadresse (IP), E-Mail-Adresse oder Konto mit Uhrzeit. Was älter als ein Tag ist, wird beim nächsten Aufräumen gelöscht.</li>
            <li>mit verbundener Bambu-Cloud: die E-Mail-Adresse des Bambu-Kontos und seine Nummer; der Zugangsschlüssel liegt verschlüsselt. Dein Bambu-Passwort wird nicht gespeichert.</li>
            <li>Im Fehlerprotokoll stehen Zeit, Art der Anfrage und Fehlercode, keine Inhalte, Namen oder E-Mail-Adressen.</li>
          </ul>
        ) : <p className="small">Mit Konto liegen deine E-Mail-Adresse, das Passwort als Hash und der Stand deiner Werkstatt auf dem Server dieser Seite.</p>}
      </Field>

      <Field label="Dienste von außen">
        <ul className="konto-liste small">
          <li>Wetter: Dein Browser fragt Open-Meteo direkt, mit den Koordinaten des gewählten Orts, bei der Ortssuche mit dem getippten Namen. Open-Meteo sieht dabei deine Internetadresse (IP). Ohne Ort wird kein Wetter geholt.</li>
          {liveMode ? <li>Bambu-Cloud: nur, wenn der Eigentümer einer Werkstatt sie verbindet. Dann spricht der Server mit Bambu, nicht dein Browser; auch die Vorschaubilder holt der Server.</li> : null}
          {auth.google ? <li>Anmeldung mit Google: Das Anmeldefeld lädt dafür ein Skript von Google. Meldest du dich so an, kommt auch dein Profilbild von dort.</li> : null}
          {liveMode ? <li>{auth.mail === false ? 'Dieser Server verschickt keine E-Mails: Es gibt keine Bestätigung per E-Mail und keinen Link für ein neues Passwort.' : 'E-Mails zur Bestätigung, zum Passwort und zu Einladungen verschickt der Server über das Postfach dieser Seite.'}</li> : null}
          <li>Schriften, Bilder und Skripte kommen von dieser Seite selbst. Es gibt keine Werbung, keine Statistik und keine Tracker. Links zu Herstellern und Händlern öffnen sich erst, wenn du sie antippst.</li>
        </ul>
      </Field>

      <Field label="Cookies">
        <p className="small">{liveMode
          ? <>Ein einziges, und nur mit Konto: <code>__Host-wb_session</code> hält dich angemeldet. Skripte können es nicht lesen. Es gilt 30 Tage und verlängert sich, solange du die App nutzt; beim Abmelden wird es gelöscht.</>
          : 'Ein einziges, und nur mit Konto: Es hält dich angemeldet und wird beim Abmelden gelöscht.'}</p>
      </Field>

      <Field label="Daten mitnehmen">
        <p className="small">„JSON exportieren“ lädt {isDemo ? 'die Beispiel-Werkstatt' : 'deine Werkstatt'} als Datei herunter; dieselbe Datei gibt es in den Einstellungen.{liveMode ? ' Fotos, die als Datei auf dem Server liegen, stehen darin als Link, nicht als Bild.' : ''}</p>
        <button className="btn btn--sm" style={{ alignSelf: 'flex-start' }} onClick={exportDatei}>JSON exportieren</button>
      </Field>

      <Field label="Daten löschen">
        <ul className="konto-liste small">
          <li>Auf diesem Gerät: Alles entfernst du, indem du im Browser die Websitedaten dieser Seite löschst. In den Einstellungen kannst du die Werkstatt leeren (Projekte, Rollen, Drucke und Termine).{liveMode ? ' Bist du angemeldet, wird sie auch im Konto geleert.' : ''}{liveMode ? (isPrivateSite() ? ' Diese Seite ist privat: Beim Abmelden verschwindet auch die Kopie in diesem Browser.' : ' Beim Abmelden bleibt deine eigene Werkstatt in diesem Browser; die Kopie einer fremden Werkstatt wird entfernt.') : ''}</li>
          {liveMode ? <li>Auf dem Server: „Konto löschen“ entfernt das Konto und deine Werkstätten mit allen Einträgen und Dateien. Vorher steht dort, was geht und was bleibt.</li> : null}
          {liveMode ? <li>Ein Foto oder eine Datei, die du aus einem Eintrag entfernst, bleibt noch mindestens 30 Tage auf dem Server, damit „Rückgängig“ geht. Danach wird sie aufgeräumt.</li> : null}
        </ul>
        {liveMode && auth.user ? <button className="btn btn--sm" style={{ alignSelf: 'flex-start' }} onClick={kontoLoeschenOeffnen}>Konto löschen …</button> : liveMode ? <span className="xs muted">Zum Löschen des Kontos musst du angemeldet sein.</span> : null}
      </Field>

      <Field label="Wen du fragen kannst">
        <p className="small">Verantwortlich ist der Betreiber dieser Seite. Er weiß auch, wo der Server steht und was dessen Anbieter zusätzlich aufzeichnet; die App selbst kann das nicht wissen.</p>
        <p className="small">{kontakt ? <>Kontakt: {kontakt}</> : 'Der Betreiber hat hier noch keinen Kontakt eingetragen.'}</p>
        <p className="xs muted">Diese Seite beschreibt, was die App tut. Sie ist keine rechtliche Auskunft.</p>
      </Field>
    </Sheet>
  );
}
