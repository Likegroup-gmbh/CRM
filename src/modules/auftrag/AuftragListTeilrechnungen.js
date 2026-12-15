// AuftragListTeilrechnungen.js
// Aufklappbare Teilrechnungen in der Auftragsliste (Prototype-Mixin): Zelle
// mit Stand, Unterkopf und eine Zeile je Teilrechnung mit Rechnungsnummer.
// Muster wie die Marken unter Unternehmen (UnternehmenListRows.js).

import { AuftragList } from './AuftragListCore.js';
import { icon } from '../../core/icons/IconSystem.js';
import { escapeHtml } from '../../core/format.js';
import { defaultReNrPrefix } from './logic/PrefixedNumberSort.js';
import {
  anzeigeTeilrechnungen,
  fehlendeNummern,
  hatEchteReNr,
  mwstUndBrutto
} from './logic/teilrechnungStand.js';

const LEER = '<span class="auftrag-teilrechnung-leer">–</span>';

function expandedIds(list) {
  if (!list._expandedTeilrechnungIds) list._expandedTeilrechnungIds = new Set();
  return list._expandedTeilrechnungIds;
}

function standText(fehlt) {
  return fehlt === 1 ? '1 fehlt' : `${fehlt} fehlen`;
}

AuftragList.prototype.renderTeilrechnungenZelle = function(auftrag) {
  const trs = anzeigeTeilrechnungen(auftrag);
  const expanded = expandedIds(this).has(String(auftrag.id));
  const fehlt = fehlendeNummern(trs);
  let stand = '';
  if (!this.isKunde) {
    stand = fehlt > 0
      ? `<span class="auftrag-teilrechnungen-stand auftrag-teilrechnungen-stand--fehlt"><span class="auftrag-teilrechnungen-punkt"></span>${standText(fehlt)}</span>`
      : `<span class="auftrag-teilrechnungen-stand">${icon('check')}Alle angelegt</span>`;
  }
  return `<div class="auftrag-teilrechnungen-zelle">
    <button type="button" class="auftrag-teilrechnungen-toggle" data-id="${escapeHtml(auftrag.id)}" aria-expanded="${expanded}" aria-label="Teilrechnungen ${expanded ? 'einklappen' : 'aufklappen'}">${icon('chevron-right')}</button>
    <span class="auftrag-teilrechnungen-anzahl">${trs.length}</span>
    ${stand}
  </div>`;
};

// Zellen hinter Brutto: Rechnungskontakte, Erstellt von, Status, Aktionen
// (Kunden: nur Erstellt von, Status).
AuftragList.prototype._teilrechnungRestZellen = function() {
  return '<td></td>'.repeat(this.isKunde ? 2 : 4);
};

AuftragList.prototype.renderTeilrechnungKopf = function(auftragId) {
  const pid = escapeHtml(auftragId);
  return `
  <tr class="auftrag-teilrechnung-row auftrag-teilrechnung-kopf" data-parent-id="${pid}">
    ${this.isAdmin ? '<td class="col-checkbox"></td>' : ''}
    <td class="col-unternehmen">Teilrechnung</td>
    <td class="col-marke">Rechnungsnummer</td>
    ${this.isKunde ? '' : '<td class="col-details"></td>'}
    <td class="col-angebotsnr">RE gestellt am</td>
    ${this.isKunde ? '' : '<td class="col-auftragsbestaetigungen"></td>'}
    <td class="col-zahlungsziel">Fällig am</td>
    <td class="col-leistungszeitraum"></td>
    <td class="col-teilrechnungen">${this.isKunde ? '' : 'Stand'}</td>
    <td class="col-netto">Netto</td>
    <td class="col-ust">MwSt</td>
    <td class="col-brutto">Brutto</td>
    ${this._teilrechnungRestZellen()}
  </tr>`;
};

