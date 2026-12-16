// customColumnsRenderSnapshot.js
// Eigene Spalten fuer genau einen Render-Durchlauf: Reihenfolge und Anker-Gruppen
// einmal berechnet statt bei jedem Zellen-Aufruf (pro Zeile rund 30-mal).

import { groupCustomColumnsByAnchor } from './entityColumnUtils.js';

/**
 * Verhaelt sich wie der Manager, liefert aber feste Spalten.
 * Nicht aufbewahren: entitySpaltenPflege aendert columns und order direkt.
 * @param {import('./EntityCustomColumnsManager.js').EntityCustomColumnsManager|null} manager
 */
export function renderSnapshot(manager) {
  if (!manager) return manager;
  const ordered = manager.getOrderedColumns();
  const grouped = groupCustomColumnsByAnchor(ordered, manager.anchorColumns);
  const snapshot = Object.create(manager);
  snapshot.getOrderedColumns = () => ordered;
  snapshot._grouped = () => grouped;
  return snapshot;
}
