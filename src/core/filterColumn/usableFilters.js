// Nur Filter, nach denen sich die Zeilen wirklich unterscheiden. Auswahlfilter
// behalten die Optionen, die in den Zeilen vorkommen, und fallen unter zwei weg;
// Ja/Nein und Spannen brauchen zwei verschiedene Werte. Geprüft wird über get(row),
// auch wenn der Filter selbst über match(row, value) trifft. Filter ohne get und
// Filter mit aktivem Wert bleiben stehen.

import { isActive } from './filterColumnValues.js';

const SELECT_TYPES = new Set(['select', 'multiSelect']);
const DATE_TYPES = new Set(['dateRange', 'date-range']);
const RANGE_TYPES = new Set(['numberRange', ...DATE_TYPES]);

/** Datumsfilter unterscheiden nach Tagen, nicht nach Zeitstempeln (wie filterRows). */
function schluessel(filter, wert) {
  const text = String(wert);
  return DATE_TYPES.has(filter.type) && /^\d{4}-\d{2}-\d{2}/.test(text) ? text.slice(0, 10) : text;
}

function vorkommendeWerte(filter, rows) {
  const werte = new Set();
  for (const row of rows) {
    for (const wert of [].concat(filter.get(row) ?? [])) {
      if (wert != null && wert !== '') werte.add(schluessel(filter, wert));
    }
  }
  return werte;
}

function nutzbar(filter, rows) {
  if (filter.type === 'boolean') return new Set(rows.map((row) => Boolean(filter.get(row)))).size > 1 ? filter : null;
  const werte = vorkommendeWerte(filter, rows);
  if (SELECT_TYPES.has(filter.type)) {
    const options = (filter.options || []).filter((option) => werte.has(String(option.value)));
    return options.length > 1 ? { ...filter, options } : null;
  }
  if (RANGE_TYPES.has(filter.type)) return werte.size > 1 ? filter : null;
  return filter;
}

/**
 * @param {Array} filters  Filterdefinitionen
 * @param {Array} rows     alle Zeilen der Tabelle, ungefiltert
 * @param {object} [values] aktuelle Auswahl; aktive Filter fallen nie weg
 */
export function usableFilters(filters, rows, values = {}) {
  const liste = rows || [];
  return (filters || []).flatMap((filter) => {
    if (typeof filter.get !== 'function' || isActive(values?.[filter.id])) return [filter];
    const ergebnis = nutzbar(filter, liste);
    return ergebnis ? [ergebnis] : [];
  });
}
