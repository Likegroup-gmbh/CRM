// navigationSections.js
// Struktur der Sidebar-Navigation. Sekundäre Punkte (Profil, Verwaltung,
// Feedback, Listen, KI-Nutzung, Logout) liegen im User-Menü (userMenu.js).

export const NAV_SECTIONS = [
  {
    title: 'Dashboard',
    items: [
      { id: 'dashboard', label: 'Dashboard', icon: 'dashboard', url: '/dashboard' }
      // Ausgeblendet, kommt später wieder:
      // { id: 'tasks', label: 'Aufgaben', icon: 'tasks', url: '/tasks' }
    ]
  },
  {
    title: 'Kundendaten',
    items: [
      { id: 'unternehmen', label: 'Unternehmen', icon: 'unternehmen', url: '/unternehmen' },
      { id: 'ansprechpartner', label: 'Ansprechpartner', icon: 'ansprechpartner', url: '/ansprechpartner' }
    ]
  },
  {
    title: 'Creatordaten',
    items: [
      { id: 'creator', label: 'Creator', icon: 'creator', url: '/creator' },
      { id: 'creator-casting', label: 'Creator Casting', icon: 'sourcing', url: '/creator-casting' },
      { id: 'creator-lists', label: 'Masterlisten', icon: 'listen', url: '/creator-lists' },
      { id: 'management', label: 'Management', icon: 'management', url: '/management' }
    ]
  },
  {
    title: 'Projektmanagement',
    items: [
      { id: 'auftrag', label: 'Aufträge', icon: 'auftrag', url: '/auftrag' },
      { id: 'ausgangsrechnungen', label: 'Kundenrechnungen', icon: 'ausgangsrechnungen', url: '/ausgangsrechnungen' },
      { id: 'auftragsdetails', label: 'Auftragsdetails', icon: 'auftragsdetails', url: '/auftragsdetails' },
      { id: 'kampagne', label: 'Kampagnen', icon: 'kampagne', url: '/kampagne' }
    ]
  },
  {
    title: 'Kampagnenmanagement',
    items: [
      { id: 'briefing', label: 'Briefings', icon: 'briefing', url: '/briefing' },
      { id: 'produkt', label: 'Produkte', icon: 'produkt', url: '/produkt' },
      { id: 'persona', label: 'Personas', icon: 'persona', url: '/persona' },
      { id: 'sourcing', label: 'Castings', icon: 'sourcing', url: '/castings' },
      { id: 'strategie', label: 'Konzepte', icon: 'strategie', url: '/konzepte' },
      { id: 'skripte', label: 'Skripte', icon: 'skripte', url: '/skripte' },
      { id: 'kooperation', label: 'Produktion', icon: 'kooperation', url: '/produktionen' },
      { id: 'vertraege', label: 'Verträge', icon: 'vertraege', url: '/vertraege' },
      { id: 'rechnung', label: 'Rechnung', icon: 'rechnung', url: '/rechnung' },
      { id: 'videos', label: 'Videos', icon: 'videos', url: '/videos' }
    ]
  }
];

// Accounting-Bereich: reduzierte Navigation fuer Zahlen und Auftrag.
// Aktiv auf /admin-Routen; die volle App liegt in der Hauptnav.
export const ADMIN_SECTIONS = [
  {
    title: 'Accounting',
    items: [
      { id: 'stakeholder', label: 'Dashboard', icon: 'stakeholder', url: '/admin' },
      { id: 'admin-datenqualitaet', label: 'Datenqualität', icon: 'admin-datenqualitaet', url: '/admin/datenqualitaet' },
      { id: 'admin-medienablage', label: 'Medienablage', icon: 'admin-medienablage', url: '/admin/medienablage' },
      { id: 'admin-teams-kanaele', label: 'Teams-Kanäle', icon: 'admin-teams-kanaele', url: '/admin/teams-kanaele' },
      { id: 'admin-pdf-vorlagen', label: 'PDF-Vorlagen', icon: 'admin-pdf-vorlagen', url: '/admin/pdf-vorlagen' },
      { id: 'admin-tiktok-api', label: 'TikTok-API', icon: 'admin-tiktok-api', url: '/admin/tiktok-api' },
      { id: 'admin-instagram-cpm', label: 'Instagram-CPM', icon: 'admin-instagram-cpm', url: '/admin/instagram-cpm' },
      { id: 'projekt-erstellen', label: 'Projekt anlegen', icon: 'projekt-erstellen', url: '/admin/projekt-erstellen' },
      { id: 'auftrag', label: 'Aufträge', icon: 'auftrag', url: '/admin/auftrag' },
      { id: 'ausgangsrechnungen', label: 'Kundenrechnungen', icon: 'ausgangsrechnungen', url: '/admin/ausgangsrechnungen' },
      { id: 'rechnung', label: 'Creatorrechnungen', icon: 'rechnung', url: '/admin/rechnung' }
    ]
  },
  {
    title: null,
    items: [
      { id: 'dashboard', label: 'Zurück zur App', icon: 'dashboard', url: '/dashboard' }
    ]
  }
];
