// konzeptTabelleSpalten.js
// Welche Spalten die Konzept-Tabelle zeigt und in welcher Reihenfolge (Entwurf O4):
// Auswahl, Nr. und Creator links fest, dann die beweglichen Spalten, Aktionen rechts.

import { isFixedColumnVisible, STRATEGIE_FIXED_COLUMNS } from './strategieColumns.js';
import { makeCustomColumnId } from '../../core/customColumns/entityColumnUtils.js';
import { baueStrategieSpaltenfolge, fixedSpaltenId, ordneStrategieZeileHtml } from './strategieSpaltenfolge.js';
import { funnelSpalteStandardSichtbar } from './strategieFunnelOptions.js';

// Interne Strategie: Kunden lesen weder Persona noch Umsetzungsvorgabe noch den Skript-Status.
const NUR_TEAM = new Set(['persona', 'umsetzungsvorgabe', 'status']);

/** Auswahl, Ziehen und Aktionen sind Write-UI: nur intern und mit Edit-Recht (Investor nicht). */
export function zeigtSchreibSpalten(detail) {
  return !detail.isKunde && !!detail.canEdit;
}

/** @returns {Record<string, boolean>} Sichtbarkeit je fester Spalte */
export function visibleFixedColumns(detail) {
  const context = detail.columnContext
    ? detail.columnContext()
    : { funnelStandardSichtbar: funnelSpalteStandardSichtbar(detail.strategie, detail.items) };
  return Object.fromEntries(STRATEGIE_FIXED_COLUMNS.map(({ key }) => [
    key,
    !(detail.isKunde && NUR_TEAM.has(key)) && isFixedColumnVisible(detail.hiddenColumns, key, context)
  ]));
}

/** Volle Zellenfolge inklusive der festen Spalten, die nicht im Spalten-Drawer stehen. */
export function domSpaltenfolge(detail, cols = visibleFixedColumns(detail)) {
  const customCols = detail.customColumns?.getOrderedColumns?.() || [];
  const imDom = new Set(
    customCols
      .filter(col => !(detail.isKunde && !col.visible_for_kunden))
      .map(col => makeCustomColumnId(col.id))
  );
  const fixedSichtbar = new Set(
    Object.entries(cols).filter(([, sichtbar]) => sichtbar).map(([key]) => fixedSpaltenId(key))
  );
  const beweglich = baueStrategieSpaltenfolge({
    columnOrder: detail.columnOrder || null,
    customColumnIds: customCols.map(col => makeCustomColumnId(col.id))
  }).filter(id => (fixedSichtbar.has(id) || imDom.has(id)) && id !== 'col-creator');
  const schreiben = zeigtSchreibSpalten(detail);
  return [
    ...(schreiben ? ['col-auswahl'] : []),
    'col-number',
    ...(cols.creator ? ['col-creator'] : []),
    ...beweglich,
    ...(schreiben ? ['col-actions'] : [])
  ];
}

export function spaltenAnzahl(detail, cols) {
  const custom = detail.customColumns ? detail.customColumns.visibleCount(detail.hiddenColumns, detail.isKunde) : 0;
  const fest = Object.values(cols).filter(Boolean).length;
  return fest + 1 + (zeigtSchreibSpalten(detail) ? 2 : 0) + custom;
}

export function renderTabellenKopf(detail, cols, folge) {
  const schreiben = zeigtSchreibSpalten(detail);
  const fest = STRATEGIE_FIXED_COLUMNS
    .filter(({ key }) => cols[key])
    .map(({ key, label }) => `<th class="col-${key}">${label}</th>`)
    .join('');
  const html = `<tr>
    ${schreiben ? `<th class="col-auswahl"><input type="checkbox" class="konzept-checkbox konzept-auswahl-alle" aria-label="Alle sichtbaren Konzepte auswählen"></th>` : ''}
    <th class="col-number">Nr.</th>
    ${fest}
    ${detail.customColumns ? detail.customColumns.renderHeaders(detail.hiddenColumns, detail.isKunde) : ''}
    ${schreiben ? '<th class="col-actions" aria-label="Aktionen"></th>' : ''}
  </tr>`;
  return ordneStrategieZeileHtml(html, folge);
}
