// creatorDetailInterneTabs.js
// Tabs der Creator-Akte, die nur interne Mitarbeiter sehen und die sich beim Öffnen selbst laden:
// Dashboard-Zugang (Paper 09) und Änderungsprotokoll. Reihenfolge wie in Paper.

import { mountAenderungsprotokoll } from './creatorAenderungsprotokoll.js';
import { mountDashboardZugang } from '../creator-dashboard/crm/dashboardZugangTab.js';

const TABS = [
  { tab: 'dashboard-zugang', label: 'Dashboard-Zugang', mount: (pane, creatorId) => mountDashboardZugang(pane, { creatorId }) },
  { tab: 'aenderungen', label: 'Änderungsprotokoll', mount: (pane, creatorId) => mountAenderungsprotokoll(pane, creatorId) }
];

function sichtbar() {
  return typeof window.isInternal !== 'function' || window.isInternal();
}

export function interneTabsConfig(activeMainTab) {
  return sichtbar() ? TABS.map(({ tab, label }) => ({ tab, label, isActive: activeMainTab === tab })) : [];
}

export function internePanesHtml(activeMainTab) {
  return sichtbar()
    ? TABS.map(({ tab }) => `<div class="tab-pane ${activeMainTab === tab ? 'active' : ''}" id="tab-${tab}"></div>`).join('')
    : '';
}

/** true, wenn tabName ein interner Tab ist (dann ist er gemountet). */
export function mountInternerTab(tabName, creatorId) {
  const eintrag = TABS.find(t => t.tab === tabName);
  if (!eintrag || !sichtbar()) return false;
  eintrag.mount(document.getElementById(`tab-${tabName}`), creatorId);
  return true;
}
