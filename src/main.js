// Performance Monitor – muss erster Import sein (self-initialising side-effect)
import { navMark, tracedFetch } from './core/dev/navTrace.js';
import { limitFetch, FETCH_LIMIT } from './core/fetchLimiter.js';

// Dev-Mode Listener Monitor (muss vor allen anderen addEventListener-Aufrufen laufen)
import { initListenerMonitor } from './core/dev/ListenerMonitor.js';
initListenerMonitor();

import { initVersionCheck } from './core/VersionCheck.js';
initVersionCheck();
import { initChannelBadge } from './core/parallelbetrieb/ChannelBadge.js';
initChannelBadge();

// CSS Imports - müssen für Vite-Build hier sein
import '../assets/styles/fonts.css';
import '../assets/styles/variables.css';
import '../assets/styles/base.css';
import '../assets/styles/layout.css';
import '../assets/styles/buttons.css';
import '../assets/styles/forms.css';
import '../assets/styles/briefing-formular.css';
import '../assets/styles/dropdowns.css';
import '../assets/styles/badges-tags.css';
import '../assets/styles/tag-frist.css';
import '../assets/styles/tables.css';
import '../assets/styles/rechnung-name-kopieren.css';
import '../assets/styles/cards.css';
import '../assets/styles/creator-card.css';
import '../assets/styles/filter-column.css';
import '../assets/styles/creator-filter-column.css';
import '../assets/styles/filter-select.css';
import '../assets/styles/filter-tags.css';
import '../assets/styles/searchable-select-detail.css';
import '../assets/styles/modals-drawers.css';
import '../assets/styles/domain-video.css';
import '../assets/styles/domain-feedback.css';
import '../assets/styles/domain-profile.css';
import '../assets/styles/betreuung.css';
import '../assets/styles/profile-secondary-nav.css';
import '../assets/styles/domain-calendar.css';
import '../assets/styles/calendar-band.css';
import '../assets/styles/kampagne-kalender.css';
import '../assets/styles/kampagne-kalender-weitere.css';
import '../assets/styles/kampagne-kalender-popover.css';
import '../assets/styles/domain-queue.css';
import '../assets/styles/domain-projekt.css';
import '../assets/styles/domain-education.css';
import '../assets/styles/components.css';
import '../assets/styles/global-search.css';
import '../assets/styles/dashboard.css';
import '../assets/styles/addresses.css';
import '../assets/styles/tabellen.css';
import '../assets/styles/produktion-zonen.css';
import '../assets/styles/casting-link-zelle.css';
import '../assets/styles/kampagne-tabellen.css';
import '../assets/styles/kooperationstabelle-zellen.css';
import '../assets/styles/produkt-hinzufuegen.css';
import '../assets/styles/drawer-tabelle.css';
import '../assets/styles/kooperationstabelle-feedback.css';
import '../assets/styles/tabelle-identitaet.css';
import '../assets/styles/segment-switch.css';
import '../assets/styles/scrollleiste.css';
import '../assets/styles/spalten-menue.css';
import '../assets/styles/spalten-formular.css';
import '../assets/styles/kategorien-menue.css';
import '../assets/styles/toast.css';
import '../assets/styles/version-check.css';
import '../assets/styles/share.css';
import '../assets/styles/share-recipient.css';
import '../assets/styles/link-zugang.css';
import '../assets/styles/einladung.css';
import '../assets/styles/creator-dashboard.css';
import '../assets/styles/creator-dashboard-seiten.css';
import '../assets/styles/creator-dashboard-briefing.css';
import '../assets/styles/creator-dashboard-vertrag.css';
import '../assets/styles/creator-dashboard-videos.css';
import '../assets/styles/creator-dashboard-konzepte.css';
import '../assets/styles/creator-dashboard-insights.css';
import '../assets/styles/creator-dashboard-skripte.css';
import '../assets/styles/creator-dashboard-skripte-fragen.css';
import '../assets/styles/creator-dashboard-rechnungen.css';
import '../assets/styles/creator-dashboard-rechnungen-angaben.css';
import '../assets/styles/creator-dashboard-meine-daten.css';
import '../assets/styles/creator-dashboard-crm.css';
import '../assets/styles/stakeholder.css';
import '../assets/styles/admin.css';
import '../assets/styles/pdf-vorlagen.css';
import '../assets/styles/tiktok-api.css';
import '../assets/styles/instagram-cpm.css';
import '../assets/styles/ablage-ordner-link.css';
import '../assets/styles/skripte.css';
import '../assets/styles/chat-thinking.css';
import '../assets/styles/chat-panel.css';
import '../assets/styles/chat-inline-question.css';
import '../assets/styles/doc.css';
import '../assets/styles/produkt-doc.css';
import '../assets/styles/video-browser.css';
import '../assets/styles/video-browser-kommentare.css';
import '../assets/styles/video-browser-kalender.css';
import '../assets/styles/video-browser-uebersicht.css';
import '../assets/styles/video-browser-sichtung.css';
import '../assets/styles/rechnung-pruefen.css';
import '../assets/styles/kooperation-sharepoint-link.css';
import '../assets/styles/video-browser-vollansicht.css';
import '../assets/styles/video-browser-vollansicht-details.css';
import '../assets/styles/video-browser-ausstehend.css';
import '../assets/styles/video-browser-showcase-gruppen.css';
import '../assets/styles/video-browser-suche.css';
import '../assets/styles/auswertung.css';
import '../assets/styles/auswertung-cpm.css';
import '../assets/styles/auswertung-ampel.css';
import '../assets/styles/auswertung-spiegelung.css';
import '../assets/styles/auswertung-pdf.css';
import '../assets/styles/auswertung-abrufen.css';
import '../assets/styles/auswertung-erfassen.css';
import '../assets/styles/auswertung-pruefung.css';
import '../assets/styles/auswertung-blatt.css';
import '../assets/styles/notiz-dokument.css';
import '../assets/styles/auftrag-notiz.css';
import '../assets/styles/auftrag-teilrechnungen.css';
import '../assets/styles/auftragsbestaetigungen.css';
import '../assets/styles/auftrag-liste.css';
import '../assets/styles/auftrag-kalender.css';
import '../assets/styles/regelwerk-dokument.css';
import '../assets/styles/briefing-doc.css';
import '../assets/styles/anschreiben.css';
import '../assets/styles/creator-anfrage.css';
import '../assets/styles/casting-formate.css';
import '../assets/styles/tabellen-seitenrand.css';
import '../assets/styles/kampagne-seitenrand.css';
import '../assets/styles/masterliste-zonen.css';
import '../assets/styles/feedback-verlauf.css';
import '../assets/styles/masterliste-feedback.css';
import '../assets/styles/kennzahl-gruppen.css';
import '../assets/styles/rechnungen-tab.css';
import '../assets/styles/kampagne-uebersicht.css';
import '../assets/styles/tabellen-kategorie-zeile.css';
import '../assets/styles/konzept-tabelle.css';
import '../assets/styles/konzept-tabelle-teile.css';
import '../assets/styles/upload-drawer.css';
import '../assets/styles/upload-drawer-zeilen.css';
import '../assets/styles/upload-drawer-raster.css';
import '../assets/styles/utilities.css';
import '../assets/styles/icons.css';
import '../assets/styles/motion.css';
import '../assets/styles/floating-menu.css';
import '../assets/styles/tabellen-scrollleiste.css';

