// castingTableRender.js
// Kopfzeile und gruppierte Casting-Tabelle. Die Werkzeuge stehen in castingToolbarRender.js.

import { renderToolbarListenKopf } from '../../core/components/ToolbarMenu.js';
import { renderEmptyState } from '../../core/components/EmptyState.js';
import { escapeAttr } from '../../core/VideoUploadUtils.js';
import { OHNE_KATEGORIE_KEY, orderedKategorieGroups } from './castingKategorien.js';
import {
  isColumnVisibleForCustomer,
  getVisibleColumnCount,
  getStickyClasses
} from './sourcingSpaltenSichtbarkeit.js';
import { SOURCING_TABS } from './sourcingTabs.js';
import { NICHT_UMSETZEN_ICON } from './sourcingIcons.js';
import { getListenTkp } from './castingPreisZellen.js';
import { renderCastingActions, renderCastingMenu, renderCastingSeitenAktionen, renderCastingViewTools } from './castingToolbarRender.js';
import { renderItemRow } from './castingItemRow.js';
import { renderBereichKopf } from './castingFormatBereich.js';
import { zeigtFreigabeSpalte } from './castingFreigabeLogik.js';
import { hatEigeneReihenfolge, ordneSourcingTabellenHtml, spaltenfolgeFuerKontext } from './sourcingSpaltenfolge.js';
import { renderBewerbungTable } from './bewerbungTab.js';

export { renderCastingActions, renderCastingMenu, renderCastingSeitenAktionen, renderCastingViewTools };

// --- Render-Funktionen ---
// ctx = { items, liste, isKunde, hiddenColumns }

/** Logo und Name der Liste - der linke Teil der Kopfzeile */
function renderListenKopf(ctx) {
  const unternehmen = ctx.liste?.unternehmen;
  return renderToolbarListenKopf({
    name: ctx.liste?.name || '',
    logoUrl: unternehmen?.logo_url || '',
    logoAlt: unternehmen?.firmenname || 'Unternehmen'
  });
}

export function renderAddSection(ctx = {}) {
  const actions = `${renderCastingViewTools(ctx)}${renderCastingActions(ctx)}${renderCastingMenu(ctx)}`;
  if (ctx.actionsOnly) return actions;
  return `
    <div class="add-item-section add-item-section--compact">
      <div class="add-item-actions-left">
        ${renderListenKopf(ctx)}
      </div>
      <div class="add-item-actions-right">
        ${actions}
      </div>
    </div>
  `;
}

export function renderItemsTable(ctx) {
  if (ctx.activeTab === 'bewerbung' && !ctx.isKunde) return renderBewerbungTable(ctx.bewerbungen || []);
  const searchQuery = (ctx.searchQuery || '').trim();
  const gesamtTreffer = (ctx.tabCounts?.alle ?? 0) + (ctx.tabCounts?.abgelehnt ?? 0);
  // Suche aktiv und gar kein Name matcht (unabhaengig vom Reiter)
  if (ctx.items.length === 0 && ctx.hasAnyItems && searchQuery && gesamtTreffer === 0) {
    return `
      <div class="table-container table-container--empty">
        ${renderEmptyState({ icon: 'search', title: `Keine Treffer für "${searchQuery}"` })}
      </div>
    `;
  }
  if (ctx.items.length === 0 && ctx.hasAnyItems && ctx.filterActive) {
    const imReiter = ctx.activeTab && ctx.activeTab !== 'alle'
      ? ` im Reiter "${SOURCING_TABS.find(t => t.key === ctx.activeTab)?.label || ctx.activeTab}"`
      : '';
    return `
      <div class="table-container table-container--empty">
        ${renderEmptyState({ icon: 'filter', title: `Keine Creator für die gewählten Filter${imReiter}` })}
      </div>
    `;
  }
  if (ctx.items.length === 0 && ctx.hasAnyItems && ctx.activeTab) {
    const tabLabel = SOURCING_TABS.find(t => t.key === ctx.activeTab)?.label || ctx.activeTab;
    return `
      <div class="table-container table-container--empty">
        ${renderEmptyState({ icon: 'creator', title: `Keine Creator im Reiter "${tabLabel}"` })}
      </div>
    `;
  }
  if (ctx.items.length === 0 && !(ctx.teilbereiche || []).length) {
    return `
      <div class="table-container table-container--empty">
        ${renderEmptyState({
          icon: 'creator',
          title: 'Noch keine Creator hinzugefügt',
          text: !ctx.isKunde ? 'Fügen Sie unten einen Profil-Link oder @Handle ein' : ''
        })}
      </div>
    `;
  }

  const canWrite = !ctx.isKunde && (ctx.canEdit ?? true);
  const hasActions = !ctx.isKunde && ((ctx.canCreate ?? true) || (ctx.canDelete ?? true));
  const mitKategorien = hatKategorieGruppen(ctx);
  const tableClasses = [
    'data-table',
    'strategie-items-table',
    'creator-pool-table',
    canWrite ? 'has-bulk-select' : '',
    mitKategorien ? 'has-kategorie-headers' : '',
    hasActions ? '' : 'ohne-aktionen'
  ].filter(Boolean).join(' ');

  const html = `
    <div class="table-container creator-pool-table-container">
      <table class="${tableClasses}">
        ${mitKategorien ? '' : `
        <thead>
          <tr>
            ${renderColumnHeaderCells(ctx, { includeSelectAll: true })}
          </tr>
        </thead>`}
        ${renderGroupedItems(ctx)}
      </table>
    </div>
  `;
  if (!hatEigeneReihenfolge(ctx.columnOrder)) return html;
  return ordneSourcingTabellenHtml(html, spaltenfolgeFuerKontext(ctx));
}

