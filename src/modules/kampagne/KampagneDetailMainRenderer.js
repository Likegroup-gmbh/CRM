// KampagneDetailMainRenderer.js
// Haupt-Rendering für die Kampagnen-Detailseite (Page-Layout, Tabs, Skeleton)

import { KampagneUtils } from './KampagneUtils.js';
import { formatEuro } from '../produktion/budgetTabModel.js';
import { kampagneBudgetPot, verbrauchZeilen } from '../produktion/produktionsbudget.js';
import { renderSummaryCards } from './KampagneDetailSummaryCards.js';
import { icon } from '../../core/icons/IconSystem.js';
import { renderVerbrauchBalken } from '../../core/budget/verbrauchBalken.js';
import { renderWorkflowTabBar, renderWorkflowPanes, DEFAULT_WORKFLOW_TAB } from './KampagneDetailWorkflow.js';
import { renderProduktZelle, renderBriefingZelle } from './produktionVerknuepfungen.js';
import { kampagneSichtAusUrl, renderKampagneSichtPanes, renderKampagneSichtTabs, sichtPaneAttrs } from './kampagneSicht.js';
import { renderTitelSwitcher, titelKontext } from './titelSwitcher.js';
import { TAB_VIEW_ID } from './workflowChromeGeruest.js';
import { renderWerkzeugleiste } from './kampagneWerkzeugleiste.js';
import { renderLinienSwitch } from './linienScope.js';
import { darfProduktionPflegen, kannProduktionLoeschen, renderProduktionItems } from './produktionMenue.js';

export { TAB_VIEW_ID };

function renderTitelGruppe({ logoUrl, logoAlt, label, kontext }) {
  return `
    <div class="page-header-title-group">
      ${logoUrl ? `<img src="${escapeAttr(logoUrl)}" alt="${escapeAttr(logoAlt)}" title="${escapeAttr(logoAlt)}" class="toolbar-entity-logo" loading="lazy" />` : ''}
      ${renderTitelSwitcher({ label, context: kontext })}
    </div>`;
}