import { CONFIG } from './core/ConfigSystem.js';
import { modularFilterSystem as filterSystem } from './core/filters/ModularFilterSystem.js';
import { toastSystem } from './core/ToastSystem.js';
import { initDrawerMotion } from './core/animation/drawer.js';
import { bindHorizontalClipWheel } from './core/horizontalClipWheel.js';
import { initTabellenScrollleiste } from './core/tabellenScrollleiste.js';
import { initTabSlider } from './core/animation/tabSlider.js';
import { initViewToggleSlider } from './core/animation/viewToggleSlider.js';
import { installDocumentLinkInterceptor } from './core/DocumentUrlHelper.js';
import { creatorList, managementCreatorList } from './modules/creator/CreatorList.js';
import { creatorListPage } from './modules/creator/CreatorListPage.js';
import { castingBestandList } from './modules/creator-casting/CastingBestandList.js';
import { creatorDetail } from './modules/creator/CreatorDetail.js';
import { creatorListDetail } from './modules/creator/CreatorListDetail.js';
import { CreatorAdressenManager } from './modules/creator/CreatorAdressenManager.js';
import { unternehmenList } from './modules/unternehmen/UnternehmenList.js';
import { auftragList } from './modules/auftrag/AuftragList.js';
import { auftragsdetailsList } from './modules/auftrag/AuftragsdetailsList.js';
import { auftragsdetailsDetail } from './modules/auftrag/AuftragsdetailsDetail.js';
import { auftragsdetailsCreate } from './modules/auftrag/AuftragsdetailsCreate.js';
import { markeList } from './modules/marke/MarkeList.js';
import { markeDetail } from './modules/marke/MarkeDetail.js';
import { markeCreate } from './modules/marke/MarkeCreate.js';
import { personaForm } from './modules/persona/PersonaForm.js';
import { personaList } from './modules/persona/PersonaList.js';
import { produktForm } from './modules/produkt/ProduktForm.js';
import { produktList } from './modules/produkt/ProduktList.js';
import { authService } from './modules/auth/AuthService.js';
import { authUtils } from './modules/auth/AuthUtils.js';
import { navigationSystem } from './modules/navigation/NavigationSystem.js';
import { ensureSpriteMounted } from './core/icons/IconSystem.js';
import { permissionSystem } from './core/PermissionSystem.js';
import './core/DataScopeService.js';
import { dataService } from './core/DataService.js';
import { validatorSystem } from './core/ValidatorSystem.js';
import { creatorUtils } from './modules/creator/CreatorUtils.js';
import { formSystem } from './core/FormSystem.js';
import { unternehmenDetail } from './modules/unternehmen/UnternehmenDetail.js';
import { auftragDetail } from './modules/auftrag/AuftragDetail.js';
import { kooperationList } from './modules/kooperation/KooperationList.js';
import { produktionList } from './modules/produktion/ProduktionList.js';
import { kooperationDetail } from './modules/kooperation/KooperationDetail.js';
import { kooperationVideoDetail } from './modules/kooperation/KooperationVideoDetail.js';
import { kampagneList } from './modules/kampagne/KampagneList.js';
import { kampagneDetail } from './modules/kampagne/KampagneDetail.js';
import { contractList } from './modules/contracts/ContractList.js';
import { contractDetail } from './modules/contracts/ContractDetail.js';
import { kampagneUtils } from './modules/kampagne/KampagneUtils.js';
import { briefingList } from './modules/briefing/BriefingList.js';
import { briefingDetail } from './modules/briefing/BriefingDetail.js';
import { briefingCreate } from './modules/briefing/create/BriefingCreate.js';
import { ansprechpartnerList, managementAnsprechpartnerList } from './modules/ansprechpartner/AnsprechpartnerList.js';
import { ansprechpartnerDetail } from './modules/ansprechpartner/AnsprechpartnerDetail.js';
import { ansprechpartnerCreate, managementAnsprechpartnerCreate } from './modules/ansprechpartner/AnsprechpartnerCreate.js';
import { rechnungList } from './modules/rechnung/RechnungList.js';
import { rechnungDetail } from './modules/rechnung/RechnungDetail.js';
import { actionsDropdown } from './core/ActionsDropdown.js';
import { splitButton } from './core/components/SplitButton.js';
import { mitarbeiterList } from './modules/admin/MitarbeiterList.js';
import { mitarbeiterDetail } from './modules/admin/MitarbeiterDetail.js';
import { kundenList } from './modules/admin/KundenList.js';
import { kundenDetail } from './modules/admin/KundenDetail.js';
import { kundenLanding } from './modules/kunden/KundenLanding.js';
import { kundenKooperationDetail } from './modules/kunden/KundenKooperationDetail.js';
import { bulkActionSystem } from './core/BulkActionSystem.js';
import { AvatarBubbles } from './core/components/AvatarBubbles.js';
import { dashboardModule } from './modules/dashboard/DashboardModule.js';
import { breadcrumbSystem } from './core/BreadcrumbSystem.js';
import { navigateBack } from './core/breadcrumbTrail.js';
import { taskListPage } from './modules/tasks/TaskListPage.js';
import { tabellenModule } from './modules/tabellen/TabellenModule.js';
import { strategieList } from './modules/strategie/StrategieList.js';
import { strategieDetail } from './modules/strategie/StrategieDetail.js';
import { creatorAuswahlList } from './modules/creator-auswahl/CreatorAuswahlList.js';
import { creatorAuswahlDetail } from './modules/creator-auswahl/CreatorAuswahlDetail.js';
import { feedbackPage } from './modules/feedback/FeedbackPage.js';
import { educationPage } from './modules/education/EducationPage.js';
import { educationArticleDetail } from './modules/education/EducationArticleDetail.js';
import { managementList } from './modules/management/ManagementList.js';
import { managementDetail } from './modules/management/ManagementDetail.js';
import { managementCreate } from './modules/management/ManagementCreate.js';
import { videoList } from './modules/video/VideoList.js';
import { ausgangsrechnungenList } from './modules/ausgangsrechnungen/AusgangsrechnungenList.js';
import { vertraegeList } from './modules/vertrag/VertraegeList.js';
import { vertraegeCreate } from './modules/vertrag/create/VertraegeCreate.js';
import { projektErstellenModule } from './modules/projekt-erstellen/ProjektErstellenModule.js';
import { transcribeTestPage } from './modules/transcribe/TranscribeTestPage.js';
import { stakeholderOverviewPage } from './modules/stakeholder/kern/StakeholderOverviewPage.js';
import { startFinanzbestandPrefetch } from './core/budget/finanzbestandBoot.js';
import { adminPage } from './modules/admin/AdminPage.js';
import { skriptePage } from './modules/skripte/SkriptePage.js';
import { sharesAdminPage } from './modules/shares/SharesAdminPage.js';
import { kiUsagePage } from './modules/ki-usage/KiUsagePage.js';
import './core/components/SharePopover.js';
import './modules/skripte/skriptPaketTeilen.js';
// Globale Dienste der eingeloggten App (Dropdowns, Submit-Schutz, ...), einmal pro Seitenaufruf
import { startAppServices } from './core/appShell.js';
// Zentrales Bestätigungs-Modal (side-effect Import, hängt window.confirmationModal an)
import './core/ConfirmationModal.js';
// Duplicate Checker für Creator, Marke, Unternehmen
import { DuplicateChecker } from './core/validation/DuplicateChecker.js';
// SubmitGuard für globalen Doppelklick-Schutz + Navigation
import { submitGuard } from './core/SubmitGuard.js';
import { parseAuthCallbackParams, isPasswordRecoveryCallback, buildPasswordResetUrl } from './auth/authCallbackParams.js';
import './modules/kooperation/kooperationFromKampagne.js';
// App Service Locator
import App from './core/App.js';
import { ModuleRegistry } from './core/ModuleRegistry.js';
// main.js - Haupt-Einstiegspunkt für ES6-Module
// Globale Modul-Registry erstellen
const moduleRegistry = new ModuleRegistry();
window.moduleRegistry = moduleRegistry;

  // Module registrieren
  moduleRegistry.register('creator', creatorList);
  moduleRegistry.register('management-creator', managementCreatorList);
  moduleRegistry.register('creator-detail', creatorDetail);
  moduleRegistry.register('creator-casting', castingBestandList);
  moduleRegistry.register('creator-lists', creatorListPage);
  moduleRegistry.register('creator-list-detail', creatorListDetail);
  moduleRegistry.register('unternehmen', unternehmenList);
  moduleRegistry.register('auftrag', auftragList);
  moduleRegistry.register('auftragsdetails', auftragsdetailsList);
  moduleRegistry.register('auftragsdetails-detail', auftragsdetailsDetail);
  moduleRegistry.register('auftragsdetails-create', auftragsdetailsCreate);
  moduleRegistry.register('marke', markeList);
  moduleRegistry.register('marke-detail', markeDetail);
  moduleRegistry.register('marke-create', markeCreate);
  // Top-Level-Liste und ein Formular fuer beide Besitzer:
  // /persona, /persona/new, /persona/:id sowie /marke/:id/persona und /unternehmen/:id/persona
  moduleRegistry.register('persona', personaList);
  moduleRegistry.register('persona-form', personaForm);
  moduleRegistry.register('produkt', produktList);
  moduleRegistry.register('produkt-form', produktForm);
  moduleRegistry.register('unternehmen-detail', unternehmenDetail);
  moduleRegistry.register('auftrag-detail', auftragDetail);
  moduleRegistry.register('kooperation', kooperationList);
  moduleRegistry.register('produktionen', produktionList);
  moduleRegistry.register('kooperation-detail', kooperationDetail);
  moduleRegistry.register('kooperation-video-detail', kooperationVideoDetail);
  moduleRegistry.register('kampagne', kampagneList);
  moduleRegistry.register('kampagne-detail', kampagneDetail);
  moduleRegistry.register('contracts', contractList);
  moduleRegistry.register('contracts-detail', contractDetail);
  moduleRegistry.register('ansprechpartner', ansprechpartnerList);
  moduleRegistry.register('ansprechpartner-detail', ansprechpartnerDetail);
  moduleRegistry.register('ansprechpartner-create', ansprechpartnerCreate);
  moduleRegistry.register('management-ansprechpartner', managementAnsprechpartnerList);
  moduleRegistry.register('management-ansprechpartner-create', managementAnsprechpartnerCreate);
  moduleRegistry.register('management', managementList);
  moduleRegistry.register('management-detail', managementDetail);
  moduleRegistry.register('management-create', managementCreate);
  moduleRegistry.register('briefing', briefingList);
  moduleRegistry.register('briefing-detail', briefingDetail);
  moduleRegistry.register('briefing-create', briefingCreate);
  moduleRegistry.register('rechnung', rechnungList);
  moduleRegistry.register('rechnung-detail', rechnungDetail);
  moduleRegistry.register('mitarbeiter', mitarbeiterList);
  moduleRegistry.register('mitarbeiter-detail', mitarbeiterDetail);
  moduleRegistry.register('admin/kunden', kundenList);
  moduleRegistry.register('kunden-admin', kundenList);
  moduleRegistry.register('kunden-detail', kundenDetail);
  moduleRegistry.register('kunden', kundenLanding);
  moduleRegistry.register('kunden-kooperation-detail', kundenKooperationDetail);
  moduleRegistry.register('dashboard', dashboardModule);
  moduleRegistry.register('tasks', taskListPage);
  moduleRegistry.register('tabellen', tabellenModule);
  moduleRegistry.register('konzepte', strategieList);
  moduleRegistry.register('konzepte-detail', strategieDetail);
  moduleRegistry.register('castings', creatorAuswahlList);
  moduleRegistry.register('castings-detail', creatorAuswahlDetail);
  moduleRegistry.register('feedback', feedbackPage);
  moduleRegistry.register('education', educationPage);
  moduleRegistry.register('education-detail', educationArticleDetail);
  moduleRegistry.register('videos', videoList);
  moduleRegistry.register('vertraege', vertraegeList);
  moduleRegistry.register('vertraege-create', vertraegeCreate);
  moduleRegistry.register('projekt-erstellen', projektErstellenModule);
  moduleRegistry.register('ausgangsrechnungen', ausgangsrechnungenList);
  moduleRegistry.register('transcribe', transcribeTestPage);
  moduleRegistry.register('stakeholder', stakeholderOverviewPage);
  moduleRegistry.register('admin', adminPage);
  moduleRegistry.register('shares', sharesAdminPage);
  moduleRegistry.register('ki-usage', kiUsagePage);
  moduleRegistry.register('skripte', skriptePage);
  
  // Profile-Modul initialisieren und registrieren (V2 - neue Version mit zweispaltigem Layout)
  const profileDetailV2 = new ProfileDetailV2();
  window.profileDetailV2 = profileDetailV2;
  moduleRegistry.register('profile', profileDetailV2);
