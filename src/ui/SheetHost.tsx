import type { SheetKind } from '../store';
import { ProjektForm } from '../forms/ProjektForm';
import { SpuleForm } from '../forms/SpuleForm';
import { FachSheet } from './Fachwahl';
import { AbschliessenSheet } from '../forms/AbschliessenSheet';
import { DruckSheet } from '../forms/DruckSheet';
import { GeraetSheet } from '../forms/GeraetSheet';
import { NeuerDruckSheet } from '../forms/NeuerDruckSheet';
import { VersionSheet } from '../forms/VersionSheet';
import { BerichtSheet } from '../forms/BerichtSheet';
import { GeraetForm, GeraeteSheet } from '../forms/GeraetForm';
import { EinstellungenSheet, UeberSheet } from './About';
import { ProjektDetailSheet } from '../forms/ProjektDetail';
import { HinweiseSheet } from './HinweiseBogen';
import { KontoSheet } from './Konto';
import { BereichSheet, MenueSheet } from './BereichBogen';
import { OrtSheet } from './OrtBogen';
import { DatenschutzSheet } from './Datenschutz';
import { WerkstattSheet } from './WerkstattBogen';
import { AlleInselnSheet, VorlagenSheet } from './AlleInseln';
import { JahrbuchSheet } from './Jahrbuch';
import { MaterialratSheet } from './Materialrat';
import { TerminSheet } from '../forms/TerminForm';
import { NeuSheet } from '../mobile/NeuBogen';
import { EingangSheet } from '../forms/EingangBogen';

export function SheetHost({ sheet }: { sheet: SheetKind }) {
  switch (sheet.kind) {
    case 'projektForm': return <ProjektForm key={sheet.projectId ?? 'neu'} projectId={sheet.projectId} titel={sheet.titel} />;
    case 'spule': return <SpuleForm key={sheet.spoolId ?? 'neu'} spoolId={sheet.spoolId} fach={sheet.fach} />;
    case 'fach': return <FachSheet key={`${sheet.deviceId}:${sheet.index}`} deviceId={sheet.deviceId} index={sheet.index} />;
    case 'geraet': return <GeraetSheet key={sheet.deviceId} deviceId={sheet.deviceId} reiter={sheet.reiter} />;
    case 'geraetForm': return <GeraetForm key={(sheet.deviceId ?? 'neu') + (sheet.deviceKind ?? '')} deviceId={sheet.deviceId} deviceKind={sheet.deviceKind} projectId={sheet.projectId} returnTo={sheet.returnTo} />;
    case 'geraete': return <GeraeteSheet key={sheet.tab ?? 'geraete'} tab={sheet.tab} />;
    case 'neu': return <NeuSheet />;
    case 'druck': return <DruckSheet key={sheet.printId} printId={sheet.printId} wahl={sheet.wahl} />;
    case 'bericht': return <BerichtSheet reportId={sheet.reportId} />;
    case 'neuerDruck': return <NeuerDruckSheet key={`${sheet.projectId}:${sheet.vorlage ?? ''}:${sheet.aendern ?? ''}`} projectId={sheet.projectId} printerId={sheet.printerId} vorlage={sheet.vorlage} aendern={sheet.aendern} wann={sheet.wann} titel={sheet.titel} datei={sheet.datei} ablage={sheet.ablage} ausDatei={sheet.ausDatei} />;
    case 'version': return <VersionSheet projectId={sheet.projectId} versionId={sheet.versionId} />;
    case 'abschliessen': return <AbschliessenSheet projectId={sheet.projectId} />;
    case 'einstellungen': return <EinstellungenSheet key={sheet.focus ?? ''} focus={sheet.focus} />;
    case 'ueber': return <UeberSheet />;
    case 'projektDetail': return <ProjektDetailSheet key={sheet.projectId + sheet.tab} projectId={sheet.projectId} tab={sheet.tab} anlass={sheet} />;
    case 'hinweise': return <HinweiseSheet />;
    case 'konto': return <KontoSheet resetToken={sheet.resetToken} neu={sheet.neu} bestaetigen={sheet.bestaetigen} />;
    case 'bereich': return <BereichSheet />;
    case 'menue': return <MenueSheet />;
    case 'ort': return <OrtSheet />;
    case 'datenschutz': return <DatenschutzSheet />;
    case 'werkstatt': return <WerkstattSheet />;
    case 'termin': return <TerminSheet key={sheet.terminId ?? 'neu'} terminId={sheet.terminId} at={sheet.at} titel={sheet.titel} />;
    case 'materialrat': return <MaterialratSheet key={sheet.zweck ?? ''} zweck={sheet.zweck} />;
    case 'inseln': return sheet.vorlagen ? <VorlagenSheet /> : <AlleInselnSheet key={sheet.archiv ? 'archiv' : 'reihe'} archiv={sheet.archiv} />;
    case 'eingang': return <EingangSheet />;
    case 'jahrbuch': return <JahrbuchSheet jahr={sheet.year} seite={sheet.seite} />;
  }
}
