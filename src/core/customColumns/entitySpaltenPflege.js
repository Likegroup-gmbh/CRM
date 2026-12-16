// entitySpaltenPflege.js
// Spaltenpflege der einstufigen Tabellen (Casting, Konzept, Masterliste) für das
// Spalten-Formular. Schreibt über den EntityCustomColumnsManager und hält dessen
// columns und order nach. Keine Ebene, kein „Kunde darf ausfüllen“.

import { makeCustomColumnId, parseOrderEntry } from './entityColumnUtils.js';

export const ENTITY_FELDTYPEN = ['text', 'link', 'date', 'boolean', 'dropdown', 'number'];

async function reihenfolgeSpeichern(manager) {
  try {
    await manager.dataLoader.saveColumnOrder(manager.order);
  } catch (error) {
    console.error('Spalten-Reihenfolge speichern fehlgeschlagen:', error);
    window.toastSystem?.show('Reihenfolge konnte nicht gespeichert werden', 'error');
  }
}

/** @param {import('./EntityCustomColumnsManager.js').EntityCustomColumnsManager} manager */
export function entitySpaltenPflege(manager) {
  const spalte = (id) => manager.columns.find(col => col.id === id) || null;
  return {
    typen: ENTITY_FELDTYPEN,
    ebenen: null,
    kundeFuellt: false,
    spalte,

    async anlegen({ name, field_type, visible_for_kunden = false }) {
      const col = await manager.dataLoader.createColumn({ name, field_type, visible_for_kunden });
      manager.columns.push(col);
      manager.order.push(makeCustomColumnId(col.id));
      await reihenfolgeSpeichern(manager);
      return col;
    },

    async speichern(id, patch) {
      await manager.dataLoader.updateColumn(id, patch);
      Object.assign(spalte(id) || {}, patch);
    },

    async loeschen(id) {
      await manager.dataLoader.deleteColumn(id);
      const index = manager.columns.findIndex(col => col.id === id);
      if (index >= 0) manager.columns.splice(index, 1);
      const eintrag = makeCustomColumnId(id);
      const position = manager.order.findIndex(e => parseOrderEntry(e)?.id === eintrag);
      if (position >= 0) {
        manager.order.splice(position, 1);
        await reihenfolgeSpeichern(manager);
      }
    },

    optionApi(spalteId) {
      return {
        hinzufuegen: (label) => manager.dataLoader.addDropdownOption(spalteId, label),
        loeschen: (optionId) => manager.dataLoader.deleteDropdownOption(optionId),
        aendern: (optionId, patch) => manager.dataLoader.updateDropdownOption(optionId, patch)
      };
    }
  };
}
