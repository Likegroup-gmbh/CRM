// strategieGruppen.js
// Gruppierung der Konzepte nach Kategorie (teilbereich) für Tabelle, Drawer und Sortierung.

import { splitVideoideeVorschlaege } from './videoideeVorschlag.js';

export const OHNE_KATEGORIE = 'Ohne Kategorie';

export function groupItemsByTeilbereich(items) {
  const groups = {};
  let globalIndex = 0;

  items.forEach(item => {
    const teilbereich = item.teilbereich || OHNE_KATEGORIE;
    if (!groups[teilbereich]) {
      groups[teilbereich] = [];
    }
    groups[teilbereich].push({ ...item, globalIndex: globalIndex++ });
  });

  return groups;
}

function stripGroupMeta(list) {
  return (list || []).map(({ globalIndex, ...item }) => item);
}

/**
 * Anzeigereihenfolge der Gruppen: definierte Kategorien (auch leer),
 * dann Kategorien, die nur an Videos stehen, dann Ohne Kategorie.
 */
export function anzeigeKategorien(groupedItems, definierteKategorien = []) {
  const known = new Set([...(definierteKategorien || []), OHNE_KATEGORIE]);
  const orphans = Object.keys(groupedItems || {}).filter((name) => !known.has(name));
  const alle = [...(definierteKategorien || []), ...orphans];
  if (!alle.includes(OHNE_KATEGORIE)) alle.push(OHNE_KATEGORIE);
  return alle;
}

/**
 * Schreibt Items in die Anzeigereihenfolge der Tabelle:
 * definierte Kategorien → Orphans → Ohne Kategorie.
 */
export function reorderStrategieItemsByKategorien(items, orderedKategorien) {
  const { vorschlaege, rest } = splitVideoideeVorschlaege(items);
  const groups = groupItemsByTeilbereich(rest);
  const known = new Set([...orderedKategorien, OHNE_KATEGORIE]);
  const result = [...vorschlaege];

  for (const kategorie of orderedKategorien) {
    result.push(...stripGroupMeta(groups[kategorie]));
  }
  for (const kategorie of Object.keys(groups).filter(k => !known.has(k))) {
    result.push(...stripGroupMeta(groups[kategorie]));
  }
  result.push(...stripGroupMeta(groups[OHNE_KATEGORIE]));

  return result.map((item, index) => ({ ...item, sortierung: index }));
}
