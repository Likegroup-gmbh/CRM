// Filter und Sortierungen der Verträge-Tabelle im Produktionsflow (Tab Verträge).
// Spalten der Tabelle: Status (wie die Zelle ihn zeigt, inkl. Verzögert), Typ,
// Creator, Unterschrieben, Erstellt am.

import { optionsFromRows } from '../../core/filterColumn/filterRows.js';
import { getVertragStatus, isSignedVertrag, VERTRAG_STATUS_LABELS } from '../vertrag/vertragStatus.js';

export const VERTRAEGE_FILTER_KEY = 'vertraege';

const statusLabel = (status) => VERTRAG_STATUS_LABELS[status] || 'Kein Vertrag';

function creatorName(vertrag) {
  const creator = vertrag.creator;
  return creator?.id ? `${creator.vorname || ''} ${creator.nachname || ''}`.trim() || 'Unbekannt' : '';
}

export function vertraegeFilterDefs(rows = []) {
  return [
    {
      id: 'status', label: 'Status', type: 'multiSelect',
      options: optionsFromRows(rows, (vertrag) => {
        const status = getVertragStatus(vertrag);
        return { value: status, label: statusLabel(status) };
      }),
      get: (vertrag) => getVertragStatus(vertrag)
    },
    {
      id: 'typ', label: 'Typ', type: 'multiSelect',
      options: optionsFromRows(rows, (vertrag) => vertrag.typ),
      get: (vertrag) => vertrag.typ
    },
    {
      id: 'creator', label: 'Creator', type: 'multiSelect',
      options: optionsFromRows(rows, (vertrag) => (vertrag.creator?.id
        ? { value: vertrag.creator.id, label: creatorName(vertrag) }
        : null)),
      get: (vertrag) => vertrag.creator?.id
    },
    {
      id: 'unterschrieben', label: 'Unterschrieben', type: 'boolean',
      get: isSignedVertrag
    },
    {
      id: 'erstellt', label: 'Erstellt am', type: 'dateRange',
      get: (vertrag) => vertrag.created_at
    }
  ];
}

export const VERTRAEGE_FILTER = Object.freeze({
  key: VERTRAEGE_FILTER_KEY,
  defs: vertraegeFilterDefs,
  groups: [{ id: 'basic', label: 'Verträge', expanded: true, filters: ['status', 'typ', 'creator', 'unterschrieben', 'erstellt'] }],
  sorts: [
    { id: 'neu', label: 'Neueste zuerst', type: 'date', direction: 'desc', get: (vertrag) => vertrag.created_at },
    { id: 'name', label: 'Name, A–Z', get: (vertrag) => vertrag.name },
    { id: 'creator', label: 'Creator, A–Z', get: creatorName }
  ],
  defaultSort: 'neu'
});
