// ColumnRegistry.js
// Single Source of Truth fuer alle Spalten-Definitionen der Kooperationstabelle.
// Feste Spalten + Custom Columns, Reihenfolge, Visibility.

import { VIDEO_FEEDBACK_FIELDS } from '../../../core/VideoFeedbackBuckets.js';

// Feste Spalten in Default-Reihenfolge.
// `id` = CSS-Klasse (col-*), `dataCol` = Resize-Handle-Referenz
const DEFAULT_COLUMNS = [
  { id: 'col-nr', label: 'Nr', dataCol: '0', configurable: false },
  { id: 'col-creator', label: 'Creator', dataCol: '1', configurable: false },
  { id: 'col-status', label: 'Status', dataCol: '1b', configurable: true },
  { id: 'col-vertrag', label: 'Vertrag', dataCol: '4', configurable: true },
  { id: 'col-produkt', label: 'Produkt', dataCol: '13', configurable: true },
  { id: 'col-content-format', label: 'Content-Format', dataCol: '10f', configurable: true },
  { id: 'col-anzahl-videos', label: 'Anzahl gebuchter Videos', dataCol: '1e', configurable: true },
  { id: 'col-video-name', label: 'Videoname', dataCol: '18b', configurable: true },
  { id: 'col-ek-video', label: 'EK', dataCol: '10a', configurable: true },
  { id: 'col-vk-video', label: 'VK', dataCol: '10b', configurable: true },
  { id: 'col-extra-kosten', label: 'Extrakosten', dataCol: '1d', configurable: true },
  { id: 'col-idee-strategie', label: 'Konzept', dataCol: '11b', configurable: true },
  { id: 'col-skript', label: 'Skript', dataCol: '11c', configurable: true },
  { id: 'col-video-content-deadline', label: 'Content-Abgabe', dataCol: '10e', configurable: true },
  { id: 'col-posting-datum', label: 'Posting-Datum', dataCol: '29', configurable: true },
  { id: 'col-upload-feedback', label: 'Upload & Feedback', dataCol: '19c', configurable: true },
  { id: 'col-freigabe', label: 'Finale Content-Freigabe', dataCol: '26', configurable: true },
  { id: 'col-link-live', label: 'Live-Link', dataCol: '29b', configurable: true },
  // Ab hier standardmäßig ausgeblendet (DEFAULT_HIDDEN_COLUMNS)
  { id: 'col-koop-name', label: 'Kooperation', dataCol: '1a', configurable: true },
  { id: 'col-tags', label: 'Tags', dataCol: '1c', configurable: true },
  { id: 'col-nutzungsrechte', label: 'Nutzungsrechte', dataCol: '5', configurable: true },
  { id: 'col-start-datum', label: 'Erstellt', dataCol: '6', configurable: true },
  { id: 'col-video-nr', label: 'Video-Nr', dataCol: '10', configurable: true },
  { id: 'col-video-script-deadline', label: 'Script Deadline', dataCol: '10d', configurable: true },
  { id: 'col-video-typ', label: 'Typ', dataCol: '10c', configurable: true },
  { id: 'col-thema', label: 'Thema', dataCol: '11', configurable: true },
  { id: 'col-organic-paid', label: 'Content/Art (alt)', dataCol: '12', configurable: true },
  { id: 'col-lieferadresse', label: 'Lieferadresse', dataCol: '14', configurable: true },
  { id: 'col-telefon', label: 'Telefonnummer', dataCol: '14b', configurable: true },
  { id: 'col-paket-tracking', label: 'Tracking', dataCol: '15', configurable: true },
  { id: 'col-drehort', label: 'Drehort', dataCol: '16', configurable: true },
  { id: 'col-link-skript', label: 'Link Skript / Briefing', dataCol: '17', configurable: true },
  { id: 'col-skript-freigegeben', label: 'Skript freigegeben', dataCol: '18', configurable: true },
  { id: 'col-link-content', label: 'Content', dataCol: '19', configurable: true },
  { id: 'col-stills', label: 'Stills', dataCol: '19b', configurable: true },
  ...VIDEO_FEEDBACK_FIELDS.map((slot, idx) => ({
    id: slot.colClass,
    label: slot.label,
    dataCol: String(20 + idx),
    configurable: true,
    feedbackSlot: slot
  })),
  { id: 'col-caption', label: 'Caption', dataCol: '27', configurable: true },
  { id: 'col-finale-version', label: 'Finale Version', dataCol: '28', configurable: true },
  { id: 'col-stats-views', label: 'Views', dataCol: '29c', configurable: true },
  { id: 'col-stats-likes', label: 'Likes', dataCol: '29d', configurable: true },
  { id: 'col-stats-comments', label: 'Kommentare', dataCol: '29e', configurable: true },
  { id: 'col-actions', label: 'Aktionen', dataCol: '30', configurable: false }
];

const BUILTIN_MAP = new Map(DEFAULT_COLUMNS.map(c => [c.id, c]));

