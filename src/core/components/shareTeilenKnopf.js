// shareTeilenKnopf.js
// Der eine Teilen-Knopf aller Seiten. Seiten rendern nur renderTeilenKnopf(...); ein einmaliger,
// delegierter Listener öffnet das Teilen-Dropdown. Keine Seite bindet eigene Teilen-Klicks.
// Ressourcen mit Vorarbeit (Skript-Paket: erst anlegen) melden einen Adapter an.

import { renderSeitenButton } from './SeitenButton.js';
import { renderToolbarMenuItem } from './ToolbarMenu.js';
import { icon } from '../icons/IconSystem.js';
import { regelFuer } from '../../modules/share/shareKonfig.js';

const ADAPTER = new Map();
let gebunden = false;
let oeffner = null;

/**
 * @param {{ entityType: string, entityId?: string, entityName?: string, label?: string,
 *   variant?: 'ghost'|'secondary'|'main', id?: string, title?: string, attrs?: Record<string, string> }} opts
 * @returns {string} leer für Externe und unbekannte Ressourcen
 */
export function renderTeilenKnopf({ entityType, entityId = '', entityName = '', label = 'Teilen', variant = 'ghost', id = '', title = '', attrs = {} }) {
  if (typeof window === 'undefined' || !window.isInternal?.() || !regelFuer(entityType)) return '';
  return renderSeitenButton({
    label,
    icon: 'teilen',
    variant,
    id,
    title: title || 'Zugang per Link teilen',
    attrs: {
      ...attrs,
      'data-share-open': '',
      'data-entity-type': entityType,
      'data-entity-id': entityId,
      'data-entity-name': entityName,
      'aria-haspopup': 'dialog',
      'aria-expanded': 'false',
    },
  });
}

/**
 * Teilen als Eintrag eines ⋯-Menüs. Das Menü schließt beim Klick, darum hängt das Dropdown
 * am Menü-Knopf (`anker`: Selektor, z. B. '#btn-sourcing-toolbar-menu').
 */
export function renderTeilenMenuEintrag({ entityType, entityId = '', entityName = '', anker, id = '', label = 'Teilen', data = {} }) {
  if (typeof window === 'undefined' || !window.isInternal?.() || !regelFuer(entityType)) return '';
  return renderToolbarMenuItem({
    id,
    label,
    icon: icon('teilen'),
    title: 'Zugang per Link teilen',
    data: {
      ...data,
      'share-open': '',
      'share-anker': anker,
      'entity-type': entityType,
      'entity-id': entityId,
      'entity-name': entityName,
    },
  });
}

/**
 * Adapter für Ressourcen, die vor dem Teilen etwas vorbereiten müssen.
 * `vorbereiten(knopf)` → { entityId, entityName?, startRechte?, vorschlaege?, createExtra?, resendExtra?, … }
 * oder null (abbrechen). Alles Zurückgegebene landet im Kontext des Dropdowns.
 * `zusatz` (optional): { titel, label(ctx), onKlick(anker, ctx, popover) } als Zeile im Formular.
 */
export function registriereTeilenAdapter(entityType, adapter) {
  ADAPTER.set(entityType, adapter);
}

export function teilenAdapter(entityType) {
  return ADAPTER.get(entityType) || null;
}

/** Einmal beim Start: `oeffnen({ anker, knopf, ausMenue, entityType, entityId, entityName })` übernimmt das Dropdown. */
export function bindTeilenKnoepfe(oeffnen) {
  oeffner = oeffnen;
  if (gebunden || typeof document === 'undefined') return;
  gebunden = true;
  document.addEventListener('click', (e) => {
    const knopf = e.target.closest?.('[data-share-open]');
    if (!knopf || knopf.disabled || !window.isInternal?.()) return;
    e.preventDefault();
    const menueKnopf = knopf.dataset.shareAnker ? document.querySelector(knopf.dataset.shareAnker) : null;
    oeffner?.({
      anker: menueKnopf || knopf,
      knopf,
      ausMenue: Boolean(menueKnopf),
      entityType: knopf.dataset.entityType,
      entityId: knopf.dataset.entityId || '',
      entityName: knopf.dataset.entityName || '',
    });
  });
}
