// Filterspalte der Auftragsdetails (flache Liste und Ordner einer Marke).
// Alle sichtbaren Auftragsdetails liegen im Speicher (wenige Hundert); Suche,
// Filter, Sortierung und Blättern laufen im Browser. Kunden bekommen keine Spalte.

import { createEmbedTableFilter } from '../../core/list/embedTableFilter.js';
import { optionsFromRows } from '../../core/filterColumn/filterRows.js';
import { writePrefixedSelection } from '../../core/filterColumn/filterQueryCodec.js';
import { RECHNUNGSAMPEL_LEGENDE } from './rechnungsAmpelZelle.js';
import { ladeRechnungsAmpeln } from './rechnungsAmpelLaden.js';
import { auftragStatusLabel, auftragStatusWert } from './logic/AuftragStatusUtils.js';

export const AUFTRAGSDETAILS_FILTER_KEY = 'ad';
const DEFAULT_SORT = 'neu';

const auftrag = (detail) => detail?.auftrag || {};

function statusOption(detail) {
  const status = auftrag(detail).status;
  return { value: auftragStatusWert(status), label: auftragStatusLabel(status) };
}

function unternehmenOption(detail) {
  const unternehmen = auftrag(detail).unternehmen;
  return unternehmen?.id ? { value: unternehmen.id, label: unternehmen.firmenname || 'Unbekannt' } : null;
}

function markeOption(detail) {
  const marke = auftrag(detail).marke;
  return marke?.id ? { value: marke.id, label: marke.markenname || 'Unbekannt' } : null;
}

function erstellerOption(detail) {
  const user = detail?.created_by;
  return user?.id ? { value: user.id, label: user.name || 'Unbekannt' } : null;
}

/** @param {{ _ampeln?: Map }} list */
export function auftragsdetailsFilterDefs(list, rows = []) {
  return [
    {
      id: 'status', label: 'Status', type: 'multiSelect',
      options: optionsFromRows(rows, statusOption),
      get: (detail) => statusOption(detail).value
    },
    {
      id: 'rechnungen', label: 'Rechnungen gestellt', type: 'multiSelect',
      options: RECHNUNGSAMPEL_LEGENDE.map(({ id, text }) => ({ value: id, label: text })),
      get: (detail) => list._ampeln?.get(detail.auftrag_id)?.farbe || null
    },
    {
      id: 'unternehmen', label: 'Unternehmen', type: 'multiSelect',
      options: optionsFromRows(rows, unternehmenOption),
      get: (detail) => unternehmenOption(detail)?.value
    },
    {
      id: 'marke', label: 'Marke', type: 'multiSelect',
      options: optionsFromRows(rows, markeOption),
      get: (detail) => markeOption(detail)?.value
    },
    {
      id: 'ersteller', label: 'Erstellt von', type: 'multiSelect',
      options: optionsFromRows(rows, erstellerOption),
      get: (detail) => detail.created_by?.id
    },
    { id: 'start', label: 'Start', type: 'dateRange', get: (detail) => auftrag(detail).start },
    { id: 'ende', label: 'Ende', type: 'dateRange', get: (detail) => auftrag(detail).ende },
    { id: 'erstellt', label: 'Erstellt am', type: 'dateRange', get: (detail) => detail.created_at }
  ];
}

export const AUFTRAGSDETAILS_FILTER_GROUPS = Object.freeze([
  { id: 'basic', label: 'Auftrag', expanded: true, filters: ['status', 'rechnungen', 'unternehmen', 'marke', 'ersteller'] },
  { id: 'termine', label: 'Termine', expanded: true, filters: ['start', 'ende', 'erstellt'] }
]);

export function auftragsdetailsSorts() {
  return [
    { id: DEFAULT_SORT, label: 'Neueste zuerst', type: 'date', direction: 'desc', get: (detail) => detail.created_at },
    { id: 'name', label: 'Auftrag, A–Z', get: (detail) => auftrag(detail).auftragsname },
    { id: 'start', label: 'Start, früheste zuerst', type: 'date', get: (detail) => auftrag(detail).start },
    { id: 'ende', label: 'Ende, früheste zuerst', type: 'date', get: (detail) => auftrag(detail).ende }
  ];
}