// Ohne Eintrag ausgeblendet. Sichtbar nur mit `show:${id}` in hidden_columns,
// damit eine leere Liste sie nicht wieder aufblendet.
const DEFAULT_HIDDEN_COLUMNS = new Set([
  'col-koop-name', 'col-tags', 'col-nutzungsrechte', 'col-start-datum', 'col-video-nr',
  'col-video-script-deadline', 'col-video-typ', 'col-thema', 'col-organic-paid',
  'col-lieferadresse', 'col-telefon', 'col-paket-tracking', 'col-drehort', 'col-link-skript',
  'col-skript-freigegeben', 'col-link-content', 'col-stills',
  ...VIDEO_FEEDBACK_FIELDS.map(slot => slot.colClass),
  'col-caption', 'col-finale-version', 'col-stats-views', 'col-stats-likes', 'col-stats-comments'
]);

// Lesen aus kooperation_post, das Kunden per RLS nicht sehen.
export const TEAM_ONLY_COLUMNS = new Set(['col-link-live', 'col-stats-views', 'col-stats-likes', 'col-stats-comments']);

// Vertrag, EK und Extrakosten: Kunden nie, auch nicht über "Tabelle anpassen".
// VK (col-vk-video) ist der Preis des Kunden und bleibt sichtbar (nur lesend).
const KUNDE_HIDDEN_COLUMNS = new Set(['col-vertrag', 'col-nutzungsrechte', 'col-ek-video', 'col-extra-kosten', 'col-actions']);

// EK ist Kalkulation: nur Rollen mit Preisrecht (Team, Investor), nie Kunden.
const PREISRECHT_COLUMNS = new Set(['col-ek-video']);

export function showColumnKey(colId) {
  return `show:${colId}`;
}

export function isColumnPreferredVisible(colId, hiddenColumns) {
  const list = hiddenColumns || [];
  if (DEFAULT_HIDDEN_COLUMNS.has(colId)) return list.includes(showColumnKey(colId));
  return !list.includes(colId);
}

export function setColumnPreferredVisible(hiddenColumns, colId, visible) {
  const showKey = showColumnKey(colId);
  const list = (hiddenColumns || []).filter(id => id !== colId && id !== showKey);
  if (DEFAULT_HIDDEN_COLUMNS.has(colId)) {
    list.push(visible ? showKey : colId);
    return list;
  }
  if (!visible) list.push(colId);
  return list;
}

const CUSTOM_COL_PREFIX = 'custom:';

export function getDefaultColumnIds() {
  return DEFAULT_COLUMNS.map(c => c.id);
}

export function getBuiltinColumn(colId) {
  return BUILTIN_MAP.get(colId) || null;
}

export function isCustomColumnId(colId) {
  return typeof colId === 'string' && colId.startsWith(CUSTOM_COL_PREFIX);
}

export function extractCustomColumnUuid(colId) {
  return colId.slice(CUSTOM_COL_PREFIX.length);
}

export function makeCustomColumnId(uuid) {
  return `${CUSTOM_COL_PREFIX}${uuid}`;
}

/**
 * Liefert alle Spalten in der richtigen Reihenfolge.
 * Mischt feste und Custom Columns basierend auf der gespeicherten column_order.
 */
export function getOrderedColumns(store) {
  const customColumns = store?.customColumns || [];
  const savedOrder = store?.columnOrder;

  if (!savedOrder || savedOrder.length === 0) {
    return buildDefaultOrderWithCustom(customColumns);
  }

  const result = [];
  const usedIds = new Set();

  for (const colId of savedOrder) {
    if (isCustomColumnId(colId)) {
      const uuid = extractCustomColumnUuid(colId);
      const cc = customColumns.find(c => c.id === uuid);
      if (cc) {
        result.push(toColumnEntry(cc));
        usedIds.add(colId);
      }
    } else {
      const builtin = BUILTIN_MAP.get(colId);
      if (builtin) {
        result.push({ ...builtin, isCustom: false });
        usedIds.add(colId);
      }
    }
  }

  // Feste Spalten die nicht in savedOrder waren (z.B. neu hinzugefuegt):
  // an ihrer Default-Position einfuegen (direkt hinter dem naechsten
  // vorangehenden Default-Nachbarn), damit Header und hart codierte
  // Body-Zellen zusammenpassen.
  for (let defIdx = 0; defIdx < DEFAULT_COLUMNS.length; defIdx++) {
    const col = DEFAULT_COLUMNS[defIdx];
    if (usedIds.has(col.id)) continue;

    let insertIdx = -1;
    for (let prev = defIdx - 1; prev >= 0; prev--) {
      const prevIdx = result.findIndex(c => c.id === DEFAULT_COLUMNS[prev].id);
      if (prevIdx >= 0) {
        insertIdx = prevIdx + 1;
        break;
      }
    }
    if (insertIdx < 0) {
      const actionsIdx = result.findIndex(c => c.id === 'col-actions');
      insertIdx = actionsIdx >= 0 ? actionsIdx : result.length;
    }
    result.splice(insertIdx, 0, { ...col, isCustom: false });
    usedIds.add(col.id);
  }

  // Custom Columns die nicht in savedOrder waren (neu angelegt)
  for (const cc of customColumns) {
    const ccId = makeCustomColumnId(cc.id);
    if (!usedIds.has(ccId)) {
      const actionsIdx = result.findIndex(c => c.id === 'col-actions');
      if (actionsIdx >= 0) {
        result.splice(actionsIdx, 0, toColumnEntry(cc));
      } else {
        result.push(toColumnEntry(cc));
      }
    }
  }

  return result;
}

