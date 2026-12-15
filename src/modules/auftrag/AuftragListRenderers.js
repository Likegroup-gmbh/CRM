// AuftragListRenderers.js
// Tabellen-Rendering Methoden fuer AuftragList (Prototype-Mixin)

import { AuftragList } from './AuftragListCore.js';
import { avatarBubbles } from '../../core/components/AvatarBubbles.js';
import { actionBuilder } from '../../core/actions/ActionBuilder.js';
import { TableAnimationHelper } from '../../core/TableAnimationHelper.js';
import { renderAuftragAmpel } from './logic/AuftragStatusUtils.js';
import { getPaymentRowStatusClass, isInvoiceRowPaid } from './logic/PaymentRowStatus.js';
import { resolveEmptyState } from '../../core/components/EmptyState.js';
import { renderVerknuepfungPill } from '../../core/ui/verknuepfungPill.js';
import { verteilungsStand } from '../../core/budget/teilrechnungVerteilung.js';
import { formatEuro } from '../../core/format.js';

// Admins sehen unter dem Netto, wie viel davon nicht auf Teilrechnungen verteilt ist.
AuftragList.prototype.renderNettoZelle = function(auftrag) {
  const netto = this.formatCurrency(auftrag.nettobetrag);
  const trs = auftrag.teilrechnungen || [];
  if (!this.isAdmin || trs.length === 0) return netto;

  const stand = verteilungsStand(auftrag.nettobetrag, trs);
  if (stand.ueberschuss > 0) {
    return `${netto}<div class="auftrag-netto-verteilung auftrag-netto-verteilung--warnung">${formatEuro(stand.ueberschuss)} über Netto</div>`;
  }
  if (stand.offen > 0) {
    return `${netto}<div class="auftrag-netto-verteilung">${formatEuro(stand.offen)} nicht verteilt</div>`;
  }
  return netto;
};

AuftragList.prototype.renderCreatedBy = function(user) {
  if (!user || !user.name) return '-';
  const items = [{
    name: user.name,
    type: 'person',
    id: user.id,
    entityType: 'mitarbeiter',
    profile_image_url: user.profile_image_url,
    thumb_url: user.profile_image_thumb_url || null
  }];
  return avatarBubbles.renderBubbles(items);
};

AuftragList.prototype.getListColumnCount = function(mode) {
  const m = mode || this.activeTab || 'auftraege';
  if (m === 'contracts') {
    if (this.isKunde) return 16;
    return (this.isAdmin ? 1 : 0) + 19;
  }
  if (this.isKunde) return 11;
  return (this.isAdmin ? 1 : 0) + 15;
};

AuftragList.prototype.renderAuftragsdetailsLink = function(auftrag) {
  if (auftrag.auftragsdetails_id) {
    const name = window.validatorSystem.sanitizeHtml(auftrag.auftragsname || 'Unbekannter Auftrag');
    return renderVerknuepfungPill({
      kind: 'auftragsdetails',
      labelHtml: name,
      attrs: `onclick="event.preventDefault(); window.navigateTo('/auftragsdetails/${auftrag.auftragsdetails_id}')"`,
      className: 'details-link'
    });
  }
  if (auftrag.auftragtype === 'Contracting') {
    return '<span class="tag tag--contracting">Contracting</span>';
  }
  return '-';
};

AuftragList.prototype.renderContractDetailsLink = function(auftrag) {
  const name = window.validatorSystem.sanitizeHtml(auftrag.auftragsname || auftrag.titel || 'Contract');
  return renderVerknuepfungPill({
    kind: 'contract',
    labelHtml: name,
    attrs: `onclick="event.preventDefault(); window.navigateTo('/contracts/${auftrag.id}')"`,
    className: 'details-link'
  });
};

