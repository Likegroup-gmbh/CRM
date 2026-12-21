// rechnungenTabelle.js
// Tabelle des Tabs „Rechnungen“: Spalten wie die Rechnungsliste ohne Auftrag und Unternehmen
// (die Produktion legt beides fest), Summenzeile, Zeilenmarker, Status-Tabs unten,
// Suche und Filterspalte (Creator, Land, Skonto). Nur Markup und reine Helfer.

import { actionBuilder } from '../../core/actions/ActionBuilder.js';
import { renderTabButton } from '../../core/TabUtils.js';
import { optionsFromRows } from '../../core/filterColumn/filterRows.js';
import { escapeHtml as esc } from '../../core/format.js';
import { renderPdfLinks } from '../../core/icons/IconSystem.js';
import { PANE_TABELLE_ATTR } from '../kampagne/workflowPaneFilter.js';
import { renderBezahltToggle } from '../rechnung/RechnungBezahltToggle.js';
import { renderVertragCell } from '../rechnung/RechnungVertragColumn.js';
import { summarizeRechnungRows } from '../rechnung/invoiceCardTotals.js';
import { STATUS_TABS, rechnungAktionenOptionen, rechnungMatchesStatusTab } from '../rechnung/rechnungStatus.js';
import {
  formatRechnungCurrency as euro, formatRechnungDate as datum, getRechnungRowClass, renderRechnungCreatedBy, renderRechnungCreator,
  renderRechnungKooperation, renderRechnungKsk, renderRechnungNettoGesamt, renderRechnungPreisProVideo, renderRechnungStatus
} from '../rechnung/rechnungZellen.js';

export const RECHNUNGEN_FILTER_KEY = 'rechnungen';
export const STATUS_TABS_ATTR = 'data-rechnungen-status';

const ZEILEN_MARKER = { 'rechnung-row-paid': 'rechnungen-zeile--bezahlt', 'rechnung-row-overdue': 'rechnungen-zeile--ueberfaellig' };

const creatorName = (r) => [r.creator?.vorname, r.creator?.nachname].filter(Boolean).join(' ');

export const RECHNUNGEN_FILTER = Object.freeze({
  key: RECHNUNGEN_FILTER_KEY,
  defs: (rows = []) => [
    {
      id: 'creator', label: 'Creator', type: 'multiSelect',
      options: optionsFromRows(rows, (r) => (r.creator?.id ? { value: r.creator.id, label: creatorName(r) || 'Unbekannt' } : null)),
      get: (r) => r.creator?.id
    },
    { id: 'land', label: 'Land', type: 'multiSelect', options: optionsFromRows(rows, (r) => r.land), get: (r) => r.land },
    { id: 'skonto', label: 'Skonto', type: 'boolean', get: (r) => r.skonto === true }
  ],
  groups: [{ id: 'basic', label: 'Rechnungen', expanded: true, filters: ['creator', 'land', 'skonto'] }],
  sorts: [
    { id: 'gestellt', label: 'Gestellt am, neueste zuerst', type: 'date', direction: 'desc', get: (r) => r.gestellt_am },
    { id: 'faellig', label: 'Zahlungsziel, früheste zuerst', type: 'date', direction: 'asc', get: (r) => r.zahlungsziel },
    { id: 'name', label: 'Rechnungsname, A–Z', get: (r) => r.rechnung_nr },
    { id: 'creator', label: 'Creator, A–Z', get: creatorName }
  ],
  defaultSort: 'gestellt'
});

/** Clientseitige Suche über Rechnungsname, Creator, Kooperation und PO-Nummer. */
export function sucheTrifft(r, suche) {
  const q = String(suche || '').trim().toLowerCase();
  if (!q) return true;
  return [r.rechnung_nr, creatorName(r), r.kooperation?.name, r.po_nummer]
    .some(v => String(v || '').toLowerCase().includes(q));
}

/** Zeilen vor der Filterspalte: Suche und Status-Tab. */
export function vorgefiltert(rows, { suche, statusTab }) {
  return (rows || []).filter(r => sucheTrifft(r, suche) && rechnungMatchesStatusTab(r, statusTab));
}

export function statusTabsHtml(rows, aktiv) {
  const tabs = STATUS_TABS.map(t => {
    const anzahl = (rows || []).filter(r => rechnungMatchesStatusTab(r, t.id)).length;
    return renderTabButton({
      tab: t.id,
      label: `${esc(t.label)}<span class="tab-count">${anzahl}</span>`,
      isActive: t.id === aktiv,
      skipPermissionCheck: true
    });
  }).join('');
  return `<div class="tab-navigation tab-navigation--liste monatsblatt-tabs rechnungen-status-tabs" ${STATUS_TABS_ATTR}>${tabs}</div>`;
}

