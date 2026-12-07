// KampagneDetailKatalog.js
// Produkte- und Personas-Tab der Produktion: die flache Liste, nur das
// Produkt und die Personas dieses Briefings. Ist eins offen (?produkt=, ?persona=),
// zeigt der Tab sein Formular (KampagneDetailKatalogDetail, ADR 0079).

import { renderEmptyState } from '../../core/components/EmptyState.js';
import { ProduktList } from '../produkt/ProduktList.js';
import { PersonaList } from '../persona/PersonaList.js';
import { effectiveLinie } from './linienScope.js';
import { bumpPaneGen, isPaneGenCurrent, paneGeneration } from './KampagneDetailWorkflow.js';
import { mountKatalogDetail, unmountKatalogDetail } from './KampagneDetailKatalogDetail.js';
import { offeneId } from './produktionTabDetail.js';
import { TAB_MENU_ID, TAB_TOOLS_ID, TAB_VIEW_ID, clearTabChrome, restoreTabGeruest } from './workflowChromeGeruest.js';

export function katalogScope(detail) {
  const produktion = detail?.produktion || {};
  const kampagne = detail?.kampagneData || {};
  const briefingId = effectiveLinie(detail, 'produkte');
  const linie = (detail?.linien || []).find(l => l.id === briefingId) || null;

  return {
    briefingId: briefingId || null,
    briefingName: linie?.name || null,
    produktId: null,
    produktName: null,
    produktionId: detail?.produktionId || produktion.id || null,
    unternehmenId: kampagne.unternehmen_id || null,
    unternehmenName: kampagne.unternehmen?.firmenname || null,
    markeId: kampagne.marke_id || null,
    markeName: kampagne.marke?.markenname || null
  };
}

// Die Liste leert beim Destroy ihre Werkzeug-Slots, danach steht wieder das Gerüst.
function unmountList(detail, key, tabId) {
  const list = detail[key];
  if (list) {
    list.destroy();
    detail[key] = null;
  }
  restoreTabGeruest(tabId, detail);
}

export function unmountKatalogPanes(detail) {
  bumpPaneGen(detail, 'produkte');
  bumpPaneGen(detail, 'personas');
  unmountList(detail, 'produktList', 'produkte');
  unmountList(detail, 'personaList', 'personas');
  unmountKatalogDetail(detail);
}

async function mountList(detail, { tabId, key, List }) {
  const pane = document.getElementById(`workflow-pane-${tabId}`);
  if (!pane) return;
  const gen = paneGeneration(detail, tabId);

  unmountList(detail, key, tabId);
  if (offeneId(detail, tabId)) {
    clearTabChrome(tabId);
    await mountKatalogDetail(detail, tabId, pane, gen);
    return;
  }
  pane.innerHTML = '<div class="table-loading-container"><div class="table-loading-spinner"></div></div>';

  const list = new List();
  detail[key] = list;

  try {
    await list.mountEmbedded(pane, katalogScope(detail), {
      chromeRoot: document.getElementById(TAB_TOOLS_ID[tabId]),
      viewRoot: document.getElementById(TAB_VIEW_ID[tabId]),
      menuRoot: TAB_MENU_ID[tabId] ? document.getElementById(TAB_MENU_ID[tabId]) : null
    });
    if (!isPaneGenCurrent(detail, tabId, gen) || !pane.isConnected) {
      list.destroy();
      if (detail[key] === list) detail[key] = null;
    }
  } catch (error) {
    console.error(`❌ KAMPAGNEDETAIL: ${tabId}-Pane fehlgeschlagen:`, error);
    if (pane.isConnected) {
      if (isPaneGenCurrent(detail, tabId, gen)) clearTabChrome(tabId);
      pane.innerHTML = renderEmptyState({
        icon: 'info',
        title: 'Fehler beim Laden',
        text: 'Die Liste konnte nicht geladen werden.'
      });
    }
  }
}

export function mountProduktePane(detail) {
  return mountList(detail, { tabId: 'produkte', key: 'produktList', List: ProduktList });
}

export function mountPersonasPane(detail) {
  return mountList(detail, { tabId: 'personas', key: 'personaList', List: PersonaList });
}
