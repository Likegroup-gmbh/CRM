// DirectQueryLoader.js
// Haupt-Data-Loader für dynamische Felder mit `field.table`-Konfiguration.
// Lädt Daten aus Supabase (mit Cache-Support für statische Tabellen)
// und markiert Edit-Mode selected-Werte (via ausgelagerter Helpers).
// Wird als Mixin in DynamicDataLoader eingesetzt, `this` = DynamicDataLoader.

import {
  applyEditModeSelectedForDirectQuery,
  applyBrancheJunctionSelected,
  applyRelationTableSelected
} from './EditModeSelectedHelper.js';
import { applyFinalisiertFilter } from '../../finalisiert.js';
import { loadAllCreators } from '../../creatorRows.js';
import { applyPrefillSelected } from './PrefillSelected.js';

const ORDER_BY_NAME = new Set([
  'branchen',
  'sprachen',
  'plattform_typen',
  'format_typen',
  'drehort_typen',
  'creator_type'
]);

function staticOrderColumn(table) {
  return ORDER_BY_NAME.has(table) ? 'name' : 'sort_order';
}

function applyPickerFinalFilter(query, field) {
  if (field.includeDrafts) return query;
  return applyFinalisiertFilter(query, field.table);
}

export async function loadDirectQueryOptions(field, form) {
  try {
    if (!field.table) {
      return [];
    }

    const staticTables = [
      'eu_laender',
      'positionen',
      'sprachen',
      'branchen',
      'kampagne_status',
      'plattform_typen',
      'format_typen',
      'format_anpassung_typen',
      'kampagne_art_typen',
      'drehort_typen',
      'creator_type',
      'mitarbeiter_klasse',
      'kampagne_paid_ziele_typen',
      'kampagne_organic_ziele_typen'
    ];

    let data;

    if (field.filterBy) {
      data = await loadFilteredByParent(field, form);
      if (data === null) return [];
    }
    else if (staticTables.includes(field.table) && !field.filter) {
      data = await this.cache.get(field.table, '*', staticOrderColumn(field.table));
    }
    else if (field.table === 'marke') {
      data = await loadMarkenWithAccessFilter(field);
    }
    else if (field.table === 'unternehmen') {
      data = await loadUnternehmenWithAccessFilter(field);
    }
    else {
      data = await loadGenericTable(field);
      if (data === null) return [];
    }

    const options = data.map(item => mapRowToOption(item, field));

    await applyPrefillSelected(form, field, options);
    await applyEditModeSelectedForDirectQuery(field, form, options);

    if (field.name === 'branche_id' && form.dataset.entityId && (form.dataset.entityType === 'unternehmen' || form.dataset.entityType === 'marke')) {
      await applyBrancheJunctionSelected(field, form, options);
    } else if (form.dataset.entityId && field.relationTable && field.relationField) {
      await applyRelationTableSelected(field, form, options);
    }

    if (form.dataset.entityType === 'kampagne' && form.dataset.isEditMode === 'true') {
      await this.loadKampagneDependentFieldsImproved(field, form, options);

      if (['unternehmen_id', 'marke_id', 'auftrag_id', 'ansprechpartner_id'].includes(field.name)) {
        setTimeout(() => {
          this.setKampagneFieldAsReadonly(field, form);
        }, 200);
      }
    }

    if (form.dataset.entityType === 'auftrag' && form.dataset.isEditMode === 'true') {
      await this.loadAuftragDependentFieldsImproved(field, form, options);
    }

    if (form.dataset.entityType === 'rechnung' && form.dataset.isEditMode === 'true') {
      await this.loadRechnungDependentFieldsImproved(field, form, options);
    }

    // Vorbelegung mit dem eingeloggten User, nur beim Anlegen und nur wenn nichts gewählt ist
    if (field.defaultCurrentUser && form.dataset.isEditMode !== 'true') {
      const currentUserId = window.currentUser?.id;
      if (currentUserId && !options.some(o => o.selected)) {
        const own = options.find(o => o.value === currentUserId);
        if (own) own.selected = true;
      }
    }

    if (field.type === 'phone' && field.defaultCountry && field.table === 'eu_laender') {
      const hasSelectedValue = options.some(o => o.selected);

      if (!hasSelectedValue) {
        const deutschlandOption = options.find(o =>
          o.label.includes('Deutschland') ||
          o.label.includes('Germany') ||
          o.label.includes('+49')
        );

        if (deutschlandOption) {
          deutschlandOption.selected = true;
        }
      }
    }

    return options;
  } catch (error) {
    console.error('❌ Fehler beim Laden der direkten Optionen:', error);
    return [];
  }
}

