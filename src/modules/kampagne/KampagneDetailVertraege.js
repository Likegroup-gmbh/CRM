// KampagneDetailVertraege.js
// Tab Verträge der Produktion: Verträge der Linie (über ihre Kooperationen) laden,
// als Tabelle mit Filterspalte rendern und die Aktionen der Vertragsliste anhängen.

import { renderEmptyState } from '../../core/components/EmptyState.js';
import { renderVertraegeTableBody } from '../vertrag/VertraegeListRenderers.js';
import {
  bindTableDelegation,
  downloadVertrag,
  deleteVertrag,
  openVertragUploadDrawer
} from '../vertrag/VertraegeListHandlers.js';
import { effectiveLinie } from './linienScope.js';
import { loadKampagneVertraege } from './kampagneVertraegeLoader.js';
import { getWorkflowData, reloadWorkflowPane } from './KampagneDetailWorkflow.js';
import { mountPaneFilter, PANE_TABELLE_ATTR, paneFilter, paneFilterLayout, unmountPaneFilter } from './workflowPaneFilter.js';
import { VERTRAEGE_FILTER } from './vertraegeFilterSpalte.js';
import { leistungKopfHtml, leistungSpalten, leistungZellenHtml } from './vertragLeistungSpalten.js';
import { vertragEkSichtbar, vertragstabErlaubt } from './vertragTabZugriff.js';

const BASIS_SPALTEN = 9;

export const VERTRAEGE_TAB = 'vertraege';

function loadVertraege(detail) {
  return loadKampagneVertraege(detail, window.supabase);
}

function getKampagneVertragPermissions(detail) {
  const isKunde = Boolean(detail.isKunde);
  const isAdmin = !isKunde && window.isAdmin?.() === true;
  const canEdit = !isKunde && (isAdmin || window.currentUser?.permissions?.vertraege?.can_edit === true);
  const canDelete = !isKunde && window.canBulkDelete?.() === true;
  return { isKunde, isAdmin, canEdit, canDelete };
}

export function createKampagneVertragListAdapter(detail) {
  const adapter = {
    get vertraege() { return detail._workflowData?.vertraege || []; },
    get currentUnternehmenName() { return detail.kampagneData?.unternehmen?.firmenname || ''; },
    _boundEventListeners: new Set(),
    reloadData: () => reloadWorkflowPane(detail, VERTRAEGE_TAB),
    getVertragPermissions() {
      const { isAdmin, canEdit, canDelete } = getKampagneVertragPermissions(detail);
      return {
        isAdmin,
        canBulkDelete: canDelete,
        canView: !detail.isKunde,
        canEdit
      };
    },
    downloadVertrag(id) { if (vertragstabErlaubt(detail)) downloadVertrag(adapter, id); },
    deleteVertrag(id) { return deleteVertrag(adapter, id); },
    openVertragUploadDrawer(id) { return openVertragUploadDrawer(adapter, id); }
  };
  return adapter;
}

function loeseTabellenAktionen(detail) {
  const adapter = detail._vertragListAdapter;
  if (!adapter) return;
  adapter._boundEventListeners.forEach((cleanup) => cleanup());
  adapter._boundEventListeners.clear();
  detail._vertragListAdapter = null;
}

/** Klicks der Tabelle; die Delegation hängt am tbody, also nach jedem Tausch neu. */
function bindeTabellenAktionen(detail) {
  loeseTabellenAktionen(detail);
  if (!vertragstabErlaubt(detail)) return;
  const adapter = createKampagneVertragListAdapter(detail);
  detail._vertragListAdapter = adapter;
  bindTableDelegation(adapter);
}

export function unmountVertraegePane(detail) {
  loeseTabellenAktionen(detail);
  unmountPaneFilter(detail, VERTRAEGE_TAB, { geruest: true });
}

export function mountVertraegePane(detail) {
  bindeTabellenAktionen(detail);
  mountPaneFilter(detail, VERTRAEGE_TAB, () => {
    const filter = detail._paneFilter[VERTRAEGE_TAB];
    return vertraegeTabelleHtml(detail, filter.apply(detail._workflowData?.vertraege || []));
  }, () => bindeTabellenAktionen(detail));
}

function vertraegeTabelleHtml(detail, vertraege) {
  // Letzte Sperre vor dem Rendern: für Kunden entsteht nie eine Zeile, ein Preis oder ein Dateilink
  if (!vertragstabErlaubt(detail)) return '';
  const { isAdmin, canEdit, canDelete } = getKampagneVertragPermissions(detail);
  const ek = vertragEkSichtbar(detail);
  const rows = renderVertraegeTableBody(vertraege, {
    canBulkDelete: false,
    canEdit,
    isAdmin,
    canDelete,
    canCreate: canEdit,
    zusatzZellen: (vertrag) => leistungZellenHtml(vertrag, { ek })
  }) || `<tr><td colspan="${BASIS_SPALTEN + leistungSpalten({ ek }).length}" class="no-data">Keine Verträge für diese Filter</td></tr>`;

  return `
    <div class="data-table-container" ${PANE_TABELLE_ATTR}>
      <table class="data-table data-table--vertraege">
        <thead>
          <tr>
            <th class="col-name">Name</th>
            <th class="col-kampagne">Kontext</th>
            <th class="col-status">Status</th>
            <th class="col-typ">Typ</th>
            <th class="col-creator">Creator</th>
            ${leistungKopfHtml({ ek })}
            <th class="col-datei">Datei</th>
            <th class="col-signed">Unterschrieben</th>
            <th class="col-erstellt-am">Erstellt am</th>
            <th class="col-actions">Aktionen</th>
          </tr>
        </thead>
        <tbody id="vertraege-table-body">${rows}</tbody>
      </table>
    </div>
  `;
}

export async function renderVertraegePane(detail) {
  if (!vertragstabErlaubt(detail)) {
    return renderEmptyState({
      icon: 'document',
      title: 'Kein Zugriff',
      text: 'Verträge sind nur für das Team sichtbar.'
    });
  }

  const vertraege = await getWorkflowData(detail, VERTRAEGE_TAB, () => loadVertraege(detail));

  if (!vertraege.length) {
    return renderEmptyState({
      icon: 'document',
      title: 'Keine Verträge vorhanden',
      text: `Für ${effectiveLinie(detail, VERTRAEGE_TAB) ? 'diese Linie' : 'diese Produktion'} wurden noch keine Verträge erfasst.`
    });
  }

  const filter = paneFilter(detail, VERTRAEGE_TAB, VERTRAEGE_FILTER);
  return paneFilterLayout(filter, vertraege, (sichtbar) => vertraegeTabelleHtml(detail, sichtbar));
}
