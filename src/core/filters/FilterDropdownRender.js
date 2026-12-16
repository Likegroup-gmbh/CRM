// FilterDropdownRender.js
// HTML-Rendering für Dropdown-Shell und Submenu-Inhalte. Aktive Filter stehen als
// Tags im Filter-Button (core/filterColumn/filterTags.js), wie in der Filterspalte.

import { iconRegistry } from '../actions/IconRegistry.js';
import { loadSelectOptions } from './FilterDropdownSelectOptions.js';
import { icon } from '../../core/icons/IconSystem.js';
import { renderFilterTrigger } from '../filterColumn/filterTags.js';

// ---------------------------------------------------------------------------
// Dropdown-Shell
// ---------------------------------------------------------------------------

export function renderDropdown(ctx, entityType, config) {
  const activeFilterCount = ctx.getActiveFilterCount(entityType);
  const hasActiveFilters = activeFilterCount > 0;
  const { toggleLabel = 'Filter hinzufügen', toggleClass = '' } = ctx.callbacks?.get(entityType) || {};

  return `
    <div class="filter-dropdown-container" data-entity-type="${entityType}">
      <div class="filter-row">
        ${renderFilterTrigger(entityType, `
          <button type="button" class="filter-dropdown-toggle filter-trigger__toggle${toggleClass ? ` ${toggleClass}` : ''}" aria-expanded="false">
            ${iconRegistry.get('filter')}
            <span class="filter-trigger__label">${toggleLabel}</span>
            ${hasActiveFilters ? `<span class="filter-count-badge">${activeFilterCount}</span>` : ''}
          </button>`)}
      </div>

      <div class="filter-dropdown">
        <div class="filter-dropdown-header">
          <span class="filter-dropdown-title">Filter auswählen</span>
          <button class="filter-dropdown-close" aria-label="Schließen">
            ${icon('x-mark')}
          </button>
        </div>
        <div class="filter-dropdown-body">
          ${renderFilterOptions(config.filters, new Set(Object.keys(ctx.getActiveFilters(entityType) || {})))}
        </div>
      </div>
    </div>
  `;
}

function renderFilterOption(filter) {
  return `
    <div class="filter-option" data-filter-id="${filter.id}" data-filter-type="${filter.type}">
      <span class="filter-option-label">${filter.label}</span>
      ${icon('chevron-right')}
    </div>
  `;
}

export function renderFilterOptions(filters, activeIds = new Set()) {
  if (!filters || filters.length === 0) {
    return '<div class="filter-dropdown-empty">Keine Filter verfügbar</div>';
  }

  const primary = filters.filter(filter => !filter.advanced);
  const advanced = filters.filter(filter => filter.advanced);
  const expanded = advanced.some(filter => activeIds.has(filter.id));

  let html = primary.map(renderFilterOption).join('');
  if (advanced.length === 0) return html;

  html += `
    <button type="button" class="filter-advanced-toggle" aria-expanded="${expanded ? 'true' : 'false'}">
      ${expanded ? 'Weniger anzeigen' : 'Mehr anzeigen'}
    </button>
    <div class="filter-advanced-options${expanded ? ' show' : ''}">
      ${advanced.map(renderFilterOption).join('')}
    </div>
  `;
  return html;
}

// ---------------------------------------------------------------------------
// Submenu
// ---------------------------------------------------------------------------

function escAttr(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;');
}

export function renderFilterControl(filterConfig, currentValue, options) {
  return renderSubmenuInputHtml(filterConfig, currentValue, options);
}

