// breadcrumbRoutes.js
// Route-Segment -> Label + Entity-Key. Das Icon wird ueber entityIcons.js aufgeloest.

const ROUTE_CONFIG = {
  dashboard:          { label: 'Dashboard',         entity: 'dashboard' },
  tasks:              { label: 'Aufgaben',          entity: 'tasks' },
  unternehmen:        { label: 'Unternehmen',       entity: 'unternehmen' },
  marke:              { label: 'Marken',             entity: 'marke' },
  ansprechpartner:    { label: 'Ansprechpartner',   entity: 'ansprechpartner' },
  'management-ansprechpartner': { label: 'Management-Ansprechpartner', entity: 'ansprechpartner' },
  'management-creator': { label: 'Management-Creator', entity: 'creator' },
  management:         { label: 'Management',        entity: 'management' },
  produkt:            { label: 'Produkte',           entity: 'produkt' },
  persona:            { label: 'Personas',           entity: 'persona' },
  creator:            { label: 'Creator',            entity: 'creator' },
  'creator-casting':  { label: 'Creator Casting',    entity: 'creator-casting' },
  auftrag:            { label: 'Aufträge',          entity: 'auftrag' },
  'projekt-erstellen': { label: 'Projekt anlegen',   entity: 'projekt-erstellen' },
  auftragsdetails:    { label: 'Auftragsdetails',   entity: 'auftragsdetails' },
  kampagne:           { label: 'Kampagnen',         entity: 'kampagne' },
  produktion:         { label: 'Produktion',        entity: 'kampagne' },
  produktionen:       { label: 'Produktion',        entity: 'kampagne' },
  konzepte:           { label: 'Konzepte',          entity: 'strategie' },
  castings:           { label: 'Castings',          entity: 'sourcing' },
  vertraege:          { label: 'Verträge',          entity: 'vertraege' },
  videos:             { label: 'Videos',             entity: 'videos' },
  rechnung:           { label: 'Rechnung',          entity: 'rechnung' },
  kooperation:        { label: 'Kooperation',       entity: 'kooperation' },
  briefing:           { label: 'Briefing',          entity: 'briefing' },
  mitarbeiter:        { label: 'Mitarbeiter',       entity: 'mitarbeiter' },
  'kunden-admin':     { label: 'Kunden',            entity: 'kunden-admin' },
  kunden:             { label: 'Übersicht',         entity: 'kunden' },
  tabellen:           { label: 'Tabellen',          entity: 'tabellen' },
  feedback:           { label: 'Feedback',          entity: 'feedback' },
  education:          { label: 'Education',          entity: 'education' },
  'creator-lists':    { label: 'Masterlisten',      entity: 'creator-lists' },
  contracts:          { label: 'Contracts',          entity: 'vertraege' },
  ausgangsrechnungen: { label: 'Kundenrechnungen', entity: 'ausgangsrechnungen' },
  profile:            { label: 'Profil',            entity: 'profile' },
  transcribe:         { label: 'Transkription (Test)', entity: 'transcribe' },
  stakeholder:        { label: 'Investor-Dashboard', entity: 'stakeholder' },
  skripte:            {
    label: 'Skripte',
    entity: 'skripte',
    children: {
      master: { label: 'Master-Regelwerk' }
    }
  },
  'ki-usage':         { label: 'KI-Nutzung',         entity: 'ki-usage' },
};

// Seiten, deren Blatt groß im Titel steht (Wechsler). Der Breadcrumb endet dort eine
// Ebene davor. Segment → Segment der Wurzel-Ebene (/produktion/:id hängt unter Kampagnen).
const LEAF_IN_TITLE_ROOT = {
  kampagne: 'kampagne',
  produktion: 'kampagne',
};

export function leafInTitleRoot(segment) {
  return LEAF_IN_TITLE_ROOT[segment] || null;
}

const ROLE_OVERRIDES = {
  kunde: {
    kampagne: { label: 'Meine Kampagnen' },
    kunden:   { label: 'Übersicht' },
  },
  kunde_editor: {
    kampagne: { label: 'Meine Kampagnen' },
    kunden:   { label: 'Übersicht' },
  },
};

export function getRouteConfig(segment, rolle) {
  if (!segment) return { label: '', entity: null };

  const base = ROUTE_CONFIG[segment];

  if (rolle) {
    const override = ROLE_OVERRIDES[rolle]?.[segment];
    if (override) {
      return {
        label: override.label ?? base?.label ?? capitalize(segment),
        entity: override.entity ?? base?.entity ?? null,
      };
    }
  }

  if (base) return { ...base };

  return { label: capitalize(segment), entity: null };
}

function capitalize(str) {
  if (!str) return '';
  return str.charAt(0).toUpperCase() + str.slice(1);
}