// Weitere Module folgen...

// Globale Navigation-Funktion
window.navigateTo = (route, skipPushState = false) => {
  moduleRegistry.navigateTo(route, skipPushState);
};
window.navigateReplace = (route) => moduleRegistry.navigateTo(route, false, { replace: true });
// Für Abbrechen-Buttons in Template-Strings (onclick)
window.navigateBack = navigateBack;

// Browser-Zurück/-Vor: URL ist bereits geändert, nur Inhalt synchronisieren
window.addEventListener('popstate', (event) => {
  const route = (event.state && event.state.route) || (window.location.pathname + window.location.search) || '/';
  moduleRegistry.navigateTo(route, true);
});

// Vorab keine Client-Initialisierung – erfolgt sauber nach DOMContentLoaded mit echten Keys

// Globale Verfügbarkeit für bestehende Kompatibilität
window.filterSystem = filterSystem;
window.creatorList = creatorList;
window.creatorDetail = creatorDetail;
window.unternehmenList = unternehmenList;
window.auftragList = auftragList;
window.markeList = markeList;
window.produktList = produktList;
window.markeDetail = markeDetail;
window.markeCreate = markeCreate;
window.unternehmenDetail = unternehmenDetail;
window.auftragDetail = auftragDetail;
window.kooperationList = kooperationList;
window.produktionList = produktionList;
window.kooperationDetail = kooperationDetail;
window.kooperationVideoDetail = kooperationVideoDetail;
window.kampagneList = kampagneList;
window.kampagneDetail = kampagneDetail;
window.creatorAuswahlList = creatorAuswahlList;
window.strategieList = strategieList;
  window.briefingDetail = briefingDetail;
  window.kampagneUtils = kampagneUtils;
  window.briefingList = briefingList;
