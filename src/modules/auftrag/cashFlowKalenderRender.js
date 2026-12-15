// cashFlowKalenderRender.js
// Markup des Cashflow-Kalenders (Paper „Entwurf · Aufträge · Kalender“): Kopf mit Jahr-Navigation
// (Pfeile, Jahr als Liste ± 5, „Dieses Jahr“) und Legende, randlose Tabelle mit Monatsfeldern,
// Summenzeilen und Fußnote zur Datumskaskade (InvoiceDisplayDate.js). Optik in auftrag-kalender.css.

import { avatarBubbles } from '../../core/components/AvatarBubbles.js';
import { renderEmptyStateRow } from '../../core/components/EmptyState.js';
import { escapeHtml as esc } from '../../core/format.js';
import { icon } from '../../core/icons/IconSystem.js';
import { tableExport } from '../../core/TableExport.js';

const STATUS = {
  paid: 'Bezahlt',
  invoiced: 'Gestellt',
  overdue: 'Überfällig',
  pending: 'Erwartet'
};

const JAHRE_UM_HEUTE = 5;

const FUSSNOTE = 'Monat je Teilrechnung: RE gestellt am, sonst überwiesen am, sonst erwarteter Zahlungseingang, '
  + 'sonst Fälligkeit. „Nicht verteilt“ ist Netto ohne Teilrechnung und zählt unabhängig vom Jahr.';

function orgBubble(org, fallback = '') {
  if (!org) return fallback;
  return avatarBubbles.renderBubbles([{
    name: org.firmenname || org.markenname,
    label: org.internes_kuerzel || org.firmenname || org.markenname,
    logo_url: org.logo_url,
    type: 'org',
    id: org.id,
    entityType: org.firmenname ? 'unternehmen' : 'marke'
  }], { showLabel: true });
}

