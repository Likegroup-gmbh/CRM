// Filterspalte: Sortierung oben, Filter in aufklappbaren Gruppen. Aktive Filter stehen als
// Tags im Filter-Button (filterTags.js).
// Genutzt von der Creator-Datenbank und den Tabellen in der Produktion.
// Ein Aufrufer liefert Filter, Gruppen, Sortierungen und reagiert auf onApply/onSort.

import { renderFilterControl } from '../filters/FilterDropdownRender.js';
import { bindFilterSelects, renderFilterSelect } from '../filters/FilterSelect.js';
import { icon } from '../icons/IconSystem.js';
import { isActive, paintFilterValues, readFiltersFromColumn } from './filterColumnValues.js';
import { bindFilterTags, renderFilterTrigger } from './filterTags.js';

export const NARROW_QUERY = '(max-width: 768px)';
const APPLY_DELAY_MS = 250;
const SELECT_TYPES = new Set(['select', 'multiSelect', 'boolean']);

function esc(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function isNarrow() {
  try {
    return window.matchMedia(NARROW_QUERY).matches;
  } catch {
    return false;
  }
}

export function columnStartsCollapsed(storageKey, { defaultCollapsed = false } = {}) {
  if (isNarrow()) return true;
  try {
    const stored = localStorage.getItem(storageKey);
    if (stored === 'true') return true;
    if (stored === 'false') return false;
  } catch { /* privat */ }
  return defaultCollapsed;
}

export function groupColumnFilters(filters, groups) {
  const byId = new Map(filters.map((filter) => [filter.id, filter]));
  const used = new Set();
  const sections = (groups || []).map((group) => {
    const items = (group.filters || []).map((id) => byId.get(id)).filter(Boolean);
    items.forEach((filter) => used.add(filter.id));
    return { id: group.id, label: group.label, expanded: group.expanded !== false, items };
  }).filter((section) => section.items.length);

  const rest = filters.filter((filter) => !used.has(filter.id));
  if (rest.length) {
    const basic = sections.find((section) => section.id === 'basic');
    if (basic) basic.items.push(...rest);
    else sections.unshift({ id: 'basic', label: 'Grundlagen', expanded: true, items: rest });
  }
  return sections;
}

export function countActiveByGroup(sections, values) {
  const counts = {};
  for (const section of sections) {
    counts[section.id] = section.items.filter((filter) => isActive(values?.[filter.id])).length;
  }
  return counts;
}

export function renderSortBlock(sorts, current, { name = 'filter-column-sort' } = {}) {
  if (!sorts?.length) return '';
  return `
    <div class="filter-column-sort">
      <div class="filter-column-field">
        <span class="filter-column-field__label">Sortieren nach</span>
        ${renderFilterSelect(
          { label: 'Sortieren nach', type: 'select', noEmpty: true },
          current,
          sorts.map((entry) => ({ value: entry.id, label: entry.label })),
          { name }
        )}
      </div>
    </div>
  `;
}

function renderField(values) {
  return (filter) => {
    const label = `<span class="filter-column-field__label">${esc(filter.label)}</span>`;
    if (SELECT_TYPES.has(filter.type)) {
      return `
        <div class="filter-column-field" data-field="${esc(filter.id)}">
          ${label}
          ${renderFilterSelect(filter, values[filter.id], filter.options || [])}
        </div>`;
    }
    return `
      <label class="filter-column-field" data-field="${esc(filter.id)}">
        ${label}
        ${renderFilterControl(filter, values[filter.id], filter.options || [])}
      </label>`;
  };
}

export function renderColumnBody(filters, groups, values = {}, { sorts = [], sort = '', sortName } = {}) {
  const sections = groupColumnFilters(filters, groups);
  const counts = countActiveByGroup(sections, values);
  const groupsHtml = sections.map((section) => `
    <details class="filter-column-group" data-group="${esc(section.id)}"${section.expanded ? ' open' : ''}>
      <summary>
        <span class="filter-column-group__title">${esc(section.label)}</span>
        <span class="filter-count-badge" data-group-count${counts[section.id] ? '' : ' hidden'}>${counts[section.id] || 0}</span>
        <span class="filter-column-group__chevron" aria-hidden="true">${icon('chevron-down')}</span>
      </summary>
      <div class="filter-column-group__body">
        ${section.items.map(renderField(values)).join('')}
      </div>
    </details>
  `).join('');

  return `
    ${renderSortBlock(sorts, sort, { name: sortName })}
    ${groupsHtml}
    <div class="filter-column__foot">
      <button type="button" class="mdc-btn mdc-btn--secondary filter-column-reset">Zurücksetzen</button>
    </div>
  `;
}

/**
 * Filter-Button (Paper „Filter & Sortierung“): gestrichelt, mit gesetzten Filtern durchgezogen.
 * Aktive Filter stehen als Tags im Button, ab drei mit „+N“ und Liste (filterTags.js).
 */
export function renderFilterToggle({ key, collapsed, label = 'Filter' }) {
  return renderFilterTrigger(key, `
    <button type="button" class="mdc-btn mdc-btn--sm mdc-btn--dashed filter-column-toggle filter-trigger__toggle" id="${esc(key)}-filter-toggle" aria-expanded="${collapsed ? 'false' : 'true'}" aria-controls="${esc(key)}-filter-column">
      ${icon('filter-horizontal')}
      <span class="filter-trigger__label">${esc(label)}</span>
      <span class="filter-count-badge" data-filter-total hidden></span>
    </button>`);
}

/** Sortierung | Filter nebeneinander, Trenner dazwischen. Ohne sortHtml nur der Filter-Button. */
export function renderFilterTools({ key, collapsed, label, sortHtml = '' }) {
  const filter = renderFilterToggle({ key, collapsed, label });
  if (!sortHtml) return filter;
  return `<span class="filter-tools">${sortHtml}<span class="filter-tools__trenner" aria-hidden="true"></span>${filter}</span>`;
}

export function renderFilterColumnAside({ key, title = 'Sortieren und Filtern' }) {
  return `
    <div class="filter-column-backdrop" data-action="close-filter-column"></div>
    <aside class="filter-column" id="${esc(key)}-filter-column" aria-label="${esc(title)}">
      <div class="filter-column__head">
        <span class="filter-column__title">${esc(title)}</span>
        <button type="button" class="filter-column__close" data-action="close-filter-column" aria-label="${esc(title)} schließen">${icon('x-mark')}</button>
      </div>
      <div class="filter-column__body" id="${esc(key)}-filter-column-body"></div>
    </aside>
  `;
}

export function paintCounts(root, sections, values, toggleBadge) {
  const counts = countActiveByGroup(sections, values);
  const total = Object.values(counts).reduce((sum, n) => sum + n, 0);
  root?.querySelectorAll('.filter-column-group[data-group]').forEach((group) => {
    const badge = group.querySelector('[data-group-count]');
    const n = counts[group.dataset.group] || 0;
    if (badge) {
      badge.textContent = String(n);
      badge.hidden = n === 0;
    }
  });
  if (toggleBadge) {
    toggleBadge.textContent = String(total);
    toggleBadge.hidden = total === 0;
    toggleBadge.closest('.filter-column-toggle')?.classList.toggle('is-active', total > 0);
  }
  return total;
}

/**
 * Verdrahtet eine gerenderte Spalte. Liefert renderChips() (Zähler und Tags) und setCollapsed().
 * @param {object} o
 * @param {Element} o.layout          Container mit Klasse is-column-collapsed
 * @param {Element} o.column          die <aside>
 * @param {Element} [o.toggle]        Button zum Auf- und Zuklappen, in der Hülle aus renderFilterTrigger
 * @param {string[]} [o.tagOrder]     Reihenfolge der Tags im Filter-Button, über Neuzeichnen geteilt
 * @param {Function} o.getValues      aktuelle Werte
 * @param {Function} o.onApply        (values) => void
 * @param {Function} [o.onSort]       (sortId) => void
 * @param {Function} [o.onReset]      () => void, Standard: alles leeren
 */
export function bindFilterColumn({
  layout, column, toggle = null, tagOrder = [], filters, sections,
  sortName = 'filter-column-sort', storageKey = '', defaultCollapsed = false, settle = null,
  getValues, onApply, onSort = null, onReset = null,
  isDestroyed = () => false, debounceMs = APPLY_DELAY_MS, signal
}) {
  let timer = null;
  let tags = null;
  const toggleBadge = () => toggle?.querySelector('[data-filter-total]') || null;
  const trigger = toggle?.closest('.filter-trigger') || null;

  const renderChips = async () => {
    const values = { ...getValues() };
    paintCounts(column, sections, values, toggleBadge());
    await tags?.render(values);
  };

  const setCollapsed = (collapsed, { persist = true } = {}) => {
    layout.classList.toggle('is-column-collapsed', collapsed);
    toggle?.setAttribute('aria-expanded', String(!collapsed));
    if (persist && storageKey && !isNarrow()) {
      try { localStorage.setItem(storageKey, String(collapsed)); } catch { /* privat */ }
    }
  };

  const apply = (values) => {
    onApply(values);
    renderChips();
  };

  const applyNow = () => apply(readFiltersFromColumn(column, filters, { settle }));

  const schedule = () => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      if (isDestroyed()) return;
      applyNow();
    }, debounceMs);
  };

  const reset = () => {
    if (onReset) {
      onReset();
      renderChips();
      return;
    }
    paintFilterValues(column, filters, {});
    apply({});
  };

  const removeOne = (id) => {
    const current = { ...getValues() };
    delete current[id];
    const next = settle ? settle(current) : current;
    paintFilterValues(column, filters, next);
    apply(next);
  };

  bindFilterSelects(column, { signal });

  column.addEventListener('input', (event) => {
    if (event.target.closest('[data-select-search]')) return;
    schedule();
  }, { signal });

  column.addEventListener('change', (event) => {
    if (event.target.name === sortName) {
      onSort?.(event.target.value);
      return;
    }
    if (event.target.closest('[data-select-search]')) return;
    schedule();
  }, { signal });

  toggle?.addEventListener('click', (event) => {
    event.preventDefault();
    setCollapsed(!layout.classList.contains('is-column-collapsed'), { persist: !isNarrow() });
  }, { signal });

  const onClick = (event) => {
    if (event.target.closest('[data-action="close-filter-column"]')) {
      event.preventDefault();
      setCollapsed(true, { persist: !isNarrow() });
      return;
    }
    if (event.target.closest('.filter-column-reset')) {
      event.preventDefault();
      reset();
    }
  };
  layout.addEventListener('click', onClick, { signal });

  // Tag oder Listeneintrag angeklickt: Spalte auf, Gruppe des Filters auf, Feld in den Blick
  const openField = (id) => {
    setCollapsed(false, { persist: !isNarrow() });
    if (!id) return;
    const field = column.querySelector(`[data-field="${String(id).replace(/["\\]/g, '\\$&')}"]`);
    const group = field?.closest('details');
    if (group) group.open = true;
    field?.scrollIntoView?.({ block: 'nearest' });
    field?.querySelector('button, input, select')?.focus({ preventScroll: true });
  };
  if (trigger) {
    tags = bindFilterTags({
      trigger, filters, order: tagOrder, onOpenField: openField, onRemove: removeOne, onReset: reset, signal
    });
  }

  try {
    const media = window.matchMedia(NARROW_QUERY);
    const onMedia = () => {
      if (media.matches) setCollapsed(true, { persist: false });
      else setCollapsed(columnStartsCollapsed(storageKey, { defaultCollapsed }), { persist: false });
    };
    media.addEventListener?.('change', onMedia);
    signal?.addEventListener('abort', () => media.removeEventListener?.('change', onMedia));
  } catch { /* ohne matchMedia */ }
  signal?.addEventListener('abort', () => clearTimeout(timer));

  return { renderChips, setCollapsed, applyNow };
}