AuftragList.prototype._renderLegacyListHead = function() {
  return `
    ${this.isAdmin ? `<th class="col-checkbox"><input type="checkbox" id="select-all-auftraege"></th>` : ''}
    <th class="col-unternehmen">Unternehmen</th>
    <th class="col-marke">Marke</th>
    ${!this.isKunde ? '<th class="col-details">Details</th>' : ''}
    <th class="col-angebotsnr">Angebotsnummer</th>
    <th class="col-rechnungsnr">Rechnungsnummer</th>
    <th class="col-externe-po">Externe PO</th>
    <th class="col-rechnung-gestellt">Rechnungsdatum</th>
    <th class="col-zahlungsziel">Zahlungsziel</th>
    <th class="col-re-faelligkeit">Rechnungsfälligkeit</th>
    <th class="col-netto">Betrag netto</th>
    <th class="col-ust">Umsatzsteuer</th>
    <th class="col-brutto">Betrag brutto</th>
    <th class="col-re-gestellt table-cell-center">Rechnung gestellt</th>
    <th class="col-ueberwiesen-bool table-cell-center">Überwiesen</th>
    <th class="col-ueberwiesen">Bezahlt am</th>
    ${!this.isKunde ? '<th class="col-ansprechpartner">Ansprechpartner</th>' : ''}
    <th class="col-erstellt-von">Erstellt von</th>
    <th class="col-status">Status</th>
    ${!this.isKunde ? '<th class="col-actions">Aktionen</th>' : ''}
  `;
};

AuftragList.prototype._renderAuftraegeListHead = function() {
  return `
    ${this.isAdmin ? `<th class="col-checkbox"><input type="checkbox" id="select-all-auftraege"></th>` : ''}
    <th class="col-unternehmen">Unternehmen</th>
    <th class="col-marke">Marke</th>
    ${!this.isKunde ? '<th class="col-details">Details</th>' : ''}
    <th class="col-angebotsnr">Angebotsnummer</th>
    ${!this.isKunde ? '<th class="col-auftragsbestaetigungen">Auftragsbestätigungen</th>' : ''}
    <th class="col-zahlungsziel">Zahlungsziel</th>
    <th class="col-leistungszeitraum">Leistungszeitraum</th>
    <th class="col-teilrechnungen">Teilrechnungen</th>
    <th class="col-netto">Betrag netto</th>
    <th class="col-ust">Mehrwertsteuer</th>
    <th class="col-brutto">Betrag brutto</th>
    ${!this.isKunde ? '<th class="col-rechnungskontakte">Rechnungskontakte</th>' : ''}
    <th class="col-erstellt-von">Erstellt von</th>
    <th class="col-status">Status</th>
    ${!this.isKunde ? '<th class="col-actions">Aktionen</th>' : ''}
  `;
};

AuftragList.prototype.renderListHead = function(mode = 'auftraege') {
  return mode === 'contracts'
    ? this._renderLegacyListHead()
    : this._renderAuftraegeListHead();
};

AuftragList.prototype.syncListHead = function(mode = 'auftraege') {
  const theadRow = document.querySelector(
    '#auftrag-table-container .data-table[data-mode-specific-head] thead tr'
  );
  if (!theadRow) return;
  theadRow.innerHTML = this.renderListHead(mode);
};

AuftragList.prototype.renderListView = function(mode = 'auftraege') {
  const isContracts = mode === 'contracts';
  const loadingText = isContracts ? 'Lade Contracts...' : 'Lade Aufträge...';
  const tableClass = isContracts ? 'auftrag-table auftrag-table--liste contracts-table' : 'auftrag-table auftrag-table--liste';
  const headContent = this.renderListHead(mode);

  return `
    <div class="table-container" id="auftrag-table-container">
        <table class="data-table ${tableClass}" data-mode-specific-head>
          <thead>
            <tr>${headContent}</tr>
          </thead>
          <tbody id="auftraege-table-body">
            <tr>
              <td colspan="${this.getListColumnCount(mode)}" class="loading">${loadingText}</td>
            </tr>
          </tbody>
        </table>
    </div>

    <div class="pagination-container" id="pagination-auftrag"></div>
  `;
};

