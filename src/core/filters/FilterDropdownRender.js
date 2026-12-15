// FilterDropdownRender.js
// HTML-Rendering für Dropdown-Shell, Filter-Chips und Submenu-Inhalte.

import { iconRegistry } from '../actions/IconRegistry.js';
import { loadSelectOptions } from './FilterDropdownSelectOptions.js';
import { icon } from '../../core/icons/IconSystem.js';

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
        <button type="button" class="filter-dropdown-toggle${toggleClass ? ` ${toggleClass}` : ''}" aria-expanded="false" aria-label="${toggleLabel}">
          ${iconRegistry.get('filter')}
          <span>${toggleLabel}</span>
          ${hasActiveFilters ? `<span class="filter-count-badge">${activeFilterCount}</span>` : ''}
        </button>

        <div class="active-filters" id="active-filters-${entityType}">
          ${renderActiveFilters(ctx, entityType)}
        </div>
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
// Filter-Chips
// ---------------------------------------------------------------------------

function chipHtml(filterId, label, displayValue) {
  return `
    <span class="filter-chip" data-filter-id="${filterId}">
      <span class="filter-chip-label">${label}: ${displayValue}</span>
      <button class="filter-chip-remove" data-filter-id="${filterId}" aria-label="Filter entfernen">
        ×
      </button>
    </span>
  `;
}

function resetButtonHtml(entityType) {
  return `
    <button class="mdc-btn mdc-btn--secondary filter-reset-all" data-entity-type="${entityType}">
      Alle zurücksetzen
    </button>
  `;
}

export async function renderActiveFiltersAsync(ctx, entityType) {
  const instance = ctx.instances.get(entityType);
  if (!instance || instance.activeFilters.size === 0) return '';

  const chips = [];
  for (const [filterId, filterValue] of instance.activeFilters.entries()) {
    const filterConfig = instance.config.filters.find(f => f.id === filterId);
    if (!filterConfig) continue;

    const cacheKey = `${filterId}:${typeof filterValue === 'object' ? JSON.stringify(filterValue) : filterValue}`;
    let displayValue;

    if (instance.labelCache?.has(cacheKey)) {
      displayValue = instance.labelCache.get(cacheKey);
    } else {
      displayValue = await ctx.formatFilterValue(filterConfig, filterValue);
      if (!instance.labelCache) instance.labelCache = new Map();
      instance.labelCache.set(cacheKey, displayValue);
    }

    chips.push(chipHtml(filterId, filterConfig.label, displayValue));
  }

  if (chips.length > 0) chips.push(resetButtonHtml(entityType));
  return chips.join('');
}

export function renderActiveFilters(ctx, entityType) {
  const instance = ctx.instances.get(entityType);
  if (!instance || instance.activeFilters.size === 0) return '';

  const chips = [];
  instance.activeFilters.forEach((filterValue, filterId) => {
    const filterConfig = instance.config.filters.find(f => f.id === filterId);
    if (!filterConfig) return;

    const cacheKey = `${filterId}:${typeof filterValue === 'object' ? JSON.stringify(filterValue) : filterValue}`;
    const cachedLabel = instance.labelCache?.get(cacheKey);
    const displayValue = cachedLabel || ctx.formatFilterValueSync(filterConfig, filterValue);

    chips.push(chipHtml(filterId, filterConfig.label, displayValue));
  });

  if (chips.length > 0) chips.push(resetButtonHtml(entityType));
  return chips.join('');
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
