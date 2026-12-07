// Filter und Sortierungen der Produkte einer Linie (Produktionsflow, Tab Produkte).
// Nur Spalten der Tabelle; Personas und Skripte so, wie die Zeile sie für die Linie
// zeigt (ProduktList.verknuepfungenFuerLinie). Was bei allen Produkten gleich ist,
// blendet usableFilters aus.

import { createEmbedTableFilter } from '../../core/list/embedTableFilter.js';
import { optionsFromRows } from '../../core/filterColumn/filterRows.js';
import { ProduktService } from './ProduktService.js';

export const PRODUKT_FILTER_KEY = 'produkt';

/** Preisspanne des Produkts überschneidet die gesuchte. */
function preisPasst(produkt, { min, max } = {}) {
  const von = ProduktService.toNumber(produkt.preis_von) ?? ProduktService.toNumber(produkt.preis_bis);
  const bis = ProduktService.toNumber(produkt.preis_bis) ?? von;
  const untergrenze = ProduktService.toNumber(min);
  const obergrenze = ProduktService.toNumber(max);
  if (von == null) return false;
  return (untergrenze == null || bis >= untergrenze) && (obergrenze == null || von <= obergrenze);
}

const marken = (produkt) => (produkt.marken || [])
  .map((eintrag) => eintrag?.marke)
  .filter((marke) => marke?.id)
  .map((marke) => ({ value: marke.id, label: marke.markenname || 'Unbekannt' }));

/** @param {{ verknuepfungenFuerLinie: Function }} list */
export function produktFilterDefs(list, rows = []) {
  const personas = (produkt) => list.verknuepfungenFuerLinie(produkt).personas.map((link) => ({ value: link.id, label: link.label }));
  return [
    {
      id: 'unternehmen', label: 'Unternehmen', type: 'multiSelect',
      options: optionsFromRows(rows, (produkt) => (produkt.unternehmen?.id
        ? { value: produkt.unternehmen.id, label: produkt.unternehmen.firmenname || 'Unbekannt' }
        : null)),
      get: (produkt) => produkt.unternehmen?.id || produkt.unternehmen_id
    },
    {
      id: 'marke', label: 'Marken', type: 'multiSelect',
      options: optionsFromRows(rows, marken),
      get: (produkt) => marken(produkt).map((marke) => marke.value)
    },
    {
      id: 'preis', label: 'Preis (€)', type: 'numberRange',
      get: (produkt) => [produkt.preis_von, produkt.preis_bis],
      match: preisPasst
    },
    {
      id: 'varianten', label: 'Mit Varianten', type: 'boolean',
      get: (produkt) => (produkt.varianten || []).length > 0
    },
    {
      id: 'persona', label: 'Personas', type: 'multiSelect',
      options: optionsFromRows(rows, personas),
      get: (produkt) => personas(produkt).map((persona) => persona.value)
    },
    {
      id: 'skript', label: 'Mit Skript', type: 'boolean',
      get: (produkt) => list.verknuepfungenFuerLinie(produkt).skripte.length > 0
    },
    {
      id: 'erstellt', label: 'Erstellt', type: 'dateRange',
      get: (produkt) => produkt.created_at
    }
  ];
}

export const PRODUKT_FILTER_GROUPS = Object.freeze([
  { id: 'basic', label: 'Produkt', expanded: true, filters: ['unternehmen', 'marke', 'preis', 'varianten'] },
  { id: 'zuordnung', label: 'Zuordnung', expanded: true, filters: ['persona', 'skript', 'erstellt'] }
]);

export function produktSorts() {
  return [
    { id: 'name', label: 'Name, A–Z', get: (produkt) => produkt.name },
    { id: 'preis', label: 'Preis, günstigste zuerst', type: 'number', get: (produkt) => ProduktService.toNumber(produkt.preis_von) ?? ProduktService.toNumber(produkt.preis_bis) },
    { id: 'neu', label: 'Neueste zuerst', type: 'date', direction: 'desc', get: (produkt) => produkt.created_at }
  ];
}

export function createProduktTableFilter(list) {
  return createEmbedTableFilter({
    key: PRODUKT_FILTER_KEY,
    defs: (rows) => produktFilterDefs(list, rows),
    groups: PRODUKT_FILTER_GROUPS,
    sorts: produktSorts(),
    defaultSort: 'name'
  });
}