// Laden von Daten, die nach einem Parent-Feld gefiltert werden (field.filterBy)
// Gibt null zurück wenn kein Parent-Wert vorhanden (Caller soll [] zurückgeben).
async function loadFilteredByParent(field, form) {
  const parentField = form.querySelector(`[name="${field.filterBy}"]`);
  let parentValue = parentField?.value;

  if (!parentValue && form.dataset.isEditMode === 'true') {
    try {
      const editModeData = JSON.parse(form.dataset.editModeData || '{}');
      parentValue = editModeData[field.filterBy];
      if (parentValue) {
      }
    } catch (e) {
    }
  }

  if (!parentValue) {
    return null;
  }

  let filteredQuery = window.supabase
    .from(field.table)
    .select('*')
    .eq(field.filterBy, parentValue);

  filteredQuery = applyPickerFinalFilter(filteredQuery, field);

  const { data: filteredData, error } = await filteredQuery
    .order(field.displayField || 'name', { ascending: true });

  if (error) {
    console.error(`❌ Fehler beim Laden von ${field.table}:`, error);
    return [];
  }

  let data = filteredData || [];

  // Edit-Mode: Der bereits gespeicherte Vertrag kann eine abweichende kooperation_id
  // haben und faellt damit aus dem filterBy-Query. Ohne diese Option waere das Dropdown
  // leer und der Wert wuerde beim Speichern auf null gesetzt -> Vertrag entknuepft.
  // Deshalb den gespeicherten Vertrag immer als Option garantieren.
  if (field.table === 'vertraege' && field.name === 'vertrag_id' && form.dataset.isEditMode === 'true') {
    try {
      const editModeData = JSON.parse(form.dataset.editModeData || '{}');
      const existingVertragId = editModeData.vertrag_id;
      if (existingVertragId && !data.some(v => v.id === existingVertragId)) {
        const { data: existingVertrag } = await window.supabase
          .from(field.table)
          .select('*')
          .eq('id', existingVertragId)
          .single();
        if (existingVertrag) {
          data = [existingVertrag, ...data];
        }
      }
    } catch (e) {
      console.warn('⚠️ Konnte gespeicherten Vertrag nicht nachladen:', e?.message);
    }
  }

  return data;
}

// Marke-Tabelle mit Mitarbeiter-Berechtigungs-Filterung laden
async function loadMarkenWithAccessFilter(field) {
  const allowedMarkenIds = await window.getAllowedMarkenIds?.();

  let query = window.supabase
    .from('marke')
    .select('*')
    .order(field.displayField || 'markenname', { ascending: true });

  if (allowedMarkenIds !== null) {
    if (allowedMarkenIds.length === 0) {
      return [];
    }
    query = query.in('id', allowedMarkenIds);
    const result = await query;
    if (result.error) {
      console.error(`❌ Fehler beim Laden der Marken:`, result.error);
      return [];
    }
    return result.data || [];
  }

  const result = await query;
  if (result.error) {
    console.error(`❌ Fehler beim Laden der Marken:`, result.error);
    return [];
  }
  return result.data || [];
}

// Unternehmen-Tabelle mit Mitarbeiter-Berechtigungs-Filterung laden
async function loadUnternehmenWithAccessFilter(field) {
  const allowedUnternehmenIds = await window.getAllowedUnternehmenIds?.();

  let query = window.supabase
    .from('unternehmen')
    .select('*')
    .order(field.displayField || 'firmenname', { ascending: true });

  if (allowedUnternehmenIds !== null) {
    if (allowedUnternehmenIds.length === 0) {
      return [];
    }
    query = query.in('id', allowedUnternehmenIds);
    const result = await query;
    if (result.error) {
      console.error(`❌ Fehler beim Laden der Unternehmen:`, result.error);
      return [];
    }
    return result.data || [];
  }

  const result = await query;
  if (result.error) {
    console.error(`❌ Fehler beim Laden der Unternehmen:`, result.error);
    return [];
  }
  return result.data || [];
}

// Generische Tabelle laden (inkl. Benutzer-Filter, filterByKlasse, field.filter)
// Gibt null zurück wenn Fehler (Caller soll [] zurückgeben)
async function loadGenericTable(field) {
  if (field.table === 'creator') {
    try {
      return await loadAllCreators(window.supabase, {
        select: '*',
        refine: (query) => {
          const filtered = field.filter ? query.or(field.filter) : query;
          return applyPickerFinalFilter(filtered, field);
        }
      });
    } catch (error) {
      console.error('❌ Fehler beim Laden der Daten aus creator:', error);
      return null;
    }
  }

  let query = window.supabase
    .from(field.table)
    .select('*');

  if (field.table === 'eu_laender') {
    query = query.order('sort_order', { ascending: true });
  }

  if (field.table === 'benutzer') {
    query = query.neq('rolle', 'kunde').neq('rolle', 'gast').neq('rolle', 'archiv');

    if (field.filterByKlasse) {
      const klasseNames = Array.isArray(field.filterByKlasse)
        ? field.filterByKlasse
        : [field.filterByKlasse];

      const { data: klassenData, error: klassenError } = await window.supabase
        .from('mitarbeiter_klasse')
        .select('id')
        .in('name', klasseNames);

      if (!klassenError && klassenData && klassenData.length > 0) {
        const klassenIds = klassenData.map(k => k.id);
        query = query.or(`rolle.eq.admin,mitarbeiter_klasse_id.in.(${klassenIds.join(',')})`);
      } else {
        query = query.eq('rolle', 'admin');
      }
    }
  }

  if (field.filter) {
    query = query.or(field.filter);
  }

  query = applyPickerFinalFilter(query, field);

  const result = await query;

  if (result.error) {
    console.error(`❌ Fehler beim Laden der Daten aus ${field.table}:`, result.error);
    return null;
  }

  return result.data;
}

// Supabase-Row zu Option {value, label, description, isoCode?, vorwahl?} konvertieren
function mapRowToOption(item, field) {
  let label = 'Unbekannt';
  if (field.displayField) {
    if (field.displayField.includes(',')) {
      const fields = field.displayField.split(',').map(f => f.trim());
      const values = fields.map(f => item[f]).filter(Boolean);
      label = values.length > 0 ? values.join(' ') : 'Unbekannt';
    } else {
      label = item[field.displayField] || 'Unbekannt';
    }
  } else {
    label = item.name || 'Unbekannt';
  }

  const option = {
    value: item[field.valueField || 'id'],
    label: label,
    description: item.beschreibung || item.description
  };

  if (field.table === 'eu_laender') {
    option.isoCode = item.iso_code;
    option.vorwahl = item.vorwahl;
  }

  return option;
}
