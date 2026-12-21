// workflowTabs.js
// Die Workflow-Tabs der Produktionsseite und wer welchen sieht. Ohne Pane-Logik,
// damit Topbar und Werkzeugleiste die Liste nutzen können, ohne die Panes zu laden.

import { canViewTab } from '../../core/TabUtils.js';

export const WORKFLOW_TABS = [
  { id: 'budget', label: 'Budget', preise: true },
  { id: 'briefing', label: 'Briefing' },
  { id: 'produkte', label: 'Produkte' },
  { id: 'personas', label: 'Personas' },
  { id: 'casting', label: 'Casting' },
  { id: 'konzepte', label: 'Konzepte' },
  { id: 'skripte', label: 'Skripte' },
  { id: 'vertraege', label: 'Verträge', intern: true },
  { id: 'kooperationen', label: 'Kooperationen' },
  { id: 'videos', label: 'Videos', gast: true },
  // Creator-Rechnungen: nie für Kunden und Gäste, egal welche Rechte gesetzt sind
  { id: 'rechnungen', label: 'Rechnungen', intern: true },
  { id: 'auswertung', label: 'Auswertung' }
];

export const KOOPERATIONEN_TAB = 'kooperationen';

export const DEFAULT_WORKFLOW_TAB = KOOPERATIONEN_TAB;

// Ohne geladenes Rechtesystem lässt sich Kunde nicht ausschließen, dann bleiben interne Tabs zu
export function internGesperrt() {
  if (typeof window.isKunde !== 'function') return true;
  return window.isKunde() === true || window.isGast?.() === true;
}

export function getVisibleWorkflowTabs() {
  return WORKFLOW_TABS.filter(t =>
    (!t.intern || !internGesperrt())
    && (!t.preise || window.canSeePricing?.() === true)
    && (canViewTab(t.id) || (t.gast && window.isGast?.() === true)));
}
