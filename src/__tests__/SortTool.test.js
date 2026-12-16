import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { bindSortTool, renderSortTool, renderSortToolGeruest } from '../core/filterColumn/sortTool.js';
import { renderFilterTools, paintCounts } from '../core/filterColumn/filterColumnView.js';
import { createTableFilter } from '../core/filterColumn/tableFilterColumn.js';

const sorts = [
  { id: 'manuell', label: 'Manuell' },
  { id: 'name', label: 'Name, A–Z' },
  { id: 'neu', label: 'Neueste zuerst' }
];

function mountTool(sort = 'manuell') {
  const host = document.createElement('div');
  host.innerHTML = renderSortTool({ key: 'koop', sorts, sort, defaultSort: 'manuell' });
  document.body.appendChild(host);
  let current = sort;
  const onSort = vi.fn((id) => { current = id; });
  const controller = new AbortController();
  const tool = bindSortTool(host.querySelector('[data-filter-sort="koop"]'), {
    sorts, defaultSort: 'manuell', getSort: () => current, onSort, signal: controller.signal
  });
  return { host, onSort, tool, controller };
}

const label = (host) => host.querySelector('[data-sort-label]').textContent;
const toggle = (host) => host.querySelector('.filter-sort-toggle');
const panel = (host) => host.querySelector('.filter-sort__panel');

describe('Sortierung als Button', () => {
  afterEach(() => { document.body.innerHTML = ''; });

  it('zeigt in der Standard-Sortierung „Sortierung“ im gestrichelten Ruhezustand', () => {
    const { host } = mountTool('manuell');
    expect(label(host)).toBe('Sortierung');
    expect(toggle(host).classList.contains('mdc-btn--dashed')).toBe(true);
    expect(toggle(host).classList.contains('is-active')).toBe(false);
    expect(panel(host).hidden).toBe(true);
    expect(toggle(host).getAttribute('aria-expanded')).toBe('false');
  });

  it('zeigt jede andere Sortierung mit ihrem Namen in der Aktiv-Optik', () => {
    const { host } = mountTool('name');
    expect(label(host)).toBe('Name, A–Z');
    expect(toggle(host).classList.contains('is-active')).toBe(true);
    expect(host.querySelector('[aria-selected="true"]').dataset.value).toBe('name');
  });

  it('öffnet das Panel, wählt eine Sortierung und schließt wieder', () => {
    const { host, onSort } = mountTool('manuell');
    toggle(host).click();
    expect(panel(host).hidden).toBe(false);
    expect(toggle(host).getAttribute('aria-expanded')).toBe('true');

    panel(host).querySelector('[data-value="neu"]').click();
    expect(onSort).toHaveBeenCalledWith('neu');
    expect(panel(host).hidden).toBe(true);
    expect(label(host)).toBe('Neueste zuerst');
    expect(toggle(host).classList.contains('is-active')).toBe(true);
  });

  it('meldet nichts, wenn die aktuelle Sortierung nochmal gewählt wird', () => {
    const { host, onSort } = mountTool('manuell');
    toggle(host).click();
    panel(host).querySelector('[data-value="manuell"]').click();
    expect(onSort).not.toHaveBeenCalled();
    expect(panel(host).hidden).toBe(true);
  });

  it('schließt mit Escape und per Klick daneben', () => {
    const { host } = mountTool('manuell');
    toggle(host).click();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(panel(host).hidden).toBe(true);

    toggle(host).click();
    document.body.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    expect(panel(host).hidden).toBe(true);
  });

  it('Gerüst: nur der Button, ohne Panel und ohne IDs', () => {
    const host = document.createElement('div');
    host.innerHTML = renderSortToolGeruest();
    expect(host.querySelector('.filter-sort-toggle')).not.toBeNull();
    expect(host.querySelector('.filter-sort__panel')).toBeNull();
    expect(host.querySelectorAll('[id]')).toHaveLength(0);
    expect(host.querySelector('[data-filter-sort]')).toBeNull();
  });
});

describe('Sortierung | Filter', () => {
  it('setzt den Trenner zwischen die beiden Buttons, ohne Sortierung nur den Filter', () => {
    const host = document.createElement('div');
    host.innerHTML = renderFilterTools({ key: 'x', collapsed: true, sortHtml: renderSortToolGeruest() });
    const kinder = [...host.querySelector('.filter-tools').children].map((el) => el.className.split(' ')[0]);
    expect(kinder).toEqual(['filter-sort', 'filter-tools__trenner', 'filter-trigger']);

    host.innerHTML = renderFilterTools({ key: 'x', collapsed: true });
    expect(host.querySelector('.filter-tools')).toBeNull();
    const filter = host.querySelector('#x-filter-toggle');
    expect(filter.classList.contains('mdc-btn--dashed')).toBe(true);
    expect(filter.getAttribute('aria-expanded')).toBe('false');
  });

  it('markiert den Filter-Button als aktiv, solange Filter gesetzt sind', () => {
    const host = document.createElement('div');
    host.innerHTML = renderFilterTools({ key: 'x', collapsed: true });
    const badge = host.querySelector('[data-filter-total]');
    const sections = [{ id: 'basic', items: [{ id: 'status' }] }];

    paintCounts(null, sections, { status: ['Gebucht'] }, badge);
    expect(host.querySelector('#x-filter-toggle').classList.contains('is-active')).toBe(true);
    expect(badge.textContent).toBe('1');

    paintCounts(null, sections, {}, badge);
    expect(host.querySelector('#x-filter-toggle').classList.contains('is-active')).toBe(false);
    expect(badge.hidden).toBe(true);
  });
});

describe('createTableFilter mit Sortier-Button', () => {
  beforeEach(() => {
    window.history.replaceState(null, '', '/produktion/1?tab=konzepte');
    localStorage.clear();
  });
  afterEach(() => { document.body.innerHTML = ''; });

  const config = (extra = {}) => ({
    key: 'konzept',
    filters: [{ id: 'prio', label: 'Prio', type: 'multiSelect', options: [{ value: '1', label: 'Prio 1' }] }],
    sorts,
    defaultSort: 'manuell',
    ...extra
  });

  it('rendert Sortierung | Filter und hält den Button bei setSort aktuell', () => {
    const table = createTableFilter(config());
    const root = document.createElement('div');
    root.innerHTML = `${table.renderToggle()}${table.renderLayout('<table></table>')}`;
    document.body.appendChild(root);
    table.mount({ root, onChange: () => {} });

    expect(label(root)).toBe('Sortierung');
    table.setSort('name');
    expect(label(root)).toBe('Name, A–Z');
    expect(toggle(root).classList.contains('is-active')).toBe(true);
    expect(root.querySelector('.filter-column__title').textContent).toBe('Filter');
    table.destroy();
  });

  it('zeigt bei nur einer Sortierung keinen Sortier-Button', () => {
    const table = createTableFilter(config({ sorts: [{ id: 'manuell', label: 'Manuell' }] }));
    const root = document.createElement('div');
    root.innerHTML = table.renderToggle();
    expect(root.querySelector('[data-filter-sort]')).toBeNull();
    expect(root.querySelector('#konzept-filter-toggle')).not.toBeNull();
  });
});
