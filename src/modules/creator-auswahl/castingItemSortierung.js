// Reihenfolge, Kategorie und "nicht umsetzen" der Casting-Einträge (Drag & Drop, Kategorien-Drawer).

import { einzelnPatchen, sortierenPerRpc } from '../../core/sortierRpc.js';

/** Sortierung mehrerer Items aktualisieren */
export async function updateItemsSortierung(items) {
  const zeilen = items.map((item, index) => ({ id: item.id, sortierung: index }));
  await sortierenPerRpc(
    'creator_auswahl_items_sortieren',
    { p_items: zeilen, p_mit_kategorie: false },
    () => einzelnPatchen('creator_auswahl_items', zeilen, 'Fehler beim Aktualisieren der Sortierung:')
  );
}

/** Sortierung und Kategorie mehrerer Items aktualisieren */
export async function updateItemsSortierungWithKategorie(items) {
  const zeilen = items.map((item, index) => ({
    id: item.id,
    sortierung: index,
    kategorie: item.kategorie ?? null,
    nicht_umsetzen: item.nicht_umsetzen === true
  }));
  await sortierenPerRpc(
    'creator_auswahl_items_sortieren',
    { p_items: zeilen, p_mit_kategorie: true },
    () => einzelnPatchen('creator_auswahl_items', zeilen, 'Fehler beim Aktualisieren der Sortierung/Kategorie:')
  );
}
