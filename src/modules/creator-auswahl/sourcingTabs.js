// sourcingTabs.js
// Reiter der Casting-Tabelle am unteren Tabellenrand (Monatsblatt-Optik)

import { SOURCING_STATUS_OPTIONS, getSourcingStatus } from './sourcingStatusOptions.js';

/** Reiter, mit dem die Casting-Tabelle aufgeht: der erste in der Leiste */
export const STANDARD_REITER = 'offen';

// Die Status-Reiter teilen die Eintraege nach Prozessstatus auf, "Offen" steht vorn.
// "Abgelehnt" sammelt Eintraege mit Kundenfeedback "Abgelehnt" oder Prozessstatus
// "Abgesagt" - die fehlen in allen anderen Reitern. "Alle" steht zuletzt und zeigt
// die aktiven Eintraege. Reiter ausgeblendeter Status (Altwerte) erscheinen nur,
// solange sie Eintraege haben.
export const SOURCING_TABS = [
  ...SOURCING_STATUS_OPTIONS
    .filter(o => o.value !== 'absage')
    .map(o => ({ key: o.value, label: o.label, ...(o.ausgeblendet ? { ausgeblendet: true } : {}) })),
  { key: 'abgelehnt', label: 'Abgelehnt' },
  { key: 'alle', label: 'Alle' }
];

function zeigtReiter(tab, counts, activeTab) {
  return !tab.ausgeblendet || (counts[tab.key] ?? 0) > 0 || tab.key === activeTab;
}

/** Abgelehnt (Kundenfeedback) oder Abgesagt (Prozessstatus). */
export function istAbgelehntOderAbgesagt(item) {
  return Boolean(item?.abgelehnt || item?.absage);
}

/** Der Status-Reiter eines Eintrags; abgelehnt/abgesagt -> "abgelehnt". Nie "alle". */
export function getSourcingTabForItem(item) {
  return istAbgelehntOderAbgesagt(item) ? 'abgelehnt' : getSourcingStatus(item);
}

/** "Alle" umfasst jeden aktiven Eintrag, die uebrigen Reiter genau ihren Status. */
export function itemImReiter(item, tab) {
  if (tab === 'alle') return !istAbgelehntOderAbgesagt(item);
  return getSourcingTabForItem(item) === tab;
}

export function renderTabNavigation(ctx) {
  const activeTab = ctx.activeTab || STANDARD_REITER;
  const counts = ctx.tabCounts || {};
  return `
    <div class="tab-navigation tab-navigation--liste monatsblatt-tabs sourcing-tab-navigation">
      ${SOURCING_TABS.filter(tab => zeigtReiter(tab, counts, activeTab)).map(tab => `
        <button type="button" class="tab-button${tab.key === activeTab ? ' active' : ''}" data-sourcing-tab="${tab.key}">
          ${tab.label}<span class="tab-count" data-sourcing-tab-count="${tab.key}">${counts[tab.key] ?? 0}</span>
        </button>
      `).join('')}
      ${ctx.isKunde ? '' : `
        <button type="button" class="tab-button${activeTab === 'bewerbung' ? ' active' : ''}" data-sourcing-tab="bewerbung">
          Bewerbung<span class="tab-count" data-sourcing-tab-count="bewerbung">${counts.bewerbung ?? 0}</span>
        </button>
      `}
    </div>
  `;
}
