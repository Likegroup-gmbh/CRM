// StrategieDetailRenderer.js
// Konzept-Tabelle nach Entwurf O4: Kopf, Schnellerfassung, Gruppen (KI-Vorschläge,
// Kategorien als Band mit Fortschritt, „Nicht umsetzen“ am Ende) und Creator-Läufe.
// Zellen und Zeile liegen in eigenen Modulen; die alten Exporte bleiben hier erreichbar.

import { renderEmptyState } from '../../core/components/EmptyState.js';
import { splitVideoideeVorschlaege } from './videoideeVorschlag.js';
import { absorbStrategieEdits } from './StrategieDetailTableEvents.js';
import { renderKategorieZeile } from './strategieKategorieZeile.js';
import { OHNE_KATEGORIE, anzeigeKategorien, groupItemsByTeilbereich } from './strategieGruppen.js';
import { creatorGruppenSchluessel } from './strategieVerknuepfungZellen.js';
import { findItemRow, refreshItemActions } from './strategieZeilenAktionen.js';
import { domSpaltenfolge, renderTabellenKopf, spaltenAnzahl, visibleFixedColumns } from './konzeptTabelleSpalten.js';
import { renderItemRow } from './konzeptTabelleZeile.js';
import { ENTSCHEIDUNG, entscheidungEditierbar, entscheidungVon } from './konzeptEntscheidung.js';
import {
  KONZEPT_STATUS_TABS,
  aktiverStatusTab,
  filterNachStatusTab,
  renderKategorieFortschritt,
  renderKonzeptStatusTabs,
  trenneAbgelehnte,
  zeigtVorschlaege
} from './konzeptStatusTabs.js';
import { renderSchnellerfassung, schnellerfassungAktiv, stelleSchnellFokusWieder } from './konzeptSchnellerfassung.js';

export { VERARBEITUNG_LABELS, getPlatformIcon } from './strategieMedienZellen.js';
export { anzeigeKategorien, groupItemsByTeilbereich, reorderStrategieItemsByKategorien } from './strategieGruppen.js';
export {
  funnelEditable,
  personaEditable,
  renderFunnelControl,
  renderPersonaControl,
  renderSkriptFreigabeStatus,
  renderVideolaengeControl,
  videolaengeEditable
} from './strategieFeldControls.js';
export { refreshItemActions, renderItemActions } from './strategieZeilenAktionen.js';
export { renderItemRow } from './konzeptTabelleZeile.js';

/** Zeilen einer Gruppe mit Creator-Läufen: gleicher Creator direkt untereinander = eine Zelle. */
function renderLauf(detail, items, zaehler) {
  return items.map((item, i) => {
    const key = creatorGruppenSchluessel(item);
    const vorher = i > 0 ? creatorGruppenSchluessel(items[i - 1]) : '';
    const nachher = i < items.length - 1 ? creatorGruppenSchluessel(items[i + 1]) : '';
    const creatorFolge = !!key && key === vorher;
    const creatorEnde = !key || key !== nachher;
    return renderItemRow(detail, item, zaehler.n++, { creatorFolge, creatorEnde });
  }).join('');
}

function hinweisZeile(colCount, text) {
  return `<tr class="konzept-hinweis-zeile"><td colspan="${colCount}" class="konzept-hinweis">${text}</td></tr>`;
}

/** Basis für „N von M freigegeben“: alle Konzepte der Kategorie nach Filter, ohne Nicht umsetzen. */
function fortschrittHtml(detail, kategorie, basis) {
  const name = kategorie === OHNE_KATEGORIE ? null : kategorie;
  const items = basis.filter((item) => (item.teilbereich || null) === name
    && entscheidungVon(item) !== ENTSCHEIDUNG.NICHT_UMSETZEN);
  return renderKategorieFortschritt(kategorie, items, entscheidungEditierbar(detail));
}

