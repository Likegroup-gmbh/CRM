// workflowChromeGeruest.js
// Gerüst der Tab-Werkzeuge im Produktionsflow: Aktionen oben rechts (Topbar) und
// Suche/Filter in der Titelzeile für Produkte, Personas, Casting und Konzepte.
// Diese Tabs rendern ihre Werkzeuge erst nach dem Laden. Das Gerüst steht vorher
// schon da, mit derselben Optik und nur aus Rechten gebaut, ohne IDs und inert.
// Beim Tab-Wechsel blendet das CSS es sofort ein, das Mounten ersetzt es live.

import { SearchInput } from '../../core/components/SearchInput.js';
import { sortDropdown } from '../../core/components/SortDropdown.js';
import { filterDropdown } from '../../core/filters/FilterDropdown.js';
import { columnStartsCollapsed, renderFilterToggle } from '../../core/filterColumn/filterColumnView.js';
import { renderCastingActions, renderCastingViewTools } from '../creator-auswahl/castingTableRender.js';
import { renderKonzeptActions } from '../strategie/strategieToolbarActions.js';
import { produktListAktionen } from '../produkt/produktListAktionen.js';
import { personaListAktionen } from '../persona/personaListAktionen.js';
import { effectiveLinie } from './linienScope.js';

/** Slots der Topbar, in die Worksheets und Listen ihre Aktionen selbst rendern. */
export const TAB_TOOLS_ID = {
  casting: 'kampagne-casting-tools',
  konzepte: 'kampagne-konzept-tools',
  produkte: 'kampagne-produkte-tools',
  personas: 'kampagne-personas-tools'
};

/** Slots der Titelzeile, in die Worksheets und Listen Suche und Filter rendern. */
export const TAB_VIEW_ID = {
  casting: 'kampagne-casting-view',
  konzepte: 'kampagne-konzept-view',
  produkte: 'kampagne-produkte-view',
  personas: 'kampagne-personas-view'
};

const GERUEST_CLASS = 'kampagne-tab-geruest';

// Muss zu den Schlüsseln in castingFilterSpalte.js und strategieFilterSpalte.js passen.
const FILTER_KEY = { casting: 'casting', konzepte: 'konzept' };

const KATALOG = {
  produkte: { entity: 'produkt', placeholder: 'Produkt suchen...' },
  personas: { entity: 'persona', placeholder: 'Persona suchen...' }
};

/**
 * Markup als Gerüst: inert (kein Klick, kein Fokus) und ohne IDs, damit nichts mit
 * den Live-Elementen kollidiert und keine Handler an tote Buttons gehen.
 */
export function geruestHtml(html) {
  const inhalt = String(html || '').replace(/\sid="[^"]*"/g, '').trim();
  return inhalt ? `<div class="${GERUEST_CLASS}" inert>${inhalt}</div>` : '';
}

/** Live-Inhalt eines Slots einfrieren: bleibt sichtbar, bis das nächste Mounten ihn ersetzt. */
export function einfrieren(slot) {
  if (!slot?.firstElementChild) return;
  if (slot.children.length === 1 && slot.firstElementChild.classList.contains(GERUEST_CLASS)) return;
  slot.innerHTML = geruestHtml(slot.innerHTML);
}

function katalogCanEdit(entity) {
  return Boolean(window.isAdmin?.() || window.currentUser?.permissions?.[entity]?.can_edit);
}

function filterGeruest(entity) {
  const config = filterDropdown.filterConfigs.get(entity);
  if (config && !config.filters?.length) return '<p class="text-muted">Keine Filter verfügbar</p>';
  return filterDropdown.renderDropdown(entity, config || { filters: [] });
}

function katalogGeruest(tab, detail) {
  const { entity, placeholder } = KATALOG[tab];
  const canEdit = katalogCanEdit(entity);
  const chrome = tab === 'produkte'
    ? produktListAktionen({
      canEdit,
      kannUebernehmen: Boolean(effectiveLinie(detail, 'produkte') && detail?.kampagneData?.unternehmen_id)
    })
    : personaListAktionen({ canEdit });
  const view = `
    ${SearchInput.render(entity, { placeholder })}
    <div>${sortDropdown.renderDropdown(entity, sortDropdown.getCurrentSort(entity))}</div>
    <div>${filterGeruest(entity)}</div>`;
  return { chrome, view };
}

function filterToggle(tab) {
  const key = FILTER_KEY[tab];
  return renderFilterToggle({ key, collapsed: columnStartsCollapsed(`${key}-filter-column-collapsed`, { defaultCollapsed: true }) });
}

function castingGeruest(detail) {
  // Ohne Casting-Liste rendert der Tab einen leeren Zustand ohne Werkzeuge
  if (detail?.sourcingListenCount === 0) return { chrome: '', view: '' };
  return {
    chrome: renderCastingActions({ canCreate: window.permissionSystem?.can('sourcing', 'create') ?? false }),
    view: renderCastingViewTools({ filterToggleHtml: filterToggle('casting') })
  };
}

function konzeptGeruest(detail) {
  if (Array.isArray(detail?.strategien) && detail.strategien.length === 0) return { chrome: '', view: '' };
  return {
    chrome: renderKonzeptActions({
      canEdit: window.canEdit?.('strategie') ?? false,
      canCreate: window.canCreate?.('strategie') ?? false
    }),
    view: filterToggle('konzepte')
  };
}

/** Roh-Markup der beiden Zonen eines Tabs. Tabs ohne Gerüst liefern leere Strings. */
export function renderTabGeruest(tab, detail) {
  if (KATALOG[tab]) return katalogGeruest(tab, detail);
  if (tab === 'casting') return castingGeruest(detail);
  if (tab === 'konzepte') return konzeptGeruest(detail);
  return { chrome: '', view: '' };
}

export function renderChromeGeruest(tab, detail) {
  return geruestHtml(renderTabGeruest(tab, detail).chrome);
}

export function renderViewGeruest(tab, detail) {
  return geruestHtml(renderTabGeruest(tab, detail).view);
}

/** Beide Slots des Tabs zurück aufs Gerüst (Tab verlassen, Worksheet abgebaut). */
export function restoreTabGeruest(tab, detail) {
  if (!TAB_TOOLS_ID[tab]) return;
  const { chrome, view } = renderTabGeruest(tab, detail);
  const tools = document.getElementById(TAB_TOOLS_ID[tab]);
  const viewSlot = document.getElementById(TAB_VIEW_ID[tab]);
  if (tools) tools.innerHTML = geruestHtml(chrome);
  if (viewSlot) viewSlot.innerHTML = geruestHtml(view);
}

/** Beide Slots leeren: der Tab zeigt keine Werkzeuge (leere Liste, Fehler, offene Ansicht). */
export function clearTabChrome(tab) {
  for (const id of [TAB_TOOLS_ID[tab], TAB_VIEW_ID[tab]]) {
    const slot = id && document.getElementById(id);
    if (slot) slot.innerHTML = '';
  }
}
