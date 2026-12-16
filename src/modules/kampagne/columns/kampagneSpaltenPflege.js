// kampagneSpaltenPflege.js
// Spaltenpflege der Kooperationstabelle für das Spalten-Formular: schreibt eigene Spalten
// der Kampagne und hält Store und column_order nach. Ohne geladene Reihenfolge
// (spaltenStandUnsicher) steht eine neue Spalte vor „Aktionen“, gespeichert wird nichts.

import { CustomColumnDataLoader } from './CustomColumnDataLoader.js';
import { buildColumnOrderWithNewCustom, removeFromColumnOrder } from './ColumnRegistry.js';
import { EBENEN, FELDTYPEN } from '../../../core/customColumns/spaltenFeldtypen.js';

// Die Spalte selbst ist geschrieben. Scheitert nur die Reihenfolge, darf das Formular nicht
// „Fehler beim Anlegen“ melden, sonst legt ein zweiter Klick die Spalte doppelt an.
async function reihenfolgeSpeichern(kampagneId, store, order) {
  if (!order || store.spaltenStandUnsicher) return;
  try {
    await CustomColumnDataLoader.saveColumnOrder(kampagneId, order);
    store.setColumnOrder(order);
  } catch (error) {
    console.error('Spalten-Reihenfolge speichern fehlgeschlagen:', error);
    window.toastSystem?.show('Reihenfolge konnte nicht gespeichert werden', 'error');
  }
}

export function kampagneSpaltenPflege(kampagneId, store) {
  return {
    typen: FELDTYPEN.map(typ => typ.value),
    ebenen: EBENEN,
    kundeFuellt: true,

    spalte(id) {
      return store.customColumns.find(col => col.id === id) || null;
    },

    async anlegen(daten) {
      const col = await CustomColumnDataLoader.createColumn(kampagneId, daten);
      store.addCustomColumn(col);
      if (!store.spaltenStandUnsicher) {
        await reihenfolgeSpeichern(kampagneId, store, buildColumnOrderWithNewCustom(store.columnOrder, col.id));
      }
      return col;
    },

    async speichern(id, patch) {
      await CustomColumnDataLoader.updateColumn(id, patch);
      store.updateCustomColumn(id, patch);
    },

    async loeschen(id) {
      await CustomColumnDataLoader.deleteColumn(id);
      store.removeCustomColumn(id);
      await reihenfolgeSpeichern(kampagneId, store, removeFromColumnOrder(store.columnOrder, id));
    },

    optionApi(spalteId) {
      return {
        hinzufuegen: (label) => CustomColumnDataLoader.addDropdownOption(spalteId, label),
        loeschen: (optionId) => CustomColumnDataLoader.deleteDropdownOption(optionId),
        aendern: (optionId, patch) => CustomColumnDataLoader.updateDropdownOption(optionId, patch)
      };
    }
  };
}
