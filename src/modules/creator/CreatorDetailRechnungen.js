// CreatorDetailRechnungen.js
// Rechnungen-Tab der Creator-Akte (Prototype-Mixin)

import { CreatorDetail } from './CreatorDetailCore.js';
import { KampagneUtils } from '../kampagne/KampagneUtils.js';
import { renderVerknuepfungPill } from '../../core/ui/verknuepfungPill.js';
import { renderEmptyState, renderSectionHeader } from '../../core/components/EmptyState.js';
import { renderPdfLinks } from '../../core/icons/IconSystem.js';

CreatorDetail.prototype.renderRechnungenContent = function() {
    if (!this.rechnungen || this.rechnungen.length === 0) {
      return renderEmptyState({
        sectionTitle: 'Rechnungen',
        icon: 'invoice',
        title: 'Keine Rechnungen vorhanden',
        text: 'Für diesen Creator wurden noch keine Rechnungen erfasst.'
      });
    }

    const koopById = new Map((this.kooperationen || []).map(k => [k.id, k]));
    const rows = this.rechnungen.map(r => {
      const koop = koopById.get(r.kooperation_id);
      const kampagne = koop?.kampagne;
      const produktion = koop?.produktion;
      const kampagneZelle = kampagne?.id ? renderVerknuepfungPill({
        kind: 'kampagne',
        labelHtml: window.validatorSystem.sanitizeHtml(KampagneUtils.getDisplayName(kampagne)),
        href: `/kampagne/${kampagne.id}`,
        attrs: `onclick="event.preventDefault(); window.navigateTo('/kampagne/${kampagne.id}')"`
      }) : '-';
      const produktionZelle = produktion?.id ? renderVerknuepfungPill({
        kind: 'produktion',
        labelHtml: window.validatorSystem.sanitizeHtml(produktion.name || 'Produktion'),
        href: `/produktion/${produktion.id}`,
        attrs: `onclick="event.preventDefault(); window.navigateTo('/produktion/${produktion.id}')"`
      }) : '-';
      const kooperationZelle = koop?.id ? renderVerknuepfungPill({
        kind: 'kooperation',
        labelHtml: window.validatorSystem.sanitizeHtml(koop.name || 'Kooperation'),
        href: `/kooperation/${koop.id}`,
        attrs: `onclick="event.preventDefault(); window.navigateTo('/kooperation/${koop.id}')"`
      }) : '-';
      return `
      <tr>
        <td><a href="/rechnung/${r.id}" class="table-link" onclick="event.preventDefault(); window.navigateTo('/rechnung/${r.id}')">${window.validatorSystem.sanitizeHtml(r.rechnung_nr || '—')}</a></td>
        <td>${kampagneZelle}</td>
        <td>${produktionZelle}</td>
        <td>${kooperationZelle}</td>
        <td>${r.status || '-'}</td>
        <td>${this.formatCurrency(r.netto_gesamt)}</td>
        <td>${this.formatCurrency(r.bruttobetrag)}</td>
        <td>${this.formatDate(r.gestellt_am)}</td>
        <td>${this.formatDate(r.bezahlt_am)}</td>
        <td>${renderPdfLinks(r.rechnung_pdfs, r.pdf_url)}</td>
      </tr>
    `;
    }).join('');

    return `
      ${renderSectionHeader({ title: 'Rechnungen' })}
      <div class="data-table-container">
        <table class="data-table">
          <thead>
            <tr>
              <th>Rechnungs-Nr</th>
              <th>Kampagne</th>
              <th>Produktion</th>
              <th>Kooperation</th>
              <th>Status</th>
              <th>Netto gesamt</th>
              <th>Brutto</th>
              <th>Gestellt</th>
              <th>Bezahlt</th>
              <th>Beleg</th>
            </tr>
          </thead>
          <tbody>${rows}</tbody>
        </table>
      </div>
    `;
};
