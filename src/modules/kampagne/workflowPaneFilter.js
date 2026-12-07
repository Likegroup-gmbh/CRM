// workflowPaneFilter.js
// Filterspalte der Workflow-Panes, die ihre Tabelle aus getWorkflowData rendern
// (Skripte, Verträge). Der Renderer legt das Layout um die Tabelle (Markierung
// data-pane-tabelle), mountPaneFilter setzt den Filter-Button in den View-Slot der
// Werkzeugleiste und hängt die Spalte an. Eine Änderung tauscht nur die Tabelle,
// die Spalte behält Fokus und Scrollstand. Die Auswahl steht in der URL.

import { createEmbedTableFilter } from '../../core/list/embedTableFilter.js';
import { renderViewGeruest, TAB_VIEW_ID } from './workflowChromeGeruest.js';

export const PANE_TABELLE_ATTR = 'data-pane-tabelle';

const paneVon = (tab) => document.getElementById(`workflow-pane-${tab}`);
const slotVon = (tab) => (TAB_VIEW_ID[tab] ? document.getElementById(TAB_VIEW_ID[tab]) : null);

/** Filter des Tabs, einmal je Produktionsseite; Werte überleben Tab- und Linienwechsel. */
export function paneFilter(detail, tab, config) {
  detail._paneFilter = detail._paneFilter || {};
  if (!detail._paneFilter[tab]) detail._paneFilter[tab] = createEmbedTableFilter(config);
  return detail._paneFilter[tab];
}

/** Layout um die Tabelle; die Spalte bietet nur Filter an, nach denen sich rows unterscheiden. */
export function paneFilterLayout(filter, rows, tabelleHtml) {
  filter.syncRows(rows);
  return filter.renderLayout(tabelleHtml(filter.apply(rows)));
}

/**
 * Nach jedem Schreiben des Panes. Ohne Layout (leer, Editor offen) bleibt der Slot leer.
 * @param {() => string} tabelleHtml  Tabelle mit den aktuell gefilterten Zeilen
 * @param {() => void} [nachher]       nach dem Tauschen der Tabelle (Handler neu binden)
 */
export function mountPaneFilter(detail, tab, tabelleHtml, nachher) {
  const filter = detail._paneFilter?.[tab];
  const pane = paneVon(tab);
  const layout = filter && pane?.querySelector(`[data-filter-layout="${filter.key}"]`);
  if (!layout) {
    unmountPaneFilter(detail, tab);
    return;
  }
  const slot = slotVon(tab);
  if (slot) slot.innerHTML = filter.renderToggle();
  filter.mount({
    root: pane,
    toggleRoot: slot,
    onChange: () => {
      const tabelle = layout.querySelector(`[${PANE_TABELLE_ATTR}]`);
      if (!tabelle) return;
      tabelle.outerHTML = tabelleHtml();
      nachher?.();
    }
  });
}

/** geruest: Tab verlassen oder neu laden, der Button steht inert bis zum nächsten Mount. */
export function unmountPaneFilter(detail, tab, { geruest = false } = {}) {
  detail._paneFilter?.[tab]?.destroy();
  const slot = slotVon(tab);
  if (slot) slot.innerHTML = geruest ? renderViewGeruest(tab, detail) : '';
}