function hatKategorieGruppen(ctx) {
  const teilbereiche = ctx.teilbereiche || [];
  if (teilbereiche.length > 0) return true;
  const gruppen = orderedKategorieGroups(ctx.items || [], []);
  return !(gruppen.length <= 1 && gruppen[0]?.key === OHNE_KATEGORIE_KEY);
}

function renderColumnHeaderCells(ctx, { includeSelectAll = true } = {}) {
  const vis = (col) => isColumnVisibleForCustomer(col, ctx.isKunde, ctx.hiddenColumns);
  // Write-Faehigkeiten: Sichtbarkeit interner Spalten bleibt Rollen-Sache
  // (!isKunde), Editierbarkeit ist Capability (Investor: sehen ja, anfassen nein).
  const canWrite = !ctx.isKunde && (ctx.canEdit ?? true);
  const hasActions = !ctx.isKunde && ((ctx.canCreate ?? true) || (ctx.canDelete ?? true));
  const hide = (col) => !vis(col) ? 'style="display:none;"' : '';
  const sticky = getStickyClasses(ctx);
  const tkpLabel = getListenTkp(ctx.liste).toLocaleString('de-DE');
  // Einfuegepunkt fuer eigene Spalten, die hinter dieser Standardspalte
  // verankert sind. Muss in Kopf und Datenzeile an denselben Stellen stehen.
  const customAt = (anchor) => ctx.customManager
    ? ctx.customManager.renderHeadersAt(anchor, ctx.hiddenColumns, ctx.isKunde)
    : '';
  const dragCell = canWrite
    ? `<th class="col-drag col-sticky-1 cp-col-drag">${includeSelectAll ? '<input type="checkbox" class="sourcing-select-all" title="Alle auswählen">' : ''}</th>`
    : '';

  return `
            ${dragCell}
            <th class="${sticky.name} cp-col-name">Creator</th>
            ${renderBereichKopf({ hide, customAt, tkpLabel })}
            <th class="cp-col-notiz" ${hide('cp-col-notiz')} title="Startet mit der Instagram-Bio, sobald der Creator abgerufen wurde">Warum passend?</th>
            ${customAt('cp-col-notiz')}
            <th class="cp-col-kunden-feedback" ${hide('cp-col-kunden-feedback')} title="Die Entscheidung des Kunden: Freigegeben, Noch unsicher oder Abgelehnt">Kundenentscheidung</th>
            ${customAt('cp-col-kunden-feedback')}
            <th class="cp-col-feedback" ${hide('cp-col-feedback')}>Rückmeldung Kunde</th>
            ${customAt('cp-col-feedback')}
            <th class="cp-col-status" ${hide('cp-col-status')}>Buchungsstatus</th>
            ${customAt('cp-col-status')}
            <th class="cp-col-location" ${hide('cp-col-location')}>Location</th>
            ${customAt('cp-col-location')}
            <th class="cp-col-mail" ${hide('cp-col-mail')} title="Aus der Instagram-Bio gelesen, sofern dort hinterlegt">Mail</th>
            ${customAt('cp-col-mail')}
            <th class="cp-col-typ" ${hide('cp-col-typ')}>Creator Art</th>
            ${customAt('cp-col-typ')}
            <th class="cp-col-ek" ${hide('cp-col-ek')}>EK</th>
            ${customAt('cp-col-ek')}
            <th class="cp-col-vk" ${hide('cp-col-vk')}>VK</th>
            ${customAt('cp-col-vk')}
            ${ctx.customManager ? ctx.customManager.renderHeaders(ctx.hiddenColumns, ctx.isKunde) : ''}
            ${zeigtFreigabeSpalte(ctx) ? '<th class="cp-col-freigabe">Freigabe</th>' : ''}
            ${hasActions ? '<th class="col-actions cp-col-actions">Aktionen</th>' : ''}
  `;
}

