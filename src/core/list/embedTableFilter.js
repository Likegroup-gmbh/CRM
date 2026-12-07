// embedTableFilter.js
// Filterspalte für eingebettete Listen (Produkte und Personas einer Linie im Produktionsflow).
// Die Liste holt alle Einträge der Linie auf einmal, Filterspalte, Sortierung und Blättern
// laufen im Browser. Der Filter-Button steht links in der Werkzeugleiste (embedChrome.js),
// die Spalte links neben der Tabelle. Angeboten werden nur Filter, nach denen sich die
// Einträge unterscheiden (usableFilters).

import { createTableFilter } from '../filterColumn/tableFilterColumn.js';
import { usableFilters } from '../filterColumn/usableFilters.js';

// Eine Linie hat ein paar Dutzend Einträge, die Grenze schützt nur vor Ausreißern
const ALLE_EINTRAEGE = 1000;

/**
 * @param {object} o
 * @param {string} o.key                 Präfix für URL, DOM-IDs und localStorage
 * @param {(rows: Array) => Array} o.defs Filterdefinitionen, Optionen aus den Zeilen
 * @param {Array} [o.groups]
 * @param {Array} [o.sorts]
 * @param {string} [o.defaultSort]
 */
export function createEmbedTableFilter({ key, defs, groups = [], sorts = [], defaultSort = '' }) {
  const filter = createTableFilter({ key, filters: defs([]), groups, sorts, defaultSort });
  let signatur = null;
  /** Filter an die geladenen Zeilen angleichen; true, wenn sich die Spalte geändert hat. */
  filter.syncRows = (rows) => {
    const naechste = usableFilters(defs(rows), rows, filter.getValues());
    const sig = naechste.map((f) => `${f.id}:${(f.options || []).map((o) => o.value).join(',')}`).join('|');
    if (sig === signatur) return false;
    signatur = sig;
    filter.setFilters(naechste, groups);
    return true;
  };
  return filter;
}

export function embedFilterLayout(list, tableHtml) {
  return list.tableFilter ? list.tableFilter.renderLayout(tableHtml) : tableHtml;
}

/** Spalte füllen und an den Button in der Werkzeugleiste hängen. Erneut nach jeder neuen Spalte. */
export function mountEmbedFilter(list) {
  if (!list.tableFilter || !list.mountRoot) return;
  list.tableFilter.mount({
    root: list.mountRoot,
    toggleRoot: list.embedChrome?.viewRoot || null,
    onChange: () => {
      list.pagination.currentPage = 1;
      list.loadDataDebounced(0);
    }
  });
}

/** Nur die Suche geht an den Server; Filter der eigenständigen Liste gelten hier nicht. */
function suchFilter(list) {
  const query = (list.searchQuery || '').trim();
  return query ? { name: query } : {};
}

/**
 * Eine Seite der eingebetteten Liste: alle Einträge der Linie laden, filtern, sortieren, blättern.
 * @param {(page: number, limit: number, filters: object) => Promise<{data: Array}>} loadServerPage
 */
export async function embedFilterPage(list, { page, limit }, loadServerPage) {
  const { data } = await loadServerPage(1, ALLE_EINTRAEGE, suchFilter(list));
  const rows = data || [];
  if (list.tableFilter.syncRows(rows)) mountEmbedFilter(list);
  const sichtbar = list.tableFilter.apply(rows);
  const from = (page - 1) * limit;
  return { data: sichtbar.slice(from, from + limit), total: sichtbar.length };
}

export function embedFilterActive(list) {
  return Boolean(list.tableFilter?.hasActiveFilters());
}

/** „Filter zurücksetzen“ im Leerzustand. */
export function resetEmbedFilter(list) {
  if (!list.tableFilter) return;
  list.tableFilter.setValues({});
  mountEmbedFilter(list);
  list.pagination.currentPage = 1;
  list.loadDataDebounced(0);
}

export function destroyEmbedFilter(list) {
  list.tableFilter?.destroy();
  list.tableFilter = null;
}
