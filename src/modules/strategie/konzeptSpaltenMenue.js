// konzeptSpaltenMenue.js
// Spalten-Menü der Konzept-Tabelle (Button „Spalten“ im Flow, sonst ⋯ › Tabelle anpassen).
// Creator steht fest oben (nur ein-/ausblenden). Auswahl, # und Aktionen
// tauchen nicht auf. Öffnet sofort, der frische Stand lädt im Hintergrund.

import { STRATEGIE_FIXED_COLUMNS, fixedColumnHiddenKey, isFixedColumnVisible } from './strategieColumns.js';
import { baueStrategieSpaltenfolge, fixedKeyAusId, fixedSpaltenId } from './strategieSpaltenfolge.js';
import { SpaltenMenue } from '../../core/table/SpaltenMenue.js';
import { istSichtbar as eintragSichtbar, sichtbarkeitsPatch } from '../../core/table/spaltenSichtbarkeit.js';
import { entitySpaltenPflege } from '../../core/customColumns/entitySpaltenPflege.js';
import { makeCustomColumnId } from '../../core/customColumns/entityColumnUtils.js';

const CREATOR = fixedSpaltenId('creator');

export function konzeptSpaltenEintraege({ columnOrder = null, customColumns = null }) {
  const labels = new Map(STRATEGIE_FIXED_COLUMNS.map(col => [fixedSpaltenId(col.key), col.label]));
  const eigeneIds = new Map();
  for (const col of customColumns?.getOrderedColumns?.() || []) {
    const id = makeCustomColumnId(col.id);
    labels.set(id, col.name);
    eigeneIds.set(id, col.id);
  }
  const beweglich = baueStrategieSpaltenfolge({ columnOrder, customColumnIds: [...eigeneIds.keys()] })
    .filter(id => labels.has(id))
    .map(id => ({ id, label: labels.get(id), eigeneId: eigeneIds.get(id) || null }));
  return [{ id: CREATOR, label: labels.get(CREATOR), beweglich: false }, ...beweglich];
}

export function erstelleKonzeptSpaltenMenue(detail) {
  const istSichtbar = (id) => {
    const fixedKey = fixedKeyAusId(id);
    if (fixedKey) return isFixedColumnVisible(detail.hiddenColumns, fixedKey, detail.columnContext());
    return eintragSichtbar(detail.hiddenColumns, id);
  };
  return new SpaltenMenue({
    spalten: () => konzeptSpaltenEintraege({ columnOrder: detail.columnOrder, customColumns: detail.customColumns }),
    istSichtbar,
    onToggle: (id, sichtbar) => {
      const fixedKey = fixedKeyAusId(id);
      return detail.saveColumnVisibility(sichtbarkeitsPatch(fixedKey ? fixedColumnHiddenKey(fixedKey) : id, sichtbar));
    },
    onReihenfolge: async (ids) => {
      await detail.saveColumnOrder(ids);
      detail.rerenderItemsTable();
    },
    pflege: detail.customColumns?.dataLoader ? entitySpaltenPflege(detail.customColumns) : null,
    onSpaltenGeaendert: () => detail.rerenderItemsTable()
  });
}