function renderSubmenuInputHtml(filterConfig, currentValue, options) {
  switch (filterConfig.type) {
    case 'text':
      return `
        <input type="text" class="filter-submenu-input"
               data-filter-id="${escAttr(filterConfig.id)}"
               placeholder="${escAttr(filterConfig.placeholder || 'Suchen...')}"
               value="${escAttr(currentValue || '')}" autocomplete="off">
      `;

    case 'select': {
      const optionsHtml = options.map(opt => {
        const value = opt.value || opt.id || '';
        const label = opt.label || opt.name || opt.value || 'Unbekannt';
        const selected = currentValue === value ? 'selected' : '';
        return `<option value="${escAttr(value)}" ${selected}>${escAttr(label)}</option>`;
      }).join('');

      return `
        <select class="filter-submenu-select" data-filter-id="${escAttr(filterConfig.id)}">
          <option value="">${escAttr(filterConfig.emptyLabel || 'Bitte wählen...')}</option>
          ${optionsHtml}
        </select>
      `;
    }

    case 'multiSelect': {
      const searchHtml = filterConfig.searchable
        ? `<input type="search" class="filter-submenu-input" data-filter-search="${escAttr(filterConfig.id)}" placeholder="${escAttr(filterConfig.placeholder || 'Suchen...')}" autocomplete="off">`
        : '';
      const checkboxesHtml = options.map(opt => {
        const value = opt.value || opt.id;
        const label = opt.label || opt.name;
        const checked = Array.isArray(currentValue) && currentValue.includes(value) ? 'checked' : '';
        return `
          <label class="filter-checkbox-option">
            <input type="checkbox" value="${escAttr(value)}"
                   data-filter-id="${escAttr(filterConfig.id)}" ${checked}>
            <span>${escAttr(label)}</span>
          </label>
        `;
      }).join('');

      return `${searchHtml}<div class="filter-submenu-checkboxes">${checkboxesHtml}</div>`;
    }

    case 'date':
      return `
        <input type="date" class="filter-submenu-input"
               data-filter-id="${escAttr(filterConfig.id)}"
               value="${escAttr(currentValue || '')}">
      `;

    case 'dateRange': {
      const dateFrom = currentValue?.from || '';
      const dateTo = currentValue?.to || '';
      return `
        <div class="filter-range-inputs">
          <label class="filter-range-label">Von:</label>
          <input type="date" class="filter-submenu-input"
                 data-filter-id="${escAttr(filterConfig.id)}" data-range="from" value="${escAttr(dateFrom)}">
          <label class="filter-range-label">Bis:</label>
          <input type="date" class="filter-submenu-input"
                 data-filter-id="${escAttr(filterConfig.id)}" data-range="to" value="${escAttr(dateTo)}">
        </div>
      `;
    }

    case 'number':
      return `
        <input type="number" class="filter-submenu-input"
               data-filter-id="${escAttr(filterConfig.id)}"
               placeholder="${escAttr(filterConfig.placeholder || 'Zahl eingeben...')}"
               min="${escAttr(filterConfig.min || 0)}"
               max="${escAttr(filterConfig.max || '')}"
               step="${escAttr(filterConfig.step || 1)}"
               value="${escAttr(currentValue || '')}">
      `;

    case 'numberRange': {
      const numMin = currentValue?.min ?? '';
      const numMax = currentValue?.max ?? '';
      return `
        <div class="filter-range-inputs">
          <label class="filter-range-label">Min:</label>
          <input type="number" class="filter-submenu-input"
                 data-filter-id="${escAttr(filterConfig.id)}" data-range="min"
                 min="${escAttr(filterConfig.min || 0)}" step="${escAttr(filterConfig.step || 1)}"
                 placeholder="${escAttr(filterConfig.min || 0)}" value="${escAttr(numMin)}">
          <label class="filter-range-label">Max:</label>
          <input type="number" class="filter-submenu-input"
                 data-filter-id="${escAttr(filterConfig.id)}" data-range="max"
                 max="${escAttr(filterConfig.max || '')}" step="${escAttr(filterConfig.step || 1)}"
                 placeholder="${escAttr(filterConfig.max || '')}" value="${escAttr(numMax)}">
        </div>
      `;
    }

    case 'boolean': {
      const boolValue = currentValue === true ? 'true' : currentValue === false ? 'false' : '';
      return `
        <select class="filter-submenu-select" data-filter-id="${escAttr(filterConfig.id)}">
          <option value="">Alle</option>
          <option value="true" ${boolValue === 'true' ? 'selected' : ''}>Ja</option>
          <option value="false" ${boolValue === 'false' ? 'selected' : ''}>Nein</option>
        </select>
      `;
    }

    default:
      return '<p class="text-muted">Unbekannter Filter-Typ</p>';
  }
}

export async function renderFilterSubmenu(ctx, filterConfig, entityType) {
  const currentValue = ctx.instances.get(entityType)?.activeFilters.get(filterConfig.id);

  let options = [];
  if (filterConfig.type === 'select' || filterConfig.type === 'multiSelect') {
    options = await loadSelectOptions(ctx, entityType, filterConfig);
  }

  const inputHtml = renderSubmenuInputHtml(filterConfig, currentValue, options);

  return `
    <div class="filter-submenu-header">
      <span class="filter-submenu-title">${filterConfig.label}</span>
    </div>
    <div class="filter-submenu-body">
      ${inputHtml}
    </div>
    <div class="filter-submenu-footer">
      <button class="mdc-btn filter-submenu-apply mdc-btn--secondary">Anwenden</button>
    </div>
  `;
}