window.AuthService = authService;
window.AuthUtils = authUtils;
window.authService = authService;
window.authUtils = authUtils;
window.navigationSystem = navigationSystem;
window.permissionSystem = permissionSystem;
window.dataService = dataService;
window.validatorSystem = validatorSystem;
window.creatorUtils = creatorUtils;
window.AvatarBubbles = AvatarBubbles;
window.formSystem = formSystem;
window.ActionsDropdown = actionsDropdown;
window.SplitButton = splitButton;
window.bulkActionSystem = bulkActionSystem;

// Duplicate Checker Service
window.duplicateChecker = new DuplicateChecker();
console.log('✅ DuplicateChecker initialisiert');
window.ansprechpartnerList = ansprechpartnerList;
window.ansprechpartnerDetail = ansprechpartnerDetail;
window.ansprechpartnerCreate = ansprechpartnerCreate;
window.dashboardModule = dashboardModule;
window.breadcrumbSystem = breadcrumbSystem;

// ═══════════════════════════════════════════════════════════════════
// App Service Locator Bridge: Alle Services parallel in App registrieren
// Ermöglicht inkrementelle Migration von window.* zu App.get()
// ═══════════════════════════════════════════════════════════════════
App.set('moduleRegistry', moduleRegistry);
App.set('filterSystem', filterSystem);
App.set('navigationSystem', navigationSystem);
App.set('permissionSystem', permissionSystem);
App.set('dataService', dataService);
App.set('validatorSystem', validatorSystem);
App.set('formSystem', formSystem);
App.set('toastSystem', toastSystem);
App.set('breadcrumbSystem', breadcrumbSystem);
App.set('bulkActionSystem', bulkActionSystem);
App.set('submitGuard', submitGuard);
App.set('ActionsDropdown', actionsDropdown);
App.set('SplitButton', splitButton);
App.set('creatorUtils', creatorUtils);
App.set('kampagneUtils', kampagneUtils);
App.set('authService', authService);
App.set('authUtils', authUtils);

