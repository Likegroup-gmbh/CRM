// konzeptTabelleZeile.js
// Eine Konzept-Zeile nach Entwurf O4. Die O4-Spalten kommen aus konzeptZellen,
// konzeptFeedbackZelle und konzeptEntscheidung; die ausgeblendeten Altspalten
// (Bild bis Umsetzen) rendern weiter, sobald jemand sie über „Spalten“ einblendet.

import { escapeAttr } from '../../core/VideoUploadUtils.js';
import { escapeHtml } from '../../core/format.js';
import { icon } from '../../core/icons/IconSystem.js';
import { renderTableSelect, tableSelectDisabled } from '../../core/components/TableSelect.js';
import { STRATEGIE_PRIO_OPTIONS, getStrategiePrio } from './strategiePrioOptions.js';
import { ordneStrategieZeileHtml } from './strategieSpaltenfolge.js';
import { isVideoideeVorschlag } from './videoideeVorschlag.js';
import { domSpaltenfolge, visibleFixedColumns, zeigtSchreibSpalten } from './konzeptTabelleSpalten.js';
import {
  renderAuswahlZelle,
  renderBeschreibungZelle,
  renderHookZelle,
  renderKonzeptZelle
} from './konzeptZellen.js';
import { renderFeedbackZelle } from './konzeptFeedbackZelle.js';
import { ENTSCHEIDUNG, entscheidungVon, renderEntscheidungZelle } from './konzeptEntscheidung.js';
import { renderBildCell, renderPlatformCell } from './strategieMedienZellen.js';
import { creatorGruppenSchluessel, renderCreatorCell, renderProduktCell } from './strategieVerknuepfungZellen.js';
import {
  renderClippedTextCell,
  renderFunnelControl,
  renderPersonaControl,
  renderSkriptFreigabeStatus,
  renderUmgesetztCell,
  renderVideolaengeControl
} from './strategieFeldControls.js';
import { renderItemActions, renderVorschlagActions } from './strategieZeilenAktionen.js';

function openVideoideeId() {
  if (typeof document === 'undefined') return null;
  return document.getElementById('edit-item-drawer')?.dataset.itemId || null;
}

function feldRecht(feld, fallback) {
  return typeof window.permissionSystem?.canEditField === 'function'
    ? window.permissionSystem.canEditField('strategie', feld)
    : fallback;
}

/** Nr. ist zugleich Griff zum Sortieren; daneben öffnet der Pfeil die Videoidee. */
function renderNummerZelle(item, index, kannZiehen) {
  return `<td class="col-number${kannZiehen ? ' drag-handle' : ''}"${kannZiehen ? ' title="Ziehen zum Sortieren"' : ''}>
    <span class="col-number__stack">
      <span class="col-number__index">${index + 1}</span>
      <button type="button" class="videoidee-open-btn" data-action="open-videoidee" data-item-id="${escapeAttr(item.id)}"
        aria-label="Videoidee öffnen" title="Videoidee öffnen">${icon('arrows-expand')}</button>
    </span>
  </td>`;
}

function renderAnmerkungZelle(detail, item, readonly, isVorschlag) {
  const schreibbar = detail.isKunde && !readonly && !isVorschlag;
  const meta = item.kunde_anmerkung && item.kunde_anmerkung_author_name
    ? `<div class="feedback-author-meta strategie-feedback-meta">${escapeHtml(item.kunde_anmerkung_author_name)}${item.kunde_anmerkung_updated_at ? ` · ${new Date(item.kunde_anmerkung_updated_at).toLocaleDateString('de-DE')}` : ''}</div>`
    : '';
  return `<td class="cell-textarea col-anmerkung">
    <textarea class="strategie-textarea ${schreibbar ? '' : 'readonly-textarea'}"
      placeholder="${schreibbar ? 'Ihre Anmerkung...' : 'Anmerkung Kunde...'}"
      data-field="kunde_anmerkung" data-item-id="${escapeAttr(item.id)}" ${schreibbar ? '' : 'readonly'}>${escapeHtml(item.kunde_anmerkung || '')}</textarea>
    ${meta}
  </td>`;
}

function renderPrioZelle(detail, item, gesperrt, isVorschlag) {
  return `<td class="col-prio">${renderTableSelect({
    field: 'strategie_prio',
    itemId: item.id,
    value: getStrategiePrio(item),
    options: STRATEGIE_PRIO_OPTIONS,
    disabled: tableSelectDisabled({
      gastReadonly: gesperrt,
      isKunde: detail.isKunde,
      kundeDarfWaehlen: !isVorschlag,
      canEdit: feldRecht('strategie_prio', true)
    })
  })}</td>`;
}

/**
 * @param {object} detail
 * @param {object} item
 * @param {number} index laufende Nummer (0-basiert) in der Anzeige
 * @param {{ creatorFolge?: boolean, creatorEnde?: boolean }} [lauf] Lage in einer Creator-Gruppe
 */