function buildDefaultOrderWithCustom(customColumns) {
  const result = DEFAULT_COLUMNS.map(c => ({ ...c, isCustom: false }));

  if (customColumns.length === 0) return result;

  // Custom Columns vor "Aktionen" einfuegen
  const actionsIdx = result.findIndex(c => c.id === 'col-actions');
  const insertIdx = actionsIdx >= 0 ? actionsIdx : result.length;
  const sorted = [...customColumns].sort((a, b) => (a.position ?? 0) - (b.position ?? 0));

  for (let i = 0; i < sorted.length; i++) {
    result.splice(insertIdx + i, 0, toColumnEntry(sorted[i]));
  }

  return result;
}

function toColumnEntry(customCol) {
  return {
    id: makeCustomColumnId(customCol.id),
    uuid: customCol.id,
    label: customCol.name,
    dataCol: `cc-${customCol.id.slice(0, 8)}`,
    configurable: true,
    isCustom: true,
    fieldType: customCol.field_type,
    entityType: customCol.entity_type,
    visibleForKunden: customCol.visible_for_kunden,
    editableByKunden: Boolean(customCol.visible_for_kunden && customCol.editable_by_kunden),
    dropdownOptions: customCol._dropdownOptions || []
  };
}

/**
 * Soll diese Spalte sichtbar sein?
 * Zentralisiert die Logik aus isColumnVisibleForCustomer.
 */
export function isColumnVisible(colId, hiddenColumns, isKunde) {
  // Nr, Creator und Status immer sichtbar
  if (colId === 'col-nr' || colId === 'col-creator' || colId === 'col-status') return true;

  if (isKunde && (KUNDE_HIDDEN_COLUMNS.has(colId) || TEAM_ONLY_COLUMNS.has(colId))) return false;
  if (PREISRECHT_COLUMNS.has(colId) && window.canSeePricing?.() === false) return false;

  // Aktionen/Vertrag sind Write-UI: view-only Rollen (Investor) sehen sie nicht
  const canEdit = window.permissionSystem?.canEdit('kooperation') ?? false;
  if ((colId === 'col-actions' || colId === 'col-vertrag') && !canEdit) return false;

  // Aktionen immer fuer Nicht-Kunden sichtbar
  if (colId === 'col-actions') return true;

  return isColumnPreferredVisible(colId, hiddenColumns);
}

/**
 * Liefert die konfigurierbaren Spalten fuer den VisibilityDrawer.
 */
export function getConfigurableColumns(store) {
  return getOrderedColumns(store).filter(c => c.configurable);
}

const LOCKED_HEAD = ['col-nr', 'col-creator'];
const LOCKED_TAIL = 'col-actions';

/**
 * Volle Spaltenreihenfolge fuer die Kooperationstabelle.
 * Nr und Creator bleiben vorne, Aktionen hinten. Dazwischen steht die
 * Reihenfolge aus dem Drawer "Tabelle anpassen".
 */
export function orderWithMovableSequence(store, movableIds) {
  const full = getOrderedColumns(store).map(col => col.id);
  const head = LOCKED_HEAD.filter(id => full.includes(id));
  const tail = full.includes(LOCKED_TAIL) ? [LOCKED_TAIL] : [];
  const movable = (movableIds || []).filter(id => full.includes(id));
  const placed = new Set([...head, ...tail, ...movable]);
  const rest = full.filter(id => !placed.has(id));
  return [...head, ...movable, ...rest, ...tail];
}

/**
 * Baut ein neues columnOrder-Array wenn eine Custom Column hinzugefuegt wird.
 * Fuegt vor col-actions ein.
 */
export function buildColumnOrderWithNewCustom(currentOrder, customColumnId) {
  const ccId = makeCustomColumnId(customColumnId);
  const order = currentOrder && currentOrder.length > 0
    ? [...currentOrder]
    : getDefaultColumnIds();

  const actionsIdx = order.indexOf('col-actions');
  if (actionsIdx >= 0) {
    order.splice(actionsIdx, 0, ccId);
  } else {
    order.push(ccId);
  }
  return order;
}

/**
 * Entfernt eine Custom Column aus dem columnOrder-Array.
 */
export function removeFromColumnOrder(currentOrder, customColumnId) {
  const ccId = makeCustomColumnId(customColumnId);
  if (!currentOrder) return null;
  return currentOrder.filter(id => id !== ccId);
}

export { DEFAULT_COLUMNS, CUSTOM_COL_PREFIX };