AuftragList.prototype.renderTeilrechnungStand = function(tr) {
  if (this.isKunde) return '';
  return hatEchteReNr(tr.re_nr)
    ? '<span class="status-badge info">Angelegt</span>'
    : '<span class="status-badge status-inactive">Keine Nummer</span>';
};

AuftragList.prototype.renderTeilrechnungNummer = function(tr) {
  const echt = hatEchteReNr(tr.re_nr);
  if (!this.isAdmin) {
    return echt ? escapeHtml(tr.re_nr) : LEER;
  }
  const display = echt ? String(tr.re_nr) : defaultReNrPrefix();
  return `<input type="text" class="grid-input auftrag-inline-re-nr-input auftrag-teilrechnung-nr${echt ? '' : ' is-leer'}"
    data-entity="${tr.entity}" data-id="${escapeHtml(tr.id)}" data-field="re_nr"
    data-previous-value="${escapeHtml(display)}"
    value="${escapeHtml(display)}"
    placeholder="Rechnungsnummer" aria-label="Rechnungsnummer">`;
};

AuftragList.prototype.renderTeilrechnungZeile = function(tr, index, total, auftragId) {
  const { netto, mwst, brutto } = mwstUndBrutto(tr);
  const datum = (value) => (value ? this.formatDate(value) : LEER);
  return `
  <tr class="auftrag-teilrechnung-row" data-parent-id="${escapeHtml(auftragId)}" data-tr-id="${escapeHtml(tr.id)}">
    ${this.isAdmin ? '<td class="col-checkbox"></td>' : ''}
    <td class="col-unternehmen">Teilrechnung ${index + 1} von ${total}</td>
    <td class="col-marke">${this.renderTeilrechnungNummer(tr)}</td>
    ${this.isKunde ? '' : '<td class="col-details"></td>'}
    <td class="col-angebotsnr">${datum(tr.rechnung_gestellt_am)}</td>
    ${this.isKunde ? '' : '<td class="col-auftragsbestaetigungen"></td>'}
    <td class="col-zahlungsziel">${datum(tr.re_faelligkeit)}</td>
    <td class="col-leistungszeitraum"></td>
    <td class="col-teilrechnungen">${this.renderTeilrechnungStand(tr)}</td>
    <td class="col-netto">${this.formatCurrency(netto)}</td>
    <td class="col-ust">${this.formatCurrency(mwst)}</td>
    <td class="col-brutto">${this.formatCurrency(brutto)}</td>
    ${this._teilrechnungRestZellen()}
  </tr>`;
};

AuftragList.prototype.renderTeilrechnungRows = function(auftrag) {
  const trs = anzeigeTeilrechnungen(auftrag);
  return this.renderTeilrechnungKopf(auftrag.id)
    + trs.map((tr, i) => this.renderTeilrechnungZeile(tr, i, trs.length, auftrag.id)).join('');
};

AuftragList.prototype.renderAuftragRowGroup = function(auftrag) {
  const row = this._renderAuftraegeRow(auftrag);
  return expandedIds(this).has(String(auftrag.id))
    ? row + this.renderTeilrechnungRows(auftrag)
    : row;
};

AuftragList.prototype._findAuftragRow = function(id) {
  return (this._auftragRows || []).find(a => String(a.id) === String(id)) || null;
};

AuftragList.prototype._setToggleState = function(toggle, expanded) {
  toggle.setAttribute('aria-expanded', String(expanded));
  toggle.setAttribute('aria-label', `Teilrechnungen ${expanded ? 'einklappen' : 'aufklappen'}`);
};

AuftragList.prototype.toggleTeilrechnungen = function(toggle) {
  const id = toggle?.dataset?.id;
  const parentTr = toggle?.closest('tr');
  const auftrag = this._findAuftragRow(id);
  if (!id || !parentTr || !auftrag) return;

  const ids = expandedIds(this);
  if (ids.has(id)) {
    ids.delete(id);
    [...parentTr.parentElement.querySelectorAll('tr.auftrag-teilrechnung-row')]
      .filter(row => row.dataset.parentId === id)
      .forEach(row => row.remove());
    this._setToggleState(toggle, false);
    return;
  }

  ids.add(id);
  parentTr.insertAdjacentHTML('afterend', this.renderTeilrechnungRows(auftrag));
  this._setToggleState(toggle, true);
};

