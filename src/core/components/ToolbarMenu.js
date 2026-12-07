import { icon } from '../icons/IconSystem.js';
import { escapeHtml } from '../format.js';
// ToolbarMenu.js
// Gemeinsame Toolbar-Bausteine fuer Tabellen-Detailseiten (Sourcing, Strategie, ...):
// Listen-Kopf (Logo + Name) links und Plus-Menue rechts. Das Plus-Menue ist ein
// ActionsDropdown (.actions-toggle + .actions-dropdown, siehe core/ActionsDropdown.js)
// im Live-Modus: Oeffnen, Positionieren, Animation und Schliessen uebernimmt das
// Portal, die Eintraege behalten ihre Listener. Eigene Zeilen (Schalter, Eingaben)
// werden als fertiges HTML in itemsHtml durchgereicht.

const PLUS_ICON = `
  ${icon('plus-lg')}`;

/** Toggle für Overflow-Menüs mit sonstigen Aktionen. Plus steht für „anlegen“. */
export const OVERFLOW_ICON = icon('ellipsis-horizontal');

/** Logo + Listenname fuer den linken Block der Compact-Toolbar. */
export function renderToolbarListenKopf({ name = '', logoUrl = '', logoAlt = 'Logo' } = {}) {
  let logoHtml = '';
  if (logoUrl) {
    const safeUrl = window.validatorSystem?.sanitizeUrl(logoUrl) ?? logoUrl;
    if (safeUrl) {
      logoHtml = `
        <img src="${escapeHtml(safeUrl)}"
             alt="${escapeHtml(logoAlt)}"
             title="${escapeHtml(logoAlt)}"
             class="toolbar-entity-logo"
             loading="lazy" />`;
    }
  }

  return `
    <div class="toolbar-listen-kopf">
      ${logoHtml}
      ${name ? `<span class="toolbar-listen-name">${escapeHtml(name)}</span>` : ''}
    </div>`;
}

/** `data` wird zu data-Attributen: { action: 'x', id: 1 } ergibt data-action="x" data-id="1". */
export function renderToolbarMenuItem({ id, label, icon = '', title = '', active = false, danger = false, data = {} } = {}) {
  const dataAttrs = Object.entries(data).map(([key, wert]) => ` data-${key}="${escapeHtml(wert)}"`).join('');
  return `
    <button type="button" class="action-item${active ? ' active' : ''}${danger ? ' action-danger' : ''}"${id ? ` id="${escapeHtml(id)}"` : ''} role="menuitem"${title ? ` title="${escapeHtml(title)}"` : ''}${dataAttrs}>
      ${icon}
      ${escapeHtml(label)}
    </button>`;
}

/** Zwischenüberschrift einer Gruppe im Menü, wie im Konto-Menü der Navigation. */
export function renderToolbarMenuTitel(text) {
  return `<div class="action-section-title">${escapeHtml(text)}</div>`;
}

// Abschnitt, den die Seite an jedes Menü mit `sektion` hängt (Produktion: Name, Budget, Löschen).
// Die Seite setzt ihn beim Aufbau der Topbar, clearHeaderPageActions leert ihn beim Routenwechsel.
let seitenAbschnitt = '';

export function setToolbarMenuSeitenAbschnitt(html) {
  seitenAbschnitt = html || '';
}

/** Eigene Einträge unter `sektion`, danach der Seitenabschnitt. Ohne Seitenabschnitt bleibt alles beim Alten. */
function mitSeitenAbschnitt(itemsHtml, sektion) {
  if (!sektion || !seitenAbschnitt) return itemsHtml;
  const eigene = itemsHtml.trim() ? `${renderToolbarMenuTitel(sektion)}${itemsHtml}<div class="action-separator"></div>` : '';
  return `${eigene}${seitenAbschnitt}`;
}

/**
 * @param {string} [sektion] Titel der eigenen Einträge. Nur mit Sektion hängt die Seite ihren Abschnitt an.
 * @param {string} [className] Zusatzklasse am Container
 * @param {string} [toggleClass] Optik des Auslösers, z. B. 'mdc-btn mdc-btn--ghost' für Teilen mit Text
 */
export function renderToolbarMenu({ toggleId, toggleTitle = 'Weitere Aktionen', toggleIcon = PLUS_ICON, itemsHtml = '', badgeHtml = '', sektion = '', className = '', toggleClass = 'toolbar-menu-toggle' } = {}) {
  return `
    <div class="toolbar-menu actions-dropdown-container${className ? ` ${className}` : ''}" data-menu-live>
      <button type="button" class="${toggleClass} actions-toggle"${toggleId ? ` id="${escapeHtml(toggleId)}"` : ''} aria-expanded="false" aria-haspopup="true" title="${escapeHtml(toggleTitle)}" aria-label="${escapeHtml(toggleTitle)}">
        ${toggleIcon}
        ${badgeHtml}
      </button>
      <div class="actions-dropdown" role="menu">
        ${mitSeitenAbschnitt(itemsHtml, sektion)}
      </div>
    </div>`;
}
