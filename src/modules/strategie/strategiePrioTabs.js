// strategiePrioTabs.js
// Reiter der Konzeptliste am unteren Tabellenrand, gleiches Muster wie die
// Status-Reiter der Casting-Tabelle. Die Werte sind die Prio-Spalte.

import { renderEmptyState } from '../../core/components/EmptyState.js';
import { STRATEGIE_PRIO_OPTIONS, getStrategiePrio } from './strategiePrioOptions.js';
import { splitVideoideeVorschlaege } from './videoideeVorschlag.js';

/** Reiter, mit dem die Konzeptliste aufgeht: der erste in der Leiste. */
export const STANDARD_PRIO_REITER = 'offen';

export const KONZEPT_PRIO_TABS = Object.freeze([
  ...STRATEGIE_PRIO_OPTIONS.map((option) => ({ key: option.value, label: option.label })),
  { key: 'alle', label: 'Alle' }
]);

export function isKonzeptPrioTab(tab) {
  return KONZEPT_PRIO_TABS.some((entry) => entry.key === tab);
}

export function konzeptPrioTabLabel(tab) {
  return KONZEPT_PRIO_TABS.find((entry) => entry.key === tab)?.label || tab;
}

/** "Alle" und ein fehlender Reiter zeigen jede Videoidee, sonst genau die Prio. */
export function itemImPrioReiter(item, tab) {
  if (!tab || tab === 'alle') return true;
  return getStrategiePrio(item) === tab;
}

/**
 * Zeilen der Tabelle: Spaltenfilter und Sortierung wie bisher, danach der Reiter.
 * Vorschläge filtert die Spalte nicht, der Reiter schon.
 */
export function konzeptAnsicht(detail) {
  const { vorschlaege, rest } = splitVideoideeVorschlaege(detail?.items);
  const nachFilter = detail?.tableFilter ? detail.tableFilter.apply(rest) : rest;
  const tab = detail?.prioTab;
  return {
    alle: rest,
    vorschlaegeAlle: vorschlaege,
    nachFilter,
    rest: nachFilter.filter((item) => itemImPrioReiter(item, tab)),
    vorschlaege: vorschlaege.filter((item) => itemImPrioReiter(item, tab))
  };
}

/** Leere Kategorien ausblenden, sobald ein Reiter oder die Filterspalte eingrenzt. */
export function konzeptAnsichtGefiltert(detail) {
  return !!detail?.tableFilter?.hasActiveFilters() || !!(detail?.prioTab && detail.prioTab !== 'alle');
}

export function konzeptPrioTabCounts(detail) {
  const { vorschlaegeAlle, nachFilter } = konzeptAnsicht(detail);
  const counts = Object.fromEntries(KONZEPT_PRIO_TABS.map((tab) => [tab.key, 0]));
  for (const item of [...vorschlaegeAlle, ...nachFilter]) {
    counts[getStrategiePrio(item)] += 1;
    counts.alle += 1;
  }
  return counts;
}

function leerHtml({ icon, title, text = '' }) {
  return `
    <div class="table-container table-container--empty">
      ${renderEmptyState({ icon, title, text })}
    </div>
  `;
}

/** HTML des Leerzustands, oder null wenn die Tabelle Zeilen hat. */
export function konzeptTabellenLeer(detail, ansicht) {
  if (ansicht.alle.length === 0 && ansicht.vorschlaegeAlle.length === 0) {
    return leerHtml({
      icon: 'film',
      title: 'Noch keine Videos hinzugefügt',
      text: !detail.isKunde ? 'Über Hinzufügen oder Ideen vorschlagen' : ''
    });
  }
  if (ansicht.rest.length > 0 || ansicht.vorschlaege.length > 0) return null;
  if (detail.tableFilter?.hasActiveFilters()) {
    const imReiter = detail.prioTab && detail.prioTab !== 'alle'
      ? ` im Reiter "${konzeptPrioTabLabel(detail.prioTab)}"`
      : '';
    return leerHtml({ icon: 'filter', title: `Keine Videoideen für die gewählten Filter${imReiter}` });
  }
  if (detail.prioTab && detail.prioTab !== 'alle') {
    return leerHtml({
      icon: 'film',
      title: `Keine Videoideen im Reiter "${konzeptPrioTabLabel(detail.prioTab)}"`
    });
  }
  return leerHtml({ icon: 'filter', title: 'Keine Videoideen für die gewählten Filter' });
}

export function renderKonzeptPrioTabs(detail) {
  const active = detail?.prioTab || STANDARD_PRIO_REITER;
  const counts = konzeptPrioTabCounts(detail);
  const buttons = KONZEPT_PRIO_TABS.map((tab) => `
    <button type="button" class="tab-button${tab.key === active ? ' active' : ''}" data-konzept-tab="${tab.key}">
      ${tab.label}<span class="tab-count" data-konzept-tab-count="${tab.key}">${counts[tab.key] ?? 0}</span>
    </button>
  `).join('');
  return `<div class="tab-navigation tab-navigation--liste monatsblatt-tabs konzept-prio-tabs">${buttons}</div>`;
}

export function refreshKonzeptPrioTabs(detail) {
  const nav = detail._q?.('.konzept-prio-tabs');
  if (!nav) return;
  const counts = konzeptPrioTabCounts(detail);
  nav.querySelectorAll('[data-konzept-tab-count]').forEach((el) => {
    el.textContent = String(counts[el.dataset.konzeptTabCount] ?? 0);
  });
  const active = detail.prioTab || STANDARD_PRIO_REITER;
  nav.querySelectorAll('[data-konzept-tab]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.konzeptTab === active);
  });
}

export function bindKonzeptPrioTabs(detail) {
  const nav = detail._q?.('.konzept-prio-tabs');
  if (!nav) return;
  const handler = (event) => {
    const btn = event.target.closest('[data-konzept-tab]');
    if (!btn || !nav.contains(btn)) return;
    const tab = btn.dataset.konzeptTab;
    if (!isKonzeptPrioTab(tab) || tab === detail.prioTab) return;
    event.preventDefault();
    detail.prioTab = tab;
    detail.rerenderItemsTable();
  };
  nav.addEventListener('click', handler);
  detail._boundEventListeners.add(() => nav.removeEventListener('click', handler));
}

/** Neue Ideen starten auf Offen. Liegt der Blick woanders, den Reiter mitwechseln. */
export function oeffneReiterFuerNeueIdee(detail) {
  if (!detail.prioTab || detail.prioTab === 'alle' || detail.prioTab === STANDARD_PRIO_REITER) return;
  detail.prioTab = STANDARD_PRIO_REITER;
}
