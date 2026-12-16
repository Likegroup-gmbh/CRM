// CreatorDetailRenderers.js
// Tab-Content Renderer fuer CreatorDetail (Prototype-Mixin)

import { CreatorDetail } from './CreatorDetailCore.js';
import { KampagneUtils } from '../kampagne/KampagneUtils.js';
import { VertragUtils } from '../vertrag/VertragUtils.js';
import { renderVerknuepfungPill } from '../../core/ui/verknuepfungPill.js';
import { renderEmptyState, renderSectionHeader } from '../../core/components/EmptyState.js';
import { icon, renderPdfLinks } from '../../core/icons/IconSystem.js';
import {
  getSourcingStatus,
  getKundenFeedback,
  getSourcingStatusOption,
  getKundenFeedbackOption
} from '../creator-auswahl/sourcingStatusOptions.js';

const PLUS_ICON_SVG = `${icon('plus-lg')}`;

CreatorDetail.prototype.renderFirmenContent = function() {
    const safe = (str) => window.validatorSystem?.sanitizeHtml?.(str || '-') ?? (str || '-');
    const items = this.firmen || [];

    const anlegenBtn = this.readOnly ? '' : `
      <button class="mdc-btn mdc-btn--sm" id="btn-firma-anlegen">
        ${PLUS_ICON_SVG}
        Firma anlegen
      </button>
    `;

    if (!items.length) {
      return renderEmptyState({
        icon: 'building',
        title: 'Keine Firma zugeordnet',
        text: 'Diesem Creator ist noch keine Firma zugeordnet.',
        actionsHtml: anlegenBtn
      });
    }

    const rows = items.map(f => `
      <tr>
        <td>${safe(f.firmenname || '—')}</td>
        <td>${safe(f.strasse || '-')}</td>
        <td>${safe(f.hausnummer || '-')}</td>
        <td>${safe(f.plz || '-')}</td>
        <td>${safe(f.stadt || '-')}</td>
        <td>${safe(f.land || '-')}</td>
        ${this.readOnly ? '' : `<td>
          <button class="icon-btn" title="Zuordnung entfernen" data-remove-firma="${f.id}">
            ${icon('x-mark', { className: 'icon-16' })}
          </button>
        </td>`}
      </tr>
    `).join('');

    return `
      ${renderSectionHeader({ title: 'Firmen', actionsHtml: anlegenBtn })}
      <div class="data-table-container">
        <table class="data-table">
          <thead>
            <tr>
              <th>Firmenname</th>
              <th>Straße</th>
              <th>Hausnummer</th>
              <th>PLZ</th>
              <th>Stadt</th>
              <th>Land</th>
              ${this.readOnly ? '' : '<th></th>'}
            </tr>
          </thead>
          <tbody>${rows}</tbody>
        </table>
      </div>
    `;
};

CreatorDetail.prototype.renderTagList = function(items) {
    if (!items || items.length === 0) return '-';
    if (Array.isArray(items)) {
      const inner = items.map(it => {
        const label = typeof it === 'object' ? (it.name || it.label || it) : it;
        return `<span class="tag">${String(label).trim()}</span>`;
      }).join('');
      return `<div class="tags">${inner}</div>`;
    }
    if (typeof items === 'object') {
      const label = items.name || items.label;
      return label ? `<div class="tags"><span class="tag">${label}</span></div>` : '-';
    }
    return `<div class="tags"><span class="tag">${String(items)}</span></div>`;
};

CreatorDetail.prototype.renderListenContent = function() {
    const safe = (str) => window.validatorSystem?.sanitizeHtml?.(str || '') ?? '';
    if (this.lists.length === 0) {
      return renderEmptyState({
        icon: 'list',
        title: 'Keine Masterlisten',
        text: 'Dieser Creator steht noch auf keiner Masterliste.'
      });
    }

    const listsHtml = this.lists.map(list => `
      <div class="list-card">
        <div class="list-header">
          <h4><a href="#" class="table-link" data-table="creator-lists" data-id="${safe(list.list?.id)}">${safe(list.list?.name || 'Masterliste')}</a></h4>
          <span class="list-date">Hinzugefügt: ${this.formatDate(list.added_at)}</span>
        </div>
        <div class="list-details">
          <small>Liste erstellt: ${this.formatDate(list.list?.created_at)}</small>
        </div>
      </div>
    `).join('');

    return `
      ${renderSectionHeader({ title: 'Masterlisten' })}
      <div class="lists-container">${listsHtml}</div>
    `;
};

