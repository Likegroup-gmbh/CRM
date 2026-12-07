// Filter und Sortierungen der Skripte-Tabelle im Produktionsflow (Tab Skripte).
// Spalten der Tabelle: Status, Creator, Erstellt am. „Manuell“ ist die gezogene
// Reihenfolge der Linie; nur dann (und ohne Filter) lassen sich Zeilen ziehen.

import { optionsFromRows } from '../../core/filterColumn/filterRows.js';
import { STATUS_LABELS } from '../skripte/SkripteUtils.js';
import { creatorDisplayName, creatorsFuerListe } from '../skripte/editor/skriptDocCreatorHtml.js';

export const SKRIPTE_FILTER_KEY = 'skripte';

function creators(skript) {
  return creatorsFuerListe(skript, skript?.kooperation_videos || []).map((creator) => {
    const label = creatorDisplayName(creator);
    return { value: creator?.id || label, label };
  });
}

export function skripteFilterDefs(rows = []) {
  return [
    {
      id: 'status', label: 'Status', type: 'multiSelect',
      options: optionsFromRows(rows, (skript) => (skript.status
        ? { value: skript.status, label: STATUS_LABELS[skript.status] || skript.status }
        : null)),
      get: (skript) => skript.status
    },
    {
      id: 'creator', label: 'Creator', type: 'multiSelect',
      options: optionsFromRows(rows, creators),
      get: (skript) => creators(skript).map((creator) => creator.value)
    },
    {
      id: 'erstellt', label: 'Erstellt am', type: 'dateRange',
      get: (skript) => skript.created_at
    }
  ];
}

export const SKRIPTE_FILTER = Object.freeze({
  key: SKRIPTE_FILTER_KEY,
  defs: skripteFilterDefs,
  groups: [{ id: 'basic', label: 'Skripte', expanded: true, filters: ['status', 'creator', 'erstellt'] }],
  sorts: [
    { id: 'manuell', label: 'Manuell' },
    { id: 'nr', label: 'Nr., aufsteigend', type: 'number', get: (skript) => skript.skript_nr },
    { id: 'titel', label: 'Titel, A–Z', get: (skript) => skript.titel || skript.hook },
    { id: 'neu', label: 'Neueste zuerst', type: 'date', direction: 'desc', get: (skript) => skript.created_at }
  ],
  defaultSort: 'manuell'
});