function renderKategorieHeaderRow(group, colCount, ctx) {
  const escapedKey = escapeAttr(group.key);
  const escapedLabel = escapeAttr(group.label);
  const rowExtra = group.variant === 'rejected' ? ' kategorie-header-row--rejected' : '';
  const headerExtra = group.variant === 'rejected'
    ? ' kategorie-header--rejected'
    : group.variant === 'default'
      ? ' kategorie-header--default'
      : '';
  const label = group.variant === 'rejected'
    ? `${NICHT_UMSETZEN_ICON} ${escapedLabel}`
    : escapedLabel;
  const checkboxTitle = group.key === OHNE_KATEGORIE_KEY
    ? 'Alle ohne Kategorie auswählen'
    : `Alle in '${group.label}' auswählen`;
  const checkbox = !ctx.isKunde && (ctx.canEdit ?? true)
    ? `<input type="checkbox" class="sourcing-group-select" data-group-key="${escapedKey}" title="${escapeAttr(checkboxTitle)}">`
    : '';

  return `
      <tr class="kategorie-header-row${rowExtra}" data-group-key="${escapedKey}">
        <td colspan="${colCount}" class="kategorie-header${headerExtra}">
          <div class="kategorie-header-content">
            ${checkbox}
            <span class="kategorie-label">${label}</span>
            <span class="kategorie-count">(${group.items.length})</span>
          </div>
        </td>
      </tr>
    `;
}

function wrapGroupTbody(groupKey, innerHtml) {
  return `<tbody class="kategorie-group-tbody" data-group-key="${escapeAttr(groupKey || OHNE_KATEGORIE_KEY)}">${innerHtml}</tbody>`;
}

export function renderGroupedItems(ctx) {
  const teilbereiche = ctx.teilbereiche || [];
  const items = ctx.items || [];

  // Ohne definierte Kategorien und ohne Kategorie an den Zeilen: flache Liste ohne Gruppenkopf
  if (!hatKategorieGruppen(ctx)) {
    const rows = items.map((item, index) => renderItemRow(ctx, item, index)).join('');
    return wrapGroupTbody(OHNE_KATEGORIE_KEY, rows);
  }

  const customCount = ctx.customManager ? ctx.customManager.visibleCount(ctx.hiddenColumns, ctx.isKunde) : 0;
  const canWrite = !ctx.isKunde && (ctx.canEdit ?? true);
  const hasActions = !ctx.isKunde && ((ctx.canCreate ?? true) || (ctx.canDelete ?? true));
  const colCount = getVisibleColumnCount(ctx.isKunde, ctx.hiddenColumns, {
    canEdit: canWrite,
    hasActions,
    hasFreigabe: zeigtFreigabeSpalte(ctx)
  }) + customCount;
  const colHeaderRow = `<tr class="kategorie-col-header-row">${renderColumnHeaderCells(ctx, { includeSelectAll: false })}</tr>`;

  let html = '';
  let globalIndex = 0;
  for (const group of orderedKategorieGroups(items, teilbereiche)) {
    let inner = renderKategorieHeaderRow(group, colCount, ctx) + colHeaderRow;
    for (const item of group.items) {
      inner += renderItemRow(ctx, item, globalIndex++);
    }
    html += wrapGroupTbody(group.key, inner);
  }

  return html;
}

export function updateStickyHeights(rootEl) {
  if (!rootEl) return;
  const inShell = Boolean(rootEl.querySelector('.casting-body'));
  const addSection = inShell ? null : rootEl.querySelector('.add-item-section--compact');
  const addH = addSection ? addSection.offsetHeight : 0;
  rootEl.style.setProperty('--sticky-addbar-height', addH + 'px');
  rootEl.style.setProperty('--sticky-add-section-height', addH + 'px');

  const thead = rootEl.querySelector('.creator-pool-table thead');
  if (thead) {
    rootEl.style.setProperty('--sticky-thead-height', thead.offsetHeight + 'px');
  }
  const katHeader = rootEl.querySelector('.creator-pool-table .kategorie-header-row');
  if (katHeader) {
    rootEl.style.setProperty('--sticky-kategorie-header-height', katHeader.offsetHeight + 'px');
  }
}

