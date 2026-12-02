// embedChrome.js
// Eingebettete Liste mit fremder Kopfleiste (Produktionsflow): Suche, Sortierung und
// Filter stehen in der Titelzeile (viewRoot), Anlegen/Übernehmen in der Topbar (chromeRoot).
// Die Liste selbst rendert dann keine eigene Filter- und Aktionszeile.

import { SearchInput } from '../components/SearchInput.js';

/**
 * @param {object} list - BasePaginatedList
 * @param {{ chromeRoot?: HTMLElement|null, viewRoot?: HTMLElement|null }} [roots]
 */
export function setEmbedChrome(list, { chromeRoot = null, viewRoot = null } = {}) {
  list.embedChrome = chromeRoot || viewRoot ? { chromeRoot, viewRoot } : null;
}

/** Füllt beide Zonen. Die Container-IDs bleiben dieselben wie in der eigenen Filterzeile. */
export function renderEmbedChrome(list, { entity, placeholder, actionsHtml = '' }) {
  const { viewRoot, chromeRoot } = list.embedChrome || {};
  if (viewRoot) {
    viewRoot.innerHTML = `
      ${SearchInput.render(entity, { placeholder, currentValue: list.searchQuery })}
      <div id="sort-dropdown-container"></div>
      <div id="filter-dropdown-container"></div>`;
  }
  if (chromeRoot) chromeRoot.innerHTML = actionsHtml;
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
  const { viewRoot, chromeRoot } = list.embedChrome || {};
  if (viewRoot) viewRoot.innerHTML = '';
  if (chromeRoot) chromeRoot.innerHTML = '';
  list.embedChrome = null;
}