AuftragList.prototype._renderLegacyRow = function(auftrag, actionEntity) {
  const detailsLink = actionEntity === 'contract'
    ? this.renderContractDetailsLink(auftrag)
    : this.renderAuftragsdetailsLink(auftrag);
  // Zahlungsstand sitzt an der Teilrechnung, sobald welche existieren.
  const trs = auftrag.teilrechnungen || [];
  const hatTeilrechnungen = trs.length > 0;
  const paidRow = hatTeilrechnungen
    ? trs.find(tr => !isInvoiceRowPaid(tr)) || trs[trs.length - 1]
    : auftrag;
  const bezahltAm = hatTeilrechnungen
    ? (trs.every(tr => isInvoiceRowPaid(tr))
        ? trs.map(tr => tr.ueberwiesen_am).filter(Boolean).sort().slice(-1)[0]
        : null)
    : auftrag.ueberwiesen_am;
  const paymentStatusClass = hatTeilrechnungen
    ? getPaymentRowStatusClass({
        ueberwiesen: Boolean(bezahltAm),
        ueberwiesen_am: bezahltAm,
        rechnung_gestellt: auftrag.rechnung_gestellt,
        rechnung_gestellt_am: auftrag.rechnung_gestellt_am,
        re_faelligkeit: auftrag.re_faelligkeit
      })
    : getPaymentRowStatusClass(auftrag);
  return `
  <tr data-id="${auftrag.id}" data-tr-id="${paidRow.id}" class="${paymentStatusClass}" data-rechnung-gestellt="${Boolean(auftrag.rechnung_gestellt_am)}" data-ueberwiesen="${Boolean(bezahltAm)}" data-re-faelligkeit="${auftrag.re_faelligkeit || ''}">
    ${this.isAdmin ? `<td class="col-checkbox"><input type="checkbox" class="auftrag-check" data-id="${auftrag.id}"></td>` : ''}
    <td class="col-unternehmen">${this.formatUnternehmenTag(auftrag.unternehmen)}</td>
    <td class="col-marke">${this.formatMarkeTag(auftrag.marke)}</td>
    ${!this.isKunde ? `<td class="col-details">${detailsLink}</td>` : ''}
    <td class="col-angebotsnr">${window.validatorSystem.sanitizeHtml(auftrag.angebotsnummer || '-')}</td>
    <td class="col-rechnungsnr">${window.validatorSystem.sanitizeHtml(auftrag.re_nr || '-')}</td>
    <td class="col-externe-po">${window.validatorSystem.sanitizeHtml(auftrag.externe_po || '-')}</td>
    <td class="col-rechnung-gestellt">${this.formatDate(auftrag.rechnung_gestellt_am)}</td>
    <td class="col-zahlungsziel">${this.formatZahlungsziel(auftrag.zahlungsziel_tage)}</td>
    <td class="col-re-faelligkeit">${this.formatDate(auftrag.re_faelligkeit)}</td>
    <td class="col-netto">${this.renderNettoZelle(auftrag)}</td>
    <td class="col-ust">${this.formatCurrency(auftrag.ust_betrag)}</td>
    <td class="col-brutto">${this.formatCurrency(auftrag.bruttobetrag)}</td>
    <td class="col-re-gestellt table-cell-center">${this.renderBillingDateCell(auftrag, 'rechnung_gestellt', 'rechnung_gestellt_am')}</td>
    <td class="col-ueberwiesen-bool table-cell-center">${this.renderBillingDateCell(paidRow, 'ueberwiesen', 'ueberwiesen_am')}</td>
    <td class="col-ueberwiesen">${this.formatDate(bezahltAm)}</td>
    ${!this.isKunde ? `<td class="col-ansprechpartner">${this.formatAnsprechpartner(auftrag.ansprechpartner)}</td>` : ''}
    <td class="col-erstellt-von">${this.renderCreatedBy(auftrag.created_by)}</td>
    <td class="col-status">${renderAuftragAmpel(auftrag.status)}</td>
    ${!this.isKunde ? `<td class="col-actions">${actionBuilder.create(actionEntity, auftrag.id, window.currentUser, {
      statusOptions: this.statusOptions,
      currentStatus: { id: auftrag.status || 'Beauftragt', name: auftrag.status || 'Beauftragt' }
    })}</td>` : ''}
  </tr>`;
};