const renderKooperationLink = (k) => `
  <a href="/kooperation/${k.id}" class="table-link" onclick="event.preventDefault(); window.navigateTo('/kooperation/${k.id}')">
    ${window.validatorSystem.sanitizeHtml(k.name || 'Kooperation')}
  </a>`;

const renderKampagnePill = (kampagne) => kampagne?.id ? renderVerknuepfungPill({
  kind: 'kampagne',
  labelHtml: window.validatorSystem.sanitizeHtml(KampagneUtils.getDisplayName(kampagne)),
  href: `/kampagne/${kampagne.id}`,
  attrs: `onclick="event.preventDefault(); window.navigateTo('/kampagne/${kampagne.id}')"`
}) : '-';

CreatorDetail.prototype.renderKooperationenContent = function() {
    if (this.kooperationen.length === 0) {
      return renderEmptyState({
        icon: 'handshake',
        title: 'Keine Kooperationen vorhanden',
        text: 'Für diesen Creator wurden noch keine Kooperationen erstellt.'
      });
    }

    const rows = this.kooperationen.map(k => `
      <tr>
        <td>${renderKooperationLink(k)}</td>
        <td>${renderKampagnePill(k.kampagne)}</td>
        <td><span class="status-badge status-${(k.status || 'unknown').toLowerCase().replace(/\s+/g, '-')}">${k.status || '-'}</span></td>
        <td>${k.videoanzahl || 0}</td>
        <td>${k.einkaufspreis_gesamt ? this.formatCurrency(k.einkaufspreis_gesamt) : '-'}</td>
        <td>${this.formatDate(k.created_at)}</td>
      </tr>
    `).join('');

    return `
      ${renderSectionHeader({ title: 'Kooperationen' })}
      <div class="data-table-container">
        <table class="data-table">
          <thead>
            <tr>
              <th>Name</th>
              <th>Kampagne</th>
              <th>Status</th>
              <th>Videos</th>
              <th>Gesamtkosten</th>
              <th>Erstellt</th>
            </tr>
          </thead>
          <tbody>${rows}</tbody>
        </table>
      </div>
    `;
};

