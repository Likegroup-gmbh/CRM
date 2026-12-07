// strategieToolbarActions.js
// Konzept-Toolbar, geteilt in Ansicht (Filter) und Aktionen (Vorschlag | Hinzufügen | Overflow).
// Eingebettet im Produktionsflow landet die Ansicht in der Titelzeile, die Aktionen in der Topbar.

import { OVERFLOW_ICON, renderToolbarMenu, renderToolbarMenuItem } from '../../core/components/ToolbarMenu.js';
import { icon } from '../../core/icons/IconSystem.js';

const SHARE_ICON = `
  <svg xmlns="http://www.w3.org/2000/svg" fill="currentColor" viewBox="0 0 256 256">
    <path d="M229.66,109.66l-48,48a8,8,0,0,1-11.32-11.32L204.69,112H165a88,88,0,0,0-85.23,66,8,8,0,0,1-15.5-4A103.94,103.94,0,0,1,165,96h39.71L170.34,61.66a8,8,0,0,1-11.32-11.32l48,48A8,8,0,0,1,229.66,109.66ZM192,208H40V88a8,8,0,0,0-16,0V216a8,8,0,0,0,8,8H192a8,8,0,0,0,0-16Z"></path>
  </svg>`;

/** @param {import('./StrategieDetail.js').StrategieDetail} detail */
export function renderKonzeptViewTools(detail) {
  return detail.tableFilter?.renderToggle() || '';
}

/** @param {import('./StrategieDetail.js').StrategieDetail} detail */
export function renderKonzeptActions(detail) {
  if (!detail.canEdit && !detail.canCreate) return '';
  const verknuepft = !!detail.strategie?.creator_auswahl_id;

  const primary = detail.canEdit ? `
          <button type="button" class="mdc-btn" id="btn-open-add-drawer">
            ${icon('plus-lg', { className: 'icon-16' })}
            Hinzufügen
          </button>
    ` : '';
  const menu = detail.canEdit ? renderToolbarMenu({
    toggleId: 'btn-strategie-toolbar-menu',
    toggleIcon: OVERFLOW_ICON,
    sektion: 'Konzepte',
    itemsHtml: `
              ${renderToolbarMenuItem({ id: 'btn-share-strategie', title: 'Liste per E-Mail teilen', icon: SHARE_ICON, label: 'Teilen' })}
              ${renderToolbarMenuItem({ id: 'btn-strategie-casting-link', title: verknuepft ? 'Casting-Verknüpfung lösen' : 'Casting verknüpfen', icon: icon('link'), label: verknuepft ? 'Casting lösen' : 'Casting verknüpfen' })}
              ${renderToolbarMenuItem({ id: 'btn-manage-kategorien', title: 'Kategorien verwalten', icon: icon('tag'), label: 'Kategorien' })}
              ${renderToolbarMenuItem({ id: 'btn-strategie-detail-column-visibility', title: 'Spaltenreihenfolge und Sichtbarkeit', icon: icon('adjustments-horizontal'), label: 'Tabelle anpassen' })}
            `
  }) : '';

  return `
          <div id="videoidee-vorschlag-block"></div>
          ${primary}
          ${menu}
    `;
}