AuftragList.prototype._renderAuftraegeRow = function(auftrag) {
  const detailsLink = this.renderAuftragsdetailsLink(auftrag);
  // Zahlungsstand sitzt an der Teilrechnung, sobald welche existieren.
  const trs = auftrag.teilrechnungen || [];
  const hatTeilrechnungen = trs.length > 0;
  const bezahltAm = hatTeilrechnungen
    ? (trs.every(tr => isInvoiceRowPaid(tr))
        ? trs.map(tr => tr.ueberwiesen_am).filter(Boolean).sort().slice(-1)[0]
        : null)
    : auftrag.ueberwiesen_am;
  const paidRow = hatTeilrechnungen
    ? trs.find(tr => !isInvoiceRowPaid(tr)) || trs[trs.length - 1]
    : auftrag;
  const paymentStatusClass = hatTeilrechnungen
    ? getPaymentRowStatusClass({
        ueberwiesen: Boolean(bezahltAm),
        ueberwiesen_am: bezahltAm,
        rechnung_gestellt: auftrag.rechnung_gestellt,
        rechnung_gestellt_am: auftrag.rechnung_gestellt_am,
        re_faelligkeit: auftrag.re_faelligkeit
      })
    : getPaymentRowStatusClass(auftrag);
  return `
  <tr data-id="${auftrag.id}" data-tr-id="${paidRow.id}" class="${paymentStatusClass}" data-rechnung-gestellt="${Boolean(auftrag.rechnung_gestellt_am)}" data-ueberwiesen="${Boolean(bezahltAm)}" data-re-faelligkeit="${auftrag.re_faelligkeit || ''}">
    ${this.isAdmin ? `<td class="col-checkbox"><input type="checkbox" class="auftrag-check" data-id="${auftrag.id}"></td>` : ''}
    <td class="col-unternehmen">${this.formatUnternehmenTag(auftrag.unternehmen)}</td>
    <td class="col-marke">${this.formatMarkeTag(auftrag.marke)}</td>
    ${!this.isKunde ? `<td class="col-details">${detailsLink}</td>` : ''}
    <td class="col-angebotsnr">${window.validatorSystem.sanitizeHtml(auftrag.angebotsnummer || '-')}</td>
    ${!this.isKunde ? `<td class="col-auftragsbestaetigungen">${this.renderAuftragsbestaetigungenZelle(auftrag)}</td>` : ''}
    <td class="col-zahlungsziel">${this.formatZahlungsziel(auftrag.zahlungsziel_tage)}</td>
    <td class="col-leistungszeitraum">${this.formatLeistungszeitraum(auftrag.start, auftrag.ende)}</td>
    <td class="col-teilrechnungen">${this.renderTeilrechnungenZelle(auftrag)}</td>
    <td class="col-netto">${this.renderNettoZelle(auftrag)}</td>
    <td class="col-ust">${this.formatCurrency(auftrag.ust_betrag)}</td>
    <td class="col-brutto">${this.formatCurrency(auftrag.bruttobetrag)}</td>
    ${!this.isKunde ? `<td class="col-rechnungskontakte">${this.formatRechnungskontakte(auftrag._rechnungskontakte)}</td>` : ''}
    <td class="col-erstellt-von">${this.renderCreatedBy(auftrag.created_by)}</td>
    <td class="col-status">${renderAuftragAmpel(auftrag.status)}</td>
    ${!this.isKunde ? `<td class="col-actions">${actionBuilder.create('auftrag', auftrag.id, window.currentUser, {
      statusOptions: this.statusOptions,
      currentStatus: { id: auftrag.status || 'Beauftragt', name: auftrag.status || 'Beauftragt' }
    })}</td>` : ''}
  </tr>`;
};

AuftragList.prototype.updateTable = async function(auftraege, mode = 'auftraege') {
  if (mode !== this.activeTab) return;

  const tbody = document.getElementById('auftraege-table-body');
  if (!tbody) return;

  const isContracts = mode === 'contracts';
  const emptyTitle = isContracts ? 'Keine Contracts vorhanden' : 'Keine Aufträge vorhanden';
  const emptySubtitle = isContracts
    ? 'Es wurden noch keine Contracts erstellt.'
    : 'Es wurden noch keine Aufträge erstellt.';
  const actionEntity = isContracts ? 'contract' : 'auftrag';
  if (!isContracts) this._auftragRows = auftraege || [];

  await TableAnimationHelper.animatedUpdate(tbody, () => {
    if (!auftraege || auftraege.length === 0) {
      const html = resolveEmptyState({
        hasActiveFilters: this.hasActiveFilters?.() || false,
        states: {
          default: {
            icon: isContracts ? 'file-text' : 'clipboard',
            title: emptyTitle,
            text: emptySubtitle,
            actionsHtml: (!isContracts && window.canCreateProject?.())
              ? '<button id="btn-auftrag-new" class="mdc-btn">Neuen Auftrag anlegen</button>'
              : ''
          }
        }
      }, 'default');
      tbody.innerHTML = `<tr><td colspan="${this.getListColumnCount(mode)}" class="empty-state-cell">${html}</td></tr>`;
      return;
    }

    tbody.innerHTML = auftraege.map(auftrag =>
      isContracts
        ? this._renderLegacyRow(auftrag, actionEntity)
        : this.renderAuftragRowGroup(auftrag)
    ).join('');
  });
};
