// castingRealtime.js
// Live-Updates der Casting-Tabelle: Was die andere Seite (Kunde oder Team) speichert,
// erscheint ohne Neuladen. Ein Feld mit Fokus oder ungespeichertem Text behält
// den lokalen Stand, dessen Save schreibt danach ohnehin.

import { hasUnsavedTextEdit, rememberTextBaseline } from '../../core/table/textFieldBaseline.js';
import { plattformenDerEintraege } from './sourcingSpaltenSichtbarkeit.js';
import { getSourcingTabForItem } from './sourcingTabs.js';
import { subscribeAnfrageStand } from '../creator-anfrage/creatorAnfrageIndikator.js';
import { FORMATE, STORY_ZAHL_FELDER } from './castingFormate.js';

const IGNORED_KEYS = new Set(['updated_at']);
const NUMBER_DISPLAY_KEYS = new Set(['follower_instagram', 'follower_tiktok', ...STORY_ZAHL_FELDER]);
// Felder, deren Zelle mehr zeigt als den Input-Wert (Chip, Abruf-Button) oder aus
// denen andere Zellen rechnen (Prognose-CPM, Link-CTR).
const ROW_RENDER_KEYS = new Set([
  'link_instagram', 'link_tiktok', 'reichweite_story',
  ...FORMATE.flatMap(f => [f.preis, f.reichweite, f.klicks]).filter(Boolean)
]);

function sameValue(a, b) {
  if ((a ?? null) === (b ?? null)) return true;
  if (typeof a === 'number' || typeof b === 'number') return Number(a) === Number(b);
  return JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
}

export function changedKeys(item, row) {
  return Object.keys(row || {}).filter(k => !IGNORED_KEYS.has(k) && !sameValue(item?.[k], row[k]));
}

function isEditing(el) {
  return el === document.activeElement || hasUnsavedTextEdit(el);
}

function isTypingIn(root) {
  const active = document.activeElement;
  return !!(root && active && root.contains(active) && active.matches?.('input, textarea, select, [contenteditable="true"]'));
}

function flash(el) {
  el.classList.add('field-updated');
  setTimeout(() => el.classList.remove('field-updated'), 2000);
}

function patchField(detail, el, value) {
  if (el.type === 'checkbox') {
    const checked = !!value;
    if (el.checked === checked) return;
    el.checked = checked;
  } else if (NUMBER_DISPLAY_KEYS.has(el.dataset.field)) {
    detail.refreshNumberCell(el, value);
    rememberTextBaseline(el);
  } else {
    const text = value == null ? '' : String(value);
    if (el.value === text) return;
    el.value = text;
    rememberTextBaseline(el);
  }
  flash(el);
}

/**
 * Übernimmt eine geänderte Zeile in Item und DOM.
 * @returns {'missing'|'unchanged'|'applied'|'deferred'}
 */
export function applyCastingRowUpdate(detail, row) {
  const item = detail.items.find(i => i.id === row?.id);
  if (!item) return 'missing';
  const keys = changedKeys(item, row);
  if (!keys.length) return 'unchanged';

  const rowEl = detail._q(`.item-row[data-item-id="${row.id}"]`);
  const plattformenVorher = plattformenDerEintraege(detail.items).join();
  const tabVorher = getSourcingTabForItem(item);
  let needsRow = false;
  for (const key of keys) {
    // Tabelle und offener Detail-Drawer zeigen dieselben Felder.
    const fields = [...document.querySelectorAll(`[data-item-id="${row.id}"][data-field="${key}"]`)];
    if (fields.some(isEditing)) continue;
    item[key] = row[key];
    const inputs = fields.filter(f => f.matches('input, textarea, select'));
    if (!inputs.length || ROW_RENDER_KEYS.has(key)) needsRow = true;
    inputs.forEach(el => patchField(detail, el, row[key]));
  }

  // Reiterwechsel (Status, abgelehnt / absage): Tabelle + Zaehler nachziehen
  if (getSourcingTabForItem(item) !== tabVorher) {
    return rerenderUnlessTyping(detail) ? 'applied' : 'deferred';
  }
  if (!needsRow || !rowEl) return 'applied';
  // Erster Link einer Plattform: deren Zeilen erscheinen in allen Zeilen und im Kopf
  if (plattformenDerEintraege(detail.items).join() !== plattformenVorher) {
    return rerenderUnlessTyping(detail) ? 'applied' : 'deferred';
  }
  if (isTypingIn(rowEl)) return 'deferred';
  detail.refreshItemRow(row.id);
  return 'applied';
}

/** Neue oder gelöschte Zeilen ändern Reihenfolge und Zähler: ganze Tabelle neu. */
export function rerenderUnlessTyping(detail) {
  const table = detail._q('.table-container');
  if (isTypingIn(table)) return false;
  detail.rerenderTable();
  return true;
}

/**
 * Abo der Einträge, eigenen Spalten und Creator-Anfragen eines Castings.
 * @returns {() => void} Cleanup
 */
export function subscribeCastingRealtime(detail, { loadItems } = {}) {
  if (!window.supabase?.channel || !detail.listeId) return () => {};
  const listeId = detail.listeId;
  const onItem = (payload) => handleCastingRealtime(detail, payload, { loadItems })
    .catch(err => console.warn('Casting-Realtime fehlgeschlagen:', err));

  const channel = window.supabase
    .channel(`casting-items-${listeId}`)
    .on('postgres_changes', {
      event: 'INSERT', schema: 'public', table: 'creator_auswahl_items',
      filter: `creator_auswahl_id=eq.${listeId}`
    }, onItem)
    .on('postgres_changes', {
      event: 'UPDATE', schema: 'public', table: 'creator_auswahl_items',
      filter: `creator_auswahl_id=eq.${listeId}`
    }, onItem)
    // DELETE laesst sich nicht nach Nicht-PK-Spalten filtern. Fremde IDs fallen
    // in handleCastingRealtime raus.
    .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'creator_auswahl_items' }, onItem)
    .subscribe();
  const releaseValues = detail.customColumns.subscribeValues({
    root: () => detail._getRoot(),
    onRerender: () => rerenderUnlessTyping(detail)
  });
  const releaseAnfrage = subscribeAnfrageStand(detail, () => rerenderUnlessTyping(detail));
  return () => {
    window.supabase.removeChannel(channel);
    releaseValues();
    releaseAnfrage();
  };
}

export async function handleCastingRealtime(detail, payload, { loadItems } = {}) {
  const type = payload?.eventType;
  if (type === 'UPDATE') {
    if (applyCastingRowUpdate(detail, payload.new) !== 'missing') return;
  }

  if (type === 'DELETE') {
    const id = payload.old?.id;
    if (!id || !detail.items.some(i => i.id === id)) return;
    detail.items = detail.items.filter(i => i.id !== id);
    detail.selectedItems?.delete?.(id);
    rerenderUnlessTyping(detail);
    return;
  }

  // INSERT oder UPDATE einer Zeile, die lokal fehlt: mit Joins nachladen.
  const id = payload?.new?.id;
  if (!id || detail.items.some(i => i.id === id) || !loadItems) return;
  const fresh = await loadItems();
  const known = new Set(detail.items.map(i => i.id));
  const added = (fresh || []).filter(i => !known.has(i.id));
  if (!added.length) return;
  detail.items = [...detail.items, ...added];
  rerenderUnlessTyping(detail);
}
