// embedChrome.js
// Eingebettete Liste mit fremder Kopfleiste (Produktionsflow): Suche und Filter stehen
// links in der Werkzeugleiste (viewRoot), Anlegen/Übernehmen rechts daneben
// (chromeRoot), ein ⋯-Menü in der Topbar (menuRoot).
// Die Liste selbst rendert dann keine eigene Filter- und Aktionszeile.
// Mit Filterspalte (list.tableFilter, embedTableFilter.js) steht dort ihr Button,
// die Sortierung sitzt in der Spalte; sonst Sortier- und Filter-Dropdown.

import { SearchInput } from '../components/SearchInput.js';
import { mountEmbedFilter } from './embedTableFilter.js';

/**
 * @param {object} list - BasePaginatedList
 * @param {{ chromeRoot?: HTMLElement|null, viewRoot?: HTMLElement|null, menuRoot?: HTMLElement|null }} [roots]
 */
export function setEmbedChrome(list, { chromeRoot = null, viewRoot = null, menuRoot = null } = {}) {
  list.embedChrome = chromeRoot || viewRoot ? { chromeRoot, viewRoot, menuRoot } : null;
}

/** Füllt beide Zonen. Die Container-IDs bleiben dieselben wie in der eigenen Filterzeile. */
export function renderEmbedChrome(list, { entity, placeholder, actionsHtml = '' }) {
  const { viewRoot, chromeRoot } = list.embedChrome || {};
  if (viewRoot) {
    const filterHtml = list.tableFilter
      ? list.tableFilter.renderToggle()
      : '<div id="sort-dropdown-container"></div><div id="filter-dropdown-container"></div>';
    viewRoot.innerHTML = `${SearchInput.render(entity, { placeholder, currentValue: list.searchQuery })}${filterHtml}`;
  }
  if (chromeRoot) chromeRoot.innerHTML = actionsHtml;
  mountEmbedFilter(list);
}

/** byId der Liste, mit Rückfall auf die beiden Zonen. */
export function embedChromeById(list, id) {
  const hit = list.byId(id);
  if (hit || !list.embedChrome) return hit;
  const { viewRoot, chromeRoot } = list.embedChrome;
  return viewRoot?.querySelector(`#${id}`) || chromeRoot?.querySelector(`#${id}`) || null;
}

/** Klicks der Topbar-Buttons an denselben Handler wie das Pane hängen. */
export function bindEmbedChromeClicks(list, handler, signal) {
  list.embedChrome?.chromeRoot?.addEventListener('click', handler, { signal });
}

export function clearEmbedChrome(list) {
  const { viewRoot, chromeRoot, menuRoot } = list.embedChrome || {};
  for (const slot of [viewRoot, chromeRoot, menuRoot]) {
    if (slot) slot.innerHTML = '';
  }
  list.embedChrome = null;
}
