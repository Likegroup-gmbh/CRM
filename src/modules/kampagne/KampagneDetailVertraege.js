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
import { scopeByProduktion, scopeKoopsByLinie } from '../produktion/ProduktionService.js';
import { effectiveLinie } from './linienScope.js';
import { getWorkflowData, reloadWorkflowPane } from './KampagneDetailWorkflow.js';
import { mountPaneFilter, PANE_TABELLE_ATTR, paneFilter, paneFilterLayout, unmountPaneFilter } from './workflowPaneFilter.js';
import { VERTRAEGE_FILTER } from './vertraegeFilterSpalte.js';

export const VERTRAEGE_TAB = 'vertraege';

async function loadVertraege(detail) {
  // Verträge tragen keine Linie; sie hängen über ihre Kooperation daran.
  // Mit nur einer Linie gehört jeder Vertrag der Produktion dazu, auch ohne Kooperation.
  const einzigeLinie = (detail.linien || []).length <= 1;
  const briefingId = einzigeLinie ? null : effectiveLinie(detail, VERTRAEGE_TAB);
  let koopIds = null;
  if (briefingId) {
    let koopQuery = scopeKoopsByLinie(window.supabase.from('kooperationen').select('id'), briefingId);
    if (detail.produktionId) koopQuery = koopQuery.eq('produktion_id', detail.produktionId);
    const { data: koops, error: koopError } = await koopQuery;
    if (koopError) throw new Error(koopError.message);
    koopIds = (koops || []).map(k => k.id);
    if (!koopIds.length) return [];
  }
  let query = scopeByProduktion(
    window.supabase
      .from('vertraege')
      .select(`
        id, name, typ, is_draft, status, gesendet_am,
        datei_url, datei_path,
        unterschriebener_vertrag_url, unterschriebener_vertrag_path,
        dropbox_file_url, dropbox_file_path,
        kooperation_id, created_at,
        kunde_unternehmen_id, kampagne_id, creator_id, contracting_auftrag_id,
        kunde:kunde_unternehmen_id (id, firmenname),
        kampagne:kampagne_id (id, kampagnenname, eigener_name, marke:marke_id (id, markenname)),
        kooperation:kooperation_id (id, name),
        creator:creator_id (id, vorname, nachname, mail),
        contracting_auftrag:contracting_auftrag_id (id, auftragsname, titel)
      `)
      .eq('kampagne_id', detail.kampagneId)
      .order('created_at', { ascending: false }),
    detail.produktionId
  );
  if (koopIds) query = query.in('kooperation_id', koopIds);
  const { data, error } = await query;
  if (error) throw new Error(error.message);
  return data || [];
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
    downloadVertrag(id) { downloadVertrag(adapter, id); },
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
  const { isAdmin, canEdit, canDelete } = getKampagneVertragPermissions(detail);
  const rows = renderVertraegeTableBody(vertraege, {
    canBulkDelete: false,
    canEdit,
    isAdmin,
    canDelete,
    canCreate: canEdit
  }) || '<tr><td colspan="9" class="no-data">Keine Verträge für diese Filter</td></tr>';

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
