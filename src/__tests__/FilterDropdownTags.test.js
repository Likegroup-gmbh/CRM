import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

vi.mock('../core/filters/ModularFilterSystem.js', () => ({
  modularFilterSystem: {
    getFilters: vi.fn(() => ({})),
    loadDynamicFilters: vi.fn(async () => ({ filters: [] }))
  }
}));

import { modularFilterSystem } from '../core/filters/ModularFilterSystem.js';
import { FilterDropdown } from '../core/filters/FilterDropdown.js';

const opts = (...labels) => labels.map((label) => ({ value: label, label }));
const config = {
  filters: [
    { id: 'status', label: 'Status', type: 'select', options: opts('Aktiv', 'Pausiert') },
    { id: 'marke', label: 'Marke', type: 'select', options: opts('Nivea') },
    { id: 'land', label: 'Land', type: 'select', options: opts('DE') },
    { id: 'notiz', label: 'Notiz', type: 'text', advanced: true }
  ]
};

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

async function mount(initial = {}) {
  modularFilterSystem.getFilters.mockReturnValue(initial);
  const dropdown = new FilterDropdown();
  dropdown.filterConfigs.set('kampagne', config);
  const container = document.createElement('div');
  document.body.appendChild(container);
  const applied = [];
  const resets = [];
  await dropdown.init('kampagne', container, {
    onFilterApply: (filters) => applied.push(filters),
    onFilterReset: () => resets.push(true)
  });
  await flush();
  return { dropdown, container, applied, resets };
}

const tags = (root) => [...root.querySelectorAll('.filter-tag')].map((tag) => tag.dataset.filterId);
const trigger = (root) => root.querySelector('[data-filter-trigger="kampagne"]');

describe('FilterDropdown: aktive Filter als Tags im Filter-Button', () => {
  beforeEach(() => { document.body.innerHTML = ''; });
  afterEach(() => { document.body.innerHTML = ''; });

  it('ohne Filter: nur der Button, keine Chips-Zeile', async () => {
    const { container, dropdown } = await mount();
    expect(trigger(container).classList.contains('has-tags')).toBe(false);
    expect(container.querySelector('.active-filters, .filter-chip')).toBeNull();
    dropdown.destroy();
  });

  it('zeigt gesetzte Filter als Tags, ab drei mit +N und Liste', async () => {
    const { container, dropdown } = await mount({ status: 'Aktiv', marke: 'Nivea', land: 'DE' });
    expect(trigger(container).classList.contains('has-tags')).toBe(true);
    expect(tags(container)).toEqual(['status', 'marke']);
    expect(container.querySelector('.filter-tag__wert').textContent).toBe('Aktiv');

    container.querySelector('.filter-tag-mehr').click();
    const liste = container.querySelector('.filter-tags__liste');
    expect(liste.hidden).toBe(false);
    expect([...liste.querySelectorAll('.filter-tags__eintrag')].map((e) => e.dataset.filterId))
      .toEqual(['status', 'marke', 'land']);
    expect(liste.querySelector('[data-filter-open=""]').textContent).toBe('Filter öffnen');
    dropdown.destroy();
  });

  it('× entfernt den Filter und meldet die übrigen an die Seite', async () => {
    const { container, dropdown, applied } = await mount({ status: 'Aktiv', marke: 'Nivea' });
    container.querySelector('.filter-tag[data-filter-id="status"] .filter-tag__remove').click();
    await flush();
    expect(applied.at(-1)).toEqual({ marke: 'Nivea' });
    expect(tags(container)).toEqual(['marke']);
    dropdown.destroy();
  });

  it('Alle zurücksetzen leert die Tags und ruft onFilterReset', async () => {
    const { container, dropdown, resets } = await mount({ status: 'Aktiv', marke: 'Nivea', land: 'DE' });
    container.querySelector('.filter-tag-mehr').click();
    container.querySelector('[data-filter-reset]').click();
    await flush();
    expect(resets).toHaveLength(1);
    expect(tags(container)).toEqual([]);
    expect(trigger(container).classList.contains('has-tags')).toBe(false);
    dropdown.destroy();
  });

  it('Klick auf einen Tag öffnet das Dropdown mit dem Submenu dieses Filters', async () => {
    const { container, dropdown } = await mount({ notiz: 'Weihnachten' });
    container.querySelector('.filter-tag__open').click();
    await flush();
    expect(container.querySelector('.filter-dropdown').classList.contains('show')).toBe(true);
    expect(container.querySelector('.filter-advanced-options').classList.contains('show')).toBe(true);
    const submenu = document.querySelector('.filter-submenu');
    expect(submenu?.dataset.filterId).toBe('notiz');
    dropdown.destroy();
  });

  it('neues init derselben Seite räumt die alten Listener weg', async () => {
    const { container, dropdown } = await mount({ status: 'Aktiv' });
    const alt = dropdown.instances.get('kampagne').abort.signal;
    await dropdown.init('kampagne', container, {});
    expect(alt.aborted).toBe(true);
    dropdown.destroy();
    expect(dropdown.instances.size).toBe(0);
  });
});