CreatorDetail.prototype.renderRechnungenContent = function() {
    if (!this.rechnungen || this.rechnungen.length === 0) {
      return renderEmptyState({
        icon: 'invoice',
        title: 'Keine Rechnungen vorhanden',
        text: 'Für diesen Creator wurden noch keine Rechnungen erfasst.'
      });
    }

    const koopNachId = new Map((this.kooperationen || []).map(k => [k.id, k]));

    const rows = this.rechnungen.map(r => {
      const koop = koopNachId.get(r.kooperation_id);
      return `
      <tr>
        <td><a href="/rechnung/${r.id}" class="table-link" onclick="event.preventDefault(); window.navigateTo('/rechnung/${r.id}')">${window.validatorSystem.sanitizeHtml(r.rechnung_nr || '—')}</a></td>
        <td>${koop ? renderKooperationLink(koop) : '-'}</td>
        <td>${renderKampagnePill(koop?.kampagne)}</td>
        <td>${r.status || '-'}</td>
        <td>${this.formatCurrency(r.nettobetrag)}</td>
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
              <th>Kooperation</th>
              <th>Kampagne</th>
              <th>Status</th>
              <th>Netto</th>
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

CreatorDetail.prototype.renderVertraegeContent = function() {
    if (!this.vertraege || this.vertraege.length === 0) {
      return renderEmptyState({
        icon: 'document',
        title: 'Keine Verträge vorhanden',
        text: 'Für diesen Creator wurden noch keine Verträge erfasst.'
      });
    }

    const getStatusLabel = (isDraft) => isDraft ? 'Entwurf' : 'Final';
    const getStatusClass = (isDraft) => isDraft ? 'draft' : 'aktiv';

    const sanitize = (s) => window.validatorSystem.sanitizeHtml(s);
    const rows = this.vertraege.map(v => {
      const unternehmenName = v.kunde?.firmenname || '-';

      return `
        <tr>
          <td>${VertragUtils.renderVertragNameHtml(v, sanitize)}</td>
          <td>${sanitize(v.typ || '-')}</td>
          <td><span class="status-badge status-${getStatusClass(v.is_draft)}">${getStatusLabel(v.is_draft)}</span></td>
          <td>${VertragUtils.renderVertragContextHtml(v, sanitize)}</td>
          <td>${v.kunde ? `<a href="/unternehmen/${v.kunde.id}" class="table-link" data-table="unternehmen" data-id="${v.kunde.id}">${sanitize(unternehmenName)}</a>` : '-'}</td>
          <td>${renderPdfLinks(null, v.datei_url)}</td>
          <td>${this.formatDate(v.created_at)}</td>
        </tr>
      `;
    }).join('');

    return `
      ${renderSectionHeader({ title: 'Verträge' })}
      <div class="data-table-container">
        <table class="data-table vertraege-detail-table">
          <thead>
            <tr>
              <th>Name</th>
              <th>Typ</th>
              <th>Status</th>
              <th>Kontext</th>
              <th>Unternehmen</th>
              <th>Datei</th>
              <th>Erstellt am</th>
            </tr>
          </thead>
          <tbody>${rows}</tbody>
        </table>
      </div>
    `;
};

CreatorDetail.prototype.renderUnternehmenContent = function() {
    const items = this.unternehmen || [];
    if (!items.length) {
      return renderEmptyState({
        icon: 'building',
        title: 'Keine Unternehmen vorhanden',
        text: 'Dieser Creator ist noch mit keinem Unternehmen verknüpft.'
      });
    }
    const rows = items.map(u => `
      <tr>
        <td><a href="/unternehmen/${u.id}" class="table-link" data-table="unternehmen" data-id="${u.id}">${window.validatorSystem.sanitizeHtml(u.firmenname || '—')}</a></td>
      </tr>`).join('');
    return `
      ${renderSectionHeader({ title: 'Unternehmen' })}
      <div class="data-table-container">
        <table class="data-table">
          <thead>
            <tr>
              <th>Unternehmen</th>
            </tr>
          </thead>
          <tbody>${rows}</tbody>
        </table>
      </div>`;
};

CreatorDetail.prototype.formatNumber = function(num) {
    if (num >= 1000000) {
      return (num / 1000000).toFixed(1) + 'M';
    } else if (num >= 1000) {
      return (num / 1000).toFixed(1) + 'K';
    }
    return num.toString();
};

CreatorDetail.prototype.formatAgeRange = function(min, max, legacy) {
    if (!min && !max && legacy) {
      return `${legacy} Jahre`;
    }
    if (!min && !max) return '-';
    if (min && max && min !== max) {
      return `${min}-${max} Jahre`;
    }
    return `${min || max} Jahre`;
};

CreatorDetail.prototype.renderManagementContent = function() {
    const items = this.managements || [];

    const actionButtons = this.readOnly ? '' : `
      <button class="mdc-btn mdc-btn--sm" id="btn-management-zuordnen">
        ${PLUS_ICON_SVG}
        Management zuordnen
      </button>
      <button type="button" class="mdc-btn mdc-btn--secondary mdc-btn--sm" id="btn-management-anlegen">
        Neues Management anlegen
      </button>
    `;

    if (!items.length) {
      return renderEmptyState({
        icon: 'management',
        title: 'Kein Management zugeordnet',
        text: 'Diesem Creator ist noch kein Management zugeordnet.',
        actionsHtml: actionButtons
      });
    }

    const rows = items.map(m => {
      const adresse = [m.strasse, m.hausnummer].filter(Boolean).join(' ');
      const ort = [m.plz, m.stadt].filter(Boolean).join(' ');
      return `
        <tr>
          <td>
            <a href="/management/${m.id}" class="table-link" onclick="event.preventDefault(); window.navigateTo('/management/${m.id}')">
              ${window.validatorSystem.sanitizeHtml(m.firmenname || '—')}
            </a>
          </td>
          <td>${window.validatorSystem.sanitizeHtml(adresse || '-')}</td>
          <td>${window.validatorSystem.sanitizeHtml(ort || '-')}</td>
          <td>${window.validatorSystem.sanitizeHtml(m.land || '-')}</td>
          <td>${m.email ? `<a href="mailto:${window.validatorSystem.sanitizeHtml(m.email)}">${window.validatorSystem.sanitizeHtml(m.email)}</a>` : '-'}</td>
          <td>${window.validatorSystem.sanitizeHtml(m.telefonnummer || '-')}</td>
          ${this.readOnly ? '' : `<td>
            <button class="icon-btn" title="Zuordnung entfernen" data-remove-management="${m.id}">
              ${icon('x-mark', { className: 'icon-16' })}
            </button>
          </td>`}
        </tr>
      `;
    }).join('');

    return `
      ${renderSectionHeader({ title: 'Management', actionsHtml: actionButtons })}
      <div class="data-table-container">
        <table class="data-table">
          <thead>
            <tr>
              <th>Name</th>
              <th>Straße</th>
              <th>Ort</th>
              <th>Land</th>
              <th>E-Mail</th>
              <th>Telefon</th>
              ${this.readOnly ? '' : '<th></th>'}
            </tr>
          </thead>
          <tbody>${rows}</tbody>
        </table>
      </div>
    `;
};
