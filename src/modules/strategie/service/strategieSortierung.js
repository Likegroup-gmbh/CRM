// Reihenfolge und Teilbereich der Konzept-Items (Drag & Drop, Kategorien-Drawer).

import { einzelnPatchen, sortierenPerRpc } from '../../../core/sortierRpc.js';

/** Sortierung mehrerer Items aktualisieren */
export async function updateItemsSortierung(items) {
  const zeilen = items.map((item, index) => ({ id: item.id, sortierung: index }));
  await sortierenPerRpc(
    'strategie_items_sortieren',
    { p_items: zeilen, p_mit_teilbereich: false },
    () => einzelnPatchen('strategie_items', zeilen, 'Fehler beim Aktualisieren der Sortierung:')
  );
}

/**
 * Sortierung und Teilbereich mehrerer Items aktualisieren.
 * teilbereich undefined lässt den Teilbereich stehen (wie beim PATCH), null leert ihn.
 */
export async function updateItemsSortierungWithTeilbereich(items) {
  const zeilen = items.map((item, index) => ({ id: item.id, sortierung: index, teilbereich: item.teilbereich }));
  await sortierenPerRpc(
    'strategie_items_sortieren',
    { p_items: zeilen, p_mit_teilbereich: true },
    () => einzelnPatchen('strategie_items', zeilen, 'Fehler beim Aktualisieren der Sortierung/Teilbereich:')
  );
}