export function installCashFlowRender(proto) {
  proto.render = function() {
    if (!this.container) return;
    this.container.innerHTML = `
      <div class="cash-flow-calendar">
        ${this.eigeneLeiste ? this.renderEigeneLeiste() : ''}
        ${this.renderKopf()}
        <div class="cash-flow-table-container">
          <table class="cash-flow-table">
            <thead>${this.renderHead()}</thead>
            <tbody>${this.renderRows()}</tbody>
            <tfoot>${this.renderFooter()}</tfoot>
          </table>
        </div>
        <p class="cf-fussnote">${esc(FUSSNOTE)}</p>
      </div>
    `;
  };

  proto.renderEigeneLeiste = function() {
    return `
      <div class="kampagne-werkzeugleiste auftrag-werkzeugleiste">
        <div class="kampagne-werkzeugleiste__links">
          <div id="filter-dropdown-container-cashflow"></div>
        </div>
        <div class="auftrag-werkzeugleiste__rechts">
          ${tableExport.renderExportButton('cashflow', { variant: 'ghost', chevron: true })}
        </div>
      </div>
    `;
  };

  proto.renderKopf = function() {
    const heute = new Date().getFullYear();
    const von = Math.min(heute - JAHRE_UM_HEUTE, this.currentYear);
    const bis = Math.max(heute + JAHRE_UM_HEUTE, this.currentYear);
    const optionen = [];
    for (let jahr = von; jahr <= bis; jahr++) {
      optionen.push(`<option value="${jahr}" ${jahr === this.currentYear ? 'selected' : ''}>${jahr}</option>`);
    }

    return `
      <div class="cf-kopf">
        <div class="cf-kopf__jahr">
          <div class="cf-kopf__pfeile">
            <button type="button" class="cf-nav" data-cf-jahr="-1" aria-label="Vorheriges Jahr">${icon('chevron-left')}</button>
            <button type="button" class="cf-nav" data-cf-jahr="1" aria-label="Nächstes Jahr">${icon('chevron-right')}</button>
          </div>
          <label class="cf-jahr">
            <select id="cash-flow-year-select" class="cf-jahr__select" aria-label="Jahr">${optionen.join('')}</select>
            ${icon('chevron-down')}
          </label>
        </div>
        <div class="cf-kopf__rechts">
          <ul class="cf-legende" aria-label="Legende">
            ${Object.entries(STATUS).map(([key, label]) => `
              <li class="cf-legende__eintrag"><span class="cf-legende__farbe cf-legende__farbe--${key}"></span>${label}</li>
            `).join('')}
          </ul>
          <button type="button" class="mdc-btn mdc-btn--sm mdc-btn--secondary" data-cf-jahr="heute" ${this.currentYear === heute ? 'disabled' : ''}>
            ${icon('calendar-days')} Dieses Jahr
          </button>
        </div>
      </div>
    `;
  };

  proto.renderHead = function() {
    const jetzt = new Date();
    const aktuellerMonat = this.currentYear === jetzt.getFullYear() ? jetzt.getMonth() : -1;
    return `
      <tr>
        <th class="sticky-col">Unternehmen</th>
        <th class="sticky-col-2">Marke</th>
        ${this.months.map((m, i) => `
          <th class="cf-monat-kopf">${i === aktuellerMonat ? `<span class="cf-heute">${m}</span>` : m}</th>
        `).join('')}
        <th class="total-col">Gesamt</th>
        ${this.showNichtVerteilt() ? '<th class="total-col cf-nicht-verteilt">Nicht verteilt</th>' : ''}
      </tr>
    `;
  };

  proto.renderRows = function() {
    const showNichtVerteilt = this.showNichtVerteilt();
    if (this.groupedData.length === 0) {
      return renderEmptyStateRow({
        icon: 'calendar',
        title: `Keine Daten für ${this.currentYear}`,
        text: 'Für dieses Jahr gibt es noch keine Aufträge mit relevanten Zahlungsdaten.'
      }, showNichtVerteilt ? 16 : 15);
    }

    return this.groupedData.map((group, index) => {
      const yearTotal = group.months.reduce((sum, m) => sum + m.total, 0);
      return `
        <tr class="cash-flow-data-row" data-group-index="${index}">
          <td class="sticky-col unternehmen-cell">${orgBubble(group.unternehmen, 'Unbekanntes Unternehmen')}</td>
          <td class="sticky-col-2 marke-cell">${orgBubble(group.marke)}</td>
          ${group.months.map((month, monthIndex) => this.renderCell(month, index, monthIndex)).join('')}
          <td class="total-cell">${this.formatCurrency(yearTotal)}</td>
          ${showNichtVerteilt ? `<td class="total-cell cf-nicht-verteilt">${this.formatCurrency(group.nichtVerteilt)}</td>` : ''}
        </tr>
      `;
    }).join('');
  };

  proto.renderCell = function(month, groupIndex, monthIndex) {
    if (month.auftraege.length === 0) return '<td class="cf-monat"></td>';

    const anzahl = month.auftraege.length;
    const status = STATUS[month.status] ? month.status : 'pending';
    const zaehler = anzahl > 1
      ? `<span class="cash-flow-count-indicator" aria-hidden="true">${anzahl}</span>`
      : '';

    return `
      <td class="cf-monat">
        <button type="button" class="cash-flow-cell cash-flow-cell--${status}"
          data-group="${groupIndex}" data-month="${monthIndex}"
          title="${esc(this.generateTooltip(month.auftraege))}">
          ${zaehler}${this.formatCurrency(month.total)}
        </button>
      </td>
    `;
  };

  proto.renderFooter = function() {
    const rows = [
      { label: 'Summe netto', field: 'total' },
      { label: 'MwSt', field: 'totalUst' },
      { label: 'Summe brutto', field: 'totalBrutto' }
    ];
    const showNichtVerteilt = this.showNichtVerteilt();

    return rows.map(({ label, field }) => {
      const { monthTotals, grandTotal } = this.sumMonths(field);
      const nichtVerteilt = field === 'total' ? this.formatCurrency(this.sumNichtVerteilt()) : '';
      return `
        <tr class="cash-flow-totals cash-flow-totals--${field}">
          <td class="sticky-col">${label}</td>
          <td class="sticky-col-2"></td>
          ${monthTotals.map(total => `<td>${total > 0 ? this.formatCurrency(total) : ''}</td>`).join('')}
          <td class="total-cell">${this.formatCurrency(grandTotal)}</td>
          ${showNichtVerteilt ? `<td class="total-cell cf-nicht-verteilt">${nichtVerteilt}</td>` : ''}
        </tr>
      `;
    }).join('');
  };

  proto.generateTooltip = function(auftraege) {
    if (auftraege.length === 0) return '';
    const items = auftraege.map(a => `${a.auftragsname}: ${this.formatCurrency(a.betrag)}`).join('\n');
    return `${auftraege.length} ${auftraege.length === 1 ? 'Auftrag' : 'Aufträge'}:\n${items}`;
  };
}
