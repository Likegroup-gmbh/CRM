// navigationRechte.js
// Sichtbarkeit eines Navigationspunkts (Sidebar und User-Menü): Sonderregeln
// je Bereich, dann Page-Scoped-Overrides, dann Entity-Mapping.

const ADMIN_ONLY_ACCOUNTING = new Set([
  'admin-datenqualitaet', 'admin-medienablage', 'admin-teams-kanaele',
  'admin-pdf-vorlagen', 'admin-tiktok-api', 'admin-instagram-cpm'
]);

const ENTITY_FOR_NAV = {
  dashboard: 'dashboard',
  unternehmen: 'unternehmen',
  marke: 'marke',
  produkt: 'produkt',
  persona: 'persona',
  auftrag: 'auftrag',
  'projekt-erstellen': 'auftrag',
  auftragsdetails: 'auftragsdetails',
  ansprechpartner: 'ansprechpartner',
  'management-ansprechpartner': 'ansprechpartner',
  kampagne: 'kampagne',
  strategie: 'strategie',
  briefing: 'briefing',
  skripte: 'skripte',
  kooperation: 'kooperation',
  rechnung: 'rechnung',
  videos: 'videos', // Eigene Videos-Berechtigung
  vertraege: 'vertraege',
  creator: 'creator',
  'creator-lists': 'creator',
  'creator-casting': 'creator',
  'management-creator': 'creator',
  management: 'management',
  sourcing: 'sourcing',
  mitarbeiter: 'mitarbeiter',
  'kunden-admin': 'kunden-admin',
  tasks: 'tasks',
  tabellen: 'dashboard',
  feedback: 'feedback',
  contracts: 'contracts',
  ausgangsrechnungen: 'auftrag',
  stakeholder: 'stakeholder'
};

const isAdmin = () => typeof window.isAdmin === 'function' && window.isAdmin();
const canViewAccounting = () => (typeof window.canViewAccounting === 'function' && window.canViewAccounting()) || isAdmin();
const canCreateProject = () => typeof window.canCreateProject === 'function' && window.canCreateProject();

// Accounting-Nav (ausser Zurück zur App): nur Admins und Investoren.
// Projekt anlegen nur, wer Accounting sehen darf und anlegen kann.
function canViewAdminItem(id) {
  if (!canViewAccounting()) return false;
  if (ADMIN_ONLY_ACCOUNTING.has(id)) return isAdmin();
  if (id === 'projekt-erstellen') return canCreateProject() || isAdmin();
  return true;
}

/**
 * @param {string} id Navigations-ID (z. B. 'kampagne', 'ki-usage')
 * @param {'main'|'admin'} [area]
 */
export function canViewNavItem(id, area = 'main') {
  // Dashboard ist immer für alle eingeloggten User sichtbar
  if (id === 'dashboard') return true;
  if (area === 'admin') return canViewAdminItem(id);

  // Nicht freigeschaltete Benutzer dürfen nur das Dashboard sehen
  if (window.currentUser?.isBlocked === true) return false;

  // "Projekt anlegen" nur für interne Mitarbeiter, nicht für Kunden
  if (id === 'projekt-erstellen' && !canCreateProject()) return false;

  // Geteilte Listen: nur intern (Admin + Mitarbeiter)
  if (id === 'shares') return typeof window.isInternal === 'function' && window.isInternal();

  // KI-Nutzung: nur Admins (RLS laesst ohnehin nur Admins lesen)
  if (id === 'ki-usage') return isAdmin();

  // Stakeholder-Uebersicht: Admins und Investoren
  if (id === 'stakeholder') return canViewAccounting();

  // 1) Page-Scoped Check (DB-Overrides)
  if (typeof window.canViewPage === 'function') {
    const allowed = window.canViewPage(id);
    if (allowed === false) return false;
    if (allowed === true) return true;
  }

  // 2) Fallback: Entity-Mapping
  const perms = window.currentUser?.permissions || {};
  const entity = ENTITY_FOR_NAV[id] || id;
  return !!(perms?.[entity]?.can_view || isAdmin());
}