/**
 * Hinweis an einer Kategorie ohne Zeilen im Reiter. Steht die Kategorie nur leer, weil der
 * Reiter ihre Konzepte ausblendet (zum Beispiel alle schon freigegeben), darf der Hinweis
 * nicht „Videos hierher ziehen“ lauten: das sähe aus, als wäre die Zuordnung verloren.
 * Unter „Alle“ ist nichts ausgeblendet, „Nicht umsetzen“ steht dort als eigene Gruppe.
 */
function leerHinweisDerKategorie(detail, kategorie, gruppe, basis) {
  if (gruppe.length || aktiverStatusTab(detail) === 'alle') return undefined;
  const name = kategorie === OHNE_KATEGORIE ? null : kategorie;
  const verborgen = basis.filter((item) => (item.teilbereich || null) === name).length;
  return verborgen ? `${verborgen} in anderen Reitern, sichtbar unter „Alle“` : undefined;
}

/**
 * @param {Array} items Konzepte im aktiven Reiter
 * @param {Array} vorschlaege KI-Vorschläge (nur Offen und Alle)
 * @param {Array} basis alle Konzepte nach Tabellenfilter, für den Fortschritt
 */
export function renderGroupedItems(detail, items, colCount, vorschlaege = [], basis = items) {
  const zaehler = { n: 0 };
  const vorschlagBlock = vorschlaege.length
    ? renderKategorieZeile({ colCount, kategorie: 'KI-Vorschläge', anzahl: vorschlaege.length, vorschlag: true })
      + vorschlaege.map((item) => renderItemRow(detail, item, zaehler.n++)).join('')
    : '';

  const { aktiv, abgelehnt } = aktiverStatusTab(detail) === 'alle'
    ? trenneAbgelehnte(items)
    : { aktiv: items, abgelehnt: [] };
  const abgelehntBlock = abgelehnt.length
    ? renderKategorieZeile({ colCount, kategorie: 'Nicht umsetzen', anzahl: abgelehnt.length, abgelehnt: true, zusatzKlasse: 'category-header-row--band' })
      + renderLauf(detail, abgelehnt, zaehler)
    : '';

  const grouped = groupItemsByTeilbereich(aktiv);
  const definierte = detail.getTeilbereicheFromStrategie();
  const nurOhne = !definierte.length && Object.keys(grouped).every((k) => k === OHNE_KATEGORIE);
  if (nurOhne) {
    return vorschlagBlock + renderLauf(detail, grouped[OHNE_KATEGORIE] || [], zaehler) + abgelehntBlock;
  }

  const gefiltert = !!detail.tableFilter?.hasActiveFilters();
  const gruppen = anzeigeKategorien(grouped, definierte).map((kategorie) => {
    const gruppe = grouped[kategorie] || [];
    if (!gruppe.length && gefiltert) return '';
    return renderKategorieZeile({
      colCount,
      kategorie,
      anzahl: gruppe.length,
      zusatzKlasse: 'category-header-row--band',
      leerHinweis: leerHinweisDerKategorie(detail, kategorie, gruppe, basis),
      rechtsHtml: fortschrittHtml(detail, kategorie, basis)
    }) + renderLauf(detail, gruppe, zaehler);
  }).join('');
  return vorschlagBlock + gruppen + abgelehntBlock;
}

function leerHinweis(detail, alle, gefiltert) {
  if (!alle.length) return 'Noch keine Konzepte. Die erste Idee oben eintragen.';
  if (!gefiltert.length) return 'Keine Konzepte für die gewählten Filter';
  const tab = KONZEPT_STATUS_TABS.find((t) => t.id === aktiverStatusTab(detail));
  return `Keine Konzepte im Reiter „${tab?.label || ''}“`;
}