export function renderItemRow(detail, item, index, lauf = {}) {
  const isVorschlag = isVideoideeVorschlag(item);
  const cols = visibleFixedColumns(detail);
  // readonly = Gast ohne Feedback-Recht oder interne view-only Rolle (Investor).
  // Kunde/Gast mit Feedback behalten ihre Felder; !canEdit blockt nur Nicht-Kunden.
  const readonly = !!window.isGastReadonly?.() || (!detail.isKunde && !detail.canEdit);
  const schreiben = zeigtSchreibSpalten(detail);
  const teamEditierbar = schreiben && !window.isGastReadonly?.();
  // Eine andere Sortierung als „Manuell“ ordnet nur die Ansicht; Ziehen würde sie speichern.
  const canDrag = schreiben && !isVorschlag && (detail.tableFilter?.isManualSort() ?? true);
  const vorschlagReadonly = readonly || isVorschlag;
  const umgesetztReadonly = isVorschlag || !feldRecht('video_umgesetzt', !readonly);
  const entscheidung = entscheidungVon(item);
  const creatorKey = creatorGruppenSchluessel(item);

  const rowClasses = [
    'item-row',
    canDrag ? 'draggable' : '',
    !item.video_link ? 'idea-row' : '',
    item.video_umgesetzt ? 'strategie-item-umgesetzt' : '',
    entscheidung === ENTSCHEIDUNG.NICHT_UMSETZEN ? 'item-nicht-umsetzen' : '',
    entscheidung === ENTSCHEIDUNG.FREIGEGEBEN ? 'is-freigegeben' : '',
    isVorschlag ? 'item-row--vorschlag' : '',
    lauf.creatorFolge ? 'is-creator-folge' : '',
    lauf.creatorEnde ? 'is-creator-ende' : '',
    detail._auswahl?.has(item.id) ? 'is-ausgewaehlt' : '',
    detail._zuletztAngelegt === item.id ? 'is-neu-angelegt' : '',
    openVideoideeId() === String(item.id) ? 'is-videoidee-open' : ''
  ].filter(Boolean).join(' ');

  const creatorZelle = lauf.creatorFolge
    ? '<td class="cell-textarea col-creator is-creator-folge" aria-hidden="true"></td>'
    : renderCreatorCell(detail, item, vorschlagReadonly);

  const html = `
    <tr class="${rowClasses}" data-item-id="${escapeAttr(item.id)}" data-creator-key="${escapeAttr(creatorKey)}"
      data-entscheidung="${entscheidung}" ${isVorschlag ? `data-vorschlag-id="${escapeAttr(item.id)}"` : ''} draggable="false">
      ${schreiben ? renderAuswahlZelle(item, !!detail._auswahl?.has(item.id)) : ''}
      ${renderNummerZelle(item, index, canDrag)}
      ${cols.creator ? creatorZelle : ''}
      ${cols.konzept ? renderKonzeptZelle(item, teamEditierbar && !isVorschlag) : ''}
      ${cols.hook ? renderHookZelle(item, {
        editable: teamEditierbar && !isVorschlag,
        offen: !!detail._offeneVarianten?.has(item.id),
        neueVariante: detail._neueVariante === item.id
      }) : ''}
      ${cols.beschreibung ? renderBeschreibungZelle(item, teamEditierbar) : ''}
      ${cols.produkt ? renderProduktCell(detail, item, vorschlagReadonly) : ''}
      ${cols.kundenfeedback ? renderFeedbackZelle(detail, item) : ''}
      ${cols.entscheidung ? renderEntscheidungZelle(detail, item) : ''}
      ${cols.bild ? renderBildCell(item) : ''}
      ${cols.plattform ? renderPlatformCell(item) : ''}
      ${cols.persona ? `<td class="col-persona">${renderPersonaControl(detail, item)}</td>` : ''}
      ${cols.funnel ? `<td class="col-funnel">${renderFunnelControl(detail, item)}</td>` : ''}
      ${cols.dauer ? `<td class="col-dauer">${renderVideolaengeControl(detail, item)}</td>` : ''}
      ${cols.umsetzungsvorgabe ? renderClippedTextCell(detail, item, 'umsetzungsvorgabe', 'col-umsetzungsvorgabe', 'Was sollen wir umsetzen?', vorschlagReadonly || !item.video_link) : ''}
      ${cols.kundenadaption ? renderClippedTextCell(detail, item, 'kundenadaption', 'col-kundenadaption', 'Kundenadaption...', vorschlagReadonly) : ''}
      ${cols.transkript ? renderClippedTextCell(detail, item, 'transkript', 'col-transkript', 'Transkript...', vorschlagReadonly) : ''}
      ${cols.caption ? renderClippedTextCell(detail, item, 'caption', 'col-caption', 'Caption...', vorschlagReadonly) : ''}
      ${cols.anmerkung ? renderAnmerkungZelle(detail, item, readonly, isVorschlag) : ''}
      ${cols.prio ? renderPrioZelle(detail, item, vorschlagReadonly, isVorschlag) : ''}
      ${cols.status ? `<td class="col-status">${renderSkriptFreigabeStatus(item)}</td>` : ''}
      ${cols.umgesetzt ? `<td class="col-umgesetzt u-text-center">${renderUmgesetztCell(item, umgesetztReadonly)}</td>` : ''}
      ${detail.customColumns ? detail.customColumns.renderCells(item.id, detail.hiddenColumns, detail.isKunde, isVorschlag ? false : detail.canEdit) : ''}
      ${schreiben ? `<td class="col-actions">${isVorschlag ? renderVorschlagActions(item) : renderItemActions(detail, item)}</td>` : ''}
    </tr>
  `;
  return ordneStrategieZeileHtml(html, domSpaltenfolge(detail, cols));
}