function zeileHtml(r, { isAdmin, ausgewaehlt, today, kannPruefen }) {
  const marker = ZEILEN_MARKER[getRechnungRowClass(r, today)] || '';
  const ueberfaellig = marker === 'rechnungen-zeile--ueberfaellig';
  const id = esc(r.id);
  return `
    <tr data-id="${id}" class="${marker}">
      ${isAdmin ? `<td class="col-checkbox"><input type="checkbox" class="rechnungen-check" data-id="${id}" aria-label="Rechnung auswählen"${ausgewaehlt.has(r.id) ? ' checked' : ''}></td>` : ''}
      <td class="col-name"><span class="col-name-inner">${esc(r.rechnung_nr || '-')}</span></td>
      <td class="col-kooperation">${renderRechnungKooperation(r)}</td>
      <td class="col-po">${esc(r.po_nummer || '-')}</td>
      <td class="col-created-at">${datum(r.created_at)}</td>
      <td class="col-land">${esc(r.land || '-')}</td>
      <td class="col-creator">${esc(renderRechnungCreator(r))}</td>
      <td class="col-gestellt-am">${datum(r.gestellt_am)}</td>
      <td class="col-zahlungsziel${ueberfaellig ? ' rechnungen-zelle--ueberfaellig' : ''}">${datum(r.zahlungsziel)}</td>
      <td class="col-netto">${renderRechnungNettoGesamt(r)}</td>
      <td class="col-videos">${esc(r.videoanzahl || '-')}</td>
      <td class="col-preis-video">${renderRechnungPreisProVideo(r)}</td>
      <td class="col-brutto">${euro(r.bruttobetrag)}</td>
      <td class="col-ksk">${renderRechnungKsk(r)}</td>
      <td class="col-beleg">${renderPdfLinks(r.rechnung_pdfs, r.pdf_url)}</td>
      <td class="col-vertrag">${renderVertragCell(r)}</td>
      <td class="col-status" data-col="status">${renderRechnungStatus(r, { kannPruefen })}</td>
      <td class="col-erstellt-von">${renderRechnungCreatedBy(r.created_by)}</td>
      <td class="table-cell-center col-bezahlt">${renderBezahltToggle(r, isAdmin)}</td>
      <td class="col-actions">${actionBuilder.create('rechnung', r.id, window.currentUser, rechnungAktionenOptionen(r, { isAdmin }))}</td>
    </tr>`;
}

function summenHtml(rows, isAdmin) {
  const s = summarizeRechnungRows(rows);
  return `
    <tfoot class="rechnungen-summe">
      <tr>
        <td colspan="${isAdmin ? 9 : 8}" class="col-summary-label">Summe</td>
        <td class="col-netto">${euro(s.nettobetrag)}</td>
        <td class="col-videos"></td>
        <td class="col-preis-video"></td>
        <td class="col-brutto">${euro(s.bruttobetrag)}</td>
        <td colspan="7"></td>
      </tr>
    </tfoot>`;
}

/**
 * @param {Array} rows sichtbare Zeilen (nach Suche, Status-Tab und Filterspalte)
 * @param {{ isAdmin: boolean, ausgewaehlt: Set<string> }} opts
 */
export function rechnungenTabelleHtml(rows, { isAdmin, ausgewaehlt = new Set() }) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const alleGewaehlt = isAdmin && rows.length > 0 && rows.every(r => ausgewaehlt.has(r.id));
  const spalten = isAdmin ? 20 : 19;
  const kannPruefen = window.canEdit?.('rechnung') ?? false;
  const body = rows.length
    ? rows.map(r => zeileHtml(r, { isAdmin, ausgewaehlt, today, kannPruefen })).join('')
    : `<tr><td colspan="${spalten}" class="no-data">Keine Rechnungen für diese Auswahl</td></tr>`;
  return `
    <div class="data-table-container rechnung-table-container rechnungen-tabelle" ${PANE_TABELLE_ATTR}>
      <table class="data-table data-table--nowrap data-table--rechnung">
        <thead>
          <tr>
            ${isAdmin ? `<th class="col-checkbox"><input type="checkbox" class="rechnungen-check-alle" aria-label="Alle auswählen"${alleGewaehlt ? ' checked' : ''}></th>` : ''}
            <th class="col-name">Rechnungsname</th>
            <th class="col-kooperation">Kooperation</th>
            <th class="col-po">PO-Nummer</th>
            <th class="col-created-at">Erstellt am</th>
            <th class="col-land">Land</th>
            <th class="col-creator">Creator</th>
            <th class="col-gestellt-am">Gestellt am</th>
            <th class="col-zahlungsziel">Zahlungsziel</th>
            <th class="col-netto">Netto gesamt</th>
            <th class="col-videos">Videos</th>
            <th class="col-preis-video">Preis/Video</th>
            <th class="col-brutto">Bruttobetrag</th>
            <th class="col-ksk">KSK</th>
            <th class="col-beleg">Beleg</th>
            <th class="col-vertrag">Vertrag</th>
            <th class="col-status">Status</th>
            <th class="col-erstellt-von">Erstellt von</th>
            <th class="table-cell-center col-bezahlt">Bezahlt</th>
            <th class="col-actions">Aktionen</th>
          </tr>
        </thead>
        <tbody>${body}</tbody>
        ${rows.length ? summenHtml(rows, isAdmin) : ''}
      </table>
    </div>`;
}
