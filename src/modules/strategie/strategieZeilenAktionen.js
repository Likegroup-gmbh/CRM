// strategieZeilenAktionen.js
// ⋯-Menü einer Konzept-Zeile (Team mit Edit-Recht) und das Nachziehen des Menüs,
// ohne die Zeile neu zu zeichnen. Die Klicks behandelt StrategieDetailTableEvents.

import { escapeAttr } from '../../core/VideoUploadUtils.js';
import { icon } from '../../core/icons/IconSystem.js';
import { actionState } from '../../core/actions/actionState.js';
import { produktionStartChecks } from '../kooperation/produktionStart.js';
import { isVideoideeVorschlag } from './videoideeVorschlag.js';
import { isFixedColumnVisible } from './strategieColumns.js';

export function renderVorschlagActions(item) {
  return `
          <div class="actions-dropdown-container" data-entity-type="videoidee_vorschlag">
            <button class="actions-toggle" aria-expanded="false" aria-label="Aktionen">
              ${icon('dots-vertical-filled')}
            </button>
            <div class="actions-dropdown">
              <a href="#" class="action-item" data-action="uebernehmen-vorschlag" data-id="${item.id}">
                ${icon('check-bold')}
                Übernehmen
              </a>
              <a href="#" class="action-item action-danger" data-action="verwerfen-vorschlag" data-id="${item.id}">
                ${window.ActionsDropdown?.getHeroIcon('delete') || icon('trash')}
                Verwerfen
              </a>
            </div>
          </div>
  `;
}

function renderKundenadaptionAction(item) {
  const vorgabe = String(item.umsetzungsvorgabe || '').trim();
  const transkript = String(item.transkript || '').trim();
  const disabled = !vorgabe || !transkript;
  const title = !vorgabe
    ? 'Zuerst die Umsetzungsvorgabe setzen'
    : (!transkript ? 'Zuerst das Transkript abwarten' : 'Kundenadaption neu generieren');
  return `
                <a href="#" class="action-item${disabled ? ' action-disabled' : ''}"
                  data-action="generiere-kundenadaption" data-id="${item.id}"
                  ${disabled ? 'aria-disabled="true"' : ''}
                  title="${escapeAttr(title)}">
                  ${icon('sparkles')}
                  Neu generieren
                </a>
  `;
}

function renderProduktionStartAction(item) {
  const state = actionState(produktionStartChecks(item));
  if (state.mode === 'hidden') return '';
  const disabled = state.mode === 'disabled';
  const title = disabled ? state.title : 'Produktion starten';
  return `
              <a href="#" class="action-item${disabled ? ' action-disabled' : ''}"
                data-action="start-produktion" data-id="${item.id}"
                ${disabled ? 'aria-disabled="true"' : ''}
                title="${escapeAttr(title)}">
                ${icon('rocket')}
                Produktion starten
              </a>
  `;
}

function renderSkriptFreigabeAction(item) {
  const kannFreigeben = !item.nicht_umsetzen;
  const aktiv = !!item.skript_freigabe;
  const disabled = !aktiv && !kannFreigeben;
  const title = aktiv
    ? 'Skript-Freigabe zurücknehmen'
    : (item.nicht_umsetzen
      ? 'Zuerst „Nicht umsetzen“ deaktivieren'
      : 'Für Skript freigeben');

  return `
              <a href="#" class="action-item${disabled ? ' action-disabled' : ''}"
                data-action="toggle-skript-freigabe" data-id="${item.id}"
                ${disabled ? 'aria-disabled="true"' : ''}
                title="${escapeAttr(title)}">
                ${icon('skript-freigabe')}
                ${aktiv ? 'Skript-Freigabe zurücknehmen' : 'Für Skript freigeben'}
              </a>
  `;
}

/** Freigeben steht in der Spalte Entscheidung; im Menü nur, wenn die Spalte ausgeblendet ist. */
function entscheidungSichtbar(detail) {
  return isFixedColumnVisible(detail?.hiddenColumns || [], 'entscheidung', detail?.columnContext?.() || null);
}

export function renderItemActions(detail, item) {
  return `
          <div class="actions-dropdown-container" data-entity-type="strategie_item">
            <button class="actions-toggle" aria-expanded="false" aria-label="Aktionen">
              ${icon('dots-vertical-filled')}
            </button>
            <div class="actions-dropdown">
              <a href="#" class="action-item" data-action="edit-item" data-id="${item.id}">
                ${window.ActionsDropdown?.getHeroIcon('edit') || ''}
                Bearbeiten
              </a>
              <a href="#" class="action-item" data-action="add-hook-variante" data-id="${item.id}">
                ${icon('plus')}
                Hook-Variante hinzufügen
              </a>
              <a href="#" class="action-item" data-action="connect-creator" data-id="${item.id}">
                ${icon('user-add')}
                ${item.creator_auswahl_item_id ? 'Creator ändern' : 'Creator verbinden'}
              </a>
              <a href="#" class="action-item" data-action="connect-produkt" data-id="${item.id}">
                ${icon('cube')}
                ${item.produkt_id ? 'Produkt ändern' : 'Produkt verbinden'}
              </a>
              ${item.video_link ? `
                <a href="#" class="action-item" data-action="reprocess-item" data-id="${item.id}">
                  ${window.ActionsDropdown?.getHeroIcon('refresh') || ''}
                  Neu verarbeiten
                </a>
                ${renderKundenadaptionAction(item)}
              ` : ''}
              ${entscheidungSichtbar(detail) ? '' : renderSkriptFreigabeAction(item)}
              ${renderProduktionStartAction(item)}
              <div class="action-separator"></div>
              <a href="#" class="action-item action-danger" data-action="delete-item" data-id="${item.id}">
                ${window.ActionsDropdown?.getHeroIcon('delete') || ''}
                Löschen
              </a>
            </div>
          </div>
  `;
}

export function findItemRow(detail, itemId) {
  const selector = `.strategie-items-table tr.item-row[data-item-id="${itemId}"]`;
  return detail._q?.(selector) || document.querySelector(selector);
}

/**
 * Nur das Aktionsmenü der Zeile neu bauen, plus ein offenes Portal derselben
 * Zeile. Textfelder bleiben stehen.
 */
export function refreshItemActions(detail, itemId) {
  if (!detail || itemId == null) return false;
  const item = detail.items?.find(i => i.id === itemId);
  const row = findItemRow(detail, itemId);
  const dropdown = row?.querySelector('.actions-dropdown');
  if (!item || !dropdown) return false;

  const html = isVideoideeVorschlag(item)
    ? renderVorschlagActions(item)
    : renderItemActions(detail, item);
  const next = document.createElement('div');
  next.innerHTML = html;
  const fresh = next.querySelector('.actions-dropdown');
  if (!fresh) return false;

  dropdown.innerHTML = fresh.innerHTML;

  const toggle = row.querySelector('.actions-toggle');
  const portal = document.querySelector('.actions-dropdown-portal');
  if (portal && toggle && portal._sourceToggle === toggle) {
    portal.innerHTML = fresh.innerHTML;
  }
  return true;
}