function escapeAttr(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function sanitize(str) {
  return window.validatorSystem?.sanitizeHtml(String(str)) || '';
}

export function renderPageLoading() {
  return `
    <div class="table-loading-container table-loading-container--page">
      <div class="table-loading-spinner"></div>
    </div>
  `;
}

export function renderNotFound(entity = 'Kampagne') {
  window.setHeadline(`${entity} nicht gefunden`);
  window.content.innerHTML = `
    <div class="error-message">
      <h2>${entity} nicht gefunden</h2>
      <p>Die angeforderte ${entity} konnte nicht gefunden werden.</p>
    </div>
  `;
}

/**
 * Rendert die komplette Detailseite.
 * @param {object} state - { kampagneData, koopBudgetSum, koopVideosUsed, koopCreatorsUsed, isKunde, kampagneId }
 */
export function renderMainPage(state) {
  const {
    kampagneData, koopBudgetSum, koopVideosUsed, koopCreatorsUsed,
    extraKostenVkSum, ekVkMarginSum, kskUmgebucht, isKunde, kampagneId,
    kooperationFilter = null,
    kooperationen = [], videos = [],
    activeWorkflow = DEFAULT_WORKFLOW_TAB
  } = state;

  const kampagneName = KampagneUtils.getDisplayName(kampagneData) || kampagneData?.kampagnenname || '';
  const pageTitle = state.mode === 'workflow' && state.lineTitle ? state.lineTitle : kampagneName;

  const orgLogoUrl = kampagneData?.marke?.logo_url || kampagneData?.unternehmen?.logo_url || '';
  const orgLogoAlt = kampagneData?.marke?.markenname || kampagneData?.unternehmen?.firmenname || 'Logo';
  const safeLogoUrl = orgLogoUrl ? (window.validatorSystem?.sanitizeUrl(orgLogoUrl) ?? '') : '';

  if (state.mode === 'overview') {
    return renderKampagneOverview({
      ...state,
      kampagneName,
      safeLogoUrl,
      orgLogoAlt
    });
  }

  return `
    <div class="kampagne-detail-body" data-workflow="${escapeAttr(activeWorkflow)}">
      <div class="page-header">
        ${renderTitelGruppe({
          logoUrl: safeLogoUrl,
          logoAlt: orgLogoAlt,
          label: pageTitle,
          kontext: titelKontext({ mode: state.mode, produktionId: state.produktion?.id, kampagneId })
        })}
        <div class="page-header-right">
          ${state.linienDetail ? renderLinienSwitch(state.linienDetail, activeWorkflow) : ''}
        </div>
      </div>

      ${renderWorkflowTabBar(activeWorkflow)}
      ${renderWerkzeugleiste(state)}

      <div class="content-section">
        <div class="workflow-pane" data-pane="kooperationen" id="workflow-pane-kooperationen"${activeWorkflow === 'kooperationen' ? '' : ' hidden'}>
          <div class="tab-content">
            <div class="detail-section">
              ${kooperationFilter
                ? kooperationFilter.renderLayout('<div id="kooperationen-videos-container"></div>')
                : '<div id="kooperationen-videos-container"></div>'}
            </div>
          </div>

          <div class="tab-navigation tab-navigation--liste monatsblatt-tabs kampagne-filter-tabs">
            <button class="tab-button active" data-tab="offen">
              Offen <span class="tab-count" id="tab-count-offen"></span>
            </button>
            <button class="tab-button" data-tab="abgeschlossen">
              Abgeschlossen <span class="tab-count" id="tab-count-abgeschlossen"></span>
            </button>
            <button class="tab-button" data-tab="alle">
              Alle <span class="tab-count" id="tab-count-alle"></span>
            </button>
          </div>
        </div>
        ${renderWorkflowPanes(activeWorkflow)}
      </div>
    </div>
  `;
}

/** Zeilenmenü der Produktion in der Kampagnen-Übersicht. Auf der Produktionsseite sitzt es im ⋯-Menü der Topbar. */
function renderProduktionAktionen(produktion, { kannLoeschen }) {
  return `
    <div class="actions-dropdown-container" data-entity-type="produktion">
      <button type="button" class="actions-toggle" aria-expanded="false" aria-label="Aktionen">
        ${icon('dots-vertical-filled')}
      </button>
      <div class="actions-dropdown">
        ${renderProduktionItems(produktion, { kannLoeschen })}
      </div>
    </div>`;
}

function renderProduktionBudget(used, total) {
  if (total <= 0) return '<span class="text-muted">–</span>';
  const amount = parseFloat(used) || 0;
  const pct = KampagneUtils.getProgressPercentage(amount, total);
  return renderVerbrauchBalken(pct, `${formatEuro(amount)} · ${pct}&nbsp;%`);
}

function renderKampagneOverview({
  kampagneData, koopBudgetSum, koopVideosUsed, koopCreatorsUsed,
  extraKostenVkSum, ekVkMarginSum, kskUmgebucht, isKunde,
  kooperationen = [], videos = [], produktionen = [],
  kampagneId, kampagneName, safeLogoUrl, orgLogoAlt
}) {
  const pflegen = darfProduktionPflegen();
  const zeilen = verbrauchZeilen(produktionen || [], kampagneBudgetPot(kampagneData));
  const rows = (produktionen || []).map((p, index) => {
    const linien = p.linien || [];
    const briefingName = linien.map(l => l.name).filter(Boolean).join(', ');
    const zeile = zeilen[index] || { eigenesBudget: null, used: null, total: 0 };
    const budgetZelle = zeile.eigenesBudget != null
      ? formatEuro(zeile.eigenesBudget)
      : '<span class="text-muted">–</span>';
    return `
      <tr>
        <td><a href="/produktion/${p.id}" class="table-link" data-table="produktion" data-id="${p.id}">${sanitize(p.name || briefingName || 'Produktion')}</a></td>
        <td>${renderProduktZelle(p)}</td>
        <td>${renderBriefingZelle(p)}</td>
        <td>${budgetZelle}</td>
        <td>${renderProduktionBudget(zeile.used, zeile.total)}</td>
        <td class="col-actions">${pflegen ? renderProduktionAktionen(p, { kannLoeschen: kannProduktionLoeschen(p) }) : ''}</td>
      </tr>`;
  }).join('');

  const sicht = kampagneSichtAusUrl();
  return `
    <div class="kampagne-detail-body kampagne-uebersicht" data-kampagne-sicht="${sicht}">
      <header class="page-header">
        ${renderTitelGruppe({
          logoUrl: safeLogoUrl,
          logoAlt: orgLogoAlt,
          label: kampagneName,
          kontext: titelKontext({ mode: 'overview', kampagneId })
        })}
      </header>
      ${renderKampagneSichtTabs(sicht)}
      <div class="content-section">
        <section class="kampagne-produktionen" ${sichtPaneAttrs('produktionen', sicht)}>
          ${renderSummaryCards(kampagneData, koopBudgetSum, koopVideosUsed, koopCreatorsUsed, extraKostenVkSum, ekVkMarginSum, kskUmgebucht, { kooperationen, videos, isKunde })}
          <div class="data-table-container">
            <table class="data-table kampagne-produktionen__tabelle">
              <thead>
                <tr>
                  <th scope="col" class="kampagne-produktionen__name">Produktion</th>
                  <th scope="col" class="kampagne-produktionen__produkt">Produkt</th>
                  <th scope="col">Briefings</th>
                  <th scope="col" class="kampagne-produktionen__budget">Budget</th>
                  <th scope="col" class="kampagne-produktionen__verbrauch">Verbrauch</th>
                  <th scope="col" class="col-actions" aria-label="Aktionen"></th>
                </tr>
              </thead>
              <tbody>
                ${rows || `<tr><td colspan="6">Noch keine Produktion. Produktion anlegen oder im Auftrag eine planen.</td></tr>`}
              </tbody>
            </table>
          </div>
        </section>
        ${renderKampagneSichtPanes(sicht)}
      </div>
    </div>`;
}
