import { Sheet } from './Sheet';
import { Field } from './Glass';
import { IInfo } from './Icons';
import { useStore, type SheetKind } from '../store';
import { useAuth, isPrivateSite } from '../lib/cloud';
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
          <li>Dazu kommen die letzte Wettervorhersage, ein paar Schalter für das Aussehen, nach manchen Schritten eine Sicherungskopie des vorigen Stands (du kannst sie im Konto entfernen), nach einem Wechsel des Kontos die Änderungen, die das vorige Konto noch nicht hatte, und beim Einlesen einer Sicherung die Nummern der Dateien, die schon hochgeladen sind.</li>
          <li>Mit Konto merkt sich dieser Browser deine E-Mail-Adresse und deinen Namen, damit die App auch ohne Verbindung weiß, wer angemeldet ist. Beim Abmelden wird das gelöscht.</li>
          <li>Der Browser hält die Dateien der App und ihre Bilder vor, damit sie ohne Netz startet. Mit Konto kommen bis zu 120 deiner Fotos dazu. Sie werden von diesem Gerät gelöscht, sobald du dich abmeldest.</li>
        </ul>
      </Field>

      <Field label="Auf dem Server, wenn du ein Konto hast">
        <ul className="konto-liste small">
            <li>das Konto: deine E-Mail-Adresse, das Passwort nur als Hash, der Zeitpunkt der letzten Anmeldung{auth.google ? '; bei der Anmeldung mit Google auch Name, Link zum Profilbild und die Kennung von Google' : ''}</li>
            <li>je Anmeldung eine Sitzung, als Prüfsumme mit Ablaufdatum, dazu Browser und Art des Geräts („Chrome auf Windows“), der Beginn und die letzte Nutzung, auf die Stunde genau. Keine Internetadresse. Du siehst die Liste im Konto unter „Sicherheit“ und kannst jedes Gerät abmelden.</li>
            <li>sobald du den zweiten Schritt einrichtest: sein Schlüssel, verschlüsselt, auch wenn du das Einrichten abbrichst; ist er eingeschaltet, dazu die Wiederherstellungscodes und die Browser, die ihn schon einmal geschafft haben, nur als Prüfsumme. Das alles wird gelöscht, wenn du ihn ausschaltest oder dein Konto löschst.</li>
            {auth.mail === false ? null : <li>eine Registrierung, die auf den Link aus der E-Mail wartet: die E-Mail-Adresse und das gewählte Passwort als Hash. Sie gilt eine Stunde. Gelöscht wird sie, wenn das Konto angelegt ist, sonst bei einer der nächsten Registrierungen.{isPrivateSite() ? ' Ein erster Link für eine freigegebene Adresse ohne Konto („Erstes Mal hier?“) liegt ebenso dort, nur mit der Adresse und ohne Passwort.' : ''}</li>}
            <li>deine Werkstätten mit allen Einträgen, deinen Einstellungen samt Ort, den Mitgliedern und offenen Einladungen (die eingeladene E-Mail-Adresse, sieben Tage lang)</li>
            <li>Fotos und Dateien, die du hochlädst. Nur Mitglieder der Werkstatt können sie abrufen.</li>
            <li>bei Konten aus der Zeit vor den gemeinsamen Werkstätten: auch der Stand der Werkstatt von damals</li>
            <li>Zähler gegen zu viele Versuche, etwa beim Anmelden: eine gekürzte Prüfsumme von Internetadresse (IP), E-Mail-Adresse oder Konto mit Uhrzeit. Was älter als ein Tag ist, wird beim nächsten Aufräumen gelöscht.</li>
            <li>hat der Betreiber dein Konto angelegt und du löschst es: danach eine Prüfsumme davon, damit es nicht von selbst wieder entsteht</li>
            <li>mit verbundener Bambu-Cloud: die E-Mail-Adresse des Bambu-Kontos und seine Nummer; der Zugangsschlüssel liegt verschlüsselt. Dein Bambu-Passwort wird nicht gespeichert.</li>
            <li>Im Fehlerprotokoll stehen Zeit, Art der Anfrage und Fehlercode, keine Inhalte, Namen oder E-Mail-Adressen.</li>
        </ul>
      </Field>

      <Field label="Dienste von außen">
        <ul className="konto-liste small">
          <li>Wetter: Dein Browser fragt Open-Meteo direkt, mit den Koordinaten des gewählten Orts, bei der Ortssuche mit dem getippten Namen. Open-Meteo sieht dabei deine Internetadresse (IP). Ohne Ort wird kein Wetter geholt.</li>
          <li>Bambu-Cloud: nur, wenn der Eigentümer einer Werkstatt sie verbindet. Dann spricht der Server mit Bambu, nicht dein Browser; auch die Vorschaubilder holt der Server.</li>
          {auth.google ? <li>Anmeldung mit Google: Das Anmeldefeld lädt dafür ein Skript von Google. Meldest du dich so an, kommt auch dein Profilbild von dort.</li> : null}
          <li>{auth.mail === false ? 'Dieser Server verschickt keine E-Mails: Es gibt keine Bestätigung per E-Mail und keinen Link für ein neues Passwort.' : 'E-Mails zur Bestätigung, zum Passwort, zu Einladungen und zur Sicherheit deines Kontos (etwa bei einer Anmeldung mit einem neuen Gerät, wenn jemand deine Einladung annimmt, eine Werkstatt oder dein Konto gelöscht oder eine vollständige Sicherung heruntergeladen wird) verschickt der Server über das Postfach dieser Seite.'}</li>
          <li>Schriften, Bilder und Skripte kommen von dieser Seite selbst. Es gibt keine Werbung, keine Statistik und keine Tracker. Links zu Herstellern und Händlern öffnen sich erst, wenn du sie antippst.</li>
        </ul>
      </Field>

      <Field label="Cookies">
        <p className="small">Zwei, und nur mit Konto. Skripte können beide nicht lesen. <code>__Host-wb_session</code> hält dich angemeldet. Es gilt 30 Tage und verlängert sich, solange du die App nutzt; beim Abmelden wird es gelöscht. <code>__Host-wb_geraet</code> merkt sich ein Jahr lang nur, dass du dich in diesem Browser schon einmal angemeldet hast. So kann dich niemand aussperren, der zu deiner Adresse falsche Passwörter eingibt, und der Server erkennt, ob er dir eine E-Mail über ein neues Gerät schickt. Es bleibt beim Abmelden. Löschst du dein Konto, geht es in diesem Browser sofort, auf anderen Geräten nach dem Jahr.</p>
      </Field>

      <Field label="Daten mitnehmen">
        <p className="small">„Sicherung speichern“ lädt {isDemo ? 'die Beispiel-Werkstatt' : 'deine Werkstatt'} als Datei herunter. Fotos, die als Datei auf dem Server liegen, stehen darin als Link, nicht als Bild. In den Einstellungen unter „Sicherung“ lädt der Eigentümer einer Werkstatt alles samt Bildern und Dateien in einem ZIP, auch die, die in den letzten Wochen entfernt wurden und noch auf dem Server liegen (Ordner „Ohne Projekt“); der Server merkt sich davon nur Zeitpunkt, Größe und Zahl der Dateien.</p>
        <button className="btn btn--sm" style={{ alignSelf: 'flex-start' }} onClick={exportDatei}>Sicherung speichern</button>
      </Field>

      <Field label="Daten löschen">
        <ul className="konto-liste small">
          <li>Auf diesem Gerät: Alles entfernst du, indem du im Browser die Websitedaten dieser Seite löschst. In den Einstellungen kannst du die Werkstatt leeren (Projekte, Rollen, Drucke und Termine). Bist du angemeldet, wird sie auch im Konto geleert.{isPrivateSite() ? ' Diese Seite ist privat: Beim Abmelden verschwindet auch die Kopie in diesem Browser.' : ' Beim Abmelden bleibt deine eigene Werkstatt in diesem Browser; die Kopie einer fremden Werkstatt wird entfernt.'}</li>
          <li>Auf dem Server: „Konto löschen“ entfernt das Konto und deine Werkstätten mit allen Einträgen und Dateien. Vorher steht dort, was geht und was bleibt.{auth.mail === false ? '' : ' Danach geht eine letzte E-Mail darüber an deine Adresse.'}</li>
          <li>Ein Foto oder eine Datei, die du aus einem Eintrag entfernst, bleibt noch mindestens 30 Tage auf dem Server, damit „Rückgängig“ geht. Danach wird sie aufgeräumt.</li>
        </ul>
        {auth.user ? <button className="btn btn--sm" style={{ alignSelf: 'flex-start' }} onClick={kontoLoeschenOeffnen}>Konto löschen …</button> : <span className="xs muted">Zum Löschen des Kontos musst du angemeldet sein.</span>}
      </Field>

      <Field label="Wen du fragen kannst">
        <p className="small">Verantwortlich ist der Betreiber dieser Seite. Er weiß auch, wo der Server steht und was dessen Anbieter zusätzlich aufzeichnet; die App selbst kann das nicht wissen.</p>
        <p className="small">{kontakt ? <>Kontakt: {kontakt}</> : 'Der Betreiber hat hier noch keinen Kontakt eingetragen.'}</p>
        <p className="xs muted">Diese Seite beschreibt, was die App tut. Sie ist keine rechtliche Auskunft.</p>
      </Field>
    </Sheet>
  );
}
