import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { aktiveReihenfolge, tagsHtml } from '../core/filterColumn/filterTags.js';
import { createTableFilter } from '../core/filterColumn/tableFilterColumn.js';

const opts = (...labels) => labels.map((label) => ({ value: label, label }));
const filters = [
  { id: 'creator', label: 'Creator', type: 'multiSelect', options: opts('Svenja', 'Lena') },
  { id: 'produkt', label: 'Produkt', type: 'multiSelect', options: opts('Pixel 9') },
  { id: 'status', label: 'Status', type: 'multiSelect', options: opts('Freigegeben') }
];

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

async function mountTable(search) {
  window.history.replaceState(null, '', `/produktion/1?tab=konzepte${search}`);
  const changes = [];
  const table = createTableFilter({ key: 'konzept', filters, sorts: [{ id: 'manuell', label: 'Manuell' }] });
  const root = document.createElement('div');
  root.innerHTML = `${table.renderToggle()}${table.renderLayout('<table></table>')}`;
  document.body.appendChild(root);
  table.mount({ root, onChange: (state) => changes.push(state) });
  await flush();
  return { table, root, changes };
}

const trigger = (root) => root.querySelector('[data-filter-trigger="konzept"]');
const tags = (root) => [...root.querySelectorAll('.filter-tag')].map((tag) => tag.dataset.filterId);
const liste = (root) => root.querySelector('.filter-tags__liste');

describe('Reihenfolge der Tags', () => {
  it('hängt neue Filter hinten an und lässt entfernte weg', () => {
    const order = ['status', 'creator'];
    aktiveReihenfolge(filters, { creator: ['Svenja'], produkt: ['Pixel 9'] }, order);
    expect(order).toEqual(['creator', 'produkt']);
  });

  it('zeigt die ersten zwei als Tags und den Rest als +N', () => {
    const eintraege = ['a', 'b', 'c'].map((id) => ({ id, label: id, wert: id }));
    const host = document.createElement('div');
    host.innerHTML = tagsHtml(eintraege);
    expect([...host.querySelectorAll('.filter-tag')].map((tag) => tag.dataset.filterId)).toEqual(['a', 'b']);
    expect(host.querySelector('.filter-tag-mehr').textContent.trim()).toBe('+1');
  });
});

describe('Filter-Tags im Filter-Button', () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => { document.body.innerHTML = ''; });

  it('ohne Filter: nur der Button, keine Chips-Zeile über der Tabelle', async () => {
    const { root, table } = await mountTable('');
    expect(trigger(root).classList.contains('has-tags')).toBe(false);
    expect(tags(root)).toEqual([]);
    expect(root.querySelector('.filter-column-chips')).toBeNull();
    table.destroy();
  });

  it('zeigt einen Filter als Tag mit vollem Wert im Tooltip, × entfernt ihn', async () => {
    const { root, table, changes } = await mountTable('&konzept.creator=Svenja,Lena');
    expect(trigger(root).classList.contains('has-tags')).toBe(true);
    expect(root.querySelector('.filter-tag__wert').textContent).toBe('Svenja, Lena');
    expect(root.querySelector('.filter-tag__open').title).toBe('Creator: Svenja, Lena');
    expect(root.querySelector('#konzept-filter-toggle').getAttribute('aria-label')).toBe('Filter, 1 aktiv');
    expect(root.querySelector('.filter-tag-mehr')).toBeNull();

    root.querySelector('.filter-tag__remove').click();
    await flush();
    expect(changes.at(-1).values).toEqual({});
    expect(trigger(root).classList.contains('has-tags')).toBe(false);
    expect(root.querySelector('#konzept-filter-toggle').hasAttribute('aria-label')).toBe(false);
    table.destroy();
  });

  it('ab drei Filtern: +1 öffnet die Liste aller Filter, × darin entfernt einen', async () => {
    const { root, table, changes } = await mountTable('&konzept.creator=Svenja&konzept.produkt=Pixel%209&konzept.status=Freigegeben');
    expect(tags(root)).toEqual(['creator', 'produkt']);
    expect(liste(root).hidden).toBe(true);

    root.querySelector('.filter-tag-mehr').click();
    expect(liste(root).hidden).toBe(false);
    expect(root.querySelector('.filter-tags__kopf').textContent).toBe('3 aktive Filter');
    expect([...liste(root).querySelectorAll('.filter-tags__eintrag')].map((e) => e.dataset.filterId))
      .toEqual(['creator', 'produkt', 'status']);

    liste(root).querySelector('[data-filter-id="produkt"] .filter-tags__remove').click();
    await flush();
    expect(changes.at(-1).values).toEqual({ creator: ['Svenja'], status: ['Freigegeben'] });
    expect(tags(root)).toEqual(['creator', 'status']);
    expect(root.querySelector('.filter-tag-mehr')).toBeNull();
    expect(liste(root).hidden).toBe(true);
    table.destroy();
  });

  it('Alle zurücksetzen leert alles, Escape schließt die Liste', async () => {
    const { root, table, changes } = await mountTable('&konzept.creator=Svenja&konzept.produkt=Pixel%209&konzept.status=Freigegeben');
    root.querySelector('.filter-tag-mehr').click();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(liste(root).hidden).toBe(true);

    root.querySelector('.filter-tag-mehr').click();
    liste(root).querySelector('[data-filter-reset]').click();
    await flush();
    expect(changes.at(-1).values).toEqual({});
    expect(tags(root)).toEqual([]);
    table.destroy();
  });

  it('Klick auf einen Tag öffnet die Filterspalte an diesem Filter', async () => {
    const { root, table } = await mountTable('&konzept.status=Freigegeben');
    const layout = root.querySelector('[data-filter-layout="konzept"]');
    expect(layout.classList.contains('is-column-collapsed')).toBe(true);

    root.querySelector('.filter-tag__open').click();
    expect(layout.classList.contains('is-column-collapsed')).toBe(false);
    expect(root.querySelector('[data-field="status"]').closest('details').open).toBe(true);
    table.destroy();
  });
});
