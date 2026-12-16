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
  { id: 'auswertung', label: 'Auswertung' }
];

export const KOOPERATIONEN_TAB = 'kooperationen';

export const DEFAULT_WORKFLOW_TAB = KOOPERATIONEN_TAB;

// intern: nie für Kunden und Gäste, auch nicht mit freigeschalteter Seiten-Berechtigung.
export function getVisibleWorkflowTabs() {
  return WORKFLOW_TABS.filter(t => (!t.preise || window.canSeePricing?.() === true)
    && (!t.intern || window.isKunde?.() !== true)
    && (canViewTab(t.id) || (t.gast && window.isGast?.() === true)));
}