export function createAuftragsdetailsTableFilter(list) {
  return createEmbedTableFilter({
    key: AUFTRAGSDETAILS_FILTER_KEY,
    defs: (rows) => auftragsdetailsFilterDefs(list, rows),
    groups: AUFTRAGSDETAILS_FILTER_GROUPS,
    sorts: auftragsdetailsSorts(),
    defaultSort: DEFAULT_SORT
  });
}

export function sucheTrifft(detail, query) {
  const a = auftrag(detail);
  return [a.auftragsname, a.unternehmen?.firmenname, a.marke?.markenname, a.po, a.externe_po]
    .some((wert) => String(wert || '').toLowerCase().includes(query));
}

// Ampeln gelten für den geladenen Bestand; lädt die Liste neu, fängt der Speicher von vorn an
async function ampelnFuer(list, rows) {
  if (list._ampelnQuelle !== list._allDetails) {
    list._ampeln = new Map();
    list._ampelnQuelle = list._allDetails;
  }
  const ampeln = list._ampeln;
  const fehlend = [...new Set(rows.map((detail) => detail.auftrag_id).filter((id) => id && !ampeln.has(id)))];
  if (!fehlend.length) return;
  const geladen = await ladeRechnungsAmpeln(fehlend);
  geladen.forEach((ampel, id) => ampeln.set(id, ampel));
}

/** Spalte füllen, wenn sie neu gezeichnet wurde oder andere Filter bekommt. */
export function mountAuftragsdetailsFilter(list, { erzwingen = false } = {}) {
  const layout = document.querySelector(`[data-filter-layout="${AUFTRAGSDETAILS_FILTER_KEY}"]`);
  if (!list.tableFilter || !layout || (!erzwingen && layout === list._filterLayout)) return;
  list._filterLayout = layout;
  list.tableFilter.mount({
    root: document.body,
    onChange: () => {
      list.pagination.currentPage = 1;
      list.updateItemsPage();
    }
  });
}

/** Suche, Filter und Sortierung über alle Zeilen der Ansicht. */
export async function sichtbareDetails(list, rows) {
  const query = (list.searchQuery || '').trim().toLowerCase();
  const gesucht = query ? rows.filter((detail) => sucheTrifft(detail, query)) : rows;
  if (list.isKunde) return gesucht;
  await ampelnFuer(list, rows);
  if (!list.tableFilter) return gesucht;
  mountAuftragsdetailsFilter(list, { erzwingen: list.tableFilter.syncRows(rows) });
  return list.tableFilter.apply(gesucht);
}

export function auftragsdetailsHatFilter(list) {
  return Boolean(list.tableFilter?.hasActiveFilters()) || Boolean((list.searchQuery || '').trim());
}

/** „Filter zurücksetzen“ im Leerzustand. */
export function resetAuftragsdetailsFilter(list) {
  if (!list.tableFilter) return;
  list.tableFilter.setValues({});
  mountAuftragsdetailsFilter(list, { erzwingen: true });
  list.pagination.currentPage = 1;
  list.updateItemsPage();
}

/** Ordner-URL plus Auswahl der Spalte, damit ein Ordnerwechsel sie nicht aus der Adresse wirft. */
export function mitFilterParams(list, url) {
  if (!list.tableFilter) return url;
  const [pfad, suche = ''] = url.split('?');
  const params = writePrefixedSelection(new URLSearchParams(suche), {
    prefix: AUFTRAGSDETAILS_FILTER_KEY,
    values: list.tableFilter.getValues(),
    sort: list.tableFilter.getSort(),
    defaultSort: DEFAULT_SORT
  });
  const query = params.toString();
  return query ? `${pfad}?${query}` : pfad;
}
