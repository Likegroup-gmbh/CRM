// Filter und Sortierungen der Personas einer Linie (Produktionsflow, Tab Personas).
// Nur Spalten der Tabelle; was bei allen Personas gleich ist, blendet usableFilters aus.

import { createEmbedTableFilter } from '../../core/list/embedTableFilter.js';
import { optionsFromRows } from '../../core/filterColumn/filterRows.js';
import { acceptedProduktLinks } from '../../core/ui/tableVerknuepfungen.js';

export const PERSONA_FILTER_KEY = 'persona';

const zahl = (raw) => (raw == null || raw === '' || !Number.isFinite(Number(raw)) ? null : Number(raw));

/** Altersspanne der Persona überschneidet die gesuchte. */
function alterPasst(persona, { min, max } = {}) {
  const von = zahl(persona.alter_von) ?? zahl(persona.alter_bis);
  const bis = zahl(persona.alter_bis) ?? von;
  if (von == null) return false;
  return (zahl(min) == null || bis >= zahl(min)) && (zahl(max) == null || von <= zahl(max));
}

const marken = (persona) => (persona.marken || [])
  .map((eintrag) => eintrag?.marke)
  .filter((marke) => marke?.id)
  .map((marke) => ({ value: marke.id, label: marke.markenname || 'Unbekannt' }));

const produkte = (persona) => acceptedProduktLinks(persona.produkte).map((link) => ({ value: link.id, label: link.label }));

export function personaFilterDefs(rows = []) {
  return [
    {
      id: 'oberbegriff', label: 'Oberbegriff', type: 'multiSelect',
      options: optionsFromRows(rows, (persona) => persona.oberbegriff),
      get: (persona) => persona.oberbegriff
    },
    {
      id: 'unternehmen', label: 'Unternehmen', type: 'multiSelect',
      options: optionsFromRows(rows, (persona) => (persona.unternehmen?.id
        ? { value: persona.unternehmen.id, label: persona.unternehmen.firmenname || 'Unbekannt' }
        : null)),
      get: (persona) => persona.unternehmen?.id || persona.unternehmen_id
    },
    {
      id: 'marke', label: 'Marken', type: 'multiSelect',
      options: optionsFromRows(rows, marken),
      get: (persona) => marken(persona).map((marke) => marke.value)
    },
    {
      id: 'alter', label: 'Alter', type: 'numberRange',
      get: (persona) => [persona.alter_von, persona.alter_bis],
      match: alterPasst
    },
    {
      id: 'geschlecht', label: 'Geschlecht', type: 'multiSelect',
      options: optionsFromRows(rows, (persona) => persona.geschlecht),
      get: (persona) => persona.geschlecht
    },
    {
      id: 'region', label: 'Region', type: 'multiSelect',
      options: optionsFromRows(rows, (persona) => persona.wohnort_region),
      get: (persona) => persona.wohnort_region
    },
    {
      id: 'produkt', label: 'Produkte', type: 'multiSelect',
      options: optionsFromRows(rows, produkte),
      get: (persona) => produkte(persona).map((produkt) => produkt.value)
    },
    {
      id: 'skript', label: 'Mit Skript', type: 'boolean',
      get: (persona) => (persona.skripte || []).length > 0
    },
    {
      id: 'erstellt', label: 'Erstellt', type: 'dateRange',
      get: (persona) => persona.created_at
    }
  ];
}

export const PERSONA_FILTER_GROUPS = Object.freeze([
  { id: 'basic', label: 'Persona', expanded: true, filters: ['oberbegriff', 'alter', 'geschlecht', 'region'] },
  { id: 'zuordnung', label: 'Zuordnung', expanded: true, filters: ['unternehmen', 'marke', 'produkt', 'skript', 'erstellt'] }
]);

export function personaSorts() {
  return [
    { id: 'name', label: 'Name, A–Z', get: (persona) => persona.name },
    { id: 'oberbegriff', label: 'Oberbegriff, A–Z', get: (persona) => persona.oberbegriff },
    { id: 'neu', label: 'Neueste zuerst', type: 'date', direction: 'desc', get: (persona) => persona.created_at }
  ];
}

export function createPersonaTableFilter() {
  return createEmbedTableFilter({
    key: PERSONA_FILTER_KEY,
    defs: personaFilterDefs,
    groups: PERSONA_FILTER_GROUPS,
    sorts: personaSorts(),
    defaultSort: 'name'
  });
}