// Profile-System importieren
import { ProfileDetailV2 } from './modules/admin/ProfileDetailV2.js';

// Initialisiere das System
if (import.meta.env.DEV) {
  console.log('🚀 ES6-Module System geladen');
  console.log('FilterSystem:', filterSystem);
  console.log('CreatorList:', creatorList);
  console.log('CreatorDetail:', creatorDetail);
  console.log('UnternehmenList:', unternehmenList);
  console.log('MarkeList:', markeList);
  console.log('AuthService:', authService);
  console.log('AuthUtils:', authUtils);
  console.log('NavigationSystem:', navigationSystem);
  console.log('PermissionSystem:', permissionSystem);
  console.log('DataService:', dataService);
  console.log('ValidatorSystem:', validatorSystem);
  console.log('CreatorUtils:', creatorUtils);
  console.log('FormSystem:', formSystem);
  console.log('ActionsDropdown:', actionsDropdown);
  console.log('KampagneList:', kampagneList);
  console.log('KampagneDetail:', kampagneDetail);
  console.log('KampagneUtils:', kampagneUtils);
  console.log('ProfileDetailV2:', profileDetailV2);
}

// Initialisiere nach DOM-Load
document.addEventListener('DOMContentLoaded', async () => {
  console.log('🎯 Initialisiere Event-basiertes Modul-System...');
  navMark('boot:start');

  // Trackpad-Scroll in Tabellen, deren Y-Achse clip ist (Kopf bleibt kleben)
  bindHorizontalClipWheel();
  // Waagerechte Leiste bleibt sichtbar, auch wenn sie unter dem Seitenrand liegt.
  initTabellenScrollleiste();

  // Mausrad-Schutz: verhindert versehentliche Wertaenderung bei fokussierten number-Inputs
  document.addEventListener('wheel', () => {
    if (document.activeElement?.type === 'number') {
      document.activeElement.blur();
    }
  }, { passive: true });

  // Slide-Effekt fuer alle Drawer (.drawer-panel), einmal zentral
  initDrawerMotion();
  // Gleitender Unterstrich und Einblenden des Inhalts fuer alle Tab-Leisten, einmal zentral
  initTabSlider();
  // Gleitender Hintergrund fuer alle View-Toggles (Liste/Grid/Kalender ...), einmal zentral
  initViewToggleSlider();

  // Globale DOM-Variablen setzen
  window.appRoot = document.getElementById('app-root');
  window.loginRoot = document.getElementById('login-root');
  window.content = document.getElementById('dashboard-content');
  window.nav = document.getElementById('main-nav');

  // App Bridge: DOM-Refs registrieren
  App.set('content', window.content);
  App.set('appRoot', window.appRoot);
  App.set('navigateTo', (route, skip) => moduleRegistry.navigateTo(route, skip));

  // Supabase initialisieren
  if (window.supabase && window.CONFIG?.SUPABASE?.URL && window.CONFIG?.SUPABASE?.KEY) {
    try {
      const { createClient } = window.supabase;
      window.__supabaseCreateClient = createClient;
      window.supabase = createClient(
        window.CONFIG.SUPABASE.URL,
        window.CONFIG.SUPABASE.KEY,
        {
          global: {
            fetch: limitFetch(tracedFetch((...args) => window.fetch(...args)), FETCH_LIMIT),
          },
        }
      );
      App.set('supabase', window.supabase);
      console.log('✅ Supabase initialisiert');
    } catch (error) {
      console.error('❌ Supabase-Initialisierung fehlgeschlagen:', error);
    }
  } else {
    console.warn('⚠️ Supabase nicht verfügbar - verwende Offline-Modus');
  }

  // Dokument-Links (private Vertrags-/Rechnungs-Buckets) beim Klick in
  // kurzlebige Signed URLs umwandeln
  installDocumentLinkInterceptor();

  // Password Recovery Flow abfangen - BEVOR Auth-Check
  // Wenn ein Recovery-Token in der URL ist, zur Reset-Seite weiterleiten
  const authParams = parseAuthCallbackParams(window.location.search, window.location.hash);
  const isRecoveryFlow = isPasswordRecoveryCallback(authParams);

  if (isRecoveryFlow) {
    console.log('🔑 Password Recovery Flow erkannt - leite zur Reset-Seite weiter');
    // Query UND Hash behalten, damit keine Token verloren gehen
    window.location.href = buildPasswordResetUrl(window.location.search, window.location.hash);
    return; // Stoppe weitere Ausführung
  }

  // Link-Zugang ohne Code (/l#token): eigene Seite über share-view, ohne Sitzung - VOR dem Auth-Gate
  if (window.location.pathname === '/l') {
    const { initLinkZugang } = await import('./modules/share/LinkZugangApp.js');
    await initLinkZugang(window.location.hash);
    return; // Kein normaler Auth-Flow
  }

  // Gast-Zugang über Share-Link (/share/:token) - VOR dem Auth-Gate
  const shareMatch = window.location.pathname.match(/^\/share\/([0-9a-f]{32,})$/i);
  if (shareMatch) {
    console.log('🔗 Share-Link erkannt - starte Gast-Modus');
    const { initGuestShare } = await import('./modules/share/GuestShareApp.js');
    await initGuestShare(shareMatch[1]);
    return; // Kein normaler Auth-Flow
  }

  // Kunden-Einladung (/einladung/:token): Formular ohne Konto - VOR dem Auth-Gate
  const einladungMatch = window.location.pathname.match(/^\/einladung\/([0-9a-f]{32,})$/i);
  if (einladungMatch) {
    const { initEinladung } = await import('./modules/einladung/EinladungApp.js');
    await initEinladung(einladungMatch[1]);
    return; // Kein normaler Auth-Flow
  }

  // Creator-Dashboard (/c/:token): Link + Code ohne Konto - VOR dem Auth-Gate
  const dashboardMatch = window.location.pathname.match(/^\/c\/([0-9a-f]{48})$/i);
  if (dashboardMatch) {
    const { initCreatorDashboard } = await import('./modules/creator-dashboard/CreatorDashboardApp.js');
    await initCreatorDashboard(dashboardMatch[1]);
    return; // Kein normaler Auth-Flow
  }

  // Finanzbestand schon jetzt anfragen, wenn das Dashboard das Ziel ist: der
  // RPC laeuft dann parallel zur Auth-Kette statt danach. Spekulativ — der
  // Bestand wird nur uebernommen, wenn das Dashboard binnen Sekunden laedt.
  startFinanzbestandPrefetch(window.supabase, location.pathname);

  // Auth-Check durchführen
  const isAuthenticated = await authService.checkAuth();
  
  if (isAuthenticated) {
    console.log('✅ Benutzer ist authentifiziert');

    // Alte Gast-Accounts gibt es nicht mehr; Safety-Net falls doch.
    if (window.currentUser?.rolle === 'gast') {
      console.log('🔒 Gast-Rolle ohne Share-Link - zeige Sperrseite');
      const { renderGuestNoAccess } = await import('./modules/share/GuestShareApp.js');
      await renderGuestNoAccess();
      return;
    }

    // Icon-Sprite einmal mounten, bevor Navigation/Tabs Icons referenzieren
    ensureSpriteMounted();

    // Globale Dienste (Suche, Dropdowns, Submit-Schutz, ...) vor der Sidebar.
    // Nach einem Login per Formular startet AuthService sie über dieselbe Funktion.
    startAppServices();

    // Navigation initialisieren
    navigationSystem.init();
    
    // App anzeigen
    window.appRoot.style.display = '';
    window.loginRoot.style.display = 'none';
    
    // Starte mit Dashboard oder aktuelle Route
    // Query-String mitnehmen, damit Deep-Links wie /skripte?skript=<id>
    // einen Reload ueberleben (_doNavigate strippt Query fuers Matching selbst)
    let initialRoute = location.pathname + location.search;
    const rolle = window.currentUser?.rolle;
    const istKunde = rolle === 'kunde' || rolle === 'kunde_editor';
    if (istKunde && (await import('./modules/share/accountReturn.js')).isConcreteListPath(initialRoute.split(/[?#]/)[0])) {
      const { customerCanOpenList, rememberAccountNotice, SCOPE_NOTICE } = await import('./modules/share/accountReturn.js');
      const sichtbar = await customerCanOpenList(window.supabase, initialRoute);
      if (!sichtbar) {
        rememberAccountNotice(SCOPE_NOTICE);
        initialRoute = '/dashboard';
      }
    }
    
    // Hash-Support für Deep-Links (z.B. aus Duplicate-Check oder Bookmarks)
    // Wenn Pfad "/" ist, aber ein Hash existiert, nutze den Hash als Route
    if ((location.pathname === '/' || location.pathname === '/index.html') && location.hash) {
      // Entferne das führende '#' aus dem Hash (z.B. "#/unternehmen/123" -> "/unternehmen/123")
      initialRoute = location.hash.substring(1);
      console.log('Hash-Route erkannt:', initialRoute);
    }

    if (import.meta.env.DEV) {
      console.log('🚀 Boot-Route:', initialRoute);
    }

    // Dashboard-Check auf Basis des Pfads (ohne Query), sonst normale Navigation
    const initialPath = initialRoute.split(/[?#]/)[0];
    if (!initialPath || initialPath === '/' || initialPath === '/dashboard' || initialPath === '/index.html') {
      if (window.isInvestor?.()) {
        moduleRegistry.navigateTo('/admin');
      } else {
        moduleRegistry.loadDashboard();
      }
    } else {
      moduleRegistry.navigateTo(initialRoute);
    }

    // User-Menü mit dem geladenen Profil rendern
    window.setupHeaderUI?.();
    const { takeAccountNotice } = await import('./modules/share/accountReturn.js');
    const hinweis = takeAccountNotice();
    if (hinweis) window.toastSystem?.warning?.(hinweis) || window.toastSystem?.show?.(hinweis, 'warning');
  } else {
    const { hasStoredGuestSessions } = await import('./modules/share/guestSession.js');
    const { isConcreteListPath, readAccountReturn } = await import('./modules/share/accountReturn.js');
    if (hasStoredGuestSessions() && !isConcreteListPath(location.pathname) && !readAccountReturn()) {
      console.log('🔒 Gast-JWT ohne Share-Link - zeige Sperrseite');
      const { renderGuestNoAccess } = await import('./modules/share/GuestShareApp.js');
      await renderGuestNoAccess();
      return;
    }
    console.log('🔐 Benutzer nicht authentifiziert - zeige Login');
    authUtils.showLogin();
  }
}); 

// Einheitlicher Logout-Handler (User-Menü in der Sidebar)
window.handleLogout = async () => {
  try {
    await authService.signOut();
  } catch (e) {
    console.warn('Logout warn:', e);
  } finally {
    // Aktuelles Modul sauber zerstören (Floating-Scrollbars, Listener etc.)
    try {
      const current = window.moduleRegistry?.currentModule;
      if (current?.destroy) {
        current.destroy();
        window.moduleRegistry.currentModule = null;
      }
    } catch (err) {
      console.warn('Modul-Cleanup beim Logout fehlgeschlagen:', err);
    }

    // Dynamische Body-Overlays entfernen (Floating-Scrollbars, Drawer, Modals)
    document.querySelectorAll(
      '.floating-scrollbar-kanban, #tabellen-scrollleiste, .drawer-overlay, .drawer, .modal-overlay, .modal'
    ).forEach(el => el.remove());

    // Scroll-/Overflow-State am body/html zurücksetzen
    document.documentElement.style.overflow = '';
    document.documentElement.style.overflowX = '';
    document.body.style.overflow = '';
    document.body.style.overflowX = '';

    // URL auf Root zurücksetzen
    window.history.pushState({}, '', '/');
    
    // UI zurück auf Login
    if (window.appRoot) window.appRoot.style.display = 'none';
    if (window.loginRoot) window.loginRoot.style.display = '';
    // Verhindere, dass Panels vom vorherigen State sichtbar bleiben
    const mitarbeiterOverlay = document.getElementById('mitarbeiterPanelOverlay');
    const mitarbeiterPanel = document.getElementById('mitarbeiterPanel');
    if (mitarbeiterOverlay) mitarbeiterOverlay.style.display = 'none';
    if (mitarbeiterPanel) mitarbeiterPanel.style.display = 'none';
    authUtils.showLogin?.();
  }
};

// Nach Login und Profiländerung: Avatar, E-Mail und Menüpunkte unten in der Sidebar auffrischen
window.setupHeaderUI = () => navigationSystem.renderUserMenu();

// Nach Login per Formular (kein Reload): die Dienste, die der Boot sonst startet
window.startAppServices = startAppServices;