/** Status-Reiter stehen hinter der Tabelle; beim Neuzeichnen werden sie mit ersetzt. */
export function renderItemsTable(detail) {
  const { vorschlaege, rest: alle } = splitVideoideeVorschlaege(detail.items);
  const gefiltert = detail.tableFilter ? detail.tableFilter.apply(alle) : alle;
  const schnell = schnellerfassungAktiv(detail);
  if (!alle.length && !vorschlaege.length && !schnell) {
    return `
      <div class="table-container table-container--empty">
        ${renderEmptyState({
          icon: 'film',
          title: 'Noch keine Konzepte',
          text: !detail.isKunde ? 'Über „Konzept anlegen“ oder Ideen vorschlagen' : ''
        })}
      </div>
    `;
  }

  const imTab = filterNachStatusTab(detail, gefiltert);
  const sichtbareVorschlaege = zeigtVorschlaege(detail) ? vorschlaege : [];
  const cols = visibleFixedColumns(detail);
  const folge = domSpaltenfolge(detail, cols);
  const colCount = spaltenAnzahl(detail, cols);
  const body = imTab.length || sichtbareVorschlaege.length
    ? renderGroupedItems(detail, imTab, colCount, sichtbareVorschlaege, gefiltert)
    : hinweisZeile(colCount, leerHinweis(detail, alle, gefiltert));

  return `
    <div class="table-container">
      <table class="data-table strategie-items-table konzept-o4">
        <thead>${renderTabellenKopf(detail, cols, folge)}</thead>
        ${schnell ? `<tbody class="konzept-schnell-body">${renderSchnellerfassung(detail, folge)}</tbody>` : ''}
        <tbody id="items-table-body">${body}</tbody>
      </table>
    </div>
    ${alle.length ? renderKonzeptStatusTabs(detail, gefiltert) : ''}
  `;
}

/**
 * Nur eine Zeile neu zeichnen, etwa für Realtime-Updates. Ein Komplett-Rerender würde
 * offene Textfelder samt Eingabe wegwerfen; eine Zeile mit Fokus bleibt deshalb stehen,
 * nur das Aktionsmenü wird nachgezogen. Wechselt der Creator, ändern sich die Läufe:
 * dann die ganze Tabelle.
 *
 * @returns {boolean} false, wenn die Zeile gerade bearbeitet wird oder fehlt
 */
export function updateItemRow(detail, itemId) {
  const row = findItemRow(detail, itemId);
  if (!row) return false;
  const item = detail.items.find(i => i.id === itemId);
  if (!item) return false;

  if (row.contains(document.activeElement)) {
    refreshItemActions(detail, itemId);
    return false;
  }

  if ((row.dataset.creatorKey ?? '') !== creatorGruppenSchluessel(item)) {
    rerenderItemsTable(detail);
    return true;
  }

  // Die laufende Nummer hängt an der Gruppierung, nicht am Array-Index
  const angezeigteNummer = parseInt(row.querySelector('.col-number__index')?.textContent ?? '', 10);
  const index = Number.isFinite(angezeigteNummer) ? angezeigteNummer - 1 : detail.items.indexOf(item);
  const lauf = {
    creatorFolge: row.classList.contains('is-creator-folge'),
    creatorEnde: row.classList.contains('is-creator-ende')
  };

  absorbStrategieEdits(detail, row);
  row.outerHTML = renderItemRow(detail, item, index, lauf);
  detail._bindTableEvents();
  document.dispatchEvent(new CustomEvent('videoidee-table-rendered'));
  return true;
}

export function rerenderItemsTable(detail) {
  const tableContainer = detail._q?.('.table-container')
    || document.querySelector('.table-container');
  if (!tableContainer) return;

  absorbStrategieEdits(detail, tableContainer);
  if (!detail._schnellFokus && detail._schnellFokusAktiv) detail._schnellFokus = detail._schnellFokusAktiv;
  const tabs = tableContainer.nextElementSibling;
  if (tabs?.classList.contains('konzept-status-tabs')) tabs.remove();
  tableContainer.outerHTML = renderItemsTable(detail);

  detail._bindTableEvents();
  stelleSchnellFokusWieder(detail, detail._getRoot?.());
  document.dispatchEvent(new CustomEvent('videoidee-table-rendered'));
}