// Gespeicherte Rechnungsnummer in Cache, Stand-Tag und Zelle der Hauptzeile
// uebernehmen, ohne die Seite neu zu laden.
AuftragList.prototype.onInlineReNrUpdated = function(detail) {
  if (!detail || detail.field !== 're_nr') return;
  const { entity, id, value } = detail;

  let auftrag = null;
  let ziel = null;
  if (entity === 'auftrag_teilrechnung') {
    auftrag = (this._auftragRows || []).find(a => (a.teilrechnungen || []).some(tr => String(tr.id) === String(id)));
    ziel = auftrag?.teilrechnungen.find(tr => String(tr.id) === String(id));
  } else {
    auftrag = this._findAuftragRow(id);
    ziel = auftrag;
  }
  if (!auftrag || !ziel) return;
  ziel.re_nr = value;

  const tbody = document.getElementById('auftraege-table-body');
  if (!tbody) return;

  const subRow = [...tbody.querySelectorAll('tr.auftrag-teilrechnung-row[data-tr-id]')]
    .find(row => row.dataset.trId === String(id) && row.dataset.parentId === String(auftrag.id));
  if (subRow) {
    const standCell = subRow.querySelector('.col-teilrechnungen');
    if (standCell) standCell.innerHTML = this.renderTeilrechnungStand(ziel);
    subRow.querySelector('.auftrag-teilrechnung-nr')?.classList.toggle('is-leer', !hatEchteReNr(value));
  }

  const mainCell = [...tbody.querySelectorAll('tr[data-id]:not(.auftrag-teilrechnung-row)')]
    .find(row => row.dataset.id === String(auftrag.id))
    ?.querySelector('td.col-teilrechnungen');
  if (mainCell) mainCell.innerHTML = this.renderTeilrechnungenZelle(auftrag);
};

// Enter speichert (Blur loest change aus) und springt ins naechste leere
// Nummernfeld derselben Gruppe.
AuftragList.prototype._onTeilrechnungKeydown = function(e) {
  if (e.key !== 'Enter' || !e.target.classList?.contains('auftrag-teilrechnung-nr')) return;
  e.preventDefault();
  const input = e.target;
  const parentId = input.closest('tr')?.dataset.parentId;
  const tbody = input.closest('tbody');
  const felder = tbody
    ? [...tbody.querySelectorAll('tr.auftrag-teilrechnung-row .auftrag-teilrechnung-nr')]
      .filter(el => el.closest('tr').dataset.parentId === parentId)
    : [];
  const naechstes = felder.slice(felder.indexOf(input) + 1).find(el => !hatEchteReNr(el.value));
  if (naechstes) {
    naechstes.focus();
  } else {
    input.blur();
  }
};

AuftragList.prototype.bindTeilrechnungEvents = function() {
  this.unbindTeilrechnungEvents();
  const onClick = (e) => {
    const toggle = e.target.closest?.('.auftrag-teilrechnungen-toggle');
    if (!toggle) return;
    e.preventDefault();
    e.stopPropagation();
    this.toggleTeilrechnungen(toggle);
  };
  const onKeydown = (e) => this._onTeilrechnungKeydown(e);
  document.addEventListener('click', onClick);
  document.addEventListener('keydown', onKeydown);
  this._teilrechnungEventsCleanup = () => {
    document.removeEventListener('click', onClick);
    document.removeEventListener('keydown', onKeydown);
  };
};

AuftragList.prototype.unbindTeilrechnungEvents = function() {
  this._teilrechnungEventsCleanup?.();
  this._teilrechnungEventsCleanup = null;
};
